'use client';
import { useId, useState } from 'react';
import styles from './comparison.module.css';

export type Curves = { agent: number[]; baseline: number[] };
const percent = (n: number) => (n > 0 ? '+' : '') + (n * 100).toFixed(2) + '%';
const series = ['agent', 'baseline'] as const;
const colors = { agent: 'var(--accent)', baseline: '#cec5b4' };

export default function Comparison({ curves, day, scope }: { curves: Curves; day: number; scope: string }) {
  const id = useId().replace(/:/g, '');
  const [mark, pick] = useState<number | null>(null);
  const [asIndex, toggle] = useState(false);
  const n = curves.agent.length - 1;
  const index = Math.min(mark ?? n, n);
  const values = [...curves.agent, ...curves.baseline];
  const min = Math.min(...values),
    max = Math.max(...values);
  const margin = Math.max((max - min) * 0.09, 0.0001);
  const x = (i: number) => (i / n) * 1000;
  const y = (value: number) => (200 * (max + margin - value)) / (max - min + margin * 2);
  const path = (k: keyof Curves) =>
    curves[k].map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ' ' + y(v).toFixed(3)).join(' ');
  // The final sample is midnight following the UTC test day.
  const step = scope === 'meme' ? 20 : 4;
  const time = (i: number) =>
    i === n ? '24:00' : new Date(day + 86400000 - (n - i) * step * 60000).toISOString().slice(11, 16);
  const fmt = (v: number) => (asIndex ? ((1 + v) * 100).toFixed(2) : percent(v));
  return (
    <section className={styles.chart} aria-label="Strategy performance on the test period">
      <div className={styles.bar}>
        <strong>Equity comparison</strong>
        <div className={styles.key}>
          {series.map((k) => (
            <span key={k}>
              <i style={{ background: colors[k] }} />
              {k === 'agent' ? 'Agent' : 'Baseline'}{' '}
              <b style={{ color: colors[k] }}>{fmt(curves[k][index])}</b>
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => toggle(!asIndex)}
          aria-label="Use index starting at 100"
          aria-pressed={asIndex}
        >
          {asIndex ? 'Index 100' : 'Return %'} ⇄
        </button>
      </div>
      <div className={styles.plot}>
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id} x2="0" y2="1">
              <stop stopColor={colors.agent} stopOpacity=".29" />
              <stop offset="1" stopColor={colors.agent} stopOpacity=".01" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={'M0 ' + i * 50 + 'h1000 M' + i * 250 + ' 0v200'}
              stroke="#ffffff25"
              strokeDasharray="2 5"
            />
          ))}
          <path d={'M0 ' + y(0) + 'h1000'} stroke="#fff4" />
          <path d={path('agent') + ' L1000 200H0Z'} fill={'url(#' + id + ')'} />
          {series.map((k) => (
            <path
              key={k}
              d={path(k)}
              fill="none"
              stroke={colors[k]}
              strokeWidth={k === 'agent' ? 2.4 : 1.55}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {[0, 1, 2, 3, 4].map((i) => (
          <span className={styles.tick} style={{ top: i * 25 + '%' }} key={i}>
            {fmt(max + margin - ((max - min + 2 * margin) * i) / 4)}
          </span>
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <span className={styles.time} style={{ left: i * 25 + '%' }} key={i}>
            {time(Math.round((n * i) / 4))}
          </span>
        ))}
        <span className={styles.rule} style={{ left: x(index) / 10 + '%' }} />
        {series.map((k) => (
          <i
            key={k}
            className={styles.point}
            style={{ left: x(index) / 10 + '%', top: y(curves[k][index]) / 2 + '%', background: colors[k] }}
          />
        ))}
        <input
          type="range"
          min="0"
          max={n}
          value={index}
          aria-label="Inspect test time"
          aria-valuetext={
            time(index) +
            ' UTC. Agent ' +
            fmt(curves.agent[index]) +
            ', baseline ' +
            fmt(curves.baseline[index])
          }
          onChange={(e) => pick(+e.target.value)}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse') {
              const rect = e.currentTarget.getBoundingClientRect();
              pick(Math.round(n * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))));
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') pick(null);
          }}
          onBlur={() => pick(null)}
        />
      </div>
      <div className={styles.foot}>
        {new Date(day).toISOString().slice(0, 10)} · {time(index)} UTC{' '}
        <span>
          {step} min · {asIndex ? 'Start = 100' : 'Net return'}
        </span>
      </div>
    </section>
  );
}
