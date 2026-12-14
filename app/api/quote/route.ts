// Котировка Jupiter: есть ли маршрут, сколько токенов выйдет и какое проскальзывание.
import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
const SOL = 'So11111111111111111111111111111111111111112';
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, mint = q.get('mint') || '', side = q.get('side') || 'buy';
  const sol = Math.min(10, Math.max(0.001, +(q.get('sol') || 0.1)));
  const amount = q.get('amount');
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return NextResponse.json({ error: 'bad mint' }, { status: 400 });
  const params = side === 'buy'
    ? `inputMint=${SOL}&outputMint=${mint}&amount=${Math.round(sol * 1e9)}`
    : `inputMint=${mint}&outputMint=${SOL}&amount=${amount}`;
  try {
    const r = await fetch(`https://lite-api.jup.ag/swap/v1/quote?${params}&slippageBps=500&restrictIntermediateTokens=true`, { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok || j.error) return NextResponse.json({ ok: false, error: j.error || r.status });
    return NextResponse.json({ ok: true, inAmount: j.inAmount, outAmount: j.outAmount, impact: +j.priceImpactPct || 0, route: (j.routePlan || []).map((x: any) => x.swapInfo?.label).filter(Boolean) });
  } catch (e: any) { return NextResponse.json({ ok: false, error: String(e?.message || e) }); }
}
