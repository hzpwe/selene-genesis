'use client';
// Agent replay and leaderboard.
import { useEffect, useMemo, useState } from 'react';
import {useObserver} from './use-observer';
import {pct,clock} from './launch-chart';
import Fingerprint from './fingerprint';
import sample from '@/relay/evolution/snapshots/xpay-sol.json';
import {review} from '@/relay/evolution/intrahour.mjs';

import { skin, levelOf, type Skin } from '@/lib/xp';

export type WalletInfo = { address: string; embedded: boolean; onExport: () => void };
// The user's own Solana wallet, created at sign-up
export function WalletCard({ w }: { w: WalletInfo }) {
  const [bal, setBal] = useState<number | null>(null), [ok, setOk] = useState(false);
  useEffect(() => { let off = false; const f = () => fetch('/api/balance?a=' + w.address).then(r => r.json()).then(j => !off && j.ok && setBal(j.sol)).catch(() => {}); f(); const iv = setInterval(f, 30_000); return () => { off = true; clearInterval(iv); }; }, [w.address]);
  return <div className="card wl">
    <div className="wl-top"><h3>Your wallet</h3><em className="tag g">{w.embedded ? 'created for you' : 'connected'}</em></div>
    <div className="wl-bal"><b>{bal == null ? '—' : fmt(bal, 4)}</b><span>SOL</span></div>
    <button className="wl-addr" onClick={async () => { try { await navigator.clipboard.writeText(w.address); } catch {} setOk(true); setTimeout(() => setOk(false), 1200); }} aria-label="Copy wallet address">
      <code>{w.address.slice(0, 6)}…{w.address.slice(-6)}</code><small>{ok ? 'copied' : 'copy'}</small></button>
    <div className="wl-row"><a className="ghost sm" href={`https://solscan.io/account/${w.address}`} target="_blank" rel="noreferrer">Solscan</a>{w.embedded && <button className="ghost sm" onClick={w.onExport}>Export key</button>}</div>
    <p className="fine">Read-only balance. No deposit needed.</p>
  </div>;
}

export type AgentRow = { name: string; skin: string; xp: number; trades?: number; winrate?: number; wk_pnl?: number; wk_trades?: number };
const fmt = (v: number, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const rgb = (c: number[]) => `rgb(${c.join(',')})`;

export function Orb({ s, size = 44, locked }: { s: Skin; size?: number; locked?: boolean }) {
  return <i className={'orb' + (locked ? ' locked' : '')} aria-hidden="true" style={{ width: size, height: size, ['--g' as any]: s.glow,
    background: `conic-gradient(from var(--spin), ${s.core.map(rgb).join(',')}, ${rgb(s.core[0])})` }} />;
}

export function LevelBadge({ xp }: { xp: number }) {
  const l = levelOf(xp);
  return <span className="lvl" title={`${fmt(xp)} XP`}><b>{l.level}</b><i style={{ ['--p' as any]: `${(l.into / l.span) * 100}%` }} /></span>;
}

// First step after sign-in: give your agent a name
export function NameAgent({ onSave, initial = '' }: { onSave: (name: string) => Promise<string | void>; initial?: string }) {
  const [v, setV] = useState(initial), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setErr(''); const e = await onSave(v.trim()); setBusy(false); if (e) setErr(e); };
  return <div className="modal name-agent" role="dialog" aria-modal="true" aria-labelledby="na-h">
    <div className="card glow na-box">
      <span className="tx-orb na-orb" aria-hidden="true" />
      <h2 id="na-h">Name your agent</h2>
      <p>Choose a name for your simulated trading profile. You can rename it later.</p>
      <form onSubmit={e => { e.preventDefault(); go(); }} className="na-row">
        <input autoFocus maxLength={20} value={v} onChange={e => setV(e.target.value)} placeholder="e.g. Nyx-7" aria-label="Agent name" />
        <button className="cta" disabled={busy || v.trim().length < 2}><i className="glint" />{busy ? 'Waking up…' : 'Wake it up'}</button>
      </form>
      {err && <p className="err">{err}</p>}
    </div>
  </div>;
}

