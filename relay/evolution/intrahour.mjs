import { decide } from './launch-agent.mjs';
import { freshPair } from './launch-window.mjs';

// Each signal is a separate, hypothetical comparison. Windows can overlap.
// Only closed and contiguous SOL candles are evidence. The signal candle
// is never the entry, and even a skipped move can teach the next decision.
export function review(scan, history = []) {
  const { source, bars } = scan;
  const rows = new Map();
  for (const r of history) {
    if (
      r &&
      typeof r.id === 'string' &&
      typeof r.rising === 'boolean' &&
      Number.isSafeInteger(r.at) &&
      [1, 5, 10].includes(r.minutes) &&
      Number.isFinite(r.net) &&
      r.net >= -1
    )
      rows.set(r.id, r);
  }
  const moves = [];
  for (let i = 0; i < bars.length; i++) {
    const current = bars[i],
      next = bars[i + 1];
    if (!freshPair(source.created, current.t * 1000) || current.t * 1000 > scan.now) continue;
    const rising = current.price > current.open;
    const windows = [1, 5, 10].filter(
      (minutes) => (current.t + 60 * minutes) * 1000 <= source.created + 3600000,
    );
    if (!windows.length) continue;
    const options = windows.map((minutes) => {
      const past = decide(
        [...rows.values()].filter((r) => r.minutes === minutes),
        current.t,
        rising,
      );
      return { ...past, minutes };
    });
    const best = options
      .slice()
      .sort((a, b) => Math.min(3,b.count) - Math.min(3,a.count) || b.mean - a.mean)[0];
    const move = { ...best, t: current.t, rising, net: null, options };
    for (const minutes of windows) {
      const exit = bars[i + minutes];
      if (
        !exit ||
        exit.t !== current.t + 60 * minutes ||
        exit.t * 1000 > scan.now ||
        !next ||
        !(next.open > 0 && exit.price > 0) ||
        !Number.isFinite(exit.price / next.open)
      )
        continue;
      const net = (exit.price / next.open) * 0.99 * 0.99 - 1;
      const id = source.pool + ':' + current.t + ':' + minutes;
      rows.set(id, { id, rising, at: exit.t, net, minutes });
      if (minutes === best.minutes) move.net = net;
    }
    moves.push(move);
  }
  return { moves, history: [...rows.values()].sort((a, b) => a.at - b.at).slice(-2000) };
}
