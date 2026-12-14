'use client';
// Pulse: every live pump.fun coin in three columns (new, final stretch, migrated) with the numbers a pro reads, filterable
import { useEffect, useRef, useState } from 'react';
import { live, stats, progress, pairOf, type Tok } from '@/lib/live';
import { KOL, KOL_META } from '@/lib/kol';

export type Col = 'new' | 'final' | 'mig';
export type Filt = Partial<Record<FKey, number>> & { socials?: boolean; kol?: boolean; hideStock?: boolean };
type FKey = 'mcMin' | 'mcMax' | 'ageMax' | 'holdersMin' | 'top10Max' | 'devMax' | 'sniperMax' | 'bundleMax' | 'buyersMin' | 'volMin' | 'txMin' | 'feesMin' | 'curveMin';
const FIELDS: { k: FKey; label: string; unit: string; fmt: (v: number) => string; op: '≥' | '≤' }[] = [
  { k: 'mcMin', label: 'Market cap', unit: '$', op: '≥', fmt: v => '$' + short(v) }, { k: 'mcMax', label: 'Market cap', unit: '$', op: '≤', fmt: v => '$' + short(v) },
  { k: 'ageMax', label: 'Age', unit: 'min', op: '≤', fmt: v => v + 'm' }, { k: 'curveMin', label: 'Curve', unit: '%', op: '≥', fmt: v => v + '%' },
  { k: 'holdersMin', label: 'Holders', unit: '', op: '≥', fmt: v => String(v) }, { k: 'txMin', label: 'Trades', unit: '', op: '≥', fmt: v => String(v) },
  { k: 'buyersMin', label: 'Buyers / min', unit: '', op: '≥', fmt: v => String(v) }, { k: 'volMin', label: 'Volume', unit: '$', op: '≥', fmt: v => '$' + short(v) },
  { k: 'feesMin', label: 'Fees paid', unit: 'SOL', op: '≥', fmt: v => v + ' SOL' }, { k: 'top10Max', label: 'Top 10', unit: '%', op: '≤', fmt: v => v + '%' },
  { k: 'devMax', label: 'Dev holds', unit: '%', op: '≤', fmt: v => v + '%' }, { k: 'sniperMax', label: 'Snipers', unit: '%', op: '≤', fmt: v => v + '%' },
  { k: 'bundleMax', label: 'Bundle', unit: '%', op: '≤', fmt: v => v + '%' },
];
const DEF: Record<Col, Filt> = { new: { ageMax: 10 }, final: { mcMin: 5000, feesMin: .3, ageMax: 10 }, mig: { ageMax: 20 } };
const SUPPLY = 1e9;
const short = (v: number) => v >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(v));
const age = (ms: number) => { const s = ms / 1000; return s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : (s / 3600).toFixed(1) + 'h'; };
export const isKol = (w: string) => KOL.has(w) || !!KOL_META[w];

// coin images and socials from the metadata uri, fetched lazily for rows on screen
export const metaOf = new Map<string, { img?: string; x?: string; tg?: string; web?: string } | null>();
// batched: every coin on screen asks once; one request covers up to 40 coins
const want = new Set<string>(), asked = new Set<string>(); let flushT: any = null; const subs = new Set<() => void>();
function flush() {
  flushT = null; const ms = [...want].filter(m => !asked.has(m)).slice(0, 40); want.clear(); if (!ms.length) return;
  ms.forEach(m => asked.add(m));
  fetch('/api/tokmeta?m=' + ms.join(',')).then(r => r.json()).then(j => {
    for (const m of ms) { const v = j?.meta?.[m]; if (v === undefined) { asked.delete(m); continue; } metaOf.set(m, v);
      const t = live.toks.get(m); if (t && v) { t.social = { x: v.x, tg: v.tg, web: v.web }; if (!t.uri && v.uri) t.uri = v.uri; }
      if (v === null) setTimeout(() => asked.delete(m), 60_000); }
    subs.forEach(f => f());
  }).catch(() => ms.forEach(m => asked.delete(m)));
}
export function wantMeta(t: Tok, done: () => void) {
  if (metaOf.get(t.mint) || asked.has(t.mint)) return;
  subs.add(done); want.add(t.mint); if (!flushT) flushT = setTimeout(flush, 250);
}
export const feesSol = (t: Tok, solUsd: number) => solUsd ? t.volUsd * (t.mig ? .003 : .0125) / solUsd : 0;

