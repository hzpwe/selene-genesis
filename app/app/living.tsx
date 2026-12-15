'use client';
import { useEffect, useMemo, useState } from 'react';
import { MISTAKES, names } from '@/relay/evolution/darwin.mjs';
import LaunchChart, { clock, pct, price, type Bar } from './launch-chart';
import Helix from './helix';
import { GENE, type Gene } from './genes';
import { LevelBar } from './training';
import { useEvolution, type EvolutionState, type Lesson, type Position, type Survivor } from './use-evolution';
import './living.css';

const NEEDED = 18;
const label = (kind: string) => (MISTAKES as Record<string, { label: string }>)[kind]?.label ?? kind;
const tone = (v: number) => (v >= 0 ? 'win' : 'loss');
const sol = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(3) + ' SOL';
const ago = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
const REASON: Record<string, string> = { target: 'Target hit', stop: 'Stopped out', trail: 'Trailing stop', time: 'Time was up', dead: 'Trading died' };
const BORN: Record<string, string> = { trader: 'The starting style', lesson: 'Born from a mistake', cross: 'Child of two survivors', random: 'Random newcomer' };
const VERDICT: Record<Lesson['verdict'], string> = { kept: 'Kept', 'failed-check': 'Failed on newer coins', rejected: 'Made it worse' };

function Lineage({ state }: { state: EvolutionState }) {
  const rounds = state.lineage.slice(-16), W = 940, H = 440;
  const [pick, set] = useState<string | null>(null);
  const spot = useMemo(() => {
    const m = new Map<string, [number, number]>();
    rounds.forEach((g, i) => g.survivors.forEach((s, k) => m.set(i + '/' + s.id, [34 + (i * (W - 68)) / Math.max(1, rounds.length - 1), 30 + (k * (H - 72)) / 11])));
    return m;
  }, [state.generation]);
  // Walk back from the chosen genome through everyone it descends from.
  const [target, line] = useMemo(() => {
    const id = pick ?? state.champion?.id ?? '', on = new Set<string>();
    let wanted = new Set([id]);
    for (let i = rounds.length - 1; i >= 0; i--) {
      const here = rounds[i].survivors.filter((s) => wanted.has(s.id)), older = new Set(wanted);
      for (const s of here) { on.add(i + '/' + s.id); for (const p of s.parents) older.add(p); }
      wanted = older;
    }
    return [id, on];
  }, [pick, state.generation, state.champion?.id]);
  const node: Survivor | undefined = [...rounds].reverse().flatMap((g) => g.survivors).find((s) => s.id === target);
  const every = Math.ceil(rounds.length / 8);
  return (
    <div className="gnx-line">
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Survivors of every generation and their parents">
        {rounds.map((g, i) => i > 0 && g.survivors.flatMap((s) => {
          const [x, y] = spot.get(i + '/' + s.id)!;
          const from = spot.has(i - 1 + '/' + s.id) ? [s.id] : s.parents;
          return from.filter((p) => spot.has(i - 1 + '/' + p)).map((p) => {
            const [a, b] = spot.get(i - 1 + '/' + p)!, hot = line.has(i + '/' + s.id) && line.has(i - 1 + '/' + p), bend = (x - a) * 0.5;
            return (
              <g key={i + s.id + p} className={hot ? 'hot' : ''}>
                {(hot ? [-5, -2.5, 0, 2.5, 5] : [0]).map((d) => <path key={d} d={`M${a} ${b} C${a + bend} ${b + d * 2},${x - bend} ${y - d * 2},${x} ${y}`} />)}
                {hot && <path className="pulse" d={`M${a} ${b} C${a + bend} ${b},${x - bend} ${y},${x} ${y}`} />}
              </g>
            );
          });
        }))}
        {rounds.map((g, i) => g.survivors.map((s, k) => {
          const [x, y] = spot.get(i + '/' + s.id)!, on = line.has(i + '/' + s.id), born = !spot.has(i - 1 + '/' + s.id);
          return (
            <g key={i + '/' + s.id} className={'gnx-node ' + s.origin + (on ? ' on' : '')} transform={`translate(${x} ${y})`} role="button" tabIndex={0}
              aria-label={`Generation ${g.generation}, rank ${k + 1}, ${BORN[s.origin] ?? ''}, average ${pct(s.mean)}`} aria-pressed={target === s.id}
              onClick={() => set(s.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(s.id); } }}>
              <circle r="13" fill="transparent" stroke="none" />
              <circle r={on ? 6 : born ? 4 : 2.2} />
            </g>
          );
        }))}
        {rounds.map((g, i) => (i % every === 0 || i === rounds.length - 1) && <text key={g.generation} x={spot.get(i + '/' + g.survivors[0]?.id)?.[0]} y={H - 8} textAnchor="middle">{g.generation}</text>)}
      </svg>
      <div className="gnx-node-info">
        {node ? <>
          <b>{target === state.champion?.id ? 'The champion' : 'Genome ' + node.id}</b>
          <span>{node.origin === 'lesson' && node.lesson ? 'Born from a mistake: ' + label(node.lesson).toLowerCase() : BORN[node.origin]}</span>
          <span>{node.trades} past coins traded, <em className={tone(node.mean)}>{pct(node.mean)}</em> on average</span>
        </> : <span>Pick a genome to trace its ancestors.</span>}
        {pick && <button onClick={() => set(null)}>Back to the champion</button>}
      </div>
    </div>
  );
}

