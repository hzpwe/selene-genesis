import { createHash } from 'node:crypto';
import { DAY, lastDay } from './market.mjs';

import { freshPair } from './launch-window.mjs';
const root = 'https://api.geckoterminal.com/api/v2/networks/solana/';
const wsol = 'So11111111111111111111111111111111111111112';
const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const token = (r, key) => r?.relationships?.[key]?.data?.id?.match(/^solana_(.+)$/)?.[1];
const cached = new Map();
let queue = Promise.resolve(),
  nextRequest = 0,
  blockedUntil = 0;
export class RateLimit extends Error {}
async function read(path, request, ttl) {
  const prev = cached.get(path);
  if (request === fetch && prev?.expires > Date.now()) return prev.promise;
  const download = async () => {
    if (request === fetch) {
      if (Date.now() < blockedUntil) throw new RateLimit();
      const wait = nextRequest - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      nextRequest = Date.now() + 2200;
    }
    const key = process.env.COINGECKO_API_KEY?.trim();
    const demo = process.env.COINGECKO_PLAN?.trim().toLowerCase() === 'demo';
    const base = !key ? root : demo
      ? 'https://api.coingecko.com/api/v3/onchain/networks/solana/'
      : 'https://pro-api.coingecko.com/api/v3/onchain/networks/solana/';
    const r = await request(base + path, {
      redirect: 'error',
      headers: key ? { [demo ? 'x-cg-demo-api-key' : 'x-cg-pro-api-key']: key } : {},
      next: { revalidate: ttl / 1000 },
      signal: AbortSignal.timeout(6500),
    });
    if (r.status === 429) {
      const retry = r.headers.get('retry-after');
      const delay = Number(retry) * 1000 || Date.parse(retry) - Date.now() || 60000;
      if (request === fetch) blockedUntil = Date.now() + Math.max(60000, delay);
      throw new RateLimit();
    }
    if (!r.ok) throw Error('DEX data unavailable');
    return r.json();
  };
  if (request !== fetch) return download();
  const promise = queue.then(download);
  queue = promise.then(
    () => {},
    () => {},
  );
  if (cached.size >= 24) cached.delete(cached.keys().next().value);
  cached.set(path, { expires: Date.now() + ttl, promise });
  try {
    return await promise;
  } catch (error) {
    if (cached.get(path)?.promise === promise) cached.delete(path);
    throw error;
  }
}

export function pools(payload, venue, until) {
  if (!Array.isArray(payload?.data)) throw Error('Missing pool list');
  return payload.data.flatMap((r) => {
    const a = r?.attributes,
      mint = token(r, 'base_token'),
      pool = a?.address,
      created = Date.parse(a?.pool_created_at);
    if (
      r?.relationships?.dex?.data?.id !== venue ||
      token(r, 'quote_token') !== wsol ||
      !address.test(pool ?? '') ||
      !address.test(mint ?? '') ||
      !Number.isFinite(created) ||
      created > until
    )
      return [];
    if (venue === 'pumpswap' && !mint.endsWith('pump')) return [];
    const name =
      String(a.name ?? '')
        .split(' / ')[0]
        .replace(/[^a-zA-Z0-9._$-]/g, '')
        .slice(0, 20) || mint.slice(0, 6);
    const volume = Number(a.volume_usd?.h24);
    const cap = Number(a.market_cap_usd);
    return [{ name, mint, pool, venue, created, cap:Number.isFinite(cap)&&cap>0?cap:null, volume: Number.isFinite(volume) && volume > 0 ? volume : 0 }];
  });
}

export async function launches(request = fetch) {
  const payload = await read('new_pools', request, 60000);
  const now = Date.now();
  return pools(payload, 'pump-fun', now)
    .filter((p) => now - p.created < 3600000)
    .sort((a, b) => b.created - a.created)
    .slice(0, 8);
}

export function selectPools(swap, curve, day) {
  const until = day + DAY - 4 * 3600000;
  const chosen = [];
  for (const [venue, list, limit] of [
    ['pumpswap', swap, 3],
    ['pump-fun', curve, 1],
  ]) {
    const ranked = pools(list, venue, until)
      .filter((p) => p.volume > 0 && p.created >= day - 6 * DAY)
      .sort((a, b) => b.volume - a.volume || a.pool.localeCompare(b.pool));
    for (const item of ranked) {
      if (chosen.filter((p) => p.venue === venue).length >= limit) break;
      if (!chosen.some((p) => p.mint === item.mint || p.pool === item.pool)) chosen.push(item);
    }
  }
  if (chosen.length !== 4) throw Error('Not enough distinct recent pools');
  return chosen;
}

