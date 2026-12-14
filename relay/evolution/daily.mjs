// One pass for an external scheduler. Only run against an isolated Genesis database.
import pg from 'pg';
import { schema } from './store.mjs';
import { sync } from './forward.mjs';
import { lastDay } from './market.mjs';
const url = process.env.GENESIS_DATABASE_URL;
if (!url) throw Error('Set GENESIS_DATABASE_URL for the isolated lab');
const pool = new pg.Pool({
  connectionString: url,
  max: 2,
  ssl: /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname)
    ? false
    : { rejectUnauthorized: true },
});
try {
  await pool.query(schema);
  const { rows } = await pool.query(
    `select uid,scope from genesis_settings where active
 union select uid,scope from genesis_forward where day<=$1 and report is null order by scope`,
    [lastDay()],
  );
  let failed = 0;
  for (const { uid, scope } of rows) {
    try {
      await sync(pool, uid, scope);
    } catch {
      failed++;
      process.exitCode = 1;
    }
  }
  console.log({ checked: rows.length, failed });
} finally {
  await pool.end();
}
