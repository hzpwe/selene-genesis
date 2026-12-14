'use client';
// First visit: a 4-question quiz builds a starting profile, SELENE shows her advice (accept or decline each), then a short tour of the terminal.
// Also: the advice window for any wallet and the chat with SELENE.
import { tradeAnswer, tradeQuestion } from './trade-answer';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HandoffBeam, createSimulatedVoice, type BeamPhase } from '@/components/ui/handoff-beam';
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
    { title: `${size} SOL per trade`, text: `Your size. With a −${stop}% stop one loss costs ${(size * stop / 100).toFixed(3)} SOL.`, patch: { size, budget: Math.max(size * 4, size) } },
    { title: `Stop at −${stop}%`, text: stop <= 10 ? 'Tight: you lose little per trade, but more trades get stopped out by noise.' : stop >= 25 ? 'Wide: more room for the coin to shake, bigger single losses.' : 'Balanced for coins in their first minutes.', patch: { stop } },
    { title: hold <= 1 ? 'Scalp: take profit fast' : hold >= 8 ? 'Hold for the bigger move' : 'Take part early, trail the rest', text: hold <= 1 ? 'Sell half at +20% right after entry and trail the rest 10% from the high.' : hold >= 8 ? 'First take at +50%, trail 20% from the high, exit after 8 minutes if nothing happens.' : 'Sell 40% at +25%, trail the rest 15% from the high, leave after 3 minutes if it stalls.',
      patch: hold <= 1 ? { l1x: 1.2, l1p: 50, trail: 10, holdMinutes: 1, spikeX: 1.15 } : hold >= 8 ? { l1x: 1.5, l1p: 30, trail: 20, holdMinutes: 8 } : { l1x: 1.25, l1p: 40, trail: 15, holdMinutes: 3 } },
    { title: `Daily loss limit ${day} SOL`, text: 'When the day hits this loss, SELENE stops buying until tomorrow.', patch: { dayLoss: day } },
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

// ── Tour: highlights parts of the terminal ────────────────
const STEPS = [
  { sel: '[data-tour=feed]', title: 'Live coins, 0–10 minutes', text: 'Every new pump.fun coin with live trades. A coin with no trade for 3 seconds leaves the list. Filters sit at the top.' },
  { sel: '[data-tour=quick]', title: 'One-click buy', text: 'Set your size here, then hit ⚡ on any row to buy at once.' },
  { sel: '[data-tour=chart]', title: 'Candles of the coin you clicked', text: 'Built from every trade as it happens. Pins show KOL buys, dev sells and the launch bundle.' },
  { sel: '[data-tour=buy]', title: 'Her verdict and your trade', text: 'SELENE scores the coin and says why. Hover any number to see what it means.' },
  { sel: '[data-tour=auto]', title: 'Paper exits', text: 'Enable simulated exits on positions you open. Keep the terminal open.' },
  { sel: '[data-tour=ask]', title: 'Ask SELENE anything', text: 'Paste a token or any wallet — she breaks down how it trades. Or ask about Solana and trading.' },
];
export function Tour({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0), [r, setR] = useState<DOMRect | null>(null), s = STEPS[i];
  useLayoutEffect(() => { const f = () => { const el = document.querySelector(s.sel); setR(el ? el.getBoundingClientRect() : null); }; f(); addEventListener('resize', f); const iv = setInterval(f, 400); return () => { removeEventListener('resize', f); clearInterval(iv); }; }, [i]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') setI(x => Math.min(STEPS.length - 1, x + 1)); if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const pad = 6, W = 300, box = r ? { left: Math.max(12, Math.min(innerWidth - W - 12, r.left + (r.width > 500 ? 24 : r.width + 14 + W > innerWidth ? -W - 14 : r.width + 14))), top: Math.max(12, Math.min(innerHeight - 200, r.width > 500 ? r.top + 24 : r.top)) } : { left: innerWidth / 2 - W / 2, top: innerHeight / 2 - 80 };
  const last = i === STEPS.length - 1;
  return <div className="tour" role="dialog" aria-modal="true" aria-label="Tour">
    {r && <div className="tour-hole" style={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }} />}
    <div className="tour-box" style={{ ...box, width: W }} key={i}>
      <small>Step {i + 1} of {STEPS.length}</small><b>{s.title}</b><p>{s.text}</p>
      <div className="tour-act"><button className="tx-link" onClick={onClose}>Skip</button><span className="sp" />{i > 0 && <button className="tx-ghost xs" onClick={() => setI(i - 1)}>Back</button>}<button className="tx-go xs" onClick={() => last ? onClose() : setI(i + 1)}>{last ? 'Start trading' : 'Next'}</button></div>
    </div>
  </div>;
}

