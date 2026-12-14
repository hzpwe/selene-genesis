import test from 'node:test';
import assert from 'node:assert/strict';
import { basket, market, memeMarket, symbols, DAY } from './market.mjs';
import { splitEpisodes } from './replay.mjs';
import { simulate } from './run.mjs';
import { evaluate, genome } from './core.mjs';
const day = 20000 * DAY;
function fixture() {
  return Object.fromEntries(
    symbols.map((symbol) => [
      symbol,
      Array.from({ length: 864 }, (_, i) => {
        const t = day - 2 * DAY + 300000 * i;
        return [t, '100', '101', '99', '100.1', 10, t + 299999, '1000', 10, 10, '950'];
      }),
    ]),
  );
}
test('all five direct quotes use USDC and no fallback', async () => {
  const rows = fixture(),
    seen = [];
  const d = await memeMarket(day, async (url) => {
    const u = new URL(url);
    const symbol = u.searchParams.get('symbol');
    seen.push(symbol);
    assert.equal(u.searchParams.get('interval'), '5m');
    return Response.json(rows[symbol]);
  });
  assert.deepEqual(seen, ['WIFUSDC', 'BONKUSDC', 'PENGUUSDC', 'TRUMPUSDC']);
  assert.equal(d.scope, 'meme');
  const urls = [];
  await assert.rejects(
    market(day, async (url) => {
      urls.push(url);
      return new Response(null, { status: 503 });
    }),
  );
  assert.ok(urls.length && urls.every((url) => new URL(url).searchParams.get('symbol') === 'SOLUSDC'));
});
test('all legs use aligned, non-overlapping UTC partitions', () => {
  const rows = fixture();
  const d = basket(rows, day);
  const { train, validation, test } = splitEpisodes(d.episodes);
  for (const [i, set] of [train, validation, test].entries()) {
    assert.equal(set.length, 72);
    assert.equal(set[0].start, (day + (i - 2) * DAY) / 1000 + 300);
    assert.equal(set[0].legs.length, 4);
  }
  rows.WIFUSDC.pop();
  assert.throws(() => basket(rows, day));
  delete rows.WIFUSDC;
  assert.throws(() => basket(rows, day));
});
test('four concurrent legs size from opening equity, with turnover and empty-print controls', () => {
  const [slot] = basket(fixture(), day).episodes;
  const result = () => evaluate(genome(), [slot]);
  const expected = 0.2 * (1.001 * (1 - 0.002 - 0.005) - 1);
  assert.ok(Math.abs(result().return - expected) < 1e-10);
  slot.legs[0].entryVolume = 0;
  slot.legs[1].turnover = 499;
  slot.legs[2].path[2].volume = 0;
  slot.legs[2].path[3].volume = 0;
  const r = result();
  assert.equal(r.trades, 2);
  assert.equal(r.stale, 1);
  assert.equal(r.unfilled, 1);
});
test('changing only the final day cannot affect selected genes', () => {
  const rows = fixture();
  const a = simulate(basket(rows, day));
  for (const r of rows.TRUMPUSDC.slice(576)) r[4] = '99';
  const b = simulate(basket(rows, day));
  assert.deepEqual(a.record.genes, b.record.genes);
  assert.notEqual(a.record.metrics.return, b.record.metrics.return);
  assert.notEqual(a.record.datasetId, b.record.datasetId);
  assert.equal(a.counts.WIFUSDC, 72);
  assert.equal(a.promotion, false);
});
