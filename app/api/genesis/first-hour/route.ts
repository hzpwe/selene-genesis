import { scanLaunch, firstHourReplay, RateLimit } from '@/relay/evolution/dex.mjs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req: Request) {
  try {
    return Response.json(
      new URL(req.url).searchParams.get('replay') === '1' ? await firstHourReplay() : await scanLaunch(),
      {
        headers: { 'Cache-Control': 'public, max-age=15, s-maxage=45' },
      },
    );
  } catch (e) {
    return Response.json(
      { error: e instanceof RateLimit ? 'cooldown' : 'unavailable' },
      {
        status: e instanceof RateLimit ? 429 : 503,
        headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
      },
    );
  }
}
