'use client';
import { createElement, useEffect, useState } from 'react';
import { EXAM, MISTAKES, ORIGIN, XP, names, progress, toUnit } from '@/relay/evolution/darwin.mjs';
import { clock, pct, price } from './launch-chart';
import { SiriWave } from '@/components/ui/siri-wave';
import { GENE, type Gene } from './genes';
import { useEvolution, type EvolutionState } from './use-evolution';
import { readTaken, useCopy, writeTaken, type Call, type Taken } from './use-copy';
import './living.css';
const tone = (v: number) => (v >= 0 ? 'win' : 'loss');
export type Progress = { xp: number; level: number; from: number; need: number | null; done: number; exam: { trades: number; of: number; average: number; passed: boolean } };
export const rank = (s: EvolutionState) => progress(s as any) as Progress;
const phantom = (mint: string, sell: boolean) => { const t = encodeURIComponent('solana:101/address:' + mint); return 'https://phantom.app/ul/v1/swap/?' + (sell ? 'buy=&sell=' + t : 'buy=' + t + '&sell='); };
const FRESH = 150; // seconds: after that the price has moved on

function Order({ p, sell }: { p: Call; sell?: boolean }) {
  if (!p.mint) return null;
  return <div className="gnx-order">
    <a className="go" href={'https://jup.ag/tokens/' + p.mint} target="_blank" rel="noreferrer">{sell ? 'Sell' : 'Buy'} on Jupiter</a>
    <a href={phantom(p.mint, !!sell)} target="_blank" rel="noreferrer">Open in Phantom</a>
  </div>;
}
const Nerve = () => createElement('neuro-field', { zoom: '1.7', 'aria-hidden': 'true' });
function Real({ s }: { s: EvolutionState }) {
  const p = rank(s), c = s.champion, [taken, set] = useState<Taken | null>(null), [agreed, agree] = useState(false), [size, resize] = useState(0.05);
  useEffect(() => { set(readTaken()); }, []);
  const open = p.level >= 2, active = open && taken ? taken : null, copy = useCopy(active), now = Date.now() / 1000;
  const take = () => { if (!c) return; const t = { id: c.id, genes: c.genes, at: Date.now(), level: p.level }; writeTaken(t); set(t); };
  const save = () => { if (!c) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ agent: 'SELENE', genome: c.id, level: p.level, generation: s.generation, genes: c.genes }, null, 2)], { type: 'application/json' })); a.download = 'selene-' + c.id + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  if (!open) return <section className="gnx-real"><Nerve />
    <h2>Real account opens at level 2</h2>
    <p>She trains on paper first. Level 2 takes {p.need} XP, and her last {EXAM} trades together must end in profit after all costs. Then you can take her genome to your own wallet while she keeps learning on paper.</p>
    <ul className="gnx-gates">
      <li className={p.xp >= (p.need ?? 0) ? 'ok' : ''}><span>Experience</span><b>{p.xp} of {p.need} XP</b></li>
      <li className={p.exam.trades >= p.exam.of ? 'ok' : ''}><span>Trades for the exam</span><b>{p.exam.trades} of {p.exam.of}</b></li>
      <li className={p.exam.passed ? 'ok' : ''}><span>Average of those trades</span><b className={p.exam.trades ? tone(p.exam.average) : ''}>{p.exam.trades ? pct(p.exam.average) : 'no trades yet'}</b></li>
    </ul>
  </section>;
  if (!active) return <section className="gnx-real"><Nerve />
    <h2>Take her genome to a real account</h2>
    <p>You get the level {p.level} genome as it is now. Selene watches live coins with it and tells you when to buy and when to leave. You approve every order in your own wallet. She never holds your keys or your money.</p>
    <label className="gnx-agree"><input type="checkbox" checked={agreed} onChange={(e) => agree(e.target.checked)} /> I understand that most new memecoins lose money and that paper results do not promise real ones.</label>
    <div className="gnx-order"><button className="go" disabled={!agreed} onClick={take}>Take genome {c?.id}</button><button onClick={save}>Download it</button></div>
  </section>;
  return <section className="gnx-real"><Nerve />
    <h2>Real account, genome {active.id}</h2>
    <p>{copy.note || `Watching ${copy.coins} live coins while this tab is open. Trade at most ${size} SOL each time. `}{c && c.id !== active.id && !copy.note ? 'She has evolved since you took this genome.' : ''}</p>
    <label className="gnx-agree">Size per trade <input type="number" min="0.01" max="1" step="0.01" value={size} onChange={(e) => resize(Math.min(1, Math.max(0.01, +e.target.value || 0.01)))} /> SOL</label>
    <ul className="gnx-calls">
      {copy.open.map((x) => <li key={x.pool}><div><b>{now - x.start < FRESH ? 'Buy ' + x.name : x.name + ' is running'}</b><em className={tone(x.net)}>{pct(x.net)}</em></div>
        <span>{now - x.start < FRESH ? `Signal at ${clock(x.start)} UTC, price ${price(x.entry)}. Stop ${GENE.stop.show(x.genes.stop)}, target ${GENE.take.show(x.genes.take)}, out after ${GENE.hold.show(x.genes.hold)}.` : 'Too late to enter. Do not chase it.'}</span>
        {now - x.start < FRESH && <Order p={x} />}</li>)}
      {copy.closed.slice(0, 6).map((x) => <li key={x.pool + x.signal}><div><b>{now - x.end! < FRESH ? 'Sell ' + x.name + ' now' : x.name + ' closed'}</b><em className={tone(x.net)}>{pct(x.net)}</em></div>
        <span>Exit at {clock(x.end!)} UTC, price {price(x.exit!)}</span>{now - x.end! < FRESH && <Order p={x} sell />}</li>)}
      {!copy.open.length && !copy.closed.length && <li><span>No signal yet. Keep this tab open.</span></li>}
    </ul>
    <div className="gnx-order">{c && c.id !== active.id && <button className="go" onClick={take}>Update to genome {c.id}</button>}<button onClick={() => { writeTaken(null); set(null); agree(false); }}>Stop</button></div>
  </section>;
}

