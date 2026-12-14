// Для Стража: цены и ликвидность открытых позиций, продажи разработчика и крупные сбросы в пуле.
import { NextResponse } from 'next/server';
import { poolsMulti, poolTrades, candles } from '@/lib/coingecko';
export const dynamic = 'force-dynamic';
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: Request) {
  // pos=пул:адрес_разработчика,… (разработчик может быть пустым)
  const pos = (new URL(req.url).searchParams.get('pos') || '').split(',').map(x => x.split(':')).filter(([p, d]) => ADDR.test(p) && (!d || ADDR.test(d))).slice(0, 12);
  if (!pos.length) return NextResponse.json({ prices: {} });
  try {
    const list = await poolsMulti(pos.map(x => x[0]));
    const prices: Record<string, any> = {};
    await Promise.all(list.map(async p => {
      const dev = pos.find(x => x[0] === p.pool)?.[1] || '';
      const [tr, c] = await Promise.all([poolTrades(p.pool, 0, 15_000), candles(p.pool, 'minute', 1, 30)]);
      const now = Date.now(), w3 = tr.filter(t => now - t.t < 3 * 60_000);
      const bigSell = w3.filter(t => t.kind === 'sell' && t.usd >= Math.max(300, p.liq * 0.02)).reduce((s, t) => s + t.usd, 0);
      const devSell = dev ? tr.filter(t => t.from === dev && t.kind === 'sell' && now - t.t < 10 * 60_000).reduce((s, t) => s + t.usd, 0) : 0;
      prices[p.pool] = { price: p.priceUsd, liq: p.liq, pc5: p.pc5, b5: p.b5, s5: p.s5, bigSell, devSell, candles: c.slice(-30).map(x => [x[0], x[1], x[2], x[3], x[4]]) };
    }));
    return NextResponse.json({ at: new Date().toISOString(), prices });
  } catch (e: any) { return NextResponse.json({ error: String(e?.message || e) }, { status: 502 }); }
}
