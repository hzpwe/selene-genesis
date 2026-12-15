'use client';
// First visit: a 4-question quiz builds a starting profile, SELENE shows her advice (accept or decline each), then a short tour of the terminal.
// Also: the advice window for any wallet and the chat with SELENE.
import { tradeAnswer, tradeQuestion } from './trade-answer';
import { useEffect, useRef, useState } from 'react';
import { HandoffBeam, createSimulatedVoice, type BeamPhase } from '@/components/ui/handoff-beam';
import { SiriWave } from '@/components/ui/siri-wave';
import { ThinkingOrb, type OrbState } from '@/components/ui/thinking-orb';
const TALK = typeof window !== 'undefined' ? createSimulatedVoice(29) : undefined;

export type Tip = { title: string; text: string; patch?: Record<string, number> };

// ── Quiz ──────────────────────────────────────────────────
const QS = [
  { k: 'size', q: 'How much do you put into one coin?', a: [['0.05 SOL', .05], ['0.1 SOL', .1], ['0.25 SOL', .25], ['0.5 SOL', .5]] },
  { k: 'risk', q: 'How do you handle a coin going against you?', a: [['Cut fast', 10], ['Give it some room', 15], ['Let it breathe', 25]] },
  { k: 'hold', q: 'How long do you usually hold?', a: [['Seconds', 1], ['A couple of minutes', 3], ['Up to 10 minutes', 8]] },
  { k: 'day', q: 'How much can you lose in a day and be fine?', a: [['0.2 SOL', .2], ['0.5 SOL', .5], ['1 SOL', 1]] },
] as const;
export function quizTips(a: Record<string, number>): Tip[] {
  const size = a.size ?? .1, stop = a.risk ?? 15, hold = a.hold ?? 3, day = a.day ?? .5;
  return [
    { title: `${size} SOL per trade`, text: `Your size. Before fees, a −${stop}% move costs ${(size * stop / 100).toFixed(3)} SOL.`, patch: { size, budget: Math.max(size * 4, size) } },
    { title: `Stop at −${stop}%`, text: stop <= 10 ? 'Tight: you lose little per trade, but more trades get stopped out by noise.' : stop >= 25 ? 'Wide: more room for the coin to shake, bigger single losses.' : 'Balanced for coins in their first minutes.', patch: { stop } },
    { title: hold <= 1 ? 'Scalp: take profit fast' : hold >= 8 ? 'Hold for the bigger move' : 'Take part early, trail the rest', text: hold <= 1 ? 'Sell half at +20% right after entry and trail the rest 10% from the high.' : hold >= 8 ? 'First take at +50%, trail 20% from the high, exit after 8 minutes if nothing happens.' : 'Sell 40% at +25%, trail the rest 15% from the high, leave after 3 minutes if it stalls.',
      patch: hold <= 1 ? { l1x: 1.2, l1p: 50, trail: 10, holdMinutes: 1, spikeX: 1.15 } : hold >= 8 ? { l1x: 1.5, l1p: 30, trail: 20, holdMinutes: 8 } : { l1x: 1.25, l1p: 40, trail: 15, holdMinutes: 3 } },
    { title: `Daily loss reference · ${day} SOL`, text: 'Keep this as a reference for your live-feed simulation. Replay settings are separate.', patch: { dayLoss: day } },
  ];
}
export function Quiz({ onDone, onSkip }: { onDone: (a: Record<string, number>) => void; onSkip: () => void }) {
  const [i, setI] = useState(0), [a, setA] = useState<Record<string, number>>({}), q = QS[i];
  const pick = (v: number) => { const n = { ...a, [q.k]: v }; setA(n); if (i < QS.length - 1) setI(i + 1); else onDone(n); };
  return <div className="ob-wrap" role="dialog" aria-modal="true" aria-label="Your trading profile">
    <div className="ob-card">
      <div className="ob-top"><span className="tx-orb lg" /><div><b>Let’s set me up for you</b><small>4 quick questions · {i + 1} of {QS.length}</small></div><span className="sp" /><button className="tx-link" onClick={onSkip}>Skip</button></div>
      <div className="ob-bar"><i style={{ width: `${(i / QS.length) * 100}%` }} /></div>
      <h3 key={i} className="ob-q">{q.q}</h3>
      <div className="ob-ans">{q.a.map(([l, v]) => <button key={l} className={a[q.k] === v ? 'on' : ''} onClick={() => pick(v as number)}>{l}</button>)}</div>
      {i > 0 && <button className="tx-link" onClick={() => setI(i - 1)}>← Back</button>}
    </div>
  </div>;
}

