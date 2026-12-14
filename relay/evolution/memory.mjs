import {createHash} from 'node:crypto';
import {genome} from './core.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function generationRecord({generation,genes,datasetId,parentIds=[],metrics,previous=null}){
 if(!Number.isInteger(generation)||generation<0||typeof datasetId!=='string'||!datasetId)throw new Error('Invalid generation');
 const body={version:1,generation,genes:genome(genes),datasetId,parentIds:[...parentIds],metrics:{trades:metrics?.trades??null,return:metrics?.return??null,drawdown:metrics?.drawdown??null},previous};
 for(const v of Object.values(body.metrics))if(v!==null&&!Number.isFinite(v))throw new Error('Invalid metric');
 return {...body,id:hash(body)};
}
export function verifyHistory(records){
 let previous=null;
 for(const record of records){const {id,...body}=record;if(body.previous!==previous||hash(body)!==id)return false;previous=id;}
 return true;
}
// Adapter requires atomic compare-and-append, scoped to authenticated owner on server.
export async function appendGeneration(store,owner,record){
 if(!owner||!verifyHistory([{...record,previous:null}])&&record.previous===null)throw new Error('Invalid record');
 const {id,...body}=record;if(hash(body)!==id)throw new Error('Invalid hash');
 return store.compareAndAppend(owner,record.previous,record);
}
