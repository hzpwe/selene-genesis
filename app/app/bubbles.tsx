'use client';
// Holder intelligence panel: draggable bubble map, clusters, KOL flow and dev trace — all from the live pump.fun stream
import { useEffect, useMemo, useRef, useState } from 'react';
import { live, stats, type Tok } from '@/lib/live';
import { KOL, KOL_META } from '@/lib/kol';

const SUPPLY = 1e9;
const pct = (b: number) => b / SUPPLY * 100;
const short = (w: string) => w.slice(0, 4) + '…' + w.slice(-4);
const ago = (t: number) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? `${Math.round(s)}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${(s / 3600).toFixed(1)}h`; };
const usd = (v: number) => v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`;
const PALS = [['#ff9bd2', '#6b3cff'], ['#8be9ff', '#2b5cff'], ['#ffd27a', '#ff4d6d'], ['#7dffb5', '#0b7a6b'], ['#c79bff', '#ff7ac6'], ['#ffb36b', '#7a2bff']];
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
const photo = (w: string) => { const m = KOL_META[w]; return m?.img || (m?.x ? `https://unavatar.io/x/${m.x}` : null); };
const isKol = (w: string) => KOL.has(w) || !!KOL_META[w];
let kolsLoaded: Promise<void> | null = null;
const loadKols = () => kolsLoaded ||= fetch('/api/kols').then(r => r.json()).then(j => { for (const k of j.kols || []) KOL_META[k.w] = { ...KOL_META[k.w], name: k.name, x: k.x || KOL_META[k.w]?.x, img: k.img || KOL_META[k.w]?.img }; }).catch(() => {});
const badImg = new Set<string>();
const devCache = new Map<string, any>();
const label = (w: string) => KOL_META[w]?.x ? '@' + KOL_META[w].x : KOL_META[w]?.name || short(w);

type Kind = 'bundle' | 'kol' | 'dev' | 'holder';
type Node = { w: string; p: number; kind: Kind; r: number; hx: number; hy: number; x: number; y: number; vx: number; vy: number };
const COL: Record<Kind, string> = { bundle: '#ff4d64', kol: '#c79bff', dev: '#ffc85a', holder: 'rgba(150,150,165,.3)' };

function Avatar({ w, size = 30 }: { w: string; size?: number }) {
  const src = photo(w), [a, b] = PALS[hash(w) % PALS.length];
  const [bad, setBad] = useState(false);
  if (src && !bad) return <img className="bm-av" src={src} alt="" width={size} height={size} onError={() => setBad(true)} />;
  return <span className="bm-av" style={{ width: size, height: size, background: `linear-gradient(135deg,${a},${b})` }}><svg viewBox="0 0 36 36"><circle cx="18" cy="14" r="6.5" fill="rgba(255,255,255,.85)" /><path d="M6 33c2-7 7-10 12-10s10 3 12 10" fill="rgba(255,255,255,.85)" /></svg></span>;
}

// Which wallets belong together: launch bundle, same-funder clusters, snipers
function groups(t: Tok) {
  const launch = new Set(t.partial || !t.firstBn ? [] : t.trades.filter(x => x.buy && x.w !== t.dev && x.bn === t.firstBn).map(x => x.w));
  const snipers = new Set(t.partial || !t.firstBn ? [] : t.trades.filter(x => x.buy && x.w !== t.dev && x.bn > t.firstBn && x.bn <= t.firstBn + 2).map(x => x.w));
  const own = (ws: Iterable<string>) => [...ws].reduce((a, w) => a + pct(t.bal.get(w) || 0), 0);
  const selling = (ws: Iterable<string>) => [...ws].filter(w => t.sellers.has(w)).length;
  const out: { kind: 'bundle' | 'funder' | 'sniper'; title: string; wallets: string[]; pct: number; selling: number; note: string }[] = [];
  if (launch.size >= 2) out.push({ kind: 'bundle', title: 'Launch bundle', wallets: [...launch], pct: own(launch), selling: selling(launch), note: 'Bought in the launch block' });
  if (snipers.size >= 2) out.push({ kind: 'sniper', title: 'Snipers', wallets: [...snipers], pct: own(snipers), selling: selling(snipers), note: 'Bought in blocks 1–2' });
  return out.sort((a, b) => b.pct - a.pct);
}

