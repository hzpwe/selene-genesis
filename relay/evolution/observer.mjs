import { review } from './intrahour.mjs';
import { scanLaunch, followLaunch, RateLimit } from './dex.mjs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const file = '.selene/observer.json';
export const empty = () => ({version:1, checked:0, seen:0, pending:[], history:[], last:0});
const day=86400000;
export function validate(data,now=Date.now()){
  if (data?.version!==1 || !Array.isArray(data.pending) || data.pending.length>16 ||
      !Array.isArray(data.history) || data.history.length>2000 ||
      ![data.checked,data.last,data.seen].every(t=>Number.isSafeInteger(t)&&t>=0&&t<=now+60000) ||
      !data.history.every(r=>typeof r?.id==='string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}:\d+:(1|5|10)$/.test(r.id)
         && [1,5,10].includes(r.minutes) && r.id.endsWith(':'+r.minutes)
         && Number.isSafeInteger(r.at) && r.at===Number(r.id.split(':')[1])+r.minutes*60
         && r.at*1000<=data.last && Number.isFinite(r.net) && r.net>=-1 && typeof r.rising==='boolean'))
    throw Error('Invalid observer state');
  return data;
}
export async function readState(path=file){
  try{return validate(JSON.parse(await readFile(/*turbopackIgnore: true*/ path,'utf8')))}
  catch(e){if(e.code==='ENOENT')return empty(); throw e}
}
export async function commit(state,path=file){
  validate(state);
  await mkdir(dirname(path),{recursive:true});
  const tmp=path+'.'+process.pid+'.tmp';
  await writeFile(tmp,JSON.stringify(state)+'\n',{mode:0o600});
  await rename(tmp,path);
}
export function summary(state,now=Date.now()){
  const rows=state.history.filter(r=>r.at*1000>now-day && r.at*1000<=now);
  return {checked:state.checked,last:state.last,seen:state.seen,count:rows.length,
    pools:new Set(rows.map(r=>r.id.split(':')[0])).size,
    holds:[1,5,10].map(minutes=>{
      const group=rows.filter(r=>r.minutes===minutes);
      return {minutes,count:group.length,mean:group.length?group.reduce((a,r)=>a+r.net,0)/group.length:null};
    })};
}
export async function collect(state,now=Date.now(),scan=scanLaunch,follow=followLaunch){
  const next={...state,checked:now,pending:state.pending.filter(p=>now-p.created<3600000),
    history:state.history.filter(r=>r.at*1000>now-day)};
  function learn(sample){
    const src=sample.source;
    if(!src || src.created>now || now-src.created>=3600000)return;
    if(sample.bars.length){
      const settled=review({...sample,now}).history;
      const map=new Map(next.history.map(r=>[r.id,r]));
      for(const row of settled)if(!map.has(row.id))map.set(row.id,row);
      next.history=[...map.values()].sort((a,b)=>a.at-b.at).slice(-2000);
      next.last=Math.max(next.last,...settled.map(r=>r.at*1000));
    }
    if(!next.pending.some(p=>p.pool===src.pool)){
      next.pending.push({pool:src.pool,created:src.created,mint:src.mint,venue:src.venue,due:now+720000});
      next.seen++;
    }
  }
  const due=next.pending.find(p=>p.due<=now);
  if(due){
    try{
      learn(await follow(due,now));
      next.pending=next.pending.map(p=>p.pool===due.pool?{...p,due:now+720000}:p);
    }catch(error){if(error instanceof RateLimit)throw error;
      next.pending=next.pending.map(p=>p.pool===due.pool?{...p,due:now+300000}:p)}
  }
  learn(await scan(fetch,now));
  next.pending=next.pending.slice(-16);
  return validate(next,now);
}
