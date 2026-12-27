import {createIsolatedTokenizer} from './isolated-runtime.js';
// A separate engine per auxiliary job: another profile may run concurrently.
// Preserve the legacy conservative fallback if a model vocabulary is absent.
export const legacySummaryMeasure=messages=>messages.reduce((n,m)=>n+Buffer.byteLength(m.content)+8,0);
export const legacyAuxMeasure=messages=>messages.reduce((n,m)=>n+Math.ceil(Buffer.byteLength(m.content)/3)+6,0);
export async function auxiliaryTokenBudget(model,{tokenizer,signal,createClient=createIsolatedTokenizer}={}){
 signal?.throwIfAborted();
 if(!tokenizer){
  const client=createClient();let probe;try{probe=model?await client.budget(model,[],{signal}):null;signal?.throwIfAborted()}catch(e){client.close();throw e}const local=probe?.status==='local-text';
  return {model,local,method:local?probe.engine+' · text + 6 per block; 10% reserve + 128':'UTF-8 byte upper estimate + 10% reserve',
   measure:local?async messages=>{signal?.throwIfAborted();const result=await client.budget(model,messages,{signal});signal?.throwIfAborted();if(result.status!=='local-text')throw Error('Isolated tokenizer unavailable; retry the auxiliary operation');return result.estimated}:legacySummaryMeasure,
   close:()=>client.close()};
 }
 // Preserve synchronous injected engines for deterministic unit tests.
 let engine=null;
 if(model)try{engine=await tokenizer.prepare(model)}catch{}
 signal?.throwIfAborted();
 return {model,local:!!engine,method:engine?engine.name+' · text + 6 per block; 10% reserve + 128':'UTF-8 byte upper estimate + 10% reserve',
  measure:engine?messages=>messages.reduce((n,m)=>n+engine.count(m.content)+6,0):legacySummaryMeasure,
  close:()=>tokenizer.close?.()};
}