export default function Agent({ agent, onSave, demo, wallet }: { agent: AgentRow; onSave: (p: { name?: string; skin?: string }) => Promise<string | void>; demo?: boolean; wallet?: WalletInfo | null }) {
  const [name,rename]=useState(agent.name), [msg,note]=useState('');
  const [minute,seek]=useState(7), [playing,play]=useState(false);
  const observer=useObserver(), report=observer?.report;
  const [memory,remember]=useState<number|null>(null);
  useEffect(()=>{
    try {
      const rows=JSON.parse(localStorage.getItem('selene:sol-window:v1')||'[]');
      if(Array.isArray(rows))remember(rows.length);
    } catch {}
  },[]);
  useEffect(()=>{
    if(!playing)return;
    if(minute>=sample.bars.length){play(false);return}
    const timer=setTimeout(()=>seek(minute+1),1500);
    return ()=>clearTimeout(timer);
  },[minute,playing]);
  const result=useMemo(()=>review({...sample,bars:sample.bars.slice(0,minute)}),[minute]);
  const candle=sample.bars[minute-1], last=result.moves.at(-1);
  const move=last?.t===candle.t?last:null;
  const decision=!move?'Replay complete':move.count<3?'Collecting examples':move.enter?'Simulate entry':'Skip this entry';
  return <>
    <section className="mind">
      <div className="mind-face">
        <img src="/selene.jpg" alt="Selene"/>
        <form onSubmit={async e=>{e.preventDefault();if(name.trim()!==agent.name)note(await onSave({name:name.trim()})||'Saved')}}>
          <input aria-label="Agent name" maxLength={20} value={name} onChange={e=>{rename(e.target.value);note('')}}/>
          {name.trim()!==agent.name && <button>Rename</button>}
          <span role="status">{msg}</span>
        </form>
        <div className="memory-note"><b>{memory??'—'}</b><span>Live outcomes saved on this device<br/>Replay stays separate</span></div>
      </div>
      <div className="mind-run">
        <header><span>XPAY / SOL　 ·　 Replay</span><time>{clock(candle.t)} UTC</time></header>
        <h2>{decision}</h2>
        <p>{!move?'The first hour is over. Replay from the start to follow every decision.':move.count<3?'I need at least three completed examples after the same candle direction.':move.enter?'The best average after fees is positive. I would enter at the next open and hold for '+move.minutes+' min.':'No tested hold with enough examples has a positive average after fees.'}</p>
        <div className="mind-track" key={minute}>
          <div>01　Candle<b>{candle.price>candle.open?'Green':'Red or flat'}</b></div>
          <div>02　Outcomes<b>{result.history.length}</b></div>
          <div>03　Best hold<b>{move&&move.count>=3?move.minutes+' min':'—'}</b></div>
        </div>
        <small>Average after fees · Matching candles</small>
        {[1,5,10].map(n=>{
          const opt=move?.options.find(o=>o.minutes===n);
          const val=opt?.mean??0;
          return <div key={n} className="hold-line"><span>{n} min</span><i><em style={{width:Math.min(50,Math.abs(val)*250)+'%',left:val>=0?'50%':'auto',right:val<0?'50%':'auto',background:val<0?'#fa887e':'var(--accent)'}}/></i><b>{opt?.count?pct(val):'—'}</b><span>×{opt?.count??0}</span></div>
        })}
        <div className="play-line"><button onClick={()=>{if(minute===sample.bars.length)seek(1);play(!playing)}}>{playing?'Ⅱ Pause':minute===sample.bars.length?'↻ Restart':'▶ Play'}</button>
          <input type="range" min={1} max={sample.bars.length} aria-label="Replay candle" value={minute} onChange={e=>{play(false);seek(+e.target.value)}}/>
          <span>{minute} / {sample.bars.length}</span></div>
      </div>
    </section>
    <details className="observer-summary">
      <summary>Market memory <span>{report?(observer?.stale?'Last snapshot':report.count+' outcomes · '+report.pools+' pools'):'Device only'}</span></summary>
      {report?<><p>Last scan {new Date(report.checked).toISOString().slice(0,16).replace('T',' ')} UTC · Last 24 hours, up to 2,000 outcomes.</p>
        {report.holds.map(h=><div key={h.minutes}><b>{h.minutes} min</b><span>{h.count} samples</span><strong>{h.mean===null?'—':pct(h.mean)}</strong></div>)}
        <p>Overlapping windows after 1% per side. These are averages, not portfolio returns. {observer?.stale?'Background data is stale and excluded from new decisions.':''} <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko ↗</a></p></>:<p>Shared observations unavailable. Open Genesis Lab to collect closed candles in this browser.</p>}
    </details>
    {wallet && <WalletCard w={wallet}/>}
  </>;
}

