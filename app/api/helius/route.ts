import { NextResponse } from 'next/server';
import { poolChain } from '@/lib/helius';

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
// On-chain check of one pool before she buys: fees, bundle, developer sells
export async function GET(req: Request) {
  const u = new URL(req.url), pool = u.searchParams.get('pool') || '', mint = u.searchParams.get('mint') || '';
  if (!ADDR.test(pool) || !ADDR.test(mint)) return NextResponse.json({ ok: false, why: 'pool and mint are required' }, { status: 400 });
  try { return NextResponse.json(await poolChain(pool, mint)); } catch (e: any) { return NextResponse.json({ ok: false, why: String(e?.message || e) }); }
}
