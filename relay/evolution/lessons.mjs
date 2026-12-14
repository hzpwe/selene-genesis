import { evaluate } from './core.mjs';
import { splitEpisodes } from './replay.mjs';

// A separate challenger. A signal bucket is known before entry, unlike an exit reason.
export function study(genes, episodes) {
  const { train, validation, test } = splitEpisodes(episodes);
  const journal = [];
  evaluate(genes, train, { journal });
  const threshold = (1 + genes.minFlow) / 2;
  const groups = [
    ['Below threshold', (f) => f < threshold],
    ['At or above threshold', (f) => f >= threshold],
  ];
  const evidence = groups.map(([label, match]) => {
    const rows = journal.filter((t) => match(t.flow) && t.reason !== 'stale');
    return {
      label,
      count: rows.length,
      losses: rows.filter((t) => t.pnl < 0).length,
      mean: rows.reduce((s, t) => s + t.pnl / t.order, 0) / Math.max(1, rows.length),
    };
  });
  const i = evidence[0].mean <= evidence[1].mean ? 0 : 1;
  if (evidence.some((g) => g.count < 10) || evidence[i].mean >= 0) return { threshold, evidence };
  const filtered = (slots) => slots.map((s) => ({ ...s, legs: s.legs.filter((l) => !groups[i][1](l.flow)) }));
  const base = evaluate(genes, validation),
    alt = evaluate(genes, filtered(validation));
  const accepted =
    base.score != null &&
    alt.score != null &&
    !alt.stale &&
    !base.stale &&
    alt.score > base.score &&
    alt.drawdown <= base.drawdown;
  const result = accepted ? evaluate(genes, filtered(test)) : null;
  return { threshold, evidence, skip: evidence[i].label, accepted, result };
}
