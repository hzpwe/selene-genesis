// Наблюдение: свежие метрики пар, которые она держит на примете.
// Все пары одним запросом pools/multi; для нескольких самых живых — сделки и сведения о токене.
import { NextResponse } from 'next/server';
import { poolsMulti, poolTrades, tokenInfo } from '@/lib/coingecko';
import { tradeSignals, bundleSignal } from '@/lib/selene';
export const dynamic = 'force-dynamic';
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: Request) {
  const u = new URL(req.url);
  const pools = (u.searchParams.get('pools') || '').split(',').filter(x => ADDR.test(x)).slice(0, 30);
  const deep = new Set((u.searchParams.get('deep') || '').split(',').filter(x => ADDR.test(x)).slice(0, 4));
  if (!pools.length) return NextResponse.json({ pools: {} });
  try {
    const list = await poolsMulti(pools, true);
    const out: Record<string, any> = {};
    await Promise.all(list.map(async p => {
      let sig: any = null, info: any = undefined;
      if (deep.has(p.pool)) {
        const [tr, inf] = await Promise.all([poolTrades(p.pool, 0, 15_000), tokenInfo(p.mint).catch(() => null)]);
        info = inf;
        const ts = tradeSignals(tr, p.liq, inf?.devAddr || null);
        sig = { ...ts, bundle: bundleSignal(tr, p.created) };
      }
      out[p.pool] = { ...p, sig, info };
    }));
    return NextResponse.json({ at: new Date().toISOString(), pools: out });
  } catch (e: any) { return NextResponse.json({ error: String(e?.message || e) }, { status: 502 }); }
}
