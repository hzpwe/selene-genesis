import { scanLaunch, secondBars, firstHourReplay, followLaunch, RateLimit } from '@/relay/evolution/dex.mjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function sign(body:string, secret:string) {
  return createHmac('sha256', secret).update('selene:paper:v1:' + body).digest('base64url');
}

async function accounts(mint:string){
  const secret=process.env.HELIUS_API_KEY;
  if(!secret)throw Error('RPC unavailable');
  async function rpc(method:string) {
    const r=await fetch('https://mainnet.helius-rpc.com/?api-key='+encodeURIComponent(secret!),{
      method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(7000),
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:[mint,{commitment:'confirmed'}]}),next:{revalidate:90}
    });
    const data=await r.json();
    if(!r.ok||!data.result?.value)throw Error('RPC failed');
    return data.result.value;
  }
  const [accounts,supply]=await Promise.all([rpc('getTokenLargestAccounts'),rpc('getTokenSupply')]);
  const total=Number(supply.amount);
  if(!(total>0&&Number.isFinite(total)))throw Error('Invalid token supply');
  return accounts.map((a:any)=>({address:a.address,pct:100*Number(a.amount)/total}))
    .filter((a:any)=>a.pct>0&&a.pct<=100).slice(0,12);
}

export async function GET(req: Request) {
  const params=new URL(req.url).searchParams;
  const key=process.env.COINGECKO_API_KEY?.trim();
  const provider=!key?'GeckoTerminal':process.env.COINGECKO_PLAN?.trim().toLowerCase()==='demo'?'CoinGecko Demo':'CoinGecko Pro';
  const headers={'Cache-Control':'public, max-age=5, s-maxage=15'};
  try {
    if(params.get('replay')==='1') return Response.json(await firstHourReplay(),{headers});
    const ticket=params.get('follow');
    if(ticket!==null){
      const [body,mac,extra]=ticket.split('.');
      if(!key || ticket.length>1600 || !body || extra!==undefined || !mac || !/^[\w-]{43}$/.test(mac) ||
        !timingSafeEqual(Buffer.from(mac),Buffer.from(sign(body,key)))) return Response.json({error:'invalid ticket'},{status:400});
      const source=JSON.parse(Buffer.from(body,'base64url').toString());
      const now=Date.now();
      if(now>=source.created+3600000) return Response.json({error:'expired'},{status:410});
      if(params.get('view')==='seconds'){
        const bars=await secondBars(source,now);
        return Response.json({bars,now,provider},{headers:{'Cache-Control':'public, max-age=1, s-maxage=5'}});
      }
      if(params.get('view')==='accounts')return Response.json({accounts:await accounts(source.mint)},{headers:{'Cache-Control':'public, max-age=60, s-maxage=90'}});
      return Response.json({...await followLaunch(source,now),provider},{headers});
    }
    const scan=await scanLaunch();
    function signed(source:unknown){
      if(!key || !source) return null;
      const body=Buffer.from(JSON.stringify(source)).toString('base64url');
      return body+'.'+sign(body,key);
    }
    const watch=scan.watch.map(p=>({...p,ticket:signed(p)}));
    return Response.json({...scan,watch,provider,ticket:signed(scan.source)},{headers});
  } catch (e) {
    return Response.json({ error: e instanceof RateLimit ? 'cooldown' : 'unavailable' },
      {status:e instanceof RateLimit ? 429 : 503, headers:{'Retry-After':'60','Cache-Control':'no-store'}});
  }
}
