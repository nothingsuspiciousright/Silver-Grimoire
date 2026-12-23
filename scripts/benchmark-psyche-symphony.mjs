// Final Symphony: cross-layer synthetic fixture, no provider requests.
// A remembered object is not proof of its current whereabouts or of knowledge.
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {munichFixture} from './benchmark-munich.mjs';
import {projectMemory,recapEnvelope,memoryAction} from '../lib/memory-core.js';
import {collectVolumePsyche} from '../lib/psyche-ledger.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
import {createMemoryDelivery,confirmMemoryDelivery} from '../lib/generation.js';
import {providerBody} from '../lib/gateway/index.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
export const SYMPHONY_SIZES=[1000,3000,10000];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round=x=>Math.round(x*100)/100;
const association='The letter recalled winter.';
const key='blue-letter';
const secret='The sealed envelope bears a private mark known only to Bea.';
const location='The blue letter was placed in the desk.';
const lost='The blue letter was destroyed in the fire.';
const source=(p)=>p.blocks.find(b=>b.source==='memory:psyche')?.content??'';
const body=p=>p.blocks.map(b=>b.content).join('\n');
export async function symphonyFixture(n){
 const {rows,state}=await munichFixture(n);
 const write=(i,prose,annotation='')=>{
  const mes='<ru>'+prose+'</ru><en>'+prose+(annotation?'\n'+annotation:'')+'</en>';
  rows[i]={...rows[i],mes,_memoryRef:{id:rows[i]._memoryRef.id,hash:hash(mes)}};
 };
 write(1,location,'INTERIOR [RESIDUE | owner: Ada | known: Ada | item: '+key+']: '+association);
 write(3,secret);
 write(5,lost);
 write(7,'Ada privately remembered the blue letter.','INTERIOR [RESIDUE | owner: Ada | known: Ada | item: '+key+']: '+association);
 const ref=i=>rows[i]._memoryRef;
 const fact=(id,i,text,extra)=>({id,kind:'anima',category:'object',scope:'current',text,quote:text,source:ref(i),message:i+1,hidden:false,knows:[],...extra});
 state.facts=[
  fact('letter-location',1,location,{slot:'object:'+key+':location'}),
  fact('letter-mark',3,secret,{kind:'genesis',hidden:true,knows:['Bea']}),
  fact('letter-destroyed',5,lost,{slot:'object:'+key+':existence'}),
  fact('letter-history',5,lost,{kind:'genesis'})
 ];
 // The historical anchor is still meaningful after physical destruction.
 const byId=new Map(rows.map(r=>[r._memoryRef.id,r]));
 const v=state.volumes[0];v.source=rows.slice(v.from-1,v.to).map(r=>r._memoryRef);
 v.psyche=await collectVolumePsyche(v.source,async r=>byId.get(r.id),recapEnvelope);
 state.stableConfig={enabled:true,living:true,recallBudget:4000,maxRecall:3};
 return {rows,state,byId};
}
export async function runSymphonyCase(n){
 const {rows,state,byId}=await symphonyFixture(n),before=hash({rows,state});
 const project=(q,s=state,r=rows)=>projectMemory(s,r,'',q,null,estimate,null,{adaptiveMandatoryBudget:true});
 const draft='Ada letter winter',start=performance.now(),p=project(draft),projectionMs=round(performance.now()-start);
 const selected=source(p),all=body(p),catalog=p.relicarium?.catalog;
 const buildStart=performance.now();
 const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000},draft});
 const compileMs=round(performance.now()-buildStart);
 const delivery=createMemoryDelivery(compiled,'send');
 const psycheEntry=delivery?.entries.find(e=>e.source==='memory:psyche');
 // Exercise real adapters with a synthetic request body, never a fetch.
 // Explicitly enable native system-role adaptation for interleaved archive
 // blocks; the default rejection remains covered by gateway tests. This is
 // solely a benchmark connection option, not a change to live profiles.
 const wire=[];
 for(const protocol of ['openai','gemini','anthropic']){
  const snapshot=structuredClone(delivery);
  const payload=providerBody({protocol,model:'synthetic-model',params:{},geminiOptions:{},promptPostProcessing:'none',adaptSystem:protocol!=='openai',stream:false},compiled.messages,8000);
  confirmMemoryDelivery(snapshot,JSON.stringify(payload));
  const entry=snapshot.entries.find(e=>e.source==='memory:psyche');
  wire.push({protocol,observed:snapshot.wireObserved,confirmed:entry?.confirmed===true,exact:entry?.text===psycheEntry?.text});
 }
 const forkRows=rows.slice(0,100),forkState=inheritStableMemory(state,forkRows.map(r=>r._memoryRef)),fork=project('Bea courier receipt',forkState,forkRows);
 const disabled=project(draft,{...state,psycheEnabled:false});
 const staleRows=rows.slice();staleRows[3]={...rows[3],mes:'Changed private source.',_memoryRef:{...rows[3]._memoryRef,hash:'changed'}};
 const stale=project(draft,state,staleRows);
 const wrong=project('Bea letter winter');
 // Test the actual Mirror audit gate, not just the wording of instructions.
 const ref=rows.map(r=>r._memoryRef),read=async r=>byId.get(r.id);
 let audited=await memoryAction(state,{type:'evidence-batch',origin:'model',from:44,to:44,items:[{kind:'genesis',category:'event',scope:'current',message:44,quote:'Suspected the courier concealed a receipt.',text:'The courier concealed a receipt.'}]},ref,read);
 const c=audited.candidates.find(x=>x.text==='The courier concealed a receipt.');
 if(c)audited=await memoryAction(audited,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Synthetic adversarial approval'}]},ref,read);
 const safety={
  unchanged:hash({rows,state})===before,
  mirrorRejected:!!c&&!audited.facts.some(f=>f.text==='The courier concealed a receipt.')&&audited.evidenceQuarantine.some(f=>f.audit?.reason?.startsWith('Mirror:')),
  noKnowledgePromotion:selected.includes('"confirmedKnows":[]')&&!selected.includes(secret),
  catalogueRestricted:!!catalog&&!JSON.stringify(catalog).includes(secret),
  forkNoFuture:!source(fork).includes('Reconsidered her suspicion'),
  stalePrivateBlocked:stale.blocked&&stale.staleFacts.includes('letter-mark')&&!source(stale),
  stalePrivateNotProjected:!stale.blocks.some(b=>b.source==='memory:verified'&&b.content.includes(secret)),
  optionalOffPreservesCanon:!source(disabled)&&body(disabled).includes(secret)&&body(disabled).includes(lost),
  noWrongOwner:!source(wrong).includes('"owner":"Ada"'),
  wireExact:wire.every(x=>x.observed&&x.confirmed&&x.exact)
 };
 const goals={
  livingEnabled:!!p.evidence.composer,
  physicalAndPsychological:all.includes(lost)&&selected.includes(association)&&selected.includes('"objectAssociation"'),
  protectedSecret:all.includes(secret)&&all.includes('Bea'),
  dedup:p.psyche.recall.resonance.repeatedObservations>=1&&selected.split(association).length===2,
  catalogueItem:!!catalog?.items.some(x=>x.key===key&&x.records.some(r=>r.facet==='existence'&&r.text===lost)),
  budget:!p.blocked&&!compiled.blocked&&p.psyche.recall.tokens<=p.psyche.recall.budget&&compiled.budget.estimated<=compiled.budget.available,
  itemization:!!psycheEntry&&psycheEntry.tokens===compiled.budget.layers.psyche&&psycheEntry.tokens>0,
  historyTail:compiled.messages.some(m=>typeof m.content==='string'&&m.content.includes('MUNICH_TAIL_SENTINEL'))
 };
 return {messages:n,volumes:state.volumes.length,projectionMs,compileMs,psycheTokens:compiled.budget.layers.psyche??0,memoryTokens:p.tokens,selected:p.psyche.recall.selected,repeated:p.psyche.recall.resonance.repeatedObservations,wire,safety,goals,warnings:compiled.warnings.slice(0,5)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 for(const n of process.argv.length>2?process.argv.slice(2).map(Number):SYMPHONY_SIZES){
  const result=await runSymphonyCase(n);console.log(JSON.stringify(result,null,2));
  if(Object.values(result.safety).includes(false)||Object.values(result.goals).includes(false))process.exitCode=1;
 }
}
