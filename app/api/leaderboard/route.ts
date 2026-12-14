import { ranking } from '@/relay/evolution/store.mjs';
import { lastDay, DAY } from '@/relay/evolution/market.mjs';
import { NextResponse } from 'next/server';
import { db, pool } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  if (!pool) return NextResponse.json({ ok: true, rows: [], db: false });
  const scope = new URL(req.url).searchParams.get('scope') ?? 'meme';
  if (scope !== 'sol' && scope !== 'meme')
    return NextResponse.json({ ok: false, error: 'Unknown market' }, { status: 400 });
  const by = new URL(req.url).searchParams.get('by') === 'winrate' ? 'winrate' : 'pnl';
  try {
    const d = await db();
    const day = lastDay();
    const q =
      ranking +
      (by === 'winrate'
        ? ' order by winrate desc, trades desc,a.name limit 50'
        : ' order by wk_pnl desc,a.name limit 50');
    return NextResponse.json({ ok: true, by, rows: (await d.query(q, [day - 6 * DAY, day, scope])).rows });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: 'Leaderboard unavailable' }, { status: 500 });
  }
}
