// Verifies the Privy access token (ES256, Privy JWKS) and the signed session cookie.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import crypto from 'crypto';
const APP = process.env.NEXT_PUBLIC_PRIVY_APP_ID || '';
const jwks = APP ? createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${APP}/jwks.json`)) : null;
export async function privyUid(token: string) {
  if (!jwks) throw new Error('Privy is not configured');
  const { payload } = await jwtVerify(token, jwks, { issuer: 'privy.io', audience: APP });
  if (!payload.sub) throw Error('Missing identity');
  return payload.sub;
}
function secret() {
  const key = process.env.SESSION_SECRET;
  if (!key || key.length < 32) throw Error('SESSION_SECRET must contain at least 32 characters');
  return key;
}
const mac = (v: string) => crypto.createHmac('sha256', secret()).update(v).digest('hex');
export const sign = (v: string) => `${v}.${mac(v)}`;
export function readUid(req: Request) {
  const c = (req.headers.get('cookie') || '').split(/;\s*/).find((x) => x.startsWith('selene_uid='));
  if (!c || (process.env.SESSION_SECRET?.length || 0) < 32) return null;
  try {
    const v = decodeURIComponent(c.slice(11)),
      i = v.lastIndexOf('.');
    const uid = v.slice(0, i);
    const a = Buffer.from(v.slice(i + 1)),
      b = Buffer.from(mac(uid));
    return i > 0 && a.length === b.length && crypto.timingSafeEqual(a, b) ? uid : null;
  } catch {
    return null;
  }
}
export const cookie = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: true,
  path: '/',
  maxAge: 60 * 60 * 24 * 30,
};
