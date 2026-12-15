'use client';
// Live feed. New coins and graduations come from the CoinGecko WebSocket (through our relay, which keeps the key hidden),
// and so do the trades of every coin she follows, with the wallet and the block of each trade.
// pump.fun's own launch feed (PumpPortal, free) adds the creator, the Mayhem flag and the metadata link.
import { KOL } from './kol';

export type Trade = { t: number; w: string; buy: boolean; usd: number; tok: number; bn: number; pu: number };
export type Tok = {
  mint: string; sym: string; name: string; uri: string; dev: string; pool: string; amm: string | null; venue: string;
  born: number; mig: number | null; mayhem: boolean; custom: boolean; partial: boolean; // partial: we joined after its first seconds
  pu: number; // price in USD
  trades: Trade[]; bal: Map<string, number>; buyers: Set<string>; sellers: Set<string>; first: Map<string, number>;
  firstBn: number; devSold: number; kolBuys: string[]; kolSells: string[]; last: number; volUsd: number;
  social?: { x?: string; tg?: string; web?: string } | null;
  cv?: { mayhem: boolean; cashback: boolean; creator: string | null; flags: number[] } | null; // the bonding curve read on-chain
};

const SUPPLY = 1e9;
const RELAY = process.env.NEXT_PUBLIC_RELAY_URL || '';

const blank = (mint: string, now: number): Tok => ({ mint, sym: '?', name: '', uri: '', dev: '', pool: '', amm: null, venue: 'pump.fun', born: now, mig: null, mayhem: false, custom: false, partial: false, pu: 0,
  trades: [], bal: new Map(), buyers: new Set(), sellers: new Set(), first: new Map(), firstBn: 0, devSold: 0, kolBuys: [], kolSells: [], last: now, volUsd: 0 });

class Live {
  toks = new Map<string, Tok>();
  byPool = new Map<string, string>(); // pool -> mint
  info = new Map<string, { dev: string; mayhem: boolean; uri: string; sym: string; name: string; curve: string }>(); // from pump.fun's launch feed
  lastAt = new Map<string, number>(); liq = new Map<string, number>();
  relay: WebSocket | null = null; pump: WebSocket | null = null;
  up = false; pumpUp = false; born = 0; solUsd = 0; hasRelay = !!RELAY;
  following = new Set<string>(); keep = new Set<string>();
  verdict = new Map<string, { tone: 'ok' | 'bad' | 'wait'; text: string }>(); // what she decided about each coin, for the live feed

