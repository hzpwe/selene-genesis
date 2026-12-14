import { createHash } from 'node:crypto';
export const DAY = 86400000;
export const lastDay = (now = Date.now()) => Math.floor(now / DAY) * DAY - DAY;
const endpoint = 'https://data-api.binance.vision/api/v3/klines?symbol=SOLUSDC&interval=1m';
const number = (x) => (typeof x === 'number' || (typeof x === 'string' && x.trim()) ? Number(x) : NaN);

function parseBars(rows, day, now, count, interval) {
  if (
    !Number.isSafeInteger(day) ||
    day % DAY ||
    day < 0 ||
    day + count * interval > now ||
    !Array.isArray(rows) ||
    rows.length !== count
  )
    throw Error('Incomplete market day');
  const bars = rows.map((r, i) => {
    if (!Array.isArray(r) || r[0] !== day + i * interval || r[6] !== r[0] + interval - 1)
      throw Error('Invalid candle time');
    const [open, close, volume, buy] = [1, 4, 7, 10].map((k) => number(r[k]));
    if (
      ![open, close, volume, buy].every(Number.isFinite) ||
      open <= 0 ||
      close <= 0 ||
      volume < 0 ||
      buy < 0 ||
      buy > volume
    )
      throw Error('Invalid candle');
    return { open, close, volume, buy };
  });
  return bars;
}
export function dataset(rows, day, now = Date.now()) {
  const bars = parseBars(rows, day, now, 1440, 60000);
  const episodes = [];
  for (let i = 0; i < bars.length; i += 4) {
    const { volume, buy } = bars[i];
    const path = [
      { t: 0, price: bars[i + 1].open },
      ...[1, 2, 3].map((k) => ({ t: k * 60, price: bars[i + k].close, volume: bars[i + k].volume })),
    ];
    episodes.push({
      start: day / 1000 + (i + 1) * 60,
      flow: volume ? buy / volume : 0,
      turnover: volume,
      entryVolume: bars[i + 1].volume,
      path,
    });
  }
  const id = createHash('sha256')
    .update(JSON.stringify(['SOLUSDC', day, episodes]))
    .digest('hex');
  return { id, day, episodes, scope: 'sol', fx: bars.map(({ open, close }) => ({ open, close })) };
}

let pending;
export async function market(day = lastDay(), request = fetch) {
  if (request === fetch && pending?.day === day) return pending.promise;
  const get = async (start, limit) => {
    const response = await request(endpoint + '&startTime=' + start + '&limit=' + limit, {
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    });
    if (!response.ok) throw Error('Market unavailable');
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== limit) throw Error('Missing candles');
    return rows;
  };
  const promise = Promise.all([get(day, 720), get(day + DAY / 2, 720)]).then((parts) =>
    dataset(parts.flat(), day),
  );
  if (request === fetch) pending = { day, promise };
  try {
    return await promise;
  } catch (e) {
    if (pending?.promise === promise) pending = null;
    throw e;
  }
}

export const symbols = Object.freeze(['WIFUSDC', 'BONKUSDC', 'PENGUUSDC', 'TRUMPUSDC']);
export function basket(rows, day, now = Date.now()) {
  const from = day - 2 * DAY;
  const series = symbols.map((symbol) => parseBars(rows[symbol], from, now, 864, 300000));
  const episodes = [];
  for (let i = 0; i < 864; i += 4) {
    const start = from / 1000 + (i + 1) * 300;
    const legs = series.map((bars, j) => {
      const { volume, buy } = bars[i];
      const path = [
        { t: 0, price: bars[i + 1].open },
        ...[1, 2, 3].map((k) => ({ t: k * 300, price: bars[i + k].close, volume: bars[i + k].volume })),
      ];
      return {
        symbol: symbols[j],
        start,
        turnover: volume,
        flow: volume ? buy / volume : 0,
        entryVolume: bars[i + 1].volume,
        path,
      };
    });
    episodes.push({ start, legs });
  }
  const id = createHash('sha256')
    .update(JSON.stringify(['meme-usdc-v1', day, episodes]))
    .digest('hex');
  return { id, day, scope: 'meme', episodes };
}
let basketCache;
export async function memeMarket(day = lastDay(), request = fetch) {
  if (request === fetch && basketCache?.day === day) return basketCache.promise;
  const promise = Promise.all(
    symbols.map(async (symbol) => {
      const url =
        'https://data-api.binance.vision/api/v3/klines?symbol=' +
        symbol +
        '&interval=5m&startTime=' +
        (day - 2 * DAY) +
        '&limit=864';
      const r = await request(url, { signal: AbortSignal.timeout(20000), cache: 'no-store' });
      if (!r.ok) throw Error('Missing USDC market');
      return [symbol, await r.json()];
    }),
  ).then((parts) => basket(Object.fromEntries(parts), day));
  if (request === fetch) basketCache = { day, promise };
  try {
    return await promise;
  } catch (e) {
    if (basketCache?.promise === promise) basketCache = null;
    throw e;
  }
}