export function Leaderboard({ me }: { me?: string }) {

  const observer=useObserver();
  const recent=observer?.report;
  const [source,view]=useState<'sample'|'recent'>('sample');
  const liveRows=observer?.rows;
  const results=useMemo(()=>{
    const history=source==="recent"?(liveRows||[]):review(sample).history;
    return [1,5,10].map((minutes,i)=>{
      const group=history.filter(h=>h.minutes===minutes);
      const mean=group.reduce((a,r)=>a+r.net,0)/(group.length||1);
      return {minutes,count:group.length,mean,win:group.filter(r=>r.net>0).length/(group.length||1),
       genes:{minFlow:.54+i*.19,stop:.007,take:.009,maxHold:60*minutes}};
    });
  },[source,liveRows]);
  const [by,setBy]=useState<'pnl'|'winrate'>('pnl');
  return <div className="lb">
    <div className="lb-head">
      <h2>Strategy leaders</h2>
      <div className="ck-tabs">
        <button className={source==='sample'?'on':''} onClick={()=>view('sample')}>XPAY replay</button>
        <button className={source==='recent'?'on':''} onClick={()=>view('recent')}>New pairs · 24h</button>
      </div>
      <div className="ck-tabs" role="tablist">{([['pnl', '7d return'], ['winrate', 'Win rate']] as const).map(([k, t]) => <button key={k} role="tab" aria-selected={by === k} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>{k==='pnl'?'Avg. return':t}</button>)}</div>
    </div>

      <div className="board-caption"><small>{source==="recent"?"SOL pools · "+(recent?.pools||0)+" pools in memory":"XPAY / SOL · 13 DEC 2026 / PUMPSWAP"}</small><h3>Which holding period performed best?</h3><p>Compare selling after 1, 5 or 10 minutes. Avg. return includes fees. Win rate is the share of profitable windows. This ranks strategies, not traders.</p></div>
      {source==="recent"&&!liveRows?.length&&<p>{observer?.stale?"Scan outdated. Waiting for the next update.":"No completed windows yet."}</p>}<div className="trial-ranks">{[...results].filter(r=>r.count>0).sort((a,b)=>by==='pnl'?b.mean-a.mean:b.win-a.win).map((r,i)=><div key={r.minutes}>
        <small>#{i+1}　 /　 {r.count} windows</small>
        <h3>{r.minutes} min hold</h3>
        <strong className={by==='pnl' && r.mean<0?'dn':''}>{((by==='pnl'?r.mean:r.win)*100).toFixed(2)}%</strong>
        <p>{by==='pnl'?'Average net return':'Positive windows'}</p>
      </div>)}</div>
      <p className="fine">Past observations · 1% fee per side · Overlapping windows, no portfolio P&amp;L or player ranking. <a href={source==="recent"?'https://www.coingecko.com/en/api':'https://www.geckoterminal.com/solana/pools/'+sample.source.pool} target="_blank" rel="noreferrer">CoinGecko data ↗</a></p>
      </div>;
}
