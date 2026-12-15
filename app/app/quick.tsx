'use client';
import { useState } from 'react';
import Execution from './execution';

const key='selene:quick:1';
const defaults=[
 [.05,.1,.15,.25,.3,.5,.75,1,10,25,50,100,15,33,66,75],
 [.01,.02,.03,.04,.05,.06,.08,.1,5,10,15,20,25,50,75,100],
 [.1,.2,.3,.4,.5,.6,.8,1,10,20,30,40,50,60,80,100],
];
function valid(row:number[]){
 return Array.isArray(row)&&row.length===16&&row.every((v,i)=>Number.isFinite(v)&&v>0&&v<=(i<8?1000:100)&&String(v).length<=7);
}
function load(){
 try{
  const v=JSON.parse(localStorage.getItem(key)||'null');
  if([0,1,2].includes(v?.index)&&Array.isArray(v.rows)&&v.rows.length===3&&v.rows.every(valid))return v as {index:number;rows:number[][]};
 }catch{}
 return {index:0,rows:defaults};
}
const fmt=(n:number)=>Number(n.toFixed(5)).toString();
type Props={
 symbol:string;cash:number;value:number;pnl:number;slip:number;fixed:number;buyLock:string;sellLock:string;
 status?:string;replay?:boolean;order:(sell:boolean,amount:number)=>void;
};
export default function Quick({symbol,cash,value,pnl,slip,fixed,buyLock,sellLock,status,replay,order}:Props){
 const [book,setBook]=useState(load);
 const {index,rows}=book;
 const [draft,edit]=useState<string[]|null>(null);
 const [notice,report]=useState('');
 const [hint,preview]=useState('');
 function save(next:typeof book){
  setBook(next);report('');preview('');
  try{localStorage.setItem(key,JSON.stringify(next))}catch{report('Presets saved for this view only')}
 }
 function apply(){
  if(!draft)return;
  const row=draft.map(v=>Number(v.replace(',','.')));
  if(!valid(row)){report('Use positive values up to 1000 SOL or 100% (max 7 characters).');return}
  save({index,rows:rows.map((r,i)=>i===index?row:r)});edit(null);
 }
 return <div className="qp">
  <div className="qp-head">
   {[0,1,2].map(i=><button key={i} disabled={!!draft} aria-pressed={i===index} onClick={()=>save({index:i,rows})}>P{i+1}</button>)}
   {draft?<><button onClick={apply}>Save</button><button onClick={()=>{edit(null);report('')}}>Cancel</button></>:<button aria-label="Edit presets" title="Edit presets" onClick={()=>{edit(rows[index].map(String));preview('');report('')}}>✎</button>}
   <Execution practice={false}/>
  </div>
  {[false,true].map(sell=><section className={sell?'qp-sell':'qp-buy'} key={String(sell)}>
    <div className="qp-label"><b>{sell?'Sell':'Buy'} <span>{sell?symbol:'SOL'}</span></b><span>{sell?'Position':replay?'Available':'Budget left'}　<b>{fmt(sell?value:cash)} SOL</b></span></div>
    <div className="qp-grid">{rows[index].slice(sell?8:0,sell?16:8).map((n,i)=>{
     const j=sell?i+8:i;
     const gross=sell?value*n/100:n, fee=gross*.01+fixed;
     const lock=(sell?sellLock:buyLock)||(!sell&&n>cash?'Insufficient SOL':replay&&fee>=gross?'Fees exceed size':'');
     const label=sell?'Sell '+n+'% of '+symbol:'Buy '+symbol+' · '+n+' SOL';
     const cost=()=>preview(lock||(!replay&&sell?'Sell '+n+'% · Includes price impact':'Est. fee '+fmt(fee)+' SOL · '+(sell?'Net ≈ '+fmt(gross-fee):'Spend '+fmt(replay?n:n+fee))+' SOL'));
     return draft?<input key={j} aria-label={(sell?'Sell':'Buy')+' preset '+(i+1)} inputMode="decimal" value={draft[j]} onChange={e=>{const s=e.target.value;if(/^\d*[.,]?\d*$/.test(s))edit(draft.map((v,k)=>k===j?s:v))}}/>:
       <button key={j} aria-label={label} title={lock||label} disabled={!!lock} onFocus={cost} onMouseEnter={cost} onBlur={()=>preview('')} onMouseLeave={()=>preview('')} onClick={()=>{preview('');order(sell,n)}}>{n}{sell?'%':''}</button>
    })}</div>
  </section>)}
  <div className="qp-info"><span>Slip {slip}%</span><span>{replay?'Fee':'Buy fee'} 1% + {fmt(fixed)} SOL</span></div>
  <div className="qp-note" role="status">{notice||(draft?'Edit buy amounts in SOL and sell percentages.':hint||status||buyLock||'One click · Simulated orders only')}</div>
  <div className="qp-result"><span>{replay?'Portfolio':'Position'} <b>{fmt(replay?cash+value:value)} SOL</b></span><span>{replay?'Total':'Open'} P&amp;L <b style={{color:pnl<0?'#ff808d':'#65dbac'}}>{pnl>0?'+':''}{fmt(pnl)} SOL</b></span></div>
 </div>
}
