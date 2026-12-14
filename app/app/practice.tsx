'use client';
import { useState, useEffect } from 'react';
import archive from '@/relay/evolution/snapshots/dex-2026-12-13.json';
const pools = archive.sources.slice(0, 3);
const ticks = archive.episodes
  .slice(-60)
  .map((s) => ({
    t: s.start,
    prices: pools.map((p) => s.legs.find((l) => l.symbol === p.pool)!.path![0].price),
  }));
const clock = (i: number) => new Date(ticks[i].t * 1000).toISOString().slice(11, 16);
const usd = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const pct = (v: number) => (v > 0 ? '+' : '') + (v * 100).toFixed(2) + '%';
const initial = () => ({ cash: 1000, qty: pools.map(() => 0), fills: [] as string[] });
export default function Practice() {
  const [i, step] = useState(29),
    [j, pick] = useState(0),
    [running, play] = useState(false),
    [amount, size] = useState(50),
    [book, update] = useState(initial);
  const end = i === ticks.length - 1;
  useEffect(() => {
    if (!running || end) return;
    const id = setInterval(() => step((n) => Math.min(n + 1, ticks.length - 1)), 1500);
    return () => clearInterval(id);
  }, [running, end]);
  const prices = ticks[i].prices,
    price = prices[j],
    name = pools[j].name;
  const values = book.qty.map((q, k) => q * prices[k]);
  const line = ticks.slice(0, i + 1).map((s) => s.prices[j]);
  const lo = Math.min(...line),
    hi = Math.max(...line);
  const points = line
    .map((v, k) => [(k / i) * 800, 235 - (210 * (v - lo)) / (hi - lo || 1)].join(','))
    .join(' ');
  function fill(sell = 0) {
    update((b) => {
      if (!sell && (!(amount > 0) || amount > b.cash || end)) return b;
      const qty = [...b.qty],
        units = sell ? (qty[j] * sell) / 100 : (amount * 0.99) / price;
      if (!units) return b;
      qty[j] += sell ? -units : units;
      const delta = sell ? units * price * 0.99 : -amount;
      return {
        qty,
        cash: b.cash + delta,
        fills: [
          clock(i) +
            ' · ' +
            (sell ? 'Sold ' + sell + '%' : 'Bought') +
            ' ' +
            name +
            ' · ' +
            usd(delta) +
            ' at $' +
            price.toPrecision(5),
          ...b.fills,
        ],
      };
    });
  }
  return (
    <div className="sim">
      <aside>
        <small>Market · 4 min change</small>
        {pools.map((p, k) => (
          <button key={p.pool} aria-pressed={j === k} onClick={() => pick(k)}>
            {p.name} <span>{pct(prices[k] / ticks[i - 1].prices[k] - 1)}</span>
          </button>
        ))}
        <p>
          13 Dec 2026 · UTC
          <br />
          Three PumpSwap pools
          <br />
          CoinGecko archive
        </p>
      </aside>
      <section>
        <small>{clock(i)} UTC · sampled opens · USDC</small>
        <h2>
          {name}　${price.toPrecision(5)}
        </h2>
        <svg role="img" aria-label={name + ' price history'} viewBox="0 0 800 260" preserveAspectRatio="none">
          {[25, 95, 165, 235].map((y) => (
            <path key={y} d={'M0 ' + y + 'h800'} stroke="#ffffff18" />
          ))}
          <polyline fill="none" stroke="#a99bff" strokeWidth="3" points={points} />
        </svg>
        <div>
          {clock(0)} <span>{clock(i)} UTC</span>
        </div>
        <div className="actions">
          <button disabled={end} onClick={() => play(!running)}>
            {end ? 'End' : running ? 'Pause' : 'Play'}
          </button>
          <button
            disabled={end}
            onClick={() => {
              play(false);
              step(i + 1);
            }}
          >
            +4 min
          </button>
          <button
            onClick={() => {
              play(false);
              step(29);
              update(initial());
              pick(0);
            }}
          >
            Reset
          </button>
        </div>
        <p>
          Leaving this view resets the session · 1% fee each side · no slippage or liquidity model. Reset
          clears all simulated positions.
        </p>
      </section>
      <aside>
        <small>Paper equity</small>
        <h2>{usd(values.reduce((a, b) => a + b, book.cash))}</h2>
        <div>
          Available <span>{usd(book.cash)}</span>
        </div>
        <div>
          {name} position <span>{usd(values[j])}</span>
        </div>
        <div className="actions">
          {[25, 50, 100, 250].map((v) => (
            <button key={v} aria-pressed={amount === v} onClick={() => size(v)}>
              ${v}
            </button>
          ))}
        </div>
        <button className="buy" disabled={amount > book.cash || end} onClick={() => fill()}>
          Buy {name} · ${amount}
        </button>
        <div className="actions">
          {[25, 50, 100].map((v) => (
            <button key={v} disabled={!values[j]} onClick={() => fill(v)}>
              Sell {v}%
            </button>
          ))}
        </div>
        <a href={'https://solscan.io/account/' + pools[j].pool} target="_blank" rel="noreferrer">
          Pool on Solscan ↗
        </a>
      </aside>
      <section className="ledger" aria-live="polite">
        <small>Order history · newest first</small>
        {!book.fills.length && (
          <p>Choose an amount and buy. Advance the clock to see your position change.</p>
        )}
        {book.fills.map((s, k) => (
          <div key={k}>{s}</div>
        ))}
      </section>
    </div>
  );
}
