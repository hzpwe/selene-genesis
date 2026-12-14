import { NextResponse } from 'next/server';
// Images and socials for many coins at once: on-chain metadata from Helius (DAS), then the coin's own JSON for X / Telegram / site
export const maxDuration = 20;
type M = { img?: string; x?: string; tg?: string; web?: string; uri?: string };
const cache = new Map<string, { t: number; v: M | null }>();
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const url = (v: any) => typeof v === 'string' && /^https?:\/\//.test(v) ? v.slice(0, 300) : undefined;
const gw = (u?: string) => u?.replace(/^https?:\/\/(cf-)?ipfs\.io\/ipfs\//, 'https://ipfs.io/ipfs/').replace(/^ipfs:\/\//, 'https://ipfs.io/ipfs/');
async function json(u: string, ms: number) { const c = new AbortController(), tm = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(tm); } }
export async function GET(req: Request) {
  const key = process.env.HELIUS_API_KEY;
  const mints = [...new Set((new URL(req.url).searchParams.get('m') || '').split(',').filter(m => B58.test(m)))].slice(0, 40);
  const out: Record<string, M | null> = {}, todo: string[] = [];
  for (const m of mints) { const h = cache.get(m); if (h && Date.now() - h.t < (h.v ? 6 * 3600_000 : 60_000)) out[m] = h.v; else todo.push(m); }
  if (todo.length && key) {
    const r = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAssetBatch', params: { ids: todo } }) }).then(r => r.json()).catch(() => null);
    const assets: any[] = r?.result || [];
    await Promise.all(todo.map(async (m, i) => {
      const a = assets.find(x => x?.id === m) || assets[i];
      if (!a) { out[m] = null; cache.set(m, { t: Date.now(), v: null }); return; }
      const c = a.content || {}, uri = url(c.json_uri);
      const v: M = { img: gw(url(c.links?.image) || url(c.files?.[0]?.cdn_uri) || url(c.files?.[0]?.uri)), uri };
      const j = uri ? await json(gw(uri)!, 3500) : null;
      if (j) { v.img = v.img || gw(url(j.image)); v.x = url(j.twitter) || url(j.extensions?.twitter); v.tg = url(j.telegram) || url(j.extensions?.telegram); v.web = url(j.website) || url(j.extensions?.website); }
      out[m] = v; cache.set(m, { t: Date.now(), v: j || !uri ? v : null });
    }));
    if (cache.size > 5000) for (const k of [...cache.keys()].slice(0, 1000)) cache.delete(k);
  }
  return NextResponse.json({ ok: true, meta: out });
}
