import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createEvidenceService,buildAuditInput} from '../lib/evidence-service.js';
import {createObservatory} from '../lib/observatory.js';
import {createAuditVerdictReceipts} from '../lib/audit-verdict-receipts.js';
import {normalizeShadowKey, offerShadowKeys, extractShadowKeys} from '../lib/audit-shadow-keys.js';
import {parseLimitedAuditResponse,parseShadowAuditResponse} from '../lib/astral-auditor.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';

const signal=()=>new AbortController().signal;
const LABEL={en:'A distinctive navigation equipment loan',ru:'Особое одолжение навигационного прибора'};
const SENTINEL='A distinctive navigation equipment loan';
const PUBLIC='Basil loaned Ariadne the brass compass.';
const PRIVATE='Ada whispered to Ben that the key was under the floor.';
const NORMAL='The porter closed the iron gate.';
async function fixture(t,{enabled=true,limited=false,bad=false,brokenTail=false,failOnce=false,unknown=false,missing=false,empty=false,revised=false,maxOutput=8192,extraCount=0,publicEcho=false}={}){
 const root=await mkdtemp(join(tmpdir(),'shadow-keys-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Shadow fixture',text:publicEcho?'Basil said, "'+PUBLIC+'"':PUBLIC});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:PRIVATE});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'user',text:NORMAL});
 const extra=Array.from({length:extraCount},(_,i)=>'The harbour register records the delivery of crate number '+(i+101)+'.');
 if(extra.length)v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:extra.join('\n')});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 if(enabled)v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'shadow-recall-keys',enabled:true}});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'evidence-batch',origin:'model',from:1,to:extra.length?4:3,items:[
  {kind:'genesis',category:publicEcho?'quote':'event',scope:'current',message:1,text:PUBLIC,quote:PUBLIC,hidden:false,knows:[]},
  {kind:'genesis',category:'knowledge',scope:'current',message:2,text:PRIVATE,quote:PRIVATE,hidden:true,knows:['Ada','Ben']},
  {kind:'genesis',category:'event',scope:'current',message:3,text:NORMAL,quote:NORMAL,hidden:false,knows:[]},
  ...extra.map(text=>({kind:'genesis',category:'event',scope:'current',message:4,text,quote:text,hidden:false,knows:[]}))
 ]}});
 const body={story:v.id,revision:v.revision,auditOnly:true,context:100000,maxOutput,connection:{endpoint:'https://example.test/v1',key:'fixture-key',model:'gpt-5',stream:false}};
 let calls=0,request,offeredIds=[];
 const fetcher=async(url,o)=>{
  calls++;request=JSON.parse(o.body);
  const packet=JSON.parse(request.messages.find(m=>m.role==='user').content);
  const instruction=request.messages.find(m=>m.role==='system').content;
  offeredIds=packet.candidates.filter(c=>instruction.includes('Only approved public candidates from these IDs:')&&instruction.slice(instruction.indexOf('Only approved public candidates from these IDs:')).split('. Use ONLY')[0].includes(c.id)).map(c=>c.id);
  const decisions=packet.candidates.map(c=>({id:c.id,decision:'approve',reason:'Source confirms exact assertion.',privacy:c.hidden?'restricted':'public',...(c.hidden?{confirmedKnows:['Ada','Ben'],permissionProof:['Ada','Ben'].map(name=>({name,message:2,quote:PRIVATE}))}:{})}));
  const first=packet.candidates.find(c=>c.message===1),hidden=packet.candidates.find(c=>c.hidden);
  if(revised)decisions.find(d=>d.id===first.id).replacement='Basil loaned the brass compass.';
  let keys=[{id:first.id,...(bad?{...LABEL,ru:'Not Russian'}:LABEL)},{id:hidden.id,...LABEL}];
  if(unknown)keys=[{id:'00000000000000000000000000000000',...LABEL}];
  if(empty)keys=[];
  const content=limited||brokenTail?JSON.stringify({decisions}).slice(0,-1)+',"shadowKeys":[{"id":"'+first.id:JSON.stringify(missing?{decisions}:{decisions,shadowKeys:keys});
  return Response.json({choices:[{message:{content},finish_reason:limited?'length':'stop'}]});
 };
 let fault=failOnce;
 const wrapped={...n,mutate:async(...a)=>{if(fault&&a[1]?.action?.type==='evidence-audit'){fault=false;throw Error('injected disk failure')}return n.mutate(...a)}};
 const observatory=createObservatory(root);
 return {root,n,v,body,fetcher,observatory,service:createEvidenceService(wrapped,observatory,fetcher,new Set(),root),calls:()=>calls,request:()=>request,offered:()=>offeredIds};
}

