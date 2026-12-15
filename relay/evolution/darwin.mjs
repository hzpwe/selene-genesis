// Live evolution of memecoin trading genomes. Pure functions, paper only, no network access.
// A tape is one pool: {pool,name,created,seen,done,bars:[[t,open,high,low,close,volume]]}, t = minute close in seconds.
export const COST = 0.015; // per side: 1% pool fee + 0.5% slippage
export const TAPE_MINUTES = 32;
const START = 10; // paper SOL

// [low, high, logarithmic]
export const GENES = Object.freeze({
  minAge: [1, 10, false], // minutes after launch
  maxAge: [4, 18, false],
  momentum: [-0.3, 1, false], // least 3 minute move
  heat: [0.15, 5, true], // most 3 minute move, above it she is chasing
  pressure: [0.2, 0.9, false], // where candles close inside their range
  surge: [0.2, 4, true], // last minute volume against the previous ones
  depth: [0.05, 0.8, false], // deepest accepted pullback from the high
  volume: [1, 200, true], // least volume in the last minute
  stop: [0.06, 0.5, false],
  take: [0.1, 2, true],
  part: [0.3, 1, false], // share sold at the target
  trail: [0.08, 0.5, false], // trailing stop for the rest
  hold: [1, 14, false], // minutes
});
export const names = Object.keys(GENES);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function toUnit(k, v) {
  const [lo, hi, log] = GENES[k];
  return clamp(log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo), 0, 1);
}
export function fromUnit(k, u) {
  const [lo, hi, log] = GENES[k];
  u = clamp(u, 0, 1);
  return Number((log ? lo * (hi / lo) ** u : lo + u * (hi - lo)).toPrecision(4));
}
export function repair(g) {
  const out = {};
  for (const k of names) out[k] = fromUnit(k, Number.isFinite(g?.[k]) ? toUnit(k, g[k]) : 0.5);
  if (out.maxAge < out.minAge + 2) out.maxAge = Math.min(18, out.minAge + 2);
  if (out.heat < out.momentum + 0.1) out.heat = Number((out.momentum + 0.1).toPrecision(4));
  return out;
}
// Where she starts: a fast scalping style measured on 90 real closed trades. Quick entries,
// first sale near +16%, losses cut near -27%, about 45 seconds in a trade, the position sold in three parts.
// That style won 47% of the time and still lost money, so it is the one to beat, not a model to copy.
export const ORIGIN = Object.freeze({
  id: 'origin', origin: 'trader', parents: [], generation: 0,
  genes: { minAge: 1, maxAge: 10, momentum: -0.05, heat: 3, pressure: 0.4, surge: 0.4, depth: 0.5, volume: 5, stop: 0.27, take: 0.16, part: 0.5, trail: 0.15, hold: 1 },
});
export const begin = (now) => ({ ...ORIGIN, genes: repair(ORIGIN.genes), since: now, mode: 'probe', train: null, check: null });

// ── Experience ───────────────────────────────────────────
// Every closed paper trade teaches something, a win teaches more, a lesson that survives its check teaches most.
export const XP = Object.freeze({ trade: 5, win: 10, lesson: 20 });
export const LEVELS = [0, 100, 250, 500, 900, 1500, 2400, 3600]; // XP needed for level 1, 2, 3 …
export const EXAM = 20;
// Experience alone never opens the next level. The last twenty trades must also end in profit after all costs.
export function progress(state) {
  const xp = state.xp ?? 0, level = state.level ?? 1, last = state.account.closed.slice(0, EXAM);
  const average = last.length ? last.reduce((s, t) => s + t.net, 0) / last.length : 0;
  const passed = last.length >= EXAM && average > 0, need = LEVELS[level] ?? null, from = LEVELS[level - 1];
  return { xp, level, from, need, done: need ? Math.min(1, Math.max(0, (xp - from) / (need - from))) : 1, exam: { trades: last.length, of: EXAM, average, passed } };
}
export function promote(state) {
  let next = state;
  for (let p = progress(next); p.need && p.xp >= p.need && p.exam.passed; p = progress(next)) next = { ...next, level: p.level + 1 };
  return next;
}

