// SOL balance of a wallet (Helius RPC, key stays on the server).
import { NextResponse } from 'next/server';
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export async function GET(req: Request) {
  const a = new URL(req.url).searchParams.get('a') || '';
  if (!ADDR.test(a)) return NextResponse.json({ ok: false }, { status: 400 });
  const rpc = process.env.HELIUS_API_KEY ? `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_API_KEY}` : process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
  try {
    const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [a] }), cache: 'no-store' });
    const j = await r.json(); return NextResponse.json({ ok: true, sol: (j.result?.value ?? 0) / 1e9 });
  } catch (e: any) { return NextResponse.json({ ok: false, error: String(e?.message || e) }); }
}
