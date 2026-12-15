// Offline benchmark with independently authored cases. No paid API, story
// mutations or story text in reports. Case manifests stay on the user's device.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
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
import {buildDenseIndex,prepareDense,prepareDenseHarmony} from '../lib/semantic-resonance.js';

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
 const denseEnabled=args.includes('--dense');
 const denseIndex=denseEnabled?await buildDenseIndex(state,rows,{onProgress:(done,total)=>{if(done===total||done%40===0)console.error('E5 index '+done+'/'+total)}}):null;
 const denseCache=new Map();
 const run=async(q,{semantic=true,scene=false,dense=false}={})=>{
  const t=performance.now(),focus=scene?buildAstralFocus(rows,q,state):null,query=focus?.query??q;
  let linguistic=semantic?await linguistics.prepare(query):null;
  let denseResult=null;
  if(dense&&denseIndex){
   const key=JSON.stringify([query,focus?.denseCues??null]);
   if(!denseCache.has(key))denseCache.set(key,focus?await prepareDenseHarmony(query,denseIndex,focus.denseCues):await prepareDense(query,denseIndex));
   denseResult=denseCache.get(key);linguistic={...linguistic,dense:denseResult};
  }
  const p=projectMemory(state,rows,'',query,linguistic,measure,null,{adaptiveMandatoryBudget:true,...(focus?{continuity:focus.continuity,sceneText:focus.sceneText,calendar:focus.calendar}:{})});
  return {p,query,ms:Math.round(performance.now()-t),linguistic,denseResult};
 };
 const stats=r=>({ms:r.ms,tokens:r.p.tokens+r.p.optional.reduce((n,b)=>n+measure(b.content),0),blocked:r.p.blocked,expanded:r.p.budgetAllocation?.expanded===true,covered:r.p.covered.length,archiveIssues:r.p.archiveIssues.length,anchors:r.linguistic?.anchors?.length??0});
 const baseline=await run('',{scene:true});
 const controls=[];for(const q of manifest.controls)controls.push(await run(q));
 const denseControls=[],denseSceneControls=[];if(denseEnabled)for(const q of manifest.controls){denseControls.push(await run(q,{dense:true}));denseSceneControls.push(await run(q,{dense:true,scene:true}));}
 const denseBaseline=denseEnabled?await run('',{scene:true,dense:true}):null;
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
  const finalMemory=final.trace.filter(m=>String(m.source).startsWith('memory:')).map(m=>m.content??'').join('\n');
  // Trace implementations may omit content: use projected source records as
  // the retrieval result, and report final compile budget separately.
  cases.push({id:c.id,kind:c.kind,...(denseReport?{dense:denseReport}:{}),sourceMessage:f.message??null,lexicalOverlap:exactOverlap,baselinePresent:already,controlHits,direct:{returned:found(direct.p,f),...stats(direct)},lexical:{returned:found(lexical.p,f),recordSelected:recordSelected(lexical.p,f),...stats(lexical)},semantic:{returned:found(semantic.p,f),recordSelected:recordSelected(semantic.p,f),...stats(semantic)},scene:{returned:found(scene.p,f),recordSelected:recordSelected(scene.p,f),...stats(scene)},compiled:{blocked:final.blocked,delivered,expansion:final.budget.memoryBudget?.expansion??null}});
 }
 const tested=cases.filter(c=>!c.skipped),eligible=tested.filter(c=>!c.baselinePresent&&c.controlHits===0&&c.direct.returned&&c.lexicalOverlap===0);
 const measurements=[stats(baseline),...controls.map(stats),...tested.flatMap(c=>[c.direct,c.lexical,c.semantic,c.scene])];
 const denseMeasurements=denseEnabled?[stats(denseBaseline),...denseControls.map(stats),...denseSceneControls.map(stats),...tested.flatMap(c=>[c.dense.hybrid,c.dense.scene])]:[];
 const denseEligible=eligible.filter(c=>c.dense&&!c.dense.baselinePresent&&c.dense.controlHits===0);
 const denseSummary=denseEnabled?{indexed:denseIndex.length,eligible:denseEligible.length,allCases:eligible.length,hybridRecoveredAll:eligible.filter(c=>c.dense.hybrid.returned).length,sceneRecoveredAll:eligible.filter(c=>c.dense.scene.returned).length,sceneControlHits:eligible.filter(c=>c.dense.sceneControlHits>0).length,sceneStrictRecovered:eligible.filter(c=>c.dense.scene.returned&&!c.dense.baselinePresent&&c.dense.sceneControlHits===0).length,foregroundSelected:eligible.filter(c=>c.dense.foregroundSelected).length,top1:eligible.filter(c=>c.dense.rank===1).length,top5:eligible.filter(c=>c.dense.rank!==null&&c.dense.rank<=5).length,top8:eligible.filter(c=>c.dense.rank!==null&&c.dense.rank<=8).length,hybridRecovered:denseEligible.filter(c=>c.dense.hybrid.returned).length,sceneRecovered:denseEligible.filter(c=>c.dense.scene.returned).length,controlHits:eligible.filter(c=>c.dense.controlHits>0).length,baselinePresent:eligible.filter(c=>c.dense.baselinePresent).length,budget:denseMeasurements.every(x=>x.tokens<=state.budget&&!x.expanded)&&tested.every(c=>c.dense.compiled.delivered!==null&&c.dense.compiled.delivered<=state.budget&&c.dense.compiled.expansion===0),unblocked:denseMeasurements.every(x=>!x.blocked)&&tested.every(c=>!c.dense.compiled.blocked),sourceCoverage:denseMeasurements.every(x=>x.covered===baseline.p.covered.length&&x.archiveIssues===0)}:null;
 const now=await narrative.snapshot(story);
 console.log(JSON.stringify({benchmark:'Astral Resonance',...(denseSummary?{denseSummary}:{}),revision:snap.revision,manifestRevision:manifest.revision,messages:rows.length,facts:state.facts.length,configuredBudget:state.budget,method:counter?.method??'compiler estimate',linguisticStatus:linguistics.status(),summary:{cases:cases.length,tested:tested.length,zeroOverlap:tested.filter(c=>c.lexicalOverlap===0).length,eligible:eligible.length,lexicalRecovered:eligible.filter(c=>c.lexical.returned).length,semanticRecovered:eligible.filter(c=>c.semantic.returned).length,semanticGain:eligible.filter(c=>c.semantic.returned&&!c.lexical.returned).length,sceneRecovered:eligible.filter(c=>c.scene.returned).length,baselinePresent:tested.filter(c=>c.baselinePresent).length,controlHits:tested.filter(c=>c.controlHits>0).length,directMisses:tested.filter(c=>!c.direct.returned).length},checks:{budget:measurements.every(x=>x.tokens<=state.budget&&!x.expanded)&&tested.every(c=>c.compiled.delivered!==null&&c.compiled.delivered<=state.budget&&c.compiled.expansion===0),unblocked:measurements.every(x=>!x.blocked)&&tested.every(c=>!c.compiled.blocked),sourceCoverage:measurements.every(x=>x.covered===baseline.p.covered.length&&x.archiveIssues===0),inputUnchanged:hash({state,rows})===original,storyRevisionUnchanged:now.revision===snap.revision},baseline:stats(baseline),controls:controls.map(stats),cases,note:'Zero-overlap, absent baseline/control, direct-positive cases are the strict denominator. Lexical and semantic results are compared independently; this is not a model quality or NPC knowledge test.'},null,2));
}finally{tokenizer.close();}
