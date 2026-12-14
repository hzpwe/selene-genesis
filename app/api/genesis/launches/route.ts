import { launches } from '@/relay/evolution/dex.mjs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    return Response.json(
      { pools: await launches() },
      { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60' } },
    );
  } catch {
    return Response.json({ error: 'Launch feed unavailable' }, { status: 503 });
  }
}
