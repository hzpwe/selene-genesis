'use client';
// Your agent: its name, level, XP and skins. And the leaderboard of all agents.
import { useEffect, useMemo, useState } from 'react';
import Brain from './brain';
import Fingerprint from './fingerprint';
import sample from '@/relay/evolution/snapshots/xpay-sol.json';
import {review} from '@/relay/evolution/intrahour.mjs';
import { DEF_ON } from './agents';
import { SKINS, skin, levelOf, type Skin } from '@/lib/xp';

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
  const xp = agent.xp || 0, l = levelOf(xp), cur = skin(agent.skin);
  const [pick, setPick] = useState(cur.id), [name, setName] = useState(agent.name), [msg, setMsg] = useState('');
  useEffect(() => { setPick(agent.skin); setName(agent.name); }, [agent.skin, agent.name]);
  const shown = skin(pick);
  const [form,setForm]=useState(false);
  const portraits=['selene','smile','look','shock','shock','angry'];
  const portrait=portraits[SKINS.indexOf(shown)] || 'selene';
  const save = async (p: { name?: string; skin?: string }) => { setMsg(''); const e = await onSave(p); setMsg(e || 'Saved'); setTimeout(() => setMsg(''), 1800); };
  const next = SKINS.find(s => s.lvl > l.level);
  return <div className="ag">
    <section className="card glow ag-stage" style={{ ['--g' as any]: shown.glow }}>
      <div className="id-switch">
       <button aria-pressed={!form} onClick={()=>setForm(false)}>Portrait</button>
       <button aria-pressed={form} onClick={()=>setForm(true)}>Network</button></div>
      {form?<Brain on={DEF_ON} coreName={agent.name} palette={shown.core} />:<img src={'/'+portrait+'.jpg'} alt={shown.name+' portrait'} className={'agent-picture '+shown.id} />}
      <div className="ag-skin-name"><small>{pick===agent.skin?"Equipped":"Preview"}</small><b>{shown.name}</b><span>{shown.about}</span></div>
    </section>
    <section className="ag-side">
      <div className="card ag-id">
        <form className="ag-name" onSubmit={e => { e.preventDefault(); if (name.trim() !== agent.name) save({ name: name.trim() }); }}>
          <input maxLength={20} value={name} onChange={e => setName(e.target.value)} aria-label="Agent name" />
          {name.trim() !== agent.name && <button className="ghost sm">Rename</button>}
        </form>
        <div className="ag-lvl">
          <div className="ag-lvl-n"><small>Level</small><b>{l.level}</b></div>
          <div className="ag-bar"><i style={{ width: `${(l.into / l.span) * 100}%` }} /><span>{fmt(l.into)} / {fmt(l.span)} XP</span></div>
        </div>
        <p className="fine">{next ? <>Level {next.lvl} opens <b>{next.name}</b>.</> : 'Every skin is open.'} Total {fmt(xp)} XP.</p>
        <ul className="ag-rules">
          <li><b>+40</b> per eligible spot generation</li>
          <li><b>+20</b> for passing the holdout</li>
          <li>First-hour simulations earn no XP. Skins are cosmetic.</li>
        </ul>
        {msg && <p className="fine ok">{msg}</p>}
      </div>
      {wallet && <WalletCard w={wallet} />}
      <div className="card ag-skins">
        <h3>Choose a skin</h3>
        <div className="sk-grid">{SKINS.map(s => { const lock = s.lvl > l.level, on = s.id === agent.skin;
          return <button key={s.id} className={'sk' + (pick === s.id ? ' pick' : '') + (lock ? ' lock' : '') + (on ? ' on' : '')} onClick={() => setPick(s.id)} aria-pressed={pick===s.id} aria-label={`${s.name}${lock ? `, opens at level ${s.lvl}` : ''}`}>
            <Orb s={s} size={52} locked={lock} /><b>{s.name}</b><small>{lock ? `Level ${s.lvl}` : on ? 'Equipped' : 'Open'}</small></button>; })}</div>
        {pick !== agent.skin && (shown.lvl <= l.level
          ? <button className="cta sm" onClick={() => save({ skin: pick })}><i className="glint" />Equip {shown.name}</button>
          : <p className="fine">Reach level {shown.lvl} to equip {shown.name}. You can still look at it.</p>)}
        {demo && <p className="fine">Demo agent lives only in this browser and is not on the leaderboard.</p>}
      </div>
    </section>
  </div>;
}

