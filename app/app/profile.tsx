'use client';
// Profile: result, equity curve, the neuron team, how she sells, trade history.
import { useEffect, useMemo, useState } from 'react';
import { advice } from '@/lib/advice';
const SRC: Record<string,string>={manual:'You'};
import { NAME } from '@/lib/brand';
import Ticker from '@/components/ui/ticker';
import { SmoothChart } from './cockpit';
import { tiny } from '@/lib/xp';

const fmt = (v: number, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (v: number) => (v >= 0 ? '+' : '−');
const sol = (v: number, d = 3) => `${sgn(v)}${tiny(v, d)}`;
const dur = (m: number) => m < 1 ? `${Math.round(m * 60)} s` : m < 60 ? `${fmt(m, m < 10 ? 1 : 0)} min` : `${fmt(m / 60, 1)} h`;
const WHY: Record<string, string> = { 'manual': 'Sold by hand', 'ladder': 'Full ladder', 'spike': 'Spike', 'stop from high': 'Stop from high', 'trailing stop': 'Trailing stop', 'breakeven': 'Breakeven', 'stop': 'Stop', 'time': 'Time exit', 'developer': 'Developer sold', 'dump': 'Big dump', 'liquidity': 'Liquidity left', 'stop all': 'Stop all' };

function CA({ mint }: { mint?: string }) {
  const [ok, setOk] = useState(false);
  if (!mint) return null;
  return <button className={'ca' + (ok ? ' done' : '')} title={`Copy CA: ${mint}`} aria-label={`Copy token address ${mint}`}
    onClick={async () => { try { await navigator.clipboard.writeText(mint); } catch {} setOk(true); setTimeout(() => setOk(false), 1200); }}>{ok ? 'copied' : `${mint.slice(0, 4)}…${mint.slice(-4)}`}</button>;
}

export default function Profile({ st, pk, solUsd, onProfile, onTrade, onApply, onToggle, onAdvice }: { st: any; pk: string; solUsd: number; onProfile: (v:any) => void; onTrade: () => void; onApply?: (v: any) => void; onToggle?: (on: boolean) => void; onAdvice?: (tips: any[], who: string) => void }) {
  const closed: any[] = st.closed || [];
  const un = (st.pos || []).reduce((v: number, p: any) => v + p.size * ((p.entry ? p.px / p.entry : 1) - 1), 0);
  const total = (st.real || 0) + un;
  const s = st.s;

  const k = useMemo(() => {
    const w = closed.filter(c => c.pnl > 0), l = closed.filter(c => c.pnl <= 0);
    const gw = w.reduce((a, c) => a + c.pnl, 0), gl = -l.reduce((a, c) => a + c.pnl, 0);
    const best = closed.reduce((m, c) => (!m || c.pnl > m.pnl ? c : m), null as any), worst = closed.reduce((m, c) => (!m || c.pnl < m.pnl ? c : m), null as any);
    const holds = closed.filter(c => c.t0).map(c => (c.t - c.t0) / 60000);
    // Equity curve over closed trades, oldest to newest
    let acc = 0; const curve = [0, ...[...closed].reverse().map(c => (acc += c.pnl))];
    const reasons: Record<string, { n: number; sum: number }> = {};
    closed.forEach(c => { const r = reasons[c.why] || (reasons[c.why] = { n: 0, sum: 0 }); r.n++; r.sum += c.pnl; });
    return {
      n: closed.length, wr: closed.length ? w.length / closed.length : null, avgW: w.length ? gw / w.length : null, avgL: l.length ? -gl / l.length : null,
      pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : null, best, worst, hold: holds.length ? holds.reduce((a, b) => a + b, 0) / holds.length : null,
      curve, reasons: Object.entries(reasons).sort((a, b) => b[1].n - a[1].n), since: closed.length ? closed[closed.length - 1].t : null,
    };
  }, [closed]);

  // Your trading: stats of the signed-in wallet's own swaps (or any wallet pasted in demo), and the settings that drive Selene
  const [addr, setAddr] = useState(pk !== 'demo' ? pk : ''), [ts, setTs] = useState<any>(null), [busy, setBusy] = useState(false), [v, setV] = useState<any>({ ...s });
  const [notice,report]=useState('');
  const load = (w:string)=>{
    setTs(null);
    if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(w)){report('Enter a valid public Solana address.');return}
    report('');setBusy(true);
    fetch('/api/style?w='+w+'&pages=10').then(r=>r.json()).then(j=>{
      if(!j.ok)throw Error();
      setTs(j);
    }).catch(()=>report('Wallet data unavailable. Try again later.')).finally(()=>setBusy(false));
  };
  useEffect(() => { if (addr) load(addr); }, []);
  useEffect(() => { setV({ ...s }); }, [s]);
  useEffect(()=>onProfile(ts),[ts,onProfile]);
  const pc = (x: number | null) => x == null ? '—' : `${x >= 1 ? '+' : '−'}${fmt(Math.abs(x - 1) * 100)}%`;
  const sec = (m: number | null) => m == null ? '—' : m < 1 ? `${Math.round(m * 60)} s` : `${fmt(m, 1)} min`;
  const fit = () => ts && setV((x: any) => ({ ...x, size: +(ts.size.med || x.size).toFixed(2), minMcap: Math.round((ts.mcap.p25 || x.minMcap) / 500) * 500, maxMcap: Math.round(((ts.mcap.p75 || x.maxMcap) * 1.2) / 500) * 500, entryMaxMin: Math.max(.5, +((ts.ageMin.p75 || 2) * 1.5).toFixed(1)), holdMinutes: Math.max(1, Math.round((ts.holdMin.p75 || 3) * 2)) }));
  const tips = useMemo(() => advice(ts, s), [ts, s]);
  const take = (patch: any) => { const nv = { ...v, ...patch }; setV(nv); onApply?.(nv); };
  const FLD: [string, string, string, number][] = [['size', 'Trade size', 'SOL', .01], ['budget','Budget','SOL',.1],['dayLoss','Daily loss','SOL',.1],['stop', 'Stop loss', '%', 1], ['l1x', 'First take at', 'x', .05], ['l1p', 'First take sells', '%', 5], ['trail', 'Trailing stop', '%', 1], ['holdMinutes', 'Max hold', 'min', 1], ['maxPos', 'Positions at once', '', 1]];

  return (
    <div className="prof">
      <section className="p-sec glow p-teach">
        <div className={'p-run' + (st.paused ? '' : ' on')}>
          <button role="switch" aria-checked={!st.paused} className="p-sw" aria-label="Auto sell" onClick={() => onToggle?.(!!st.paused)}><i /></button>
          <div><b>{st.paused ? 'Auto sell is off' : 'Auto sell is on'}</b><small>{st.paused ? 'Your own paper positions stay open until you sell them.' : `Closes your own paper positions by your settings: ${fmt(s.size, 2)} SOL a trade, stop −${s.stop}%, up to ${s.maxPos} positions.`}</small></div>
        </div>
        <header><h2>Check any wallet</h2>
          <div className="p-addrs">{pk !== 'demo' && <button className={'ghost sm' + (addr === pk ? ' on' : '')} disabled={busy} onClick={() => { setAddr(pk); load(pk); }}>My wallet {pk.slice(0, 4)}…{pk.slice(-4)}</button>}
            <form className="p-addr" onSubmit={e => { e.preventDefault(); load(addr); }}><input value={addr === pk ? '' : addr} disabled={busy} onChange={e => {report('');setTs(null);setAddr(e.target.value.trim())}} placeholder="Public Solana address" aria-label="Wallet address to check" /><button className="cta sm" disabled={busy}>{busy ? 'Reading…' : 'Analyse'}</button></form></div></header>
        {ts && ts.closed > 0 ? <>
          <div className="p-tgrid">
            <div><small>Enters at</small><b>{sec(ts.ageMin.med)}</b><span>coin age, {sec(ts.ageMin.p25)}–{sec(ts.ageMin.p75)}</span></div>
            <div><small>Market cap</small><b>${fmt((ts.mcap.med || 0) / 1000, 1)}K</b><span>${fmt((ts.mcap.p25 || 0) / 1000, 1)}K – ${fmt((ts.mcap.p75 || 0) / 1000, 1)}K</span></div>
            <div><small>Holds</small><b>{sec(ts.holdMin.med)}</b><span>size {fmt(ts.size.med || 0, 2)} SOL</span></div>
            <div><small>Winners</small><b className="up">{fmt((ts.winRate || 0) * 100)}%</b><span>a win is {pc(ts.winX.med)}</span></div>
            <div><small>Losses</small><b className="dn">{pc(ts.loseX.med)}</b><span>median losing trade</span></div>
            <div><small>Result</small><b className={ts.pnlSol >= 0 ? 'up' : 'dn'}>{sol(ts.pnlSol)} SOL</b><span>{ts.closed} closed trades</span></div>
          </div>
          {tips.length > 0 && <div className="p-tips"><h3>What Selene would change <button className="cta sm" onClick={() => onAdvice?.(tips, addr)}>Review and apply</button></h3>
            <ul>{tips.map((t, i) => <li key={i}><div><b>{t.title}</b><p>{t.text}</p></div>{t.patch && <button className="ghost sm" onClick={() => take(t.patch)}>Apply</button>}</li>)}</ul></div>}
        </> : <p className="fine">{notice?notice:busy ? 'Reading the wallet’s trades on Solana…' : ts && ts.closed===0 ? 'No closed pump.fun trades found for this wallet.' : 'Enter a public Solana wallet address to review trading habits, or take the quick quiz.'}{!(ts && ts.closed > 0) && !busy && <button className="ghost sm" style={{ marginLeft: 10 }} onClick={() => dispatchEvent(new Event('selene:quiz'))}>Take the quiz</button>}</p>}
        <details className="p-set"><summary>Simulation settings</summary>
          <div className="p-set-h"><h3>Live simulation settings</h3><span className="sp" />{ts && ts.closed > 0 && <button className="ghost sm" onClick={fit}>Fit to this wallet</button>}<button className="cta sm" disabled={FLD.some(([k])=>!Number.isFinite(v[k])||v[k]<=0)||v.stop>100||v.trail>100||v.l1p>100||v.l1x<=1||!Number.isInteger(v.maxPos)||v.size>v.budget} onClick={() => onApply?.(v)}>Save</button></div>
          <div className="p-fields">{FLD.map(([k, l, u, st]) => <label key={k} className="fld"><span>{l}</span><span className="in"><input type="number" step={st} min={0} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: +e.target.value })} /><em>{u}</em></span></label>)}</div>
        </details>
      </section>
      {/* Result and equity curve */}
      {(closed.length > 0 || (st.pos || []).length > 0) && <><section className="p-hero glow">
        <div className="p-hero-in">
          <div className="p-id">
            <span className="p-mode"><i className={st.paused ? 'off' : ''} />{st.paused ? 'paused' : 'active'}</span>
            <span className="p-wallet">{pk === 'demo' ? 'Demo without a wallet' : `${pk.slice(0, 4)}…${pk.slice(-4)}`}</span>
            {k.since && <span className="p-since">trading since {new Date(k.since).toLocaleString('en-US', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
          <p className="p-cap">Your own paper trades</p>
          <div className={'p-total ' + (total >= 0 ? 'up' : 'dn')}><span><Ticker value={total} format={v => sol(v)} ms={1400} /></span><em>SOL</em></div>
          <p className="p-usd">{solUsd ? <Ticker value={total * solUsd} format={v => `${sgn(v)}$${fmt(Math.abs(v), 2)}`} ms={1400} /> : ''}{un ? ` · of which open positions ${sol(un)} SOL` : ''}</p>
          {k.curve.length > 2 ? <SmoothChart data={k.curve.map((v, i) => ({ t: Date.now() - (k.curve.length - i) * 60000, v }))} base={0} k={'c' + k.curve.length} height={200} label="total" fmtV={v => `${sol(v)} SOL`} /> : <p className="fine p-nocurve">The curve appears after the first closed trades.</p>}
        </div>
      </section>



      {/* Key numbers in one row */}
      <section className="p-stats glow" aria-label="Stats">
        <Stat label="Trades closed" v={fmt(k.n)} n={k.n} f={v => fmt(v)} />
        <Stat label="Winners" v={k.wr == null ? '—' : `${fmt(k.wr * 100)}%`} n={k.wr == null ? undefined : k.wr * 100} f={v => `${fmt(v)}%`} />
        <Stat label="Avg win" v={k.avgW == null ? '—' : sol(k.avgW)} tone="up" />
        <Stat label="Avg loss" v={k.avgL == null ? '—' : sol(k.avgL)} tone="dn" />
        <Stat label="Profit factor" v={k.pf == null ? '—' : k.pf === Infinity ? '∞' : `×${fmt(k.pf, 2)}`} />
        <Stat label="Avg hold" v={k.hold == null ? '—' : dur(k.hold)} />
      </section></>}

      {/* History */}
      <section className="p-sec glow">
        <header><h2>Your trade history</h2><p>{k.best && k.n > 1 ? `Best: ${k.best.sym} ${sol(k.best.pnl)} · worst: ${k.worst.sym} ${sol(k.worst.pnl)}` : 'Every closed trade with its exit reason'}</p></header>
        {!closed.length ? <div className="p-empty"><p>You have not closed a paper trade yet.</p><button className="cta sm" onClick={onTrade}>Open the terminal</button></div> : (
          <div className="p-table" role="table" aria-label="Trade history">
            <div className="p-tr p-th" role="row"><span>Token</span><span>Source</span><span>Held</span><span>Peak</span><span>Exit</span><span>Reason</span><span>Result</span></div>
            {closed.slice(0, 60).map((c, i) => (
              <div className="p-tr" role="row" key={i}>
                <span><b>{c.sym}</b> <CA mint={c.mint} /><small>{new Date(c.t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</small></span>
                <span>{SRC[c.by] || '—'}</span>
                <span>{c.t0 ? dur((c.t - c.t0) / 60000) : '—'}</span>
                <span>{c.maxX ? `${fmt(c.maxX, 2)}x` : '—'}</span>
                <span>{c.exitX ? `${fmt(c.exitX, 2)}x` : '—'}</span>
                <span><em className="p-chip">{WHY[c.why] || c.why}</em></span>
                <span className={c.pnl >= 0 ? 'up' : 'dn'}>{sol(c.pnl)} SOL</span>
              </div>))}
          </div>)}
      </section>
    </div>
  );
}

function Stat({ label, v, tone, n, f }: { label: string; v: string; tone?: string; n?: number; f?: (x: number) => string }) {
  return <div className="p-stat"><small>{label}</small><b className={tone || ''}>{n != null && f ? <Ticker value={n} format={f} ms={1200} /> : v}</b></div>;
}
