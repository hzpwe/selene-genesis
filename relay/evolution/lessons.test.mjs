import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closedCycles } from './cycles.mjs';
import { simulate } from './run.mjs';
import snapshot from './snapshots/dex-2026-12-13.json' with { type: 'json' };
const fill = (t, tok) => ({ t, tok, sol: 1 });
test('partial sales, unmatched sales and open positions are excluded', () => {
  assert.equal(closedCycles({ buys: [fill(2, 10)], sells: [fill(1, 8), fill(3, 6)] }).length, 0);
});
test('two round trips on one mint stay separate', () => {
  const a = closedCycles({ buys: [fill(5, 2), fill(1, 10)], sells: [fill(6, 2), fill(3, 4), fill(2, 6)] });
  assert.deepEqual(
    a.map((c) => c.sells.length),
    [2, 1],
  );
});
test('future prices cannot select the lesson', () => {
  const d = structuredClone(snapshot);
  for (const s of d.episodes.slice(192)) for (const l of s.legs) if (l.path) l.path[1].price *= 1.25;
  const select = (market) => {
    const { result, ...decision } = simulate(market).lesson;
    return decision;
  };
  assert.deepEqual(select(d), select(snapshot));
});