// The coin to show: her open position, else the coin she watches with the most life, else the busiest live coin
export function pickTok(mints: string[]): Tok | null {
  for (const m of mints) { const t = live.toks.get(m); if (t && t.bal.size) return t; }
  let best: Tok | null = null;
  live.toks.forEach(t => { if (!best || (t.trades.length > best.trades.length && Date.now() - t.last < 60_000)) best = t; });
  return best;
}

export default function Bubbles({ mint, mints = [] }: { mint?: string | null; mints?: string[] }) {
  const [tab, setTab] = useState<'map' | 'clusters' | 'kol' | 'dev'>('map');
  const [, tick] = useState(0);
  useEffect(() => { loadKols().then(() => tick(x => x + 1)); }, []);
  useEffect(() => { const iv = setInterval(() => { if (!document.hidden) tick(x => x + 1); }, 2500); return () => clearInterval(iv); }, []);
  const t = (mint && live.toks.get(mint)) || pickTok(mints);
  const g = t ? groups(t) : [];
  const s = t ? stats(t) : null;
  const hot = g.find(x => x.kind !== 'sniper' && x.pct >= 10);
  return <div className="card glow bm">
    <div className="bm-tabs" role="tablist">{([['map', 'Bubble Map'], ['clusters', 'Clusters'], ['kol', 'KOL Flow'], ['dev', 'Dev Trace']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}<span className={'bm-live' + (live.up || live.pumpUp ? ' on' : '')}><i />Live</span></div>
    {!t || !s ? <p className="fine bm-empty">Waiting for the first trades of new coins…</p> : <>
      <div className="bm-tok"><b>{t.sym}</b><span>{t.mig ? 'PumpSwap' : 'pump.fun'} · {ago(t.mig || t.born)} · {s.holders} holders · top 10 {s.top10.toFixed(0)}%</span></div>
      {hot && <div className="bm-alert"><b>⚠ Cluster found</b> — {hot.wallets.length} linked wallets hold <b>{hot.pct.toFixed(1)}%</b></div>}
      {tab === 'map' && <BubbleMap t={t} g={g} />}
      {tab === 'clusters' && <Clusters g={g} snipers={s.snipers} />}
      {tab === 'kol' && <KolFlow t={t} />}
      {tab === 'dev' && <DevTrace t={t} g={g} devPct={s.devPct} />}
    </>}
  </div>;
}

function BubbleMap({ t, g }: { t: Tok; g: ReturnType<typeof groups> }) {
  const W = 560, H = 470, svg = useRef<SVGSVGElement>(null), nodes = useRef<Node[]>([]), drag = useRef<Node | null>(null), wake = useRef<() => void>(() => {});
  const [hover, setHover] = useState<Node | null>(null), [, frame] = useState(0);
  const gKey = g.map(c => c.kind + c.wallets.join('')).join('|');
  const linked = useMemo(() => { const m = new Map<string, string[]>(); g.filter(x => x.kind !== 'sniper').forEach(c => c.wallets.forEach(w => m.set(w, c.wallets.filter(o => o !== w)))); return m; }, [gKey]);
  const holders = [...t.bal.entries()].filter(([w, b]) => b > 0 && w !== t.pool).sort((a, b) => b[1] - a[1]).slice(0, 110);
  // Only a new or departed wallet changes the layout; balance moves alone never do
  const setKey = t.mint + ':' + holders.map(h => h[0]).sort().join('').length + ':' + holders.map(h => h[0].slice(0, 4)).sort().join('') + ':' + gKey.length;
  useEffect(() => {
    const keep = nodes.current.length && nodes.current[0].w && t.mint === (nodes.current as any).mint;
    const old = new Map((keep ? nodes.current : []).map(n => [n.w, n])), cl = g.filter(x => x.kind !== 'sniper');
    const mx = Math.max(...holders.map(h => pct(h[1])), .5), next: Node[] = [];
    const clusterOf = new Map<string, number>(); cl.forEach((c, ci) => c.wallets.forEach(w => { if (!clusterOf.has(w)) clusterOf.set(w, ci); }));
    const free = (cx: number, cy: number, r: number, spread: number) => { for (let i = 0; i < 600; i++) { const a = i * 2.39996, d = spread * Math.sqrt(i); const x = cx + Math.cos(a) * d * 1.15, y = cy + Math.sin(a) * d; if (x < r + 4 || x > W - r - 4 || y < r + 4 || y > H - r - 30) continue; if (next.every(o => Math.hypot(o.hx - x, o.hy - y) > o.r + r + 3)) return [x, y]; } return [cx, cy]; };
    const list = holders.map(([w]) => w).sort((a, b) => (old.has(b) ? 1 : 0) - (old.has(a) ? 1 : 0));
    for (const w of list) {
      const kind: Kind = clusterOf.has(w) ? 'bundle' : w === t.dev ? 'dev' : isKol(w) ? 'kol' : 'holder';
      const p = pct(t.bal.get(w) || 0), r = Math.max(4, Math.min(24, 4 + Math.sqrt(p / mx) * 20)) + (kind === 'kol' || kind === 'dev' ? 4 : 0), o = old.get(w);
      let hx: number, hy: number;
      if (o && o.kind === kind) { hx = o.hx; hy = o.hy; }
      else if (kind === 'bundle') { const ci = clusterOf.get(w)!, a = -2.3 + ci * 1.7; [hx, hy] = free(W / 2 + Math.cos(a) * 170, H / 2 + Math.sin(a) * 130, r, 9); }
      else [hx, hy] = free(W / 2, H / 2, r, 11);
      next.push({ w, p, kind, r, hx, hy, x: o ? o.x : hx, y: o ? o.y : hy, vx: 0, vy: 0 });
    }
    // sizes change with balances: push homes apart once so nothing fights at rest
    for (let k = 0; k < 40; k++) { let moved = false; for (let i = 0; i < next.length; i++) for (let j = i + 1; j < next.length; j++) { const a = next[i], b = next[j], dx = b.hx - a.hx, dy = b.hy - a.hy, d = Math.hypot(dx, dy) || .01, min = a.r + b.r + 3; if (d < min) { const f = (min - d) / d / 2; a.hx -= dx * f; a.hy -= dy * f; b.hx += dx * f; b.hy += dy * f; moved = true; } } if (!moved) break; }
    nodes.current = next; (nodes.current as any).mint = t.mint; wake.current();
  }, [setKey]);
  // Physics: every bubble floats gently around its home; dragging pulls it and its linked wallets, release springs back
  useEffect(() => {
    let raf = 0;
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      if (document.hidden) return;
      const ns = nodes.current, by = new Map(ns.map(n => [n.w, n])), d0 = drag.current, tt = now / 1000;
      for (const n of ns) {
        if (n === d0) continue;
        const ph = (n.hx * 13.7 + n.hy * 7.3) % 6.283, amp = reduce ? 0 : 1.6 + 6 / (1 + n.r * .25);
        const tx = n.hx + Math.sin(tt * .55 + ph) * amp, ty = n.hy + Math.cos(tt * .43 + ph * 1.3) * amp;
        n.vx += (tx - n.x) * .045; n.vy += (ty - n.y) * .045;
        for (const w of linked.get(n.w) || []) { const o = by.get(w); if (o) { n.vx += ((o.x - o.hx) - (n.x - n.hx)) * .05; n.vy += ((o.y - o.hy) - (n.y - n.hy)) * .05; } }
      }
      if (d0) for (const n of ns) { if (n === d0) continue; const dx = n.x - d0.x, dy = n.y - d0.y, dd = Math.hypot(dx, dy) || .01, min = n.r + d0.r + 3; if (dd < min) { n.vx += dx / dd * (min - dd) * .3; n.vy += dy / dd * (min - dd) * .3; } }
      for (const n of ns) { if (n === d0) continue; n.vx *= .8; n.vy *= .8; n.x += n.vx; n.y += n.vy; }
      frame(f => (f + 1) % 1e6);
    };
    wake.current = () => {};
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [linked]);
  const pos = (e: React.PointerEvent) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return { x: p.x, y: p.y }; };
  // Zoom to the bubbles that exist, so a young coin with few holders still fills the panel. The view glides instead of jumping.
  const view = useRef([0, 0, W, H]);
  if (nodes.current.length) {
    const n = nodes.current, x0 = Math.min(...n.map(a => a.hx - a.r)) - 22, x1 = Math.max(...n.map(a => a.hx + a.r)) + 22, y0 = Math.min(...n.map(a => a.hy - a.r)) - 22, y1 = Math.max(...n.map(a => a.hy + a.r)) + 22;
    const w = Math.max(x1 - x0, 170), h = Math.max(y1 - y0, 140), to = [(x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h];
    view.current = view.current.map((v, i) => v + (to[i] - v) * .08);
  }
  const place = (n: Node) => { const m = svg.current?.getScreenCTM(), b = svg.current?.parentElement?.getBoundingClientRect(); if (!m || !b) return { left: 0, top: 0 }; const q = new DOMPoint(n.x, n.y).matrixTransform(m); return { left: Math.min(q.x - b.left + 12, b.width - 222), top: Math.min(q.y - b.top + 12, b.height - 170) }; };
  const ns = nodes.current, by = new Map(ns.map(n => [n.w, n]));
  const lines: [Node, Node][] = []; g.filter(x => x.kind !== 'sniper').forEach(c => { const ws = c.wallets.map(w => by.get(w)).filter(Boolean) as Node[]; ws.forEach((a, i) => ws.slice(i + 1, i + 3).forEach(b => lines.push([a, b]))); });
  return <div className="bm-map">
    <svg ref={svg} viewBox={view.current.map(v => v.toFixed(1)).join(' ')} onPointerMove={e => { const d = drag.current; if (!d) return; const p = pos(e); d.x = p.x; d.y = p.y; wake.current(); }} onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; setHover(null); }}>
      <defs><filter id="bmgl" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" /></filter>
        {ns.filter(n => n.kind === 'kol' || n.kind === 'dev').map(n => <clipPath key={n.w} id={'bc' + n.w.slice(0, 8)}><circle cx={n.x} cy={n.y} r={n.r} /></clipPath>)}</defs>
      {lines.map(([a, b], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="bm-ln" />)}
      {ns.map(n => {
        const special = n.kind === 'kol' || n.kind === 'dev', src = special ? photo(n.w) : null, [ca, cb] = PALS[hash(n.w) % PALS.length];
        return <g key={n.w} className={'bm-n ' + n.kind} onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = n; wake.current(); }} onPointerEnter={() => setHover(n)}>
          {n.kind !== 'holder' && <circle cx={n.x} cy={n.y} r={n.r + 4} fill={COL[n.kind]} opacity=".22" filter="url(#bmgl)" />}
          {special ? <>
            {src && !badImg.has(n.w) ? <image onError={() => { badImg.add(n.w); frame(f => f + 1); }} href={src} x={n.x - n.r} y={n.y - n.r} width={n.r * 2} height={n.r * 2} clipPath={`url(#bc${n.w.slice(0, 8)})`} preserveAspectRatio="xMidYMid slice" />
              : <><defs><linearGradient id={'bg' + n.w.slice(0, 8)} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={ca} /><stop offset="1" stopColor={cb} /></linearGradient></defs>
                <circle cx={n.x} cy={n.y} r={n.r} fill={`url(#bg${n.w.slice(0, 8)})`} /><circle cx={n.x} cy={n.y - n.r * .22} r={n.r * .36} fill="rgba(255,255,255,.85)" /><path d={`M${n.x - n.r * .66} ${n.y + n.r * .83}c${n.r * .11} -${n.r * .39} ${n.r * .39} -${n.r * .55} ${n.r * .66} -${n.r * .55}s${n.r * .55} ${n.r * .16} ${n.r * .66} ${n.r * .55}`} fill="rgba(255,255,255,.85)" /></>}
            <circle cx={n.x} cy={n.y} r={n.r} fill="none" stroke={COL[n.kind]} strokeWidth="2" /></>
            : <circle cx={n.x} cy={n.y} r={n.r} className="bm-c" />}
          {hover === n && <circle cx={n.x} cy={n.y} r={n.r + 6} fill="none" stroke="rgba(255,255,255,.6)" strokeDasharray="3 4" />}
        </g>;
      })}
    </svg>
    {hover && <div className="bm-tip" style={place(hover)}>
      <div className="h"><Avatar w={hover.w} size={32} /><div><b>{hover.kind === 'dev' ? 'Developer' : hover.kind === 'kol' ? label(hover.w) : hover.kind === 'bundle' ? 'Linked wallet' : 'Holder'}</b><small>{short(hover.w)}</small></div></div>
      <div className="row">Holds<i>{hover.p.toFixed(2)}%</i></div>
      <div className="row">Bought<i>{usd(t.trades.filter(x => x.w === hover.w && x.buy).reduce((a, x) => a + x.usd, 0))}</i></div>
      <div className="row">Sold<i>{usd(t.trades.filter(x => x.w === hover.w && !x.buy).reduce((a, x) => a + x.usd, 0))}</i></div>
      {(linked.get(hover.w)?.length || 0) > 0 && <div className="row">Linked wallets<i>{linked.get(hover.w)!.length}</i></div>}
    </div>}
    <div className="bm-legend"><span><i style={{ background: '#ff4d64' }} />Cluster</span><span><i style={{ background: '#c79bff' }} />KOL</span><span><i style={{ background: '#ffc85a' }} />Dev</span><span><i style={{ background: '#3a3a42' }} />Holder</span><em>drag to pull</em></div>
  </div>;
}

