import {closedCycles} from '@/relay/evolution/cycles.mjs';
import { NextResponse } from 'next/server';
import { cg, solUsd } from '@/lib/coingecko';

// Trading style: reads a wallet's own swaps (Helius) and works out how it trades:
// entry market cap and coin age (CoinGecko), size, hold time, where they take profit and where they cut losses.
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const WSOL = 'So11111111111111111111111111111111111111112';
const q = (a: number[], p: number) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
export const maxDuration = 60;
const memo = new Map<string, { t: number; v: any }>(); // a wallet's profile, 30 minutes

export async function GET(req: Request) {
  const key = process.env.HELIUS_API_KEY; if (!key) return NextResponse.json({ ok: false, why: 'no key' });
  const u = new URL(req.url), w = u.searchParams.get('w') || '', pages = Math.min(12, +(u.searchParams.get('pages') || 8));
  if (!ADDR.test(w)) return NextResponse.json({ ok: false, why: 'bad wallet' }, { status: 400 });
  const hit = memo.get(w + pages); if (hit && Date.now() - hit.t < 30 * 60000) return NextResponse.json(hit.v);
  const txs: any[] = []; let before = '';
  for (let i = 0; i < pages; i++) {
    const r = await fetch(`https://api.helius.xyz/v0/addresses/${w}/transactions?api-key=${key}&limit=100${u.searchParams.get('type') ? `&type=${u.searchParams.get('type')}` : ''}${before ? `&before=${before}` : ''}`, { cache: 'no-store' });
    if (!r.ok) break; const j = await r.json(); if (!Array.isArray(j) || !j.length) break;
    txs.push(...j); before = j[j.length - 1].signature; if (j.length < 100) break;
  }
  // Per coin: what went in and out, in SOL and tokens
  const coins = new Map<string, { mint: string; buys: { t: number; sol: number; tok: number }[]; sells: { t: number; sol: number; tok: number }[] }>();
  for (const t of txs) {
    if (t.transactionError) continue;
    const solD = ((t.accountData || []).find((a: any) => a.account === w)?.nativeBalanceChange || 0) / 1e9;
    const transfers=(t.tokenTransfers || []).filter((x:any)=>x.mint && x.mint!==WSOL && (x.toUserAccount===w || x.fromUserAccount===w));
    if(transfers.length!==1 || transfers[0].toUserAccount===transfers[0].fromUserAccount)continue;
    for (const x of transfers) {
      if (!x.mint || x.mint === WSOL) continue;
      const c = coins.get(x.mint) || { mint: x.mint, buys: [], sells: [] }; coins.set(x.mint, c);
      if (x.toUserAccount === w && solD < 0) c.buys.push({ t: t.timestamp * 1000, sol: -solD, tok: x.tokenAmount });
      else if (x.fromUserAccount === w && solD > 0) c.sells.push({ t: t.timestamp * 1000, sol: solD, tok: x.tokenAmount });
      break;
    }
  }
  const usd = await solUsd().catch(() => 0) || 0;
  const done = [...coins.values()].flatMap(closedCycles);
  const trades = done.map(c => {
    const b0 = c.buys.reduce((a, x) => a.t < x.t ? a : x), spent = c.buys.reduce((a, x) => a + x.sol, 0), got = c.sells.reduce((a, x) => a + x.sol, 0);
    const tokB = c.buys.reduce((a, x) => a + x.tok, 0), entry = spent / Math.max(1e-12, tokB); // SOL per token
    const sells = [...c.sells].sort((a, b) => a.t - b.t).map(s => ({ x: (s.sol / Math.max(1e-12, s.tok)) / entry, t: s.t }));
    const last = sells[sells.length - 1];
    return { mint: c.mint, t0: b0.t, spent, got, x: got / spent, pnl: got - spent, holdMin: (last.t - b0.t) / 60000, sells: sells.length, firstX: sells[0].x, mcapUsd: entry * 1e9 * usd, adds: c.buys.length };
  }).filter(t => t.spent > 0.005 && t.x < 200).sort((a, b) => b.t0 - a.t0);
  // Coin age at the moment of entry, for the 40 most recent trades (CoinGecko pool creation time)
  for (const t of trades.slice(0, 40)) {
    try { const j = await cg(`/networks/solana/tokens/${t.mint}/pools?page=1`, 3600); const created = (j.data || []).map((p: any) => Date.parse(p.attributes?.pool_created_at)).filter(Boolean); if (created.length) (t as any).ageMin = (t.t0 - Math.min(...created)) / 60000; } catch {}
  }
  const win = trades.filter(t => t.x > 1), lose = trades.filter(t => t.x <= 1), ages = trades.map((t: any) => t.ageMin).filter((v: any) => v != null && v >= 0);
  const kinds: Record<string, number> = {}; txs.forEach(t => { kinds[t.type + '/' + t.source] = (kinds[t.type + '/' + t.source] || 0) + 1; });
  const out = { ok: true, wallet: w, kinds, swaps: txs.length, coins: coins.size, closed: trades.length,
    from: trades.length ? trades[trades.length - 1].t0 : null, to: trades.length ? trades[0].t0 : null,
    winRate: trades.length ? win.length / trades.length : null, pnlSol: trades.reduce((a, t) => a + t.pnl, 0),
    size: { med: q(trades.map(t => t.spent), .5), p25: q(trades.map(t => t.spent), .25), p75: q(trades.map(t => t.spent), .75) },
    mcap: { p25: q(trades.map(t => t.mcapUsd), .25), med: q(trades.map(t => t.mcapUsd), .5), p75: q(trades.map(t => t.mcapUsd), .75) },
    ageMin: { p25: q(ages, .25), med: q(ages, .5), p75: q(ages, .75), n: ages.length },
    holdMin: { p25: q(trades.map(t => t.holdMin), .25), med: q(trades.map(t => t.holdMin), .5), p75: q(trades.map(t => t.holdMin), .75) },
    winX: { med: q(win.map(t => t.x), .5), p75: q(win.map(t => t.x), .75), firstSellX: q(win.map(t => t.firstX), .5) },
    loseX: { med: q(lose.map(t => t.x), .5), p25: q(lose.map(t => t.x), .25) },
    sellsPerCoin: q(trades.map(t => t.sells), .5), oneShot: trades.length ? trades.filter(t => t.sells === 1).length / trades.length : null,
    best: [...trades].sort((a, b) => b.pnl - a.pnl).slice(0, 5), worst: [...trades].sort((a, b) => a.pnl - b.pnl).slice(0, 5),
    recent: trades.slice(0, 15) };
  memo.set(w + pages, { t: Date.now(), v: out });
  return NextResponse.json(out);
}
