import { genome, offspring, seeded } from './core.mjs';
// Existing wallet style API provides approximate observations, not verified fills.
// Missing or insufficient evidence leaves the corresponding gene at its default.
export function walletPrior(profile, minutesPerBar = 1) {
  const n = Number.isSafeInteger(profile?.closed) && profile.closed > 0 ? profile.closed : 0;
  const base = genome(),
    observed = {};
  if (profile?.ok === true && n >= 20) {
    const hold = profile.holdMin?.med,
      win = profile.winX?.firstSellX,
      loss = profile.loseX?.med;
    if (Number.isFinite(hold) && hold > 0) observed.maxHold = (hold * 60) / minutesPerBar;
    if (Number.isFinite(win) && win > 1) observed.take = win - 1;
    if (Number.isFinite(loss) && loss > 0 && loss < 1) observed.stop = 1 - loss;
  }
  const confidence = Math.min(0.7, Math.max(0, n) / 100);
  const bounded = genome({ ...base, ...observed });
  const prior = genome(
    Object.fromEntries(Object.keys(base).map((k) => [k, base[k] + confidence * (bounded[k] - base[k])])),
  );
  return {
    genome: prior,
    observations: n,
    confidence: profile?.ok === true && n >= 20 ? confidence : 0,
    observed: Object.keys(observed),
    source: 'approximate-wallet-style',
  };
}
export function initialPopulation(profile, { size = 32, seed = 1, minutesPerBar = 1 } = {}) {
  if (!Number.isInteger(size) || size < 2 || size > 256) throw new Error('Invalid size');
  const prior = walletPrior(profile, minutesPerBar),
    rng = seeded(seed),
    base = genome(),
    population = [base, prior.genome];
  if (size >= 3) population.push(genome({ minFlow: 0.5 }));
  while (population.length < size) population.push(offspring(base, prior.genome, rng, 0.8));
  return { prior, population };
}