export function Leaderboard({ me }: { me?: string }) {
  const [scope,setScope]=useState('first');
  const results=useMemo(()=>{
    const {history}=review(sample);
    return [1,5,10].map((minutes,i)=>{
      const group=history.filter(h=>h.minutes===minutes);
      const mean=group.reduce((a,r)=>a+r.net,0)/group.length;
      return {minutes,count:group.length,mean,win:group.filter(r=>r.net>0).length/group.length,
       genes:{minFlow:.54+i*.19,stop:.007,take:.009,maxHold:60*minutes}};
    });
  },[]);
  const [offline,mark]=useState(false);
  const [by, setBy] = useState<'pnl' | 'winrate'>('pnl'), [rows, setRows] = useState<AgentRow[] | null>(null), [err, setErr] = useState('');
  useEffect(() => { let off = false; setRows(null); setErr('');mark(false);if(scope==='first')return;
    const load = () => fetch('/api/leaderboard?scope='+scope+'&by=' + by).then(r => r.json()).then(j => { if (off) return; setErr(j.ok?'':'Ranking unavailable. Retrying shortly.'); mark(j.db===false); setRows(j.rows||[]); }).catch(()=>{if(!off){setRows([]);setErr('Ranking unavailable. Retrying shortly.')}});
    load(); const iv = setInterval(load, 30_000); return () => { off = true; clearInterval(iv); }; }, [by,scope]);
  const top = useMemo(() => (rows || []).slice(0, 3), [rows]);
  return <div className="lb">
    <div className="lb-head">
      <h2>Leaderboard</h2>
      <div className="ck-tabs">{['first','sol','meme'].map(k=><button key={k} className={scope===k?'on':''} aria-pressed={scope===k} onClick={()=>setScope(k)}>{k==='first'?'First hour':k==='meme'?'Meme history':'SOL history'}</button>)}</div>
      <div className="ck-tabs" role="tablist">{([['pnl', '7d return'], ['winrate', 'Win rate']] as const).map(([k, t]) => <button key={k} role="tab" aria-selected={by === k} className={by === k ? 'on' : ''} onClick={() => setBy(k)}>{scope==='first' && k==='pnl'?'Avg. return':t}</button>)}</div>
    </div>
    {err && <p className="err">{err}</p>}
    {scope==='first'?<>
      <div className="board-caption"><small>XPAY / SOL　 ·　 13 DEC 2026　 /　 PUMPSWAP</small><h3>Holding periods</h3><p>Three fixed exit rules on the same first hour of trading. Each entry starts at the next open.</p></div>
      <div className="trial-ranks">{[...results].sort((a,b)=>by==='pnl'?b.mean-a.mean:b.win-a.win).map((r,i)=><div key={r.minutes}>
        <small>#{i+1}　 /　 {r.count} windows</small>
        <Fingerprint genes={r.genes}/><h3>{r.minutes} min hold</h3>
        <strong className={by==='pnl' && r.mean<0?'dn':''}>{((by==='pnl'?r.mean:r.win)*100).toFixed(2)}%</strong>
        <p>{by==='pnl'?'Average net return':'Positive windows'}</p>
      </div>)}</div>
      <p className="fine">Historical comparison · 1% fee per side · Overlapping windows, no portfolio P&amp;L or player ranking. <a href={'https://www.geckoterminal.com/solana/pools/'+sample.source.pool} target="_blank" rel="noreferrer">CoinGecko data ↗</a></p>
      </>:err?null:!rows ? <p className="fine">Loading agents…</p> : !rows.length ? <p className="fine">{offline?'Community rankings require a connected database. The first-hour comparison is available offline.':'No eligible simulations this week.'}</p> : <>
      <div className="lb-podium">{top.map((r, i) => <div key={r.name} className={'card lb-p p' + (i + 1) + (r.name === me ? ' me' : '')} style={{ ['--g' as any]: skin(r.skin).glow }}>
        <em>#{i + 1}</em><Orb s={skin(r.skin)} size={i ? 64 : 84} /><b>{r.name}</b><LevelBadge xp={r.xp} />
        <strong className={by === 'pnl' ? ((r.wk_pnl || 0) >= 0 ? 'up' : 'dn') : ''}>{by === 'pnl' ? `${(r.wk_pnl || 0) >= 0 ? '+' : '−'}${fmt(Math.abs(r.wk_pnl || 0), 3)}%` : `${Math.round((r.winrate || 0) * 100)}%`}</strong>
      </div>)}</div>
      <ol className="card lb-list">{rows.slice(3).map((r, i) => <li key={r.name} className={r.name === me ? 'me' : ''}>
        <em>{i + 4}</em><Orb s={skin(r.skin)} size={28} /><b>{r.name}</b><LevelBadge xp={r.xp} /><span className="sp" />
        <small>{by === 'pnl' ? `${r.wk_trades} trades` : `${r.trades} trades`}</small>
        <strong className={by === 'pnl' ? ((r.wk_pnl || 0) >= 0 ? 'up' : 'dn') : ''}>{by === 'pnl' ? `${(r.wk_pnl || 0) >= 0 ? '+' : '−'}${fmt(Math.abs(r.wk_pnl || 0), 3)}%` : `${Math.round((r.winrate || 0) * 100)}%`}</strong>
      </li>)}</ol>
    </>}
    {scope!=='first'&&<p className="fine">Historical spot simulations in USDC · Last seven complete UTC days. Sum of daily simulated returns and trade-weighted win rate. Minimum 20 holdout trades per run.</p>}
  </div>;
}
