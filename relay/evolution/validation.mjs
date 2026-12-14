import { genome, evaluate } from './core.mjs';
import { splitEpisodes } from './replay.mjs';
// Pure assessment; caller must enforce one-time holdout consumption in persistent storage.
export function assessCandidate(candidate, episodes) {
  const { test } = splitEpisodes(episodes);
  if (test.length < 20) return { status: 'insufficient-data', promotion: false };
  // Collect marks only for the two final evaluations, never during selection.
  const agent = [0],
    reference = [0];
  const result = evaluate(genome(candidate), test, { curve: agent }),
    baseline = evaluate(genome(), test, { curve: reference });
  const passed =
    result.score !== null &&
    baseline.score !== null &&
    result.score > baseline.score &&
    result.return > 0 &&
    result.drawdown <= 0.15;
  return {
    curves: { agent, baseline: reference },
    status: passed ? 'passed-paper-holdout' : 'not-validated',
    result,
    baseline,
    promotion: false,
  };
}
// Share only bounded numerical parameters; never wallet addresses, transactions or identity.
export function exportGenes(candidate, assessment, optIn = false) {
  if (!optIn || assessment?.status !== 'passed-paper-holdout') return null;
  return { version: 1, genes: genome(candidate) };
}
