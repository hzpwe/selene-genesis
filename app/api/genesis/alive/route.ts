import { megafilter } from '@/lib/coingecko';
import { issue } from '@/lib/ticket';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const WSOL = 'So11111111111111111111111111111111111111112';
// Pump.fun and PumpSwap coins up to ten minutes old that people really trade:
// market cap from $5k, liquidity from $2k, busiest first (CoinGecko megafilter).
export async function GET() {
  const lists = await Promise.all([megafilter('stretch'), megafilter('stretch2')]);
  const seen = new Set<string>(), now = Date.now();
  const coins = lists.flat().flatMap((p) => {
    const created = Date.parse(p.created);
    if (p.quote !== WSOL || !['pump-fun', 'pumpswap'].includes(p.dex) || !(now - created < 1200000) || seen.has(p.mint)) return [];
    // Pools of tokens that were not launched on pump.fun are mostly traps with painted volume. A $2M cap in ten minutes is one too.
    if (!p.mint.endsWith('pump') || (p.mcap || p.fdv) > 2_000_000) return [];
    seen.add(p.mint);
    const name = String(p.sym || '').replace(/[^a-zA-Z0-9._$-]/g, '').slice(0, 20) || p.mint.slice(0, 6);
    const coin = { name, pool: p.pool, created, mint: p.mint, venue: p.dex };
    return [{ ...coin, cap: Math.round(p.mcap || p.fdv), liquidity: Math.round(p.liq), buys: p.b5, sells: p.s5, buyers: p.buyers5, change5: p.pc5, ticket: issue(coin) }];
  });
  return Response.json({ now, coins }, { status: lists[0].length ? 200 : 503, headers: { 'Cache-Control': 'public, max-age=5, s-maxage=20' } });
}
