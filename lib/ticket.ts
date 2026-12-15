// A signed pool selection. Candles are served only for pools this server screened, during their first hour.
import { createHmac, timingSafeEqual } from 'node:crypto';
type Source = { name: string; pool: string; created: number; mint: string; venue: string };
const mac = (body: string, key: string) => createHmac('sha256', key).update('selene:paper:v1:' + body).digest('base64url');
const secret = () => process.env.COINGECKO_API_KEY?.trim();
export function issue(p: Source | null | undefined): string | null {
  const key = secret();
  if (!key || !p) return null;
  const { name, pool, created, mint, venue } = p;
  const body = Buffer.from(JSON.stringify({ name, pool, created, mint, venue })).toString('base64url');
  return body + '.' + mac(body, key);
}
export function redeem(ticket: string): Source | null {
  const key = secret(), [body, sig, extra] = ticket.split('.');
  if (!key || ticket.length > 1600 || !body || extra !== undefined || !sig || !/^[\w-]{43}$/.test(sig)) return null;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(mac(body, key))) ? JSON.parse(Buffer.from(body, 'base64url').toString()) : null;
}
