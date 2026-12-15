'use client';
import {useEffect,useRef,useState} from 'react';
import {forward,fresh,record,MISTAKES} from '@/relay/evolution/darwin.mjs';
import {useEvolution,type Account} from './use-evolution';
import {GENE} from './genes';
import {paperFill} from '@/relay/evolution/paper-fill.mjs';
import Quick from './quick';
import {tradeProfile} from './term';
import LaunchChart,{clock,pct,price,type Bar} from './launch-chart';
import './first-hour.css';

type Pair={mint:string;pool:string;name:string;created:number;venue:string;ticket:string;cap?:number;change5?:number};
type Tape=Pair&{seen:number;done:boolean;bars:number[][]};
const account=():Account=>({...fresh().account,start:1,equity:1} as Account);
type Feed={source:Pair;watch:Pair[];now:number;bars:Bar[];provider:string;ticket:string};
type Manual={cash:number;units:number;pair:Pair|null;log:string[];pending:null|{sell:boolean;amount:number;due:number;price:number;settings:ReturnType<typeof tradeProfile>}};
const initial:Manual={cash:1,units:0,pair:null,log:[],pending:null};
const api='/api/genesis/first-hour';
const sol=(n:number)=>Number(n.toFixed(7))+' SOL';
const id='selene:forward:v2';
function restore(){
  try{return JSON.parse(sessionStorage.getItem(id)||'null')}catch{return null}
}
async function request(ticket?:string):Promise<Feed>{
  const res=await fetch(api+(ticket?'?follow='+encodeURIComponent(ticket):''),{cache:'no-store',signal:AbortSignal.timeout(25000)});
  if(!res.ok)throw Error(res.status===410?'First hour ended':res.status===429?'CoinGecko cooldown':'Feed unavailable');
  return res.json();
}
// Coins people really trade right now. Falls back to the plain list of new pools.
async function coins():Promise<Pair[]>{
  const res=await fetch('/api/genesis/alive',{signal:AbortSignal.timeout(20000)});
  if(res.ok)return ((await res.json()).coins as Pair[]).filter(p=>p.ticket);
  return (await request()).watch.filter(p=>p.ticket);
}
export default function NewPairs(){
  const {state:mind}=useEvolution(),champion=mind?.champion;
  const tapes=useRef(new Map<string,Tape>()),opened=useRef(Date.now());
  const [book,setBook]=useState<Account>(()=>restore()?.auto||account());
  const ledger=useRef(book),stay=useRef<Pair|null>(null);ledger.current=book;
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
    async function poll(){
      try{
        if(document.hidden)return;
        const found=await coins(),at=Date.now();
        if(stop)return;
        list(found.slice(0,10));
        const cache=new Map<string,Promise<Feed>>();
        const get=(p:{pool:string;ticket?:string})=>{
          if(!cache.has(p.pool))cache.set(p.pool,request(p.ticket));
          return cache.get(p.pool)!;
        };
        // Your copy of Selene trades the champion genome on the coins this tab can see.
        const open=ledger.current.open;
        for(const p of found)if(!tapes.current.has(p.pool))tapes.current.set(p.pool,{...p,seen:at,done:false,bars:[]});
        for(const p of open)if(!tapes.current.has(p.pool))tapes.current.set(p.pool,{...(p as any),mint:'',venue:'',ticket:p.ticket!,seen:p.signal*1000,done:false,bars:[]});
        if(champion&&(enabled||open.length)){
          const held=new Set(open.map(p=>p.pool));
          const due=[...tapes.current.values()].filter(t=>!t.done&&(held.has(t.pool)||enabled&&at-t.created<champion.genes.maxAge*60000+90000))
            .sort((a,b)=>Number(held.has(b.pool))-Number(held.has(a.pool))||b.created-a.created).slice(0,8);
          await Promise.all(due.map(async t=>{try{tapes.current.set(t.pool,record(t,await get(t)) as Tape)}catch{if(at-t.created>3500000)tapes.current.set(t.pool,{...t,done:true})}}));
          if(stop)return;
          const me={...champion,since:enabled?Math.max(opened.current,champion.since):Infinity};
          const next=forward({...fresh(),account:ledger.current,champion:me},[...tapes.current.values()],Date.now()).account as Account;
          ledger.current=next;setBook(next);
        }
        if(tapes.current.size>80)for(const [k,t] of tapes.current)if(t.done||at-t.created>3600000)tapes.current.delete(k);
        const lead=ledger.current.open[0];
        // Stay on one coin instead of jumping to whatever is busiest this second.
        if(stay.current&&at-stay.current.created>900000)stay.current=null;
        const pair:Pair|null=pinned||(lead?tapes.current.get(lead.pool)||null:null)||stay.current||found[0]||null;
        if(!pinned&&!lead)stay.current=pair;
        if(!pair){show(null);report('No coin passes the first screen right now. Checking again in 30 seconds.');return}
        const data=await get(pair);
        if(stop)return;
        show({...data,source:pair});
        report(!data.bars.length?'Waiting for the first closed minute':'');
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
      }catch(e){if(!stop)report((e instanceof Error?e.message:'Feed unavailable')+' · retry in 30 s')}
      finally{if(!stop)timer=setTimeout(poll,30000)}
    }
    poll();
    return ()=>{stop=true;clearTimeout(timer)};
  },[pinned?.pool,enabled,champion?.id]);
  const last=feed?.bars.at(-1),pair=feed?.source;
  const stale=!last||!pair?.ticket||!!notice||now-last.t*1000>=120000||now>=pair.created+3540000;
  const lock=manual.pending?'Queued for '+clock(manual.pending.due)+' UTC':stale?'Waiting for fresh price':'';
  const value=manual.units*(last?.price||0);
  function order(sell:boolean,amount:number){
    if(lock||!last||!pair||Date.now()-last.t*1000>=120000)return;
    const due=Math.floor(Date.now()/60000)*60+60;
    setManual(m=>m.pending?m:{...m,pair,pending:{sell,amount,due,price:last.price,settings}});

  }
  const gain=book.equity/book.start-1;
  const trades=book.open.filter(p=>p.pool===pair?.pool).concat(book.closed.filter(p=>p.pool===pair?.pool));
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
      {feed&&last&&<LaunchChart bars={feed.bars} entries={trades.map(t=>t.start+60)}/>}
      <p role="status">{notice||(last?('Closed '+clock(last.t)+' UTC · '+(stale?'Waiting for fresh price':'Next minute close fills') ):'Scanning…')}</p>
      {pair&&<a href={'https://www.geckoterminal.com/solana/pools/'+pair.pool} target="_blank" rel="noreferrer">Data by CoinGecko ↗</a>}
      <div className="fh-log">
        <h3>Selene {enabled?'is trading':'is paused'} <span>{champion?'genome '+champion.id+', generation '+mind!.generation:'waiting for the first champion'}</span></h3>
        <div className="fh-actions"><button onClick={()=>{if(!enabled)opened.current=Date.now();toggle(!enabled)}}>{enabled?'Pause entries':'Let her trade'}</button>
        <button onClick={()=>{if(window.confirm('Clear this simulated account and its history?')){ledger.current=account();setBook(account());opened.current=Date.now()}}}>Reset</button></div>
        <p>{champion?<>Your copy starts with 1 paper SOL and follows the fittest genome: buys between {GENE.minAge.show(champion.genes.minAge)} and {GENE.maxAge.show(champion.genes.maxAge)}, stop {GENE.stop.show(champion.genes.stop)}, target {GENE.take.show(champion.genes.take)}. When evolution finds a better genome, your copy switches to it.</>
          :'Evolution is still recording its first coins. Your copy starts trading as soon as a champion is chosen.'}</p>
        <p>Account {book.equity.toFixed(4)} SOL ({pct(gain)}) · {book.trades?book.wins+' of '+book.trades+' trades won':enabled&&champion?'watching '+watch.length+' coins for an entry':'no trades yet'}</p>
        {book.open.map(p=><p key={p.pool+p.signal}>{p.name} · in since {clock(p.start)} UTC @ {price(p.entry)} · now {pct(p.net)} after costs</p>)}
        {book.closed.slice(0,8).map(t=><p key={t.pool+t.signal}>{t.name} · {clock(t.start)}–{clock(t.end!)} UTC · <b className={t.net>=0?'win':'loss'}>{pct(t.net)}</b>{t.mistake?' · '+(MISTAKES as Record<string,{label:string}>)[t.mistake]?.label:''}</p>)}
        <p>Runs while this tab is open. Paper only. Each side costs 1.5% in fees and slippage.</p>
      </div>
    </div><aside><Quick symbol={pair?.name||'Token'} cash={manual.cash} value={value} pnl={manual.cash+value-1}
      slip={settings.slip} fixed={settings.prio+settings.tip} replay order={order} buyLock={lock}
      sellLock={lock||(!manual.units?'No position':'')} status={lock||manual.log[0]||'Manual paper · next minute close'}/>
      <div className="fh-actions"><button onClick={()=>{if(window.confirm('Reset the manual paper balance and clear orders?')){setManual(initial);choose(null)}}}>Reset manual</button></div>
      {manual.log.slice(0,5).map((s,i)=><p key={i}>{s}</p>)}
    </aside></div>
  </section>;
}
