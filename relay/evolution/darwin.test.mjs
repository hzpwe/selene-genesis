import test from 'node:test';
import assert from 'node:assert/strict';
import { COST, EXAM, GENES, LEVELS, ORIGIN, XP, begin, clean, progress, promote, record, names, random, repair, signal, trade, play, diagnose, correct, census, evolve, forward, fresh, split, fitness, features } from './darwin.mjs';

const T = 1797000000; // seconds, a whole minute
const base = { minAge: 1, maxAge: 18, momentum: -0.3, heat: 5, pressure: 0.2, surge: 0.2, depth: 0.8, volume: 1, stop: 0.2, take: 0.5, part: 1, trail: 0.2, hold: 10 };
const tape = (rows, extra = {}) => ({ pool: 'P', name: 'COIN', created: T * 1000, seen: T * 1000, done: true, bars: rows.map((r, i) => [T + 60 * (i + 1), ...r]), ...extra });
const flat = [1, 1.02, 0.98, 1.01, 10];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);

test('entry is the next open and both sides pay fees and slippage', () => {
  const r = trade(base, tape([flat, flat, [1, 1.6, 0.99, 1.5, 10], flat]), 1);
  assert.equal(r.reason, 'target');
  close(r.net, 1.5 * (1 - COST) ** 2 - 1);
});
test('a candle that touches both levels counts as a stop, filled below it', () => {
  const r = trade(base, tape([flat, flat, [1, 1.9, 0.6, 1.5, 10], flat]), 1);
  assert.equal(r.reason, 'stop');
  close(r.net, (0.8 - 0.25 * 0.2) * (1 - COST) ** 2 - 1);
});
test('the ladder sells a part at the target and trails the rest', () => {
  const g = { ...base, part: 0.5 };
  const r = trade(g, tape([flat, flat, [1, 2, 0.99, 1.9, 10], [1.9, 1.95, 1.5, 1.5, 10], flat]), 1);
  assert.equal(r.reason, 'trail');
  close(r.net, (0.5 * 1.5 + 0.5 * (1.6 - 0.25 * 0.1)) * (1 - COST) ** 2 - 1);
});
test('an unfinished coin stays open and a dead one is sold with a penalty', () => {
  const rows = [flat, flat, [1, 1.1, 0.95, 1, 10]];
  assert.equal(trade(base, tape(rows, { done: false }), 1).status, 'open');
  const r = trade(base, tape(rows), 1);
  assert.equal(r.reason, 'dead');
  close(r.net, 0.9 * (1 - COST) ** 2 - 1);
});
test('signals never depend on later candles', () => {
  const rng = random(5), rows = [];
  let p = 1;
  for (let i = 0; i < 30; i++) { const o = p; p *= 0.85 + rng() * 0.34; rows.push([o, Math.max(o, p) * 1.05, Math.min(o, p) * 0.95, p, 5 + rng() * 50]); }
  const whole = tape(rows), g = repair({ ...base, momentum: 0.05, pressure: 0.5, minAge: 3 }), i = signal(g, whole);
  assert.ok(i > 0);
  const cut = tape(rows.slice(0, i + 1), { done: false });
  assert.equal(signal(g, cut), i);
  assert.deepEqual(features(cut, i), features(whole, i));
  assert.equal(signal(g, tape(rows.slice(0, i), { done: false })), -1);
});
test('mistakes are named and change only the genes they argue against', () => {
  const gave = diagnose({ ...base, take: 2 }, tape([flat, flat, [1, 1.6, 1, 1.5, 10], [1.5, 1.5, 0.7, 0.7, 10], flat]));
  assert.equal(gave.kind, 'giveback');
  const shaken = diagnose(base, tape([flat, flat, [1, 1.05, 0.75, 0.9, 10], [0.9, 2, 0.9, 2, 10], flat]));
  assert.equal(shaken.kind, 'shakeout');
  const g = repair(base), next = correct(g, { kind: 'shakeout' }, 0.3, random(1));
  assert.ok(next.stop > g.stop);
  for (const k of names) if (k !== 'stop') assert.equal(next[k], g[k]);
});