export function LevelBar({ s }: { s: EvolutionState }) {
  const p = rank(s);
  return <div className="gnx-level">
    <div><strong><SiriWave variant="fluid-dots" width={78} scale={1} className="gnx-drops" />Level {p.level}</strong><span>{p.xp}{p.need ? ' of ' + p.need : ''} XP</span></div>
    <div className="gnx-bar"><i style={{ width: p.done * 100 + '%' }} /></div>
    <p>{p.need && p.xp >= p.need && !p.exam.passed ? `Enough experience. She also needs her last ${EXAM} trades to end in profit.` : `A trade gives ${XP.trade} XP, a win ${XP.trade + XP.win}, a lesson that survives its check ${XP.lesson}.`}</p>
  </div>;
}

export default function Training({ onLab }: { onLab: () => void }) {
  const { state: s, failed } = useEvolution();
  if (!s) return <section className="gnx"><p>{failed ? 'Her training did not load. Trying again in 45 seconds.' : 'Loading her training…'}</p></section>;
  const c = s.champion, a = s.account, v = s.versus, start = ORIGIN.genes as Record<Gene, number>;
  const moved = c ? (names as Gene[]).filter((k) => Math.abs(toUnit(k, c.genes[k]) - toUnit(k, start[k])) > 0.04) : [];
  return <section className="gnx gnx-train">
    <div className="gnx-two">
      <div>
        <LevelBar s={s} />
        <div className="gnx-facts">
          <div><b>{a.equity.toFixed(3)} SOL</b><span>paper account, started with {a.start}</span></div>
          <div><b>{a.trades ? Math.round((100 * a.wins) / a.trades) + '%' : 'None yet'}</b><span>{a.trades ? `${a.wins} of ${a.trades} trades won` : 'closed trades'}</span></div>
          <div><b>{s.generation}</b><span>generations, {s.studied} coins studied</span></div>
        </div>
        <h2>{moved.length ? 'How far she has moved from her first instincts' : 'She still trades by her first instincts'}</h2>
        <p>She was born with a fast scalping style: very early entries, a first sale near +16%, losses cut near −27%. {v?.champion && v.trader.trades
          ? <>On the same {v.coins} coins that style averages <em className={tone(v.trader.mean)}>{pct(v.trader.mean)}</em> per trade, her current genome <em className={tone(v.champion.mean)}>{pct(v.champion.mean)}</em>.</>
          : 'The first comparison appears with the first generation.'}</p>
        {moved.length > 0 && c && <ul className="gnx-moved">{moved.map((k) => <li key={k}><span>{GENE[k].name}</span><s>{GENE[k].show(start[k])}</s><b>{GENE[k].show(c.genes[k])}</b></li>)}</ul>}
        {s.mistakes[0] && <p>She is working on: {(MISTAKES as Record<string, { label: string }>)[s.mistakes[0].kind]?.label.toLowerCase()}.</p>}
        <div className="gnx-order"><button onClick={onLab}>See her evolve</button></div>
      </div>
      <Real s={s} />
    </div>
  </section>;
}
