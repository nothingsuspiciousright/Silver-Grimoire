import {createIsolatedTokenizer} from './isolated-runtime.js';
// A separate engine per auxiliary job: another profile may run concurrently.
// Preserve the legacy conservative fallback if a model vocabulary is absent.
export const legacySummaryMeasure=messages=>messages.reduce((n,m)=>n+Buffer.byteLength(m.content)+8,0);
export const legacyAuxMeasure=messages=>messages.reduce((n,m)=>n+Math.ceil(Buffer.byteLength(m.content)/3)+6,0);
// Audit prose is not one token per UTF-8 byte. If the requested
// vocabulary is unavailable, prefer the existing Gemma pack as an
// explicitly approximate surrogate with an extra 15% margin. Otherwise
// use the existing auxiliary byte/3 estimate (plus context reserve).
const surrogateModel='gemini-4-neon',surrogateMargin=n=>Math.ceil(n*1.15);
export async function auxiliaryTokenBudget(model,{tokenizer,signal,createClient=createIsolatedTokenizer,auditFallback=false}={}){
 signal?.throwIfAborted();
 if(!tokenizer){
  const client=createClient();let probe,selected=model,surrogate=false;try{
   probe=model?await client.budget(model,[],{signal}):null;signal?.throwIfAborted();
   if(auditFallback&&probe?.status!=='local-text'&&model!==surrogateModel){
    selected=surrogateModel;try{probe=await client.budget(selected,[],{signal})}catch(e){signal?.throwIfAborted();probe=null}
    signal?.throwIfAborted();surrogate=probe?.status==='local-text';
   }
  }catch(e){client.close();throw e}const local=probe?.status==='local-text';
  const fallback=auditFallback?legacyAuxMeasure:legacySummaryMeasure;
  return {model,local,method:local?(surrogate?'Gemma surrogate · approximate +15% · ':probe.engine+' · ')+'text + 6 per block; 10% reserve + 128':auditFallback?'Approximate UTF-8 bytes / 3 + 10% reserve':'UTF-8 byte upper estimate + 10% reserve',
   measure:local?async messages=>{signal?.throwIfAborted();const result=await client.budget(selected,messages,{signal});signal?.throwIfAborted();if(result.status!=='local-text')throw Error('Isolated tokenizer unavailable; retry the auxiliary operation');return surrogate?surrogateMargin(result.estimated):result.estimated}:fallback,
   close:()=>client.close()};
 }
 // Preserve synchronous injected engines for deterministic unit tests.
 let engine=null,surrogate=false;
 if(model)try{engine=await tokenizer.prepare(model)}catch{}
 if(!engine&&auditFallback&&model!==surrogateModel)try{engine=await tokenizer.prepare(surrogateModel);surrogate=!!engine}catch{}
 signal?.throwIfAborted();
 return {model,local:!!engine,method:engine?(surrogate?'Gemma surrogate · approximate +15% · ':engine.name+' · ')+'text + 6 per block; 10% reserve + 128':auditFallback?'Approximate UTF-8 bytes / 3 + 10% reserve':'UTF-8 byte upper estimate + 10% reserve',
  measure:engine?messages=>{const n=messages.reduce((n,m)=>n+engine.count(m.content)+6,0);return surrogate?surrogateMargin(n):n}:auditFallback?legacyAuxMeasure:legacySummaryMeasure,
  close:()=>tokenizer.close?.()};
}