// A market with a rule to find: coins with strong closes and rising volume run, the others bleed.
function market(n, seed) {
  const rng = random(seed);
  return Array.from({ length: n }, (_, c) => {
    const good = rng() < 0.4, rows = [];
    let p = 1;
    for (let i = 0; i < 30; i++) {
      const o = p, up = i < 4 ? (good ? 1.06 : rng() < 0.5 ? 1.06 : 0.97) : i < 12 ? (good ? 1.1 : 0.93) : 0.97;
      p *= up * (0.97 + rng() * 0.06);
      rows.push([o, Math.max(o, p) * 1.01, Math.min(o, p) * 0.99, p, (good ? 40 : 12) * (0.7 + rng() * 0.6)]);
    }
    const at = T + c * 120;
    return { pool: 'P' + seed + '-' + c, name: 'C' + c, created: at * 1000, seen: at * 1000 + 60000, done: true, bars: rows.map((r, i) => [at + 60 * (i + 1), ...r]) };
  });
}
test('evolution finds the rule, beats a random genome on unseen coins and records where genomes came from', () => {
  const seenCoins = market(80, 1), unseen = market(120, 2);
  let s = { ...fresh(), champion: begin(1) };
  for (let i = 0; i < 12; i++) s = evolve(s, seenCoins, T * 1000 + i);
  assert.equal(s.generation, 12);
  assert.equal(s.population.length <= 64, true);
  const rng = random(9), wild = Array.from({ length: 60 }, () => fitness(repair(Object.fromEntries(names.map((k) => { const [a, b] = GENES[k]; return [k, a + rng() * (b - a)]; }))), unseen).mean);
  const average = wild.reduce((a, b) => a + b, 0) / wild.length;
  const champion = fitness(s.champion.genes, unseen);
  assert.ok(champion.mean > average + 0.05 && champion.mean > 0, champion.mean + ' vs ' + average);
  assert.ok(s.lessons.length > 0 && s.lessons.every((l) => ['kept', 'rejected', 'failed-check'].includes(l.verdict)));
  const ids = new Set(s.lineage.slice(0, -1).flatMap((g) => g.survivors.map((x) => x.id)));
  assert.ok(s.lineage.at(-1).survivors.some((x) => ids.has(x.id) || x.parents.some((p) => ids.has(p))));
});
test('newest coins are kept for the check and never choose parents', () => {
  const { train, check } = split(market(50, 3));
  assert.equal(train.length, 35);
  assert.ok(Math.max(...train.map((t) => t.created)) < Math.min(...check.map((t) => t.created)));
});
test('the account trades only after the champion was chosen, once per coin, and settles once', () => {
  const coins = market(30, 4), since = coins[14].created;
  let s = { ...fresh(), champion: { id: 'x', genes: repair(base), since, mode: 'full' } };
  s = forward(s, coins, Date.now());
  for (const p of [...s.account.open, ...s.account.closed]) assert.ok(p.signal * 1000 >= since);
  const { trades, equity } = s.account;
  assert.ok(trades > 0);
  const again = forward(s, coins, Date.now());
  assert.equal(again.account.trades, trades);
  assert.equal(again.account.equity, equity);
  assert.ok(Math.abs(equity - 10 - s.account.closed.reduce((a, p) => a + p.pnl, 0)) < 0.001);
});
test('a champion in trouble keeps trading with a fifth of the size', () => {
  const coins = market(20, 6), make = (mode) => forward({ ...fresh(), champion: { id: 'x', genes: repair(base), since: 0, mode } }, coins.slice(0, 1), Date.now()).account;
  const all = (a) => [...a.closed, ...a.open][0];
  if (all(make('full'))) close(all(make('probe')).size * 5, all(make('full')).size);
  assert.ok(Array.isArray(census(repair(base), coins)));
  assert.equal(play(repair({ ...base, volume: 200 }), coins[0]), null);
});

test('absurd prices from thin pools are repaired or dropped before anyone trades them', () => {
  const t = T + 60;
  const bars = clean([[t, 1e-12, 1, 1e-12, 1, 5], [t + 60, 1, 900, 0.9, 1.1, 5], [t + 120, 1e-9, 1.2, 1e-9, 1.15, 5], [t + 180, 1.15, 1.2, 0.1, 0.12, 5]]);
  assert.equal(bars.length, 3);
  close(bars[0][2], 1.1 * 2.5);
  assert.equal(bars[1][1], 1.1);
  assert.equal(bars[2][4], 0.12); // a real collapse stays
  assert.deepEqual(clean(bars), bars);
  const tape = record({ created: T * 1000, bars: [] }, { now: (T + 130) * 1000, bars: [60, 120, 180].map((s) => ({ t: T + s, open: 1, high: 1.1, low: 0.9, price: 1, volume: 3 })) });
  assert.equal(tape.bars.length, 2);
  assert.equal(tape.done, false);
});

test('she starts as the measured trader and evolution has to beat that style', () => {
  const coins = market(80, 11), start = begin(1);
  assert.deepEqual(start.genes, repair(ORIGIN.genes));
  let s = { ...fresh(), champion: start };
  for (let i = 0; i < 8; i++) s = evolve(s, coins, T * 1000 + i);
  assert.notEqual(s.champion.id, 'origin');
  assert.ok(s.versus.champion.mean > s.versus.trader.mean);
  assert.equal(s.versus.coins, 80);
});
test('a level needs both experience and twenty trades that end in profit', () => {
  const closed = (n, net) => Array.from({ length: n }, () => ({ net })), at = (xp, rows) => promote({ ...fresh(), xp, account: { ...fresh().account, closed: rows } });
  assert.equal(at(LEVELS[1], closed(EXAM, -0.01)).level, 1);
  assert.equal(at(LEVELS[1], closed(EXAM - 1, 0.1)).level, 1);
  assert.equal(at(LEVELS[1] - 1, closed(EXAM, 0.1)).level, 1);
  assert.equal(at(LEVELS[1], closed(EXAM, 0.1)).level, 2);
  assert.equal(at(LEVELS[3], closed(EXAM, 0.1)).level, 4);
  assert.equal(progress(fresh()).done, 0);
  const coins = market(12, 4), s = forward({ ...fresh(), champion: { id: 'x', genes: repair(base), since: 0, mode: 'full' } }, coins, Date.now());
  assert.equal(s.xp, s.account.trades * XP.trade + s.account.wins * XP.win);
});
test('nobody becomes champion without trades on the newest coins', () => {
  const coins = market(60, 21), { check } = split(coins);
  // The newest coins die at once, so no order can be filled there.
  for (const t of check) t.bars = t.bars.slice(0, 3).map((b) => [...b.slice(0, 5), 0.1]);
  let s = { ...fresh(), champion: begin(1) };
  for (let i = 0; i < 5; i++) s = evolve(s, coins, T * 1000 + i);
  assert.equal(s.champion.id, 'origin');
});
