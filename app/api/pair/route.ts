// Подробности пары для панели: свечи, крупнейшие держатели, лучшие трейдеры, крупные сделки, рост числа держателей.
import { NextResponse } from 'next/server';
import { candles, topHolders, topTraders, poolTrades, holdersChart, tokenInfo } from '@/lib/coingecko';
export const dynamic = 'force-dynamic';
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: Request) {
  const u = new URL(req.url), pool = u.searchParams.get('pool') || '', mint = u.searchParams.get('mint') || '';
  if (!ADDR.test(pool) || !ADDR.test(mint)) return NextResponse.json({ error: 'pool and mint are required' }, { status: 400 });
  const [c, h, t, tr, hc, info] = await Promise.all([
    candles(pool, 'minute', 1, 60).catch(() => []), topHolders(mint, 10).catch(() => null), topTraders(mint, 8).catch(() => null),
    poolTrades(pool, 100).catch(() => []), holdersChart(mint).catch(() => null), tokenInfo(mint).catch(() => null),
  ]);
  return NextResponse.json({
    candles: c, holders: h, traders: t, info,
    trades: tr.slice(0, 14), holdersChart: hc ? hc.slice(-48) : null,
  });
}
