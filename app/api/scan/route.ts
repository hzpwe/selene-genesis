// Сканер: собирает свежие и разгоняющиеся пары Solana из разных эндпоинтов CoinGecko,
// для кандидатов берёт сведения о токене, сделки и свечи, и выносит вердикт по каждой паре.
import { NextResponse } from 'next/server';
import { megafilter, newPools, trendingPools, trendingSearch, solUsd, tokenInfo, poolTrades, candles, usingKey, pro, usage, type Pool } from '@/lib/coingecko';
import { judge, isMeme, markClones, tradeSignals, candleSignals, bundleSignal, type Sig } from '@/lib/selene';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
let cache: { t: number; v: any } | null = null;

async function each<T>(items: T[], n: number, fn: (x: T) => Promise<any>) {
  const out: any[] = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch(() => null); } }));
  return out;
}

export async function GET() {
  if (cache && Date.now() - cache.t < 25_000) return NextResponse.json(cache.v);
  try {
    const t0 = Date.now(), calls0 = usage.calls;
    const [mfS1, mfS2, mfFresh, mfMom, mfWhale, n1, n2, tr, hotSet, sol] = await Promise.all([
      megafilter('stretch'), megafilter('stretch2'), megafilter('fresh'), megafilter('momentum'), megafilter('whale'), newPools(1), newPools(2), trendingPools(), trendingSearch().catch(() => new Set<string>()), solUsd(),
    ]);
    // Сливаем источники: одна пара может прийти из нескольких
    const byPool = new Map<string, Pool>();
    for (const p of [...mfS1, ...mfS2, ...mfFresh, ...mfMom, ...mfWhale, ...n1, ...n2, ...tr]) {
      if (!isMeme(p)) continue;
      const o = byPool.get(p.pool);
      if (!o) byPool.set(p.pool, { ...p });
      else { o.src = [...new Set([...o.src, ...p.src])]; if (!o.buyers1 && p.buyers1) Object.assign(o, { buyers1: p.buyers1, sellers1: p.sellers1, buyers5: p.buyers5 }); }
    }
    // Комиссии трейдеров: оценка ≈ 1% объёма (комиссия Pump.fun и PumpSwap), в SOL
    const list = [...byPool.values()].map(p => ({ ...p, feeSol: sol ? p.v24 * 0.01 / sol : 0 }));
    const isClone = markClones(list);

    // Кандидаты: те, у кого есть шанс пройти. Для них тратим запросы на детали.
    const cand = list.filter(p => p.liq >= 2000 && p.b1 + p.s1 >= 10).sort((a, b) => ((a.ageMin <= 10 ? 0 : 1) - (b.ageMin <= 10 ? 0 : 1)) || ((b.b1 + b.s1) - (a.b1 + a.s1))).slice(0, usingKey() ? 18 : 4);
    const infos = await each(cand, 4, p => tokenInfo(p.mint));
    const im = new Map(cand.map((p, i) => [p.pool, infos[i]]));
    // Сделки: кит, разработчик, перевес покупок. Свечи: только для пар старше 30 минут (импульс).
    const deep = usingKey() ? cand.slice(0, 10) : [];
    const trades = await each(deep, 3, p => poolTrades(p.pool, 0));
    const momo = usingKey() ? cand.filter(p => p.ageMin >= 30 && p.pc1 >= 10).slice(0, 5) : [];
    const ohlc = await each(momo, 3, p => candles(p.pool, 'minute', 1, 30));
    const tm = new Map(deep.map((p, i) => [p.pool, trades[i]])), om = new Map(momo.map((p, i) => [p.pool, ohlc[i]]));

    const pairs = list.map(p => {
      const info = im.get(p.pool) ?? null, trs = tm.get(p.pool), c = om.get(p.pool);
      const ts = trs ? tradeSignals(trs, p.liq, info?.devAddr || null) : null;
      const sig: Sig = { whale: ts?.whale || null, dev: ts?.dev || null, flow5: ts?.flow5 ?? null, organic: ts?.organic ?? null, bundle: trs ? bundleSignal(trs, p.created) : null, c: c ? candleSignals(c) : null };
      return judge(p, info, isClone(p), sig, hotSet.has(p.pool));
    }).sort((a, b) => a.ageMin - b.ageMin).slice(0, 90);

    const v = {
      at: new Date().toISOString(), source: usingKey() ? (pro() ? 'CoinGecko API' : 'CoinGecko API (Demo)') : 'GeckoTerminal public API',
      solUsd: sol, calls: usage.calls - calls0, ms: Date.now() - t0,
      sources: { megafilter: mfS1.length + mfS2.length + mfFresh.length + mfMom.length + mfWhale.length, newPools: n1.length + n2.length, trending: tr.length, searchHot: hotSet.size },
      pairs,
    };
    cache = { t: Date.now(), v };
    return NextResponse.json(v);
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 502 });
  }
}
