import { readState, commit, collect, summary } from './evolution/observer.mjs';
import { RateLimit } from './evolution/dex.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
const once=process.argv.includes('--once');
do {
  try {
    const next=await collect(await readState());
    await commit(next);
    console.log(JSON.stringify(summary(next)));
  } catch(e) {
    console.error(e instanceof RateLimit?'Provider cooldown':'Scan failed. Last successful memory preserved.');
    if(once)process.exitCode=1;
  }
  if(!once)await sleep(300000);
} while(!once);