function LivePosition({ p }: { p: Position }) {
  const [bars, set] = useState<Bar[]>([]);
  useEffect(() => {
    if (!p.ticket) return;
    let off = false;
    const read = () => !document.hidden && fetch('/api/genesis/first-hour?follow=' + encodeURIComponent(p.ticket!)).then((r) => r.json()).then((j) => { if (!off && j.bars?.length) set(j.bars); }).catch(() => {});
    read(); const t = setInterval(read, 30000);
    return () => { off = true; clearInterval(t); };
  }, [p.ticket]);
  const now = bars.at(-1)?.price ?? p.price;
  return (
    <div className="gnx-live">
      <div className="gnx-live-head">
        <div><h3>{p.name}</h3><span>Bought at {clock(p.start)} UTC for {p.size} SOL{p.sold ? ', first part sold' : ''}</span></div>
        <strong className={tone(now && p.entry ? now / p.entry - 1 : p.net)}>{now && p.entry ? pct(now / p.entry - 1) : pct(p.net)}</strong>
      </div>
      {bars.length > 0 ? <LaunchChart bars={bars} entries={[p.start + 60]} /> : <p>Loading candles…</p>}
      <p className="gnx-levels">Entry {price(p.entry)}, target {GENE.take.show(p.genes.take)}, stop {GENE.stop.show(p.genes.stop)}, out after {GENE.hold.show(p.genes.hold)} at most</p>
    </div>
  );
}

function Curve({ state }: { state: EvolutionState }) {
  const { curve, start } = state.account, pts = [start, ...curve.map((c) => c[1])];
  if (pts.length < 3) return null;
  const lo = Math.min(...pts), hi = Math.max(...pts), x = (i: number) => (i * 320) / (pts.length - 1), y = (v: number) => 6 + (60 * (hi - v)) / (hi - lo || 1);
  return <svg className="gnx-curve" viewBox="0 0 320 72" preserveAspectRatio="none" aria-hidden="true">
    <path className="base" d={`M0 ${y(start)}H320`} /><path d={'M' + pts.map((v, i) => x(i) + ' ' + y(v)).join('L')} />
  </svg>;
}

