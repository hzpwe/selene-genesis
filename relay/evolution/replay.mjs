import { evaluate, generation, genome } from './core.mjs';
export function splitEpisodes(episodes) {
  if (!Array.isArray(episodes)) throw new Error('Expected episodes');
  let end = -Infinity;
  const dex = episodes[0]?.dex === true;
  const multi = Array.isArray(episodes[0]?.legs);
  for (const slot of episodes) {
    if (multi && (!Array.isArray(slot.legs) || slot.legs.length !== 4)) throw Error('Invalid basket');
    if (dex && (!slot.dex || !Number.isFinite(slot.start) || slot.start < end))
      throw Error('Invalid DEX slot');
    let next = dex ? slot.start + 180 : end;
    for (const e of multi ? slot.legs : [slot]) {
      if (e.start !== slot.start) throw Error('Unaligned slot');
      if (dex && e.missing) continue;
      if (
        !Array.isArray(e.path) ||
        e.path.length < 2 ||
        !Number.isFinite(e.start) ||
        e.start < end ||
        !Number.isFinite(e.flow) ||
        e.flow < 0 ||
        e.flow > 1
      )
        throw new Error('Invalid or overlapping episode');
      let last = -Infinity;
      for (const p of e.path) {
        if (!Number.isFinite(p.t) || p.t < 0 || p.t <= last || !Number.isFinite(p.price) || p.price <= 0)
          throw new Error('Invalid quote');
        last = p.t;
      }
      next = Math.max(next, e.start + last);
    }
    end = next;
  }
  const a = multi && !dex ? episodes.length / 3 : Math.floor(episodes.length * 0.6),
    b = multi && !dex ? 2 * a : Math.floor(episodes.length * 0.8);
  return { train: episodes.slice(0, a), validation: episodes.slice(a, b), test: episodes.slice(b) };
}
// Test partition is deliberately not evaluated during selection.
export function arena(population, episodes, { rounds = 8, seed = 1 } = {}) {
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 100) throw new Error('Invalid rounds');
  const { train, validation, test } = splitEpisodes(episodes);
  if (Math.min(train.length, validation.length, test.length) < 20) return { status: 'insufficient-data' };
  let parents = [];
  const lineage = [];
  let pop = population,
    history = [],
    candidate = null;
  const baseline = evaluate(genome(), validation);
  for (let i = 0; i < rounds; i++) {
    const g = generation(pop, train, { seed: seed + i, size: 32 });
    if (g.status !== 'ok') break;
    pop = g.population;
    // Only training elites qualify. A sparse winner must not hide a viable runner-up.
    const nodes = [];
    for (const [rank, genes] of g.elite.entries()) {
      const val = evaluate(genes, validation);
      nodes.push({ genes, parents: parents[g.indices[rank]] ?? [], net: val.return, trades: val.trades });
      if (val.score !== null && (!candidate || val.score > candidate.validation.score))
        candidate = { round: i, rank, genome: genes, validation: val };
    }
    lineage.push(nodes);
    parents = g.parents;
    const v = evaluate(g.best.g, validation);
    history.push({
      generation: i + 1,
      training: g.best,
      validation: v,
      bestValidation: candidate?.validation.score ?? null,
    });
  }
  return {
    status: candidate ? 'candidate' : 'insufficient-data',
    history,
    candidate,
    baseline,
    lineage,
    testCount: test.length,
    promotion: false,
  };
}
