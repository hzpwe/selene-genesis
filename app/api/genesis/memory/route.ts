import {readState,summary,validate} from '@/relay/evolution/observer.mjs';
export const dynamic='force-dynamic';
const remote='https://raw.githubusercontent.com/hzpwe/selene-observer/HEAD/.selene/observer.json';
export async function GET(){
  const headers={'Cache-Control':'public, max-age=30, s-maxage=90'};
  try{
    let data;
    if(process.env.VERCEL || process.env.SELENE_OBSERVER==='github'){
      const res=await fetch(remote,{signal:AbortSignal.timeout(3800),next:{revalidate:120}});
      if(!res.ok)throw Error('Observer unavailable');
      const raw=await res.text();
      if(raw.length>550000)throw Error('Oversized observer state');
      data=validate(JSON.parse(raw));
    } else data=await readState();
    if(!data.checked)throw Error('No scans yet');
    const now=Date.now();
    const rows=data.history.filter((r:{at:number})=>r.at*1000>now-86400000&&r.at*1000<=now);
    const stale=now-data.checked>30*60000;
    return Response.json({report:summary(data,now),stale,rows:stale?[]:rows},{headers});
  }catch{
    return Response.json({report:null,stale:true,rows:[]},{headers});
  }
}
