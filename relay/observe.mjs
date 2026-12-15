import { readState, commit, collect, summary, viaSite } from './evolution/observer.mjs';
import { RateLimit } from './evolution/dex.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
// SELENE_API reads candles through the deployed site. Without it the public GeckoTerminal feed is used.
const site=process.env.SELENE_API?viaSite(process.env.SELENE_API):null;
const once=process.argv.includes('--once');
do {
  try {
    const state=await readState();
    const next=site?await collect(state,Date.now(),site.scan,site.follow,4):await collect(state);
    await commit(next);
    console.log(JSON.stringify(summary(next)));
  } catch(e) {
    console.error(e instanceof RateLimit?'Provider cooldown':'Scan failed: '+e?.message+'. Last successful memory preserved.');
    if(once)process.exitCode=1;
  }
  if(!once)await sleep(300000);
} while(!once);
