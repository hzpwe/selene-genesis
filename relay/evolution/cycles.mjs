// Exclude open lots and incomplete histories. Never count proceeds from a partial sale as a closed loss.
export function closedCycles(coin) {
  const events = [
    ...coin.buys.map((x) => ({ ...x, buy: true })),
    ...coin.sells.map((x) => ({ ...x, buy: false })),
  ].sort((a, b) => a.t - b.t);
  const out = [];
  let buys = [],
    sells = [],
    balance = 0,
    total = 0;
  for (const x of events) {
    if (!(Number.isFinite(x.t) && Number.isFinite(x.tok) && x.tok > 0 && Number.isFinite(x.sol) && x.sol > 0))
      return [];
    if (x.buy) {
      buys.push(x);
      balance += x.tok;
      total += x.tok;
      continue;
    }
    if (!buys.length) continue;
    sells.push(x);
    balance -= x.tok;
    if (balance > total * 1e-8) continue;
    if (Math.abs(balance) <= total * 1e-8 && x.t > buys[0].t) out.push({ mint: coin.mint, buys, sells });
    buys = [];
    sells = [];
    balance = total = 0;
  }
  return out;
}