// ── Advice window: accept or decline each tip ─────────────
export function Advice({ title, sub, tips, onApply, onClose }: { title: string; sub?: string; tips: Tip[]; onApply: (patch: Record<string, number>, turnOn?: boolean) => void; onClose: () => void }) {
  const [st, setSt] = useState<Record<number, 'y' | 'n'>>(() => Object.fromEntries(tips.map((t, i) => [i, t.patch ? 'y' : 'n'])) as any);
  const patch = () => tips.reduce((a, t, i) => st[i] === 'y' && t.patch ? { ...a, ...t.patch } : a, {} as Record<string, number>);
  const n = tips.filter((t, i) => st[i] === 'y' && t.patch).length;
  return <div className="ob-wrap" role="dialog" aria-modal="true" aria-label={title} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="ob-card wide">
      <div className="ob-top"><span className="tx-orb lg" /><div><b>{title}</b>{sub && <small>{sub}</small>}</div><span className="sp" /><button className="tx-x" onClick={onClose} aria-label="Close">×</button></div>
      <ul className="ob-tips">{tips.map((t, i) => <li key={i} className={st[i] === 'n' ? 'off' : ''}>
        <div><b>{t.title}</b><p>{t.text}</p></div>
        {t.patch ? <div className="ob-yn"><button className={st[i] === 'y' ? 'on y' : ''} onClick={() => setSt({ ...st, [i]: 'y' })}>Accept</button><button className={st[i] === 'n' ? 'on n' : ''} onClick={() => setSt({ ...st, [i]: 'n' })}>Decline</button></div> : <span className="ob-info">tip</span>}
      </li>)}</ul>
      <div className="ob-act"><span className="m">{n ? `${n} change${n > 1 ? 's' : ''} to your settings` : 'Nothing to change'}</span><span className="sp" />
        <button className="tx-ghost" disabled={!n} onClick={() => { onApply(patch()); onClose(); }}>Apply</button>
        <button className="tx-go xs" onClick={() => { onApply(patch(), true); onClose(); }}>Apply and enable exits</button></div>
    </div>
  </div>;
}

// A short guide with direct navigation. Every screen is available without a wallet.
const STEPS = [
 {id:'agent', title:'Watch her evolve.', name:'Genesis Lab', src:'s-touch', copy:'Trading genomes compete on new memecoins around the clock. See the champion, the trades it took and which gene each mistake changed.'},
 {id:'trade', title:'Trade live coins on paper.', name:'Trading', src:'s-back', copy:'New pump.fun coins arrive within seconds of launch. Filter them, read the holder map, then buy or sell with one click. Your balance is simulated SOL.'},
 {id:'identity', title:'Raise her level.', name:'My agent', src:'s-float', copy:'She earns experience with every paper trade. At level 2 you can take her genome to your own wallet and approve each order yourself.'},
] as const;
export function Tour({onClose}:{onClose:()=>void}){
 const [step,show]=useState(0);
 const ref=useRef<HTMLDialogElement>(null);
 const item=STEPS[step];
 useEffect(()=>{
  const el=ref.current;
  el.showModal();
  const prior=document.body.style.overflow;
  document.body.style.overflow='hidden';
  return ()=>{el.close();document.body.style.overflow=prior};
 },[]);
 function visit(){
  dispatchEvent(new CustomEvent('selene:visit',{detail:item.id}));
  onClose();
 }
 return <dialog className="story-tour" ref={ref} aria-label="Selene guide" onCancel={onClose} onKeyDown={e=>{
 if(e.key==='ArrowRight')show(i=>Math.min(STEPS.length-1,i+1));
 if(e.key==='ArrowLeft')show(i=>Math.max(0,i-1));
 }}>
 <div className="story-screen">
 <video key={item.src} autoPlay={!matchMedia('(prefers-reduced-motion: reduce)').matches} muted playsInline loop src={'/'+item.src+'.mp4'} poster={'/'+item.src+'.jpg'} aria-hidden="true"/>
 <button aria-label="Close guide" onClick={onClose}>×</button>
 </div>
 <div className="story-info">
 <div className="story-pips">{STEPS.map((s,k)=><button onClick={()=>show(k)} key={s.id} aria-current={k===step?'step':undefined} aria-label={s.name}/>)}</div>
 <div aria-live="polite"><small>0{step+1} / 03　 {item.name}</small>
 <h2>{item.title}</h2><p>{item.copy}</p></div>
 <div className="story-actions">
 {step===0?<button onClick={onClose}>Skip</button>:<button onClick={()=>show(step-1)}>Back</button>}
 <button onClick={visit}>Open {item.name} ↗</button>
 {step<2?<button onClick={()=>show(step+1)}>Next →</button>:<button onClick={onClose}>Done</button>}
 </div>
 </div>
 </dialog>;
}