const LIFE = 33; // minutes until a coin is recorded to the end
function Nursery({ state: s }: { state: EvolutionState }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => tick(Date.now()), 5000); return () => clearInterval(t); }, []);
  const coins = [...s.watching].sort((a, b) => a.created - b.created);
  return (
    <ul className="gnx-nursery" aria-label="Coins being recorded now">
      {coins.map((c) => {
        const age = (now - c.created) / 60000;
        return (
          <li key={c.pool} style={{ ['--p' as string]: Math.min(1, age / LIFE) }}>
            <a href={'https://www.geckoterminal.com/solana/pools/' + c.pool} target="_blank" rel="noreferrer">{c.name}</a>
            <em className={c.move === null ? '' : tone(c.move)}>{c.move === null ? 'new' : pct(c.move)}</em>
            <span>{age >= LIFE ? 'finishing' : Math.floor(age) + ' of ' + LIFE + ' min'}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function Living() {
  const { state: s, failed } = useEvolution();
  const [focus, look] = useState<Gene | null>(null), [held, hold] = useState('');
  if (!s) return <section className="gnx gnx-wait"><h1>Genesis Lab</h1><p>{failed ? 'The evolution feed did not answer. Retrying in 45 seconds. The archive below still works.' : 'Waking the genomes…'}</p></section>;
  const c = s.champion, a = s.account, born = s.generation > 0, v = s.versus, kept = s.lessons.find((l) => l.verdict === 'kept' && c?.genes && l.changes.length);
  const changed = kept && c ? kept.changes.filter((x) => Math.abs(c.genes[x.gene] - x.to) < 1e-6).map((x) => x.gene) : [];
  const shown = a.open.find((p) => p.pool === held) ?? a.open[0], gain = a.equity / a.start - 1;
  // The generation starts when the last coin it needs is complete. Passes run every two to five minutes.
  const queue = s.watching.map((w) => w.created).sort((x, y) => x - y), last = queue[NEEDED - s.ready - 1];
  const hatch = last ? new Date(Math.max(Date.now() + 120000, last + (LIFE + 5) * 60000)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  const grown = Math.min(100, (100 * (s.ready + queue.slice(0, Math.max(0, NEEDED - s.ready)).reduce((n, t) => n + Math.min(1, (Date.now() - t) / (LIFE * 60000)), 0))) / NEEDED);
  return (
    <section className="gnx">
      <header className="gnx-top">
        <div>
          <h1>{born ? `Generation ${s.generation}` : 'The first genomes are about to hatch'}</h1>
          <p>{born
            ? `64 genomes compete in every generation, and ${s.size} of them traded enough to be ranked this time. The best one trades, the worst die out, and every mistake rewrites a gene. So far: ${s.studied} coins studied, ${s.learned} ${s.learned === 1 ? 'lesson' : 'lessons'} kept.`
            : `Selene already trades new memecoins by her first instincts and records every coin from launch. Once ${NEEDED} of them have lived through their first half hour, 64 genomes start to compete and she begins to change.`}</p>
          {v?.champion && v.trader.trades > 0 && <p className="gnx-versus">On the same {v.coins} coins her first instincts average <em className={tone(v.trader.mean)}>{pct(v.trader.mean)}</em> per trade. This genome averages <em className={tone(v.champion.mean)}>{pct(v.champion.mean)}</em> over {v.champion.trades} {v.champion.trades === 1 ? 'trade' : 'trades'}. She learned from most of these coins, so the paper account is the fairer test.</p>}
        </div>
        {born ? (
          <div className="gnx-money">
            <strong>{a.equity.toFixed(3)} SOL</strong>
            <span><em className={tone(gain)}>{pct(gain)}</em> since {a.start} paper SOL. {a.trades ? `${a.wins} of ${a.trades} trades won.` : 'No trade closed yet.'}</span>
            <Curve state={s} />
          </div>
        ) : (
          <div className="gnx-money">
            <strong>{hatch ? 'Around ' + hatch : 'Recording'}</strong>
            <span>{hatch ? 'your time, the first generation is born. ' : ''}{s.watching.length} coins are being recorded now, {Math.min(s.ready, NEEDED)} of {NEEDED} are complete.</span>
            <div className="gnx-bar"><i style={{ width: grown + '%' }} /></div>
          </div>
        )}
      </header>

      <LevelBar s={s} />
      {!born && s.watching.length > 0 && <Nursery state={s} />}

      <div className="gnx-genome">
        <Helix genes={c?.genes ?? null} changed={changed} focus={focus} onFocus={look} />
        <ul>
          {(names as Gene[]).map((k) => (
            <li key={k} className={(changed.includes(k) ? 'new ' : '') + (focus === k ? 'on' : '')} tabIndex={0} onFocus={() => look(k)} onBlur={() => look(null)} onPointerEnter={() => look(k)} onPointerLeave={() => look(null)}>
              <span>{GENE[k].name}</span><b>{c ? GENE[k].show(c.genes[k]) : '?'}</b>
            </li>
          ))}
        </ul>
        <p className="gnx-about" role="status">{focus ? GENE[focus].about : c ? (changed.length ? 'Lit genes changed after her last mistake. ' : '') + (c.mode === 'full'
          ? 'This genome also won on coins it had never seen, so she trades 5% of the account.'
          : 'This genome has not proven itself on newer coins yet, so she trades only 1% of the account.') : 'Thirteen genes decide when she buys, when she sells and when she stays out.'}</p>
      </div>

      {c && s.lineage.length > 1 && <div className="gnx-two">
        <div><h2>Who survived</h2><p className="gnx-key">Each column is a generation, the fittest on top. Rings were born from a mistake. Pick one to trace its ancestors.</p><Lineage state={s} /></div>
        <div className="gnx-lessons">
          <h2>What mistakes taught her</h2>
          {s.mistakes.length > 0 && <p>Costliest habit of this genome: {label(s.mistakes[0].kind).toLowerCase()}, {s.mistakes[0].count} {s.mistakes[0].count === 1 ? 'time' : 'times'}.</p>}
          <ol>
            {s.lessons.slice(0, 7).map((l, i) => (
              <li key={l.generation + l.kind + i} className={l.verdict}>
                <div><b>{label(l.kind)}</b><em>{VERDICT[l.verdict]}</em></div>
                {l.changes.map((x) => <span key={x.gene}>{GENE[x.gene].name} <s>{GENE[x.gene].show(x.from)}</s> {GENE[x.gene].show(x.to)}</span>)}
              </li>
            ))}
          </ol>
          {!s.lessons.length && <p>No lesson tested yet.</p>}
        </div>
      </div>}

      {c && <div className="gnx-two">
        <div>
          <h2>{shown ? 'In the trade now' : born ? 'Watching' : 'Looking for an entry'}</h2>
          {a.open.length > 1 && <div className="gnx-tabs">{a.open.map((p) => <button key={p.pool} aria-pressed={p.pool === shown?.pool} onClick={() => hold(p.pool)}>{p.name}</button>)}</div>}
          {shown ? <LivePosition key={shown.pool} p={shown} /> : born && (
            <ul className="gnx-watch">{s.watching.slice(0, 12).map((w) => (
              <li key={w.pool}><a href={'https://www.geckoterminal.com/solana/pools/' + w.pool} target="_blank" rel="noreferrer">{w.name}</a>
                <span>{Math.max(0, Math.round((Date.now() - w.created) / 60000))} min old</span>{w.move !== null && <em className={tone(w.move)}>{pct(w.move)}</em>}</li>
            ))}</ul>
          )}
          {!s.watching.length && !shown && <p>No live coin passed the first screen. New ones are checked every two minutes.</p>}
        </div>
        <div className="gnx-trades">
          <h2>Closed trades</h2>
          {a.closed.length ? <ul>{a.closed.slice(0, 9).map((t) => (
            <li key={t.pool + t.signal}>
              <div><a href={'https://www.geckoterminal.com/solana/pools/' + t.pool} target="_blank" rel="noreferrer">{t.name}</a><b className={tone(t.net)}>{pct(t.net)}</b></div>
              <span>{clock(t.start)} to {clock(t.end!)} UTC, {REASON[t.reason!] ?? t.reason}{t.mistake ? <em>{label(t.mistake)}</em> : null}</span><i className={tone(t.pnl!)}>{sol(t.pnl!)}</i>
            </li>
          ))}</ul> : <p>She trades only coins that appear after a genome was chosen. The first result shows up here.</p>}
        </div>
      </div>}
      <p className="gnx-fine">Paper trading on real candles. <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Powered by CoinGecko API</a>. Entries fill at the next minute, each side costs 1.5% in fees and slippage, and a stop always counts before a target. Last pass {ago(s.checked)}{s.stale ? '. The worker is late, results may be old' : ''}. <a href="https://github.com/hzpwe/selene-observer" target="_blank" rel="noreferrer">See every pass on GitHub</a></p>
    </section>
  );
}