function series(pool, payload, from, to, interval=60) {
  const rows = payload?.data?.attributes?.ohlcv_list;
  if (
    payload?.meta?.base?.address !== pool.mint ||
    payload?.meta?.quote?.address !== wsol ||
    !Array.isArray(rows)
  )
    throw Error('Wrong pool candles');
  const bars = new Map();
  for (const row of rows) {
    if (!Array.isArray(row)) throw Error('Malformed candle');
    const [t, open, high, low, close, volume] = row;
    if (!Number.isSafeInteger(t) || t % interval) throw Error('Invalid timestamp');
    if (t < from || t >= to || t * 1000 < pool.created) continue;
    if (
      bars.has(t) ||
      ![open, high, low, close, volume].every(Number.isFinite) ||
      low <= 0 ||
      high < Math.max(open, close) ||
      low > Math.min(open, close) ||
      volume < 0
    )
      throw Error('Invalid DEX candle');
    bars.set(t, { open, high, low, close, volume });
  }
  if (!bars.size) throw Error('Empty DEX window');
  return bars;
}

// Native OHLCV has no taker-side field. Close location is a separate momentum feature.
export function dexDataset(selected, payloads, day) {
  if (selected.length !== 4 || !Number.isSafeInteger(day) || day % DAY) throw Error('Incomplete DEX inputs');
  const to = (day + DAY) / 1000,
    from = to - 960 * 60;
  const maps = selected.map((pool, i) => series(pool, payloads[i], from, to));
  const episodes = [];
  for (let t = from; t < to; t += 240) {
    const start = t + 60;
    const legs = maps.map((bars, j) => {
      const s = bars.get(t),
        entry = bars.get(start),
        symbol = selected[j].pool;
      if (!freshPair(selected[j].created, start * 1000) || !s?.volume)
        return { symbol, start, missing: true };
      const flow = s.high === s.low ? 0 : (s.close - s.low) / (s.high - s.low);
      const turnover = s.volume;
      if (!entry?.volume) return { symbol, start, flow, turnover, entryVolume: 0, missing: true };
      const path = [{ t: 0, price: entry.open }];
      for (let k = 1; k <= 3; k++) {
        const bar = bars.get(t + 60 * k);
        const volume = bar?.volume ?? 0;
        path.push({
          t: 60 * k,
          volume,
          price: volume ? bar.close : path.at(-1).price,
        });
      }
      return { symbol, start, flow, turnover, entryVolume: entry.volume, path };
    });
    episodes.push({ start, legs, dex: true, quote: 'SOL' });
  }
  const sources = selected.map(({ name, mint, pool, venue, created }, i) => ({
    name,
    mint,
    pool,
    venue,
    created,
    bars: maps[i].size,
  }));
  const id = createHash('sha256')
    .update(JSON.stringify(['dex-sol-v2', day, sources, episodes]))
    .digest('hex');
  return { scope: 'dex', quote: 'SOL', day, sources, episodes, id };
}
let pending;
export async function dexMarket(day = lastDay(), request = fetch) {
  if (request === fetch && pending?.day === day && pending.until > Date.now()) return pending.promise;
  const promise = (async () => {
    const [swap, curve] = await Promise.all([
      read('dexes/pumpswap/pools', request, 600000),
      read('dexes/pump-fun/pools', request, 600000),
    ]);
    const selected = selectPools(swap, curve, day);
    const payloads = await Promise.all(
      selected.map((p) =>
        read(
          'pools/' +
            p.pool +
            '/ohlcv/minute?aggregate=1&limit=1000&currency=token&before_timestamp=' +
            (day + DAY) / 1000,
          request,
          600000,
        ),
      ),
    );
    return dexDataset(selected, payloads, day);
  })();
  if (request === fetch) pending = { day, promise, until: Date.now() + 600000 };
  try {
    const data = await promise;
    if (pending?.promise === promise) pending.until = day + 2 * DAY;
    return data;
  } catch (e) {
    if (pending?.promise === promise) pending.until = Date.now() + 60000;
    throw e;
  }
}

