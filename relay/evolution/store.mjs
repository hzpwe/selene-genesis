import { randomInt } from 'node:crypto';
import { appendGeneration, verifyHistory } from './memory.mjs';
import { community, forwardSchema } from './community.mjs';
import { simulate } from './run.mjs';

// Keep signed-order JSON as text. JSONB would reorder keys used by the hash.
const spotSchema = `
create table if not exists genesis_usdc_market (
 scope text check(scope in ('sol','meme')), day bigint, snapshot text not null, primary key(scope,day)
);
create table if not exists genesis_usdc_runs (
 uid text references agents(uid), scope text, day bigint, foreign key(scope,day) references genesis_usdc_market(scope,day),
 generation int not null, payload text not null, trades int not null, wins int not null,
 net double precision not null, primary key(uid,scope,day), unique(uid,scope,generation)
);`;

// DEX research has its own tables so existing constraints and rankings stay intact.
export const schema =
  spotSchema +
  spotSchema.replaceAll('genesis_usdc_', 'genesis_dex_').replace("in ('sol','meme')", "in ('dex')") +
  forwardSchema;
const tables = (scope) => (scope === 'dex' ? 'genesis_dex' : 'genesis_usdc');

export async function history(db, uid, scope) {
  const { rows } = await db.query(
    `select payload from ${tables(scope)}_runs where uid=$1 and scope=$2 order by generation`,
    [uid, scope],
  );
  const runs = rows.map((r) => JSON.parse(r.payload));
  if (!verifyHistory(runs.map((r) => r.record))) throw Error('History integrity error');
  return runs;
}

export async function savedMarket(db, scope, day) {
  const { rows } = await db.query(`select snapshot from ${tables(scope)}_market where day=$1 and scope=$2`, [
    day,
    scope,
  ]);
  if (!rows.length) return null;
  const data = JSON.parse(rows[0].snapshot);
  if (data.scope !== scope || data.day !== day) throw Error('Snapshot mismatch');
  return data;
}

export async function persist(pool, uid, data, profile, automated = false) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const owner = await db.query('select xp from agents where uid=$1 for update', [uid]);
    if (!owner.rows.length) throw Error('Missing agent');
    if (automated) {
      const settings = await db.query('select active from genesis_settings where uid=$1 and scope=$2', [
        uid,
        data.scope,
      ]);
      if (!settings.rows[0]?.active) {
        await db.query('ROLLBACK');
        return { status: 'paused' };
      }
    }
    const runs = await history(db, uid, data.scope);
    const last = runs.at(-1);
    if (last && last.day >= data.day) {
      await db.query('COMMIT');
      return { runs: runs.slice(-20), xp: owner.rows[0].xp, reused: true };
    }
    await db.query(
      `insert into ${tables(data.scope)}_market(day,snapshot,scope) values($1,$2,$3) on conflict do nothing`,
      [data.day, JSON.stringify(data), data.scope],
    );
    const snapshot = await savedMarket(db, data.scope, data.day);
    if (!snapshot) throw Error('Snapshot not found');
    const shared = await community(db, uid, data.scope, data.day);
    const memory =
      data.scope === 'dex'
        ? null
        : (
            await db.query(
              `select generation,genes from genesis_forward where uid=$1 and scope=$2 and day<$3
       and report::jsonb->>'passed'='true' order by day desc limit 1`,
              [uid, data.scope, data.day],
            )
          ).rows[0];
    const lineage = data.scope === 'dex' ? 0 : (last?.lineage ?? randomInt(1, 2 ** 32));
    const run = simulate(snapshot, profile, last?.record, shared, memory, lineage);
    if (!run.record) {
      await db.query('ROLLBACK');
      return { runs: runs.slice(-20), status: run.status };
    }
    const store = {
      async compareAndAppend(owner, previous, record) {
        if (previous !== (last?.record.id ?? null) || record.generation !== runs.length + 1)
          throw Error('Concurrent change');
        const m = record.metrics;
        await db.query(
          `insert into ${tables(data.scope)}_runs(uid,day,generation,payload,trades,wins,net,scope) values($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            owner,
            run.day,
            record.generation,
            JSON.stringify(run),
            run.status === 'limited-sample' ? 0 : m.trades,
            run.wins,
            m.return,
            data.scope,
          ],
        );
      },
    };
    await appendGeneration(store, uid, run.record);
    const result = !run.xp
      ? owner
      : await db.query('update agents set xp=xp+$2, updated=now() where uid=$1 returning xp', [uid, run.xp]);
    await db.query('COMMIT');
    return { runs: [...runs, run].slice(-20), xp: result.rows[0].xp };
  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  } finally {
    db.release();
  }
}

export const ranking = `select a.name,a.skin,a.xp,sum(r.trades)::int trades,
 sum(r.wins)::float/nullif(sum(r.trades),0) winrate,
 sum(r.net)*100 wk_pnl,sum(r.trades)::int wk_trades
 from agents a join genesis_usdc_runs r on r.uid=a.uid
 where r.day >= $1 and r.day <= $2 and r.trades>=20 and r.scope=$3
 group by a.uid having sum(r.trades)>=20`;
