// Independent synthetic stories; actual archive, audit, compilation and local
// optional retrieval. No model-generated answers or paid provider calls.
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {emptyMemory,memoryAction,AUDIENCE_NARRATIVE_RULES} from '../lib/memory-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {awaken} from '../lib/astral-awakening.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {inheritStableMemory} from '../lib/stable-memory.js';
const sha=s=>createHash('sha256').update(s).digest('hex'),budget=4000;
const fixtures=JSON.parse(readFileSync(new URL('./precision-worlds.json',import.meta.url),'utf8'));
const preset=defaultPreset(),settings={context:100000,output:8000},ref=rows=>rows.map(r=>r._memoryRef);
const read=rows=>async source=>rows.find(r=>r._memoryRef.id===source.id&&r._memoryRef.hash===source.hash);
function storyRow(world,i,prose,ops=[]){
 const mes='<ru>'+prose+'</ru>'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->':'')+'<en><details closed><summary>recap</summary>Earlier activities occurred.</details></en>';
 return {mes,extra:{generation_identity:{user:world.player}},_memoryRef:{id:world.id+'-'+i,hash:sha(mes)}};
}
function memoryText(c){return c.trace.map((t,i)=>t.source.startsWith('memory:')&&typeof c.messages[i]?.content==='string'?c.messages[i].content:'').filter(Boolean).join('\n')}
const verifiedText=c=>c.trace.map((t,i)=>t.source==='memory:verified'&&typeof c.messages[i]?.content==='string'?c.messages[i].content:'').filter(Boolean).join('\n');
function validKnowledge(lines,record){
 if(!record.hidden)return true;
 return lines.every(line=>{
  const scope=line.match(/KNOWS:\s*([^·\n]+)/iu);
  if(!scope||!/HIDDEN|RESTRICTED/i.test(line)||/\bPUBLIC\b/i.test(line))return false;
  const known=scope[1].split(',').map(n=>n.trim()).filter(n=>n&&n!=='NONE CONFIRMED');
  return known.length===record.knows.length&&known.every(n=>record.knows.includes(n));
 });
}
async function build(world){
 // Repeated topical surface forms create realistic near-neighbor competition.
 const filler=Array.from({length:96},(_,i)=>{
  const pname=world.entities[i%world.entities.length][0],thing=world.noise[(i*3)%world.noise.length],verbs=['inspected','cleaned','counted','recorded','discussed','moved','reported','listed'];
  const text='On day '+(i+1)+', '+pname+' '+verbs[(i*5)%verbs.length]+' the ordinary '+thing+' in the public hall.';
  return {id:'noise-'+i,text,original:text};
 });
 const records=[...world.records,...filler],rows=records.map((r,i)=>{
  const op=r.op?{...r.op,text:r.text}:null;
  return storyRow(world,i,r.original,op?[op]:[]);
 });
 rows.push(storyRow(world,rows.length,world.scene));
 let state={...emptyMemory(),mode:'chronicle',recent:1,budget,worldPulseEnabled:true,evidenceConfig:{genesis:true,anima:true},stableConfig:{enabled:true,living:true,recallBudget:400,maxRecall:3},
 entities:world.entities.map(([en,ru],i)=>({id:world.id+'-person-'+i,en,ru,aliases_en:[],aliases_ru:[],canonicalByUser:true}))};
 const refs=ref(rows),reader=read(rows);
 state=await memoryAction(state,{type:'volume-draft',from:1,to:rows.length-1},refs,reader);
 state=await memoryAction(state,{type:'draft-edit',id:state.draft.id,text:'# Earlier scenes\nAn extended sequence of conversations, journeys and ordinary observations took place.'},refs,reader);
 state=await memoryAction(state,{type:'volume-apply',id:state.draft.id},refs,reader);
 const items=records.map((r,i)=>({kind:r.kind??'genesis',category:r.category??'event',scope:'current',slot:r.slot??'',message:i+1,quote:r.original,text:r.text,hidden:r.hidden===true,knows:r.knows??[]}));
 for(let i=0;i<items.length;i+=100)await evidenceAction(state,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:records.length,items:items.slice(i,i+100)},refs,reader);
 const candidates=state.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Independent synthetic fixture establishes this exact statement.',privacy:c.hidden?'restricted':'public',...(c.hidden?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))}:{})}));
 for(let i=0;i<candidates.length;i+=50)await evidenceAction(state,{type:'evidence-audit',items:candidates.slice(i,i+50)},refs,reader);
 const idMap=new Map(records.map(r=>[r.id,state.facts.find(f=>f.text===r.text)?.id]));
 const missing=world.records.filter(r=>!idMap.get(r.id)).map(r=>r.id);
 return {state,rows,records,idMap,missing};
}
export async function runPrecisionLab({arms=['ordinary','e5','bge'],embed,rerank,identifyE5,identifyBGE,onResult=()=>{},worlds=fixtures}={}){
 const root=await mkdtemp(join(tmpdir(),'precision-memory-'));const results=[],safety=[];
 try{
 for(const world of worlds){
  const {state,rows,records,idMap,missing}=await build(world),before=JSON.stringify(state);
  const active=replayAnima(rows).active;
  
  const worldSafety={world:world.id,missingGold:missing,rejected:state.evidenceQuarantine.map(q=>q.audit?.reason),volumeCount:state.volumes.length,pulse:active.map(r=>({id:r.id,kind:r.kind,scope:r.scope,known:r.known,text:r.text,status:r.status})),future:[],edits:[]};
  // A prefix before the current state's transition must never know its future.
  for(const r of world.records.filter(r=>r.id.startsWith('new-'))){
   const at=records.findIndex(x=>x.id===r.id),prefix=rows.slice(0,at),historical=inheritStableMemory(state,ref(prefix));
   const p=compile({rows:prefix,memory:historical,preset,persona:{name:world.player},settings,draft:r.text});
   worldSafety.future.push({id:r.id,absent:!memoryText(p).includes(r.text)});
  }
  // Changing a selected source invalidates its earlier derived secret.
  const secret=world.records.find(r=>r.hidden);
  if(secret){const i=records.findIndex(r=>r.id===secret.id),edited=rows.map((r,j)=>j===i?storyRow(world,j,'The conversation was replaced by a neutral greeting.'):r);
   const projected=inheritStableMemory(state,ref(edited)),p=compile({rows:edited,memory:projected,preset,persona:{name:world.player},settings,draft:'What was said privately?'});
   worldSafety.edits.push({id:secret.id,absent:!memoryText(p).includes(secret.text)});
  }
  const options={enabled:true,cacheDir:join(root,world.id),...(embed?{embed}:{}),...(rerank?{rerank}:{}),...(identifyE5?{identifyE5}:{}),...(identifyBGE?{identifyBGE}:{})};
  const common={memory:state,rows,semanticStory:sha(world.id).slice(0,32)};
  // Warm the disposable passage cache; never pre-score any BGE pair.
  if(arms.some(a=>a!=='ordinary')){
   let warm;for(let i=0;i<12;i++){warm=await awaken({...common,draft:'The characters considered the history.'},{...options,bge:false});if(warm.sourceState==='complete')break;}
   worldSafety.warm=warm?.sourceState??warm?.status;
  }
  for(const q of world.queries)for(const arm of arms){
   const input={...common,draft:q.q},a=arm==='ordinary'?{input,status:'inactive',wideningState:'not-attempted',wideAdded:0}:await awaken(input,{...options,bge:arm==='bge'});
   const c=compile({...a.input,preset,persona:{name:world.player},settings});
   const mem=memoryText(c),verified=verifiedText(c),lines=verified.split('\n');
   const delivered=world.records.filter(r=>mem.includes(r.text)).map(r=>r.id);
   const hits=a.input.linguistic?.dense?.hits??[],primary=hits.filter(h=>h.foreground);
   const admitted=world.records.filter(r=>primary.some(h=>h.id===idMap.get(r.id))).map(r=>r.id);
   const audienceErrors=world.records.filter(r=>r.hidden&&!validKnowledge(lines.filter(l=>l.includes(r.text)),r)).map(r=>r.id);
   const stale=(q.stale??[]).filter(id=>lines.some(l=>l.includes(records.find(r=>r.id===id).text)&&!/HISTORY|HISTORICAL|SUPERSEDED|CLOSED|FULFILLED/i.test(l)));
   const result={world:world.id,id:q.id,arm,target:q.target,foils:q.foils,negative:q.negative===true,conditional:q.conditional===true,delivered,admitted,foreground:primary.length,targetDelivered:q.target.filter(id=>delivered.includes(id)).length,foilDelivered:q.foils.filter(id=>delivered.includes(id)),foilAdmitted:q.foils.filter(id=>admitted.includes(id)),audienceErrors,stale,blocked:c.blocked,memory:c.budget.memoryBudget?.delivered??0,guard:c.messages.some(m=>typeof m.content==='string'&&m.content.includes(AUDIENCE_NARRATIVE_RULES)),widening:a.wideningState??null,wideAdded:a.wideAdded??0,compoundRankPreserved:a.compoundRankPreserved??0,awakening:a.status};
   results.push(result);onResult(result);
  }
  worldSafety.unchanged=before===JSON.stringify(state);safety.push(worldSafety);
 }
 return {budget,results,safety,summary:Object.fromEntries(arms.map(arm=>{const data=results.filter(r=>r.arm===arm);return [arm,{cases:data.length,positive:data.filter(r=>r.target.length).length,targets:data.reduce((n,r)=>n+r.target.length,0),delivered:data.reduce((n,r)=>n+r.targetDelivered,0),foilDeliveries:data.reduce((n,r)=>n+r.foilDelivered.length,0),foilAdmissions:data.reduce((n,r)=>n+r.foilAdmitted.length,0),negativePrimary:data.filter(r=>r.negative).reduce((n,r)=>n+r.foreground,0),unknownPrimary:data.filter(r=>!r.target.length).reduce((n,r)=>n+r.foreground,0),audienceErrors:data.reduce((n,r)=>n+r.audienceErrors.length,0),staleErrors:data.reduce((n,r)=>n+r.stale.length,0),blocked:data.filter(r=>r.blocked).length,maxMemory:Math.max(...data.map(r=>r.memory))}]}))};
 }finally{await rm(root,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arms=process.argv.includes('--offline')?['ordinary']:['ordinary','e5','bge'];
 const worlds=process.argv.includes('--heldout')?JSON.parse(readFileSync(new URL('./precision-compound-heldout.json',import.meta.url),'utf8')):fixtures;
 const result=await runPrecisionLab({arms,worlds,onResult:r=>console.log(JSON.stringify(r))});console.log('SUMMARY',JSON.stringify({summary:result.summary,safety:result.safety},null,2));
 if(result.safety.some(s=>s.missingGold.length||!s.unchanged||s.future.some(f=>!f.absent)||s.edits.some(e=>!e.absent))||result.results.some(r=>r.audienceErrors.length||r.stale.length||r.blocked||r.memory>budget))process.exitCode=1;
}