  start() {
    if (typeof window === 'undefined') return;
    if (!this.relay && RELAY) this.openRelay();
    if (!this.pump) this.openPump();
    this.reader ||= setInterval(() => { if (!document.hidden) this.readCurves(); }, 1500);
  }
  // Mayhem and cashback flags live on the bonding curve. The feed shows a coin only after this check has answered.
  reader: ReturnType<typeof setInterval> | null = null; reading = false;
  async readCurves() {
    const todo = [...this.toks.values()].filter(t => t.cv === undefined && t.trades.length && t.pool).slice(0, 80);
    if (!todo.length || this.reading) return;
    this.reading = true;
    try {
      const j = await fetch('/api/curve?p=' + todo.map(t => t.pool).join(','), { signal: AbortSignal.timeout(8000) }).then(r => r.json());
      for (const t of todo) { t.cv = j.curves?.[t.pool] ?? null; if (t.cv?.creator && !t.dev) t.dev = t.cv.creator; if (t.cv?.mayhem) { t.mayhem = true; if (!this.keep.has(t.mint)) this.drop(t.mint); } }
    } catch { for (const t of todo) t.cv = null; } // an unanswered check must not hide the market
    this.reading = false;
  }
  openRelay() {
    const ws = new WebSocket(RELAY); this.relay = ws;
    ws.onopen = () => { this.up = true; if (this.following.size) ws.send(JSON.stringify({ follow: [...this.following] })); };
    ws.onmessage = e => { try { this.onRelay(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => { this.up = false; this.relay = null; setTimeout(() => this.start(), 3000); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  openPump() {
    const ws = new WebSocket('wss://pumpportal.fun/api/data'); this.pump = ws;
    ws.onopen = () => { this.pumpUp = true; ws.send(JSON.stringify({ method: 'subscribeNewToken' })); };
    ws.onmessage = e => { try { this.onPump(JSON.parse(e.data)); } catch {} };
    ws.onclose = () => { this.pumpUp = false; this.pump = null; setTimeout(() => this.start(), 5000); };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }
  follow(pools: string[]) { const add = pools.filter(p => p && !this.following.has(p)); if (!add.length) return; add.forEach(p => this.following.add(p)); if (this.up) this.relay!.send(JSON.stringify({ follow: add })); }
  unfollow(pools: string[]) { const rm = pools.filter(p => this.following.has(p)); if (!rm.length) return; rm.forEach(p => this.following.delete(p)); if (this.up) this.relay!.send(JSON.stringify({ unfollow: rm })); }

  // pump.fun launch feed: creator, Mayhem flag, metadata
  onPump(j: any) {
    if (j?.txType !== 'create' || j.pool !== 'pump') return;
    this.born++;
    this.info.set(j.mint, { dev: j.traderPublicKey, mayhem: !!j.is_mayhem_mode, uri: j.uri || '', sym: j.symbol || '?', name: j.name || '', curve: j.bondingCurveKey });
    if (this.info.size > 5000) this.info.delete(this.info.keys().next().value!);
    const t = this.toks.get(j.mint); if (t) this.enrich(t);
  }
  enrich(t: Tok) { const i = this.info.get(t.mint); if (!i) return; t.dev = i.dev || t.dev; t.mayhem = i.mayhem; t.uri = i.uri; if (t.sym === '?') t.sym = i.sym.slice(0, 14); if (!t.name) t.name = i.name; if (t.mayhem) this.drop(t.mint); }
  add(mint: string, pool: string, born: number, sym?: string, name?: string) {
    let t = this.toks.get(mint);
    if (!t) { t = blank(mint, Date.now()); t.born = born; t.partial = Date.now() - born > 20000; t.pool = pool; t.sym = (sym || '?').slice(0, 14); t.name = name || ''; this.toks.set(mint, t); }
    this.byPool.set(pool, mint); this.enrich(t); if (!this.toks.has(mint)) return null;
    // Coins we learn about late (replayed by the relay) are followed only if they are still in their first 90 seconds
    if (Date.now() - born > 90000 && !this.keep.has(mint)) { this.drop(mint); return null; }
    this.follow([pool]); return t;
  }
  drop(mint: string) { const t = this.toks.get(mint); if (!t) return; this.unfollow([t.pool, t.amm || ''].filter(Boolean)); this.toks.delete(mint); this.verdict.delete(mint); this.lastAt.delete(mint); for(const pool of [t.pool,t.amm])if(pool){this.byPool.delete(pool);this.liq.delete(pool)} }

  onRelay(j: any) {
    if (j.k === 'hello') { for (const e of j.recent || []) this.onToken(e); return; }
    if (j.k === 'token') return this.onToken(j);
    if (j.k === 'trade') return this.onTrade(j);
  }
  // CoinGecko launchpad events: only pump.fun coins (their mint ends in "pump"), 10 min after launch, 20 min after graduation
  onToken(e: any) {
    if (!e.mint || !/pump$/.test(e.mint)) return;
    const now = Date.now();
    if (e.ty === 'launchpad_new') { if (now - e.t > 10 * 60000) return; this.add(e.mint, e.pool, e.t, e.sym, e.name); return; }
    if (e.ty === 'launchpad_graduated') {
      if (now - e.t > 20 * 60000) return;
      const t = this.toks.get(e.mint) || this.add(e.mint, e.from || e.pool, e.t - 60000, e.sym, e.name); if (!t) return;
      t.mig = e.t; t.amm = e.pool; t.venue = 'PumpSwap'; this.byPool.set(e.pool, e.mint); this.follow([e.pool]);
    }
  }
  onTrade(x: any) {
    const mint = this.byPool.get(x.pool); if (mint) this.lastAt.set(mint, Date.now());
    const t = mint && this.toks.get(mint); if (!t || !x.w) return;
    const now = Date.now(), usd = +x.usd || 0, tok = +x.to || 0, bn = +x.bn || 0;
    if (Number.isFinite(+x.pu) && +x.pu>0) t.pu = +x.pu; else return;
    if (bn && (!t.firstBn || bn < t.firstBn)) t.firstBn = bn;
    if (!t.dev && t.trades.length === 0 && x.buy) t.dev = x.w; // without the launch feed, the first buy is the creator's
    // A coin quoted in something other than SOL (tokenized stock, metal, BTC): the quote amount doesn't match SOL
    if (x.toq && usd > 5 && this.solUsd) { const r = usd / (x.toq * this.solUsd); if (r < .5 || r > 2) t.custom = true; }
    t.bal.set(x.w, Math.max(0, (t.bal.get(x.w) || 0) + (x.buy ? tok : -tok)));
    if (!t.first.has(x.w)) t.first.set(x.w, now);
    (x.buy ? t.buyers : t.sellers).add(x.w); t.volUsd += usd; t.last = now;
    if (x.w === t.dev && !x.buy) t.devSold += usd;
    if (KOL.has(x.w)) (x.buy ? t.kolBuys : t.kolSells).push(x.w);
    t.trades.push({ t: now, w: x.w, buy: !!x.buy, usd, tok, bn, pu: +x.pu || t.pu }); if (t.trades.length > 800) t.trades.splice(0, 200);
  }
  // Forget coins past their window (unless she holds or watches them)
  // Forget coins past their window, and dead ones early so the stream stays on the coins that matter
  gc() {
    const now = Date.now();
    for (const t of [...this.toks.values()]) {
      if (this.keep.has(t.mint)) continue;
      const lim = t.mig ? t.mig + 20 * 60000 : t.born + (progress(t, this.solUsd) >= .5 ? 30 : 10) * 60000, age = now - (t.mig || t.born);
      const dead = (age > 60000 && (t.trades.length < 5 || t.buyers.size < 4)) || (age > 45000 && now - t.last > 45000);
      if (now > lim || dead) this.drop(t.mint);
    }
  }
}

// How far a coin is along the pump.fun bonding curve (0..1): real SOL in the curve over the ~85 SOL that completes it
export function progress(t: Tok, solUsd: number) { if (t.mig) return 1; const mcSol = solUsd ? t.pu * SUPPLY / solUsd : 0; return Math.max(0, Math.min(1, (Math.sqrt(mcSol * 32.19) - 30) / 85)); }

export const live = new Live();
if (typeof window !== 'undefined') (window as any).__selene_live = live;

// ── Analysis ───────────────────────────────────────────────
const win = (t: Tok, ms: number) => { const from = Date.now() - ms; let i = t.trades.length; while (i > 0 && t.trades[i - 1].t >= from) i--; return t.trades.slice(i); };
export function stats(t: Tok) {
  const now = Date.now(), ageS = (now - (t.mig || t.born)) / 1000, m1 = win(t, 60000), s30 = win(t, 30000);
  const b1 = m1.filter(x => x.buy), s1 = m1.filter(x => !x.buy);
  const wallets = new Set(t.trades.map(x => x.w)).size, both = [...t.buyers].filter(w => t.sellers.has(w)).length;
  const holders = [...t.bal.entries()].filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1]);
  const pct = (b: number) => b / SUPPLY * 100;
  const top10 = holders.slice(0, 10).reduce((a, [, b]) => a + pct(b), 0);
  const devPct = pct(t.bal.get(t.dev) || 0);
  // Bundle: different wallets buying in the launch block. Snipers: buyers of the first two blocks after it.
  const launch = t.partial ? [] : t.trades.filter(x => x.buy && x.w !== t.dev && t.firstBn && x.bn === t.firstBn);
  const bset = new Set(launch.map(x => x.w)), bundle = bset.size, bundlePct = [...bset].reduce((a, w) => a + pct(t.bal.get(w) || 0), 0);
  const snipers = new Set(t.partial ? [] : t.trades.filter(x => x.buy && x.w !== t.dev && t.firstBn && x.bn > 0 && x.bn <= t.firstBn + 2).map(x => x.w));
  const sniperPct = [...snipers].reduce((a, w) => a + pct(t.bal.get(w) || 0), 0);
  // Bundlers: 3+ different wallets buying in the same block during the launch (its first ~20 blocks, about 8 seconds), a sign of one person splitting a buy.
  // Later, many real people land in the same block on any busy coin, so those blocks don't count. Unknown if we joined late.
  const slot = new Map<number, Set<string>>(); if (!t.partial && t.firstBn) for (const x of t.trades) if (x.buy && x.bn && x.bn <= t.firstBn + 20 && x.w !== t.dev) { if (!slot.has(x.bn)) slot.set(x.bn, new Set()); slot.get(x.bn)!.add(x.w); }
  const bundlers = new Set<string>(); slot.forEach(ws => { if (ws.size >= 3) ws.forEach(w => bundlers.add(w)); });
  const bundledPct = [...bundlers].reduce((a, w) => a + pct(t.bal.get(w) || 0), 0);
  const vol = m1.reduce((a, x) => a + x.usd, 0), flow = vol ? b1.reduce((a, x) => a + x.usd, 0) / vol : .5;
  return { ageS, b1: b1.length, s1: s1.length, buyers1: new Set(b1.map(x => x.w)).size, act30: s30.length, wallets, trades: t.trades.length, organic: t.trades.length ? wallets / t.trades.length : 1, wash: wallets ? both / wallets : 0,
    top10, devPct, snipers: snipers.size, sniperPct, bundle, bundlePct, bundlers: bundlers.size, bundledPct, flow, holders: holders.length, vol1: vol };
}

// A pair-shaped view of a live coin, so the watch and the entry logic run on it every 2 seconds
export function pairOf(t: Tok, solUsd: number) {
  const s = stats(t), mcap = t.pu * SUPPLY, mcSol = solUsd ? mcap / solUsd : 0;
  // pump.fun curve: virtual SOL = sqrt(mcap in SOL × 32.19); real liquidity is what sits above the 30 virtual SOL
  const est = t.mig ? mcap * .15 : Math.max(0, Math.sqrt(mcSol * 32.19) - 30) * 2 * solUsd;
  const liq = live.liq.get(t.amm || t.pool) || est;
  const checks = [
    { k: 'Real traders', ok: s.trades < 12 ? null : s.organic >= .25 && s.wash <= .8, v: `${s.wallets} wallets / ${s.trades} trades, ${Math.round(s.wash * 100)}% both buy and sell` },
    // A developer who sold out early and holds almost nothing is common and harmless; one who sells while still holding a lot is dumping
    { k: 'Developer not selling', ok: !(t.devSold > 0 && s.devPct > 3), v: t.devSold ? (s.devPct > 3 ? `dumping, still holds ${s.devPct.toFixed(1)}%` : `exited (sold $${Math.round(t.devSold)})`) : `holds ${s.devPct.toFixed(1)}%` },
    { k: 'Developer share', ok: s.devPct <= 10, v: `${s.devPct.toFixed(1)}%` },
    { k: 'Not a ghost', ok: s.ageS < 20 ? null : s.act30 > 0, v: `${s.act30} trades in 30 s` },
    { k: 'No bundle', ok: t.partial ? null : s.bundlePct <= 20, v: s.bundle ? `${s.bundle} launch-block wallets hold ${s.bundlePct.toFixed(0)}%` : 'clean launch' },
    { k: 'Snipers', ok: t.partial ? null : s.sniperPct <= 20, v: `${s.snipers} wallets hold ${s.sniperPct.toFixed(0)}%` },
    { k: 'Bundlers', ok: t.partial ? null : s.bundledPct <= 50, v: t.partial ? 'joined after launch' : `${s.bundlers} launch bundlers hold ${s.bundledPct.toFixed(0)}%` },
    { k: 'Top 10', ok: s.ageS < 30 ? null : s.top10 <= 30, v: `${s.top10.toFixed(0)}%` },
    { k: 'Socials', ok: t.social === undefined ? null : !!(t.social && (t.social.x || t.social.tg || t.social.web)), v: t.social ? [t.social.x && 'X', t.social.tg && 'Telegram', t.social.web && 'site'].filter(Boolean).join(', ') || 'none' : 'checking' },
    { k: 'Rights', ok: true, v: 'pump.fun: mint and freeze off' },
  ];
  const fails = checks.filter(c => c.ok === false && c.k !== 'Socials');
  const score = Math.max(0, Math.min(100, Math.round(50 + (s.buyers1 - 8) * 1.5 + (s.flow - .5) * 40 - fails.length * 12 - (s.bundledPct > 20 ? 6 : 0) + (t.social?.x ? 5 : 0) + t.kolBuys.length * 8)));
  return {
    pool: t.amm || t.pool, mint: t.mint, sym: t.sym, name: t.name, live: true, venue: t.venue, custom: t.custom, cashback: !!t.cv?.cashback, created: new Date(t.born).toISOString(),
    ageMin: (Date.now() - (t.mig || t.born)) / 60000, sinceMig: t.mig ? (Date.now() - t.mig) / 60000 : null,
    priceUsd: t.pu, mcap, fdv: mcap, liq, b5: s.b1, s5: s.s1, buyers5: s.buyers1, v5: t.volUsd, b1: s.b1, s1: s.s1, buyers1: s.buyers1, tx1: s.b1 + s.s1,
    pass: fails.length === 0, why: fails[0] ? `${fails[0].k.toLowerCase()}: ${fails[0].v}` : 'passed the checks', score, checks,
    info: { mint: t.mint, dev: s.devPct, devAddr: t.dev },
    sig: { organic: s.trades >= 12 ? { ratio: s.organic, wash: s.wash, wallets: s.wallets, trades: s.trades } : null, bundle: { bundled: s.bundlePct > 20, wallets: s.bundle }, dev: { sells: t.devSold > 0 && s.devPct > 3 ? 1 : 0, exited: t.devSold > 0 && s.devPct <= 3 }, flow5: s.flow,
      whale: t.kolBuys.length || t.kolSells.length ? { wallets: new Set(t.kolBuys).size, buys: t.kolBuys.length, sells: t.kolSells.length, sellUsd: 0, buyUsd: 0 } : null },
    st: s, kol: t.kolBuys.length, social: t.social,
  };
}
