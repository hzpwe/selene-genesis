import { readFile } from 'node:fs/promises';
export const dynamic = 'force-dynamic';
// The evolving agent publishes its whole state to a public repository after every pass.
const remote = 'https://raw.githubusercontent.com/hzpwe/selene-observer/HEAD/.selene/evolution.json';
export async function GET() {
  try {
    let text: string;
    if (process.env.VERCEL || process.env.SELENE_OBSERVER === 'github') {
      const r = await fetch(remote, { signal: AbortSignal.timeout(5000), next: { revalidate: 60 } });
      if (!r.ok) throw Error('No state yet');
      text = await r.text();
    } else text = await readFile(/*turbopackIgnore: true*/ '.selene/evolution.json', 'utf8');
    if (text.length > 900000) throw Error('Oversized state');
    const state = JSON.parse(text);
    if (state?.version !== 2 || !Array.isArray(state.lineage)) throw Error('Unknown state');
    const { population, seenCoins, ...shown } = state;
    return Response.json({ ...shown, size: population.length, stale: Date.now() - state.checked > 30 * 60000 },
      { headers: { 'Cache-Control': 'public, max-age=20, s-maxage=45' } });
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
