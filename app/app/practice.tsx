'use client';
import { useState, useEffect } from 'react';
import archive from '@/relay/evolution/snapshots/dex-2026-12-13.json';
import { observe, decide } from '@/relay/evolution/launch-agent.mjs';
const sessions = archive.sources
  .map((pool) => ({
    pool,
    bars: archive.episodes.flatMap((slot) => {
      const leg = slot.legs.find((item) => item.symbol === pool.pool);
      if (!freshPair(pool.created, slot.start * 1000) || !leg?.path?.[0]?.price) return [];
      return [{ t: slot.start, price: leg.path[0].price }];
    }),
  }))
  .filter((session) => session.bars.length >= 7);
const usd = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const pct = (v: number) => (v > 0 ? '+' : '') + (v * 100).toFixed(2) + '%';
import { freshPair } from '@/relay/evolution/launch-window.mjs';
const initial = () => ({ cash: 1000, qty: [0], fills: [] as string[] });
export default function Practice() {
  const [selected, choose] = useState(0);
  const session = sessions[selected],
    pools = [session.pool],
    ticks = session.bars.map((b) => ({ t: b.t, prices: [b.price] }));
  const clock = (k: number) => new Date(ticks[k].t * 1000).toISOString().slice(11, 16);
  const [i, step] = useState(5),
    [j, pick] = useState(0),
    [running, play] = useState(false),
    [amount, size] = useState(50),
    [book, update] = useState(initial);
  const [selling, setSelling] = useState(false);
  const [part, setPart] = useState(100);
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
  const [memory, saveMemory] = useState<ReturnType<typeof observe>[]>([]);
  useEffect(() => {
    try {
      const known = JSON.parse(localStorage.getItem('selene:launch-observations:v1') || '[]');
      const rows = new Map<string, ReturnType<typeof observe>>();
      for (const row of Array.isArray(known) ? known : [])
        if (row && typeof row.id === 'string' && Number.isFinite(row.at)) rows.set(row.id, row);
      for (let k = 2; k <= i; k++) {
        const row = observe(session.bars, session.pool.pool, k);
        rows.set(row.id, row);
      }
      const merged = Array.from(rows.values()).slice(-2000);
      saveMemory(merged);
      localStorage.setItem('selene:launch-observations:v1', JSON.stringify(merged));
    } catch {}
  }, [i, session]);
  const decision = decide(memory, ticks[i].t, price > ticks[i - 1].prices[0]);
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
      qty[j] = sell === 100 ? 0 : qty[j] + (sell ? -units : units);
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
        <small>New pairs · First hour</small>
        {sessions.map(({ pool: p }, k) => (
          <button
            key={p.pool}
            disabled={book.qty[0] > 0}
            aria-pressed={selected === k}
            onClick={() => {
              choose(k);
              step(5);
              setSelling(false);
              play(false);
              update(initial());
            }}
          >
            {p.name} <span>{p.venue}</span>
          </button>
        ))}
        <p>
          13 Dec 2026 · UTC
          <br />
          Simulated trades
          <br />
          CoinGecko data
        </p>
      </aside>
      <section>
        <small>{clock(i)} UTC · historical price</small>
        <h2>
          {name}　${price.toPrecision(5)}
        </h2>
        <p>
          Pair age <b>{Math.floor((ticks[i].t * 1000 - session.pool.created) / 60000)} min</b> · Last move{' '}
          <b>{pct(price / ticks[i - 1].prices[0] - 1)}</b>
        </p>
        <svg role="img" aria-label={name + ' price history'} viewBox="0 0 800 260" preserveAspectRatio="none">
          {[25, 95, 165, 235].map((y) => (
            <path key={y} d={'M0 ' + y + 'h800'} stroke="#ffffff18" />
          ))}
          <defs>
            <linearGradient id="wash" x2="0" y2="1">
              <stop stopColor="#ae97ff" stopOpacity=".4" />
              <stop offset="1" stopColor="#ae97ff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={'0,260 ' + points + ' 800,260'} fill="url(#wash)" />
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
            Next candle
          </button>
          <button
            onClick={() => {
              play(false);
              step(5);
              setSelling(false);
              update(initial());
              pick(0);
            }}
          >
            Reset
          </button>
        </div>
        <p>Paper orders cost 1% per side. Observed moves stay in this browser.</p>
      </section>
      <aside>
        <small>SELENE · next entry</small>
        <h2>{end ? 'Session closed' : decision.enter ? 'Paper entry' : 'Watch'}</h2>
        <p>
          {decision.count} similar moves settled ·{' '}
          {decision.count ? pct(decision.mean) + ' mean after fees' : 'Collecting evidence'}
        </p>
        <small>Portfolio</small>
        <h2>{usd(values.reduce((a, b) => a + b, book.cash))}</h2>
        <div>
          Available <span>{usd(book.cash)}</span>
        </div>
        <div>
          {name} position <span>{usd(values[j])}</span>
        </div>
        <div className="switcher">
          <button aria-pressed={!selling} onClick={() => setSelling(false)}>
            Buy
          </button>
          <button aria-pressed={selling} onClick={() => setSelling(true)}>
            Sell
          </button>
        </div>
        <div className="actions">
          {(selling ? [25, 50, 75, 100] : [25, 50, 100, 250]).map((v) => (
            <button
              key={v}
              aria-pressed={selling ? part === v : amount === v}
              onClick={() => (selling ? setPart(v) : size(v))}
            >
              {selling ? v + '%' : '$' + v}
            </button>
          ))}
        </div>
        <p className="sim-note">
          {selling
            ? 'You receive ' + usd(((values[j] * part) / 100) * 0.99)
            : 'You spend ' + usd(amount) + ' including ' + usd(amount * 0.01) + ' fee'}
        </p>
        <button
          className="buy"
          disabled={selling ? !values[j] : amount > book.cash || end}
          onClick={() => fill(selling ? part : 0)}
        >
          {selling
            ? values[j]
              ? 'Sell ' + part + '% of ' + name
              : 'No open position'
            : end
              ? 'Session closed'
              : 'Buy ' + name + ' · $' + amount}
        </button>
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
