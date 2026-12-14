'use client';
// Trading terminal: live feed of pump.fun coins 0–10 min old, TradingView candles of the coin you click, and the trade panel.
import { useEffect, useMemo, useRef, useState } from 'react';
import { live, stats, pairOf, progress, type Tok } from '@/lib/live';
import { KOL_META } from '@/lib/kol';
import { row, isKol, metaOf, wantMeta } from './pulse';

const SUPPLY = 1e9;
export const k$ = (v: number) => v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + Math.round(v);
const ago = (ms: number) => { const s = Math.max(0, ms / 1000); return s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.floor(s / 60) + 'm' : (s / 3600).toFixed(1) + 'h'; };
const wshort = (w: string) => w.slice(0, 4) + '…' + w.slice(-4);
const G = [['#ff9bd2', '#6b3cff'], ['#8be9ff', '#2b5cff'], ['#ffd27a', '#ff4d6d'], ['#7dffb5', '#0b7a6b'], ['#c79bff', '#ff7ac6'], ['#ffb36b', '#7a2bff'], ['#a8f5de', '#2b5cff'], ['#ff8a8a', '#5b2bff']];
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
export const art = (s: string) => { const [a, b] = G[hash(s) % G.length]; return `radial-gradient(circle at 30% 25%,rgba(255,255,255,.5),transparent 38%),radial-gradient(circle at 75% 80%,${b},transparent 60%),linear-gradient(135deg,${a},${b})`; };
const IDLE = 3000; // a coin with no trade for 3 s leaves the feed

// Tooltip on hover: wrap any number with what it means
export function Tip({ t, children }: { t: string; children: React.ReactNode }) { return <span className="tx-tip" data-tip={t}>{children}</span>; }
export const TIPS: Record<string, string> = {
  top10: 'Share of supply in the 10 biggest wallets. Above 30%, one sale can crash the price.',
  dev: 'How much the creator still holds. A creator who sells while holding a lot is dumping.',
  bundle: 'Wallets that bought in the launch block or split one buy across many wallets. High = one person controls supply.',
  snipers: 'Bots that bought in the first two blocks. They usually sell into the first pump.',
  kol: 'Known traders (KOL) who bought this coin.',
  fees: 'Fees paid by traders so far. Real people pay priority fees, bots almost none.',
  holders: 'Wallets that hold the coin now.', curve: 'Progress along the pump.fun bonding curve. At 100% it migrates to PumpSwap.',
  pick: 'SELENE passed this coin through her checks and would watch it for an entry.',
};
const I = {
  h: <svg className="tx-ic" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-4 3.5-6 6.5-6s5.7 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2 .7 3.2 2.6 3.5 6" /></svg>,
  t: <svg className="tx-ic" viewBox="0 0 24 24"><path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1 6L12 16.6 6.8 19.5l1-6L3.4 9.3l6-.8z" /></svg>,
  d: <svg className="tx-ic" viewBox="0 0 24 24"><path d="M8 4h8M9 4v4l-4 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-4-9V4" /></svg>,
  s: <svg className="tx-ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>,
  b: <svg className="tx-ic" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>,
  x: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 3h3.2l-7 8 8.3 10h-6.5l-5-6.2L4.8 21H1.6l7.5-8.6L1.2 3h6.6l4.6 5.7z" /></svg>,
  tg: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 11.5 21 4l-3 16-6-4.5-3 3v-5l9-8-11 6.5z" /></svg>,
  web: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>,
  copy: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M4 16V6a2 2 0 0 1 2-2h10" /></svg>,
  bolt: <svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>,
  filt: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 6h16M7 12h10M10 18h4" /></svg>,
};
export function Img({ t, size = 46, r = 10 }: { t: Tok; size?: number; r?: number }) {
  const m = metaOf.get(t.mint), [bad, setBad] = useState(false);
  return <span className="tx-img" style={{ width: size, height: size, borderRadius: r, background: art(t.mint) }}>
    {m?.img && !bad && <img src={m.img} alt="" onError={() => setBad(true)} />}{!m?.img || bad ? <b>{t.sym.slice(0, 2)}</b> : null}</span>;
}
function copy(s: string) { try { navigator.clipboard.writeText(s); } catch { } }

// ── Filters ───────────────────────────────────────────────
type Filt = Partial<Record<FK, number>>;
type FK = 'mcMin' | 'mcMax' | 'ageMin' | 'ageMax' | 'holdersMin' | 'volMin' | 'feesMin' | 'curveMin' | 'top10Max' | 'devMax' | 'bundleMax' | 'sniperMax';
const FTABS: { id: string; label: string; f: [FK, FK | null, string, string][] }[] = [
  { id: 'audit', label: 'Audit', f: [['top10Max', null, 'Top 10 holders', '%'], ['devMax', null, 'Dev holding', '%'], ['bundleMax', null, 'Bundle', '%'], ['sniperMax', null, 'Snipers', '%']] },
  { id: 'metrics', label: 'Metrics', f: [['mcMin', 'mcMax', 'Market cap', '$'], ['ageMin', 'ageMax', 'Age', 'sec'], ['holdersMin', null, 'Holders', ''], ['volMin', null, 'Volume', '$'], ['feesMin', null, 'Fees paid', 'SOL'], ['curveMin', null, 'Bonding curve', '%']] },
];
const MAXK = (k: FK) => /Max$/.test(k);
const loadF = (): Filt => { try { return JSON.parse(localStorage.getItem('selene:tx:f2') || '{}'); } catch { return {}; } };
const loadP = (): Filt[] => { try { return JSON.parse(localStorage.getItem('selene:tx:fp') || '[]'); } catch { return []; } };

