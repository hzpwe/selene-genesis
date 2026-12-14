import { phrase, VOICE_ID } from '@/lib/phrases';

// Only Selene's fixed lines can be voiced, so the key can't be used for arbitrary text.
// Each line is generated once and then served from Vercel's CDN cache.
export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get('k') || '';
  const text = phrase(key);
  if (!text) return new Response('unknown line', { status: 404 });
  const api = process.env.ELEVENLABS_API_KEY;
  if (!api) return new Response('voice is off', { status: 503 });
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': api, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.6, similarity_boost: 0.8, style: 0.1, use_speaker_boost: true } }),
  });
  if (!r.ok) return new Response('voice failed: ' + r.status, { status: 502, headers: { 'cache-control': 'no-store' } });
  return new Response(r.body, {
    headers: {
      'content-type': 'audio/mpeg',
      'cache-control': 'public, max-age=31536000, immutable',
      'cdn-cache-control': 'public, max-age=31536000, immutable',
      'vercel-cdn-cache-control': 'public, max-age=31536000, immutable',
    },
  });
}
