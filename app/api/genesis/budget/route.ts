// How much of this month's CoinGecko quota is left. The observer asks before every pass and
// stops while a quarter is still unused, so it can never run the key over its plan.
export const dynamic = 'force-dynamic';
const RESERVE = 0.25;
export async function GET() {
  const headers = { 'Cache-Control': 'public, max-age=60, s-maxage=300' };
  try {
    const r = await fetch('https://pro-api.coingecko.com/api/v3/key', {
      headers: { 'x-cg-pro-api-key': process.env.COINGECKO_API_KEY?.trim() ?? '' },
      next: { revalidate: 300 }, signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const k = await r.json();
    const shares = [[k.monthly_call_credit, k.current_total_monthly_calls], [k.api_key_monthly_call_credit, k.api_key_current_total_monthly_calls]]
      .filter(([credit, used]) => credit > 0 && Number.isFinite(used)).map(([credit, used]) => 1 - used / credit);
    if (!shares.length) throw Error('No quota in the answer');
    const left = Math.max(0, Math.min(...shares));
    return Response.json({ left: Number(left.toFixed(3)), go: left > RESERVE }, { headers });
  } catch {
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
