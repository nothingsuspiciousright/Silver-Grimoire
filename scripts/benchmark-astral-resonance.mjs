// Offline benchmark with independently authored cases. No paid API, story
// mutations or story text in reports. Case manifests stay on the user's device.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createLibrarySelection} from '../lib/library-selection.js';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {projectMemory} from '../lib/memory-core.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {createLocalLinguistics} from '../lib/linguistic-local.js';
import {lexicalTerms,lexicalForms} from '../lib/linguistic-precision.js';
import {buildDenseIndex,prepareDense,prepareDenseHarmony,contrastDense,prepareDenseMapping} from '../lib/semantic-resonance.js';
import {createPassageCache,localModelKey} from '../lib/semantic-cache.js';
import {rerankDense,rerankIntuition,rerankSynergy} from '../lib/semantic-reranker.js';
import {createRerankerCache,localRerankerKey} from '../lib/reranker-cache.js';
import {createContinuum} from '../lib/astral-continuum.js';

const args=process.argv.slice(2),arg=k=>args.find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3);
if(!arg('cases'))throw Error('Use --cases=/path/to/astral-resonance-cases.json');
const manifest=JSON.parse(await readFile(arg('cases'),'utf8')),story=arg('story')??manifest.story;
if(manifest.schema!==1||!/^[a-f0-9]{32}$/.test(story??'')||story!==manifest.story||!Array.isArray(manifest.cases)||!manifest.cases.length||manifest.cases.length>100||!Array.isArray(manifest.controls)||!manifest.controls.length||manifest.controls.length>10)throw Error('Invalid case manifest');
const seen=new Set();for(const c of manifest.cases){if(!c||typeof c.id!=='string'||seen.has(c.id)||typeof c.factId!=='string'||typeof c.query!=='string'||!c.query.trim()||c.query.length>2000||! /^[a-f0-9]{64}$/.test(c.sha256??''))throw Error('Invalid or duplicate case');seen.add(c.id);}
if(manifest.controls.some(q=>typeof q!=='string'||!q.trim()||q.length>2000))throw Error('Invalid control query');
const selector=await createLibrarySelection(arg('data')??process.env.STARLIGHT_DATA??fileURLToPath(new URL('../.starlight-data/',import.meta.url)));
const {root}=await selector.current({ignore:process.env.STARLIGHT_LIBRARY_BASE_ONLY==='1'});
const narrative=createNarrative(root,createLibrary(root),createIdentity(root));
const snap=await narrative.snapshot(story),state=(await narrative.memory(story,snap.revision)).memory,rows=[];
for await(const row of narrative.contextRows(story,snap.revision))rows.push(row);
const sha=s=>createHash('sha256').update(s).digest('hex'),hash=x=>sha(JSON.stringify(x)),original=hash({state,rows});
const tokenizer=createLocalTokenizer(),linguistics=createLocalLinguistics();
const words=s=>new Set(lexicalTerms(s).flatMap(lexicalForms));
const overlap=(a,b)=>{const x=words(a),y=words(b);return [...x].filter(w=>y.has(w)).length};
const byId=new Map(state.facts.map(f=>[f.id,f]));
const body=p=>[...p.blocks,...p.optional].map(b=>b.content).join('\n');
const found=(p,f)=>body(p).includes(f.text);
const recordSelected=(p,f)=>[...(p.evidence?.composer?.selectedIds??[]),...(p.evidence?.foundation?.selectedIds??[]),...(p.evidence?.graph?.selectedFactIds??[])].includes(f.id);
try{
 let counter=null;
 if(arg('model')){const engine=await tokenizer.prepare(arg('model'));if(!engine)throw Error('Requested local tokenizer unavailable');counter={name:engine.name,estimate:s=>engine.count(s)+6,method:engine.name+' + 6 per block'};}
 const measure=counter?.estimate??estimate;
 const continuumEnabled=args.includes('--continuum'),synergyEnabled=args.includes('--synergy')||continuumEnabled,intuitionEnabled=args.includes('--intuition'),accelerationEnabled=args.includes('--acceleration')||intuitionEnabled||synergyEnabled,shortlist=Number(arg('shortlist')??(intuitionEnabled||synergyEnabled?24:accelerationEnabled?12:48));
 if(synergyEnabled&&intuitionEnabled)throw Error('Choose one fusion experiment');
 if(!Number.isInteger(shortlist)||shortlist<2||shortlist>48)throw Error('Shortlist must be an integer from 2 to 48');
 const cognitionEnabled=args.includes('--cognition')||accelerationEnabled,mappingEnabled=args.includes('--mapping'),precisionEnabled=args.includes('--precision'),denseEnabled=args.includes('--dense')||precisionEnabled||mappingEnabled||cognitionEnabled;
 let cache=null,cacheState='disabled';
 if(denseEnabled&&!args.includes('--no-cache')){
  try{cache=await createPassageCache({file:join(homedir(),'.cache','starlight-resonance',story+'.json'),modelKey:await localModelKey()});cacheState='enabled';}catch{cacheState='model-identity-unavailable';}
 }
 const indexStart=performance.now();
 const denseIndex=denseEnabled?await buildDenseIndex(state,rows,{includeSources:mappingEnabled||cognitionEnabled,...(cache?{embed:cache.embed}:{}),onProgress:(done,total)=>{if(done===total||done%40===0)console.error('E5 index '+done+'/'+total)}}):null;
 if(cache)try{await cache.flush();}catch{cacheState='write-unavailable';}
 const cacheReport={state:cacheState,...(cache?{passages:cache.stats()}:{}),indexMs:Math.round(performance.now()-indexStart)};
 let crossCache=null,crossCacheState='disabled';
 if(cognitionEnabled&&!args.includes('--no-cache'))try{crossCache=await createRerankerCache({file:join(homedir(),'.cache','starlight-resonance',story+'-rerank.json'),modelKey:await localRerankerKey()});crossCacheState='enabled';}catch{crossCacheState='model-identity-unavailable';}
 const denseCache=new Map(),rankCache=new Map(),mappingCache=new Map(),cognitionCache=new Map();
 let crossMs=0,crossPairs=0,crossQueries=0;
 const intuitionStages={narrow:0,wide:0,'e5-only':0};let intuitionPreserved=0,intuitionUniquePairs=0,synergyAdded=0;
 const rawPrepare=async(q,index,options)=>{if(!rankCache.has(q))rankCache.set(q,await prepareDense(q,index,options));return rankCache.get(q);};
 const precisePrepare=async(q,index,options)=>contrastDense(await rawPrepare(q,index,options));
 const mappingPrepare=async(q,index,options)=>{if(!mappingCache.has(q))mappingCache.set(q,await prepareDenseMapping(q,index,options));return mappingCache.get(q);};
 const cognitionPrepare=async(q,index,options)=>{
  if(!cognitionCache.has(q)){
   const raw=await rawPrepare(q,index,options),t=performance.now();
   const result=await (synergyEnabled?rerankSynergy:intuitionEnabled?rerankIntuition:rerankDense)(raw,byId,{limit:shortlist,...(crossCache?{rerank:crossCache.rerank}:{})});
   if(result.synergy)synergyAdded+=result.synergy.additionalE5.length;
   if(result.intuition){intuitionStages[result.intuition.stage]++;intuitionPreserved+=result.intuition.preserved.length;intuitionUniquePairs+=result.intuition.uniquePairs;}
   crossMs+=performance.now()-t;crossPairs+=result.crossEvaluated;crossQueries++;
   cognitionCache.set(q,result);
   if(crossCache)try{await crossCache.flush();}catch{crossCacheState='write-unavailable';}
   console.error('BGE query '+crossQueries+' · '+result.crossEvaluated+' pairs');
  }
  return cognitionCache.get(q);
 };
 const continuum=continuumEnabled?createContinuum({index:denseIndex,preparePrimary:cognitionPrepare,prepareBackground:rawPrepare}):null;
 const run=async(q,{semantic=true,scene=false,dense=false,precision=false,mapping=false,cognition=false,withoutForeground=false}={})=>{
  const t=performance.now(),focus=scene?buildAstralFocus(rows,q,state):null,query=focus?.query??q;
  let linguistic=semantic?await linguistics.prepare(query):null;
  let denseResult=null;
  if(dense&&denseIndex){
   const cues=focus?{...focus.denseCues,...(withoutForeground?{primary:''}:{})}:null;
   const key=JSON.stringify([query,cues,precision,mapping,cognition,withoutForeground]);
   const prepare=cognition?cognitionPrepare:mapping?mappingPrepare:precision?precisePrepare:rawPrepare;
   if(!denseCache.has(key))denseCache.set(key,focus&&cognition&&continuum?await continuum.prepare(query,{...cues,...focus.continuum,sceneKey:focus.continuum.sceneKey?story+':'+focus.continuum.sceneKey:''}):focus?await prepareDenseHarmony(query,denseIndex,{...cues,prepare}):await prepare(query,denseIndex));
   denseResult=denseCache.get(key);linguistic={...linguistic,dense:denseResult};
  }
  const p=projectMemory(state,rows,'',query,linguistic,measure,null,{adaptiveMandatoryBudget:true,...(focus?{continuity:focus.continuity,sceneText:focus.sceneText,contextualCues:[focus.denseCues.primary,...focus.denseCues.background],calendar:focus.calendar}:{})});
  return {p,query,ms:Math.round(performance.now()-t),linguistic,denseResult};
 };
 const stats=r=>({ms:r.ms,tokens:r.p.tokens+r.p.optional.reduce((n,b)=>n+measure(b.content),0),blocked:r.p.blocked,expanded:r.p.budgetAllocation?.expanded===true,covered:r.p.covered.length,archiveIssues:r.p.archiveIssues.length,anchors:r.linguistic?.anchors?.length??0});
 const baseline=await run('',{scene:true});
 const controls=[];for(const q of manifest.controls)controls.push(await run(q));
 const denseControls=[],denseSceneControls=[];if(denseEnabled)for(const q of manifest.controls){denseControls.push(await run(q,{dense:true}));denseSceneControls.push(await run(q,{dense:true,scene:true}));}
 const denseBaseline=denseEnabled?await run('',{scene:true,dense:true}):null;
 const precisionControls=[],precisionSceneControls=[],precisionSceneWithout=[];
 if(precisionEnabled)for(const q of manifest.controls){
  precisionControls.push(await run(q,{dense:true,precision:true}));
  precisionSceneControls.push(await run(q,{scene:true,dense:true,precision:true}));
  precisionSceneWithout.push(await run(q,{scene:true,dense:true,precision:true,withoutForeground:true}));
 }
 const precisionBaseline=precisionEnabled?await run('',{scene:true,dense:true,precision:true}):null;
 const mappingControls=[],mappingSceneControls=[],mappingSceneWithout=[];
 if(mappingEnabled)for(const q of manifest.controls){mappingControls.push(await run(q,{dense:true,mapping:true}));mappingSceneControls.push(await run(q,{scene:true,dense:true,mapping:true}));mappingSceneWithout.push(await run(q,{scene:true,dense:true,mapping:true,withoutForeground:true}));}
 const mappingBaseline=mappingEnabled?await run('',{scene:true,dense:true,mapping:true}):null;
 const cognitionControls=[],cognitionSceneControls=[],cognitionSceneWithout=[];
 if(cognitionEnabled)for(const q of manifest.controls){cognitionControls.push(await run(q,{dense:true,cognition:true}));cognitionSceneControls.push(await run(q,{scene:true,dense:true,cognition:true}));cognitionSceneWithout.push(await run(q,{scene:true,dense:true,cognition:true,withoutForeground:true}));}
 const cognitionBaseline=cognitionEnabled?await run('',{scene:true,dense:true,cognition:true}):null;
 const cases=[];
 for(const c of manifest.cases){
  const f=byId.get(c.factId);
  if(!f||sha(f.text)!==c.sha256){cases.push({id:c.id,kind:c.kind,skipped:'target absent or changed'});continue;}
  // A direct positive control establishes that the target is still retrievable.
  // The independent indirect query is never rewritten from the answer.
  const direct=await run(f.text,{semantic:false}),lexical=await run(c.query,{semantic:false}),semantic=await run(c.query),scene=await run(c.query,{scene:true});
  const exactOverlap=overlap(c.query,f.text),already=found(baseline.p,f),controlHits=controls.filter(r=>found(r.p,f)).length;
  const final=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000},draft:c.query,linguistic:scene.linguistic},counter);
  const delivered=final.budget.memoryBudget?.delivered??null;
  let denseReport=null;
  if(denseEnabled){
   const hybrid=await run(c.query,{dense:true}),hybridScene=await run(c.query,{scene:true,dense:true});
   const rank=hybrid.denseResult.ranked.findIndex(x=>x.id===f.id),sceneRank=hybridScene.denseResult.ranked.findIndex(x=>x.id===f.id);
   const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000},draft:c.query,linguistic:hybridScene.linguistic},counter);
   denseReport={rank:rank<0?null:rank+1,sceneRank:sceneRank<0?null:sceneRank+1,sceneControlHits:denseSceneControls.filter(r=>found(r.p,f)).length,foregroundSelected:hybridScene.p.evidence?.composer?.denseForegroundSelected?.includes(f.id)??false,similarity:rank<0?null:hybrid.denseResult.ranked[rank].similarity,indexed:denseIndex.length,baselinePresent:found(denseBaseline.p,f),controlHits:denseControls.filter(r=>found(r.p,f)).length,hybrid:{returned:found(hybrid.p,f),recordSelected:recordSelected(hybrid.p,f),...stats(hybrid)},scene:{returned:found(hybridScene.p,f),recordSelected:recordSelected(hybridScene.p,f),...stats(hybridScene)},compiled:{blocked:compiled.blocked,delivered:compiled.budget.memoryBudget?.delivered??null,expansion:compiled.budget.memoryBudget?.expansion??null}};
  }
  let precisionReport=null;
  if(precisionEnabled){
   const hybrid=await run(c.query,{dense:true,precision:true}),focused=await run(c.query,{scene:true,dense:true,precision:true}),without=await run(c.query,{scene:true,dense:true,precision:true,withoutForeground:true});
   const admission=focused.denseResult.hits.find(h=>h.id===f.id),ranked=hybrid.denseResult.ranked.find(h=>h.id===f.id);
   const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000},draft:c.query,linguistic:focused.linguistic},counter);
   precisionReport={similarity:ranked?.similarity??null,contrast:ranked&&hybrid.denseResult.contrastReference!==null?ranked.similarity-hybrid.denseResult.contrastReference:null,foregroundAdmitted:focused.denseResult.foregroundIds.includes(f.id),backgroundAdmitted:focused.denseResult.backgroundIds.includes(f.id),foregroundSelected:focused.p.evidence?.composer?.denseForegroundSelected?.includes(f.id)??false,admitted:!!admission,baselinePresent:found(precisionBaseline.p,f),controlHits:precisionControls.filter(r=>found(r.p,f)).length,sceneControlHits:precisionSceneControls.filter(r=>found(r.p,f)).length,foregroundControlHits:precisionSceneControls.filter((r,i)=>found(r.p,f)&&!found(precisionSceneWithout[i].p,f)).length,hybrid:{returned:found(hybrid.p,f),recordSelected:recordSelected(hybrid.p,f),...stats(hybrid)},scene:{returned:found(focused.p,f),recordSelected:recordSelected(focused.p,f),...stats(focused)},withoutForeground:{returned:found(without.p,f),...stats(without)},compiled:{blocked:compiled.blocked,delivered:compiled.budget.memoryBudget?.delivered??null,expansion:compiled.budget.memoryBudget?.expansion??null}};
  }
  let mappingReport=null;
  if(mappingEnabled){
   const hybrid=await run(c.query,{dense:true,mapping:true}),focused=await run(c.query,{scene:true,dense:true,mapping:true}),without=await run(c.query,{scene:true,dense:true,mapping:true,withoutForeground:true});
   const admitted=focused.denseResult.hits.find(h=>h.id===f.id),sourceRank=hybrid.denseResult.sourceRanked.findIndex(h=>h.id===f.id);
   const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000},draft:c.query,linguistic:focused.linguistic},counter);
   mappingReport={sourceRank:sourceRank<0?null:sourceRank+1,sourceSimilarity:sourceRank<0?null:hybrid.denseResult.sourceRanked[sourceRank].similarity,admittedView:admitted?.view??null,foregroundAdmitted:focused.denseResult.foregroundIds.includes(f.id),foregroundSelected:focused.p.evidence?.composer?.denseForegroundSelected?.includes(f.id)??false,baselinePresent:found(mappingBaseline.p,f),controlHits:mappingControls.filter(r=>found(r.p,f)).length,sceneControlHits:mappingSceneControls.filter(r=>found(r.p,f)).length,foregroundControlHits:mappingSceneControls.filter((r,i)=>found(r.p,f)&&!found(mappingSceneWithout[i].p,f)).length,hybrid:{returned:found(hybrid.p,f),recordSelected:recordSelected(hybrid.p,f),...stats(hybrid)},scene:{returned:found(focused.p,f),recordSelected:recordSelected(focused.p,f),...stats(focused)},withoutForeground:{returned:found(without.p,f),...stats(without)},compiled:{blocked:compiled.blocked,delivered:compiled.budget.memoryBudget?.delivered??null,expansion:compiled.budget.memoryBudget?.expansion??null}};
  }
  let cognitionReport=null;
  if(cognitionEnabled){
   const hybrid=await run(c.query,{dense:true,cognition:true}),focused=await run(c.query,{scene:true,dense:true,cognition:true}),without=await run(c.query,{scene:true,dense:true,cognition:true,withoutForeground:true});
   const crossRank=hybrid.denseResult.crossRanked.findIndex(h=>h.id===f.id);
   const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000},draft:c.query,linguistic:focused.linguistic},counter);
   cognitionReport={candidateRank:hybrid.denseResult.ranked.findIndex(h=>h.id===f.id)+1||null,crossRank:crossRank<0?null:crossRank+1,crossScore:crossRank<0?null:hybrid.denseResult.crossRanked[crossRank].crossScore,crossEvaluated:hybrid.denseResult.crossEvaluated,crossAdmitted:hybrid.denseResult.hits.some(h=>h.id===f.id),foregroundAdmitted:focused.denseResult.foregroundIds.includes(f.id),foregroundSelected:focused.p.evidence?.composer?.denseForegroundSelected?.includes(f.id)??false,baselinePresent:found(cognitionBaseline.p,f),controlHits:cognitionControls.filter(r=>found(r.p,f)).length,sceneControlHits:cognitionSceneControls.filter(r=>found(r.p,f)).length,foregroundControlHits:cognitionSceneControls.filter((r,i)=>found(r.p,f)&&!found(cognitionSceneWithout[i].p,f)).length,hybrid:{returned:found(hybrid.p,f),recordSelected:recordSelected(hybrid.p,f),...stats(hybrid)},scene:{returned:found(focused.p,f),recordSelected:recordSelected(focused.p,f),...stats(focused)},withoutForeground:{returned:found(without.p,f),...stats(without)},compiled:{blocked:compiled.blocked,delivered:compiled.budget.memoryBudget?.delivered??null,expansion:compiled.budget.memoryBudget?.expansion??null}};
  }
  // Trace implementations may omit content: use projected source records as
  // the retrieval result, and report final compile budget separately.
  cases.push({id:c.id,kind:c.kind,...(denseReport?{dense:denseReport}:{}),...(precisionReport?{precision:precisionReport}:{}),...(mappingReport?{mapping:mappingReport}:{}),...(cognitionReport?{cognition:cognitionReport}:{}),sourceMessage:f.message??null,lexicalOverlap:exactOverlap,baselinePresent:already,controlHits,direct:{returned:found(direct.p,f),...stats(direct)},lexical:{returned:found(lexical.p,f),recordSelected:recordSelected(lexical.p,f),...stats(lexical)},semantic:{returned:found(semantic.p,f),recordSelected:recordSelected(semantic.p,f),...stats(semantic)},scene:{returned:found(scene.p,f),recordSelected:recordSelected(scene.p,f),...stats(scene)},compiled:{blocked:final.blocked,delivered,expansion:final.budget.memoryBudget?.expansion??null}});
 }
 const tested=cases.filter(c=>!c.skipped),eligible=tested.filter(c=>!c.baselinePresent&&c.controlHits===0&&c.direct.returned&&c.lexicalOverlap===0);
 const measurements=[stats(baseline),...controls.map(stats),...tested.flatMap(c=>[c.direct,c.lexical,c.semantic,c.scene])];
 const denseMeasurements=denseEnabled?[stats(denseBaseline),...denseControls.map(stats),...denseSceneControls.map(stats),...tested.flatMap(c=>[c.dense.hybrid,c.dense.scene])]:[];
 const denseEligible=eligible.filter(c=>c.dense&&!c.dense.baselinePresent&&c.dense.controlHits===0);
 const denseSummary=denseEnabled?{indexed:denseIndex.length,eligible:denseEligible.length,allCases:eligible.length,hybridRecoveredAll:eligible.filter(c=>c.dense.hybrid.returned).length,sceneRecoveredAll:eligible.filter(c=>c.dense.scene.returned).length,sceneControlHits:eligible.filter(c=>c.dense.sceneControlHits>0).length,sceneStrictRecovered:eligible.filter(c=>c.dense.scene.returned&&!c.dense.baselinePresent&&c.dense.sceneControlHits===0).length,foregroundSelected:eligible.filter(c=>c.dense.foregroundSelected).length,top1:eligible.filter(c=>c.dense.rank===1).length,top5:eligible.filter(c=>c.dense.rank!==null&&c.dense.rank<=5).length,top8:eligible.filter(c=>c.dense.rank!==null&&c.dense.rank<=8).length,hybridRecovered:denseEligible.filter(c=>c.dense.hybrid.returned).length,sceneRecovered:denseEligible.filter(c=>c.dense.scene.returned).length,controlHits:eligible.filter(c=>c.dense.controlHits>0).length,baselinePresent:eligible.filter(c=>c.dense.baselinePresent).length,budget:denseMeasurements.every(x=>x.tokens<=state.budget&&!x.expanded)&&tested.every(c=>c.dense.compiled.delivered!==null&&c.dense.compiled.delivered<=state.budget&&c.dense.compiled.expansion===0),unblocked:denseMeasurements.every(x=>!x.blocked)&&tested.every(c=>!c.dense.compiled.blocked),sourceCoverage:denseMeasurements.every(x=>x.covered===baseline.p.covered.length&&x.archiveIssues===0)}:null;
 const precisionMeasurements=precisionEnabled?[stats(precisionBaseline),...precisionControls.map(stats),...precisionSceneControls.map(stats),...precisionSceneWithout.map(stats),...tested.flatMap(c=>[c.precision.hybrid,c.precision.scene,c.precision.withoutForeground])]:[];
 const precisionSummary=precisionEnabled?{allCases:eligible.length,hybridRecovered:eligible.filter(c=>c.precision.hybrid.returned).length,sceneRecovered:eligible.filter(c=>c.precision.scene.returned).length,sceneStrictRecovered:eligible.filter(c=>c.precision.scene.returned&&!c.precision.baselinePresent&&c.precision.sceneControlHits===0).length,foregroundGains:eligible.filter(c=>c.precision.scene.returned&&!c.precision.withoutForeground.returned).length,foregroundControlHits:eligible.filter(c=>c.precision.foregroundControlHits>0).length,sceneControlHits:eligible.filter(c=>c.precision.sceneControlHits>0).length,controlHits:eligible.filter(c=>c.precision.controlHits>0).length,foregroundAdmitted:eligible.filter(c=>c.precision.foregroundAdmitted).length,budget:precisionMeasurements.every(x=>x.tokens<=state.budget&&!x.expanded)&&tested.every(c=>c.precision.compiled.delivered!==null&&c.precision.compiled.delivered<=state.budget&&c.precision.compiled.expansion===0),unblocked:precisionMeasurements.every(x=>!x.blocked)&&tested.every(c=>!c.precision.compiled.blocked),sourceCoverage:precisionMeasurements.every(x=>x.covered===baseline.p.covered.length&&x.archiveIssues===0)}:null;
 const mappingMeasurements=mappingEnabled?[stats(mappingBaseline),...mappingControls.map(stats),...mappingSceneControls.map(stats),...mappingSceneWithout.map(stats),...tested.flatMap(c=>[c.mapping.hybrid,c.mapping.scene,c.mapping.withoutForeground])]:[];
 const mappingSummary=mappingEnabled?{allCases:eligible.length,sourceIndexed:denseIndex.filter(d=>d.sourceVectors?.length).length,sourceVectors:denseIndex.reduce((n,d)=>n+(d.sourceVectors?.length??0),0),sourceTop5:eligible.filter(c=>c.mapping.sourceRank!==null&&c.mapping.sourceRank<=5).length,hybridRecovered:eligible.filter(c=>c.mapping.hybrid.returned).length,sceneRecovered:eligible.filter(c=>c.mapping.scene.returned).length,sceneStrictRecovered:eligible.filter(c=>c.mapping.scene.returned&&!c.mapping.baselinePresent&&c.mapping.sceneControlHits===0).length,sceneGainsOverHarmony:eligible.filter(c=>c.mapping.scene.returned&&!c.dense.scene.returned).length,sceneLossesOverHarmony:eligible.filter(c=>!c.mapping.scene.returned&&c.dense.scene.returned).length,foregroundGains:eligible.filter(c=>c.mapping.scene.returned&&!c.mapping.withoutForeground.returned).length,foregroundControlHits:eligible.filter(c=>c.mapping.foregroundControlHits>0).length,sceneControlHits:eligible.filter(c=>c.mapping.sceneControlHits>0).length,controlHits:eligible.filter(c=>c.mapping.controlHits>0).length,budget:mappingMeasurements.every(x=>x.tokens<=state.budget&&!x.expanded)&&tested.every(c=>c.mapping.compiled.delivered!==null&&c.mapping.compiled.delivered<=state.budget&&c.mapping.compiled.expansion===0),unblocked:mappingMeasurements.every(x=>!x.blocked)&&tested.every(c=>!c.mapping.compiled.blocked),sourceCoverage:mappingMeasurements.every(x=>x.covered===baseline.p.covered.length&&x.archiveIssues===0)}:null;
 const cognitionMeasurements=cognitionEnabled?[stats(cognitionBaseline),...cognitionControls.map(stats),...cognitionSceneControls.map(stats),...cognitionSceneWithout.map(stats),...tested.flatMap(c=>[c.cognition.hybrid,c.cognition.scene,c.cognition.withoutForeground])]:[];
 const cognitionSummary=cognitionEnabled?{allCases:eligible.length,candidateCoverage:eligible.filter(c=>c.cognition.crossRank!==null).length,crossTop1:eligible.filter(c=>c.cognition.crossRank===1).length,crossTop5:eligible.filter(c=>c.cognition.crossRank!==null&&c.cognition.crossRank<=5).length,crossAdmitted:eligible.filter(c=>c.cognition.crossAdmitted).length,hybridRecovered:eligible.filter(c=>c.cognition.hybrid.returned).length,sceneRecovered:eligible.filter(c=>c.cognition.scene.returned).length,sceneStrictRecovered:eligible.filter(c=>c.cognition.scene.returned&&!c.cognition.baselinePresent&&c.cognition.sceneControlHits===0).length,sceneGainsOverHarmony:eligible.filter(c=>c.cognition.scene.returned&&!c.dense.scene.returned).length,sceneLossesOverHarmony:eligible.filter(c=>!c.cognition.scene.returned&&c.dense.scene.returned).length,foregroundGains:eligible.filter(c=>c.cognition.scene.returned&&!c.cognition.withoutForeground.returned).length,foregroundControlHits:eligible.filter(c=>c.cognition.foregroundControlHits>0).length,sceneControlHits:eligible.filter(c=>c.cognition.sceneControlHits>0).length,controlHits:eligible.filter(c=>c.cognition.controlHits>0).length,crossQueries,crossPairs,crossMs:Math.round(crossMs),msPerPair:crossPairs?Math.round(crossMs/crossPairs):null,budget:cognitionMeasurements.every(x=>x.tokens<=state.budget&&!x.expanded)&&tested.every(c=>c.cognition.compiled.delivered!==null&&c.cognition.compiled.delivered<=state.budget&&c.cognition.compiled.expansion===0),unblocked:cognitionMeasurements.every(x=>!x.blocked)&&tested.every(c=>!c.cognition.compiled.blocked),sourceCoverage:cognitionMeasurements.every(x=>x.covered===baseline.p.covered.length&&x.archiveIssues===0)}:null;
 const now=await narrative.snapshot(story);
 console.log(JSON.stringify({benchmark:'Astral Resonance',...(denseSummary?{denseSummary,cache:cacheReport}:{}),...(precisionSummary?{precisionSummary}:{}),...(mappingSummary?{mappingSummary}:{}),...(cognitionSummary?{cognitionSummary,acceleration:{shortlist,enabled:accelerationEnabled,cacheState:crossCacheState,...(crossCache?{pairCache:crossCache.stats()}:{}),actualPairs:crossCache?crossCache.stats().evaluated:crossPairs},...(intuitionEnabled?{intuition:{stages:intuitionStages,preserved:intuitionPreserved,uniquePairs:intuitionUniquePairs}}:{}),...(synergyEnabled?{synergy:{additionalE5:synergyAdded}}:{}),...(continuum?{continuum:continuum.stats()}:{})}:{}),revision:snap.revision,manifestRevision:manifest.revision,messages:rows.length,facts:state.facts.length,configuredBudget:state.budget,method:counter?.method??'compiler estimate',linguisticStatus:linguistics.status(),summary:{cases:cases.length,tested:tested.length,zeroOverlap:tested.filter(c=>c.lexicalOverlap===0).length,eligible:eligible.length,lexicalRecovered:eligible.filter(c=>c.lexical.returned).length,semanticRecovered:eligible.filter(c=>c.semantic.returned).length,semanticGain:eligible.filter(c=>c.semantic.returned&&!c.lexical.returned).length,sceneRecovered:eligible.filter(c=>c.scene.returned).length,baselinePresent:tested.filter(c=>c.baselinePresent).length,controlHits:tested.filter(c=>c.controlHits>0).length,directMisses:tested.filter(c=>!c.direct.returned).length},checks:{budget:measurements.every(x=>x.tokens<=state.budget&&!x.expanded)&&tested.every(c=>c.compiled.delivered!==null&&c.compiled.delivered<=state.budget&&c.compiled.expansion===0),unblocked:measurements.every(x=>!x.blocked)&&tested.every(c=>!c.compiled.blocked),sourceCoverage:measurements.every(x=>x.covered===baseline.p.covered.length&&x.archiveIssues===0),inputUnchanged:hash({state,rows})===original,storyRevisionUnchanged:now.revision===snap.revision},baseline:stats(baseline),controls:controls.map(stats),cases,note:'Zero-overlap, absent baseline/control, direct-positive cases are the strict denominator. Lexical and semantic results are compared independently; this is not a model quality or NPC knowledge test.'},null,2));
}finally{tokenizer.close();}
