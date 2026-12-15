import { scanLaunch, firstHourReplay, followLaunch, RateLimit } from '@/relay/evolution/dex.mjs';
import { issue, redeem } from '@/lib/ticket';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req: Request) {
  const params=new URL(req.url).searchParams;
  const key=process.env.COINGECKO_API_KEY?.trim();
  const provider=!key?'GeckoTerminal':process.env.COINGECKO_PLAN?.trim().toLowerCase()==='demo'?'CoinGecko Demo':'CoinGecko Pro';
  const headers={'Cache-Control':'public, max-age=10, s-maxage=30'};
  try {
    if(params.get('replay')==='1') return Response.json(await firstHourReplay(),{headers});
    const ticket=params.get('follow');
    if(ticket!==null){
      const source=redeem(ticket);
      if(!source) return Response.json({error:'invalid ticket'},{status:400});
      const now=Date.now();
      if(now>=source.created+3600000) return Response.json({error:'expired'},{status:410});
      return Response.json({...await followLaunch(source,now),provider},{headers});
    }
    const scan=await scanLaunch(undefined,undefined,params.get('wide')==='1'?24:8);
    const watch=scan.watch.map(({volume,cap,liquidity,...p})=>({...p,volume,cap,liquidity,ticket:issue(p)}));
    return Response.json({...scan,watch,provider,ticket:issue(scan.source)},{headers});
  } catch (e) {
    return Response.json({ error: e instanceof RateLimit ? 'cooldown' : 'unavailable' },
      {status:e instanceof RateLimit ? 429 : 503, headers:{'Retry-After':'60','Cache-Control':'no-store'}});
  }
}
