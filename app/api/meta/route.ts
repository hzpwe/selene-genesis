import { NextResponse } from 'next/server';
// Coin metadata from its IPFS uri: socials (X, Telegram, website)
const cache = new Map<string, any>();
export async function GET(req: Request) {
  const uri = new URL(req.url).searchParams.get('uri') || '';
  if (!/^https:\/\/(ipfs\.io|gateway\.irys\.xyz|[a-z0-9.-]*ipfs[a-z0-9.-]*|metadata\.[a-z0-9.-]+|[a-z0-9-]+\.mypinata\.cloud)\//i.test(uri)) return NextResponse.json({ ok: false });
  if (cache.has(uri)) return NextResponse.json(cache.get(uri));
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 4000);
    const j = await fetch(uri, { signal: ctl.signal }).then(r => r.json()); clearTimeout(tm);
    const s = (v: any) => typeof v === 'string' && /^https?:\/\//.test(v) ? v.slice(0, 200) : undefined;
    const out = { ok: true, x: s(j.twitter), tg: s(j.telegram), web: s(j.website), image: s(j.image), desc: typeof j.description === 'string' ? j.description.slice(0, 200) : '' };
    cache.set(uri, out); if (cache.size > 3000) cache.delete(cache.keys().next().value!);
    return NextResponse.json(out);
  } catch { return NextResponse.json({ ok: false }); }
}
