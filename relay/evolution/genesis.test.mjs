import test from 'node:test';
import assert from 'node:assert/strict';
import { dataset, market, DAY, lastDay } from './market.mjs';
import { simulate } from './run.mjs';
import { evaluate, genome } from './core.mjs';
import { verifyHistory } from './memory.mjs';

const day = 20000 * DAY;
const candles = () =>
  Array.from({ length: 1440 }, (_, i) => {
    const time = day + i * 60000;
    return [
      time,
      '100',
      '101',
      '99',
      i % 3 ? '100.5' : '100',
      '500',
      time + 59999,
      '50000',
      10,
      '490',
      '49000',
    ];
  });
test('UTC boundary, two consecutive batches and no forward-looking features', async () => {
  assert.equal(lastDay(day + DAY - 1), day - DAY);
  const rows = candles();
  rows[0][10] = '25000';
  rows[1][1] = '101';
  const d = await market(day, async (url) => {
    const start = (Number(new URL(url).searchParams.get('startTime')) - day) / 60000;
    return Response.json(rows.slice(start, start + 720));
  });
  assert.equal(d.episodes.length, 360);
  assert.equal(d.episodes[0].flow, 0.5);
  assert.equal(d.episodes[0].path[0].price, 101);
  assert.equal(d.episodes[0].start, day / 1000 + 60);
});
test('missing, overlapping, malformed and unfinished candles fail closed', async () => {
  const rows = candles();
  assert.throws(() => dataset(rows, day, day + DAY - 1));
  assert.throws(() => dataset(rows.slice(1), day));
  const bad = structuredClone(rows);
  bad[30] = bad[29];
  assert.throws(() => dataset(bad, day));
  rows[10][10] = '51000';
  assert.throws(() => dataset(rows, day));
  await assert.rejects(market(day, async () => new Response(null, { status: 429 })));
});
test('market turnover gates trades and reduces returns', () => {
  const e = {
    flow: 1,
    path: [
      { t: 0, price: 1 },
      { t: 60, price: 1.02 },
    ],
  };
  const result = (turnover) => evaluate(genome(), [{ ...e, turnover }]);
  assert.equal(result(499).trades, 0);
  assert.ok(result(500).return < result(50000).return);
  assert.throws(() => evaluate(genome(), [], { cost: -1 }));
});
test('selection, including seed, is independent of test candles', () => {
  const rows = candles();
  const first = simulate(dataset(rows, day));
  for (let i = 1152; i < 1440; i++) rows[i][4] = '99';
  const second = simulate(dataset(rows, day));
  assert.deepEqual(first.record.genes, second.record.genes);
  assert.notEqual(first.record.metrics.return, second.record.metrics.return);
  assert.equal(second.promotion, false);
});
test('replay is deterministic, inherits the previous candidate and excludes identity', () => {
  const d = dataset(candles(), day);
  const hint = { ok: true, closed: 50, wallet: 'never-save-me', holdMin: { med: 1 } };
  const a = simulate(d, hint);
  assert.equal(a.prior.observed[0], 'maxHold');
  assert.deepEqual(simulate(d, hint), a);
  assert.ok(!JSON.stringify(a).includes(hint.wallet));
  const b = simulate({ ...d, day: day + DAY }, null, a.record);
  assert.equal(b.record.generation, 2);
  assert.ok(verifyHistory([a.record, b.record]));
});
test('thin holdout is recorded without promotion or a bonus', () => {
  const rows = candles();
  for (let i = 1152; i < 1440; i++) rows[i][10] = '0';
  const r = simulate(dataset(rows, day));
  assert.equal(r.status, 'limited-sample');
  assert.equal(r.xp, 40);
  assert.equal(r.promotion, false);
});
