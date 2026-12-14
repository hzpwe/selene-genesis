// Experimental deterministic paper-only evolution kernel. No network or wallet access.
export const bounds = Object.freeze({
  minFlow: [0.5, 0.9],
  stop: [0.001, 0.01],
  take: [0.001, 0.015],
  maxHold: [60, 180],
});
const keys = Object.keys(bounds);
export function genome(input = {}) {
  return Object.fromEntries(
    keys.map((k) => {
      const [lo, hi] = bounds[k];
      const v = input[k];
      return [k, Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : (lo + hi) / 2))];
    }),
  );
}
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function offspring(a, b, rng, rate = 0.25) {
  return genome(
    Object.fromEntries(
      keys.map((k) => {
        const [lo, hi] = bounds[k];
        return [k, (rng() < 0.5 ? a[k] : b[k]) + (rng() < rate ? (rng() - 0.5) * (hi - lo) * 0.4 : 0)];
      }),
    ),
  );
}
// Episodes must be chronologically ordered, non-overlapping, with entry features known before execution.
// Prices are executable quote proxies, not evidence of actual fills.
export function evaluate(
  g,
  episodes,
  { cost = 0.002, minTrades = 20, capital = null, journal = null, curve = null } = {},
) {
  if (!Number.isFinite(cost) || cost < 0 || cost >= 1) throw new Error('Invalid cost');
  if (capital !== null && (!Number.isFinite(capital) || capital <= 0)) throw Error('Invalid capital');
  let wins = 0,
    stale = 0,
    unfilled = 0;
  const counts = {};
  g = genome(g);
  let equity = 1,
    peak = 1,
    drawdown = 0,
    trades = 0;
  for (const slot of episodes) {
    // All simultaneous legs size from the same opening equity.
    let change = 0;
    for (const e of slot.legs ?? [slot]) {
      const order = capital === null ? (slot.quote === 'SOL' ? 0.05 : 5) : capital * equity * 0.05;
      const hold = g.maxHold * (slot.legs && !slot.dex ? 5 : 1);
      if (slot.dex && e.missing) {
        if (e.flow >= g.minFlow && e.turnover >= 100 * order) unfilled++;
        continue;
      }
      if (!Number.isFinite(e.flow) || e.flow < g.minFlow || !Array.isArray(e.path) || e.path.length < 2)
        continue;
      const entry = e.path[0];
      if (!Number.isFinite(entry.price) || entry.price <= 0 || !Number.isFinite(entry.t)) continue;
      if (e.turnover != null && (!Number.isFinite(e.turnover) || e.turnover < 100 * order)) continue;
      if (e.entryVolume === 0) {
        unfilled++;
        continue;
      }
      let triggered = false,
        exit = null,
        last = entry.t;
      for (const p of e.path.slice(1)) {
        if (!Number.isFinite(p.price) || p.price <= 0 || !Number.isFinite(p.t) || p.t <= last)
          throw new Error('Invalid price path');
        last = p.t;
        if (p.volume === 0) continue;
        exit = p;
        const ret = p.price / entry.price - 1;
        if (ret <= -g.stop || ret >= g.take || p.t - entry.t >= hold) {
          triggered = true;
          break;
        }
      }
      if (!exit) continue;
      // A missing final print is marked at the last traded close, never a verified exit.
      const marked = !triggered && e.path.at(-1).volume === 0;
      if (marked) stale++;
      const impact = e.turnover == null ? 0 : order / e.turnover;
      const ret = (exit.price / entry.price) * (1 - (slot.dex ? 0.02 : cost) - impact) - 1;
      if (journal) {
        const move = exit.price / entry.price - 1;
        journal.push({
          symbol: e.symbol ?? 'SOLUSDC',
          start: e.start,
          end: e.start + exit.t,
          flow: e.flow,
          entry: entry.price,
          exit: exit.price,
          order,
          pnl: order * ret,
          cost: order * (move - ret),
          reason: marked ? 'stale' : move <= -g.stop ? 'stop' : move >= g.take ? 'target' : 'time',
        });
      }
      if (ret > 0) wins++;
      change += 0.05 * ret;
      trades++;
      if (e.symbol) counts[e.symbol] = (counts[e.symbol] ?? 0) + 1;
    }
    equity *= 1 + change;
    curve?.push(equity - 1);
    peak = Math.max(peak, equity);
    drawdown = Math.max(drawdown, 1 - equity / peak);
  }
  return {
    counts,
    stale,
    unfilled,
    trades,
    wins,
    return: equity - 1,
    drawdown,
    score: trades >= minTrades ? Math.log(equity) - 2 * drawdown : null,
  };
}
export function generation(population, train, { seed = 1, size = 32 } = {}) {
  if (!Number.isInteger(size) || size < 2 || size > 256 || !population.length)
    throw new Error('Invalid population');
  const rng = seeded(seed),
    ranked = population
      .map((g, index) => ({ index, g: genome(g), ...evaluate(g, train) }))
      .filter((x) => x.score !== null)
      .sort((a, b) => b.score - a.score);
  if (!ranked.length) return { status: 'insufficient-data', population: population.map(genome) };
  const elite = ranked.slice(0, Math.max(1, Math.ceil(ranked.length / 4))).map((x) => x.g),
    next = elite.slice(0, size);
  const parents = next.map((_, i) => [i]);
  while (next.length < size) {
    const a = Math.floor(rng() * elite.length),
      b = Math.floor(rng() * elite.length);
    parents.push(a === b ? [a] : [a, b]);
    next.push(offspring(elite[a], elite[b], rng));
  }
  return {
    status: 'ok',
    population: next,
    parents,
    indices: ranked.slice(0, elite.length).map((x) => x.index),
    elite,
    best: ranked[0],
  };
}
