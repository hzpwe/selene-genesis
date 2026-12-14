import test from 'node:test';
import assert from 'node:assert/strict';
import { assessCandidate, exportGenes } from './validation.mjs';
import { genome } from './core.mjs';
test('no evidence no export', () => {
  assert.equal(assessCandidate(genome(), []).status, 'insufficient-data');
  assert.equal(exportGenes(genome(), null, true), null);
});
test('sharing requires consent', () =>
  assert.equal(exportGenes(genome(), { status: 'passed-paper-holdout' }), null));
test('export excludes wallet metadata', () => {
  const x = exportGenes({ ...genome(), wallet: 'private' }, { status: 'passed-paper-holdout' }, true);
  assert.equal(x.genes.wallet, undefined);
});
test('the two curves include every holdout slot, use the same zero and reconcile with final net returns', () => {
  const episodes = Array.from({ length: 120 }, (_, i) => ({
    start: i * 240,
    flow: i % 2 ? 0.63 : 0.94,
    turnover: 40000,
    path: [
      { t: 0, price: 100 },
      { t: 60, price: i % 2 ? 101 : 99 },
    ],
  }));
  const { curves, result, baseline } = assessCandidate(genome({ minFlow: 0.5 }), episodes);
  assert.equal(curves.agent.length, 25);
  assert.equal(curves.baseline.length, 25);
  assert.equal(curves.agent[0], 0);
  assert.equal(curves.baseline[0], 0);
  assert.equal(curves.agent.at(-1), result.return);
  assert.equal(curves.baseline.at(-1), baseline.return);
  assert.notDeepEqual(curves.agent, curves.baseline);
  episodes[0].path[1].price = 400;
  assert.deepEqual(assessCandidate(genome({ minFlow: 0.5 }), episodes).curves, curves);
});
