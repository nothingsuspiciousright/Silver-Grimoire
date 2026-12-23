import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createChronicleService,completedChronicleJob} from '../lib/chronicle-service.js';
import {createEvidenceService} from '../lib/evidence-service.js';
import {emptyMemory,memoryAction,tickChronicle,recapEnvelope,projectMemory} from '../lib/memory-core.js';
import {planEvidenceExtractions} from '../lib/evidence-core.js';
import {EVIDENCE_START as START,EVIDENCE_END as END,volumeEnd,checkVolumeCoverage,splitCombined} from '../lib/chronicle-evidence.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {readPsycheAnnotations,PSYCHE_GENERATION_RULES} from '../lib/psyche-recap.js';
import {psycheSource,verifiedVolumePsyche} from '../lib/psyche-ledger.js';
const settings={op:'start',includeEvidence:true,context:160000,maxOutput:6000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}};
const answer=text=>Response.json({choices:[{message:{content:text},finish_reason:'stop'}]});
const appendix=packet=>'\n'+START+'\n'+JSON.stringify(packet)+'\n'+END;
const quote='Ada⠀kept the lamp.';
const item={kind:'genesis',category:'object',scope:'current',quote:'Ada kept the lamp.',text:'Ada kept the lamp.',message:1,slot:'',due:'',knows:[],hidden:false};
const envelope=text=>'<ru>'+quote+'</ru><en><details closed><summary>recap</summary>\n'+text+'\n</details></en>';
const anon=(mes,i,is_user=false)=>({mes,is_user,_memoryRef:{id:String(i),hash:'h'+i}});
const rootFor=async t=>{const root=await mkdtemp(join(tmpdir(),'star-audit-type-'));t.after(()=>rm(root,{recursive:true,force:true}));return root};
async function setup(t,shift=false){
 const root=await rootFor(t),n=createNarrative(root,createLibrary(root));
 let v=await n.create({title:'Type audit',text:shift?'Before.':envelope('Ada retained the light.')});const id=v.id;
 const mut=async body=>{v=await n.mutate(id,{revision:v.revision,...body})};
 if(shift)await mut({op:'append',text:envelope('Ada retained the light.')});
 await mut({op:'append',text:'Bea left.'});
 await mut({op:'append',text:'PROTECTED'});
 await mut({op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 await mut({op:'memory',action:{type:'volume-draft',from:shift?2:1,to:shift?3:2}});
 const d=(await n.memory(id)).memory.draft;
 const removeFirst=async()=>mut({op:'delete',message:(await n.snapshot(id)).rowIds[0]});
 const generate=async (items,from=1)=>{
  const c=createChronicleService(root,n,null,async(url,o)=>{
   const [sys,src]=JSON.parse(o.body).messages;
   assert.ok(sys.content.includes(volumeEnd(from,from+1)));
   const body=JSON.parse(src.content);
   assert.deepEqual((body.records??body).map(x=>x.message),[from,from+1]);
   assert.ok(!src.content.includes('PROTECTED'));
   return answer('A lamp. [m'+from+'] Bea left. [m'+(from+1)+']\n'+volumeEnd(from,from+1)+appendix({items}));
  });
  const job=await c.generate({...settings,story:id,revision:v.revision,draftId:d.id},new AbortController().signal,()=>{});
  assert.ok(completedChronicleJob(job));
  return async()=>c.mutate({story:id,revision:v.revision,jobId:job.id,op:'commit',autoApply:true});
 };
 return {id,root,n,removeFirst,generate};
}
test('The normal automatic audit repairs unknown layers using an original, preserving adjacent items and proof spacing',async t=>{
 const {id,n,generate}=await setup(t);
 const commit=await generate([{...item,kind:'transfer',category:'gift',quote:'Ada retained the light.'},{...item,message:2,category:'event',text:'Bea left.',quote:'Bea left.'}]);
 const saved=await commit(),state=(await n.memory(id)).memory;
 assert.deepEqual(state.candidates.map(c=>c.kind),['unclassified','genesis']);
 assert.equal(state.facts.length,0);
 let calls=0,packet,system;
 const audit=createEvidenceService(n,null,async(url,o)=>{
  calls++;const {messages}=JSON.parse(o.body);system=messages[0].content;packet=JSON.parse(messages[1].content);
  return answer(JSON.stringify({decisions:packet.candidates.map(c=>({id:c.id,decision:'approve',privacy:'public',reason:'Confirmed transfer.',...(c.classification?{
   classification:{kind:'genesis',category:'object',scope:'current',slot:''},originalProof:{message:1,quote:'Ada kept the lamp.'}}:{})}))}));
 });
 await audit({...settings,story:id,revision:saved.revision,auditOnly:true,automaticVolumeAudit:true},new AbortController().signal);
 assert.equal(calls,1);assert.match(system,/classification.allowedKinds/);assert.match(system,/outstanding promise/);
 assert.deepEqual(packet.candidates[0].classification.allowedKinds,['genesis','anima']);
 assert.ok(JSON.stringify(packet).includes('Ada kept the lamp.'));
 const after=(await n.memory(id)).memory;
 assert.equal(after.facts.length,2);assert.equal(after.candidates.length,0);
 const f=after.facts.find(c=>c.message===1);
 assert.equal(f.quote,quote);assert.equal(f.kind,'genesis');assert.equal(f.category,'object');
 assert.equal(f.auditRevision.previousClassification.kind,'transfer');assert.equal(f.classification,undefined);
});
test('A date or a chapter number is not a final source citation',()=>{
 const check=prose=>checkVolumeCoverage(prose+'\n'+volumeEnd(1,2),1,2).complete;
 for(const prose of ['[October 2] [m1]','Chapter #2','[m4–m2]','[m12]','[m1]'])assert.equal(check(prose),false,prose);
 for(const prose of ['[m2]','[m1–m2]'])assert.equal(check(prose),true);
});
test('A shifted range uses live numbers before sending and rejects a stale answer after sending',async t=>{
 const a=await setup(t,true);await a.removeFirst();
 const commit=await a.generate([item]);await commit();
 const m=(await a.n.memory(a.id)).memory;
 assert.deepEqual(m.volumes.map(v=>[v.from,v.to]),[[1,2]]);assert.equal(m.candidates[0].message,1);
 const b=await setup(t,true),old=await b.generate([{...item,message:2}],2);await b.removeFirst();
 const checkpoint=await createChronicleService(b.root,b.n).status(b.id);
 assert.equal(checkpoint.job.orphan,true);
 await assert.rejects(old(),e=>e.status===409);
 assert.equal((await b.n.memory(b.id)).memory.volumes.length,0);
});
test('A missing layer can become a verified state but cannot bypass source, layer or privacy checks',async()=>{
 const row=anon(envelope('A lamp.'),1),refs=[row._memoryRef],read=async()=>row;
 const state={kind:'anima',category:'object',scope:'current',slot:'object:lamp:custody'};
 const proof={message:1,quote};
 async function apply(fields={},verdict={},kind='both'){
  const {evidence}=splitCombined('Chronicle'+appendix({items:[{...item,kind:undefined,...fields}]}));
  const s=await memoryAction({...emptyMemory(),mode:'chronicle'},{type:'evidence-batch',origin:'model',from:1,to:1,kind,...evidence},refs,read);
  const [c]=s.candidates;assert.ok(c,JSON.stringify(s.evidenceReport));assert.equal(c.kind,'unclassified');
  await assert.rejects(memoryAction(s,{type:'approve',id:c.id},refs,read));
  const manual=await memoryAction(s,{type:'evidence-review',items:[{id:c.id,decision:'approve'}]},refs,read);
  assert.equal(manual.facts.length,0);
  return memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Verified transfer',classification:state,originalProof:proof,...verdict}]},refs,read);
 }
 const out=await apply();assert.equal(out.facts[0].kind,'anima');assert.equal(out.facts[0].slot,state.slot);
 for(const bad of [{classification:undefined},{originalProof:{message:2,quote}},{originalProof:{message:1,quote:'Made up'}},{classification:{...state,slot:''}},{classification:{...state,kind:'entity'}}]){
  const x=await apply({},bad);assert.equal(x.facts.length,0);assert.equal(x.evidenceQuarantine.length,1);
 }
 assert.equal((await apply({hidden:true})).facts.length,0);
 assert.equal((await apply({}, {}, 'genesis')).facts.length,0);
 const hidden=await apply({hidden:true},{privacy:'restricted',confirmedKnows:[],permissionProof:[]});
 assert.equal(hidden.facts[0].hidden,true);assert.deepEqual(hidden.facts[0].knows,[]);
});
test('Psyche owner check is in the prompt and the parser. Old signed annotations still replay',async()=>{
 assert.match(PSYCHE_GENERATION_RULES,/exact same NPC name as owner/);
 const body='HIDDEN [BELIEF | owner: Ada | known: Ada]: Bea suspected a forgery.\nLater Ada privately guessed it was late.';
 const r=anon(envelope(body),0),rows=[r,anon('Protected',1)],refs=rows.map(x=>x._memoryRef),read=async ref=>rows[+ref.id];
 const parsed=readPsycheAnnotations(r,recapEnvelope(r.mes));
 assert.equal(parsed.records.length,0);assert.equal(parsed.warnings[0].code,'psyche-owner-conflict');
 const d=await memoryAction({...emptyMemory(),mode:'chronicle',recent:1},{type:'volume-draft',from:1,to:1},refs,read);
 const m=await memoryAction(d,{type:'volume-apply',id:d.draft.id},refs,read);
 assert.equal(m.volumes[0].psyche.schema,8);
 assert.equal(projectMemory(m,rows).psyche.attributed,0);
 const old={schema:7,...psycheSource(r,refs[0],recapEnvelope,{schema:7})};
 assert.equal(old.records.length,2);
 for(const psyche of [m.volumes[0].psyche,old]){
  const v={...m.volumes[0],psyche};
  assert.deepEqual(verifiedVolumePsyche([{v,start:0,end:1}],rows,recapEnvelope).invalidVolumes,[]);
 }
});
test('A 202-message volume still requests and applies evidence with the protected tail excluded',async t=>{
 const root=await rootFor(t),id='c'.repeat(32);
 const rows=Array.from({length:206},(_,i)=>anon(i<202?(i%2?envelope(item.quote):'Hello.'):'PROTECTED',i,i%2===0)),refs=rows.map(r=>r._memoryRef);
 const read=async ref=>rows[+ref.id];
 let memory=await tickChronicle({...emptyMemory(),mode:'chronicle',recent:4,chronicleConfig:{autoPrepare:true,recapsPerVolume:101}},refs,read);
 const draftId=memory.draft.id;
 const n={snapshot:async()=>({id,rowIds:refs.map(r=>r.id),messages:rows.length,revision:1}),memory:async()=>({memory}),async *contextRows(){yield*rows},
  mutate:async(_,b)=>{memory=await memoryAction(memory,b.action,refs,read);return {revision:2}}};
 let calls=0;
 const svc=createChronicleService(root,n,null,async(url,o)=>{
  calls++;const [instructions,data]=JSON.parse(o.body).messages;
  assert.ok(instructions.content.includes(START));assert.ok(!data.content.includes('PROTECTED'));
  return answer('Volume [m202]\n'+volumeEnd(1,202)+appendix({items:[{...item,message:202}]}));
 });
 const job=await svc.generate({...settings,story:id,revision:1,draftId},new AbortController().signal,()=>{});
 await svc.mutate({story:id,revision:1,jobId:job.id,op:'commit',autoApply:true});
 assert.equal(calls,1);assert.equal(memory.candidates[0].message,202);
 assert.equal(planEvidenceExtractions(memory,refs).length,0);
 await assert.rejects(memoryAction(memory,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:202,items:[]},refs,read));
});
test('A private unknown type needs both a supported psychological slot and a restricted verdict',async()=>{
 const span='Ada decided to leave the city.',r=anon('<ru>'+span+'</ru><en>Ada made a decision.</en>',0);
 const refs=[r._memoryRef],read=async()=>r;
 const {evidence}=splitCombined('Chronicle'+appendix({items:[{...item,kind:'psyche',category:'psychology',text:span,quote:span}]}));
 const s=await memoryAction({...emptyMemory(),mode:'chronicle'},{type:'evidence-batch',origin:'model',from:1,to:1,kind:'both',...evidence},refs,read);
 const [c]=s.candidates;assert.equal(c.kind,'unclassified');assert.equal(c.hidden,true);
 const classification={kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:departure'};
 const apply=fields=>memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',classification,reason:'Original explicitly names Ada.',privacy:'restricted',originalProof:{message:1,quote:span},confirmedKnows:[],permissionProof:[],...fields}]},refs,read);
 for(const fields of [{privacy:'public'},{classification:{...classification,slot:'condition:bea'}},{confirmedKnows:['Bea']}]){
  const denied=await apply(fields);assert.equal(denied.facts.length,0);
  assert.equal(denied.evidenceQuarantine[0].kind,'unclassified');
 }
 const verified=await apply({});
 assert.equal(verified.facts[0].slot,classification.slot);assert.equal(verified.facts[0].hidden,true);
 assert.deepEqual(verified.facts[0].knows,[]);
});
