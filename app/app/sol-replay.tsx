'use client';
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
  const [selling, side] = useState(false);
  const [size, edit] = useState('0.1');
  const [share, part] = useState(100);
  const [playing, play] = useState(false);
  const [settings, change] = useState(tradeProfile);
  const bar = bars[index],
    next = bars[index + 1],
    amount = selling ? share : Number(size);
  const gross = selling ? (units * bar.price * amount) / 100 : amount;
  const fee = gross * 0.01 + settings.prio + settings.tip;
  const value = units * bar.price;
  const reason =
    selling && !units
      ? 'No XPAY to sell'
      : !selling && !next
        ? 'First hour ended'
        : !Number.isFinite(amount) || amount <= 0
          ? 'Enter a valid size'
          : !selling && amount > cash
            ? 'Insufficient SOL'
            : fee >= gross
              ? 'Fees exceed order'
              : '';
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
  function submit() {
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
  const estimated = Number.isFinite(gross) ? Math.max(0, gross - fee) : 0;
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
                side(false);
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
          <small>Simulated portfolio</small>
          <h2>{sol(cash + value)}</h2>
          <div className="sol-row">
            <span>Available</span>
            <b>{sol(cash)}</b>
          </div>
          <div className="sol-row">
            <span>XPAY held</span>
            <b>{units.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b>
          </div>
          <div className="sol-side">
            {['Buy', 'Sell'].map((s, i) => (
              <button
                key={s}
                onClick={() => {
                  side(!!i);
                  warn('');
                }}
                aria-pressed={selling === !!i}
              >
                {s}
              </button>
            ))}
          </div>
          <label>
            {selling ? 'Position to sell' : 'Spend including fees'}
            {selling ? (
              <strong>{share}%</strong>
            ) : (
              <div className="sol-amount">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={size}
                  onChange={(e) => {
                    edit(e.target.value);
                    warn('');
                  }}
                />
                SOL
              </div>
            )}
          </label>
          <div className="sol-sizes">
            {(selling ? [25, 50, 75, 100] : [0.05, 0.1, 0.25, 0.5]).map((n) => (
              <button
                key={n}
                aria-pressed={n === amount}
                onClick={() => {
                  if (selling) part(n);
                  else edit(String(n));
                  warn('');
                }}
              >
                {n}
                {selling ? '%' : ''}
              </button>
            ))}
          </div>
          <div className="sol-row">
            <span>Est. fees</span>
            <b>{reason ? '—' : sol(fee)}</b>
          </div>
          <div className="sol-row">
            <span>Est. receive</span>
            <b>
              {reason
                ? '—'
                : selling
                  ? sol(estimated)
                  : Math.floor(estimated / bar.price).toLocaleString('en-US') + ' XPAY'}
            </b>
          </div>
          <button className="primary" disabled={!!reason} onClick={submit}>
            {reason || (selling ? 'Sell ' + share + '% of XPAY' : 'Buy XPAY · ' + sol(amount))}
          </button>
          <div role="status" className="sol-meta">
            {error ||
              (!next
                ? 'Final close · exits only'
                : 'Fills at the next open · 1% per side + priority fee and tip')}
          </div>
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
