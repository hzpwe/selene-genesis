import { scanLaunch, firstHourReplay, followLaunch, RateLimit } from '@/relay/evolution/dex.mjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function sign(body:string, secret:string) {
  return createHmac('sha256', secret).update('selene:paper:v1:' + body).digest('base64url');
}

export async function GET(req: Request) {
  const params=new URL(req.url).searchParams;
  const key=process.env.COINGECKO_API_KEY?.trim();
  const provider=!key?'GeckoTerminal':process.env.COINGECKO_PLAN?.trim().toLowerCase()==='demo'?'CoinGecko Demo':'CoinGecko Pro';
  const headers={'Cache-Control':'public, max-age=10, s-maxage=30'};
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
      return Response.json({...await followLaunch(source,now),provider},{headers});
    }
    const scan=await scanLaunch(undefined,undefined,params.get('wide')==='1'?24:8);
    function signed(source:unknown){
      if(!key || !source) return null;
      const body=Buffer.from(JSON.stringify(source)).toString('base64url');
      return body+'.'+sign(body,key);
    }
    const watch=scan.watch.map(({volume,cap,liquidity,...p})=>({...p,volume,cap,liquidity,ticket:signed(p)}));
    return Response.json({...scan,watch,provider,ticket:signed(scan.source)},{headers});
  } catch (e) {
    return Response.json({ error: e instanceof RateLimit ? 'cooldown' : 'unavailable' },
      {status:e instanceof RateLimit ? 429 : 503, headers:{'Retry-After':'60','Cache-Control':'no-store'}});
  }
}
