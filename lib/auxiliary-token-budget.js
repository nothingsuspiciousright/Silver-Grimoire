import {createIsolatedTokenizer} from './isolated-runtime.js';
import {tokenizerFamily} from './local-tokenizer.js';
// Same final estimate used by ordinary Spectrum compilation when no vocabulary
// is available. UTF-8 bytes are not tokens, especially for Cyrillic and JSON.
// This is an estimate, never a provider's exact tokenizer or a hard upper bound.
export const approximateAuxMeasure=messages=>messages.reduce((n,m)=>n+Math.ceil(Buffer.byteLength(m.content)/3)+6,0);
export const APPROXIMATE_AUX_METHOD='Approximate UTF-8 bytes / 3 + 6 per block; 10% reserve + 128';
export const auxiliaryReserve=context=>context-Math.floor(context*.9)+128;
const surrogateModel='gemini-4-neon',surrogateMargin=n=>Math.ceil(n*1.15);
const useSurrogate=model=>tokenizerFamily(model)!=='gemma';
const method=(engine,surrogate)=>engine?(surrogate?'Gemma surrogate · approximate +15% · ':engine+' · ')+'text + 6 per block; 10% reserve + 128':APPROXIMATE_AUX_METHOD;
// Every auxiliary stage uses native model vocabulary, then an explicitly
// approximate installed Gemma surrogate, then the shared cheap estimate. A
// failed known Gemma pack is not probed twice. Keep one measurement mode for
// the whole operation; a later worker failure cannot silently change its fit.
export async function auxiliaryTokenBudget(model,{tokenizer,signal,createClient=createIsolatedTokenizer}={}){
 signal?.throwIfAborted();
 if(!tokenizer){
  const client=createClient();let probe,selected=model,surrogate=false;try{
   probe=model?await client.budget(model,[],{signal}):null;signal?.throwIfAborted();
   if(probe?.status!=='local-text'&&useSurrogate(model)){
    selected=surrogateModel;try{probe=await client.budget(selected,[],{signal})}catch(e){signal?.throwIfAborted();probe=null}
    signal?.throwIfAborted();surrogate=probe?.status==='local-text';
   }
  }catch(e){client.close();throw e}const local=probe?.status==='local-text';
  return {model,tokenizerModel:local?selected:null,local,method:method(local?probe.engine:null,surrogate),
   measure:local?async messages=>{signal?.throwIfAborted();const result=await client.budget(selected,messages,{signal});signal?.throwIfAborted();if(result.status!=='local-text')throw Error('Isolated tokenizer unavailable; retry the auxiliary operation');return surrogate?surrogateMargin(result.estimated):result.estimated}:approximateAuxMeasure,
   close:()=>client.close()};
 }
 // Synchronous injected engines remain useful for deterministic tests.
 let engine=null,selected=model,surrogate=false;
 if(model)try{engine=await tokenizer.prepare(model)}catch{}
 if(!engine&&useSurrogate(model)){selected=surrogateModel;try{engine=await tokenizer.prepare(selected);surrogate=!!engine}catch{}}
 signal?.throwIfAborted();
 return {model,tokenizerModel:engine?selected:null,local:!!engine,method:method(engine?.name,surrogate),
  measure:engine?messages=>{const n=messages.reduce((n,m)=>n+engine.count(m.content)+6,0);return surrogate?surrogateMargin(n):n}:approximateAuxMeasure,
  close:()=>tokenizer.close?.()};
}