// ── Chat with SELENE ──────────────────────────────────────
type Msg = { role: 'user' | 'assistant'; content: string; privateTrade?: boolean; card?: any; wallet?: any };
const SUGG = ['What’s hot right now?', 'How do you trade?', 'What did your last mistake teach you?'];
// (chat) the wave is her voice without sound: calm while she listens, fast while she thinks and answers
export function AskChat({ open, onClose, onAdvice, demo }: { demo: boolean; open: boolean; onClose: () => void; onAdvice?: (tips: Tip[], who: string) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(sessionStorage.getItem('selene:chat') || '[]'); } catch { return []; } });
  const [v, setV] = useState(''), [busy, setBusy] = useState(false), [mode, setMode] = useState(''), end = useRef<HTMLDivElement>(null), inp = useRef<HTMLTextAreaElement>(null);
  const [phase, setPhase] = useState<BeamPhase>('idle'), [orb, setOrb] = useState<OrbState>('thinking'), [an, setAn] = useState<AnalyserNode | null>(null), [rec, setRec] = useState<any>(null);
  const micStop = useRef<() => void>(() => {});
  const mic = async () => {
    if (rec) { micStop.current(); return; }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) return;
    const r = new SR(); r.lang = navigator.language || 'en-US'; r.interimResults = true; let fin = '', stream: MediaStream | null = null, ctx: AudioContext | null = null;
    r.onresult = (e: any) => { let t = ''; for (const x of e.results) { t += x[0].transcript; if (x.isFinal) fin = t; } setV(t); };
    const stop = () => { stream?.getTracks().forEach(t => t.stop()); ctx?.close().catch(() => {}); setAn(null); setRec(null); setPhase('idle'); try { r.stop(); } catch { } };
    micStop.current = stop; r.onend = () => { stop(); if (fin.trim()) send(fin); }; r.onerror = stop;
    setRec(r); setPhase('listening');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); ctx = new AudioContext(); const a = ctx.createAnalyser(); a.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(a); setAn(a); } catch { }
    try { r.start(); } catch { stop(); }
  };
  useEffect(() => { try { sessionStorage.setItem('selene:chat', JSON.stringify(msgs.filter(m=>!m.privateTrade).slice(-30))); } catch { } end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy]);
  useEffect(() => { if(!open){micStop.current();return;} const timer=setTimeout(() => inp.current?.focus(), 150); const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => {clearTimeout(timer);removeEventListener('keydown', k)}; }, [open]);
  const send = async (text: string) => {
    if (!text.trim() || busy) return; const privateTrade = tradeQuestion(text); const n: Msg[] = [...msgs, { role: 'user', content: text.trim(), privateTrade }]; setMsgs(n); setV(''); setBusy(true); setPhase('thinking');
    const ad = text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/); setOrb(ad ? (/pump$/.test(ad[0]) ? 'searching' : 'reading') : /hot|market|now|new/i.test(text) ? 'searching' : 'thinking');
    try {
      if(privateTrade) {
        const content = await tradeAnswer(text,demo);
        setMsgs([...n,{role:'assistant',content,privateTrade:true}]); setMode('local'); return;
      }
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stream: true, messages: n.filter(m=>!m.privateTrade).map(m => ({ role: m.role, content: m.content })) }) });
      const rd = r.body!.getReader(), dec = new TextDecoder(); let buf = '', cur: Msg = { role: 'assistant', content: '' }, started = false;
      while (true) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; let m: any; try { m = JSON.parse(line); } catch { continue; }
          if (m.t === 'meta') cur = { ...cur, card: m.card || cur.card, wallet: m.wallet || cur.wallet };
          else if (m.t === 'text') { if (!started) { started = true; setPhase('speaking'); } cur = { ...cur, content: cur.content + m.d }; setMsgs([...n, cur]); }
          else if (m.t === 'done') setMode(m.mode || ''); } }
      if (!started) setMsgs([...n, { ...cur, content: cur.content || 'No response. Please try again.' }]);
    } catch { setMsgs([...n, { role: 'assistant', content: 'I couldn’t reach my brain. Try again.' }]); } finally { setBusy(false); setPhase('speaking'); setTimeout(() => setPhase(p => p === 'speaking' ? 'idle' : p), 2600); }
  };
  return <aside className={'ask' + (open ? ' on' : '')} inert={!open} aria-hidden={!open} aria-label="Chat with SELENE">
    <div className="ask-h"><img src="/selene.jpg" alt="" width={40} height={40}/><div><b>SELENE</b><small>{mode === 'llm' ? 'Solana assistant' : 'Solana, tokens and wallets'}</small></div><span className="sp" />{msgs.length > 0 && <button className="tx-link" onClick={() => setMsgs([])}>Clear</button>}<button className="tx-x" onClick={onClose} aria-label="Close chat">×</button></div>
    {open && <div className="ask-wave"><SiriWave variant="wave" width={440} height={msgs.length ? 96 : 190} speed={phase === 'thinking' ? 2.1 : phase === 'speaking' ? 1.5 : 0.55} /></div>}
    <div className="ask-body">
      {!msgs.length && <div className="ask-hi"><p>Ask me about a new pair or paste a public Solana wallet address to explore its trades.</p><div className="ask-sugg">{SUGG.map(s => <button key={s} onClick={() => send(s)}>{s.length > 46 ? s.slice(0, 44) + '…' : s}</button>)}</div></div>}
      {msgs.map((m, i) => <div key={i} className={'ask-m ' + m.role}><p>{m.content}</p>
        {m.card && <div className="ask-card"><b>{m.card.sym}</b><span className={m.card.pass ? 'up' : 'dn'}>{m.card.pass ? 'clean' : 'risky'} · score {m.card.score}</span><small>{m.card.why}</small></div>}
        {m.wallet?.tips?.length > 0 && onAdvice && <button className="tx-ghost xs" onClick={() => onAdvice(m.wallet.tips, m.wallet.w)}>Trade like this wallet → review settings</button>}
      </div>)}
      {busy && <div className="ask-m assistant ask-think"><ThinkingOrb state={orb} size={30} /><span>{orb === 'reading' ? 'Reading the wallet’s trades…' : orb === 'searching' ? 'Checking on-chain…' : 'Thinking…'}</span></div>}
      <div ref={end} />
    </div>
    <HandoffBeam phase={phase} level={phase === 'speaking' ? TALK : 0} analyser={an} radius={14} className="ask-beam">
    <form className="ask-in" onSubmit={e => { e.preventDefault(); send(v); }}>
      <textarea ref={inp} rows={1} value={v} onChange={e => setV(e.target.value)} onFocus={() => !busy && !rec && setPhase('listening')} onBlur={() => !busy && !rec && setPhase('idle')} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(v); } }} placeholder="Ask or paste an address" aria-label="Message" />
      {typeof window!=='undefined' && ((window as any).SpeechRecognition||(window as any).webkitSpeechRecognition) && <button type="button" className={'ask-mic' + (rec ? ' on' : '')} onClick={mic} aria-label="Speak to SELENE"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></button>}
      <button className="tx-go xs" disabled={busy || !v.trim()}>Send</button>
    </form></HandoffBeam>
  </aside>;
}
