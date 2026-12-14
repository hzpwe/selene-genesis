import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { cookie, sign } from '@/lib/session';
import { db, pool } from '@/lib/db';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

export function GET() {
  const nonce = randomBytes(24).toString('hex');
  const res = NextResponse.json({ nonce }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set('selene_challenge', nonce, { ...cookie, maxAge: 300 });
  return res;
}
export async function POST(req: NextRequest) {
  try {
    const { pubkey, message, signature } = await req.json();
    const nonce = req.cookies.get('selene_challenge')?.value;
    const expected = `SELENE: sign in to the cabinet\nWallet: ${pubkey}\nChallenge: ${nonce}\nThis is only a signature, no funds move.`;
    if (
      !nonce ||
      message !== expected ||
      !nacl.sign.detached.verify(
        new TextEncoder().encode(message),
        bs58.decode(signature),
        bs58.decode(pubkey),
      )
    )
      return NextResponse.json({ ok: false, error: 'Invalid login challenge' }, { status: 401 });
    const uid = 'phantom:' + pubkey;
    const agent = pool
      ? (await (await db()).query('select * from agents where uid=$1', [uid])).rows[0] || null
      : null;
    const res = NextResponse.json({ ok: true, uid, agent, db: !!pool });
    res.cookies.delete('selene_challenge');
    res.cookies.set('selene_uid', sign(uid), cookie);
    return res;
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not verify session' }, { status: 400 });
  }
}
