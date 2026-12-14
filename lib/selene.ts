// Core: shared checks for every pair and signals from trades and candles.
import type { Pool, Info, Trade, Candle } from './coingecko';

export type Check = { k: string; ok: boolean | null; v: string };
export type Sig = {
  whale: { buys: number; wallets: number; sells: number; buyUsd: number; sellUsd: number } | null;
  dev: { sells: number; usd: number } | null;
  flow5: number | null; // share of buys in dollars over 5 minutes, 0..1
  bundle: { maxSame: number; early: number; bundled: boolean } | null;
  organic?: { trades: number; wallets: number; ratio: number; wash: number } | null; // different wallets per trade and the share of wallets that both buy and sell // a batch of wallets buying in the same second at launch
  c: { green5: number; volX: number; up5: number; fromHigh: number } | null;
};
export type Verdict = Pool & { info: Info; sig: Sig; hot: boolean; ghost: boolean; clone: boolean; checks: Check[]; pass: boolean; why: string; score: number };

const MAJORS = new Set(['SOL', 'WSOL', 'USDC', 'USDT', 'WBTC', 'CBBTC', 'WETH', 'JUP', 'JITOSOL', 'MSOL', 'BSOL', 'USD1', 'PYUSD', 'EURC', 'ETH', 'BTC', 'USDS', 'JLP']);
const money = (v: number) => v >= 1e6 ? `$${(v / 1e6).toFixed(1)} M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)} K` : `$${Math.round(v)}`;
export const isMeme = (p: Pool) => !MAJORS.has(String(p.sym).toUpperCase()) && p.priceUsd > 0;

// Clones: one ticker on several tokens. The most liquid one is the original.
// Clone: there is a token with the same ticker that is older and at least 5× more liquid (a copy of one that already ran).
// Several new tokens of one theme are not clones.
export function markClones(list: Pool[]) {
  const by = new Map<string, Pool[]>();
  list.forEach(p => { const k = String(p.sym).toLowerCase(); if (!by.has(k)) by.set(k, []); by.get(k)!.push(p); });
  return (p: Pool) => (by.get(String(p.sym).toLowerCase()) || []).some(o => o.mint !== p.mint && o.ageMin > p.ageMin + 10 && o.liq >= p.liq * 5);
}

// Signals from the pool’s latest trades: big buys and sells, developer sells, buy pressure
// Bundle: at pool launch many different wallets buy in the very same second
export function bundleSignal(tr: Trade[], createdIso: string) {
  const c = Date.parse(createdIso); if (!c || !tr.length) return null;
  const oldest = Math.min(...tr.map(t => t.t));
  if (oldest > c + 90_000) return null; // the pool’s start is no longer visible in the last 300 trades
  const early = tr.filter(t => t.kind === 'buy' && t.t <= c + 180_000);
  const bySec = new Map<number, Set<string>>();
  early.forEach(t => { const k = Math.floor(t.t / 1000); if (!bySec.has(k)) bySec.set(k, new Set()); bySec.get(k)!.add(t.from); });
  const maxSame = Math.max(0, ...[...bySec.values()].map(s => s.size));
  return { maxSame, early: early.length, bundled: maxSame >= 4 };
}

export function tradeSignals(tr: Trade[], liq: number, devAddr: string | null) {
  const now = Date.now(), big = Math.max(300, liq * 0.005);
  const w15 = tr.filter(t => now - t.t < 15 * 60_000), w5 = tr.filter(t => now - t.t < 5 * 60_000);
  const wb = w15.filter(t => t.kind === 'buy' && t.usd >= big), ws = w15.filter(t => t.kind === 'sell' && t.usd >= big);
  const dev = devAddr ? tr.filter(t => t.from === devAddr && t.kind === 'sell' && now - t.t < 60 * 60_000) : [];
  const b5 = w5.filter(t => t.kind === 'buy').reduce((s, t) => s + t.usd, 0), s5 = w5.filter(t => t.kind === 'sell').reduce((s, t) => s + t.usd, 0);
  // Organic: bots make many trades from few wallets and churn volume back and forth
  const ws30 = tr.filter(t => now - t.t < 30 * 60_000), wallets = new Set(ws30.map(t => t.from));
  const buyers = new Set(ws30.filter(t => t.kind === 'buy').map(t => t.from)), sellers = new Set(ws30.filter(t => t.kind === 'sell').map(t => t.from));
  const both = [...buyers].filter(w => sellers.has(w)).length;
  const organic = ws30.length >= 20 ? { trades: ws30.length, wallets: wallets.size, ratio: wallets.size / ws30.length, wash: wallets.size ? both / wallets.size : 0 } : null;
  return {
    organic,
    whale: { buys: wb.length, wallets: new Set(wb.map(t => t.from)).size, sells: ws.length, buyUsd: wb.reduce((s, t) => s + t.usd, 0), sellUsd: ws.reduce((s, t) => s + t.usd, 0) },
    dev: devAddr ? { sells: dev.length, usd: dev.reduce((s, t) => s + t.usd, 0) } : null,
    flow5: b5 + s5 > 0 ? b5 / (b5 + s5) : null,
  };
}

