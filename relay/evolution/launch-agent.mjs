// Each observation becomes available only at the subsequent sampled open.
export function observe(bars, pool, i) {
  const prior = bars[i - 2],
    entry = bars[i - 1],
    exit = bars[i];
  return {
    id: pool + ':' + entry.t,
    at: exit.t,
    rising: entry.price > prior.price,
    net: (exit.price / entry.price) * 0.99 * 0.99 - 1,
  };
}
export function decide(rows, at, rising) {
  const seen = rows.filter((r) => r.at <= at && r.rising === rising && Number.isFinite(r.net));
  const mean = seen.reduce((sum, r) => sum + r.net, 0) / (seen.length || 1);
  return { count: seen.length, mean, enter: seen.length >= 3 && mean > 0 };
}
