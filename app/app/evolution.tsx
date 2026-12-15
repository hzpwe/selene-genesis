'use client';
import { useState, useEffect, useRef } from 'react';
import Fingerprint, { type Genes } from './fingerprint';
type Candidate = { genes: Genes; parents: number[]; net: number; trades: number };
export type Tree = { rounds: Candidate[][]; round: number; rank: number };
const num=(n:number)=>String(n+1).padStart(2,'0');
const percent=(v:number)=>(v*100).toFixed(2)+'%';
const views=['Lineage','Orbit','Genome','Compare'] as const;
function readout(genes:Genes){
  return [['Close in range',percent(genes.minFlow)],['Stop',percent(genes.stop)],['Target',percent(genes.take)],['Max hold',Math.round(genes.maxHold)+' sec']];
}
function Spec({node,round,rank,label}:{node:Candidate;round:number;rank:number;label:string}){
 return <div className="spec"><div><small>{label}</small><h3>R{num(round)} · S{num(rank)}</h3></div>
 <Fingerprint genes={node.genes}/>
 <div className="dna-metrics">{readout(node.genes).map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}
 <div><span>Validation</span><b>{percent(node.net)}</b></div></div></div>
}
export default function Evolution({tree}:{tree:Tree}){
 const {rounds}=tree;
 const [[round,rank],pick]=useState([tree.round,tree.rank]);
 const [mode,view]=useState<typeof views[number]>('Lineage');
 const [play,auto]=useState(false);
 const [pinned,pin]=useState([0,0]);
 const field=useRef<HTMLDivElement>(null);
 const [compact,resize]=useState(false);
 useEffect(()=>{
  if(!field.current)return;
  const observer=new ResizeObserver(([entry])=>resize(entry.contentRect.width<625));
  observer.observe(field.current);
  return ()=>observer.disconnect();
 },[]);
 const node=rounds[round][rank],total=rounds.length;
 const chosen=round===tree.round && rank===tree.rank;
 const active=new Set<string>();
 function mark(r:number,k:number){
  const key=r+'-'+k;if(active.has(key))return;
  active.add(key);
  for(const p of rounds[r][k].parents)mark(r-1,p);
 }
 mark(round,rank);
 function jump(r:number,k:number){auto(false);pick([r,k])}
 useEffect(()=>{
  if(!play)return;
  const timer=setTimeout(()=>{
   if(round===total-1){auto(false);return}
   pick([round+1,Math.min(rank,rounds[round+1].length-1)]);
  },1050);
  return ()=>clearTimeout(timer);
 },[play,round,rank,total,rounds]);
 useEffect(()=>{
  const el=field.current, focus=el?.querySelector('[aria-pressed="true"]');
  if(el && focus && el.scrollWidth>el.clientWidth){
   const b=focus.getBoundingClientRect();
   el.scrollLeft+=b.x+b.width/2-el.getBoundingClientRect().x-el.clientWidth/2;
  }
 },[round,rank,mode]);
 const center=compact?210:410, mid=compact?240:210, aspect=compact?1:1.62;
 const orbit=mode==='Orbit';
 function pos(r:number,k:number){
  const n=rounds[r].length;
  if(orbit){
   const a=2*Math.PI*k/n+r*.095-Math.PI/2,rad=42+139*r/Math.max(1,total-1);
   return [center+rad*Math.cos(a)*aspect,mid+rad*Math.sin(a)];
  }
  if(compact)return [236+(k-(n-1)/2)*Math.min(50,318/Math.max(1,n-1)),34+412*r/Math.max(1,total-1)];
  return [46+728*r/Math.max(1,total-1),222+(k-(n-1)/2)*Math.min(50,324/Math.max(1,n-1))];
 }
 const last=total-1;
 const buttons=<div className="dna-controls">
  <button aria-label="Previous round" disabled={!round} onClick={()=>jump(round-1,Math.min(rank,rounds[round-1].length-1))}>‹</button>
  <button className="dna-play" aria-label={play?'Pause rounds':'Play rounds'} onClick={()=>{if(!play&&round===last)pick([0,0]);auto(!play)}}>{play?'Ⅱ':'▶'}</button>
  <button aria-label="Next round" disabled={round===last} onClick={()=>jump(round+1,Math.min(rank,rounds[round+1].length-1))}>›</button>
 </div>;
 return <div className="dna">
  <div className="dna-tools"><div className="dna-tabs">{views.map(v=><button key={v} aria-pressed={mode===v} onClick={()=>{auto(false);view(v)}}>{v}</button>)}</div>
  <span>32 rules · {total} rounds · {rounds[round].length} finalists per round</span></div>
  <div className="dna-layout">
   <div className="dna-field" ref={field}>
    {mode==='Genome'?<div className="dna-single"><Fingerprint genes={node.genes}/><small>R{num(round)} / S{num(rank)}</small></div>:
     mode==='Compare'?<div className="dna-compare">
      <Spec node={rounds[pinned[0]][pinned[1]]} round={pinned[0]} rank={pinned[1]} label="Pinned"/>
      <Spec node={node} round={round} rank={rank} label="Selected"/>
     </div>:
     <svg className="dna-tree" role="group" aria-label="Select a finalist to trace its parents" viewBox={compact?'0 0 420 480':'0 0 820 420'}>
      {rounds.map((group,r)=>{
       const [x,y]=pos(r,0);
       return orbit?<ellipse key={r} cx={center} cy={mid} rx={aspect*(42+139*r/Math.max(1,last))} ry={42+139*r/Math.max(1,last)} fill="none" stroke="#ffffff1c"/>:
       compact?<g key={r}><text x={5} y={y+5} fill={r===round?'var(--accent)':'#b2aea8'} fontSize="14">R{num(r)}</text>
       <path d={'M50 '+y+'H408'} stroke="#ffffff18" strokeDasharray="2 6" /></g>:
       <g key={r}><text x={x} y="25" textAnchor="middle" fill={r===round?'var(--accent)':'#b2aea8'} fontSize="12">R{num(r)}</text>
       <path d={'M'+x+' 39V400'} stroke="#ffffff18" strokeDasharray="2 6" /></g>
      })}
      {rounds.map((group,r)=>group.map((n,k)=>n.parents.map((parent,i)=>{
       const [x,y]=pos(r,k),[a,b]=pos(r-1,parent);
       const lit=active.has(r+'-'+k);
       const bend=orbit?(x-a)*.53:54;
       return <g key={r+'-'+k+'-'+i} stroke={lit?'var(--accent)':'#b3a799'} fill="none" opacity={lit?1:.42}>
        {(lit?[-11,-7,-4,-1,0,1,4,7,11]:[-3,0,3]).map(d=>
         <path key={d} d={compact&&!orbit?'M'+a+' '+b+' C'+(a+d)+' '+(b+29)+','+(x-d)+' '+(y-29)+','+x+' '+y:'M'+a+' '+b+' C'+(a+bend)+' '+(b+d*2)+','+(x-bend)+' '+(y-d*2)+','+x+' '+y} opacity={d===0?1:.35} strokeWidth={d===0?1.15:.7}/>)}
        </g>
      })))}
      {rounds.map((group,r)=>group.map((n,k)=>{
       const [x,y]=pos(r,k),selected=round===r&&rank===k,lit=active.has(r+'-'+k);
       const size=selected?20:lit?14:10;
       return <g className="dna-node" tabIndex={0} role="button" aria-label={'Round '+(r+1)+', strategy '+(k+1)} aria-pressed={selected} key={r+'-'+k} transform={'translate('+x+','+y+')'} onClick={()=>jump(r,k)}
        onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();jump(r,k)}}}>
        <circle r={orbit?10:21} fill="transparent"/>
        <circle r={size} fill={lit?'var(--tint)':'#111110'} stroke={lit?'var(--accent)':'#8c8477'} strokeWidth={.7}/>
        {Array.from({length:11},(_,i)=><ellipse key={i} rx={size*(.84+n.genes.stop*21)} ry={size*(.2+15*n.genes.take)} transform={'rotate('+i*(11.2+n.genes.minFlow*8)+')'} stroke={lit?'var(--accent)':'#dfd4c3'} fill="none" opacity={lit?.94:.67} strokeWidth=".67"/>)}
        {selected&&<path d="M-23 -15v-8h8M15 -23h8v8M-23 15v8h8M15 23h8v-8" stroke="var(--accent)" fill="none"/>}
       </g>
      }))}
     </svg>}
   </div>
   <aside>
    <div><small>{chosen?'Test candidate':'Validation finalist'}</small><h3>Round {num(round)} <span>/ {total}</span></h3></div>
    {mode==='Lineage'||mode==='Orbit'?<Fingerprint genes={node.genes}/>:null}
    <div className="dna-stats"><div><small>Validation</small><strong>{percent(node.net)}</strong></div><div><small>Trades</small><strong>{node.trades}</strong></div></div>
    <div className="dna-metrics">{readout(node.genes).map(([key,value])=><div key={key}><span>{key}</span><b>{value}</b></div>)}</div>
    <div className="dna-foot">
     <button onClick={()=>{if(mode==='Compare'){pin([round,rank]);jump(tree.round,tree.rank)}else{pin([round,rank]);jump(chosen?0:tree.round,chosen?0:tree.rank);view('Compare')}}}>{mode==='Compare'?'Pin selected':'Compare ↗'}</button>
     <button disabled={chosen} onClick={()=>jump(tree.round,tree.rank)}>{chosen?'Test pick ✓':'Show test pick'}</button>
    </div>
   </aside>
  </div>
  <div className="dna-bar">{buttons}<input type="range" min={0} max={last} step="1" value={round} aria-label="Round" onChange={e=>jump(+e.target.value,Math.min(rank,rounds[+e.target.value].length-1))}/>
   <label>Strategy <select aria-label="Finalist" value={rank} onChange={e=>jump(round,+e.target.value)}>{rounds[round].map((_,k)=><option value={k} key={k}>{num(k)}</option>)}</select></label>
  </div>
 </div>
}
