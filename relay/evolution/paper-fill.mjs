import { freshPair } from './launch-window.mjs';

// The replay order is sized at the displayed close, filled at the next open.
// An expired position can only be closed at the final displayed price.
export function paperFill({ cash, units, sell, amount, bar, next, created, settings }) {
  const { slip, prio, tip } = settings;
  const px = next?.open ?? bar.price;
  if (
    ![cash, units, amount, bar.price, px, slip, prio, tip].every(Number.isFinite) ||
    amount <= 0 ||
    cash < 0 ||
    units < 0 ||
    bar.price <= 0 ||
    px <= 0 ||
    slip < 0 ||
    slip > 100 ||
    prio < 0 ||
    tip < 0
  )
    return { error: 'Invalid order' };
  if (!sell && (!next || !freshPair(created, bar.t * 1000))) return { error: 'Entry window closed' };
  if (next && next.t !== bar.t + 60) return { error: 'Missing next candle' };
  if (sell ? amount > 100 || units <= 0 : amount > cash)
    return { error: sell ? 'Check position size' : 'Insufficient SOL' };
  const gap = (px / bar.price - 1) * (sell ? -100 : 100);
  if (gap > slip + 1e-10) return { error: 'Price moved beyond your slippage limit' };
  const gross = sell ? ((units * amount) / 100) * px : amount;
  const fee = gross * 0.01 + tip + prio;
  if (gross <= fee) return { error: 'Fees exceed order size' };
  return {
    cash: sell ? cash + gross - fee : cash - amount,
    units: sell ? units * (1 - amount / 100) : units + (amount - fee) / px,
    delta: sell ? gross - fee : -amount,
    px,
    fee,
  };
}