export function row(t: Tok, solUsd: number) {
  const s = stats(t), mc = t.pu * SUPPLY, kols = new Set(t.kolBuys.filter(isKol)).size + new Set(t.trades.filter(x => x.buy && !KOL.has(x.w) && KOL_META[x.w]).map(x => x.w)).size;
  return { t, s, mc, liq: pairOf(t, solUsd).liq, prog: progress(t, solUsd), fees: feesSol(t, solUsd), kols, ageMs: Date.now() - (t.mig || t.born), bundle: Math.max(s.bundlePct, s.bundledPct) };
}
type Row = ReturnType<typeof row>;
function pass(r: Row, f: Filt) {
  const n = (k: FKey) => f[k] != null && !Number.isNaN(f[k]);
  if (n('mcMin') && r.mc < f.mcMin!) return false; if (n('mcMax') && r.mc > f.mcMax!) return false;
  if (n('ageMax') && r.ageMs > f.ageMax! * 60000) return false; if (n('curveMin') && !r.t.mig && r.prog * 100 < f.curveMin!) return false;
  if (n('holdersMin') && r.s.holders < f.holdersMin!) return false; if (n('txMin') && r.s.trades < f.txMin!) return false;
  if (n('buyersMin') && r.s.buyers1 < f.buyersMin!) return false; if (n('volMin') && r.t.volUsd < f.volMin!) return false;
  if (n('feesMin') && r.fees < f.feesMin!) return false; if (n('top10Max') && r.s.top10 > f.top10Max!) return false;
  if (n('devMax') && r.s.devPct > f.devMax!) return false; if (n('sniperMax') && !r.t.partial && r.s.sniperPct > f.sniperMax!) return false;
  if (n('bundleMax') && !r.t.partial && r.bundle > f.bundleMax!) return false;
  if (f.socials && !(r.t.social?.x || r.t.social?.tg || r.t.social?.web)) return false; if (f.kol && !r.kols) return false; if (f.hideStock && r.t.custom) return false;
  return true;
}
const load = (): Record<Col, Filt> => { try { return { ...DEF, ...JSON.parse(localStorage.getItem('selene:pulse:f') || '{}') }; } catch { return DEF; } };

export default function Pulse({ sel, onPick }: { sel: string | null; onPick: (mint: string) => void }) {
  const [col, setCol] = useState<Col>('final'), [f, setF] = useState<Record<Col, Filt>>(DEF), [open, setOpen] = useState(false), [q, setQ] = useState(''), [, tick] = useState(0);
  useEffect(() => { setF(load()); const iv = setInterval(() => { if (!document.hidden) tick(x => x + 1); }, 1500); return () => clearInterval(iv); }, []);
  const rerender = useRef(() => tick(x => x + 1)).current;
  const save = (n: Record<Col, Filt>) => { setF(n); try { localStorage.setItem('selene:pulse:f', JSON.stringify(n)); } catch {} };
  const solUsd = live.solUsd;
  const all = [...live.toks.values()].filter(t => t.trades.length && !t.mayhem).map(t => row(t, solUsd));
  const kind = (r: Row): Col => r.t.mig ? 'mig' : r.prog >= .5 ? 'final' : 'new';
  const cnt = { new: 0, final: 0, mig: 0 } as Record<Col, number>;
  const lists = { new: [] as Row[], final: [] as Row[], mig: [] as Row[] };
  for (const r of all) { const k = kind(r); if (!pass(r, f[k])) continue; if (q && !(r.t.sym + ' ' + r.t.name + ' ' + r.t.mint).toLowerCase().includes(q.toLowerCase())) continue; lists[k].push(r); cnt[k]++; }
  lists.new.sort((a, b) => b.t.born - a.t.born); lists.final.sort((a, b) => b.prog - a.prog); lists.mig.sort((a, b) => (b.t.mig || 0) - (a.t.mig || 0));
  const rows = lists[col].slice(0, 40);
  useEffect(() => { if (!sel && rows[0]) onPick(rows[0].t.mint); }, [!!sel, rows[0]?.t.mint]);
  rows.slice(0, 40).forEach(r => wantMeta(r.t, rerender));
  const cur = f[col], active = FIELDS.filter(x => cur[x.k] != null);
  const setV = (k: keyof Filt, v: any) => { const n = { ...cur, [k]: v }; if (v === '' || v == null || v === false) delete (n as any)[k]; save({ ...f, [col]: n }); };
  return <div className="card pu">
    <div className="pu-hd">
      <div className="pu-cols" role="tablist">{([['new', 'New pairs'], ['final', 'Final stretch'], ['mig', 'Migrated']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={col === k} className={col === k ? 'on' : ''} onClick={() => setCol(k)}>{l}<em>{cnt[k]}</em></button>)}</div>
      <input className="pu-q" placeholder="Ticker, name or CA" value={q} onChange={e => setQ(e.target.value)} />
    </div>
    <div className="pu-chips">
      {active.map(x => <span key={x.k} className="pu-chip"><b>{x.label}</b><i>{x.op}</i>{x.fmt(cur[x.k]!)}<button aria-label={'Remove ' + x.label} onClick={() => setV(x.k, null)}>×</button></span>)}
      {cur.socials && <span className="pu-chip"><b>Has socials</b><button aria-label="Remove" onClick={() => setV('socials', false)}>×</button></span>}
      {cur.kol && <span className="pu-chip"><b>KOL bought</b><button aria-label="Remove" onClick={() => setV('kol', false)}>×</button></span>}
      {cur.hideStock && <span className="pu-chip"><b>No stock pairs</b><button aria-label="Remove" onClick={() => setV('hideStock', false)}>×</button></span>}
      <button className={'pu-add' + (open ? ' on' : '')} onClick={() => setOpen(!open)}>{open ? 'Done' : '+ Filter'}</button>
    </div>
    {open && <div className="pu-panel">
      <div className="pu-grid">{FIELDS.map(x => <label key={x.k}><span>{x.label} {x.op}</span><span className="in"><input type="number" min={0} step="any" value={cur[x.k] ?? ''} placeholder="any" onChange={e => setV(x.k, e.target.value === '' ? null : +e.target.value)} /><em>{x.unit}</em></span></label>)}</div>
      <div className="pu-tg">{([['socials', 'Has socials'], ['kol', 'KOL bought'], ['hideStock', 'No stock pairs']] as const).map(([k, l]) => <label key={k}><input type="checkbox" checked={!!cur[k]} onChange={e => setV(k, e.target.checked)} /><i />{l}</label>)}
        <button className="pu-reset" onClick={() => save({ ...f, [col]: DEF[col] })}>Reset column</button></div>
    </div>}
    <ul className="pu-list">
      {!rows.length && <li className="pu-none">{all.length ? 'No coin passes these filters right now. Loosen one to see more.' : 'Waiting for the first trades of new coins…'}</li>}
      {rows.map(r => { const m = metaOf.get(r.t.mint), sc = { x: r.t.social?.x || m?.x, tg: r.t.social?.tg || m?.tg, web: r.t.social?.web || m?.web }; return <li key={r.t.mint} className={'pu-r' + (sel === r.t.mint ? ' on' : '')} onClick={() => onPick(r.t.mint)} role="button" tabIndex={0} aria-pressed={sel === r.t.mint} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(r.t.mint); } }}>
        <div className="pu-img">{m?.img ? <img src={m.img} alt="" loading="lazy" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : <span>{r.t.sym.slice(0, 2)}</span>}{!r.t.mig && <i style={{ ['--p' as any]: r.prog }} />}</div>
        <div className="pu-main">
          <div className="pu-l1"><b>{r.t.sym}</b><span className="nm">{r.t.name !== r.t.sym ? r.t.name : ''}</span></div>
          <div className="pu-l2"><span className="ag">{age(r.ageMs)}</span>
            <Socials sc={sc} />
            <span title="Holders">👤 {r.s.holders}</span><span title="Trades">⇅ {r.s.trades}</span>{r.kols > 0 && <span className="kol" title="KOL buyers">★ {r.kols}</span>}{r.t.cv?.cashback && <span className="cb">cashback</span>}{r.t.custom && <span className="cb">stock</span>}</div>
          <div className="pu-l3">
            <span className={r.s.top10 > 30 ? 'bad' : 'ok'} title="Top 10 holders">T10 {r.s.top10.toFixed(0)}%</span>
            <span className={r.s.devPct > 5 ? 'bad' : 'ok'} title="Dev holds">DEV {r.s.devPct.toFixed(1)}%</span>
            <span className={r.t.partial ? '' : r.s.sniperPct > 15 ? 'bad' : 'ok'} title="Snipers">SNP {r.t.partial ? '?' : r.s.sniperPct.toFixed(0) + '%'}</span>
            <span className={r.t.partial ? '' : r.bundle > 20 ? 'bad' : 'ok'} title="Bundle">BND {r.t.partial ? '?' : r.bundle.toFixed(0) + '%'}</span>
          </div>
        </div>
        <div className="pu-num"><div><small>MC</small><b>${short(r.mc)}</b></div><div><small>V</small>${short(r.t.volUsd)}</div><div><small>F≈</small>{r.fees.toFixed(2)}</div></div>
      </li>; })}
    </ul>
  </div>;
}