export function Feed({ sel, onPick, held, quick, onQuick, onBuy }: { sel: string | null; onPick: (m: string) => void; held: string[]; quick: number; onQuick: (v: number) => void; onBuy: (mint: string, sol: number) => void }) {
  const [, tick] = useState(0), [chip, setChip] = useState<'all' | 'stock' | 'mig'>('all'), [f, setF] = useState<Filt>({}), [draft, setDraft] = useState<Filt>({}), [open, setOpen] = useState(false), [ftab, setFtab] = useState('audit'), [mine, setMine] = useState<Filt[]>([]), [q, setQ] = useState('');
  const gone = useRef(0);
  useEffect(() => { setF(loadF()); setMine(loadP()); const iv = setInterval(() => { if (!document.hidden) tick(x => x + 1); }, 500); return () => clearInterval(iv); }, []);
  const rerender = useRef(() => tick(x => x + 1)).current;
  const save = (n: Filt) => { setF(n); try { localStorage.setItem('selene:tx:f2', JSON.stringify(n)); } catch { } };
  const saveMine = (m: Filt[]) => { setMine(m); try { localStorage.setItem('selene:tx:fp', JSON.stringify(m)); } catch { } };
  const usd = live.solUsd, now = Date.now();
  const pass = (r: ReturnType<typeof row>, f: Filt) => {
    const ageS = r.ageMs / 1000;
    if (f.mcMin && r.mc < f.mcMin) return false; if (f.mcMax && r.mc > f.mcMax) return false; if (f.ageMin && ageS < f.ageMin) return false; if (f.ageMax && ageS > f.ageMax) return false;
    if (f.holdersMin && r.s.holders < f.holdersMin) return false; if (f.volMin && r.t.volUsd < f.volMin) return false; if (f.feesMin && r.fees < f.feesMin) return false; if (f.curveMin && !r.t.mig && r.prog * 100 < f.curveMin) return false;
    if (f.top10Max != null && r.s.top10 > f.top10Max) return false; if (f.devMax != null && r.s.devPct > f.devMax) return false;
    if (f.bundleMax != null && !r.t.partial && r.bundle > f.bundleMax) return false; if (f.sniperMax != null && !r.t.partial && r.s.sniperPct > f.sniperMax) return false;
    return true;
  };
  const base = [...live.toks.values()].filter(t => t.trades.length && !t.mayhem && !t.cv?.mayhem && (t.cv !== undefined || !!t.mig)).map(t => row(t, usd)).filter(r => {
    const keep = r.t.mint === sel || held.includes(r.t.mint);
    if (!keep && r.ageMs > (r.t.mig ? 20 : 10) * 60000) return false;
    if (!keep && r.ageMs > 6000 && now - r.t.last > IDLE) return false;
    if (chip === 'stock' && !r.t.custom) return false; if (chip === 'mig' && !r.t.mig) return false;
    if (q && !(r.t.sym + ' ' + r.t.name + ' ' + r.t.mint).toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const rows = base.filter(r => r.t.mint === sel || held.includes(r.t.mint) || pass(r, f)).sort((a, b) => (b.t.mig || b.t.born) - (a.t.mig || a.t.born)).slice(0, 40);
  const matches = open ? base.filter(r => pass(r, draft)).length : 0;
  rows.forEach(r => wantMeta(r.t, rerender));
  useEffect(() => { if (!sel && rows[0]) onPick(rows[0].t.mint); }, [!!sel, rows[0]?.t.mint]);
  const nf = Object.keys(f).length;
  return <div className="tx-panel tx-feed" data-tour="feed">
    <div className="tx-ph"><span className={'tx-dot' + (live.up || live.pumpUp ? '' : ' off')} /><h4>Live · 0–10 min</h4><em className="tx-n">{rows.length}</em><span className="sp" />
      <button className={'tx-chip' + (open || nf ? ' on' : '')} onClick={() => { setDraft(f); setOpen(!open); }} aria-expanded={open}>{I.filt}{nf ? nf : 'Filters'}</button></div>
    <div className="tx-chips">{([['all', 'All'], ['stock', 'Stocks'], ['mig', 'Migrated']] as const).map(([k, l]) => <button key={k} className={'tx-chip' + (chip === k ? ' on' : '')} onClick={() => setChip(k)}>{l}</button>)}
      <span className="sp" /><label className="tx-quick" data-tour="quick"><span className="tx-bolt">{I.bolt}</span><input type="number" step={.05} min={.01} value={quick} onChange={e => onQuick(Math.max(.01, +e.target.value || .1))} aria-label="Quick buy size in SOL" /><em>SOL</em></label></div>
    {open && <div className="tx-fpop" role="dialog" aria-label="Filters">
      <div className="tx-ftabs">{[...FTABS.map(x => [x.id, x.label]), ['mine', 'Mine']].map(([id, l]) => <button key={id} className={ftab === id ? 'on' : ''} onClick={() => setFtab(id)}>{l}</button>)}</div>
      {ftab !== 'mine' ? <div className="tx-fgrid">{FTABS.find(x => x.id === ftab)!.f.map(([a, b, l, u]) => <div key={a} className="tx-rng"><small>{l}{u ? ` ${u}` : ''}</small><div>
        {[a, b].filter(Boolean).map(k => <label key={k!} className="tx-inw"><em>{MAXK(k!) ? 'max' : 'min'}</em><input type="number" value={draft[k!] ?? ''} onChange={e => { const n = { ...draft }; if (e.target.value === '') delete n[k!]; else n[k!] = +e.target.value; setDraft(n); }} /></label>)}</div></div>)}</div>
      : <div className="tx-mine">{[0, 1, 2].map(i => <div key={i} className="tx-mrow"><b>Preset {i + 1}</b><span className="m">{mine[i] ? `${Object.keys(mine[i]).length} rules` : 'empty'}</span><span className="sp" />{mine[i] && <button className="tx-chip" onClick={() => setDraft(mine[i])}>Load</button>}<button className="tx-chip" onClick={() => { const m = [...mine]; m[i] = draft; saveMine(m); }}>Save current</button></div>)}
        <input className="tx-in" value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or CA" aria-label="Search coins" /></div>}
      <div className="tx-ffoot"><span className="m">Matches now: <b>{matches}</b> of {base.length}</span><span className="sp" /><button className="tx-chip" onClick={() => setDraft({})}>Reset</button><button className="tx-chip go" onClick={() => { save(draft); setOpen(false); }}>Apply</button></div>
    </div>}
    <div className="tx-list">
      {!rows.length && <p className="tx-empty">{live.hasRelay ? 'Waiting for fresh coins with live trades…' : 'Live stream is offline.'}</p>}
      {rows.map(r => {
        const t = r.t, v = live.verdict.get(t.mint), m = metaOf.get(t.mint), tr = t.trades, last = tr[tr.length - 1];
        const ref = tr.find(x => x.t >= now - 60000) || tr[0], ch = ref && ref.pu ? (t.pu / ref.pu - 1) * 100 : 0, up = ch >= 0;
        const sp = tr.filter(x => x.t >= now - 90000 && x.pu > 0).slice(-30).map(x => x.pu), mn = Math.min(...sp), mx = Math.max(...sp);
        const idle = now - t.last, fading = r.ageMs > 6000 && idle > IDLE * .66 && !held.includes(t.mint) && t.mint !== sel;
        return <div key={t.mint} className={'tx-row' + (t.mint === sel ? ' sel' : '') + (fading ? ' fade' : '') + (last && now - last.t < 700 ? (last.buy ? ' fb' : ' fs') : '')} onClick={() => onPick(t.mint)}>
          <div className="tx-av"><Img t={t} size={48} /><em>{ago(r.ageMs)}</em></div>
          <div className="tx-mid">
            <div className="tx-nm"><b>{t.sym}</b><span>{t.name !== t.sym ? t.name : ''}</span>
              <span className="tx-soc">{m?.x && <a href={m.x} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} aria-label="X">{I.x}</a>}{m?.tg && <a href={m.tg} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} aria-label="Telegram">{I.tg}</a>}{m?.web && <a href={m.web} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} aria-label="Website">{I.web}</a>}</span>
              {v?.tone === 'ok' && <Tip t={TIPS.pick}><span className="tx-pick"><i />PICK</span></Tip>}{t.mig && <span className="tx-tag g">PumpSwap</span>}{t.custom && <span className="tx-tag y">Stock</span>}{t.cv?.cashback && <span className="tx-tag c">Cashback</span>}{r.kols > 0 && <span className="tx-tag k">KOL {r.kols}</span>}
            </div>
            <div className="tx-mt"><span>MC <b>{k$(r.mc)}</b></span><span>V <b>{k$(t.volUsd)}</b></span><span className={up ? 'up' : 'dn'}>{up ? '+' : '−'}{Math.abs(ch).toFixed(0)}%</span></div>
            <div className="tx-ti"><Tip t={TIPS.holders}>{I.h}{r.s.holders}</Tip><Tip t={TIPS.top10}><span className={r.s.top10 > 30 ? 'dn' : ''}>{I.t}{r.s.top10.toFixed(0)}%</span></Tip><Tip t={TIPS.dev}><span className={r.s.devPct > 8 ? 'dn' : ''}>{I.d}{r.s.devPct.toFixed(0)}%</span></Tip><Tip t={TIPS.snipers}><span>{I.s}{t.partial ? '?' : r.s.snipers}</span></Tip><Tip t={TIPS.bundle}><span className={r.bundle > 15 ? 'dn' : ''}>{I.b}{t.partial ? '?' : r.bundle.toFixed(0) + '%'}</span></Tip></div>
          </div>
          <div className="tx-rt">
            {sp.length > 2 ? <svg className="tx-spk" viewBox="0 0 64 20" preserveAspectRatio="none"><path d={sp.map((p, i) => (i ? 'L' : 'M') + (i / (sp.length - 1) * 64).toFixed(1) + ',' + (18 - (p - mn) / (mx - mn || 1) * 16).toFixed(1)).join('')} fill="none" stroke={up ? 'var(--up)' : 'var(--dn)'} strokeWidth="1.4" /></svg> : <span className="tx-spk" />}
            <button className="tx-qb" onClick={e => { e.stopPropagation(); onBuy(t.mint, quick); }} aria-label={`Buy ${t.sym} for ${quick} SOL`}>{I.bolt}{quick}</button>
          </div>
          {!t.mig && <div className="tx-curve"><i style={{ width: `${Math.round(r.prog * 100)}%` }} /></div>}
        </div>;
      })}
    </div>
  </div>;
}

// ── Chart ─────────────────────────────────────────────────
const TFS = [[1, '1s'], [5, '5s'], [15, '15s'], [60, '1m']] as const;
type Pin = { i: number; time: number; col: string; txt: string; below: boolean; w: string };
export function Chart({ mint, entry, onSel }: { mint: string | null; entry?: number | null; onSel?: (m: string) => void }) {
  const box = useRef<HTMLDivElement>(null), ov = useRef<HTMLDivElement>(null), api = useRef<any>(null);
  const [tf, setTf] = useState(5), [mode, setMode] = useState<'mc' | 'px'>('mc'), [cur, setCur] = useState<'usd' | 'sol'>('usd'), [pins, setPins] = useState(true), [logS, setLogS] = useState(false);
  const [hov, setHov] = useState<any>(null), [, tick] = useState(0), [tab, setTab] = useState<'trades' | 'holders' | 'dev'>('trades');
  const t = mint ? live.toks.get(mint) || null : null;
  useEffect(() => { const iv = setInterval(() => { if (!document.hidden) tick(x => x + 1); }, 1000); return () => clearInterval(iv); }, []);
  // create the chart once
  useEffect(() => {
    let dead = false, ro: ResizeObserver | null = null;
    import('lightweight-charts').then(LC => {
      if (dead || !box.current) return;
      const el = box.current, css = getComputedStyle(el);
      const up = css.getPropertyValue('--up').trim() || '#2ebd85', dn = css.getPropertyValue('--dn').trim() || '#f6465d';
      const ch = LC.createChart(el, { width: el.clientWidth, height: el.clientHeight, layout: { background: { type: LC.ColorType.Solid, color: 'transparent' }, textColor: '#6b6d75', fontSize: 11, fontFamily: 'Inter, Onest, sans-serif', attributionLogo: false } as any,
        grid: { vertLines: { color: 'rgba(255,255,255,.025)' }, horzLines: { color: 'rgba(255,255,255,.035)' } }, rightPriceScale: { borderVisible: false, scaleMargins: { top: .12, bottom: .18 } }, trackingMode: { exitMode: 1 } as any,
        timeScale: { borderVisible: false, timeVisible: true, secondsVisible: true, rightOffset: 12, barSpacing: 6, minBarSpacing: .5, shiftVisibleRangeOnNewBar: true },
        handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true }, handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: true }, kineticScroll: { mouse: false, touch: false },
        crosshair: { mode: LC.CrosshairMode.Normal, vertLine: { color: 'rgba(255,255,255,.18)', labelBackgroundColor: '#1d1f27' }, horzLine: { color: 'rgba(255,255,255,.18)', labelBackgroundColor: '#1d1f27' } } });
      const cs = ch.addCandlestickSeries({ upColor: up, downColor: dn, borderVisible: false, wickUpColor: up, wickDownColor: dn });
      const vs = ch.addHistogramSeries({ priceScaleId: 'v', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
      ch.priceScale('v').applyOptions({ scaleMargins: { top: .84, bottom: 0 }, visible: false } as any);
      api.current = { ch, cs, vs, up, dn, line: null, key: '' };
      ch.subscribeCrosshairMove((p: any) => { const d = p?.seriesData?.get(cs); setHov(d && d.open != null ? d : null); });
      ch.timeScale().subscribeVisibleLogicalRangeChange(() => tick(x => x + 1));
      ro = new ResizeObserver(() => ch.applyOptions({ width: el.clientWidth, height: el.clientHeight })); ro.observe(el);
      tick(x => x + 1);
    });
    return () => { dead = true; ro?.disconnect(); api.current?.ch.remove(); api.current = null; };
  }, []);
  // data → candles
  const usd = live.solUsd || 0, div = cur === 'sol' && usd ? usd : 1, mul = mode === 'mc' ? SUPPLY : 1;
  const tr = t ? t.trades.filter(x => x.pu > 0) : [];
  const candles = useMemo(() => {
    const ms = tf * 1000, out: any[] = [], vol: any[] = [];
    for (const x of tr) {
      const k = Math.floor(x.t / ms) * tf, v = x.pu * mul / div, c = out[out.length - 1];
      if (!c || c.time !== k) { const o = c ? c.close : v; out.push({ time: k, open: o, high: Math.max(o, v), low: Math.min(o, v), close: v }); vol.push({ time: k, value: x.usd, b: x.buy ? x.usd : 0 }); }
      else { c.high = Math.max(c.high, v); c.low = Math.min(c.low, v); c.close = v; const vv = vol[vol.length - 1]; vv.value += x.usd; if (x.buy) vv.b += x.usd; }
    }
    return { out, vol };
  }, [tr.length, tr[tr.length - 1]?.t, tf, mode, cur, mint]);
  useEffect(() => {
    const a = api.current; if (!a) return;
    const fmtP = (v: number) => cur === 'sol' ? (mode === 'mc' ? v.toFixed(1) + ' SOL' : v.toExponential(2)) : mode === 'mc' ? k$(v) : '$' + (v < .001 ? v.toExponential(2) : v.toFixed(6));
    a.cs.applyOptions({ priceFormat: { type: 'custom', formatter: fmtP, minMove: 1e-12 } });
    a.ch.priceScale('right').applyOptions({ mode: logS ? 1 : 0 });
    const vcol = (v: any) => ({ time: v.time, value: v.value, color: v.b >= v.value / 2 ? 'rgba(46,189,133,.35)' : 'rgba(246,70,93,.35)' });
    const key = mint + tf + mode + cur, n = candles.out.length;
    // New coin or timeframe: full reload, zoomed out like Axiom and pinned to the live edge. Otherwise only the newest bars move.
    if (a.key !== key || !a.n || n < a.n || n - a.n > 2) { a.cs.setData(candles.out); a.vs.setData(candles.vol.map(vcol)); if (a.key !== key) { a.ch.timeScale().applyOptions({ barSpacing: 6 }); a.ch.timeScale().scrollToRealTime(); } a.key = key; }
    else { for (let i = Math.max(0, a.n - 1); i < n; i++) { a.cs.update(candles.out[i]); a.vs.update(vcol(candles.vol[i])); } }
    a.n = n;
    if (a.line) { a.cs.removePriceLine(a.line); a.line = null; }
    if (entry && t) a.line = a.cs.createPriceLine({ price: entry * mul / div, color: '#2ebd85', lineStyle: 2, lineWidth: 1, axisLabelVisible: true, title: 'entry' });
  }, [candles, logS, entry]);
  // Marks like Axiom: a small circle at the price of each notable trade — DB/DS dev, SB/SS snipers, BB/BS launch bundle, KOL with a face
  type Mk = { time: number; v: number; txt: string; col: string; w: string; kol: boolean; buy: boolean };
  const marks: Mk[] = [];
  if (t && pins) {
    const snip = new Set(t.partial ? [] : tr.filter(x => x.buy && x.w !== t.dev && t.firstBn && x.bn > 0 && x.bn <= t.firstBn + 2).map(x => x.w));
    const bund = new Set(t.partial ? [] : tr.filter(x => x.buy && x.w !== t.dev && t.firstBn && x.bn === t.firstBn).map(x => x.w));
    for (const x of tr) {
      const k = Math.floor(x.t / (tf * 1000)) * tf, kol = isKol(x.w), dev = x.w === t.dev;
      const kind = dev ? 'D' : kol ? 'K' : bund.has(x.w) ? 'B' : snip.has(x.w) ? 'S' : ''; if (!kind) continue;
      marks.push({ time: k, v: x.pu * mul / div, buy: x.buy, w: x.w, kol, txt: kind === 'K' ? (KOL_META[x.w]?.name || 'K').slice(0, 2).toUpperCase() : kind + (x.buy ? 'B' : 'S'),
        col: kind === 'K' ? '#8c7bff' : !x.buy ? '#f6465d' : kind === 'D' ? '#2ebd85' : kind === 'B' ? '#ff8a3d' : '#f0b90b' });
    }
  }
  const a = api.current, pos = (m: Mk) => { if (!a) return null; const x = a.ch.timeScale().timeToCoordinate(m.time); const y = a.cs.priceToCoordinate(m.v); return x == null || y == null ? null : { x, y }; };
  const stack = new Map<string, number>();
  const lc = hov || candles.out[candles.out.length - 1], fmtV = (v: number) => cur === 'sol' ? v.toFixed(mode === 'mc' ? 1 : 9) : mode === 'mc' ? k$(v) : '$' + v.toPrecision(3);
  const s = t ? stats(t) : null, recent = t ? t.trades.slice(-40).reverse() : [];
  const label = (w: string) => t && w === t.dev ? 'dev' : KOL_META[w]?.name ? '@' + (KOL_META[w].x || KOL_META[w].name) : wshort(w);
  const holders = t ? [...t.bal.entries()].filter(([, b]) => b > 0).sort((x, y) => y[1] - x[1]).slice(0, 20) : [];
  return <div className="tx-panel tx-chartp" data-tour="chart">
    {!t ? <div className="tx-empty big">Pick a coin on the left. Its candles, trades and holders open here.</div> : <Head t={t} />}
    <div className="tx-tb">{TFS.map(([v, l]) => <button key={v} className={tf === v ? 'on' : ''} onClick={() => setTf(v)}>{l}</button>)}<i className="sep" />
      <button className={mode === 'mc' ? 'on' : ''} onClick={() => setMode('mc')}>MC</button><button className={mode === 'px' ? 'on' : ''} onClick={() => setMode('px')}>Price</button><i className="sep" />
      <button className={cur === 'usd' ? 'on' : ''} onClick={() => setCur('usd')}>USD</button><button className={cur === 'sol' ? 'on' : ''} onClick={() => setCur('sol')}>SOL</button><i className="sep" />
      <button className={pins ? 'on' : ''} onClick={() => setPins(!pins)}>Pins</button><button className={logS ? 'on' : ''} onClick={() => setLogS(!logS)}>Log</button><span className="sp" />
      <button onClick={() => { const t = api.current?.ch.timeScale(); t?.applyOptions({ barSpacing: 6 }); t?.scrollToRealTime(); }} title="Back to live">Live ⟶</button></div>
    <div className="tx-chart">
      <div ref={box} className="tx-cv" />
      {t && lc && <div className="tx-leg"><b>{t.sym}</b> · {tf}s · {t.mig ? 'PumpSwap' : 'pump.fun'} &nbsp; <span className="m">O</span> {fmtV(lc.open)} <span className="m">H</span> {fmtV(lc.high)} <span className="m">L</span> {fmtV(lc.low)} <span className="m">C</span> <span className={lc.close >= lc.open ? 'up' : 'dn'}>{fmtV(lc.close)} {lc.open ? ((lc.close / lc.open - 1) * 100).toFixed(1) : '0'}%</span>
        <br /><span className="m">Buys 1m</span> {s?.b1} · <span className="m">Sells 1m</span> {s?.s1} · <span className="m">Buyers</span> {s?.buyers1}</div>}
      <div className="tx-ov" ref={ov}>{marks.slice(-80).map((m, i) => { const q = pos(m); if (!q) return null; const sk = Math.round(q.x / 6) + ':' + Math.round(q.y / 14), n = stack.get(sk) || 0; stack.set(sk, n + 1); return <span key={i} title={`${m.txt} · ${m.buy ? 'buy' : 'sell'}`} className={'tx-mk' + (m.kol ? ' k' : '')} style={{ left: q.x, top: q.y - n * 15, ['--c' as any]: m.col, background: m.kol ? art(m.w) : undefined }}>{m.txt}</span>; })}</div>
      {t && !tr.length && <div className="tx-empty abs">Waiting for the first trades…</div>}
    </div>
    <div className="tx-tabs2">{([['trades', 'Trades'], ['holders', `Holders ${s?.holders ?? ''}`], ['dev', 'Dev']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    <div className="tx-tbl">
      {tab === 'trades' && recent.map((x, i) => <div key={i} className="tx-tr"><span className="m">{ago(Date.now() - x.t)}</span><span className={x.buy ? 'up' : 'dn'}>{x.buy ? 'Buy' : 'Sell'}</span><span>{k$(x.pu * SUPPLY)}</span><span className={x.buy ? 'up' : 'dn'}>{usd ? (x.usd / usd).toFixed(3) : '—'} SOL</span><span className={isKol(x.w) ? 'k' : t && x.w === t.dev ? 'y' : ''}><i className="tx-wav" style={{ background: art(x.w) }} />{label(x.w)}</span><a className="m" href={`https://solscan.io/account/${x.w}`} target="_blank" rel="noreferrer">↗</a></div>)}
      {tab === 'holders' && holders.map(([w, b], i) => <div key={w} className="tx-tr h"><span className="m">#{i + 1}</span><span className={isKol(w) ? 'k' : t && w === t.dev ? 'y' : ''}><i className="tx-wav" style={{ background: art(w) }} />{label(w)}</span><span>{(b / SUPPLY * 100).toFixed(2)}%</span><span className="tx-hb"><i style={{ width: `${Math.min(100, b / SUPPLY * 100 * 4)}%` }} /></span><a className="m" href={`https://solscan.io/account/${w}`} target="_blank" rel="noreferrer">↗</a></div>)}
      {tab === 'dev' && t && <div className="tx-devp"><p><span className="m">Creator</span> <a href={`https://solscan.io/account/${t.dev}`} target="_blank" rel="noreferrer">{t.dev ? wshort(t.dev) : '—'}</a></p><p><span className="m">Holds</span> {s?.devPct.toFixed(2)}% · <span className="m">sold</span> {t.devSold ? k$(t.devSold) : 'nothing'}</p><p className="m">{t.devSold && (s?.devPct || 0) > 3 ? 'The creator is selling while still holding a lot — SELENE will not enter.' : t.devSold ? 'The creator sold out early. Common and usually harmless.' : 'The creator has not sold.'}</p></div>}
      {t && tab === 'trades' && !recent.length && <p className="tx-empty">No trades yet.</p>}
    </div>
  </div>;
}

function Head({ t }: { t: Tok }) {
  const usd = live.solUsd, s = stats(t), p = pairOf(t, usd), mc = t.pu * SUPPLY, m = metaOf.get(t.mint), [ok, setOk] = useState(false);
  const first = t.trades.find(x => x.pu > 0), ch = first ? (t.pu / first.pu - 1) * 100 : 0, v = live.verdict.get(t.mint);
  return <div className="tx-head">
    <Img t={t} size={46} />
    <div className="tx-hid"><div className="tx-nm"><b className="big">{t.sym}</b><span>{t.name !== t.sym ? t.name : ''}</span>{v?.tone === 'ok' && <span className="tx-pick"><i />WATCHING</span>}</div>
      <div className="tx-hrow"><button className="tx-ca" onClick={() => { copy(t.mint); setOk(true); setTimeout(() => setOk(false), 1000); }}>{ok ? 'copied' : wshort(t.mint)}{I.copy}</button>
        {m?.x && <a className="tx-ib" href={m.x} target="_blank" rel="noreferrer" aria-label="X">{I.x}</a>}{m?.tg && <a className="tx-ib" href={m.tg} target="_blank" rel="noreferrer" aria-label="Telegram">{I.tg}</a>}{m?.web && <a className="tx-ib" href={m.web} target="_blank" rel="noreferrer" aria-label="Website">{I.web}</a>}
        <span className="m">{ago(Date.now() - (t.mig || t.born))}</span></div></div>
    <div className="tx-mc"><b>{k$(mc)}</b><span className={ch >= 0 ? 'up' : 'dn'}>{ch >= 0 ? '+' : '−'}{Math.abs(ch).toFixed(1)}%</span></div>
    <span className="sp" />
    <div className="tx-ks"><small>Liquidity</small><b>{k$(p.liq)}</b></div><div className="tx-ks"><small>Volume</small><b>{k$(t.volUsd)}</b></div><div className="tx-ks"><Tip t={TIPS.holders}><small>Holders</small></Tip><b>{s.holders}</b></div>
    <div className="tx-ks"><Tip t={TIPS.curve}><small>{t.mig ? 'Migrated' : `Curve ${Math.round(progress(t, usd) * 100)}%`}</small></Tip><span className="tx-bc"><i style={{ width: `${Math.round(progress(t, usd) * 100)}%` }} /></span></div>
  </div>;
}

// ── Trade settings: profiles P1–P3 and editable presets (kept in this browser) ──
export type Prof = { slip: number; prio: number; tip: number; mev: boolean };
const DPROF: Prof[] = [{ slip: 15, prio: .001, tip: .0005, mev: true }, { slip: 25, prio: .003, tip: .001, mev: true }, { slip: 10, prio: .0005, tip: 0, mev: false }];
const rd = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch { return d; } };
const wr = (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
export function tradeProfile(): Prof { if (typeof window === 'undefined') return DPROF[0]; const ps = rd<Prof[]>('selene:prof', DPROF), i = rd<number>('selene:prof:i', 0); return ps[i] || DPROF[0]; }
export const autoExit = () => typeof window === 'undefined' ? true : rd<boolean>('selene:autoexit', true);
// A preset button you can rename: double-click (or the pencil) turns it into an input
function Preset({ v, on, onPick, onEdit, cls, suf = '' }: { v: number; on?: boolean; onPick: () => void; onEdit: (n: number) => void; cls?: string; suf?: string }) {
  const [ed, setEd] = useState(false), [t, setT] = useState(String(v));
  if (ed) return <input className={'tx-pin-in ' + (cls || '')} autoFocus value={t} onChange={e => setT(e.target.value)} onBlur={() => { const n = +t.replace(',', '.'); if (n > 0) onEdit(n); setEd(false); }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEd(false); }} />;
  return <button className={(on ? 'on ' : '') + (cls || '')} onClick={onPick} onDoubleClick={() => { setT(String(v)); setEd(true); }} title="Double-click to edit">{v}{suf}<i className="tx-pen" onClick={e => { e.stopPropagation(); setT(String(v)); setEd(true); }}>✎</i></button>;
}

// ── Right panel ───────────────────────────────────────────
export function TradePanel({ mint, pos, settings, paused, onBuy, onSell, onToggle, onEdit, children }: { mint: string | null; pos: any | null; settings: any; paused: boolean; onBuy: (m: string, sol: number) => void; onSell: (pool: string, pct: number) => void; onToggle: (on: boolean) => void; onEdit: () => void; children?: React.ReactNode }) {
  const [side, setSide] = useState<'buy' | 'sell' | 'auto'>('buy'), [amt, setAmt] = useState(.25), [, tick] = useState(0);
  const [bp, setBp] = useState<number[]>([.1, .25, .5, 1]), [sp, setSp] = useState<number[]>([25, 50, 75, 100]), [profs, setProfs] = useState<Prof[]>(DPROF), [pi, setPi] = useState(0), [ax, setAx] = useState(true);
  useEffect(() => { setBp(rd('selene:bp', [.1, .25, .5, 1])); setSp(rd('selene:sp', [25, 50, 75, 100])); setProfs(rd('selene:prof', DPROF)); setPi(rd('selene:prof:i', 0)); setAx(rd('selene:autoexit', true)); }, []);
  const pr = profs[pi] || DPROF[0], upP = (o: Partial<Prof>) => { const n = profs.map((x, i) => i === pi ? { ...x, ...o } : x); setProfs(n); wr('selene:prof', n); };
  useEffect(() => { const iv = setInterval(() => { if (!document.hidden) tick(x => x + 1); }, 1500); return () => clearInterval(iv); }, []);
  const t = mint ? live.toks.get(mint) || null : null, usd = live.solUsd;
  const p = t ? pairOf(t, usd) : null, s = t ? stats(t) : null, v = t ? live.verdict.get(t.mint) : null;
  const r = pos && pos.entry ? pos.px / pos.entry : 1, val = pos ? pos.size * r : 0, pnl = pos ? pos.size * (r - 1) + (pos.got || 0) : 0;
  const tone = !p ? '' : p.pass && p.score >= 60 ? 'ok' : p.score < 40 || !p.pass ? 'bad' : 'wait';
  const head = !p ? '' : tone === 'ok' ? 'SELENE: worth a look' : tone === 'bad' ? 'SELENE: skip it' : 'SELENE: wait';
  const why = !p ? '' : v?.text && v.tone !== 'ok' ? v.text : p.why;
  const flow = s ? Math.round(s.flow * 100) : 50;
  const impact = p && usd && p.liq ? Math.min(99, amt * usd / p.liq * 100) : 0;
  return <div className="tx-panel tx-right" data-tour="buy">
    {t && p && s ? <div className={'tx-verd ' + tone}>
      <div className="tx-score" style={{ ['--p' as any]: p.score + '%' }}><b>{p.score}</b></div>
      <div className="tx-vt"><b><span className="tx-orb" />{head}</b><p>{why.charAt(0).toUpperCase() + why.slice(1)}{t.kolBuys.length ? ` · ${new Set(t.kolBuys).size} KOL in` : ''}</p>
        <div className="tx-pr"><i style={{ width: flow + '%' }} /><i className="s" style={{ width: (100 - flow) + '%' }} /></div><div className="tx-prl"><span>Buys {flow}% · 1m</span><span>Sells {100 - flow}%</span></div></div>
    </div> : <div className="tx-verd"><div className="tx-vt"><b><span className="tx-orb" />SELENE</b><p>Pick a coin and I tell you what I see.</p></div></div>}
    <div className="tx-buy">
      <div className="tx-seg" role="tablist"><button className={side === 'buy' ? 'on b' : ''} onClick={() => setSide('buy')}>Buy</button><button className={side === 'sell' ? 'on s' : ''} onClick={() => setSide('sell')}>Sell</button><button data-tour="auto" className={side === 'auto' ? 'on a' : ''} onClick={() => setSide('auto')}><span className="tx-orb xs" />Auto</button></div>
      {side === 'buy' && <>
        <label className="tx-amt"><span className="m">AMOUNT</span><span className="sp" /><input type="number" step={.05} min={.01} value={amt} onChange={e => setAmt(Math.max(0, +e.target.value))} aria-label="Amount in SOL" /><span className="tx-sol" /></label>
        <div className="tx-pre">{bp.map((x, i) => <Preset key={i} v={x} on={amt === x} onPick={() => setAmt(x)} onEdit={n => { const b = [...bp]; b[i] = n; setBp(b); wr('selene:bp', b); setAmt(n); }} />)}</div>
        <div className="tx-profs">{profs.map((_, i) => <button key={i} className={pi === i ? 'on' : ''} onClick={() => { setPi(i); wr('selene:prof:i', i); }}>P{i + 1}</button>)}</div>
        <div className="tx-sets">
          <label className="tx-set"><small>↦ Slip</small><span><input type="number" value={pr.slip} onChange={e => upP({ slip: Math.max(1, +e.target.value) })} />%</span></label>
          <label className="tx-set"><small>⚡ Priority</small><span><input type="number" step={.0005} value={pr.prio} onChange={e => upP({ prio: Math.max(0, +e.target.value) })} /></span></label>
          <button className={'tx-set' + (pr.mev ? ' ok' : '')} onClick={() => upP({ mev: !pr.mev })}><small>⛨ MEV</small><span>{pr.mev ? 'On' : 'Off'}</span></button>
        </div>
        <button className="tx-go tx-go2" disabled={!t || !amt || impact > pr.slip} onClick={() => t && onBuy(t.mint, amt)}>{impact > pr.slip ? `Impact ${impact.toFixed(1)}% > slip ${pr.slip}%` : `Buy ${t?.sym || ''}`}<small>{amt} SOL{t && usd && t.pu ? ` ≈ ${k$(amt * usd / t.pu).replace('$', '')} ${t.sym}` : ''}</small></button>
        <div className="tx-rows"><div><span>Bribe (Jito tip)</span><span><input type="number" step={.0005} value={pr.tip} onChange={e => upP({ tip: Math.max(0, +e.target.value) })} /> SOL</span></div><div><span>Total fee</span><span>≈ {(pr.prio + pr.tip + amt * .01).toFixed(4)} SOL</span></div><div><span>Price impact</span><span className={impact > pr.slip * .6 ? 'dn' : 'up'}>{impact.toFixed(1)}%</span></div></div>
        <div className="tx-ax"><div className="tx-axh"><span>Auto take-profit / stop</span><button role="switch" aria-checked={ax} className={'tx-sw xs' + (ax ? ' on' : '')} onClick={() => { setAx(!ax); wr('selene:autoexit', !ax); }}><i /></button></div>
          {ax && <div className="tx-tp"><div><small>Take profit</small><b className="up">+{Math.round((settings.l1x - 1) * 100)}% · sell {settings.l1p}%</b></div><div><small>Stop loss</small><b className="dn">−{settings.stop}%</b></div><div><small>Trailing</small><b>{settings.trail}% from high</b></div><div><small>Max hold</small><b>{settings.holdMinutes} min</b></div></div>}
          {ax && <button className="tx-link sm" onClick={onEdit}>Edit exits in Genesis Lab →</button>}</div></>}
      {side === 'sell' && (pos ? <><div className="tx-sells">{sp.map((x, i) => <Preset key={i} v={x} suf="%" cls="s" onPick={() => onSell(pos.pool, x)} onEdit={n => { const b = [...sp]; b[i] = Math.min(100, n); setSp(b); wr('selene:sp', b); }} />)}</div><p className="tx-note">Sells part of your {pos.sym} position at the live price. Double-click a button to change its %.</p></> : <p className="tx-note">You don’t hold {t?.sym || 'this coin'}. Buy first, then sell here in parts.</p>)}
      {side === 'auto' && <div className="tx-auto">
        <div className="tx-arow"><button role="switch" aria-checked={!paused} className={'tx-sw' + (paused ? '' : ' on')} onClick={() => onToggle(paused)}><i /></button><div><b>{paused ? 'Paper exits paused' : 'Paper exits enabled'}</b><small>Applies to manual paper positions while the terminal is open.</small></div></div>
        <div className="tx-agrid"><span><small>Size</small>{settings.size} SOL</span><span><small>Budget</small>{settings.budget} SOL</span><span><small>Stop</small>−{settings.stop}%</span><span><small>First take</small>{settings.l1x}× · {settings.l1p}%</span><span><small>Trail</small>{settings.trail}%</span><span><small>Slots</small>{settings.maxPos}</span></div>
        <button className="tx-ghost" onClick={onEdit}>Edit settings in Genesis Lab</button></div>}
    </div>
    {pos && <div className="tx-pos"><div className="r1"><span className="tx-lab">Your position</span><span className="m">{pos.full} SOL in · {val.toFixed(3)} now</span></div>
      <div className="r1"><b className={pnl >= 0 ? 'up' : 'dn'}>{pnl >= 0 ? '+' : '−'}{Math.abs(pnl).toFixed(3)} SOL</b><b className={r >= 1 ? 'up' : 'dn'}>{r >= 1 ? '+' : '−'}{Math.abs((r - 1) * 100).toFixed(1)}%</b></div>
      <div className="tx-sells">{sp.map((x, i) => <Preset key={i} v={x} suf="%" cls="s" onPick={() => onSell(pos.pool, x)} onEdit={n => { const b = [...sp]; b[i] = Math.min(100, n); setSp(b); wr('selene:sp', b); }} />)}</div>{pos.hold && <p className="tx-note">Auto exits are off for this position.</p>}</div>}
    {t && s && <div className="tx-g4">
      <div><Tip t={TIPS.top10}><small>Top 10</small></Tip><b className={s.top10 > 30 ? 'dn' : ''}>{s.top10.toFixed(1)}%</b></div>
      <div><Tip t={TIPS.dev}><small>Dev</small></Tip><b className={t.devSold && s.devPct > 3 ? 'dn' : 'up'}>{s.devPct.toFixed(1)}%</b></div>
      <div><Tip t={TIPS.bundle}><small>Bundle</small></Tip><b className={Math.max(s.bundlePct, s.bundledPct) > 15 ? 'dn' : ''}>{t.partial ? '?' : Math.max(s.bundlePct, s.bundledPct).toFixed(1) + '%'}</b></div>
      <div><Tip t={TIPS.snipers}><small>Snipers</small></Tip><b>{t.partial ? '?' : `${s.snipers} · ${s.sniperPct.toFixed(1)}%`}</b></div>
      <div><Tip t={TIPS.kol}><small>KOL</small></Tip><b className="k">{new Set(t.kolBuys).size}</b></div>
      <div><Tip t={TIPS.fees}><small>Fees</small></Tip><b>{usd ? (t.volUsd * (t.mig ? .003 : .0125) / usd).toFixed(2) : '—'}</b></div>
    </div>}
    {children}
  </div>;
}

// ── Toasts: what SELENE just did ──────────────────────────
export function Toasts({ jr }: { jr: { t: number; c: string; who: string; text: string }[] }) {
  const [list, setList] = useState<{ id: number; c: string; text: string }[]>([]), seen = useRef(0);
  useEffect(() => {
    if (!seen.current) { seen.current = jr[0]?.t || Date.now(); return; }
    const fresh = jr.filter(j => j.t > seen.current && (j.c === 'ok' || j.c === 'bad') && !/^Watching/.test(j.text)).slice(0, 3);
    if (jr[0]) seen.current = Math.max(seen.current, jr[0].t);
    if (!fresh.length) return;
    const add = fresh.map((j, i) => ({ id: j.t + i, c: j.c, text: j.text }));
    setList(l => [...add, ...l].slice(0, 3));
    add.forEach(a => setTimeout(() => setList(l => l.filter(x => x.id !== a.id)), 6000));
  }, [jr[0]?.t]);
  return <div className="tx-toasts" aria-live="polite">{list.map(x => <div key={x.id} className={'tx-toast ' + x.c}><span className="tx-orb lg" /><p>{x.text}</p><button onClick={() => setList(l => l.filter(y => y.id !== x.id))} aria-label="Close">×</button></div>)}</div>;
}
