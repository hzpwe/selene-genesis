import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
const { schema, history } = await import('./store.mjs');
const { DAY, dataset, lastDay } = await import('./market.mjs');
const { configure, sync, dashboard } = await import('./forward.mjs');
const { community } = await import('./community.mjs');

async function exercise(pool, exec) {
  const clock = Date.now;
  const start = lastDay() + DAY;
  const load = async (day) =>
    dataset(
      Array.from({ length: 1440 }, (_, i) => {
        const t = day + i * 60000,
          good = i % 8 < 4;
        return [t, 100, 102, 98, good ? 101 : 99, 500, t + 59999, 50000, 10, 490, good ? 47000 : 36000];
      }),
      day,
    );
  try {
    await exec(
      "create table agents(uid text primary key,xp int default 0,updated timestamptz);insert into agents(uid) values('A'),('B'),('C'),('D'),('E'),('F');" +
        schema,
    );
    for (const uid of 'ABCDEF') {
      await configure(pool, uid, 'sol', true, true);
      await sync(pool, uid, 'sol', load);
      await sync(pool, uid, 'sol', load);
      const s = await dashboard(pool, uid, 'sol');
      assert.deepEqual(s.pending, [{ day: start + DAY, generation: 1 }]);
      assert.equal(s.reports.length, 0);
      assert.equal((await history(pool, uid, 'sol')).length, 1);
    }
    assert.equal(await community(pool, 'A', 'sol', start), null);
    await configure(pool, 'A', 'sol', false, true);
    Date.now = () => start + 3 * DAY + 1;
    for (const uid of 'ABCDEF') {
      await sync(pool, uid, 'sol', load);
      await sync(pool, uid, 'sol', load);
      const s = await dashboard(pool, uid, 'sol');
      assert.equal(s.pending.length, uid === 'A' ? 0 : 1);
      assert.equal(s.reports.length, 1);
      assert.equal(s.reports[0].passed, true);
      assert.equal(s.reports[0].capital, 1000);
      assert.equal((await dashboard(pool, uid, 'meme')).reports.length, 0);
    }
    assert.ok(await community(pool, 'A', 'sol', start + 2 * DAY));
    assert.equal(await community(pool, 'A', 'sol', start + DAY), null);
    await configure(pool, 'A', 'sol', true, true);
    await sync(pool, 'A', 'sol', load);
    const runs = await history(pool, 'A', 'sol');
    assert.equal(runs.length, 2);
    assert.ok(runs[0].lineage > 0);
    assert.equal(runs[0].lineage, runs[1].lineage);
    assert.equal(runs[1].assisted, true);
    assert.equal(runs[1].memoryGeneration, 1);
    await configure(pool, 'B', 'sol', true, false);
    assert.equal(await community(pool, 'A', 'sol', start + 2 * DAY), null);
    await configure(pool, 'B', 'sol', true, true);
    assert.equal(await community(pool, 'A', 'sol', start + 2 * DAY), null);
    Date.now = () => start + 6 * DAY;
    await sync(pool, 'A', 'sol', load);
    const s = await dashboard(pool, 'A', 'sol');
    assert.equal(s.reports.length, 2);
    assert.equal(s.reports[0].capital, s.reports[1].balance);
    assert.equal((await pool.query("select xp from agents where uid='A'")).rows[0].xp, 180);
    console.log(
      '6 agents, deduplication, pause, threshold, scope, withdrawal, inheritance and two settlements OK',
    );
  } finally {
    Date.now = clock;
  }
}

const db = await PGlite.create();
const pool = { query: db.query.bind(db), connect: async () => ({ query: db.query.bind(db), release() {} }) };
try {
  await exercise(pool, db.exec.bind(db));
} finally {
  await db.close();
}
