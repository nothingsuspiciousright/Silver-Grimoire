import {journalDenseDocuments,buildJournalDenseIndex,prepareJournalDense} from './world-pulse/journal-resonance.mjs';
import {worldPulseEnabled} from './world-pulse/adapter.mjs';
// Awakening: bounded optional local retrieval. No paid requests or memory mutations.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {buildAstralFocus} from './astral-focus.js';
import {isMemoryPaused,originalArchivePool,originalArchiveDenseRows,prevolumeNotesCatalog} from './memory-core.js';
import {rankOriginalArchivePool,originalDenseCue} from './original-archive-recall.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
import {buildDenseIndex,prepareDense,prepareDenseMapping,fuseEvidenceViews,normalizeEmbedding} from './semantic-resonance.js';
import {createContinuum} from './astral-continuum.js';
import {createPassageCache,localModelKey} from './semantic-cache.js';
import {createRerankerCache,localRerankerKey} from './reranker-cache.js';
import {searchOriginalSemanticIndex,searchAnchoredSourceContext,hasOriginalSemanticIndex} from './original-semantic-index.js';
import {rankPrevolumeNotes} from './prevolume-note-chest.js';
import {rankPsycheSemantic} from './psyche-semantic.js';
import {localRerank,rerankSynergy,synergyAgreement,preserveAgreedRanks} from './semantic-reranker.js';
// Explicit multi-part questions need independent evidence, not just a
// greatest-scoring single answer. Only recognized named topics qualify;
// prose with a conjunction or an unrelated question must not open a lane.
export function compoundQuestionCue(text,entities=[]){
 const q=String(text??'').replace(/\u2800/gu,' ').trim();
 if(!q.includes('?')||!matchedSearchNames(q,nominaSearchNames(entities)).size)return false;
 return /\?[^?]*\?/u.test(q)||/\b(?:and|but)\s+(?:what|who|when|where|why|which|how|did|does|is|are)\b/iu.test(q)||/(?:^|[\s,;])(?:и|а|но)\s+(?:что|кто|кого|кому|где|куда|откуда|когда|почему|зачем|как|какой|какая|какие|какое|сколько)(?=[\s?])/iu.test(q);
}
export async function awaken(input,{enabled=input.memory?.stableConfig?.awakening??(process.env.STARLIGHT_AWAKENING==='1'),timeout,embed=null,bge=process.env.STARLIGHT_AWAKENING_BGE!=='0',cacheDir=join(homedir(),'.cache','starlight-resonance'),identifyE5=localModelKey,identifyBGE=localRerankerKey,rerank=localRerank,createPairs=createRerankerCache}={}){
 const state=input.memory;
 if(input.skipOptionalAwakening===true)return {input,version:1,status:'fallback',reason:'compiler-deadline',ms:0};
 const chestEnabled=bge===true&&(input.experimentalNoteChest===true||state?.prevolumeNotesEnabled===true);
 const originalEnabled=bge===true&&!!(input.sharedMemoryAllocator===true||state?.sharedAllocatorEnabled===true)&&!!state?.volumes?.length;
 // Source-context fallback belongs to the existing opt-in unified selector.
 const sourceContextEnabled=originalEnabled&&!!state?.facts?.length&&input.experimentalSourceContext!==false;
 timeout=Number.isFinite(timeout)?timeout:originalEnabled||chestEnabled?(sourceContextEnabled?16500:14000):8000;
 if(Number.isFinite(input.awakeningBudgetMs))timeout=Math.max(1,Math.min(timeout,Math.floor(input.awakeningBudgetMs)));
 const hasJournal=Array.isArray(input.rows)&&worldPulseEnabled(state)&&input.rows.some(r=>typeof r?.mes==='string'&&r.mes.includes('<!--SC_WORLD_DELTA'));
 const inactive=!enabled?'disabled':input.assistantOnly?'assistant-only':input.utilityMode?'utility':isMemoryPaused(state)?'memory-paused':state?.mode!=='chronicle'?'chronicle-off':state.stableConfig?.living!==true?'living-off':!state.facts?.length&&!hasJournal&&!originalEnabled&&!chestEnabled?'no-facts':null;
 if(inactive)return {input,version:1,status:'inactive',reason:inactive,ms:0};
 const started=performance.now(),signal=AbortSignal.timeout(timeout),deadline=started+timeout;
 // Keep time for returning semantic results; never start a disposable write
 // after the shared deadline, even when a shorter stage has just timed out.
 const flushCache=(cache,options={})=>{if(signal.aborted||performance.now()>=deadline-250)return Promise.resolve();return cache.flush({...options,signal,deadline})};
 const local=embed??(async (texts,{signal:requestSignal=signal}={})=>{
  const response=await fetch('http://127.0.0.1:18765/v1/embeddings',{method:'POST',redirect:'error',signal:requestSignal,headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'multilingual-e5-small',input:texts})});
  if(!response.ok)throw Error('Local embeddings unavailable');
  const data=(await response.json()).data;
  if(!Array.isArray(data)||data.length!==texts.length)throw Error('Invalid embedding response');
  const ordered=[...data].sort((a,b)=>a.index-b.index);
  if(ordered.some((x,i)=>x.index!==i))throw Error('Invalid embedding order');
  return ordered.map(x=>normalizeEmbedding(x.embedding));
 });
 const guarded=async (texts,requestSignal=signal)=>{signal.throwIfAborted();requestSignal.throwIfAborted();const v=await local(texts,{signal:requestSignal});requestSignal.throwIfAborted();return v};
 const story=/^[a-f0-9]{32}$/.test(input.semanticStory??'')?input.semanticStory:null;
 let cache=null,pairCache=null,modelKey=null,bgeModelKey=null,sourceState='not-attempted',sourcePassages=null,wideningState='not-attempted',wideAdded=0,compoundRankPreserved=0,cacheState='disabled',rerankState='disabled',indexComplete=false,stage='focus',rerankReason=bge?'not-attempted':'disabled',crossRanked=[],e5Ranked=[],e5Hits=[],finalHits=[];
 const elapsed=()=>Math.round(performance.now()-started);
 // IDs and numeric scores only: no prompt, query, source quotes, model paths
 // or raw exception text in immutable diagnostics. Cap the historical report.
 const report=()=>{
  const selected=new Map(finalHits.map(h=>[h.id,h])),admitted=new Map(e5Hits.map(h=>[h.id,h])),cross=new Map(crossRanked.map((h,i)=>[h.id,{rank:i+1,score:h.crossScore}]));
  const rows=e5Ranked.map((h,i)=>({id:h.id,e5Rank:i+1,similarity:h.similarity}));
  const known=new Set(rows.map(h=>h.id));
  for(const h of [...e5Hits,...finalHits])if(!known.has(h.id)){known.add(h.id);rows.push({id:h.id,similarity:h.similarity})}
  const visible=rows.slice(0,240);
  for(const h of rows.slice(240))if(selected.has(h.id)||admitted.has(h.id)||cross.has(h.id)){const i=visible.findLastIndex(x=>!selected.has(x.id)&&!admitted.has(x.id)&&!cross.has(x.id));if(i>=0)visible[i]=h}
  return {total:rows.length,truncated:rows.length>visible.length,items:visible.map(h=>{
   const e=admitted.get(h.id),c=cross.get(h.id),v=selected.get(h.id);
   return {...h,e5Admitted:!!e,e5Lane:e?(e.foreground?'primary':'background'):null,bgeRank:c?.rank??null,bgeScore:c?.score??null,admitted:!!v,lane:v?(v.foreground?'primary':'background'):null,view:v?.view??null,sourceRank:v?.sourceRank??null,sourceSimilarity:v?.sourceSimilarity??null,wide:v?.wide===true,score:v?.score??null};
  })};
 };
 try{
  const focus=buildAstralFocus(input.rows,input.draft,state);
  if(!focus.denseCues.primary&&!focus.denseCues.background.length)return {input,version:1,status:'no-cue',reason:'no-cue',ms:elapsed()};
  // Only use persistent vectors when identity is verified. Never trust a model
  // name or a previous worker's index. Every compilation rechecks sources.
  stage='e5-identity';
  if(story)try{
   modelKey=await identifyE5({signal,embed:guarded,memoFile:join(cacheDir,'model-digests','e5.json')});
   cache=await createPassageCache({file:join(cacheDir,story+'.json'),modelKey,embed:guarded,signal,deadline});cacheState='ready';
  }catch{cacheState='unavailable'}
  signal.throwIfAborted();
  stage='e5-index';
  const index=await buildDenseIndex(state,input.rows,{embed:cache?.embed??guarded});
  indexComplete=true;
  if(cache)try{await flushCache(cache)}catch{cacheState='write-unavailable'}
  stage='e5-query';
  const prepare=(q,docs)=>prepareDense(q,docs,{embed:guarded});
  const session=createContinuum({index,preparePrimary:prepare,prepareBackground:prepare});
  let dense=await session.prepare(focus.query,{...focus.denseCues,...focus.continuum});
  e5Ranked=dense.ranked;e5Hits=dense.hits;finalHits=dense.hits;let e5Priority=e5Hits.filter(h=>h.foreground);
  if(bge)rerankReason=!focus.denseCues.primary.trim()?'no-primary':!dense.ranked.length?'no-candidates':'time-budget';
  // First secure the complete E5 result; BGE is an optional bounded refinement.
  // A failed or interrupted refinement cannot replace the E5 result.
  if(bge&&focus.denseCues.primary.trim()&&dense.ranked.length&&timeout-(performance.now()-started)>500){
   rerankState='fallback';rerankReason='model-identity';
   const crossWindow=Math.max(1,Math.min(3000,Math.floor(timeout-(performance.now()-started)))),crossStarted=performance.now();
   const crossSignal=AbortSignal.any([signal,AbortSignal.timeout(crossWindow)]);
   const boundedRerank=async(q,docs)=>{crossSignal.throwIfAborted();const v=await rerank(q,docs,{signal:crossSignal});crossSignal.throwIfAborted();return v};
   try{
    if(story){
     bgeModelKey=await identifyBGE({signal:crossSignal,rerank:boundedRerank,memoFile:join(cacheDir,'model-digests','bge.json')});
     pairCache=await createPairs({file:join(cacheDir,story+'-rerank.json'),modelKey:bgeModelKey,rerank:boundedRerank,signal:crossSignal,deadline});
    }
    rerankReason='evaluation';
    const raw={query:focus.denseCues.primary.trim(),ranked:dense.ranked,hits:dense.hits.filter(h=>h.foreground)};
    const byId=new Map(state.facts.map(f=>[f.id,f]));
    // This memo is query-local and complements the optional persistent
    // cache. Widening does not evaluate the first 24 pairs a second time.
    const memo=new Map(),evaluate=async(q,docs)=>{
     crossSignal.throwIfAborted();
     const missing=[...new Set(docs.filter(text=>!memo.has(text)))];
     if(missing.length){
      const values=await (pairCache?.rerank??boundedRerank)(q,missing);
      if(!Array.isArray(values)||values.length!==missing.length||values.some(v=>!Number.isFinite(v)))throw Error('Invalid BGE scores');
      missing.forEach((text,i)=>memo.set(text,values[i]));
     }
     crossSignal.throwIfAborted();return docs.map(text=>memo.get(text));
    };
    const cross=await rerankSynergy(raw,byId,{limit:24,rerank:evaluate});
    crossSignal.throwIfAborted();
    crossRanked=cross.crossRanked??[];rerankReason=cross.crossSkipped??(cross.crossEvaluated?'abstained':'no-eligible-pairs');
    if(cross.crossEvaluated>0&&cross.hits.length){
     const hits=new Map(cross.hits.map(h=>[h.id,{...h,foreground:true}]));
     for(const h of dense.hits)if(!h.foreground&&!hits.has(h.id))hits.set(h.id,h);
     // Complete the ordinary result before trying optional wider search.
     // A timeout, abstention or model failure leaves the narrow result intact.
     rerankState='synergy';rerankReason=null;
     if(synergyAgreement(raw,cross))wideningState='agreement';
     else if(raw.ranked.length<=24)wideningState='small-pool';
     else if(!raw.hits.length)wideningState='no-e5-admissions';
     else if(crossWindow-(performance.now()-crossStarted)<=500)wideningState='deferred';
     else{
      try{
       const wide=await rerankSynergy(raw,byId,{limit:48,rerank:evaluate});
       crossSignal.throwIfAborted();
       for(const h of wide.hits??[])if(h.view==='cross'&&!hits.has(h.id)){hits.set(h.id,{...h,foreground:true,wide:true});wideAdded++;}
       // Include wider numeric diagnostics; never alter narrow scores or ranks.
       if(wide.crossRanked?.length)crossRanked=wide.crossRanked;
       wideningState='complete';
      }catch{wideningState=crossSignal.aborted?'deadline':'fallback';}
     }
     const values=[...hits.values()],foreground=values.filter(h=>h.foreground),background=values.filter(h=>!h.foreground);
     dense={...dense,hits:values,foregroundIds:foreground.map(h=>h.id),foregroundCount:foreground.length,backgroundIds:background.map(h=>h.id),backgroundCount:background.length};
    }
   }catch{rerankReason=crossSignal.aborted?'deadline':rerankReason==='model-identity'?'model-identity-unavailable':'evaluation-failed';/* Keep complete E5 selection. */}
   finally{if(pairCache)try{await flushCache(pairCache)}catch{}}
  }
  // Optional exact-source refinement runs only after a complete ordinary
  // E5/BGE result. Separate passage cache avoids evicting the fact vectors
  // or making a cold source archive a prerequisite for normal generation.
  const remaining=timeout-(performance.now()-started);
  if(focus.denseCues.primary.trim()&&index.length&&remaining>500&&(cache||index.length<=40)){
   let sourceCache=null,complete=false;
   const sourceSignal=AbortSignal.any([signal,AbortSignal.timeout(Math.max(1,Math.min(2500,Math.floor(remaining))))]);
   const check=async texts=>{sourceSignal.throwIfAborted();const vectors=await guarded(texts,sourceSignal);sourceSignal.throwIfAborted();return vectors};
   try{
    if(cache&&modelKey)sourceCache=await createPassageCache({file:join(cacheDir,story+'-source.json'),modelKey,embed:check,signal:sourceSignal,deadline});
    const passage=async texts=>{sourceSignal.throwIfAborted();const vectors=await (sourceCache?.embed??check)(texts);sourceSignal.throwIfAborted();return vectors};
    const mappedIndex=await buildDenseIndex(state,input.rows,{baseIndex:index,includeSources:true,embed:passage});
    complete=true;
    const mapped=await prepareDenseMapping(focus.denseCues.primary.trim(),mappedIndex,{embed:check});
    sourceSignal.throwIfAborted();
    // Reuse the already completed fact admissions. Independent source
    // rankings can add at most three candidates, even if the model would
    // return slightly different fact scores on repeated inference.
    const fusion=fuseEvidenceViews({query:mapped.query,ranked:e5Ranked,hits:e5Hits.filter(h=>h.foreground)},{ranked:mapped.sourceRanked});
    e5Priority=fusion.hits;
    const hits=new Map();
    if(rerankState==='synergy'){
     // BGE evaluated assertions, not source quotations. Preserve the
     // independent source lane's actual rank within the existing shared
     // foreground cap; do not let an unevaluated quote lose its priority.
     // Neither lane can erase accepted candidates or expand the token budget.
     for(const h of dense.hits)hits.set(h.id,h);
     for(const h of fusion.hits)if(h.view==='source'&&!hits.has(h.id))hits.set(h.id,{...h,foreground:true});
    }else{
     for(const h of fusion.hits)hits.set(h.id,{...h,foreground:true});
     for(const h of dense.hits)if(!h.foreground&&!hits.has(h.id))hits.set(h.id,h);
    }
    const values=[...hits.values()],foreground=values.filter(h=>h.foreground),background=values.filter(h=>!h.foreground);
    dense={...dense,hits:values,sourceRanked:mapped.sourceRanked,foregroundIds:foreground.map(h=>h.id),backgroundIds:background.map(h=>h.id),foregroundCount:foreground.length,backgroundCount:background.length};
    sourceState='complete';
   }catch{sourceState=sourceSignal.aborted?'deadline':'fallback'}
   finally{if(sourceCache)try{await flushCache(sourceCache,{partial:!complete});sourcePassages=sourceCache.stats()}catch{sourceState=sourceState==='complete'?'complete-cache-unavailable':sourceState}}
  }else sourceState='deferred';
  if(rerankState==='synergy'&&compoundQuestionCue(focus.denseCues.primary,state.entities??[])){
   const retained=preserveAgreedRanks(dense.hits,e5Priority);dense={...dense,hits:retained.hits};compoundRankPreserved=retained.promoted;
  }
  // Independent provisional journal lane. Finish verified evidence first;
  // the existing local model and its own bounded passage cache are reused.
  // A cold/timed-out pass yields no partial rankings, but completed batches
  // survive as disposable cached vectors for subsequent compilations.
  let journalDense=null,journalState='inactive',journalIndexed=0,journalPassages=null;
  if(hasJournal&&focus.denseCues.primary.trim()){
   const remaining=timeout-(performance.now()-started);
   journalState='deferred';
   if(remaining>250){
    let journalCache=null,complete=false;
    const journalSignal=AbortSignal.any([signal,AbortSignal.timeout(Math.min(2000,Math.max(1,Math.floor(remaining))))]);
    const check=async texts=>{journalSignal.throwIfAborted();const v=await guarded(texts,journalSignal);journalSignal.throwIfAborted();return v};
    try{
     const docs=journalDenseDocuments(input.rows);
     if(docs.length&&(story&&modelKey||docs.length<=40)){
      if(story&&modelKey)journalCache=await createPassageCache({file:join(cacheDir,story+'-journal.json'),modelKey,embed:check,signal:journalSignal,deadline});
      const jIndex=await buildJournalDenseIndex(input.rows,{docs,embed:async texts=>{journalSignal.throwIfAborted();const v=await (journalCache?.embed??check)(texts);journalSignal.throwIfAborted();return v}});
      complete=true;journalIndexed=jIndex.length;
      journalDense=await prepareJournalDense(focus.query,jIndex,{...focus.denseCues,embed:check});
      journalSignal.throwIfAborted();journalState='complete';
     }
    }catch{journalDense=null;journalState=journalSignal.aborted?'deadline':'fallback'}
    finally{if(journalCache)try{await flushCache(journalCache,{partial:!complete});journalPassages=journalCache.stats()}catch{}}
   }
  }
  // The note chest can be queried even before a first accepted volume. Its
  // cache contains local vectors for exact source-bound proposals, never
  // promoted facts. Failure leaves the compiler's ordinary lexical chest.
  let prevolumeNotes=null,noteChestState=chestEnabled?'deferred':'inactive',psycheDense=null,psycheDenseState=chestEnabled?'deferred':'inactive';
  if(chestEnabled&&focus.denseCues.primary.trim()&&focus.denseCues.primary.length<=600&&timeout-(performance.now()-started)>1000){
   const windowMs=Math.max(1,Math.min(6000,Math.floor(timeout-(performance.now()-started)))),noteDeadline=performance.now()+windowMs;
   const window=AbortSignal.any([signal,AbortSignal.timeout(windowMs)]);
   const check=async texts=>{window.throwIfAborted();const v=await guarded(texts,window);window.throwIfAborted();return v};
   const cross=async(q,docs)=>{window.throwIfAborted();const v=await rerank(q,docs,{signal:window});window.throwIfAborted();return v};
   let noteCache=null;
   try{
    const catalog=prevolumeNotesCatalog(state,input.rows,{replacementPending:input.replacementPending===true&&['swipe','regenerate'].includes(input.generationType),psychePrimary:focus.psycheCue,linguistic:input.linguistic});
    const cacheForNotes=async()=>{if(!noteCache&&story&&modelKey)noteCache=await createPassageCache({file:join(cacheDir,story+'-prevolume-notes.json'),modelKey,embed:check,signal:window,deadline,entryLimit:1024,byteLimit:8*1024*1024});};
    const queryMemo=new Map();
    const embeddings=async texts=>{
     if(texts.every(t=>t.startsWith('passage: '))&&noteCache)return noteCache.embed(texts);
     if(texts.length===1&&texts[0].startsWith('query: ')){if(!queryMemo.has(texts[0]))queryMemo.set(texts[0],await check(texts));return queryMemo.get(texts[0]);}
     return check(texts);
    };
    if(catalog.entries.length&&(story&&modelKey||catalog.entries.length<=40)){
     await cacheForNotes();prevolumeNotes=await rankPrevolumeNotes(focus.denseCues.primary,catalog,{embed:embeddings,rerank:cross,signal:window});noteChestState='complete';
    }else noteChestState='no-candidates';
    // Reuse the same bounded slot, models, cache and query embedding only
    // when the ordinary chest abstained and has spare passage capacity.
    // A dense failure never discards a completed ordinary result.
    if(catalog.psychePool&&!prevolumeNotes?.hits.length&&catalog.entries.length<=16&&!window.aborted&&noteDeadline-performance.now()>1200&&timeout-(performance.now()-started)>1000){
     try{
      const pool=catalog.psychePool();psycheDenseState=pool.reason;
      if(pool.entries.length&&noteDeadline-performance.now()>1000){await cacheForNotes();psycheDense=await rankPsycheSemantic(pool,{embed:embeddings,rerank:cross,signal:window,deadline:noteDeadline});psycheDenseState='complete';}else if(pool.entries.length)psycheDenseState='deadline';
     }catch{psycheDense=null;psycheDenseState=window.aborted?'deadline':'fallback';}
    }
   }catch{prevolumeNotes=null;noteChestState=window.aborted?'deadline':'fallback'}
   finally{if(noteCache)try{await flushCache(noteCache,{partial:true})}catch{}}
  }
  // Independent original-source semantic confirmation, separate from
  // the existing exact AUDITED-quotation view. It is optional and shares
  // the overall Awakening deadline; a cold/slow phone never waits for a
  // full semantic reindex of the story.
  let originalArchive=null,originalState=originalEnabled?'deferred':'inactive',originalPoolCount=0,sharedOriginalPairs=null;
  // Both original-source lanes use the same verified model and file. Load
  // it once per compilation, but give each lane its own cancellation window.
  async function originalPairCache(cross,window){
   if(!story||!bgeModelKey)return null;
   if(!sharedOriginalPairs)sharedOriginalPairs=await createPairs({file:join(cacheDir,story+'-original-rerank.json'),modelKey:bgeModelKey,rerank:cross,signal:window,deadline});
   return sharedOriginalPairs;
  }
  const stageRerank=(pairs,cross,window)=>pairs?((q,docs)=>pairs.rerank(q,docs,{rerank:cross,signal:window})):cross;
  if(originalEnabled&&bge&&focus.denseCues.primary.trim()&&focus.denseCues.primary.length<=600&&timeout-(performance.now()-started)>1200){
   let sourceVectors=null,sourcePairs=null;
   const window=AbortSignal.any([signal,AbortSignal.timeout(Math.max(1,Math.min(3500,Math.floor(timeout-(performance.now()-started)))) )]);
   const check=async texts=>{window.throwIfAborted();const v=await guarded(texts,window);window.throwIfAborted();return v};
   const cross=async(q,docs)=>{window.throwIfAborted();const v=await rerank(q,docs,{signal:window});window.throwIfAborted();return v};
   try{
    const pool=originalArchivePool(state,input.rows,{primary:focus.denseCues.primary,sceneText:focus.sceneText,linguistic:input.linguistic,replacementPending:input.replacementPending===true&&['swipe','regenerate'].includes(input.generationType)});
    originalPoolCount=pool.length;
    if(pool.length){
     if(story&&modelKey)sourceVectors=await createPassageCache({file:join(cacheDir,story+'-original-candidates.json'),modelKey,embed:check,signal:window,deadline,entryLimit:768,byteLimit:8*1024*1024});
     // Reuse the already verified BGE model identity, not another
     // model-file hash or the earlier evaluation's expired deadline.
     if(story&&bgeModelKey)try{sourcePairs=await originalPairCache(cross,window)}catch{}
     const embeddings=async texts=>texts.every(t=>t.startsWith('passage: '))&&sourceVectors?sourceVectors.embed(texts):check(texts);
     originalArchive=await rankOriginalArchivePool(focus.denseCues.primary,pool,{embed:embeddings,rerank:stageRerank(sourcePairs,cross,window),signal:window});
     originalState='complete';
    }else originalState='no-candidates';
   }catch{originalArchive=null;originalState=window.aborted?'deadline':'fallback'}
   finally{if(sourceVectors)try{await flushCache(sourceVectors,{partial:true})}catch{}if(sourcePairs)try{await flushCache(sourcePairs)}catch{}}
  }
  // A separately warmed, query-independent index supplies candidates
  // even when no lexical anchor overlaps. Only complete local BGE
  // confirmation plus exact live-source validation can enter the hand.
  let originalArchiveDense=null,originalDenseState=originalEnabled?'deferred':'inactive';
  if(originalEnabled&&story&&modelKey&&focus.denseCues.primary.length<=600&&timeout-(performance.now()-started)>700){
   const window=AbortSignal.any([signal,AbortSignal.timeout(Math.max(1,Math.min(5000,Math.floor(timeout-(performance.now()-started)))))]);
   const check=async texts=>{window.throwIfAborted();const v=await guarded(texts,window);window.throwIfAborted();return v};
   const cross=async(q,docs)=>{window.throwIfAborted();const v=await rerank(q,docs,{signal:window});window.throwIfAborted();return v};
   let pairs=null;
   try{
    if(!await hasOriginalSemanticIndex({cacheDir,story,modelKey}))originalDenseState='no-index';
    else{
    window.throwIfAborted();
    const catalog=originalArchiveDenseRows(state,input.rows,{replacementPending:input.replacementPending===true&&['swipe','regenerate'].includes(input.generationType),sourceContext:sourceContextEnabled});
    if(originalDenseCue(focus.denseCues.primary,catalog.entities,input.linguistic)){
     if(!bgeModelKey)bgeModelKey=await identifyBGE({signal:window,rerank:cross,memoFile:join(cacheDir,'model-digests','bge.json')});
     if(bgeModelKey)try{pairs=await originalPairCache(cross,window)}catch{}
     originalArchiveDense=await searchOriginalSemanticIndex(catalog,focus.denseCues.primary,{cacheDir,story,modelKey,embed:check,rerank:stageRerank(pairs,cross,window),signal:window});
     originalDenseState='complete';
     if(sourceContextEnabled&&!originalArchiveDense.hits.length&&!window.aborted&&timeout-(performance.now()-started)>1000){
      const sourceWindow=AbortSignal.any([signal,AbortSignal.timeout(Math.max(1,Math.min(3000,Math.floor(timeout-(performance.now()-started)))))]);
      const sourceEmbed=async texts=>{sourceWindow.throwIfAborted();const v=await guarded(texts,sourceWindow);sourceWindow.throwIfAborted();return v};
      const sourceRerank=async(q,docs)=>{sourceWindow.throwIfAborted();const v=await rerank(q,docs,{signal:sourceWindow});sourceWindow.throwIfAborted();return v};
      try{const source=await searchAnchoredSourceContext(catalog,focus.denseCues.primary,{cacheDir,story,modelKey,embed:sourceEmbed,rerank:sourceRerank,signal:sourceWindow,factRanks:dense.ranked});originalArchiveDense.widening.sourceContext={state:source.state,candidates:source.candidates};if(source.hit)originalArchiveDense.hits.push(source.hit)}catch{originalArchiveDense.widening.sourceContext={state:sourceWindow.aborted?'deadline':'fallback',candidates:0}}
     }
    }else originalDenseState='no-cue';
    }
   }catch{originalArchiveDense=null;originalDenseState=window.aborted?'deadline':'fallback'}
   finally{if(pairs)try{await flushCache(pairs)}catch{}}
  }
  finalHits=dense.hits;
  return {input:{...input,linguistic:{...input.linguistic,dense,...(journalDense?{journalDense}:{}),...(originalArchive?{originalArchive}:{}),...(originalArchiveDense?{originalArchiveDense}:{}),...(prevolumeNotes?{prevolumeNotes}:{}),...(psycheDense?{psycheDense}:{})}},version:1,psycheDenseState,psycheDenseHits:psycheDense?.hits?.length??0,psycheDenseIndexed:psycheDense?.indexed??0,noteChestState,noteChestHits:prevolumeNotes?.hits.length??0,noteChestAdmission:prevolumeNotes?.hits[0]?.admission??null,originalDenseState,originalDenseCoverage:originalArchiveDense?.coverage??null,originalDenseWidening:originalArchiveDense?.widening??null,originalDenseHits:originalArchiveDense?.hits.length??0,originalState,originalPoolCount,originalHits:originalArchive?.hits.length??0,journalState,journalIndexed,journalHits:journalDense?.hits.length??0,journalWeak:journalDense?.weakHits.length??0,journalPassages,status:rerankState==='synergy'?'local-synergy':'local-e5',indexed:index.length,hits:dense.hits.length,cacheState,passages:cache?.stats()??null,rerankState,rerankReason,wideningState,wideAdded,compoundRankPreserved,sourceState,sourcePassages,pairs:pairCache?.stats()??null,ms:elapsed(),ranking:report()};
 }catch{
  if(cache&&!indexComplete)try{await flushCache(cache,{partial:true})}catch{cacheState='write-unavailable'}
  return {input,version:1,status:'fallback',reason:signal.aborted?'deadline':'local-error',stage,cacheState,rerankState,rerankReason,passages:cache?.stats()??null,ms:elapsed()};
 }
}
