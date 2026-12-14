import { NextResponse } from 'next/server';
// KOL names and photos from kolscan's public leaderboard, cached for 6 hours
let cache: { t: number; v: any[] } | null = null;
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export async function GET() {
  if (cache && Date.now() - cache.t < 6 * 3600_000) return NextResponse.json({ ok: true, kols: cache.v });
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 6000);
    const res = await fetch('https://kolscan.io/leaderboard', { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36', accept: 'text/html' }, cache: 'no-store' }); const html = await res.text(); clearTimeout(tm);
    if (!res.ok) return NextResponse.json({ ok: false, why: 'kolscan ' + res.status, kols: [] });
    const out = new Map<string, { w: string; name?: string; img?: string; x?: string }>();
    const parts = html.split(/\/account\//).slice(1);
    for (const seg0 of parts) {
      const w = seg0.match(/^([1-9A-HJ-NP-Za-km-z]{32,44})/)?.[1]; if (!w || !B58.test(w)) continue;
      const seg = seg0.slice(0, 2500), cur = out.get(w) || { w };
      const alt = seg.match(/alt="pfp ([^"]{1,40})"/); if (alt && !cur.name) cur.name = alt[1].replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'");
      const img = seg.match(/<img[^>]*alt="pfp[^"]*"[^>]*src="([^"]+)"/) || seg.match(/<img[^>]*src="([^"]+)"[^>]*alt="pfp/);
      if (img && !cur.img) { let s = img[1].replace(/&amp;/g, '&'); const u = s.match(/[?&]url=([^&]+)/); if (u) s = decodeURIComponent(u[1]); cur.img = s.startsWith('http') ? s : 'https://kolscan.io' + (s.startsWith('/') ? s : '/' + s); }
      const x = seg.match(/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})/); if (x && !cur.x && !/^(intent|share|home)$/i.test(x[1])) cur.x = x[1];
      out.set(w, cur);
    }
    const v = [...out.values()].filter(k => k.name).slice(0, 300);
    if (v.length) cache = { t: Date.now(), v };
    return NextResponse.json({ ok: v.length > 0, why: v.length ? undefined : 'no entries in html (' + html.length + ' bytes)', kols: v });
  } catch { return NextResponse.json({ ok: false, kols: cache?.v || [] }); }
}
