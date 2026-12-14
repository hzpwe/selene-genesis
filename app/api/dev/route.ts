import { NextResponse } from 'next/server';
export const maxDuration = 20;
import { cg } from '@/lib/coingecko';
// A developer's previous launches: pump.fun's own list first, Helius on-chain history as the fallback
const cache = new Map<string, { t: number; v: any }>();
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const tmo = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
export async function GET(req: Request) {
  const addr = new URL(req.url).searchParams.get('addr') || '';
  if (!B58.test(addr)) return NextResponse.json({ ok: false });
  const hit = cache.get(addr); if (hit && Date.now() - hit.t < 10 * 60_000) return NextResponse.json(hit.v);
  let coins: any[] = [], src = '';
  const H = { accept: 'application/json', origin: 'https://pump.fun', referer: 'https://pump.fun/', 'user-agent': 'Mozilla/5.0' };
  for (const url of [`https://frontend-api-v3.pump.fun/coins/user-created-coins/${addr}?offset=0&limit=30&includeNsfw=true`, `https://frontend-api-v3.pump.fun/coins/search?searchTerm=&creator=${addr}&sort=created_timestamp&order=DESC&limit=30&offset=0&includeNsfw=true`]) {
    try {
      const r = await fetch(url, { headers: H, signal: tmo(2500), cache: 'no-store' }); if (!r.ok) continue;
      const j = await r.json(), arr = Array.isArray(j) ? j : j.coins || j.data || [];
      if (Array.isArray(arr) && arr.length) { coins = arr.map((c: any) => ({ mint: c.mint, sym: c.symbol, name: c.name, img: c.image_uri, t: c.created_timestamp, migrated: !!c.complete || !!c.pump_swap_pool || !!c.raydium_pool, mcap: c.usd_market_cap || 0, ath: c.ath_market_cap || 0 })); src = 'pump.fun'; break; }
    } catch {}
  }
  // Helius: walk the wallet's last 300 transactions; a launch mints the whole supply of a new …pump coin out of nothing
  let walletAge: number | null = null, scanned = 0, complete = false;
  if (!coins.length && process.env.HELIUS_API_KEY) {
    const seen = new Set<string>(); let before = '';
    try {
      for (let page = 0; page < 3; page++) {
        const r = await fetch(`https://api.helius.xyz/v0/addresses/${addr}/transactions?api-key=${process.env.HELIUS_API_KEY}&limit=100${before ? '&before=' + before : ''}`, { signal: tmo(6000), cache: 'no-store' });
        if (!r.ok) break; const j = await r.json(); if (!Array.isArray(j) || !j.length) { complete = true; break; }
        scanned += j.length; before = j[j.length - 1].signature; walletAge = (j[j.length - 1].timestamp || 0) * 1000;
        for (const t of j) {
          if (t.transactionError) continue;
          const made = (t.tokenTransfers || []).find((x: any) => !x.fromUserAccount && /pump$/.test(x.mint || '') && Number(x.tokenAmount) >= 1e8)
            || (t.type === 'CREATE' || t.type === 'TOKEN_MINT' ? (t.tokenTransfers || []).find((x: any) => /pump$/.test(x.mint || '')) : null);
          if (made && t.feePayer === addr && !seen.has(made.mint)) { seen.add(made.mint); coins.push({ mint: made.mint, t: (t.timestamp || 0) * 1000, migrated: null, mcap: null }); }
        }
        if (j.length < 100) { complete = true; break; }
      }
      src = 'helius';
    } catch {}
  }
  // names, images, market cap and migration status from CoinGecko's on-chain token data
  if (coins.length && src === 'helius') {
    try {
      const ids = coins.slice(0, 20).map(c => c.mint).join(',');
      const j = await cg(`/networks/solana/tokens/multi/${ids}?include=top_pools`, 300);
      const pools = new Map<string, string>(); for (const p of j?.included || []) pools.set(p.id, p.relationships?.dex?.data?.id || '');
      for (const tk of j?.data || []) { const a = tk.attributes || {}, c = coins.find(x => x.mint === a.address); if (!c) continue;
        const dexes = (tk.relationships?.top_pools?.data || []).map((p: any) => pools.get(p.id) || '');
        c.sym = a.symbol; c.name = a.name; c.img = a.image_url && a.image_url !== 'missing.png' ? a.image_url : undefined; c.mcap = Number(a.market_cap_usd || a.fdv_usd) || 0;
        c.migrated = dexes.length ? dexes.some((x: string) => x && !/pump-?fun/i.test(x)) : false; }
      src = 'helius+coingecko';
    } catch {}
  }
  const known = coins.filter(c => c.migrated !== null), mig = known.filter(c => c.migrated).length;
  const v = { ok: true, src, scanned, complete, walletAge, total: coins.length, migrated: mig, rate: known.length ? mig / known.length : null, coins: coins.slice(0, 15) };
  cache.set(addr, { t: Date.now(), v }); if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return NextResponse.json(v);
}
