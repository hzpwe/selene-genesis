import { review } from './intrahour.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const scan = {
  now: 9000000,
  source: { pool: 'A', created: 60000 },
  bars: [120, 180, 240, 300, 360].map((t) => ({ t, open: 1, price: 1.04 })),
};
test('decisions see only settled evidence and change after enough matching observations', () => {
  const { moves, history } = review(scan);
  assert.deepEqual(
    moves.map((m) => m.enter),
    [false, false, false, true, true],
  );
  assert.equal(moves[4].net, null);
  assert.equal(history.length, 4);
  assert.deepEqual(review(scan, history), { moves, history });
  const other = review(
    { ...scan, source: { pool: 'B', created: 60000 }, bars: [{ t: 420, open: 1, price: 1.04 }] },
    history,
  );
  assert.equal(other.moves[0].count, 4);
  assert.equal(other.moves[0].enter, true);
});
test('a later loss changes only later decisions and 1% on both sides is charged', () => {
  const copy = structuredClone(scan);
  copy.bars[4].price = 0.5;
  const result = review(copy);
  assert.equal(result.moves[3].enter, true);
  assert.equal(result.moves[3].net, 0.5 * 0.99 * 0.99 - 1);
  assert.equal(result.moves[4].enter, false);
  assert.equal(result.moves[4].count, 0);
  assert.ok(review({ ...copy, bars: [{ t: 420, open: 1, price: 1.05 }] }, result.history).moves[0].mean < 0);
});
test('missing minutes, unclosed candles and entries after 60 min cannot add evidence', () => {
  const later = { ...scan, bars: scan.bars.map((b) => ({ ...b, t: b.t + 3540 })) };
  assert.equal(review(later).moves.length, 0);
  assert.equal(review({ ...scan, now: 200000 }).history.length, 1);
  assert.equal(review({ ...scan, bars: [scan.bars[0], scan.bars[3]] }).history.length, 0);
});
import replay from './snapshots/xpay-sol.json' with { type: 'json' };
test('SOL replay reveals no later candle when stepping, preserving decision and timing', () => {
  const full = review(replay);
  for (let n = 1; n < replay.bars.length; n++) {
    const step = review({ ...replay, bars: replay.bars.slice(0, n) });
    const last = step.moves.at(-1);
    assert.deepEqual(last, { ...full.moves[n - 1], net: null });
    assert.ok(step.history.every((r) => r.at <= last.t));
  }
  assert.ok(full.moves.some((m) => m.enter));
  assert.ok(full.moves.some((m) => !m.enter && m.count >= 3));
  assert.equal(full.history.length, 58 + 54 + 49);
  assert.ok(full.moves.every((m) => (m.t + m.minutes * 60) * 1000 <= replay.source.created + 3600000));
});
