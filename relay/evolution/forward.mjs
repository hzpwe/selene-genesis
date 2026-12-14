import { DAY, lastDay, market, memeMarket } from './market.mjs';
import { evaluate, genome } from './core.mjs';
import { splitEpisodes } from './replay.mjs';
import { persist, savedMarket, history } from './store.mjs';

export function settle(data, plan, capital, now = Date.now()) {
  const { day, scope, episodes } = data;
  if (
    !['sol', 'meme'].includes(scope) ||
    scope !== plan.scope ||
    day !== Number(plan.day) ||
    day % DAY ||
    !(new Date(plan.locked).getTime() < day) ||
    day + DAY > now
  )
    throw Error('Invalid forward window');
  const partitions = splitEpisodes(episodes);
  const bars = scope === 'sol' ? episodes : partitions.test;
  const step = scope === 'sol' ? 60 : 300;
  if (
    bars.length !== DAY / 4000 / step ||
    bars.some(
      (s, i) => s.start !== day / 1000 + (4 * i + 1) * step || s.dex || !!s.legs !== (scope === 'meme'),
    )
  )
    throw Error('Incomplete forward window');
  const journal = [];
  const strategy = genome(JSON.parse(plan.genes));
  const result = evaluate(strategy, bars, { capital, journal });
  const baseline = evaluate(genome(), bars, { capital });
  const passed =
    !result.stale &&
    !baseline.stale &&
    result.score !== null &&
    baseline.score !== null &&
    result.score > baseline.score &&
    result.return > 0 &&
    result.drawdown <= 0.15;
  const balance = capital * (1 + result.return);
  if (!Number.isFinite(balance) || balance <= 0) throw Error('Invalid closing balance');
  return {
    day,
    generation: plan.generation,
    locked: plan.locked,
    marketId: data.id,
    strategy,
    capital,
    balance,
    result,
    baseline,
    passed,
    journal,
  };
}

async function transaction(pool, uid, fn) {
  const db = await pool.connect();
  try {
    await db.query('begin');
    const owner = await db.query('select uid from agents where uid=$1 for update', [uid]);
    if (!owner.rows.length) throw Error('Agent missing');
    const result = await fn(db);
    await db.query('commit');
    return result;
  } catch (e) {
    await db.query('rollback');
    throw e;
  } finally {
    db.release();
  }
}

export async function configure(pool, uid, scope, active, share) {
  if (!['meme', 'sol'].includes(scope) || typeof active !== 'boolean' || typeof share !== 'boolean')
    throw Error('Invalid settings');
  await transaction(pool, uid, async (db) => {
    await db.query(
      `insert into genesis_settings(uid,scope,active,sharing_since)
 values($1,$2,$3,case when $4 then clock_timestamp() end)
 on conflict(uid,scope) do update set active=$3,sharing_since=case when $4 then coalesce(genesis_settings.sharing_since,clock_timestamp()) end`,
      [uid, scope, active, share],
    );
    if (!share)
      await db.query(
        'update genesis_forward set contribution=null where uid=$1 and scope=$2 and contribution is not null',
        [uid, scope],
      );
  });
}

async function settingsAndPlans(db, uid, scope) {
  const args = [uid, scope];
  const settings = (
    await db.query('select active,sharing_since from genesis_settings where uid=$1 and scope=$2', args)
  ).rows[0];
  const pending = await db.query(
    'select day::float8 as day,generation from genesis_forward where uid=$1 and scope=$2 and report is null order by day',
    args,
  );
  return { active: !!settings?.active, share: !!settings?.sharing_since, pending: pending.rows };
}

export async function dashboard(db, uid, scope) {
  const state = await settingsAndPlans(db, uid, scope);
  const args = [uid, scope];
  const rows = await db.query(
    'select report from genesis_forward where uid=$1 and scope=$2 and report is not null order by day desc limit 7',
    args,
  );
  const reports = rows.rows.map(({ report }) => JSON.parse(report));
  return { ...state, reports };
}

async function closeDay(pool, uid, data) {
  const { scope, day } = data;
  await transaction(pool, uid, async (db) => {
    const args = [uid, scope];
    const plan = (
      await db.query(
        `select f.*,s.sharing_since<=f.locked as consent from genesis_forward f
 join genesis_settings s using(uid,scope) where f.uid=$1 and f.scope=$2 and report is null order by day limit 1`,
        args,
      )
    ).rows[0];
    if (!plan || Number(plan.day) !== day) return;
    const prev = (
      await db.query(
        'select report from genesis_forward where uid=$1 and scope=$2 and report is not null order by day desc limit 1',
        args,
      )
    ).rows[0];
    await db.query(
      'insert into genesis_usdc_market(day,snapshot,scope) values($1,$2,$3) on conflict do nothing',
      [day, JSON.stringify(data), scope],
    );
    const snapshot = await savedMarket(db, scope, day);
    const report = settle(snapshot, plan, prev ? JSON.parse(prev.report).balance : 1000);
    await db.query(
      'update genesis_forward set report=$4,contribution=$5 where uid=$1 and scope=$2 and day=$3',
      [
        uid,
        scope,
        day,
        JSON.stringify(report),
        plan.consent && report.passed ? JSON.stringify(report.strategy) : null,
      ],
    );
  });
}

export async function sync(pool, uid, scope, load = scope === 'sol' ? market : memeMarket) {
  if (!['sol', 'meme'].includes(scope)) throw Error('Unsupported market');
  const day = lastDay();
  const get = async (d) => (await savedMarket(pool, scope, d)) ?? (await load(d));
  const state = await settingsAndPlans(pool, uid, scope);
  for (const plan of state.pending) {
    if (plan.day <= day) await closeDay(pool, uid, await get(plan.day));
  }
  if (!state.active || state.pending.some((p) => p.day === day + 2 * DAY)) return;
  const trained = await persist(pool, uid, await get(day), null, true);
  if (trained.status === 'paused') return;
  await transaction(pool, uid, async (db) => {
    const last = (await history(db, uid, scope)).at(-1);
    if (!last || last.day > day) return;
    // Freeze before the first candle. The DB timestamp constraint also guards a midnight race.
    await db.query(
      `insert into genesis_forward(uid,scope,day,generation,genes)
 select uid,scope,$3,$4,$5 from genesis_settings where uid=$1 and scope=$2 and active
 on conflict do nothing`,
      [uid, scope, day + 2 * DAY, last.record.generation, JSON.stringify(last.record.genes)],
    );
  });
}