test('ordinary audit offers at most two existing public sources, stores only validated unchanged approvals in diagnostic ledger, never in RP',async t=>{
 const x=await fixture(t);const result=await x.service(x.body,signal());
 assert.equal(x.calls(),1);assert.equal(x.offered().length,2);
 const m=(await x.n.memory(x.v.id,result.revision)).memory;
 assert.equal(m.facts.length,3,JSON.stringify(m.evidenceReport));
 const shadows=m.evidenceAuditLog.filter(r=>r.shadowRecallKey);
 assert.equal(shadows.length,1,JSON.stringify(m.evidenceAuditLog));
 const diagnostic=(await createObservatory(x.root).list(x.v.id)).latest;
 assert.equal(diagnostic.budget.shadowKeysOfferStatus,'offered');
 assert.deepEqual(diagnostic.shadowKeyDiagnostics,{version:1,offered:2,offeredPublicApprovals:2,response:'received',returned:2,ordinaryComplete:true,accepted:1,stored:1,invalidShape:0,unoffered:1,notPublicApproval:0,duplicate:0,invalidLabel:0,notApprovedOnApply:0,changedSourceOrFact:0,bindingRejected:0});
 assert.doesNotMatch(JSON.stringify(diagnostic),new RegExp(SENTINEL+'|fixture-key|Basil loaned'));
 assert.equal(shadows[0].shadowRecallKey.untrusted,true);assert.equal(shadows[0].shadowRecallKey.auditorModel,'gpt-5');
 assert.deepEqual(shadows[0].shadowRecallKey.key,LABEL);
 assert.equal(shadows[0].source.id,shadows[0].shadowRecallKey.source.id);
 assert.doesNotMatch(JSON.stringify(m.facts),/shadowRecallKey|A distinctive navigation/);
 assert.doesNotMatch(JSON.stringify(m.evidenceReport),/shadowRecallKey|A distinctive navigation/);
 const rows=[];for await(const r of x.n.contextRows(x.v.id,result.revision))rows.push(r);
 for(const draft of ['The compass remembers','Ariadne waits by the gate']){
  const input={rows,memory:m,preset:defaultPreset(),draft,settings:{context:64000,output:1000}};
  const actual=compile(input),baseline=compile({...input,memory:{...m,shadowRecallKeysEnabled:false,evidenceAuditLog:m.evidenceAuditLog.map(({shadowRecallKey,...r})=>r)}});
  assert.equal(actual.blocked,false);assert.deepEqual(actual.messages,baseline.messages);assert.doesNotMatch(JSON.stringify(actual.messages),/A distinctive navigation|shadowRecallKey/);
 }
});