// X, Telegram and website as small icon links
export function Socials({ sc }: { sc: { x?: string; tg?: string; web?: string } | null }) {
  if (!sc) return null; const stop = (e: React.MouseEvent) => e.stopPropagation();
  return <span className="soc">
    {sc.x && <a href={sc.x} target="_blank" rel="noreferrer" onClick={stop} aria-label="X profile"><svg viewBox="0 0 24 24"><path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.2-8.3L2 3h6.3l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z" /></svg></a>}
    {sc.tg && <a href={sc.tg} target="_blank" rel="noreferrer" onClick={stop} aria-label="Telegram"><svg viewBox="0 0 24 24"><path d="M21.4 3.6 2.9 10.8c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.8-.4l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.4-1.5zM9.6 13.5l8.5-5.4c.4-.2.8-.1.5.2l-7.1 6.4-.3 3.2-1.6-4.4z" /></svg></a>}
    {sc.web && <a href={sc.web} target="_blank" rel="noreferrer" onClick={stop} aria-label="Website"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-3a15.6 15.6 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4zM4.3 14a8 8 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4H4.3zm.8 2h3a15.6 15.6 0 0 0 1.4 3.6A8 8 0 0 1 5.1 16zm3-8h-3a8 8 0 0 1 4.4-3.6C8.9 5.5 8.4 6.7 8.1 8zM12 20c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4zm2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4zm.2 5.6c.6-1.1 1.1-2.3 1.4-3.6h3a8 8 0 0 1-4.4 3.6zm1.8-5.6a16.5 16.5 0 0 0 0-4h3.4a8 8 0 0 1 0 4h-3.4z" /></svg></a>}
  </span>;
}