function Clusters({ g, snipers }: { g: ReturnType<typeof groups>; snipers: number }) {
  const inCl = g.filter(x => x.kind !== 'sniper').reduce((a, x) => a + x.pct, 0);
  return <div className="bm-list">
    <div className="bm-sum"><div><small>Clusters</small><b>{g.length}</b></div><div><small>In clusters</small><b className={inCl > 20 ? 'dn' : ''}>{inCl.toFixed(1)}%</b></div><div><small>Snipers</small><b className="y">{snipers}</b></div></div>
    {!g.length && <p className="fine">No linked wallets yet — the launch looks clean so far.</p>}
    {g.map((c, i) => <div key={i} className={'bm-cl' + (c.pct >= 10 && c.kind !== 'sniper' ? ' hot' : '')}>
      <div className="clh"><span className={'tag ' + c.kind}>{c.kind === 'bundle' ? 'BUNDLE' : c.kind === 'sniper' ? 'SNIPERS' : 'SAME FUNDER'}</span><b>{c.title} · {c.wallets.length} wallets</b><em>{c.pct.toFixed(1)}%</em></div>
      <div className="bar"><i style={{ width: `${Math.min(100, c.pct * 3)}%` }} /></div>
      <div className="wal">{c.wallets.slice(0, 8).map(w => <span key={w}>{short(w)}</span>)}{c.wallets.length > 8 && <span>+{c.wallets.length - 8}</span>}</div>
      <div className="meta"><span>{c.note}</span><span>Selling: <i className={c.selling ? 'dn' : 'up'}>{c.selling ? `yes · ${c.selling} of ${c.wallets.length}` : 'no'}</i></span></div>
    </div>)}
  </div>;
}

