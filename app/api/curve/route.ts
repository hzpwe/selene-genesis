import { NextResponse } from 'next/server';
import bs58 from 'bs58';

// pump.fun bonding curve accounts read straight from Solana (Helius RPC):
// creator, Mayhem mode and the cashback flag, which no market API reports.
// Layout: 8 discriminator, 5 × u64 reserves/supply, complete (bool), creator (32 bytes), is_mayhem_mode (bool) at 81;
// the cashback flag sits at byte 124 (checked against coins Axiom marks as 0.3% cashback and coins without it).
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const cache = new Map<string, any>();
export async function GET(req: Request) {
  const key = process.env.HELIUS_API_KEY; if (!key) return NextResponse.json({ ok: false, why: 'no key' });
  const u = new URL(req.url), pools = (u.searchParams.get('p') || '').split(',').filter(p => ADDR.test(p)).slice(0, 100), raw = u.searchParams.get('raw') === '1';
  const todo = pools.filter(p => raw || !cache.has(p));
  if (todo.length) {
    const r = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [todo, { encoding: 'base64' }] }) }).then(r => r.json()).catch(() => null);
    const vals = r?.result?.value || [];
    todo.forEach((p, i) => {
      const v = vals[i]; if (!v?.data?.[0]) { cache.set(p, null); return; }
      const b = Buffer.from(v.data[0], 'base64');
      const out: any = { len: b.length, complete: b[48] === 1, creator: b.length >= 81 ? bs58.encode(b.subarray(49, 81)) : null, mayhem: b.length > 81 ? b[81] === 1 : false, cashback: b.length > 124 ? b[124] === 1 : false, flags: [...b.subarray(81, Math.min(b.length, 90))] };
      if (raw) out.hex = b.toString('hex');
      cache.set(p, out); if (cache.size > 20000) cache.delete(cache.keys().next().value!);
    });
  }
  const res: Record<string, any> = {}; pools.forEach(p => res[p] = cache.get(p) ?? null);
  return NextResponse.json({ ok: true, curves: res });
}
