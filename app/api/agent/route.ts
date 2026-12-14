// Your agent: read it, or create / rename / change its skin. Skins open with the level.
import { NextResponse } from 'next/server';
import { readUid } from '@/lib/session';
import { db } from '@/lib/db';
import { cleanName, levelOf, skin } from '@/lib/xp';
export async function GET(req: Request) {
  const uid = readUid(req); if (!uid) return NextResponse.json({ ok: false, error: 'sign in' }, { status: 401 });
  try { const d = await db(); return NextResponse.json({ ok: true, agent: (await d.query('select * from agents where uid = $1', [uid])).rows[0] || null }); }
  catch (e: any) { return NextResponse.json({ ok: false, error: 'Agent storage unavailable' }, { status: 500 }); }
}
export async function POST(req: Request) {
  const uid = readUid(req); if (!uid) return NextResponse.json({ ok: false, error: 'sign in' }, { status: 401 });
  try {
    const b = await req.json(), d = await db();
    const cur = (await d.query('select * from agents where uid = $1', [uid])).rows[0];
    const name = b.name != null ? cleanName(b.name) : cur?.name;
    if (!name || name.length < 2) return NextResponse.json({ ok: false, error: 'Name: 2–20 letters or digits' }, { status: 400 });
    const taken = (await d.query('select 1 from agents where lower(name) = lower($1) and uid <> $2', [name, uid])).rowCount;
    if (taken) return NextResponse.json({ ok: false, error: 'This name is taken' }, { status: 409 });
    let sk = cur?.skin || 'opal';
    if (b.skin) { const s = skin(b.skin); if (s.id !== b.skin || s.lvl > levelOf(cur?.xp || 0).level) return NextResponse.json({ ok: false, error: 'Skin is locked' }, { status: 403 }); sk = s.id; }
    const r = await d.query(`insert into agents (uid, name, skin, wallet, owner) values ($1, $2, $3, $4, $5)
      on conflict (uid) do update set name = $2, skin = $3, wallet = coalesce($4, agents.wallet), owner = coalesce($5, agents.owner), updated = now() returning *`, [uid, name, sk, b.wallet || null, b.owner || null]);
    return NextResponse.json({ ok: true, agent: r.rows[0] });
  } catch (e: any) { return NextResponse.json({ ok: false, error: 'Agent storage unavailable' }, { status: 500 }); }
}