function KolFlow({ t }: { t: Tok }) {
  const tr = t.trades.filter(x => isKol(x.w)).slice(-12).reverse();
  const net = tr.reduce((a, x) => a + (x.buy ? x.usd : -x.usd), 0), who = new Set(tr.map(x => x.w)).size;
  return <div className="bm-list">
    <div className="bm-sum"><div><small>KOLs in</small><b className="p">{who}</b></div><div><small>Net KOL flow</small><b className={net >= 0 ? 'up' : 'dn'}>{net >= 0 ? '+' : '−'}{usd(Math.abs(net))}</b></div><div><small>Buys / sells</small><b>{t.kolBuys.length} / {t.kolSells.length}</b></div></div>
    {!tr.length && <p className="fine">No tracked KOL wallet has touched this coin yet.</p>}
    {tr.map((x, i) => <div key={i} className="bm-fi"><Avatar w={x.w} size={34} /><div className="n"><b>{label(x.w)}</b><span className="tag kol">KOL</span><small>{ago(x.t)} ago</small></div><div className="act"><b className={x.buy ? 'up' : 'dn'}>{x.buy ? 'Buy' : 'Sell'} · {usd(x.usd)}</b><small>holds {pct(t.bal.get(x.w) || 0).toFixed(2)}%</small></div></div>)}
  </div>;
}

