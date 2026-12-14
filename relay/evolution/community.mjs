import { genome, bounds } from './core.mjs';
import { DAY } from './market.mjs';

export const forwardSchema = `
create table if not exists genesis_settings (
 uid text references agents(uid), scope text check(scope in ('sol','meme')),
 active boolean not null, sharing_since timestamptz, primary key(uid,scope)
);
create table if not exists genesis_forward (
 uid text, scope text, day bigint check(day%86400000=0), generation int not null,
 locked timestamptz not null default clock_timestamp() check(locked < to_timestamp(day/1000)),
 genes text not null, report text, contribution text,
 primary key(uid,scope,day),
 foreign key(uid,scope,generation) references genesis_usdc_runs(uid,scope,generation)
);
create index if not exists genesis_contributors on genesis_forward(scope,day) where contribution is not null;
`;

// One vote per other consenting account. Quantise the mean to 20 steps per gene.
export function blend(samples) {
  if (samples.length < 5) return null;
  return genome(
    Object.fromEntries(
      Object.entries(bounds).map(([k, [lo, hi]]) => {
        const mean = samples.reduce((sum, g) => sum + genome(g)[k], 0) / samples.length;
        return [k, lo + (Math.round(((mean - lo) * 20) / (hi - lo)) * (hi - lo)) / 20];
      }),
    ),
  );
}

export async function community(db, uid, scope, day) {
  if (scope === 'dex') return null;
  const { rows } = await db.query(
    `select distinct on (f.uid) f.contribution
 from genesis_forward f join genesis_settings s using(uid,scope)
 where f.scope=$1 and f.uid<>$2 and f.day<$3 and f.day>=$4
 and f.contribution is not null and s.sharing_since<=f.locked
 and exists(select 1 from genesis_settings where uid=$2 and scope=$1 and sharing_since is not null)
 order by f.uid,f.day desc`,
    [scope, uid, day, day - 30 * DAY],
  );
  return blend(rows.map((r) => JSON.parse(r.contribution)));
}
