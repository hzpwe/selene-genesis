'use client';
import { useEffect, useState } from 'react';
import { review } from '@/relay/evolution/intrahour.mjs';
import {useObserver} from './use-observer';
import replay from '@/relay/evolution/snapshots/xpay-sol.json';
import LaunchChart, { clock, pct, price, type Bar } from './launch-chart';
import './first-hour.css';

type Scan = {
  now: number;
  source: typeof replay.source;
  bars: Bar[];
  watch: { name: string; pool: string }[];
};
type Result = ReturnType<typeof review>;
const storage = 'selene:sol-window:v1';
const url = (pool: string) => 'https://www.geckoterminal.com/solana/pools/' + pool;
function useScan() {
  const [snapshot, save] = useState<{ scan: Scan; analysis: Result }>();
  const [state, report] = useState('Scanning Solana…');
  const [persisted, persist] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const ctrl = new AbortController();
    let memory: Result['history'] = [];
    try {
      const prior = JSON.parse(localStorage.getItem(storage) || '[]');
      if (Array.isArray(prior)) memory = prior.slice(-2000);
    } catch {
      persist(false);
    }
    async function poll() {
      try {
        if (document.hidden) return;
        const r = await fetch('/api/genesis/first-hour', { signal: ctrl.signal });
        if (ctrl.signal.aborted) return;
        if (!r.ok) {
          report(
            r.status === 429
              ? 'Provider cooldown · retrying in 1 min'
              : 'Feed unavailable · retrying in 1 min',
          );
          return;
        }
        const scan: Scan = await r.json();
        if (ctrl.signal.aborted) return;
        if (!scan.source || !scan.bars?.length) {
          report(scan.watch?.length
            ? 'Waiting for closed candles · ' + scan.watch.length + ' new pools'
            : 'No eligible SOL pairs in this scan · Checking again in 1 min');
          return;
        }
        const analysis = review(scan, memory);
        memory = analysis.history;
        try {
          localStorage.setItem(storage, JSON.stringify(memory));
        } catch {
          persist(false);
        }
        save({ scan, analysis });
        report('');
      } catch {
        if (!ctrl.signal.aborted) report('Connection lost · retrying in 1 min');
      } finally {
        if (!ctrl.signal.aborted) timer = setTimeout(poll, 60000);
      }
    }
    function onVisibility() {
      if (document.hidden) report('Scan paused · resuming within 1 min');
    }
    document.addEventListener('visibilitychange', onVisibility);
    poll();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(timer);
      ctrl.abort();
    };
  }, []);
  return { snapshot, state, persisted };
}