// Signals from 1-minute candles: green count of the last 5, volume growth, 5-minute change, distance from the high
export function candleSignals(c: Candle[]) {
  if (c.length < 10) return null;
  const last5 = c.slice(-5), prev5 = c.slice(-10, -5), vol = (a: Candle[]) => a.reduce((s, x) => s + x[5], 0);
  const hi = Math.max(...c.slice(-30).map(x => x[2])), close = c[c.length - 1][4];
  return {
    green5: last5.filter(x => x[4] >= x[1]).length,
    volX: vol(prev5) > 0 ? vol(last5) / vol(prev5) : 1,
    up5: last5[0][1] > 0 ? (close / last5[0][1] - 1) * 100 : 0,
    fromHigh: hi > 0 ? (1 - close / hi) * 100 : 0,
  };
}

export function judge(p: Pool, info: Info, clone: boolean, sig: Sig, hot: boolean): Verdict {
  const ghost = (p.v24 >= 20000 && p.v24 > 100 * Math.max(p.liq, 1)) || (p.liq < 500 && p.v24 > 5000);
  const hasBuyers = p.buyers1 > 0 || p.sellers1 > 0;
  const oneWay = p.b1 + p.s1 >= 20 && p.s1 > p.b1 * 3;
  const checks: Check[] = [
    { k: 'Liquidity', ok: p.liq >= 2000, v: money(p.liq) },
    { k: 'Activity', ok: p.b1 + p.s1 >= (p.ageMin < 10 ? 10 : 25), v: `${p.b1 + p.s1} trades per hour` },
    { k: 'Real buyers', ok: hasBuyers ? p.buyers1 >= (p.ageMin < 5 ? 8 : 12) : null, v: hasBuyers ? `${p.buyers1} wallets bought in an hour` : 'no data' },
    { k: 'Real traders', ok: (() => { const o = sig.organic; const botPool = p.b1 >= 60 && p.buyers1 > 0 && p.buyers1 / p.b1 < .2; if (botPool) return false; if (!o) return null; return o.ratio >= .25 && o.wash <= .5; })(),
      v: (() => { const o = sig.organic; if (p.b1 >= 60 && p.buyers1 > 0 && p.buyers1 / p.b1 < .2) return `${p.b1} buys from only ${p.buyers1} wallets — bots`; if (!o) return 'no data'; return `${o.wallets} wallets for ${o.trades} trades${o.wash > .5 ? `, ${Math.round(o.wash * 100)}% both buy and sell — wash trading` : ''}`; })() },
    { k: 'Not being dumped', ok: !oneWay, v: oneWay ? `sells are ${(p.s1 / Math.max(p.b1, 1)).toFixed(1)} times more` : 'ok' },
    { k: 'Not a ghost', ok: !ghost, v: ghost ? 'volume without liquidity' : 'ok' },
    { k: 'Not a clone', ok: !clone, v: clone ? 'copy of a token that already ran' : 'ok' },
    { k: 'Developer', ok: info?.dev == null ? null : info.dev <= 10, v: info?.dev == null ? 'no data' : `holds ${info.dev.toFixed(1)}%` },
    { k: 'Developer not selling', ok: sig.dev == null ? null : sig.dev.sells === 0, v: sig.dev == null ? 'no data' : sig.dev.sells ? `sold ${money(sig.dev.usd)} in an hour` : 'has not sold' },
    { k: 'Rights', ok: info?.mint == null ? null : info.mint === 'no' && info.freeze === 'no', v: info?.mint == null ? 'no data' : info.mint === 'no' && info.freeze === 'no' ? 'mint and freeze disabled' : 'mint or freeze enabled' },
    { k: 'No bundle', ok: sig.bundle == null ? null : !sig.bundle.bundled, v: sig.bundle == null ? 'no data' : sig.bundle.bundled ? `${sig.bundle.maxSame} wallets bought in the same second at launch` : 'clean launch' },
    { k: 'Not a trap', ok: info?.honeypot == null || info.honeypot === 'unknown' ? null : info.honeypot === 'no', v: info?.honeypot === 'yes' ? 'honeypot' : info?.honeypot === 'no' ? 'can be sold' : 'no data' },
  ];
  // A bundle doesn’t block buying by itself but lowers liveness; other failures block it
  const failed = checks.find(c => c.ok === false && c.k !== 'No bundle');
  let score = 50;
  checks.forEach(c => { if (c.ok === true) score += 4; if (c.ok === false) score -= 18; });
  if (info?.gt != null) score = Math.round(score * .65 + info.gt * .35);
  if (p.b1 > p.s1) score += 3;
  if (sig.flow5 != null) score += Math.round((sig.flow5 - .5) * 16);
  if (sig.whale && sig.whale.wallets >= 2 && sig.whale.sells === 0) score += 6;
  if (sig.whale && sig.whale.sells >= 3) score -= 8;
  if (info?.social) score += 3;
  if (info?.verified) score += 3;
  if (hot) score += 4;
  if (sig.bundle?.bundled) score -= 12;
  if (info?.top10 != null && info.top10 > 85) score -= 4;
  score = Math.max(0, Math.min(100, score));
  return { ...p, info, sig, hot, ghost, clone, checks, pass: !failed, why: failed ? `${failed.k.toLowerCase()}: ${failed.v}` : 'passed the checks', score };
}
