import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collect,empty,summary,readState,commit,validate} from './observer.mjs';
import {followLaunch,RateLimit} from './dex.mjs';
import sample from './snapshots/xpay-sol.json' with {type:'json'};
const now=sample.source.created+15*60000;
const first=async()=>({...sample,bars:sample.bars.slice(0,8)});
const none=async()=>({bars:[]});
test('observer stores closed windows once, persists a restart and never writes an account',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'selene-'));
 try{
  const path=join(dir,'memory.json');
  const a=await collect(await readState(path),now,first);
  await commit(a,path);
  const b=await collect(await readState(path),now+1000,first);
  assert.deepEqual(a.history,b.history);
  assert.equal(b.seen,1);
  assert.equal(summary(b,now).count,10);
  assert.equal(summary(b,now).pools,1);
  assert.equal(summary(b,now+86400000).count,0);
  assert.ok(!JSON.stringify(b).includes('wallet'));
  await writeFile(path,'{');
  await assert.rejects(readState(path));
 }finally{await rm(dir,{recursive:true})}
});
test('revisit learns even when discovery is empty, expired launches are dropped',async()=>{
 const a=await collect(empty(),now,first);
 const b=await collect(a,now+720000,none,async()=>sample);
 assert.ok(b.history.length>a.history.length);
 assert.ok(b.history.every(r=>r.at*1000<=now+720000));
 const c=await collect(b,sample.now,none,async()=>assert.fail());
 assert.equal(c.pending.length,0);
 await assert.rejects(followLaunch(sample.source,sample.now,async()=>assert.fail()));
});
test('cooldown leaves prior memory intact and invalid state is rejected',async()=>{
 const a=await collect(empty(),now,first), prior=structuredClone(a);
 await assert.rejects(collect(a,now+720000,none,async()=>{throw new RateLimit()}),RateLimit);
 assert.deepEqual(a,prior);
 assert.throws(()=>validate({...a,last:0}));
});