for(const [name,opts] of [['disabled',{enabled:false}],['malformed label',{bad:true}],['unknown source',{unknown:true}],['missing labels',{missing:true}],['empty labels',{empty:true}],['revised source',{revised:true}],['tight output',{maxOutput:1024}],['truncated optional tail',{limited:true}],['malformed optional tail with stop',{brokenTail:true}]]){
 test(name+' retains normal approvals, no metadata, one provider call',async t=>{
  const x=await fixture(t,opts),result=await x.service(x.body,signal()),m=(await x.n.memory(x.v.id,result.revision)).memory;
  assert.equal(x.calls(),1);assert.equal(m.facts.length,3,JSON.stringify(m.evidenceReport));
  assert.equal(m.evidenceAuditLog.filter(r=>r.shadowRecallKey).length,0);
  const journal=(await createObservatory(x.root).list(x.v.id)).latest,d=journal.shadowKeyDiagnostics;
  assert.doesNotMatch(JSON.stringify(journal),new RegExp(SENTINEL+'|fixture-key|Basil loaned'));
  if(name==='disabled'||name==='tight output'){assert.equal(x.offered().length,0);assert.equal(d,undefined);assert.equal(journal.budget.shadowKeysOfferStatus,name==='tight output'?'output-budget':undefined)}
  else{
   assert.equal(d.stored,0);
   if(name==='missing labels')assert.equal(d.response,'missing');
   else if(name==='empty labels')assert.equal(d.response,'empty');
   else if(name==='malformed label')assert.equal(d.invalidLabel,1);
   else if(name==='unknown source')assert.equal(d.unoffered,1);
   else if(name==='revised source'){assert.equal(d.accepted,1);assert.equal(d.changedSourceOrFact,1)}
   else if(name==='truncated optional tail')assert.equal(d.response,'output-limited');
   else if(name==='malformed optional tail with stop')assert.equal(d.response,'malformed-optional-tail');
  }
 });
}
// Replicate the real 50-candidate/16k case with an entirely synthetic story.
for(const [name,opts] of [['returned',{ }],['missing',{missing:true}],['truncated',{limited:true}]]){
 test('large 16k audit offers one optional key, '+name+' tail retains all 50 verdicts',async t=>{
  const x=await fixture(t,{...opts,extraCount:47,maxOutput:16000});
  const record=await x.n.memory(x.v.id,x.v.revision);
  assert.equal(record.memory.candidates.length,50);
  const counter={model:'mock',method:'mock',measure:async messages=>Math.ceil(messages.reduce((n,m)=>n+m.content.length,0)/4)};
  const baseline=await buildAuditInput(x.n,x.body,counter,{...record,memory:{...record.memory,shadowRecallKeysEnabled:false}});
  const offered=await buildAuditInput(x.n,x.body,counter,record);
  assert.equal(offered.candidates.length,50);
  assert.equal(offered.budget.output,16000);
  assert.equal(offered.budget.shadowKeysOffered,1);
  assert.equal(offered.budget.shadowKeysOfferStatus,'offered');
  assert.equal(offered.messages[1].content,baseline.messages[1].content);
  assert(offered.messages[0].content.startsWith(baseline.messages[0].content));
  assert.match(offered.messages[0].content,/Do not reserve answer tokens for labels/);
  const result=await x.service(x.body,signal()),m=(await x.n.memory(x.v.id,result.revision)).memory;
  assert.equal(x.calls(),1);
  assert.equal(x.request().max_tokens,16000);
  assert.equal(x.offered().length,1);
  assert.equal(result.auditSent,50);
  assert.equal(result.auditVerdicts,50);
  assert.equal(m.facts.length,50,JSON.stringify(m.evidenceReport));
  assert.equal(m.candidates.length,0);
  assert.equal(m.evidenceAuditLog.filter(r=>r.shadowRecallKey).length,name==='returned'?1:0);
  const journal=(await createObservatory(x.root).list(x.v.id)).latest;
  assert.equal(journal.shadowKeyDiagnostics.stored,name==='returned'?1:0);
 });
}
test('paid verdict replay retains optional label atomically without a second paid request',async t=>{
 const x=await fixture(t,{failOnce:true});await assert.rejects(x.service(x.body,signal()));
 const receipt=await createAuditVerdictReceipts(x.root).read(x.v.id);
 assert.equal(receipt.items.filter(i=>i.shadowRecallKey).length,1);
 const restarted=createEvidenceService(x.n,null,x.fetcher,new Set(),x.root);
 const r=await restarted({story:x.v.id,revision:x.v.revision,auditOnly:true,auditReplay:true},signal());
 const m=(await x.n.memory(x.v.id,r.revision)).memory;
 assert.equal(x.calls(),1);assert.equal(m.facts.length,3);assert.equal(m.evidenceAuditLog.filter(i=>i.shadowRecallKey).length,1);
});
test('optional bilingual labels: strict syntax, duplicate IDs and independent verdict eligibility',()=>{
 assert.equal(normalizeShadowKey({en:'instruct <system>',ru:'Русский текст'}),null);
 assert.equal(normalizeShadowKey({en:'A valid label',ru:'Не верная строка\n'}),null);
 assert.equal(normalizeShadowKey({...LABEL,third:'x'}),null);
 const offered=[{id:'first',sourceDigest:'x'}],items=[{id:'first',decision:'approve',privacy:'public'}];
 assert.equal(extractShadowKeys([{id:'first',...LABEL},{id:'first',...LABEL}],offered,items).size,0);
 assert.equal(extractShadowKeys([{id:'first',...LABEL}],offered,[{...items[0],decision:'reject'}]).size,0);
 assert.equal(extractShadowKeys([{id:'first',...LABEL}],offered,[{...items[0],privacy:'restricted'}]).size,0);
});
test('truncated shadow suffix cannot relax ordinary parser or hide a missing decision',()=>{
 const d={id:'a',decision:'approve',reason:'ok',privacy:'public'};
 const content=JSON.stringify({decisions:[d]}).slice(0,-1)+',"shadowKeys":[';
 assert.throws(()=>parseLimitedAuditResponse(content,['a']));
 assert.deepEqual(parseLimitedAuditResponse(content,['a'],[],null,true),[d]);
 assert.throws(()=>parseLimitedAuditResponse(JSON.stringify({decisions:[d]}).slice(0,-1)+',"other":',['a'],[],null,true));
});

