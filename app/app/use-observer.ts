'use client';
import {useEffect,useState} from 'react';
import type {review} from '@/relay/evolution/intrahour.mjs';
type Memory={
  rows:ReturnType<typeof review>['history'];
  stale:boolean;
  report:null|{checked:number;last:number;count:number;pools:number;holds:{minutes:number;count:number;mean:number|null}[]};
};
export function useObserver(){
  const [data,set]=useState<Memory|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    async function read(){
      if(document.hidden)return;
      try{
        const res=await fetch('/api/genesis/memory',{signal:controller.signal,cache:'no-store'});
        const body:Memory=await res.json();
        if(!controller.signal.aborted)set(body);
      }catch{if(!controller.signal.aborted)set(null)}
    }
    read();
    const timer=setInterval(read,90000);
    document.addEventListener('visibilitychange',read);
    return ()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',read)};
  },[]);
  return data;
}
