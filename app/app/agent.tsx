'use client';
// Agent name, wallet and the ranking of living genomes.
import { useEffect, useState } from 'react';
import { pct } from './launch-chart';
import { useEvolution } from './use-evolution';
import { MISTAKES } from '@/relay/evolution/darwin.mjs';
import './living.css';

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

export default function Agent({ agent, onSave, wallet }: { agent: AgentRow; onSave: (p: { name?: string; skin?: string }) => Promise<string | void>; wallet?: WalletInfo | null }) {
  const [name,rename]=useState(agent.name), [msg,note]=useState('');
  return <>
    <form className="gnx-name" onSubmit={async e=>{e.preventDefault();if(name.trim()!==agent.name)note(await onSave({name:name.trim()})||'Saved')}}>
      <img src="/selene.jpg" alt=""/>
      <label>Your agent’s name<input maxLength={20} value={name} onChange={e=>{rename(e.target.value);note('')}}/></label>
      {name.trim()!==agent.name && <button>Save name</button>}
      <span role="status">{msg}</span>
    </form>
    {wallet && <WalletCard w={wallet}/>}
  </>;
}

const BORN: Record<string,string>={trader:'The starting style',lesson:'Born from a mistake',cross:'Child of two survivors',random:'Random newcomer'};
// The fittest genomes alive, judged on the same recorded coins
export function Leaderboard() {
  const {state:s,failed}=useEvolution();
  const [by,sort]=useState<'score'|'mean'|'trades'>('score');
  const last=s?.lineage.at(-1), rows=last?[...last.survivors].sort((a,b)=>(b[by]??-9)-(a[by]??-9)):[];
  return <section className="gnx gnx-lead">
    <h1>Leaders</h1>
    <p>{last?`The 12 fittest genomes of generation ${last.generation}, all tested on the same ${last.coins} recorded memecoins. The champion trades the paper account.`:failed?'The ranking did not load. Trying again in 45 seconds.':'The first ranking appears when the first generation is born in Genesis Lab.'}</p>
    {last&&<><div className="gnx-tabs" role="group" aria-label="Sort by">{([['score','Reliable'],['mean','Average trade'],['trades','Most active']] as const).map(([k,l])=><button key={k} aria-pressed={by===k} onClick={()=>sort(k)}>{l}</button>)}</div>
    <ol>{rows.map((r,i)=><li key={r.id} className={r.id===s!.champion?.id?'first':''}><em>{i+1}</em><div><b>{r.id===s!.champion?.id?'The champion':'Genome '+r.id}</b><span>{BORN[r.origin]}{r.lesson?': '+((MISTAKES as Record<string,{label:string}>)[r.lesson]?.label.toLowerCase()):''}</span></div><span>{r.trades} trades</span><strong className={r.mean>=0?'win':'loss'}>{pct(r.mean)}</strong></li>)}</ol>
    <p className="gnx-fine">Average result per trade after 1.5% costs on each side. “Reliable” ranks by how sure the result is, so one lucky coin does not win. These are tests on recorded coins. The forward paper account is in Genesis Lab.</p></>}
  </section>;
}
