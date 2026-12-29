import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createEvidenceService,buildAuditInput} from '../lib/evidence-service.js';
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
async function fixture(t,{enabled=true,limited=false,bad=false,brokenTail=false,failOnce=false,unknown=false,maxOutput=8192}={}){
 const root=await mkdtemp(join(tmpdir(),'shadow-keys-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Shadow fixture',text:PUBLIC});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:PRIVATE});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'user',text:NORMAL});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 if(enabled)v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'shadow-recall-keys',enabled:true}});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'evidence-batch',origin:'model',from:1,to:3,items:[
  {kind:'genesis',category:'event',scope:'current',message:1,text:PUBLIC,quote:PUBLIC,hidden:false,knows:[]},
  {kind:'genesis',category:'knowledge',scope:'current',message:2,text:PRIVATE,quote:PRIVATE,hidden:true,knows:['Ada','Ben']},
  {kind:'genesis',category:'event',scope:'current',message:3,text:NORMAL,quote:NORMAL,hidden:false,knows:[]}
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
  let keys=[{id:first.id,...(bad?{...LABEL,ru:'Not Russian'}:LABEL)},{id:hidden.id,...LABEL}];
  if(unknown)keys=[{id:'00000000000000000000000000000000',...LABEL}];
  const content=limited||brokenTail?JSON.stringify({decisions}).slice(0,-1)+',"shadowKeys":[{"id":"'+first.id:JSON.stringify({decisions,shadowKeys:keys});
  return Response.json({choices:[{message:{content},finish_reason:limited?'length':'stop'}]});
 };
 let fault=failOnce;
 const wrapped={...n,mutate:async(...a)=>{if(fault&&a[1]?.action?.type==='evidence-audit'){fault=false;throw Error('injected disk failure')}return n.mutate(...a)}};
 return {root,n,v,body,fetcher,service:createEvidenceService(wrapped,null,fetcher,new Set(),root),calls:()=>calls,request:()=>request,offered:()=>offeredIds};
}

test('ordinary audit offers at most two existing public sources, stores only validated unchanged approvals in diagnostic ledger, never in RP',async t=>{
 const x=await fixture(t);const result=await x.service(x.body,signal());
 assert.equal(x.calls(),1);assert.equal(x.offered().length,2);
 const m=(await x.n.memory(x.v.id,result.revision)).memory;
 assert.equal(m.facts.length,3,JSON.stringify(m.evidenceReport));
 const shadows=m.evidenceAuditLog.filter(r=>r.shadowRecallKey);
 assert.equal(shadows.length,1,JSON.stringify(m.evidenceAuditLog));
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

for(const [name,opts] of [['disabled',{enabled:false}],['malformed label',{bad:true}],['unknown source',{unknown:true}],['tight output',{maxOutput:1024}],['truncated optional tail',{limited:true}],['malformed optional tail with stop',{brokenTail:true}]]){
 test(name+' retains normal approvals, no metadata, one provider call',async t=>{
  const x=await fixture(t,opts),result=await x.service(x.body,signal()),m=(await x.n.memory(x.v.id,result.revision)).memory;
  assert.equal(x.calls(),1);assert.equal(m.facts.length,3,JSON.stringify(m.evidenceReport));
  assert.equal(m.evidenceAuditLog.filter(r=>r.shadowRecallKey).length,0);
  if(name==='disabled'||name==='tight output')assert.equal(x.offered().length,0);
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
 const blocked=await offerShadowKeys({enabled:true,candidates:ordinary.candidates,messages:ordinary.messages,proofOriginals:ordinary.proofOriginals,measure:counter.measure,limit:ordinary.budget.estimated,maxOutput:x.body.maxOutput});
 assert.equal(blocked,null);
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
