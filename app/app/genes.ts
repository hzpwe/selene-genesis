import { GENES } from '@/relay/evolution/darwin.mjs';
export type Gene = keyof typeof GENES;
export type GeneSet = Record<Gene, number>;
const min = (v: number) => v.toFixed(v < 10 ? 1 : 0) + ' min', pct = (v: number) => Math.round(v * 100) + '%';
// How a gene reads to a trader.
export const GENE: Record<Gene, { name: string; show: (v: number) => string; about: string }> = {
  minAge: { name: 'Earliest entry', show: min, about: 'She waits this long after launch before buying.' },
  maxAge: { name: 'Latest entry', show: min, about: 'After this age the coin is too old for her.' },
  momentum: { name: 'Least move', show: (v) => (v < 0 ? '−' : '+') + pct(Math.abs(v)), about: 'The price must have moved at least this much in three minutes.' },
  heat: { name: 'Most move', show: (v) => '+' + pct(v), about: 'Above this three minute move she calls it chasing and stays out.' },
  pressure: { name: 'Buyer control', show: pct, about: 'How close to their highs the last candles must finish.' },
  surge: { name: 'Volume surge', show: (v) => '×' + v.toFixed(1), about: 'Last minute volume compared with the minutes before.' },
  depth: { name: 'Deepest dip', show: (v) => '−' + pct(v), about: 'The furthest below its high a coin may be when she buys.' },
  volume: { name: 'Least volume', show: (v) => v.toFixed(v < 10 ? 1 : 0) + ' SOL', about: 'SOL that must change hands in the last minute.' },
  stop: { name: 'Stop loss', show: (v) => '−' + pct(v), about: 'She leaves when the price falls this far below her entry.' },
  take: { name: 'Take profit', show: (v) => '+' + pct(v), about: 'Her first target.' },
  part: { name: 'Sold at target', show: pct, about: 'The share she sells at the first target. The rest rides.' },
  trail: { name: 'Trailing stop', show: (v) => '−' + pct(v), about: 'How far the rest may fall from its best price.' },
  hold: { name: 'Longest hold', show: min, about: 'She leaves after this long, whatever happens.' },
};
