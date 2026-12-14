import test from 'node:test';
import assert from 'node:assert/strict';
import { dataset, DAY, symbols, basket } from './market.mjs';
import { settle } from './forward.mjs';
import { blend } from './community.mjs';
import { genome } from './core.mjs';
import { simulate } from './run.mjs';
const day = 20000 * DAY;
const plan = { generation: 1, scope: 'sol', day, locked: new Date(day - 1), genes: JSON.stringify(genome()) };
function rows(count = 1440, step = 60000, from = day) {
  return Array.from({ length: count }, (_, i) => {
    const t = from + i * step;
    return [t, 100, 102, 99, 101, 500, t + step - 1, 50000, 10, 490, 47000];
  });
}
const d = dataset(rows(), day);
test('forward plan must be locked before a complete matching UTC day', () => {
  for (const changes of [{ locked: new Date(day) }, { day: day + DAY }, { scope: 'dex' }, { scope: 'meme' }])
    assert.throws(() => settle(d, { ...plan, ...changes }, 1000));
  assert.throws(() => settle(d, plan, 1000, day + DAY - 1));
  assert.throws(() => settle({ ...d, episodes: d.episodes.slice(1) }, plan, 1000));
  assert.throws(() => settle(d, plan, -1));
});
test('order size, turnover gate, impact, compounding and journal reconcile', () => {
  const r = settle(d, plan, 1000, day + DAY);
  assert.equal(r.journal.length, 360);
  assert.equal(r.journal[0].reason, 'target');
  assert.equal(r.journal[0].order, 50);
  assert.ok(Math.abs(r.journal[0].cost - 50 * 1.01 * 0.003) < 1e-10);
  assert.ok(r.journal[1].order > 50);
  assert.ok(Math.abs(r.journal.reduce((v, t) => v + t.pnl, 1000) - r.balance) < 1e-8);
  assert.equal(r.passed, false);
  assert.equal(settle(d, plan, 100000).journal.length, 0);
});
test('meme forward only uses final day and sizes all four legs from one opening balance', () => {
  const data = basket(Object.fromEntries(symbols.map((s) => [s, rows(864, 300000, day - 2 * DAY)])), day);
  const r = settle(data, { ...plan, scope: 'meme' }, 1000);
  assert.equal(r.journal.length, 288);
  assert.equal(r.journal[0].start, day / 1000 + 300);
  assert.ok(r.journal.slice(0, 4).every((t) => t.order === 50));
});
test('shared seed requires five samples and excludes all ancillary data', () => {
  const sample = { ...genome({ maxHold: 999 }), wallet: 'secret', uid: 'secret' };
  assert.equal(blend(Array(4).fill(sample)), null);
  const shared = blend(Array(5).fill(sample));
  assert.deepEqual(Object.keys(shared), Object.keys(genome()));
  assert.equal(shared.maxHold, 180);
  const a = simulate(d, null, null, shared);
  assert.equal(a.assisted, true);
  assert.ok(!JSON.stringify(a).includes('secret'));
  assert.equal(simulate(d).assisted, false);
});