// ── Chat with SELENE ──────────────────────────────────────
type Msg = { role: 'user' | 'assistant'; content: string; privateTrade?: boolean; card?: any; wallet?: any };
const SUGG = ['What’s hot right now?', 'How do you trade?', 'Check this wallet: 6KR7SorsUQtNH6CB6JpAnWCAKeTysa95iyXeWihdNeGT', 'What is a bundle and why does it matter?'];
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
  useEffect(() => { if (open) setTimeout(() => inp.current?.focus(), 200); const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [open]);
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
          else if (m.t === 'text') { if (!started) { started = true; setBusy(false); setPhase('speaking'); } cur = { ...cur, content: cur.content + m.d }; setMsgs([...n, cur]); }
          else if (m.t === 'done') setMode(m.mode || ''); } }
      if (!started) setMsgs([...n, { ...cur, content: cur.content || '…' }]);
    } catch { setMsgs([...n, { role: 'assistant', content: 'I couldn’t reach my brain. Try again.' }]); } finally { setBusy(false); setPhase('speaking'); setTimeout(() => setPhase(p => p === 'speaking' ? 'idle' : p), 2600); }
  };
  return <aside className={'ask' + (open ? ' on' : '')} aria-hidden={!open} aria-label="Chat with SELENE">
    <div className="ask-h"><span className="tx-orb lg" /><div><b>SELENE</b><small>{mode === 'llm' ? 'Gemini · knows Solana, tokens and wallets' : 'Solana, tokens and wallets'}</small></div><span className="sp" />{msgs.length > 0 && <button className="tx-link" onClick={() => setMsgs([])}>Clear</button>}<button className="tx-x" onClick={onClose} aria-label="Close chat">×</button></div>
    <div className="ask-body">
      {!msgs.length && <div className="ask-hi"><p>I’m SELENE. Paste a token CA and I check it. Paste any wallet and I tell you how it trades and what I’d change. Or just ask.</p><div className="ask-sugg">{SUGG.map(s => <button key={s} onClick={() => send(s)}>{s.length > 46 ? s.slice(0, 44) + '…' : s}</button>)}</div></div>}
      {msgs.map((m, i) => <div key={i} className={'ask-m ' + m.role}><p>{m.content}</p>
        {m.card && <div className="ask-card"><b>{m.card.sym}</b><span className={m.card.pass ? 'up' : 'dn'}>{m.card.pass ? 'clean' : 'risky'} · score {m.card.score}</span><small>{m.card.why}</small></div>}
        {m.wallet?.tips?.length > 0 && onAdvice && <button className="tx-ghost xs" onClick={() => onAdvice(m.wallet.tips, m.wallet.w)}>Trade like this wallet → review settings</button>}
      </div>)}
      {busy && <div className="ask-m assistant ask-think"><ThinkingOrb state={orb} size={30} /><span>{orb === 'reading' ? 'Reading the wallet’s trades…' : orb === 'searching' ? 'Checking on-chain…' : 'Thinking…'}</span></div>}
      <div ref={end} />
    </div>
    <HandoffBeam phase={phase} level={phase === 'speaking' ? TALK : 0} analyser={an} radius={14} className="ask-beam">
    <form className="ask-in" onSubmit={e => { e.preventDefault(); send(v); }}>
      <textarea ref={inp} rows={1} value={v} onChange={e => setV(e.target.value)} onFocus={() => !busy && !rec && setPhase('listening')} onBlur={() => !busy && !rec && setPhase('idle')} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(v); } }} placeholder="Ask, speak, or paste a CA or wallet" aria-label="Message" />
      <button type="button" className={'ask-mic' + (rec ? ' on' : '')} onClick={mic} aria-label="Speak to SELENE"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></button>
      <button className="tx-go xs" disabled={busy || !v.trim()}>Send</button>
    </form></HandoffBeam>
  </aside>;
}
