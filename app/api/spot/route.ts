export async function GET() {
  try {
    const res = await fetch('https://data-api.binance.vision/api/v3/ticker/price?symbol=SOLUSDC', {
      next: { revalidate: 20 },
      signal: AbortSignal.timeout(6000),
    });
    const price = Number((await res.json()).price);
    if (res.ok && Number.isFinite(price) && price > 0) return Response.json({ price });
  } catch {}
  return Response.json({ price: null }, { status: 503 });
}
