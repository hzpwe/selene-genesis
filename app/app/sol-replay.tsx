'use client';
import Quick from './quick';
import { useEffect, useState } from 'react';
import sample from '@/relay/evolution/snapshots/xpay-sol.json';
import { paperFill } from '@/relay/evolution/paper-fill.mjs';
import { tradeProfile } from './term';
import LaunchChart, { pct, price, clock } from './launch-chart';
import './first-hour.css';

const { bars, source } = sample;
const sol = (n: number) => Number(n.toFixed(6)) + ' SOL';
const initial = {
  index: 35,
  cash: 1,
  units: 0,
  log: [] as { t: number; sell: boolean; delta: number; fee: number; px: number }[],
};
export default function SolReplay({ onLab }: { onLab: () => void }) {
  const [account, set] = useState<typeof initial>(() => {
    try {
      const session = JSON.parse(sessionStorage.getItem('selene:sol-replay:1') || 'null');
      if (
        session &&
        Number.isInteger(session.index) &&
        bars[session.index] &&
        [session.cash, session.units].every((n) => Number.isFinite(n) && n >= 0) &&
        Array.isArray(session.log) &&
        session.log.length <= bars.length &&
        session.log.every((f) => f && [f.t, f.delta, f.px, f.fee].every(Number.isFinite))
      )
        return session;
    } catch {}
    return initial;
  });
  useEffect(() => {
    try {
      sessionStorage.setItem('selene:sol-replay:1', JSON.stringify(account));
    } catch {}
  }, [account]);
  const { index, cash, units, log } = account;
  const [error, warn] = useState('');
  const [playing,play]=useState(false);
  const [settings, change] = useState(tradeProfile);
  const bar=bars[index],next=bars[index+1],value=units*bar.price;
  useEffect(() => {
    const refresh = () => change(tradeProfile());
    window.addEventListener('selene:execution', refresh);
    return () => window.removeEventListener('selene:execution', refresh);
  }, []);
  function advance() {
    warn('');
    set((old) => ({ ...old, index: Math.min(old.index + 1, bars.length - 1) }));
  }
  useEffect(() => {
    if (!playing || !next) return;
    const id = setInterval(advance, 1250);
    return () => clearInterval(id);
  }, [playing, !!next]);
  function submit(selling:boolean,amount:number) {
    play(false);
    const fill = paperFill({
      cash,
      units,
      sell: selling,
      amount,
      bar,
      next,
      created: source.created,
      settings,
    });
    if (fill.error) {
      warn(fill.error);
      return;
    }
    warn('');
    set({
      index: next ? index + 1 : index,
      cash: fill.cash,
      units: fill.units,
      log: [{ t: bar.t, sell: selling, delta: fill.delta, fee: fill.fee, px: fill.px }, ...log],
    });
  }

  return (
    <section className="sol-replay">
      <div className="sol-grid">
        <div>
          <header>
            <div>
              <small>PumpSwap · 13 Dec 2026 · Simulation</small>
              <h1>
                XPAY <span>/ SOL</span>
              </h1>
            </div>
            <div>
              <strong>{price(bar.price)}</strong>
              <span className={bar.price >= bar.open ? 'win' : 'loss'}>
                {pct(bar.price / bar.open - 1)} · 1m
              </span>
            </div>
          </header>
          <LaunchChart
            bars={bars.slice(0, index + 1)}
            entries={log.filter((f) => !f.sell).map((f) => f.t + 60)}
          />
          <div className="fh-track">
            <span>Launch</span>
            <div>
              <b style={{ width: (100 * (index + 1)) / bars.length + '%' }} />
            </div>
            <span>{Math.floor((bar.t * 1000 - source.created) / 60000)} / 60 min</span>
          </div>
          <div className="fh-actions">
            <button disabled={!next} onClick={() => play(!playing)}>
              {!next ? 'End' : playing ? 'Ⅱ Pause' : '▶ Play'}
            </button>
            <button
              disabled={!next}
              onClick={() => {
                play(false);
                advance();
              }}
            >
              +1 min
            </button>
            <button
              onClick={() => {
                play(false);
                set(initial);
                warn('');
              }}
            >
              Reset
            </button>
            <button onClick={onLab}>Genesis Lab ↗</button>
          </div>
          <div className="fh-meta">
            <a
              target="_blank"
              rel="noreferrer"
              href={'https://www.geckoterminal.com/solana/pools/' + source.pool}
            >
              Data by CoinGecko ↗
            </a>
            <span>▲ Simulated buys · One-minute candles</span>
          </div>
        </div>
        <aside>
          <Quick symbol="XPAY" cash={cash} value={value} pnl={cash+value-1} slip={settings.slip}
            fixed={settings.prio+settings.tip} replay order={submit}
            buyLock={next?'':'First hour ended · exits only'} sellLock={units?'':'No position'}
            status={error||(!next?'First hour ended · exits only':log[0]?(log[0].sell?'Sold':'Bought')+' XPAY · Fee '+sol(log[0].fee):'One click · Simulated fill at next open')}/>
        </aside>
      </div>
      <div className="fh-log">
        <h3>Order history</h3>
        {!log.length && <p>No orders yet. Try a buy, advance the clock and sell a share.</p>}
        {log.map((f, k) => (
          <div key={k}>
            <time>{clock(f.t)}</time>
            <b className={f.sell ? 'loss' : 'win'}>{f.sell ? 'Sell' : 'Buy'} XPAY</b>
            <span>{sol(f.delta)}</span>
            <span>Fee {sol(f.fee)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
