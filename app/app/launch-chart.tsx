import { useState } from 'react';
export type Bar = { t: number; price: number; open: number; high: number; low: number };
export const clock = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
export const pct = (v: number) => (v > 0 ? '+' : '') + (100 * v).toFixed(2) + '%';
export const price = (v: number) =>
  Number(v.toPrecision(5)).toFixed(12).replace(/0+$/, '').replace(/\.$/, '');
export default function LaunchChart({ bars, entries = [] }: { bars: Bar[]; entries?: number[] }) {
  const [hover, pick] = useState<number | null>(null);
  if (!bars.length) return null;
  const last = bars.at(-1),
    first = bars[0],
    step = 700 / Math.max(14, 1 + (last.t - first.t) / 60);
  const high = Math.max(...bars.map((b) => b.high)),
    low = Math.min(...bars.map((b) => b.low));
  const x = (t: number) => 15 + step * ((t - first.t) / 60 + 0.5);
  const y = (v: number) => 24 + 224 * ((high - v) / (high - low || 1));
  const selected = bars.find((b) => b.t === hover) ?? last;
  return (
    <div className="launch-chart">
      <div className="ohlc">
        <b>{clock(selected.t)} UTC</b> <span>O {price(selected.open)}</span>{' '}
        <span>H {price(selected.high)}</span> <span>L {price(selected.low)}</span>{' '}
        <span>C {price(selected.price)}</span>
      </div>
      <svg
        role="img"
        aria-label="One-minute SOL candles. Triangles mark simulated entries."
        viewBox="0 0 840 294"
        onPointerLeave={() => pick(null)}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const cursor = ((e.clientX - rect.left) * 840) / rect.width;
          pick(bars.reduce((a, b) => (Math.abs(x(a.t) - cursor) < Math.abs(x(b.t) - cursor) ? a : b)).t);
        }}
      >
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <path stroke="#ffffff18" strokeDasharray="4 5" d={'M0 ' + (24 + 56 * k) + 'h722'} />
            <text x="728" y={28 + 56 * k}>
              {price(high - ((high - low) * k) / 4)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const c = b.price >= b.open ? '#85ebce' : '#ff829c',
            w = Math.min(19, 0.66 * step);
          return (
            <g key={b.t}>
              <path d={'M' + x(b.t) + ' ' + y(b.high) + 'V' + y(b.low)} stroke={c} strokeWidth="1.6" />
              <rect
                x={x(b.t) - w / 2}
                y={Math.min(y(b.price), y(b.open))}
                width={w}
                height={Math.max(2, Math.abs(y(b.price) - y(b.open)))}
                rx="1"
                fill={c}
              />
              {entries.includes(b.t) && (
                <path fill="var(--accent)" d={'M' + x(b.t) + ' ' + (y(b.low) + 5) + 'l-5 8h10z'} />
              )}
              {i % Math.ceil(bars.length / 6) === 0 && (
                <text x={x(b.t)} y="284" textAnchor="middle">
                  {clock(b.t)}
                </text>
              )}
            </g>
          );
        })}
        <path
          d={'M' + x(selected.t) + ' 8V262M0 ' + y(selected.price) + 'H722'}
          stroke="var(--lit-edge)"
          strokeDasharray="4 4"
        />
      </svg>
    </div>
  );
}
