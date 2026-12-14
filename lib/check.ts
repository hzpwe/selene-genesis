// Check one token by address (CA): the most liquid pool, info, trades and the core’s verdict.
// Used by the chat on the home page, later by the MCP server.
import { cg, cached, poolsMulti, tokenInfo, poolTrades } from './coingecko';
import { judge, tradeSignals, bundleSignal } from './selene';

export async function checkToken(mint: string) {
  const top = await cached('tp:' + mint, 60_000, async () => {
    const j = await cg(`/networks/solana/tokens/${mint}?include=top_pools`, 60);
    const a = j.data?.attributes || {};
    const pools = (j.data?.relationships?.top_pools?.data || []).map((d: any) => String(d.id).replace('solana_', ''));
    return { pools, name: a.name, sym: a.symbol };
  });
  if (!top || !top.pools.length) return null;
  const [p] = await poolsMulti([top.pools[0]]);
  if (!p) return null;
  const [info, tr] = await Promise.all([tokenInfo(mint).catch(() => null), poolTrades(p.pool, 0).catch(() => [])]);
  const ts = tr.length ? tradeSignals(tr, p.liq, info?.devAddr || null) : null;
  const sig = { whale: ts?.whale || null, dev: ts?.dev || null, flow5: ts?.flow5 ?? null, organic: ts?.organic ?? null, bundle: tr.length ? bundleSignal(tr, p.created) : null, c: null };
  return judge({ ...p, mint }, info, false, sig as any, false);
}