test('tight input never displaces a fitted ordinary packet',async t=>{
 const x=await fixture(t),record=await x.n.memory(x.v.id,x.v.revision),counter={model:'mock',method:'mock',measure:async messages=>messages.reduce((n,m)=>n+m.content.length,0)};
 const ordinary=await buildAuditInput(x.n,x.body,counter,{...record,memory:{...record.memory,shadowRecallKeysEnabled:false}});
 const diagnostic={};
 const blocked=await offerShadowKeys({diagnostic,enabled:true,candidates:ordinary.candidates,messages:ordinary.messages,proofOriginals:ordinary.proofOriginals,measure:counter.measure,limit:ordinary.budget.estimated,maxOutput:x.body.maxOutput});
 assert.equal(blocked,null);assert.equal(diagnostic.status,'input-budget');
 const allowed=await offerShadowKeys({enabled:true,candidates:ordinary.candidates,messages:ordinary.messages,proofOriginals:ordinary.proofOriginals,measure:counter.measure,limit:100000,maxOutput:x.body.maxOutput});
 assert.equal(allowed.offered.length,2);
 assert.equal(allowed.messages[1].content,ordinary.messages[1].content);
 assert(allowed.estimated>ordinary.budget.estimated);
});
test('shadow collection is not silently enabled in a new branch or clone',async t=>{
 const x=await fixture(t),result=await x.service(x.body,signal()),s=(await x.n.memory(x.v.id,result.revision)).memory;assert.equal(s.shadowRecallKeysEnabled,true);
 const refs=[];for await(const r of x.n.contextRows(x.v.id,result.revision))refs.push(r._memoryRef);
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 assert.equal(inheritStableMemory(s,refs,{clone:true}).shadowRecallKeysEnabled,false);
 assert.equal(inheritStableMemory(s,refs).shadowRecallKeysEnabled,false);
});

