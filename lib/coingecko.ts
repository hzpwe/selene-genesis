// Доступ к CoinGecko API. Ключ живёт только на сервере (переменная COINGECKO_API_KEY).
// Без ключа используется публичный GeckoTerminal API: тот же формат, но меньше данных и жёсткие лимиты.

const KEY = process.env.COINGECKO_API_KEY || '';
const PLAN = (process.env.COINGECKO_PLAN || 'pro').toLowerCase();
const PRO = !!KEY && PLAN !== 'demo';

function root() {
  if (!KEY) return 'https://api.geckoterminal.com/api/v2';
  return PRO ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
}
function headers(): Record<string, string> {
  const h: Record<string, string> = { accept: 'application/json' };
  if (KEY) h[PRO ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = KEY;
  return h;
}

export const usingKey = () => !!KEY;
export const pro = () => PRO;

// Счётчик запросов за жизнь процесса, чтобы видеть расход ключа
export const usage = { calls: 0, since: Date.now() };

// path: путь onchain-эндпоинта (/networks/...) или общий (/simple/price) с флагом core
export async function cg(path: string, revalidate = 30, core = false): Promise<any> {
  const url = KEY ? root() + (core ? '' : '/onchain') + path : root() + path;
  usage.calls++;
  const res = await fetch(url, revalidate > 0 ? { headers: headers(), next: { revalidate } } : { headers: headers(), cache: 'no-store' });
  if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path.split('?')[0]}`);
  return res.json();
}

// Короткий кэш в памяти процесса поверх кэша Next
const mem = new Map<string, { t: number; v: any }>();
export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T | null> {
  const c = mem.get(key);
  if (c && Date.now() - c.t < ttlMs) return c.v;
  try { const v = await fn(); mem.set(key, { t: Date.now(), v }); if (mem.size > 3000) mem.delete(mem.keys().next().value!); return v; }
  catch { return c ? c.v : null; }
}

const num = (v: any) => (v == null ? 0 : +v || 0);

export type Pool = {
  pool: string; dex: string; sym: string; name: string; mint: string; quote: string; img: string | null;
  created: string; ageMin: number; liq: number; fdv: number; mcap: number; priceUsd: number;
  v5: number; v15: number; v1: number; v6: number; v24: number;
  b5: number; s5: number; b15: number; s15: number; b1: number; s1: number;
  buyers5: number; buyers1: number; sellers1: number; tr1: number;
  pc5: number; pc15: number; pc30: number; pc1: number; pc6: number; pc24: number;
  src: string[]; feeSol?: number;
};

// Разбор списка пулов (new_pools, trending_pools, megafilter, pools/multi)
export function parsePools(j: any, src = ''): Pool[] {
  const toks: Record<string, any> = {};
  (j.included || []).forEach((t: any) => { if (t.type === 'token') toks[t.id] = t.attributes; });
  const now = Date.now();
  return (j.data || []).filter((d: any) => d?.attributes?.address).map((d: any) => {
    const a = d.attributes, r = d.relationships || {};
    const bt = toks[r.base_token?.data?.id] || {};
    const tx = a.transactions || {}, vol = a.volume_usd || {}, pc = a.price_change_percentage || {};
    return {
      pool: a.address, dex: r.dex?.data?.id || '', sym: bt.symbol || (a.name || '').split(' / ')[0], name: bt.name || a.name,
      mint: bt.address || (r.base_token?.data?.id || '').replace('solana_', ''), quote: (r.quote_token?.data?.id || '').replace('solana_', ''),
      img: bt.image_url && !String(bt.image_url).includes('missing') ? bt.image_url : null,
      created: a.pool_created_at, ageMin: a.pool_created_at ? Math.max(0, (now - Date.parse(a.pool_created_at)) / 60000) : 0,
      liq: num(a.reserve_in_usd), fdv: num(a.fdv_usd), mcap: num(a.market_cap_usd), priceUsd: num(a.base_token_price_usd),
      v5: num(vol.m5), v15: num(vol.m15), v1: num(vol.h1), v6: num(vol.h6), v24: num(vol.h24),
      b5: tx.m5?.buys || 0, s5: tx.m5?.sells || 0, b15: tx.m15?.buys || 0, s15: tx.m15?.sells || 0, b1: tx.h1?.buys || 0, s1: tx.h1?.sells || 0,
      buyers5: tx.m5?.buyers || 0, buyers1: tx.h1?.buyers || 0, sellers1: tx.h1?.sellers || 0, tr1: tx.h1?.unique_traders || 0,
      pc5: num(pc.m5), pc15: num(pc.m15), pc30: num(pc.m30), pc1: num(pc.h1), pc6: num(pc.h6), pc24: num(pc.h24),
      src: src ? [src] : [],
    } as Pool;
  });
}

// ── Поиск пар ──────────────────────────────────────────────
// Мегафильтр (только платный план): свежие пулы Solana и пулы с импульсом за час, уже без подтверждённых ловушек.
export async function megafilter(kind: 'stretch' | 'stretch2' | 'fresh' | 'momentum' | 'whale'): Promise<Pool[]> {
  if (!PRO) return [];
  // stretch: как скринер — пулы до 10 минут, оценка от $5 тыс., ликвидность от $2 тыс., сначала самые активные
  const stretch = 'sort=h24_tx_count_desc&pool_created_hour_max=0.17&fdv_usd_min=5000&reserve_in_usd_min=2000&h24_volume_usd_min=1500';
  const q = kind === 'stretch' ? stretch + '&page=1' : kind === 'stretch2' ? stretch + '&page=2' : kind === 'fresh'
    ? 'sort=pool_created_at_desc&pool_created_hour_max=0.17&fdv_usd_min=4000&reserve_in_usd_min=1500&tx_count_min=10&tx_count_duration=1h'
    : kind === 'momentum'
      ? 'sort=h1_trending&pool_created_hour_min=0.5&pool_created_hour_max=24&reserve_in_usd_min=15000&price_change_percentage_min=10&price_change_percentage_duration=1h'
      : 'sort=m5_trending&pool_created_hour_max=72&reserve_in_usd_min=20000&h24_volume_usd_min=50000&buys_min=20&buys_duration=5m';
  const out = await cached('mf:' + kind, 25_000, async () => {
    const j = await cg(`/pools/megafilter?${kind === 'stretch2' ? '' : 'page=1&'}networks=solana&checks=no_honeypot&include_unknown_honeypot_tokens=true&include=base_token,dex&${q}`, 20);
    return parsePools(j, 'mf-' + kind);
  });
  return out || [];
}
export async function newPools(page = 1) {
  return (await cached('new:' + page, 20_000, async () => parsePools(await cg(`/networks/solana/new_pools?include=base_token,dex&page=${page}`, 20), 'new'))) || [];
}
export async function trendingPools() {
  return (await cached('trend', 60_000, async () => parsePools(await cg('/networks/solana/trending_pools?include=base_token,dex&duration=1h&page=1', 60), 'trend'))) || [];
}
// Что сейчас ищут на GeckoTerminal (по всем сетям, берём Solana)
export async function trendingSearch(): Promise<Set<string>> {
  const v = await cached('tsearch', 120_000, async () => {
    const j = await cg('/pools/trending_search?pools=10', 120);
    return (j.data || []).filter((d: any) => d.relationships?.network?.data?.id === 'solana').map((d: any) => d.attributes.address);
  });
  return new Set(v || []);
}
// Цена SOL в долларах (обычный, не onchain эндпоинт)
export async function solUsd(): Promise<number> {
  const v = await cached('sol', 60_000, async () => (await cg('/simple/price?ids=solana&vs_currencies=usd', 60, true)).solana.usd);
  return v || 0;
}

// ── Токен ─────────────────────────────────────────────────
export type Info = {
  top10: number | null; holders: number | null; dev: number | null; devAddr: string | null;
  mint: string | null; freeze: string | null; honeypot: string | null;
  gt: number | null; gtParts: Record<string, number> | null; verified: boolean;
  social: boolean; tags: string[]; img: string | null;
} | null;

export async function tokenInfo(mint: string): Promise<Info> {
  return cached('info:' + mint, 10 * 60_000, async () => {
    const a = (await cg(`/networks/solana/tokens/${mint}/info`, 600)).data?.attributes || {};
    const dist = a.holders?.distribution_percentage;
    return {
      top10: dist?.top_10 != null ? +dist.top_10 : null,
      holders: a.holders?.count ?? null,
      dev: a.developer_holding_percentage != null ? +a.developer_holding_percentage : null,
      devAddr: a.developer_address || null,
      mint: a.mint_authority ?? null, freeze: a.freeze_authority ?? null,
      honeypot: a.is_honeypot ?? null, gt: a.gt_score != null ? Math.round(+a.gt_score) : null,
      gtParts: a.gt_score_details || null, verified: !!a.gt_verified,
      social: !!(a.twitter_handle || (a.websites || []).length || a.telegram_handle),
      tags: [...(a.categories || [])].slice(0, 3), img: a.image_url && !String(a.image_url).includes('missing') ? a.image_url : null,
    };
  });
}

// ── Сделки в пуле (последние 300 за сутки) ─────────────────
export type Trade = { t: number; kind: 'buy' | 'sell'; usd: number; from: string };
export async function poolTrades(pool: string, minUsd = 0, ttl = 20_000): Promise<Trade[]> {
  return (await cached(`tr:${pool}:${minUsd}`, ttl, async () => {
    const j = await cg(`/networks/solana/pools/${pool}/trades${minUsd ? `?trade_volume_in_usd_greater_than=${minUsd}` : ''}`, 15);
    return (j.data || []).filter((d: any) => !d.attributes.is_anomalous).map((d: any) => ({ t: Date.parse(d.attributes.block_timestamp), kind: d.attributes.kind, usd: +d.attributes.volume_in_usd || 0, from: d.attributes.tx_from_address }));
  })) || [];
}

// ── Свечи пула ────────────────────────────────────────────
export type Candle = [number, number, number, number, number, number]; // время, открытие, макс, мин, закрытие, объём $
export async function candles(pool: string, tf: 'minute' | 'hour' = 'minute', aggregate = 1, limit = 60): Promise<Candle[]> {
  return (await cached(`oh:${pool}:${tf}:${aggregate}:${limit}`, 45_000, async () => {
    const j = await cg(`/networks/solana/pools/${pool}/ohlcv/${tf}?aggregate=${aggregate}&limit=${limit}&currency=usd`, 45);
    return (j.data?.attributes?.ohlcv_list || []).map((c: any[]) => c.map(Number)).reverse();
  })) || [];
}

// ── Держатели и трейдеры (платный план) ───────────────────
export async function topHolders(mint: string, n = 20) {
  if (!PRO) return null;
  return cached(`th:${mint}`, 5 * 60_000, async () => {
    const h = (await cg(`/networks/solana/tokens/${mint}/top_holders?holders=${n}`, 300)).data?.attributes?.holders || [];
    return h.map((x: any) => ({ addr: x.address, pct: +x.percentage || 0, usd: +x.value || 0, label: x.label }));
  });
}
export async function topTraders(mint: string, n = 10) {
  if (!PRO) return null;
  return cached(`tt:${mint}`, 5 * 60_000, async () => {
    const t = (await cg(`/networks/solana/tokens/${mint}/top_traders?traders=${n}`, 300)).data?.attributes?.traders || [];
    return t.map((x: any) => ({ addr: x.address, pnl: (+x.realized_pnl_usd || 0) + (+x.unrealized_pnl_usd || 0), buys: x.total_buy_count || 0, sells: x.total_sell_count || 0, bought: +x.total_buy_usd || 0, sold: +x.total_sell_usd || 0 }));
  });
}
export async function holdersChart(mint: string) {
  if (!PRO) return null;
  return cached(`hc:${mint}`, 30 * 60_000, async () => {
    const l = (await cg(`/networks/solana/tokens/${mint}/holders_chart?days=7`, 1800)).data?.attributes?.token_holders_list || [];
    return l.map((x: any) => [Date.parse(x[0]), +x[1]]);
  });
}

// Пулы по адресам: цена и ликвидность открытых позиций
export async function poolsMulti(pools: string[], fresh = false) {
  return parsePools(await cg(`/networks/solana/pools/multi/${pools.join(',')}?include=base_token`, fresh ? 0 : 10));
}
