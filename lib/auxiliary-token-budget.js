import {createIsolatedTokenizer} from './isolated-runtime.js';
// A separate engine per auxiliary job: another profile may run concurrently.
// Preserve the legacy conservative fallback if a model vocabulary is absent.
export const legacySummaryMeasure=messages=>messages.reduce((n,m)=>n+Buffer.byteLength(m.content)+8,0);
export const legacyAuxMeasure=messages=>messages.reduce((n,m)=>n+Math.ceil(Buffer.byteLength(m.content)/3)+6,0);
export async function auxiliaryTokenBudget(model,{tokenizer}={}){
 if(!tokenizer){
  const client=createIsolatedTokenizer(),probe=model?await client.budget(model,[]):null,local=probe?.status==='local-text';
  return {model,local,method:local?probe.engine+' · text + 6 per block; 10% reserve + 128':'UTF-8 byte upper estimate + 10% reserve',
   measure:local?async messages=>{const result=await client.budget(model,messages);if(result.status!=='local-text')throw Error('Isolated tokenizer unavailable; retry the auxiliary operation');return result.estimated}:legacySummaryMeasure,
   close:()=>client.close()};
 }
 // Preserve synchronous injected engines for deterministic unit tests.
 let engine=null;
 if(model)try{engine=await tokenizer.prepare(model)}catch{}
 return {model,local:!!engine,method:engine?engine.name+' · text + 6 per block; 10% reserve + 128':'UTF-8 byte upper estimate + 10% reserve',
  measure:engine?messages=>messages.reduce((n,m)=>n+engine.count(m.content)+6,0):legacySummaryMeasure,
  close:()=>tokenizer.close?.()};
}