function DevTrace({ t, g, devPct }: { t: Tok; g: ReturnType<typeof groups>; devPct: number }) {
  const [hist, setHist] = useState<any>(devCache.get(t.dev) || null);
  useEffect(() => { if (!t.dev) { setHist({ ok: false }); return; } const c = devCache.get(t.dev); if (c) { setHist(c); return; } let alive = true; setHist(null);
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);
    fetch('/api/dev?addr=' + t.dev, { signal: ctl.signal }).then(r => r.json()).then(j => { devCache.set(t.dev, j); if (alive) setHist(j); }).catch(() => { if (alive) setHist({ ok: false }); }).finally(() => clearTimeout(tm)); return () => { alive = false; }; }, [t.dev]);
  const mine = t.trades.filter(x => x.w === t.dev), bought = mine.filter(x => x.buy).reduce((a, x) => a + x.usd, 0), sold = mine.filter(x => !x.buy).reduce((a, x) => a + x.usd, 0);
  const link = g.find(c => c.wallets.includes(t.dev) || c.note.includes(short(t.dev)));
  const prev = (hist?.coins || []).filter((c: any) => c.mint !== t.mint), rate = hist?.rate as number | null | undefined;
  const risk = Math.min(100, Math.round(devPct * 4 + (sold > 0 ? 25 : 0) + (link ? 30 : 0) + (prev.length >= 10 ? 15 : 0) + (rate != null && prev.length >= 3 ? (rate < .1 ? 20 : rate > .4 ? -15 : 0) : 0)));
  const lvl = risk >= 60 ? ['HIGH', 'dn'] : risk >= 30 ? ['MEDIUM', 'y'] : ['LOW', 'up'];
  return <div className="bm-list">
    <div className="bm-dev">{t.dev ? <Avatar w={t.dev} size={46} /> : null}<div><b>Developer</b><small>{t.dev ? short(t.dev) : 'unknown'}</small><div className="tags"><span className="tag dev">DEV</span>{link && <span className="tag bundle">LINKED TO {link.title.toUpperCase()}</span>}</div></div><div className="risk"><b className={lvl[1]}>{lvl[0]}</b><small>Risk {Math.max(0, risk)}/100</small></div></div>
    <div className="bm-sum"><div><small>Dev holds</small><b>{devPct.toFixed(2)}%</b></div><div><small>Sold</small><b className={sold ? 'dn' : ''}>{usd(sold)}</b></div><div><small>{hist?.walletAge ? `Wallet age ${ago(hist.walletAge)}` : 'Launches · migrated'}</small><b>{hist ? `${hist.total ?? 0} · ${rate != null ? Math.round(rate * 100) + '%' : '—'}` : '…'}</b></div></div>
    <div className="bm-sec">Previous launches</div>
    {!hist ? <p className="fine">Looking up this dev's history…</p> : !prev.length ? <p className="fine">{hist.ok ? (hist.complete ? `First launch from this wallet${hist.walletAge ? ` · wallet is ${ago(hist.walletAge)} old` : ''}.` : `No other launches in its last ${hist.scanned || 0} transactions.`) : 'History unavailable right now.'}</p> :
      prev.slice(0, 8).map((c: any) => <div key={c.mint} className="bm-pr bm-pr4"><span>{c.img ? <img src={c.img} alt="" /> : null}{c.sym ? '$' + c.sym : short(c.mint)}</span><span className="mut">{c.t ? ago(c.t) : ''}</span><span className={c.migrated ? 'up' : c.migrated === false ? 'dn' : 'mut'}>{c.migrated ? 'Migrated' : c.migrated === false ? 'Died' : '—'}</span><span>{c.ath ? usd(c.ath) : c.mcap ? usd(c.mcap) : ''}</span></div>)}
    <div className="bm-sec">Dev trades on this coin · bought {usd(bought)}</div>
    {!mine.length && <p className="fine">No dev trades seen in the stream.</p>}
    {mine.slice(-6).reverse().map((x, i) => <div key={i} className="bm-pr"><span className={x.buy ? 'up' : 'dn'}>{x.buy ? 'Buy' : 'Sell'}</span><span>{usd(x.usd)}</span><span className="mut">{ago(x.t)} ago</span></div>)}
  </div>;
}
