// Helius: the pool's own on-chain history, straight from Solana.
// Gives what CoinGecko can't: global fees paid by traders, the launch bundle, developer sells.
const JITO = new Set(['96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5', 'HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe', 'Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY', 'ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49', 'DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh', 'ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt', 'DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL', '3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT']);
const cache = new Map<string, { t: number; v: any }>();

export type Chain = { ok: true; fees: number; tips: number; tx: number; wallets: number; buyers: number; sellers: number; bundle: number; dev: string | null; devSold: number; firstAt: number | null; full: boolean };

export async function poolChain(pool: string, mint: string): Promise<Chain | { ok: false; why: string }> {
  const key = process.env.HELIUS_API_KEY;
  if (!key) return { ok: false, why: 'no key' };
  const hit = cache.get(pool); if (hit && Date.now() - hit.t < 45_000) return hit.v;
  const txs: any[] = []; let before = '', full = false;
  for (let page = 0; page < 3; page++) {
    const r = await fetch(`https://api.helius.xyz/v0/addresses/${pool}/transactions?api-key=${key}&limit=100${before ? `&before=${before}` : ''}`, { cache: 'no-store' });
    if (!r.ok) { if (!txs.length) return { ok: false, why: `helius ${r.status}` }; break; }
    const j = await r.json(); if (!Array.isArray(j) || !j.length) { full = true; break; }
    txs.push(...j); before = j[j.length - 1].signature; if (j.length < 100) { full = true; break; }
  }
  const ok = txs.filter(t => !t.transactionError);
  let fees = 0, tips = 0; const wallets = new Set<string>(), buyers = new Set<string>(), sellers = new Set<string>();
  for (const t of ok) {
    fees += (t.fee || 0) / 1e9;
    for (const n of t.nativeTransfers || []) if (JITO.has(n.toUserAccount)) tips += (n.amount || 0) / 1e9;
    if (t.feePayer) wallets.add(t.feePayer);
    for (const x of t.tokenTransfers || []) if (x.mint === mint) {
      if (x.toUserAccount && x.toUserAccount !== pool && x.toUserAccount === t.feePayer) buyers.add(t.feePayer);
      if (x.fromUserAccount && x.fromUserAccount === t.feePayer) sellers.add(t.feePayer);
    }
  }
  // Oldest first: the creator pays for the first transaction; a bundle is many buyers in the launch slot(s)
  const asc = [...ok].sort((a, b) => (a.slot || 0) - (b.slot || 0));
  const dev = full && asc[0] ? asc[0].feePayer : null;
  let bundle = 0;
  if (full && asc.length) { const s0 = asc[0].slot, early = new Set<string>(); for (const t of asc) { if (t.slot > s0 + 1) break; for (const x of t.tokenTransfers || []) if (x.mint === mint && x.toUserAccount === t.feePayer && t.feePayer !== dev) early.add(t.feePayer); } bundle = early.size; }
  let devSold = 0;
  if (dev) for (const t of ok) for (const x of t.tokenTransfers || []) if (x.mint === mint && x.fromUserAccount === dev && t.feePayer === dev) devSold += x.tokenAmount || 0;
  const v: Chain = { ok: true, fees: fees + tips, tips, tx: ok.length, wallets: wallets.size, buyers: buyers.size, sellers: sellers.size, bundle, dev, devSold, firstAt: full && asc[0] ? asc[0].timestamp * 1000 : null, full };
  cache.set(pool, { t: Date.now(), v }); if (cache.size > 300) cache.delete(cache.keys().next().value!);
  return v;
}
