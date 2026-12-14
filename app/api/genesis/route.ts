import { dexMarket, RateLimit } from '@/relay/evolution/dex.mjs';
import { db, pool } from '@/lib/db';
import { readUid } from '@/lib/session';
import { market, lastDay, memeMarket } from '@/relay/evolution/market.mjs';
import { simulate } from '@/relay/evolution/run.mjs';
import { history, persist, savedMarket } from '@/relay/evolution/store.mjs';

export const maxDuration = 60;
export const runtime = 'nodejs';
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(req: Request) {
  const scope = new URL(req.url).searchParams.get('scope') ?? 'meme';
  if (scope !== 'dex' && scope !== 'meme' && scope !== 'sol') return reply({ error: 'Unknown market' }, 400);
  const uid = readUid(req);
  if (!uid || !pool) return reply({ error: 'Sign in to restore history.' }, 401);
  try {
    const d = await db();
    const runs = await history(d, uid, scope);
    return reply({ runs: runs.slice(-20), day: lastDay() });
  } catch {
    return reply({ error: 'History unavailable. Try again.' }, 503);
  }
}

export async function POST(req: Request) {
  if (
    req.headers.get('content-type') !== 'application/json' ||
    req.headers.get('sec-fetch-site') === 'cross-site'
  )
    return reply({ error: 'Invalid request' }, 403);
  const body = await req.json().catch(() => null);
  if (!body || typeof body.preview !== 'boolean') return reply({ error: 'Invalid request' }, 400);
  const uid = readUid(req);
  if (!body.preview && (!uid || !pool)) return reply({ error: 'Sign in to save a run.' }, 401);
  const scope = body.scope ?? 'meme';
  if (scope !== 'dex' && scope !== 'meme' && scope !== 'sol') return reply({ error: 'Unknown market' }, 400);
  async function replay(fallback = false) {
    if (scope !== 'dex' || !body.preview) return reply({ error: 'Archive is preview only' }, 400);
    const { default: snapshot } = await import('@/relay/evolution/snapshots/dex-2026-12-13.json');
    const run = simulate(snapshot, body.profile);

    return reply({
      runs: run.record ? [run] : [],
      status: run.status,
      preview: true,
      archive: true,
      fallback,
    });
  }
  if (body.archive === true) return replay();
  const day = lastDay();
  let data;
  if (!body.preview) {
    try {
      data = await savedMarket(await db(), scope, day);
    } catch {
      return reply({ error: 'Saved market unavailable.' }, 503);
    }
  }
  try {
    data ??= await (scope === 'dex' ? dexMarket(day) : scope === 'sol' ? market(day) : memeMarket(day));
  } catch (error) {
    if (scope === 'dex' && body.preview) return replay(true);
    if (error instanceof RateLimit)
      return reply(
        { error: 'DEX data provider is rate limiting requests. Retry later. No run recorded.' },
        429,
      );

    return reply(
      {
        error:
          scope === 'dex'
            ? 'Pool history or SOL/USDC prices unavailable. No run recorded.'
            : 'USDC candles unavailable or incomplete. No run recorded.',
      },
      503,
    );
  }
  // Optional untrusted hints only. Prices, scores, parent, XP and dates are server-owned.
  const profile = body.profile;
  if (body.preview) {
    const run = simulate(data, profile);
    if (!run.record && scope === 'dex') return replay(true);
    return reply({ runs: run.record ? [run] : [], status: run.status, preview: true });
  }
  try {
    return reply(await persist(await db(), uid, data, profile));
  } catch {
    return reply({ error: 'Could not save this run. Reload history before retrying.' }, 503);
  }
}
