'use client';
import {useEffect,useState} from 'react';
import {account,arm,settle} from '@/relay/evolution/live-paper.mjs';
import {review} from '@/relay/evolution/intrahour.mjs';
import {paperFill} from '@/relay/evolution/paper-fill.mjs';
import Quick from './quick';
import {tradeProfile} from './term';
import LaunchChart,{clock,price,type Bar} from './launch-chart';
import './first-hour.css';

type Pair={mint:string;pool:string;name:string;created:number;venue:string;ticket:string};
type Feed={source:Pair;watch:Pair[];now:number;bars:Bar[];provider:string;ticket:string};
type Manual={cash:number;units:number;pair:Pair|null;log:string[];pending:null|{sell:boolean;amount:number;due:number;price:number;settings:ReturnType<typeof tradeProfile>}};
const initial:Manual={cash:1,units:0,pair:null,log:[],pending:null};
const api='/api/genesis/first-hour';
const sol=(n:number)=>Number(n.toFixed(7))+' SOL';
const id='selene:forward:v1';
function restore(){
  try{return JSON.parse(sessionStorage.getItem(id)||'null')}catch{return null}
}
async function request(ticket?:string):Promise<Feed>{
  const res=await fetch(api+(ticket?'?follow='+encodeURIComponent(ticket):''),{cache:'no-store',signal:AbortSignal.timeout(25000)});
  if(!res.ok)throw Error(res.status===410?'First hour ended':res.status===429?'CoinGecko cooldown':'Feed unavailable');
  return res.json();
}
export default function NewPairs(){
  const [book,setBook]=useState<any>(()=>restore()?.auto||account());
  const [enabled,toggle]=useState<boolean>(()=>restore()?.enabled??true);
  const [manual,setManual]=useState<Manual>(()=>restore()?.manual||initial);
  const [pick,choose]=useState<Pair|null>(null);
  const [feed,show]=useState<Feed|null>(null);
  const [watch,list]=useState<Pair[]>([]);
  const [notice,report]=useState('Scanning Solana…');

  const [settings,change]=useState(tradeProfile);
  const [now,tick]=useState(Date.now);
  const pinned=manual.pair||pick;
  useEffect(()=>{
    try{sessionStorage.setItem(id,JSON.stringify({manual,auto:book,enabled}))}catch{}
  },[manual,book,enabled]);
  useEffect(()=>{
    const refresh=()=>change(tradeProfile());
    window.addEventListener('selene:execution',refresh);
    const interval=setInterval(()=>tick(Date.now()),5000);
    return ()=>{clearInterval(interval);window.removeEventListener('selene:execution',refresh)};
  },[]);
  useEffect(()=>{
    let stop=false,timer:ReturnType<typeof setTimeout>;
    let memory:ReturnType<typeof review>['history']=[];
    try{const prior=JSON.parse(localStorage.getItem('selene:sol-window:v1')||'[]');if(Array.isArray(prior))memory=prior.slice(-2000)}catch{}
    async function poll(){
      try{
        if(document.hidden)return;
        const live=await request();
        if(stop)return;
        const candidates=live.watch||[];
        const sorted=[...candidates].sort((a,b)=>Number(b.pool===live.source?.pool)-Number(a.pool===live.source?.pool));
        list(sorted.filter((p,i)=>sorted.findIndex(q=>q.mint===p.mint)===i));
        const at=Date.now();
        const latest=live.source?.pool;
        const cache=new Map<string,Promise<Feed>>();
        function get(ticket:string,pool:string){
          if(pool===latest && live.bars?.length)return Promise.resolve(live);
          if(!cache.has(pool))cache.set(pool,request(ticket));
          return cache.get(pool)!;
        }
        if(live.source && live.bars?.length){
          const result=review(live,memory);
          memory=result.history;
          try{localStorage.setItem('selene:sol-window:v1',JSON.stringify(memory))}catch{}
          if(enabled&&!book.order)setBook((b:any)=>arm(b,live,result.moves.at(-1),at));
        }else if(!book.order)setBook((b:any)=>({...b,note:'Waiting for a new SOL pair with closed candles'}));
        if(book.order){
          const x=book.order;
          try{
            const held=await get(x.ticket,x.source.pool);
            if(stop)return;
            setBook((b:any)=>settle(b,held,Date.now()));
          }catch{
            if(!stop)setBook((b:any)=>Date.now()-x.source.created>=3600000&&!x.buy?{...b,order:null,note:'Expired entry · no fill recorded'}:{...b,note:'No exit quote · new entries suspended'});
          }
        }
        if(stop)return;
        const data=pinned?await get(pinned.ticket,pinned.pool):live;
        if(stop)return;
        const pair=pinned||(data.source?{...data.source,ticket:data.ticket}:null);
        show(pair?{...data,source:pair}:null);
        report(!pair?'Waiting for eligible SOL pools':!data.bars.length?'Waiting for the first closed minute':'');
        setManual(m=>{
          const p=m.pending;
          if(!p||!pair||m.pair?.pool!==pair.pool||data.now<p.due*1000)return m;
          const candle=data.bars.find(b=>b.t===p.due);
          const finish=(msg:string)=>({...m,pending:null,pair:m.units?m.pair:null,log:[msg,...m.log].slice(0,20)});
          if(!candle)return data.now>(p.due+120)*1000?finish('Cancelled · missing candle'):m;
          const f=paperFill({cash:m.cash,units:m.units,sell:p.sell,amount:p.amount,
            bar:{t:p.due-60,price:p.price},next:{t:p.due,open:candle.price},created:pair!.created,settings:p.settings});
          if(f.error)return finish(f.error);
          return {cash:f.cash!,units:f.units!,pair:f.units?m.pair:null,pending:null,
            log:[clock(p.due)+' UTC · '+(p.sell?'Sold ':'Bought ')+pair!.name+' @ '+price(f.px!)+' · Fee '+sol(f.fee!),...m.log].slice(0,20)};
        });
      }catch(e){if(!stop)report((e instanceof Error?e.message:'Feed unavailable')+' · retry in 1 min')}
      finally{if(!stop)timer=setTimeout(poll,60000)}
    }
    poll();
    return ()=>{stop=true;clearTimeout(timer)};
  },[pinned?.pool,enabled,book.order?.ticket]);
  const last=feed?.bars.at(-1),pair=feed?.source;
  const stale=!last||!pair?.ticket||!!notice||now-last.t*1000>=120000||now>=pair.created+3540000;
  const lock=manual.pending?'Queued for '+clock(manual.pending.due)+' UTC':stale?'Waiting for fresh price':'';
  const value=manual.units*(last?.price||0);
  function order(sell:boolean,amount:number){
    if(lock||!last||!pair||Date.now()-last.t*1000>=120000)return;
    const due=Math.floor(Date.now()/60000)*60+60;
    setManual(m=>m.pending?m:{...m,pair,pending:{sell,amount,due,price:last.price,settings}});

  }
  const x=book.order;
  return <section className="sol-replay">
    <div className="fh-actions" style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:14}}>
      <button disabled={!!manual.pair} aria-pressed={!pinned} onClick={()=>{if(pick){choose(null);show(null);report('Scanning Solana…')}}}>Auto select</button>
      {watch.map(p=><button key={p.pool} disabled={!!manual.pair||!p.ticket} aria-pressed={p.pool===pair?.pool}
        onClick={()=>{if(p.pool!==pinned?.pool){choose(p);show(null);report('Loading candles…')}}}>{p.name}</button>)}
    </div>
    <div className="sol-grid"><div>
      <header><div><small>{feed?.provider||'Solana'} · 1m candles · Paper only</small>
      <h2>{pair?.name||'New pairs'} / SOL</h2></div>
      {last&&<strong>{price(last.price)}</strong>}</header>
      {feed&&last&&<LaunchChart bars={feed.bars}/>}
      <p role="status">{notice||(last?('Closed '+clock(last.t)+' UTC · '+(stale?'Waiting for fresh price':'Next minute close fills') ):'Scanning…')}</p>
      {pair&&<a href={'https://www.geckoterminal.com/solana/pools/'+pair.pool} target="_blank" rel="noreferrer">Data by CoinGecko ↗</a>}
      <div className="fh-log">
        <h3>SELENE · Auto paper {enabled?'ON':'OFF'}</h3>
        <div className="fh-actions"><button onClick={()=>toggle(!enabled)}>{enabled?'Pause entries':'Enable auto paper'}</button>
        <button onClick={()=>{if(window.confirm('Clear this simulated auto account and its history?'))setBook(account())}}>Reset auto</button></div>
        <p>Cash {sol(book.cash)} · 0.05 SOL per trade · 1% each side · 5% entry cap</p>
        <p>{!enabled&&!x?'Paused':book.note}</p>
        {x&&<p>{x.source.name} / SOL · {x.count} samples · mean {(x.mean*100).toFixed(2)}% · {x.buy?'Bought @ '+price(x.buy):'Entry '+clock(x.entry)} · Exit {clock(x.exit)} UTC</p>}
        <p>Separate simulation on the scanner’s pick while this tab is visible. No wallet orders. A missing exit blocks new entries.</p>
        {book.trades.slice(0,8).map((t:any)=><p key={t.pool+t.entry}>{t.name} · {clock(t.entry)}–{clock(t.exit)} UTC · {price(t.buy)} → {price(t.sell)} · Fees {sol(t.fees)} · Net {sol(t.net)}</p>)}
      </div>
    </div><aside><Quick symbol={pair?.name||'Token'} cash={manual.cash} value={value} pnl={manual.cash+value-1}
      slip={settings.slip} fixed={settings.prio+settings.tip} replay order={order} buyLock={lock}
      sellLock={lock||(!manual.units?'No position':'')} status={lock||manual.log[0]||'Manual paper · next minute close'}/>
      <div className="fh-actions"><button onClick={()=>{if(window.confirm('Reset the manual paper balance and clear orders?')){setManual(initial);choose(null)}}}>Reset manual</button></div>
      {manual.log.slice(0,5).map((s,i)=><p key={i}>{s}</p>)}
    </aside></div>
  </section>;
}