export default function FirstHour() {
  const { snapshot, state, persisted } = useScan();
  const observer=useObserver();
  const [recorded, select] = useState<boolean | null>(null);
  const [count, step] = useState(34);
  const [playing, play] = useState(false);
  const history = !snapshot || (recorded ?? (snapshot.scan.bars.length < 5 || !!state));
  const end = count === replay.bars.length;
  useEffect(() => {
    if (!playing || end || !history) return;
    const timer = setInterval(() => step((n) => Math.min(n + 1, replay.bars.length)), 1050);
    return () => clearInterval(timer);
  }, [playing, end, history]);
  const scan = history ? { ...replay, bars: replay.bars.slice(0, count) } : snapshot.scan;
  const shared=!history && !!observer?.rows?.length;
  const analysis = history ? review(scan) : shared
    ? review(scan,[...snapshot.analysis.history,...observer!.rows])
    : snapshot.analysis;
  const last = scan.bars.at(-1),
    source = scan.source;
  const moves = analysis.moves,
    signal = moves.at(-1);
  const age = (last.t * 1000 - source.created) / 60000;
  const closed = history
    ? end
    : !!state || Math.max(Date.now(),scan.now) - source.created >= 3600000 || Math.max(Date.now(),scan.now) - last.t * 1000 >= 120000 || signal?.t !== last.t;
  const recommendation = closed
    ? history
      ? 'Replay complete'
      : 'Last observation'
    : !signal || signal.count < 3
      ? 'Observing'
      : signal.enter
        ? 'Simulate entry'
        : 'Skip entry';
  const entries = moves.filter((m) => m.enter && m.net !== null);
  const final = entries.slice().sort((a, b) => b.t + 60 * b.minutes - (a.t + 60 * a.minutes))[0];
  return (
    <section className="fh">
      <header>
        <div>
          <h1>Genesis Lab</h1>
          <span>Solana · First 60 minutes</span>
        </div>
        <div className="fh-modes">
          <button
            aria-pressed={!history}
            onClick={() => {
              select(false);
              play(false);
            }}
            disabled={!snapshot}
          >
            {snapshot ? 'Latest scan' : state.includes('Scanning') ? 'Scanning…' : 'Waiting for data'}
          </button>
          <button aria-pressed={history} onClick={() => select(true)}>
            Replay · 13 Dec
          </button>
          <a href="#evolution">Evolution map ↓</a>
        </div>
      </header>
      <div className="fh-frame">
        <div className="fh-main">
          <div className="fh-ticker">
            <div>
              <small>
                {history
                  ? '13 Dec 2026 · Replay'
                  : 'Market snapshot · ' + clock(Math.floor(scan.now / 1000)) + ' UTC'}{' '}
                &nbsp; / &nbsp; {source.venue}
              </small>
              <h2>
                <a href={url(source.pool)} target="_blank" rel="noreferrer">
                  {source.name} ↗
                </a>{' '}
                <span>/ SOL</span>
              </h2>
            </div>
            <div>
              <small>Last close · 1m</small>
              <strong>{price(last.price)}</strong>
              <span className={last.price >= last.open ? 'win' : 'loss'}>
                {pct(last.price / last.open - 1)}
              </span>
            </div>
          </div>
          <LaunchChart bars={scan.bars} entries={entries.map((m) => m.t + 60)} />
          <div className="fh-track">
            <span>Launch</span>
            <div>
              <b style={{ width: Math.min(100, (age * 100) / 60) + '%' }} />
            </div>
            <span>{Math.floor(age)} / 60 min</span>
          </div>
          {history ? (
            <div className="fh-actions">
              <button
                onClick={() => {
                  select(true);
                  if (end) step(1);
                  play(end || !playing);
                }}
              >
                {end ? '↺ Play again' : playing ? 'Ⅱ Pause' : '▶ Play'}
              </button>
              <button
                disabled={end}
                onClick={() => {
                  select(true);
                  play(false);
                  step(count + 1);
                }}
              >
                +1 min
              </button>
              <input
                aria-label="Replay minute"
                type="range"
                min="1"
                max={replay.bars.length}
                value={count}
                onChange={(e) => {
                  select(true);
                  play(false);
                  step(+e.target.value);
                }}
              />
              <button
                onClick={() => {
                  select(true);
                  play(false);
                  step(1);
                }}
              >
                Reset
              </button>
            </div>
          ) : (
            <div className="fh-pools">
              <small>New pools</small>
              {scan.watch.slice(0, 5).map((p) => (
                <a target="_blank" rel="noreferrer" key={p.pool} href={url(p.pool)}>
                  {p.name} ↗
                </a>
              ))}
            </div>
          )}
          <div className="fh-meta">
            <a target="_blank" rel="noreferrer" href={url(source.pool)}>
              Data by CoinGecko ↗
            </a>
            <span>
              {state ||
                (history
                  ? snapshot
                    ? 'Latest scan · ' + snapshot.scan.source.name + ' / SOL'
                    : 'Historical session'
                  : persisted
                    ? 'Auto-scan every minute · Saved on this device'
                    : 'Temporary memory only')}
            </span>
          </div>
        </div>
        <aside>
          <div className="fh-id">
            <img src="/selene.jpg" alt="" width="42" height="42" />
            <div>
              <b>Selene</b>
              <small>{history ? 'Replay' : 'Pool scan'} · Simulation</small>
            </div>
          </div>
          <h2>{recommendation}</h2>
          <div className="evidence" key={last.t}><i/>{analysis.history.length} outcomes · {history?'Replay':shared?'Shared + local':'Local memory'}</div>
          <p>
            {closed
              ? history
                ? 'The first hour is over. Reset to test the decisions again.'
                : 'No recent closed candle. New signals are on hold.'
              : !signal || signal.count < 3
                ? 'I need three completed examples after a similar candle before I can choose an entry.'
                : 'After ' +
                  (signal.rising ? 'green' : 'flat or red') +
                  ' candles, my best tested hold was ' +
                  signal.minutes +
                  ' min. It averaged ' +
                  pct(signal.mean) +
                  ' after fees across ' +
                  signal.count +
                  ' examples.'}
          </p>
          <div className="fh-data">
            <small>Hold</small>
            <small>Samples</small>
            <small>Avg. net</small>
          </div>
          {signal?.options.map((o) => (
            <div
              key={o.minutes}
              className={'fh-data ' + (signal.minutes === o.minutes && o.count >= 3 ? 'picked' : '')}
            >
              <span>{o.minutes} min</span>
              <span>{o.count}</span>
              <b className={!o.count ? '' : o.mean > 0 ? 'win' : 'loss'}>{o.count ? pct(o.mean) : '—'}</b>
            </div>
          ))}
          <div className="fh-recap">
            <small>Last completed entry</small>
            {final ? (
              <>
                <strong className={final.net >= 0 ? 'win' : 'loss'}>{pct(final.net)}</strong>
                <span>
                  {clock(final.t)} → {clock(final.t + final.minutes * 60)} UTC
                </span>
              </>
            ) : (
              <span>Waiting for a full holding period</span>
            )}
          </div>
        </aside>
      </div>
      <div className="fh-log">
        <h3>
          Decision history <span>· {analysis.history.length} outcomes</span>
        </h3>
        {moves
          .slice(-4)
          .reverse()
          .map((m) => (
            <div key={m.t}>
              <time>{clock(m.t)}</time>
              <b className={m.enter ? 'win' : ''}>
                {m.count < 3 ? 'Observe' : m.enter ? 'Simulate' : 'Skip'}
              </b>
              <span>
                {m.minutes}m · {m.count} similar
              </span>
              <span>{m.net === null ? 'Unsettled' : (m.enter ? 'Net ' : 'If entered ') + pct(m.net)}</span>
            </div>
          ))}
        <p>
          Each signal tests the next open against a later close with 1% per side. Windows can overlap. The
          journal shows individual simulations.
        </p>
      </div>
    </section>
  );
}
