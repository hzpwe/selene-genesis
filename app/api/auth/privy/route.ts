// Sign-in through Privy (Google, X or a wallet): verify the token, set the session, return the agent.
import { NextResponse } from 'next/server';
import { privyUid, sign, cookie } from '@/lib/session';
import { db, pool } from '@/lib/db';
export async function POST(req: Request) {
  try {
    const { token, wallet, owner } = await req.json();
    const uid = await privyUid(token);
    let agent = null;
    if (pool) { const d = await db();
      await d.query('update agents set wallet = coalesce($2, wallet), owner = coalesce($3, owner) where uid = $1', [uid, wallet || null, owner || null]);
      agent = (await d.query('select * from agents where uid = $1', [uid])).rows[0] || null; }
    const res = NextResponse.json({ ok: true, uid, agent, db: !!pool });
    res.cookies.set('selene_uid', sign(uid), cookie);
    return res;
  } catch (e: any) { return NextResponse.json({ ok: false, error: 'Could not establish session' }, { status: 401 }); }
}
export async function DELETE() { const r = NextResponse.json({ ok: true }); r.cookies.delete('selene_uid'); return r; }
