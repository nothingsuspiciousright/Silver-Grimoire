// Awakening: bounded, optional local retrieval before the ordinary compiler.
// No new facts, no cloud requests, no change to memory allocation.
import {buildAstralFocus} from './astral-focus.js';
import {isMemoryPaused} from './memory-core.js';
import {buildDenseIndex,prepareDense,normalizeEmbedding} from './semantic-resonance.js';
import {createContinuum} from './astral-continuum.js';
export async function awaken(input,{enabled=process.env.STARLIGHT_AWAKENING==='1',timeout=8000,embed=null}={}){
 const state=input.memory;
 if(!enabled||input.assistantOnly||input.utilityMode||isMemoryPaused(state)||state?.mode!=='chronicle'||state.stableConfig?.living!==true||!state.facts?.length)return {input,status:'inactive'};
 const signal=AbortSignal.timeout(timeout);
 const local=embed??(async texts=>{
  const response=await fetch('http://127.0.0.1:18765/v1/embeddings',{method:'POST',redirect:'error',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'multilingual-e5-small',input:texts})});
  if(!response.ok)throw Error('Local embeddings unavailable');
  const data=(await response.json()).data;
  if(!Array.isArray(data)||data.length!==texts.length)throw Error('Invalid embedding response');
  const ordered=[...data].sort((a,b)=>a.index-b.index);
  if(ordered.some((x,i)=>x.index!==i))throw Error('Invalid embedding order');
  return ordered.map(x=>normalizeEmbedding(x.embedding));
 });
 const guarded=async texts=>{signal.throwIfAborted();const v=await local(texts);signal.throwIfAborted();return v};
 try{
  const focus=buildAstralFocus(input.rows,input.draft,state);
  if(!focus.denseCues.primary&&!focus.denseCues.background.length)return {input,status:'no-cue'};
  const index=await buildDenseIndex(state,input.rows,{embed:guarded});
  const prepare=(q,docs)=>prepareDense(q,docs,{embed:guarded});
  const session=createContinuum({index,preparePrimary:prepare,prepareBackground:prepare});
  const dense=await session.prepare(focus.query,{...focus.denseCues,...focus.continuum});
  return {input:{...input,linguistic:{...input.linguistic,dense}},status:'local-e5',indexed:index.length,hits:dense.hits.length};
 }catch{return {input,status:'fallback'};}
}
