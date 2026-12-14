import { db, pool } from '@/lib/db';
import { readUid } from '@/lib/session';
import { configure, dashboard, sync } from '@/relay/evolution/forward.mjs';
import { history } from '@/relay/evolution/store.mjs';

export const maxDuration = 60;
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: Request) {
  const uid = readUid(req);
  if (!uid || !pool) return reply({ error: 'Sign in to use the paper account.' }, 401);
  const scope = new URL(req.url).searchParams.get('scope');
  if (scope !== 'sol' && scope !== 'meme') return reply({ error: 'Unknown market' }, 400);
  try {
    return reply(await dashboard(await db(), uid, scope));
  } catch {
    return reply({ error: 'Account unavailable.' }, 503);
  }
}

export async function POST(req: Request) {
  const uid = readUid(req);
  if (!uid || !pool) return reply({ error: 'Sign in to use the paper account.' }, 401);
  if (
    req.headers.get('content-type') !== 'application/json' ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  )
    return reply({ error: 'Invalid request' }, 403);
  const { scope, action, active, share } = (await req.json().catch(() => null)) ?? {};
  if (
    (scope !== 'sol' && scope !== 'meme') ||
    (action !== 'sync' &&
      (action !== 'configure' || typeof active !== 'boolean' || typeof share !== 'boolean'))
  )
    return reply({ error: 'Invalid settings' }, 400);
  try {
    const d = await db();
    if (action === 'configure') {
      await configure(d, uid, scope, active, share);
      return reply(await dashboard(d, uid, scope));
    }
    await sync(d, uid, scope);
    const runs = await history(d, uid, scope);
    const xp = (await d.query('select xp from agents where uid=$1', [uid])).rows[0]?.xp;
    return reply({ ...(await dashboard(d, uid, scope)), runs: runs.slice(-20), xp });
  } catch {
    return reply({ error: 'Could not finish. Refresh the account and retry.' }, 503);
  }
}