// Use closed, traded minutes only. A gap must never become a synthetic candle.
export function launchMinutes(pool, payload, now) {
  const end = Math.floor(Math.min(now, pool.created + 3600000) / 60000) * 60;
  const bars = series(pool, payload, Math.ceil(pool.created / 1000), end);
  return [...bars]
    .filter(([, b]) => b.volume > 0)
    .sort(([a], [b]) => a - b)
    .map(([t, b]) => ({ t: t + 60, price: b.close, open: b.open, high: b.high, low: b.low }));
}

export async function scanLaunch(request = fetch, now = Date.now()) {
  const newest = (a,b) => Math.floor(b.created/30000)-Math.floor(a.created/30000)
    || (a.cap??Infinity)-(b.cap??Infinity) || b.created-a.created || b.volume-a.volume;
  const eligible = (payload) => ['pump-fun', 'pumpswap']
    .flatMap((venue) => pools(payload, venue, now))
    .filter((p) => freshPair(p.created, now) && p.volume > 0)
    .sort(newest);
  let recent = eligible(await read('new_pools', request, 30000));
  // Page 1 may consist entirely of pools too young for a closed minute.
  // Never page past errors, and never broaden the launch window or quote asset.
  if (!recent.some((p) => now - p.created >= 60000)) {
    const more = eligible(await read('new_pools?page=2', request, 30000));
    const unique = new Map([...more, ...recent].map((p) => [p.pool, p]));
    recent = [...unique.values()].sort(newest);
  }
  // One bounded OHLCV request per scan, shared by simultaneous viewers.
  const selected = recent.find(p => now - p.created >= 60000);
  const watch = recent.slice(0, 8).map(({ name, pool, created, mint, venue, cap }) => ({ name, pool, created, mint, venue, cap }));
  if (!selected) return { watch, bars: [], now };
  const { name, pool, created, venue, mint, cap } = selected;
  const candles = await read(
    'pools/' + pool + '/ohlcv/minute?aggregate=1&limit=61&currency=token',
    request,
    60000,
  );
  return {
    watch,
    now,
    source: { name, pool, created, venue, mint, cap },
    bars: launchMinutes(selected, candles, now),
  };
}

// Resolve the known launch directly in SOL, independently of the legacy USD experiment.
export async function firstHourReplay(request = fetch) {
  const { default: archive } = await import('./snapshots/dex-2026-12-13.json', { with: { type: 'json' } });
  const { name, pool, venue, mint, created } = archive.sources[0];
  const source = { name, pool, venue, mint, created };
  const now = created + 3600000;
  const candles = await read(
    'pools/' +
      pool +
      '/ohlcv/minute?aggregate=1&limit=61&currency=token&before_timestamp=' +
      Math.floor(now / 1000),
    request,
    86400000,
  );
  return { source, now, watch: [], bars: launchMinutes(source, candles, now) };
}

// Revisit only a previously screened launch, even if discovery no longer lists it.
export async function followLaunch(source, now, request=fetch) {
  if(!freshPair(source.created,now) || !address.test(source.pool) || !address.test(source.mint) ||
     !['pump-fun','pumpswap'].includes(source.venue)) throw Error('Ineligible observation');
  const candles=await read('pools/'+source.pool+'/ohlcv/minute?aggregate=1&limit=61&currency=token',request,60000);
  return {source,now,bars:launchMinutes(source,candles,now)};
}

export async function secondBars(source,now,request=fetch){
  if(!freshPair(source.created,now)||!address.test(source.pool)||!address.test(source.mint))throw Error('Invalid pool');
  const payload=await read('pools/'+source.pool+'/ohlcv/second?aggregate=1&limit=300&currency=token',request,6000);
  const end=Math.floor(now/1000);
  if(payload?.data?.attributes?.ohlcv_list?.length===0)return [];
  return [...series(source,payload,Math.max(end-600,Math.ceil(source.created/1000)),end,1)]
    .filter(([,b])=>b.volume>0).sort(([a],[b])=>a-b)
    .map(([t,b])=>({t:t+1,open:b.open,high:b.high,low:b.low,price:b.close,volume:b.volume}));
}
