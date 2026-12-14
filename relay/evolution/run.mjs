import { study } from './lessons.mjs';
import { initialPopulation } from './wallet.mjs';
import { arena } from './replay.mjs';
import { assessCandidate } from './validation.mjs';
import { generationRecord } from './memory.mjs';
import { offspring, seeded } from './core.mjs';

export function simulate(data, profile, parent = null, shared = null, memory = null, lineage = 0) {
  const seed = (data.day / 86400000 + lineage) >>> 0; // Seed must not depend on unseen prices.
  const { population, prior } = initialPopulation(profile, {
    seed,
    minutesPerBar: data.scope === 'meme' ? 5 : 1,
  });
  const rng = seeded(seed);
  if (parent) {
    population[3] = parent.genes;
    for (let i = 4; i < 16; i++) population[i] = offspring(parent.genes, prior.genome, rng, 0.65);
  }
  const assisted = !!shared && data.scope !== 'dex';
  if (assisted) {
    for (let i = 16; i < 20; i++) population[i] = offspring(parent?.genes ?? prior.genome, shared, rng, 0.35);
  }
  if (memory && data.scope !== 'dex') {
    population[20] = JSON.parse(memory.genes);
    for (let i = 21; i < 24; i++)
      population[i] = offspring(population[20], parent?.genes ?? prior.genome, rng, 0.35);
  }
  const run = arena(population, data.episodes, { seed });
  if (!run.candidate) return { status: 'insufficient-data', day: data.day };
  const genes = run.candidate.genome;
  const assessment = assessCandidate(genes, data.episodes);
  const metrics = assessment.result;
  if (!metrics) return { status: 'insufficient-data', day: data.day };
  const record = generationRecord({
    generation: (parent?.generation ?? 0) + 1,
    genes,
    datasetId: data.id,
    previous: parent?.id ?? null,
    parentIds: parent ? [parent.id] : [],
    metrics,
  });
  const stale = metrics.stale > 0 || assessment.baseline.stale > 0;
  return {
    scope: data.scope,
    tree:
      data.scope === 'dex'
        ? { rounds: run.lineage, round: run.candidate.round, rank: run.candidate.rank }
        : undefined,
    lesson: data.scope === 'dex' ? study(genes, data.episodes) : undefined,
    quote: data.quote ?? 'USDC',
    assisted,
    lineage,
    memoryGeneration: memory?.generation,
    sources: data.sources,
    counts: metrics.counts,
    stale: metrics.stale,
    baselineStale: assessment.baseline.stale,
    unfilled: metrics.unfilled,
    day: data.day,
    record,
    status:
      data.scope === 'dex'
        ? 'research-only'
        : stale || metrics.score === null || assessment.baseline.score === null
          ? 'limited-sample'
          : assessment.status,
    baseline: assessment.baseline,
    curves: assessment.curves,
    prior,
    trace: run.history.map((h) => ({
      round: h.generation,
      train: h.training.score,
      validation: h.bestValidation,
    })),
    validation: run.candidate.validation,
    rounds: run.history.length,
    wins: metrics.wins,
    xp: data.scope === 'dex' ? 0 : 40 + (!stale && assessment.status === 'passed-paper-holdout' ? 20 : 0),
    promotion: false,
  };
}
