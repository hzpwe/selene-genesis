'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
export type Level = { label: string; v: number; color: string };
export function SmoothChart({ data, levels = [], base, k, height = 340, label, fmtV }: { data: { t: number; v: number }[]; levels?: Level[]; base: number; k: string; height?: number; label: string; fmtV?: (v: number) => string }) {
  const W = 1000, H = height, [hov, setHov] = useState<number | null>(null), box = useRef<HTMLDivElement>(null);
  const m = useMemo(() => {
    if (data.length < 2) return null;
    const vs = data.map(d => d.v), hi = Math.max(...vs), lo = Math.min(...vs);
    const all = vs.concat(levels.map(l => l.v).filter(v => v < hi * 1.35 && v > lo * .6));
    const pad = (Math.max(...all) - Math.min(...all)) * .06 || Math.abs(hi) * .03 || 1e-9, mn = Math.min(...all) - pad, mx = Math.max(...all) + pad, Y = (v: number) => H - 14 - (v - mn) / (mx - mn || 1) * (H - 40);
    const P = data.map((d, i) => ({ x: i / (data.length - 1) * W, y: Y(d.v), ...d })), path = smoothPath(P);
    return { P, path, Y, up: vs[vs.length - 1] >= base, iHi: vs.indexOf(hi), iLo: vs.indexOf(lo) };
  }, [data, levels, base, H]);
  if (!m) return <div className="ck-plot empty" style={{ height }}><span>Collecting prices for this pair…</span></div>;
  const c = m.up ? '#A8F5DE' : '#ff5d7a', last = m.P[m.P.length - 1], hp = hov != null ? m.P[hov] : null;
  const pctOf = (v: number) => { if (fmtV) return fmtV(v); const r = v / base - 1; return `${r >= 0 ? '+' : '−'}${Math.abs(r * 100).toFixed(r && Math.abs(r) < .1 ? 1 : 0)}%`; };
  const edge = (x: number) => x / W < .1 ? { left: 0 } : x / W > .9 ? { right: 0 } : { left: `${x / W * 100}%`, transform: 'translateX(-50%)' };
  const scrub = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); setHov(Math.max(0, Math.min(m.P.length - 1, Math.round((e.clientX - b.left) / b.width * (m.P.length - 1))))); };
  return <div className="ck-plot" ref={box} style={{ height, ['--c' as any]: c }} onPointerMove={scrub} onPointerDown={scrub} onPointerLeave={() => setHov(null)} role="img" aria-label={`Price chart, ${pctOf(last.v)} ${label}`}>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs><linearGradient id="ckfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c} stopOpacity=".22" /><stop offset="1" stopColor={c} stopOpacity="0" /></linearGradient><filter id="ckglow"><feGaussianBlur stdDeviation="4" /></filter></defs>
      {[.2, .4, .6, .8].map(g => <line key={g} x1="0" x2={W} y1={g * H} y2={g * H} stroke="rgba(255,255,255,.04)" vectorEffect="non-scaling-stroke" />)}
      <path key={'a' + k} className="ck-area" d={`${m.path} L${W},${H} L0,${H} Z`} fill="url(#ckfill)" />
      <path key={'g' + k} className="ck-draw" pathLength={1} d={m.path} fill="none" stroke={c} strokeWidth="6" opacity=".35" filter="url(#ckglow)" vectorEffect="non-scaling-stroke" />
      <path key={'l' + k} className="ck-draw" pathLength={1} d={m.path} fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
    {levels.map(l => { const y = m.Y(l.v); if (y < 4 || y > H - 4) return null; return <div key={l.label} className="ck-lvl" style={{ top: y, color: l.color }}><i /><span>{l.label}</span></div>; })}
    <span className="ck-ext" style={{ ...edge(m.P[m.iHi].x), top: m.P[m.iHi].y - 20 }}>high {pctOf(m.P[m.iHi].v)}</span>
    <span className="ck-ext" style={{ ...edge(m.P[m.iLo].x), top: m.P[m.iLo].y + 8 }}>low {pctOf(m.P[m.iLo].v)}</span>
    <i className="ck-now" style={{ left: `${last.x / W * 100}%`, top: last.y, color: c }} />
    {hp && <><i className="ck-xh" style={{ left: `${hp.x / W * 100}%` }} /><i className="ck-dot" style={{ left: `${hp.x / W * 100}%`, top: hp.y, color: c }} />
      <div className="ck-card" style={{ left: `${hp.x / W * 100}%`, top: `clamp(0px, ${hp.y - 24}px, ${H - 58}px)`, transform: hp.x / W < .5 ? 'translateX(16px)' : 'translateX(calc(-100% - 16px))' }}>
        <b>{pctOf(hp.v)} {label}</b><span>{ago(hp.t)} · ${hp.v < .01 ? hp.v.toPrecision(3) : hp.v.toFixed(4)}</span></div></>}
  </div>;
}
const ago = (t: number) => { const s = (Date.now() - t) / 1000; return s < 60 ? `${Math.round(s)} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${(s / 3600).toFixed(1)} h ago`; };

function smoothPath(p: { x: number; y: number }[]) {
  if (p.length < 2) return '';
  let d = `M${p[0].x.toFixed(1)},${p[0].y.toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) { const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2; d += ` C${(p1.x + (p2.x - p0.x) / 6).toFixed(1)},${(p1.y + (p2.y - p0.y) / 6).toFixed(1)} ${(p2.x - (p3.x - p1.x) / 6).toFixed(1)},${(p2.y - (p3.y - p1.y) / 6).toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`; }
  return d;
}
