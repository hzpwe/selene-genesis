import { schema } from '@/relay/evolution/store.mjs';
// Postgres (Render) for agents and the leaderboard. DATABASE_URL lives only on the server.
import { Pool } from 'pg';
const g = globalThis as any;
export const pool: Pool | null = process.env.DATABASE_URL
  ? (g.__pg ||= new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(process.env.DATABASE_URL).hostname)
        ? false
        : { rejectUnauthorized: true },
      connectionTimeoutMillis: 8000,
      max: 3,
    }))
  : null;
let ready: Promise<any> | null = null;
export function db() {
  if (!pool) throw new Error('DATABASE_URL is not set');
  ready ||= pool
    .query(
      `create table if not exists agents (
    uid text primary key, wallet text, owner text, name text not null, skin text not null default 'opal',
    xp int not null default 0, trades int not null default 0, wins int not null default 0, winrate real not null default 0,
    wk_pnl real not null default 0, wk_trades int not null default 0, created timestamptz default now(), updated timestamptz default now()); ${schema}`,
    )
    .catch((error) => {
      ready = null;
      throw error;
    });
  return ready.then(() => pool!);
}