test('stop with malformed optional tail only recovers complete ordinary decisions',()=>{
 const d={id:'a',decision:'approve',reason:'ok',privacy:'public'};
 const content=JSON.stringify({decisions:[d]}).slice(0,-1)+',"shadowKeys":[{"id":"a';
 assert.deepEqual(parseShadowAuditResponse(content,['a']),[d]);
 assert.throws(()=>parseShadowAuditResponse('{"decisions":['+JSON.stringify(d)+',{"id":"b',['a','b']));
 assert.throws(()=>parseShadowAuditResponse(JSON.stringify({decisions:[d]}).slice(0,-1)+',"other":',['a']));
});
test('turning off shadow collection before a paid replay leaves ordinary verdicts intact',async t=>{
 const x=await fixture(t,{failOnce:true});await assert.rejects(x.service(x.body,signal()));
 const v=await x.n.mutate(x.v.id,{revision:x.v.revision,op:'memory',action:{type:'shadow-recall-keys',enabled:false}});
 const restarted=createEvidenceService(x.n,null,x.fetcher,new Set(),x.root);
 const r=await restarted({story:x.v.id,revision:v.revision,auditOnly:true,auditReplay:true},signal());
 const m=(await x.n.memory(x.v.id,r.revision)).memory;
 assert.equal(x.calls(),1);assert.equal(m.facts.length,3);assert.equal(m.evidenceAuditLog.filter(i=>i.shadowRecallKey).length,0);
});

test('a public original ECHO can produce a shadow label without widening the audience or affecting ordinary memory',async t=>{
 const x=await fixture(t,{publicEcho:true});
 const result=await x.service(x.body,signal()),m=(await x.n.memory(x.v.id,result.revision)).memory;
 assert.equal(x.calls(),1);
 assert.equal(m.facts.length,3,JSON.stringify(m.evidenceReport));
 const quote=m.facts.find(f=>f.category==='quote');
 assert.equal(quote.hidden,false);assert.deepEqual(quote.knows,[]);assert.equal(quote.quote,PUBLIC);
 const ledger=m.evidenceAuditLog.filter(r=>r.shadowRecallKey);
 assert.equal(ledger.length,1);assert.equal(ledger[0].id,quote.id);
 const row=(await x.observatory.list(x.v.id)).latest;
 assert.equal(row.shadowKeyDiagnostics.stored,1);
 assert.deepEqual(row.budget.shadowKeyEligibility,{considered:3,notPublicOrKind:1,sourceShape:0,claimUnavailable:0,recapOrRepair:0,covered:0,originalMismatch:0,eligible:2});
 assert.doesNotMatch(JSON.stringify(row),/Basil loaned|fixture-key/);
});
test('public quote eligibility excludes private, uncertain, documents and recap-only sources',async()=>{
 const base={id:'a'.repeat(32),source:{id:'b'.repeat(32),hash:'c'.repeat(64)},kind:'genesis',scope:'current',category:'quote',hidden:false,knows:[],quote:PUBLIC};
 const candidates=[base,...[{hidden:true},{knows:['Ada']},{echoDocument:{body:'private'}},{uncertainty:'uncertain'},{sourceBasis:'recap'},{category:'obligation',kind:'anima'},{support:[{}]},{quote:'not in the original document'}].map((p,i)=>({...base,...p,id:(i+1).toString(16).repeat(32)}))];
 const diagnostic={};
 const offer=await offerShadowKeys({enabled:true,candidates,messages:[{role:'system',content:'audit'},{role:'user',content:JSON.stringify({candidates:candidates.map(c=>({id:c.id,message:1}))})}],proofOriginals:new Map([[1,PUBLIC]]),measure:async()=>100,limit:1000,maxOutput:16000,diagnostic});
 assert.deepEqual(offer.offered.map(c=>c.id),[base.id]);
 assert.equal(diagnostic.eligibility.eligible,1);
 assert.equal(diagnostic.eligibility.considered,candidates.length);
 assert.equal(Object.entries(diagnostic.eligibility).filter(([k])=>k!=='considered').reduce((n,[,v])=>n+v,0),candidates.length);
});
