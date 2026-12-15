// One pass of SELENE's live evolution: find coins, record candles, trade the champion, learn, evolve.
// node relay/evolve.mjs   (SELENE_API points at a deployed site, whose server holds the CoinGecko key)
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { begin, clean, evolve, forward, fresh, record, split, TAPE_MINUTES } from './evolution/darwin.mjs';

const site = process.env.SELENE_API || 'http://localhost:3000';
const dir = '.selene/', budget = 30, newcomers = 6, keep = 320;
const load = async (name, other) => { try { return JSON.parse(await readFile(dir + name, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return other; throw e; } };
async function save(name, text) { await mkdir(dir, { recursive: true }); await writeFile(dir + name + '.tmp', text); await rename(dir + name + '.tmp', dir + name); }
async function get(path) {
  const r = await fetch(new URL(path, site), { signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw Object.assign(Error('HTTP ' + r.status), { status: r.status });
  return r.json();
}
const four = (x) => Number(x.toPrecision(5));

let state = await load('evolution.json', fresh()), tapes = (await load('tapes.json', [])).map((t) => ({ ...t, bars: clean(t.bars) }));
const started = Date.now(), known = new Set(tapes.map((t) => t.pool));
if (!state.champion) state.champion = begin(started); // she trades the starting style until a generation beats it
let found = [];
try { found = (await get('/api/genesis/alive')).coins; } catch (e) { console.error('Scan failed:', e.message); }
for (const c of found.filter((c) => !known.has(c.pool) && c.ticket && started - c.created >= 60000).slice(0, newcomers))
  tapes.push({ pool: c.pool, name: c.name, mint: c.mint, created: c.created, seen: started, cap: c.cap, ticket: c.ticket, polled: 0, done: false, bars: [] });

const held = new Set(state.account.open.map((p) => p.pool)), age = (t) => (started - t.created) / 60000;
// A coin nobody has traded for six minutes is read once more at the end. The answer always holds its whole history.
const quiet = (t) => t.polled > 0 && !held.has(t.pool) && age(t) < TAPE_MINUTES + 1 && age(t) > 8 && t.polled - (t.bars.at(-1)?.[0] * 1000 || t.created) > 360000;
const queue = tapes.filter((t) => !t.done && !quiet(t)).sort((a, b) =>
  held.has(b.pool) - held.has(a.pool) || (age(b) >= TAPE_MINUTES + 1) - (age(a) >= TAPE_MINUTES + 1) || a.polled - b.polled).slice(0, budget);
let read = 0, failed = 0;
async function worker() {
  for (let t; (t = queue.shift());) {
    try {
      const d = await get('/api/genesis/first-hour?follow=' + encodeURIComponent(t.ticket));
      Object.assign(t, record(t, d), { polled: Date.now() }); read++;
    } catch (e) {
      failed++;
      if (e.status === 410 || age(t) > 58) t.done = true; // the first hour is over, keep what was recorded
      else t.polled = Date.now();
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
if (!read) { console.error('Nothing could be read. State kept. Found ' + found.length + ', failed ' + failed); process.exit(1); }
for (const t of tapes) if (t.done) delete t.ticket;
// Only real pump.fun launches count. Coins that died within minutes stay: leaving them out would flatter every genome.
// With fewer than three traded minutes no order could have been filled at all.
tapes = tapes.filter((t) => t.mint.endsWith('pump'));
tapes = tapes.filter((t) => !t.done || t.bars.length > 2 || held.has(t.pool));
const done = tapes.filter((t) => t.done);
if (done.length > keep) { const old = new Set(done.sort((a, b) => a.created - b.created).slice(0, done.length - keep).map((t) => t.pool)); tapes = tapes.filter((t) => !old.has(t.pool) || held.has(t.pool)); }

const now = Date.now();
state = forward(state, tapes, now);
const learned = new Set(state.seenCoins ?? []), ready = split(tapes), all = [...ready.train, ...ready.check];
const added = all.filter((t) => !learned.has(t.pool)).length;
if (added >= 4) {
  const rounds = state.generation ? 1 : 6; // the first population needs a few rounds to settle
  for (let i = 0; i < rounds; i++) state = evolve(state, tapes, now);
  if (state.generation) { state.studied += added; state.seenCoins = all.map((t) => t.pool); }
}
state.checked = now;
state.watching = tapes.filter((t) => !t.done).sort((a, b) => b.created - a.created).slice(0, 40).map((t) => ({ name: t.name, pool: t.pool, created: t.created, move: t.bars.length ? four(t.bars.at(-1)[4] / t.bars[0][1] - 1) : null }));
state.ready = all.length;
await save('tapes.json', '[\n' + tapes.map((t) => JSON.stringify(t)).join(',\n') + '\n]\n');
await save('evolution.json', JSON.stringify(state) + '\n');
console.log(JSON.stringify({ found: found.length, read, failed, recording: tapes.length - done.length, ready: all.length, generation: state.generation, champion: state.champion?.id, mode: state.champion?.mode, xp: state.xp, level: state.level, equity: state.account.equity, trades: state.account.trades, open: state.account.open.length, ms: Date.now() - started }));
