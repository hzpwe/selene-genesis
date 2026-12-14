'use client';
// The coin you clicked: live market-cap candles built from every trade in the stream, with KOL and dev trades marked
import { useEffect, useRef, useState } from 'react';
import { live, stats, pairOf, progress, type Tok } from '@/lib/live';
import { KOL_META } from '@/lib/kol';
import { isKol, metaOf, wantMeta, feesSol, Socials } from './pulse';

const SUPPLY = 1e9;
const short = (v: number) => v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0);
const wshort = (w: string) => w.slice(0, 4) + '…' + w.slice(-4);
const ago = (t: number) => { const s = (Date.now() - t) / 1000; return s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : (s / 3600).toFixed(1) + 'h'; };
const TFS = [[1, '1s'], [5, '5s'], [15, '15s'], [60, '1m']] as const;

export default function TokenChart({ mint }: { mint: string | null }) {
  const [tf, setTf] = useState(5), [, tick] = useState(0), [copied, setCopied] = useState(false), [hov, setHov] = useState<number | null>(null);
  useEffect(() => { const iv = setInterval(() => { if (!document.hidden) tick(x => x + 1); }, 1000); return () => clearInterval(iv); }, []);
  const t = mint ? live.toks.get(mint) || null : null;
  const box = useRef<HTMLDivElement>(null), rerender = useRef(() => tick(x => x + 1)).current;
  if (!t) return <div className="card tc tc-empty"><p>Pick a coin on the left. Its chart, holders and trades open here.</p></div>;
  wantMeta(t, rerender);
  const solUsd = live.solUsd, s = stats(t), p = pairOf(t, solUsd), mc = t.pu * SUPPLY, m = metaOf.get(t.mint), sc = t.social;
  // candles
  const ms = tf * 1000, tr = t.trades.filter(x => x.pu > 0), buckets = new Map<number, { o: number; h: number; l: number; c: number; v: number; b: number }>();
  for (const x of tr) { const k = Math.floor(x.t / ms) * ms, v = x.pu * SUPPLY, c = buckets.get(k); if (!c) buckets.set(k, { o: v, h: v, l: v, c: v, v: x.usd, b: x.buy ? x.usd : 0 }); else { c.h = Math.max(c.h, v); c.l = Math.min(c.l, v); c.c = v; c.v += x.usd; if (x.buy) c.b += x.usd; } }
  const keys = [...buckets.keys()].sort((a, b) => a - b).slice(-90), cs = keys.map(k => ({ k, ...buckets.get(k)! }));
  for (let i = 1; i < cs.length; i++) cs[i].o = cs[i - 1].c; // continuous bodies like a real chart
  const W = 900, H = 380, VH = 60, PAD = 52;
  const hi = Math.max(...cs.map(c => c.h), mc) * 1.04, lo = Math.min(...cs.map(c => c.l), mc) * .96, sp = hi - lo || 1;
  const Y = (v: number) => 14 + (1 - (v - lo) / sp) * (H - VH - 28), cw = (W - PAD) / Math.max(cs.length, 40), X = (i: number) => i * cw + cw / 2;
  const vmax = Math.max(...cs.map(c => c.v), 1);
  const marks = tr.filter(x => isKol(x.w) || x.w === t.dev).map(x => { const i = keys.indexOf(Math.floor(x.t / ms) * ms); return i < 0 ? null : { i, x, kol: isKol(x.w) }; }).filter(Boolean).slice(-24) as { i: number; x: typeof tr[0]; kol: boolean }[];
  const ticks = [0, .25, .5, .75, 1].map(f => lo + sp * f);
  const hc = hov != null ? cs[hov] : null;
  const recent = t.trades.slice(-14).reverse();
  const label = (w: string) => w === t.dev ? 'dev' : KOL_META[w]?.name || wshort(w);
  return <div className="card tc">
    <div className="tc-hd">
      <div className="tc-img">{m?.img ? <img src={m.img} alt="" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : <span>{t.sym.slice(0, 2)}</span>}</div>
      <div className="tc-id">
        <div className="tc-nm"><b>{t.sym}</b><span>{t.name !== t.sym ? t.name : ''}</span>
          <button className="tc-ca" onClick={() => { navigator.clipboard?.writeText(t.mint); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? 'Copied' : wshort(t.mint)}</button></div>
        <div className="tc-sub"><span>{t.mig ? 'PumpSwap' : `pump.fun · ${Math.round(progress(t, solUsd) * 100)}% curve`}</span><span>{ago(t.mig || t.born)}</span>
          <Socials sc={sc} /></div>
      </div>
      <div className="tc-st">
        <div><small>Market cap</small><b>${short(mc)}</b></div><div><small>Liquidity</small><b>${short(p.liq)}</b></div><div><small>Volume</small><b>${short(t.volUsd)}</b></div>
        <div><small>Holders</small><b>{s.holders}</b></div><div><small>Top 10</small><b className={s.top10 > 30 ? 'dn' : ''}>{s.top10.toFixed(0)}%</b></div><div><small>Fees ≈</small><b>{feesSol(t, solUsd).toFixed(2)} SOL</b></div>
      </div>
    </div>
    <div className="tc-bar">{TFS.map(([v, l]) => <button key={v} className={tf === v ? 'on' : ''} onClick={() => setTf(v)}>{l}</button>)}
      <span className="tc-flow"><i style={{ width: `${s.flow * 100}%` }} /></span><small>{Math.round(s.flow * 100)}% buys · {s.buyers1} buyers/min</small></div>
    <div className="tc-plot" ref={box}>
      {cs.length < 2 ? <p className="tc-wait">Collecting trades for the chart…</p> :
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; const i = Math.floor(x / cw); setHov(i >= 0 && i < cs.length ? i : null); }} onPointerLeave={() => setHov(null)}>
        {ticks.map((v, i) => <g key={i}><line x1="0" x2={W - PAD} y1={Y(v)} y2={Y(v)} className="tc-grid" /><text x={W - PAD + 6} y={Y(v) + 4} className="tc-ax">${short(v)}</text></g>)}
        {cs.map((c, i) => { const up = c.c >= c.o, x = X(i), bw = Math.max(1.5, cw * .62); return <g key={c.k} className={up ? 'up' : 'dn'}>
          <rect x={x - bw / 2} y={H - (c.v / vmax) * VH} width={bw} height={(c.v / vmax) * VH} className="tc-vol" />
          <line x1={x} x2={x} y1={Y(c.h)} y2={Y(c.l)} className="tc-wick" />
          <rect x={x - bw / 2} y={Y(Math.max(c.o, c.c))} width={bw} height={Math.max(1.5, Math.abs(Y(c.o) - Y(c.c)))} rx="1" className="tc-body" /></g>; })}
        <line x1="0" x2={W - PAD} y1={Y(mc)} y2={Y(mc)} className="tc-last" /><rect x={W - PAD + 2} y={Y(mc) - 9} width={PAD - 4} height="18" rx="4" className="tc-lastbg" /><text x={W - PAD + 6} y={Y(mc) + 4} className="tc-lastt">${short(mc)}</text>
        {marks.map((mk, j) => { const x = X(mk.i), y = mk.x.buy ? Y(cs[mk.i].l) + 14 : Y(cs[mk.i].h) - 14; return <g key={j} className={'tc-mk ' + (mk.kol ? 'kol' : 'dev') + (mk.x.buy ? ' b' : ' s')}><circle cx={x} cy={y} r="7" /><text x={x} y={y + 3.5}>{mk.kol ? 'K' : 'D'}</text><title>{label(mk.x.w)} {mk.x.buy ? 'bought' : 'sold'} ${short(mk.x.usd)}</title></g>; })}
        {hc && <line x1={X(hov!)} x2={X(hov!)} y1="0" y2={H} className="tc-cross" />}
      </svg>}
      {hc && <div className="tc-ohlc">O ${short(hc.o)} H ${short(hc.h)} L ${short(hc.l)} C ${short(hc.c)} · vol ${short(hc.v)}</div>}
      <div className="tc-legend"><span><i className="kol" />KOL</span><span><i className="dev" />Dev</span></div>
    </div>
    <div className="tc-tape">
      <div className="tc-th"><span>Age</span><span>Type</span><span>Trader</span><span>MC</span><span>USD</span></div>
      {recent.map((x, i) => <div key={i} className={'tc-tr' + (isKol(x.w) ? ' k' : x.w === t.dev ? ' d' : '')}><span>{ago(x.t)}</span><span className={x.buy ? 'up' : 'dn'}>{x.buy ? 'Buy' : 'Sell'}</span><span>{label(x.w)}</span><span>${short(x.pu * SUPPLY)}</span><span className={x.buy ? 'up' : 'dn'}>${x.usd >= 1 ? x.usd.toFixed(0) : x.usd.toFixed(2)}</span></div>)}
    </div>
  </div>;
}
