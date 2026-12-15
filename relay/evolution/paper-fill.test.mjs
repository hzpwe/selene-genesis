import test from 'node:test';
import assert from 'node:assert/strict';
import { paperFill } from './paper-fill.mjs';
const order = {
  cash: 1,
  units: 0,
  sell: false,
  amount: 0.5,
  bar: { price: 0.01, t: 120 },
  next: { open: 0.01, t: 180 },
  created: 60000,
  settings: { slip: 1, prio: 0.001, tip: 0.0005 },
};
test('SOL replay fees reconcile and closing never leaves phantom tokens', () => {
  const buy = paperFill(order);
  assert.equal(buy.cash, 0.5);
  assert.equal(buy.fee, 0.0065);
  assert.ok(Math.abs(buy.units - 49.35) < 1e-10);
  const sell = paperFill({ ...order, ...buy, amount: 100, sell: true, next: null });
  assert.equal(sell.units, 0);
  assert.ok(Math.abs(sell.cash - (0.5 + 0.4935 * 0.99 - 0.0015)) < 1e-10);
});
test('SOL replay rejects gaps, adverse slippage, missing funds and late entries', () => {
  for (const patch of [
    { amount: 3 },
    { amount: NaN },
    { amount: 0.0001 },
    { next: { open: 0.012, t: 180 } },
    { next: { open: 0.01, t: 240 } },
    { next: null },
    { bar: { t: 3660, price: 0.01 }, next: { t: 3720, open: 0.01 } },
    { sell: true, units: 3, amount: 100, next: { open: 0.009, t: 180 } },
  ])
    assert.ok(paperFill({ ...order, ...patch }).error);
});
