'use client';
// First visit: Selene introduces herself in four short steps, each with one of her clips.
import { useEffect, useRef, useState } from 'react';

const STEPS = [
  { v: 'spin', title: 'I’m Selene.', text: 'I make your trading better. I read how you trade from your wallet, show what costs you money, and trade fresh pump.fun coins for you with the fixed rules. For now it is paper trading: real prices, no real money.' },
  { v: 'look', title: 'I see a coin from its first second.', text: 'My scouts catch every launch and every migration to PumpSwap. Before I enter, I check the wallets behind it: bundles, snipers, the top 10, the developer, clusters. Mayhem coins I skip.' },
  { v: 'hip', title: 'Your wallet, your rules.', text: 'In Profile I read the trades of the wallet you signed in with, show how you really trade and suggest what to change. Every setting is yours to edit.' },
  { v: 'shield', title: 'Turn me on when you’re ready.', text: 'Switch me on in Profile. I buy by your settings, sell in steps as the price rises and cut losers fast. You can sell any part yourself at any time.' },
];

export default function Intro({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0), s = STEPS[i], last = i === STEPS.length - 1;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') setI(x => Math.min(STEPS.length - 1, x + 1)); if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return <div className="intro" role="dialog" aria-modal="true" aria-label="Meet Selene">
    <div className="intro-in" ref={box} tabIndex={-1}>
      <div className="intro-vid" aria-hidden="true">{STEPS.map((x, k) => <video key={x.v} className={k === i ? 'on' : ''} src={`/${x.v}.mp4`} poster={`/${x.v}.jpg`} muted loop playsInline autoPlay preload={k === i ? 'auto' : 'none'} />)}</div>
      <div className="intro-tx" key={i}>
        <p className="intro-n">{i + 1} of {STEPS.length}</p>
        <h2>{s.title}</h2>
        <p>{s.text}</p>
        <div className="intro-dots">{STEPS.map((_, k) => <button key={k} className={k === i ? 'on' : ''} aria-label={`Step ${k + 1}`} onClick={() => setI(k)} />)}</div>
        <div className="intro-act">
          <button className="ghost sm" onClick={onClose}>Skip</button><span className="sp" />
          {i > 0 && <button className="ghost sm" onClick={() => setI(i - 1)}>Back</button>}
          <button className="cta sm" onClick={() => last ? onClose() : setI(i + 1)}>{last ? 'Start' : 'Next'}</button>
        </div>
      </div>
    </div>
  </div>;
}