export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Candles ──────────────────────────────────────────────
// Thin pools print absurd prices. A fake open or wick must never become a fake profit.
export function clean(bars) {
  const out = [];
  for (const [t, o, h, l, c, v] of bars) {
    const prev = out.at(-1)?.[4];
    if (!(o > 0 && c > 0 && l > 0) || (!prev && (c / o > 30 || o / c > 30)) || (prev && (c / prev > 30))) continue;
    const open = prev && (o / prev > 3 || prev / o > 3) ? prev : o;
    const body = Math.max(open, c);
    out.push([t, open, Math.min(Math.max(h, body), body * 2.5), Math.min(l, open, c), c, v]);
  }
  return out;
}
const five = (x) => Number(x.toPrecision(5));
// Add the latest answer of the candle feed to a tape. Only candles that were closed at that moment.
export function record(tape, feed) {
  const end = tape.created + TAPE_MINUTES * 60000;
  const bars = feed.bars.filter((b) => b.t * 1000 <= Math.min(end, feed.now))
    .map((b) => [b.t, five(b.open), five(b.high), five(b.low), five(b.price), five(b.volume ?? 0)]);
  return { ...tape, bars: clean(bars), done: feed.now >= end + 60000 };
}

// ── Trading ──────────────────────────────────────────────
// Everything here is known at the close of candle i.
export function features(tape, i) {
  const b = tape.bars, now = b[i];
  let k = i;
  while (k > 0 && now[0] - b[k - 1][0] <= 180) k--;
  const base = k < i ? b[k][1] : now[1];
  const recent = b.slice(Math.max(0, i - 2), i + 1);
  const before = b.slice(Math.max(0, i - 5), i);
  const usual = before.reduce((s, x) => s + x[5], 0) / (before.length || 1);
  const peak = Math.max(...b.slice(0, i + 1).map((x) => x[2]));
  return {
    age: (now[0] - tape.created / 1000) / 60,
    move: now[4] / base - 1,
    pressure: recent.reduce((s, x) => s + (x[2] > x[3] ? (x[4] - x[3]) / (x[2] - x[3]) : 0.5), 0) / recent.length,
    surge: usual > 0 ? now[5] / usual : 1,
    depth: 1 - now[4] / peak,
    volume: now[5],
    alive: i > 0 && now[0] - b[i - 1][0] <= 120,
  };
}
export function blockers(g, f) {
  const out = [];
  if (f.age < g.minAge) out.push('minAge');
  if (f.age > g.maxAge) out.push('maxAge');
  if (f.move < g.momentum) out.push('momentum');
  if (f.move > g.heat) out.push('heat');
  if (f.pressure < g.pressure) out.push('pressure');
  if (f.surge < g.surge) out.push('surge');
  if (f.depth > g.depth) out.push('depth');
  if (f.volume < g.volume) out.push('volume');
  return out;
}
export function signal(g, tape, after = tape.seen / 1000) {
  for (let i = 1; i < tape.bars.length; i++) {
    if (tape.bars[i][0] < after) continue;
    const f = features(tape, i);
    if (f.alive && !blockers(g, f).length) return i;
  }
  return -1;
}
// Fills happen after the signal candle. Inside one candle the stop is always assumed to come before the target.
export function trade(g, tape, i) {
  const b = tape.bars, first = b[i + 1];
  if (!first) return { status: tape.done ? 'nofill' : 'pending' };
  if (first[0] - b[i][0] > 120) return { status: 'nofill' };
  const entry = first[1], start = first[0] - 60, deadline = start + g.hold * 60;
  let left = 1, got = 0, peak = entry, low = entry, sold = null, out = null, reason = '';
  const close = (price, t, why) => { got += left * price; left = 0; out = t; reason = why; };
  for (let k = i + 1; k < b.length && left; k++) {
    const [t, o, h, l, c] = b[k];
    const floor = sold ? Math.max(peak * (1 - g.trail), entry * (1 - g.stop)) : entry * (1 - g.stop);
    const why = sold ? 'trail' : 'stop';
    if (t - 60 >= deadline && k > i + 1) { close(o, t - 60, 'time'); break; }
    if (o <= floor && k > i + 1) { close(o, t - 60, why); break; }
    low = Math.min(low, l);
    if (l <= floor) { close(floor - 0.25 * (floor - l), t, why); break; } // falling candles fill worse than the stop
    const target = entry * (1 + g.take);
    if (!sold && h >= target) {
      const px = Math.max(o, target);
      if (g.part >= 0.98) { peak = Math.max(peak, h); close(px, t, 'target'); break; }
      got += g.part * px; left -= g.part; sold = { t, price: px };
    }
    peak = Math.max(peak, h);
    if (t >= deadline) close(c, t, 'time');
  }
  const last = b.at(-1);
  if (left && tape.done) close(last[4] * 0.9, last[0], 'dead'); // nobody trades any more, leaving costs 10%
  const value = (got + left * last[4]) / entry;
  return {
    status: left ? 'open' : 'closed', start, entry, end: out, exit: got / (1 - left || 1), reason,
    net: value * (1 - COST) ** 2 - 1, best: peak / entry - 1, worst: low / entry - 1, sold, left, index: i,
  };
}
export function play(g, tape) {
  const i = signal(g, tape);
  if (i < 0) return null;
  const r = trade(g, tape, i);
  return r.status === 'closed' ? r : null;
}
// Lower confidence bound of the average trade: luck on a few coins is not skill.
export function fitness(g, tapes) {
  const nets = [];
  for (const t of tapes) { const r = play(g, t); if (r) nets.push(r.net); }
  const n = nets.length, capped = nets.map((x) => Math.min(x, 1.5));
  const mean = capped.reduce((a, b) => a + b, 0) / (n || 1);
  const sd = Math.sqrt(capped.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  const enough = n >= Math.max(4, Math.ceil(tapes.length * 0.1));
  return {
    trades: n, mean: n ? nets.reduce((a, b) => a + b, 0) / n : 0, wins: nets.filter((x) => x > 0).length,
    score: enough ? mean - (0.6 * Math.max(sd, 0.1)) / Math.sqrt(n) : null,
  };
}

// ── Mistakes ─────────────────────────────────────────────
// Each mistake names the genes it argues against and the direction to move them.
export const MISTAKES = Object.freeze({
  rug: { label: 'Caught in a rug', fix: { volume: 1, minAge: 1 } },
  giveback: { label: 'Gave back a winner', fix: { take: -1, trail: -1 } },
  shakeout: { label: 'Stopped out before the run', fix: { stop: 1 } },
  top: { label: 'Bought the top', fix: { heat: -1 } },
  dead: { label: 'Entered a dying coin', fix: { volume: 1, surge: 1 } },
  weak: { label: 'Entered without buyers', fix: { pressure: 1, momentum: 1 } },
  early: { label: 'Sold too early', fix: { part: -1, trail: 1, take: 1 } },
  missed: { label: 'Missed a runner', fix: {} },
});
export function diagnose(g, tape) {
  const b = tape.bars, i = signal(g, tape);
  const r = i < 0 ? null : trade(g, tape, i);
  if (r && r.status !== 'closed') return null;
  if (!r) {
    // The best moment she was allowed to act on, and what stopped her.
    let found = null;
    for (let k = 1; k < b.length - 1; k++) {
      if (b[k][0] < tape.seen / 1000) continue;
      const f = features(tape, k);
      if (!f.alive || f.age > GENES.maxAge[1] || b[k + 1][0] - b[k][0] > 120) continue;
      const run = Math.max(...b.slice(k + 1).filter((x) => x[0] <= b[k][0] + 600).map((x) => x[2]), 0) / b[k + 1][1] - 1;
      const why = blockers(g, f);
      if (run >= 1 && why.length && why.length <= 2 && (!found || run > found.run)) found = { run, why, f };
    }
    return found && { kind: 'missed', cost: Math.min(found.run, 2) * 0.15, blocked: found.why, at: found.f };
  }
  const later = b.filter((x) => x[0] > r.end && x[0] <= r.end + 600);
  const after = Math.max(0, ...later.map((x) => x[2]));
  if (r.net >= 0) return after > r.exit * 1.8 ? { kind: 'early', cost: Math.min(after / r.exit - 1, 2) * 0.15, trade: r } : null;
  const held = b.filter((x) => x[0] > b[i][0] && x[0] <= r.end);
  const f = features(tape, i);
  let kind = 'weak';
  if (held.some((x) => x[3] < x[1] * 0.35)) kind = 'rug';
  else if (r.best >= 0.2) kind = 'giveback';
  else if (r.reason === 'stop' && after >= r.entry * 1.3) kind = 'shakeout';
  else if (f.depth < 0.1 && f.move > 0.3) kind = 'top';
  else if (r.reason === 'dead' || (r.reason === 'time' && r.best < 0.05)) kind = 'dead';
  return { kind, cost: -r.net, trade: r };
}
export function census(g, tapes) {
  const out = {};
  for (const t of tapes) {
    const m = diagnose(g, t);
    if (!m) continue;
    const row = (out[m.kind] ||= { kind: m.kind, count: 0, cost: 0, blocked: {}, at: [] });
    row.count++; row.cost += m.cost;
    for (const k of m.blocked ?? []) row.blocked[k] = (row.blocked[k] ?? 0) + 1;
  }
  return Object.values(out).sort((a, b) => b.cost - a.cost);
}
// Change only the genes the mistake argues against.
export function correct(g, mistake, strength, rng) {
  let fix = MISTAKES[mistake.kind].fix;
  if (mistake.kind === 'missed') {
    const loosen = { minAge: -1, maxAge: 1, momentum: -1, heat: 1, pressure: -1, surge: -1, depth: 1, volume: -1 };
    const top = Object.entries(mistake.blocked).sort((a, b) => b[1] - a[1]).slice(0, 2);
    fix = Object.fromEntries(top.map(([k]) => [k, loosen[k]]));
  }
  const keys = Object.keys(fix), chosen = keys.length > 1 ? keys.filter(() => rng() < 0.7) : keys;
  const next = { ...g };
  for (const k of chosen.length ? chosen : keys) next[k] = fromUnit(k, toUnit(k, g[k]) + fix[k] * strength * (0.6 + 0.8 * rng()));
  return repair(next);
}

// ── Evolution ────────────────────────────────────────────
export const POPULATION = 64;
const ELITE = 12;
function wild(rng) { return repair(Object.fromEntries(names.map((k) => [k, fromUnit(k, rng())]))); }
function child(a, b, rng) {
  const g = {};
  for (const k of names) {
    let u = toUnit(k, rng() < 0.5 ? a[k] : b[k]);
    if (rng() < 0.22) u += (rng() + rng() + rng() - 1.5) * 0.35;
    g[k] = fromUnit(k, u);
  }
  return repair(g);
}
const distinct = (g) => names.map((k) => Math.round(toUnit(k, g[k]) * 20)).join();
export const fresh = () => ({
  version: 2, checked: 0, generation: 0, studied: 0, learned: 0, xp: 0, level: 1, population: [], champion: null, lineage: [], lessons: [], mistakes: [],
  account: { start: START, equity: START, trades: 0, wins: 0, open: [], closed: [], curve: [] },
});
const round = (x) => (x == null ? null : Number(x.toFixed(4)));
const brief = (f) => ({ trades: f.trades, wins: f.wins, mean: round(f.mean), score: round(f.score) });
// The newest 30% of coins never choose parents. A challenger must also win there.
export function split(tapes) {
  const done = tapes.filter((t) => t.done && t.bars.length > 2).sort((a, b) => a.created - b.created);
  const cut = Math.floor(done.length * 0.7);
  return { train: done.slice(0, cut), check: done.slice(cut) };
}
export function evolve(state, tapes, now) {
  const { train, check } = split(tapes);
  if (train.length < 12 || check.length < 5) return state;
  const generation = state.generation + 1, rng = random(generation * 7919 + 17);
  let pop = state.population;
  // The first population is the starting trader, 31 variations of that style and 32 strangers.
  if (!pop.length) pop = [{ id: ORIGIN.id, genes: repair(ORIGIN.genes), parents: [], origin: 'trader' }, ...Array.from({ length: POPULATION - 1 }, (_, i) =>
    i < 31 ? { id: 'g0-' + i, genes: child(ORIGIN.genes, child(ORIGIN.genes, wild(rng), rng), rng), parents: [ORIGIN.id], origin: 'cross' } : { id: 'g0-' + i, genes: wild(rng), parents: [], origin: 'random' })];
  const rank = (list) => list.map((x) => ({ ...x, fit: fitness(x.genes, train) })).filter((x) => x.fit.score !== null)
    .sort((a, b) => b.fit.score - a.fit.score);
  const taken = new Set();
  const elite = rank(pop).filter((x) => { const k = distinct(x.genes); return !taken.has(k) && taken.add(k); }).slice(0, ELITE);
  const incumbent = state.champion;
  const teacher = incumbent ?? elite[0];
  const next = elite.map(({ fit, ...x }) => x);
  let n = 0;
  const add = (genes, parents, origin, lesson) => next.push({ id: 'g' + generation + '-' + n++, genes, parents, origin, ...(lesson ? { lesson } : {}) });
  const mistakes = teacher ? census(teacher.genes, train) : [];
  // Two lessons per generation. Once the costliest mistake resists, try the next ones too.
  const turn = mistakes.length > 2 ? [mistakes[0], mistakes[1 + (generation % (mistakes.length - 1))]] : mistakes;
  for (const m of turn) for (const s of [0.08, 0.15, 0.25, 0.35, 0.5, 0.2]) add(correct(teacher.genes, m, s, rng), [teacher.id], 'lesson', m.kind);
  for (let i = 0; i < 6 || !elite.length && next.length < POPULATION; i++) add(wild(rng), [], 'random');
  while (next.length < POPULATION) {
    const a = elite[Math.floor(rng() ** 1.5 * elite.length)], b = elite[Math.floor(rng() ** 1.5 * elite.length)];
    add(child(a.genes, b.genes, rng), a === b ? [a.id] : [a.id, b.id], 'cross');
  }
  const ranked = rank(next), judge = (x) => ({ ...x, check: fitness(x.genes, check) });
  let champion = incumbent && { ...incumbent, train: fitness(incumbent.genes, train), check: fitness(incumbent.genes, check) };
  const tried = [...new Set([...['lesson', 'cross', 'random'].map((o) => ranked.find((x) => x.origin === o)), ...ranked.slice(0, 4)])].filter(Boolean).map(judge);
  // Proof is a result on coins that never chose parents. Fewer than two trades there prove nothing,
  // and a champion without proof has to make room for a challenger that has it.
  const proof = (f) => (f && f.trades >= 2 ? f.mean : null), held = proof(champion?.check);
  const base = held === null ? -9 : (champion.train.score ?? -9), hold = held ?? -0.02;
  const winners = tried.filter((x) => x.id !== champion?.id && x.fit.score > base && (proof(x.check) ?? -9) > hold)
    .sort((a, b) => proof(b.check) - proof(a.check));
  const promoted = winners[0] ?? null;
  const lessons = turn.map((m) => {
    const best = ranked.find((x) => x.origin === 'lesson' && x.lesson === m.kind && x.parents[0] === teacher.id && x.id.startsWith('g' + generation + '-'));
    const kept = !!best && winners.some((x) => x.id === best.id);
    const better = !!best && best.fit.score > base;
    return {
      generation, at: now, kind: m.kind, count: m.count, cost: round(m.cost), verdict: kept ? 'kept' : better ? 'failed-check' : 'rejected',
      changes: best ? names.filter((k) => Math.abs(best.genes[k] - teacher.genes[k]) > 1e-9).map((k) => ({ gene: k, from: teacher.genes[k], to: best.genes[k] })) : [],
      before: round(champion?.train.mean), after: round(best?.fit.mean),
    };
  });
  if (promoted) {
    const { fit, check: exam, ...x } = promoted;
    champion = { ...x, since: now, generation, train: fit, check: exam };
  }
  if (champion) {
    const sure = champion.train.score > 0 && champion.check.trades >= 4 && champion.check.mean > 0;
    champion = { ...champion, train: brief(champion.train), check: brief(champion.check), mode: sure ? 'full' : 'probe' };
  }
  const kept = lessons.filter((l) => l.verdict === 'kept').length, every = [...train, ...check];
  const compare = (g) => { const { trades, wins, mean } = fitness(g, every); return { trades, wins, mean: round(mean) }; };
  return {
    ...state, generation, champion, learned: state.learned + kept, xp: (state.xp ?? 0) + kept * XP.lesson,
    versus: { coins: every.length, trader: compare(repair(ORIGIN.genes)), champion: champion ? compare(champion.genes) : null },
    population: ranked.slice(0, POPULATION).map(({ fit, ...x }) => x),
    mistakes: champion ? census(champion.genes, train).map(({ kind, count, cost }) => ({ kind, count, cost: round(cost) })) : [],
    lessons: [...lessons.filter((l) => l.changes.length), ...state.lessons].slice(0, 40),
    lineage: [...state.lineage, {
      generation, at: now, coins: train.length + check.length, champion: champion?.id ?? null, promoted: !!promoted,
      best: round(ranked[0]?.fit.score), median: round(ranked[Math.floor(ranked.length / 2)]?.fit.score),
      survivors: ranked.slice(0, ELITE).map((x) => ({ id: x.id, parents: x.parents, origin: x.origin, lesson: x.lesson, score: round(x.fit.score), mean: round(x.fit.mean), trades: x.fit.trades })),
    }].slice(-30),
  };
}

// ── Forward account ──────────────────────────────────────
// The champion trades only coins and candles that appear after it was chosen.
export function forward(state, tapes, now) {
  let xp = state.xp ?? 0;
  const account = structuredClone(state.account), byPool = new Map(tapes.map((t) => [t.pool, t]));
  const settle = (p) => {
    const tape = byPool.get(p.pool), i = tape ? tape.bars.findIndex((b) => b[0] === p.signal) : -1;
    if (i < 0) return now - p.signal * 1000 > 3600000 ? null : p;
    const r = trade(p.genes, tape, i);
    if (r.status === 'nofill') return null;
    if (r.status === 'pending') return p;
    const live = { ...p, start: r.start, entry: r.entry, net: round(r.net), best: round(r.best), sold: !!r.sold, price: tape.bars.at(-1)[4], mark: tape.bars.at(-1)[0] };
    if (r.status === 'open') return live;
    const pnl = p.size * r.net;
    account.equity += pnl; account.trades++; if (pnl > 0) account.wins++;
    xp += XP.trade + (pnl > 0 ? XP.win : 0);
    const { ticket, price, mark, sold, ...rest } = live;
    account.closed.unshift({ ...rest, end: r.end, exit: r.exit, reason: r.reason, pnl: Number(pnl.toFixed(5)) });
    account.curve.push([r.end, Number(account.equity.toFixed(5))]);
    return null;
  };
  account.open = account.open.map(settle).filter(Boolean);
  const c = state.champion;
  if (c) {
    const used = new Set([...account.open, ...account.closed].map((p) => p.pool));
    for (const tape of tapes) {
      if (used.has(tape.pool) || account.open.length >= 5) continue;
      const i = signal(c.genes, tape, Math.max(c.since, tape.seen) / 1000);
      if (i < 0) continue;
      const f = features(tape, i);
      const p = settle({
        pool: tape.pool, name: tape.name, created: tape.created, ticket: tape.ticket, signal: tape.bars[i][0], genome: c.id, genes: c.genes,
        mode: c.mode, size: Number((account.equity * (c.mode === 'full' ? 0.05 : 0.01)).toFixed(4)),
        why: Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'alive').map(([k, v]) => [k, round(v)])),
      });
      if (p) account.open.push(p);
    }
  }
  // Name the mistake only when the whole first half hour is known.
  for (const t of account.closed) {
    const tape = byPool.get(t.pool);
    if (t.reviewed || !tape?.done) continue;
    t.reviewed = true;
    const at = { ...tape, seen: t.signal * 1000 }, m = diagnose(t.genes, at);
    if (m) t.mistake = m.kind;
  }
  account.closed = account.closed.sort((a, b) => b.end - a.end).slice(0, 80);
  account.curve = account.curve.slice(-400);
  return promote({ ...state, account, xp });
}
