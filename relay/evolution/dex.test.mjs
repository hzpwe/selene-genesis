import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dexDataset, launches, RateLimit, selectPools } from './dex.mjs';
import { simulate } from './run.mjs';
import { splitEpisodes } from './replay.mjs';
import { DAY } from './market.mjs';
const archive = JSON.parse(readFileSync(new URL('./snapshots/dex-2026-12-13.json', import.meta.url)));
const { day, sources } = archive;
const sol = 'So11111111111111111111111111111111111111112';
const from = day / 1000 + 28800;
const pools = sources.map((p) => ({ ...p, created: from * 1000 }));
const payloads = pools.map((p) => ({
  meta: { base: { address: p.mint }, quote: { address: sol } },
  data: { attributes: { ohlcv_list: Array.from({ length: 4 }, (_, i) => [from + i * 60, 2, 4, 1, 3, 10]) } },
}));
const fx = { scope: 'sol', day, fx: Array.from({ length: 1440 }, (_, i) => ({ open: i + 1, close: i + 2 })) };
test('archived research replay is reproducible and never earns XP', () => {
  const digest = createHash('sha256')
    .update(JSON.stringify(['dex-v1', day, sources, archive.episodes]))
    .digest('hex');
  assert.equal(archive.id, digest);
  const r = simulate(archive, null);
  assert.equal(r.status, 'research-only');
  assert.equal(r.xp, 0);
  assert.equal(r.promotion, false);
  assert.equal(r.record.metrics.trades, 24);
  assert.equal(
    Object.values(r.counts).reduce((a, b) => a + b),
    24,
  );
  assert.deepEqual(
    Object.values(splitEpisodes(archive.episodes)).map((a) => a.length),
    [144, 48, 48],
  );
});
test('native SOL entry and marks do not require FX', () => {
  const d = dexDataset(pools, payloads, day);
  const first = d.episodes[0].legs[0];
  assert.equal(d.quote, 'SOL');
  assert.equal(first.flow, 2 / 3);
  assert.equal(first.turnover, 10);
  assert.equal(first.path[0].price, 2);
  assert.equal(first.path[1].price, 3);
  assert.equal(first.path[3].price, 3);
  assert.ok(d.episodes[1].legs.every((e) => e.missing));
});
test('wrong quote, missing pool, duplicated bar and invalid FX fail closed', () => {
  for (const bad of ['quote', 'empty', 'duplicate']) {
    const copy = structuredClone(payloads);
    const rows = copy[0].data.attributes.ohlcv_list;
    if (bad === 'quote') copy[0].meta.quote.address = 'other';
    if (bad === 'empty') rows.length = 0;
    if (bad === 'duplicate') rows.push(rows[0]);
    assert.throws(() => dexDataset(pools, copy, day));
  }
  assert.throws(() => dexDataset(pools, payloads, { ...fx, fx: [] }));
});
test('pool discovery enforces venue, quote, time and distinct mints', () => {
  const data = pools.map((p) => ({
    attributes: {
      address: p.pool,
      pool_created_at: new Date(day).toISOString(),
      name: p.name,
      volume_usd: { h24: '125' },
    },
    relationships: {
      dex: { data: { id: p.venue } },
      base_token: { data: { id: 'solana_' + p.mint } },
      quote_token: { data: { id: 'solana_' + sol } },
    },
  }));
  assert.equal(selectPools({ data }, { data }, day).length, 4);
  data[1].relationships.base_token = data[0].relationships.base_token;
  assert.throws(() => selectPools({ data }, { data }, day));
});
test('rate limit is surfaced without generating data', async () => {
  await assert.rejects(
    launches(async () => new Response(null, { status: 429 })),
    RateLimit,
  );
});
test('future marks never change selection on a fixed pool universe', () => {
  const copy = structuredClone(archive);
  for (const slot of splitEpisodes(copy.episodes).test)
    for (const leg of slot.legs) if (!leg.missing) leg.path[1].price *= 0.5;
  const a = simulate(archive, null),
    b = simulate(copy, null);
  assert.deepEqual(a.record.genes, b.record.genes);
  assert.notEqual(a.record.metrics.return, b.record.metrics.return);
});
test('a late quote cannot reopen an expired pair', () => {
  const oldest = pools.map(p => ({...p, created:(from+60)*1000-3600000}));
  assert.ok(dexDataset(oldest,payloads,day).episodes[0].legs.every(l=>l.missing));
});
import {observe,decide} from './launch-agent.mjs';
test('launch agent only learns settled movements and deducts both fees',()=>{
  const bars=[1,2,2].map((price,t)=>({price,t}));
  const row=observe(bars,'pool',2);
  assert.ok(row.net<0);
  assert.equal(decide([row],1,true).count,0);
  assert.equal(decide([row],2,true).count,1);
});

test('evolution map references only actual elites from the preceding round', () => {
  const run = simulate(archive, null);
  const {rounds,round,rank}=run.tree;
  assert.equal(rounds.length,run.rounds);
  assert.deepEqual(rounds[round][rank].genes,run.record.genes);
  rounds.forEach((group,i)=>group.forEach(node=>{
    if(!i) assert.deepEqual(node.parents,[]);
    else {
      assert.ok(node.parents.length>=1);
      node.parents.forEach(k=>assert.ok(rounds[i-1][k]));
    }
  }));
});
