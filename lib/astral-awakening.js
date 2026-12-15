// Awakening: bounded optional local retrieval. No paid requests or memory mutations.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {buildAstralFocus} from './astral-focus.js';
import {isMemoryPaused} from './memory-core.js';
import {buildDenseIndex,prepareDense,normalizeEmbedding} from './semantic-resonance.js';
import {createContinuum} from './astral-continuum.js';
import {createPassageCache,localModelKey} from './semantic-cache.js';
import {createRerankerCache,localRerankerKey} from './reranker-cache.js';
import {localRerank,rerankSynergy} from './semantic-reranker.js';
export async function awaken(input,{enabled=input.memory?.stableConfig?.awakening??(process.env.STARLIGHT_AWAKENING==='1'),timeout=8000,embed=null,bge=process.env.STARLIGHT_AWAKENING_BGE!=='0',cacheDir=join(homedir(),'.cache','starlight-resonance'),identifyE5=localModelKey,identifyBGE=localRerankerKey,rerank=localRerank}={}){
 const state=input.memory;
 if(!enabled||input.assistantOnly||input.utilityMode||isMemoryPaused(state)||state?.mode!=='chronicle'||state.stableConfig?.living!==true||!state.facts?.length)return {input,status:'inactive'};
 const started=performance.now(),signal=AbortSignal.timeout(timeout);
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
 const story=/^[a-f0-9]{32}$/.test(input.semanticStory??'')?input.semanticStory:null;
 let cache=null,pairCache=null,cacheState='disabled',rerankState='disabled',indexComplete=false;
 try{
  const focus=buildAstralFocus(input.rows,input.draft,state);
  if(!focus.denseCues.primary&&!focus.denseCues.background.length)return {input,status:'no-cue'};
  // Only use persistent vectors when identity is verified. Never trust a model
  // name or a previous worker's index. Every compilation rechecks sources.
  if(story)try{
   const modelKey=await identifyE5({signal,embed:guarded});
   cache=await createPassageCache({file:join(cacheDir,story+'.json'),modelKey,embed:guarded});cacheState='ready';
  }catch{cacheState='unavailable'}
  signal.throwIfAborted();
  const index=await buildDenseIndex(state,input.rows,{embed:cache?.embed??guarded});
  indexComplete=true;
  if(cache)try{await cache.flush()}catch{cacheState='write-unavailable'}
  const prepare=(q,docs)=>prepareDense(q,docs,{embed:guarded});
  const session=createContinuum({index,preparePrimary:prepare,prepareBackground:prepare});
  let dense=await session.prepare(focus.query,{...focus.denseCues,...focus.continuum});
  // First secure the complete E5 result; BGE is an optional bounded refinement.
  // A failed or interrupted refinement cannot replace the E5 result.
  if(bge&&focus.denseCues.primary.trim()&&dense.ranked.length&&timeout-(performance.now()-started)>500){
   rerankState='fallback';
   const crossSignal=AbortSignal.any([signal,AbortSignal.timeout(Math.max(1,Math.min(3000,Math.floor(timeout-(performance.now()-started)))))]);
   const boundedRerank=async(q,docs)=>{crossSignal.throwIfAborted();const v=await rerank(q,docs,{signal:crossSignal});crossSignal.throwIfAborted();return v};
   try{
    if(story){
     const modelKey=await identifyBGE({signal:crossSignal,rerank:boundedRerank});
     pairCache=await createRerankerCache({file:join(cacheDir,story+'-rerank.json'),modelKey,rerank:boundedRerank});
    }
    const raw={query:focus.denseCues.primary.trim(),ranked:dense.ranked,hits:dense.hits.filter(h=>h.foreground)};
    const byId=new Map(state.facts.map(f=>[f.id,f]));
    const cross=await rerankSynergy(raw,byId,{limit:24,rerank:pairCache?.rerank??boundedRerank});
    crossSignal.throwIfAborted();
    if(cross.crossEvaluated>0&&cross.hits.length){
     const hits=new Map(cross.hits.map(h=>[h.id,{...h,foreground:true}]));
     for(const h of dense.hits)if(!h.foreground&&!hits.has(h.id))hits.set(h.id,h);
     dense={...dense,hits:[...hits.values()],foregroundIds:cross.hits.map(h=>h.id),foregroundCount:cross.hits.length,backgroundIds:[...hits.values()].filter(h=>!h.foreground).map(h=>h.id),backgroundCount:[...hits.values()].filter(h=>!h.foreground).length};rerankState='synergy';
    }
   }catch{/* Keep complete E5 selection. */}
   finally{if(pairCache)try{await pairCache.flush()}catch{}}
  }
  return {input:{...input,linguistic:{...input.linguistic,dense}},status:rerankState==='synergy'?'local-synergy':'local-e5',indexed:index.length,hits:dense.hits.length,cacheState,passages:cache?.stats()??null,rerankState,pairs:pairCache?.stats()??null,ms:Math.round(performance.now()-started)};
 }catch{
  if(cache&&!indexComplete)try{await cache.flush({partial:true})}catch{cacheState='write-unavailable'}
  return {input,status:'fallback',cacheState,rerankState,passages:cache?.stats()??null};
 }
}
