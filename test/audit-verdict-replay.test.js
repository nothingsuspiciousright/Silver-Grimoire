import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createEvidenceService} from '../lib/evidence-service.js';
import {createAuditVerdictReceipts} from '../lib/audit-verdict-receipts.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';

const signal=()=>new AbortController().signal;
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'astral-replay-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Recovery fixture',text:'The bell rang.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:'Ada privately told Ben that the hidden key was buried.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'evidence-batch',origin:'model',from:1,to:2,items:[
 {kind:'genesis',category:'event',scope:'current',message:1,text:'The bell rang.',quote:'The bell rang.',hidden:false,knows:[]},
 {kind:'genesis',category:'knowledge',scope:'current',message:2,text:'Ada privately told Ben that the hidden key was buried.',quote:'Ada privately told Ben that the hidden key was buried.',hidden:true,knows:['Ada','Ben']}
 ]}});
 const body={story:v.id,revision:v.revision,auditOnly:true,context:100000,maxOutput:8192,connection:{endpoint:'https://example.test/v1',key:'fixture-key-not-in-receipt',model:'gpt-5',stream:false}};
 let calls=0;const fetcher=async(url,o)=>{
  calls++;
  const p=JSON.parse(o.body),packet=JSON.parse(p.messages.find(m=>m.role==='user').content);
  assert.equal(packet.candidates.length,2);
  const decisions=packet.candidates.map(c=>({id:c.id,decision:'approve',reason:'Source confirms exact assertion.',privacy:c.hidden?'restricted':'public',...(c.hidden?{confirmedKnows:['Ada','Ben'],permissionProof:['Ada','Ben'].map(name=>({name,message:2,quote:'Ada privately told Ben that the hidden key was buried.'}))}:{})}));
  return Response.json({choices:[{message:{content:JSON.stringify({decisions})},finish_reason:'stop'}]});
 };
 // Real narrative store with a one-time injected disk failure at the
 // mutation entry point, after the provider output has been resolved.
 let failOnce=true;
 const wrapped={...n,mutate:async(...args)=>{
  if(failOnce&&args[1]?.action?.type==='evidence-audit'){failOnce=false;throw Error('injected local write failure')}
  return n.mutate(...args);
 }};
 const service=createEvidenceService(wrapped,null,fetcher,new Set(),root);
 return {root,n,v,body,service,calls:()=>calls,fetcher};
}
test('paid verdict receipt survives local commit error and process restart; retry never calls provider',async t=>{
 const x=await fixture(t);
 await assert.rejects(x.service(x.body,signal()),/Auxiliary request failed/);
 assert.equal(x.calls(),1);
 assert.equal((await x.n.memory(x.v.id)).memory.facts.length,0);
 assert.equal((await x.service.status(x.v.id)).auditReceipt.count,2);
 const stored=await readFile(join(x.root,'audit-verdict-receipts',x.v.id+'.json'),'utf8');
 assert.doesNotMatch(stored,/fixture-key-not-in-receipt|example\.test|messages":/);
 const restarted=createEvidenceService(x.n,null,x.fetcher,new Set(),x.root);
 await assert.rejects(restarted(x.body,signal()),/Saved audit verdicts pending/);
 const applied=await restarted({story:x.v.id,revision:x.v.revision,auditOnly:true,auditReplay:true},signal());
 assert.equal(applied.auditReplayApplied,2);
 assert.equal(applied.auditReplayPending,0);
 assert.equal(x.calls(),1);
 const m=(await x.n.memory(x.v.id,applied.revision)).memory;
 assert.equal(m.facts.length,2,JSON.stringify(m.evidenceReport));
 assert.deepEqual(m.facts.find(f=>f.hidden).knows,['Ada','Ben']);
 assert.equal((await restarted.status(x.v.id)).auditReceipt,null);
 assert.equal((await restarted.status(x.v.id)).auditAwaitingConsent,false);
 const again=await restarted({story:x.v.id,revision:applied.revision,auditOnly:true,auditReplay:true},signal());
 assert.equal(again.auditStatus,'no-receipt');assert.equal(x.calls(),1);
});
test('stale selected source cannot be replayed; explicit local discard preserves candidates',async t=>{
 const x=await fixture(t);
 await assert.rejects(x.service(x.body,signal()));
 const v=await x.n.mutate(x.v.id,{revision:x.v.revision,op:'edit',message:(await x.n.snapshot(x.v.id)).rowIds[1],text:'The key was not buried.'});
 const restarted=createEvidenceService(x.n,null,x.fetcher,new Set(),x.root);
 await assert.rejects(restarted({story:x.v.id,revision:v.revision,auditOnly:true,auditReplay:true},signal()),/sources changed/);
 assert.equal((await x.n.memory(x.v.id)).memory.facts.length,0);assert.equal(x.calls(),1);
 assert.ok((await restarted.status(x.v.id)).auditReceipt);
 const discard=await restarted({story:x.v.id,revision:v.revision,auditOnly:true,auditReplayDiscard:true},signal());
 assert.equal(discard.auditReplayDiscarded,true);assert.equal((await restarted.status(x.v.id)).auditReceipt,null);
 assert.equal((await x.n.memory(x.v.id)).memory.candidates.length,2);assert.equal(x.calls(),1);
});
test('changed candidate fingerprint rejects saved verdict even with identical source rows',async t=>{
 const x=await fixture(t);
 await assert.rejects(x.service(x.body,signal()));
 const before=(await x.n.memory(x.v.id)).memory,c=before.candidates[0];
 const v=await x.n.mutate(x.v.id,{revision:x.v.revision,op:'memory',action:{type:'evidence-edit',...c,kind:'genesis',text:'A different claim despite identical quotation'}});
 const restarted=createEvidenceService(x.n,null,x.fetcher,new Set(),x.root);
 await assert.rejects(restarted({story:x.v.id,revision:v.revision,auditOnly:true,auditReplay:true},signal()),/candidate changed/);
 assert.equal((await x.n.memory(x.v.id)).memory.facts.length,0);assert.equal(x.calls(),1);
});
test('receipt survives committed mutation acknowledgement loss and cannot duplicate approved rows',async t=>{
 const x=await fixture(t);
 await assert.rejects(x.service(x.body,signal()));
 const receipt=await createAuditVerdictReceipts(x.root).read(x.v.id);
 const v=await x.n.mutate(x.v.id,{revision:x.v.revision,op:'memory',action:{type:'evidence-audit',items:receipt.items}});
 assert.equal((await x.n.memory(x.v.id)).memory.facts.length,2);
 const restarted=createEvidenceService(x.n,null,x.fetcher,new Set(),x.root);
 const replay=await restarted({story:x.v.id,revision:v.revision,auditOnly:true,auditReplay:true},signal());
 assert.equal(replay.auditReplayApplied,0);
 assert.equal((await x.n.memory(x.v.id)).memory.facts.length,2);assert.equal(x.calls(),1);
 assert.equal((await restarted.status(x.v.id)).auditReceipt,null);
});

test('per-item storage/application error retains only unresolved verdict and unrelated paid holds',async t=>{
 const x=await fixture(t);
 // Inject an application error for one item in an otherwise successful
 // durable mutation. The receipt still contains the original valid verdict.
 let fail=true;
 const wrapped={...x.n,mutate:async(id,body)=>{
  if(fail&&body.action?.type==='evidence-audit'){fail=false;return x.n.mutate(id,{...body,action:{...body.action,items:body.action.items.map((item,index)=>index?item:{...item,fingerprint:'0'.repeat(64)})}})}
  return x.n.mutate(id,body);
 }};
 const service=createEvidenceService(wrapped,null,x.fetcher,new Set(),x.root);
 const first=await service(x.body,signal());assert.equal(first.auditReplayPending,1);assert.equal((await service.status(x.v.id)).auditReceipt.count,1);
 assert.equal((await x.n.memory(x.v.id)).memory.facts.length,1);
 // An independent story's receipt and paid hold have independent keys.
 const other=await x.n.create({title:'Independent story',text:'Other opening'});
 const receipts=createAuditVerdictReceipts(x.root),r=await receipts.read(x.v.id);
 await receipts.save(other.id,{...r,story:other.id});
 const {createMemoryPaidGuard}=await import('../lib/memory-paid-guard.js');
 const paid=createMemoryPaidGuard(x.root);await paid.beginAudit(other.id);
 // Introduce an unrelated model candidate in this story, without changing
 // selected source rows, so retry must not clear its outstanding paid hold.
 const v=await x.n.mutate(x.v.id,{revision:first.revision,op:'memory',action:{type:'evidence-batch',origin:'model',from:1,to:1,items:[{kind:'genesis',category:'event',scope:'current',message:1,text:'A distinct assertion from the same source.',quote:'The bell rang.'}]}});
 const replay=await service({story:x.v.id,revision:v.revision,auditOnly:true,auditReplay:true},signal());
 assert.equal(replay.auditReplayApplied,1);assert.equal(replay.auditReplayPending,0);assert.equal(replay.auditPending,1);
 assert.equal(await paid.awaitingAudit(x.v.id),true);assert.equal(await paid.awaitingAudit(other.id),true);
 assert.ok(await receipts.read(other.id));assert.equal(await receipts.read(x.v.id),null);
 assert.equal(x.calls(),1);assert.equal((await x.n.memory(x.v.id)).memory.facts.length,2);
});


test('verified backup preserves proof-resolved pending audit verdicts for local replay after restore',async t=>{
 const x=await fixture(t),parent=await mkdtemp(join(tmpdir(),'astral-restored-'));t.after(()=>rm(parent,{recursive:true,force:true}));
 await assert.rejects(x.service(x.body,signal()),/Auxiliary request failed/);assert.equal(x.calls(),1);
 const archive=join(parent,'backup'),restored=join(parent,'restored');
 await makeBackup(x.root,archive);await restoreBackup(archive,restored);
 const n=createNarrative(restored,createLibrary(restored)),service=createEvidenceService(n,null,x.fetcher,new Set(),restored);
 assert.equal((await service.status(x.v.id)).auditReceipt.count,2);
 const result=await service({story:x.v.id,revision:x.v.revision,auditOnly:true,auditReplay:true},signal());
 assert.equal(result.auditReplayApplied,2);assert.equal(x.calls(),1);
 const facts=(await n.memory(x.v.id,result.revision)).memory.facts;
 assert.equal(facts.length,2);assert.deepEqual(facts.find(f=>f.hidden).knows,['Ada','Ben']);
 assert.equal((await service.status(x.v.id)).auditReceipt,null);
 assert.equal((await x.service.status(x.v.id)).auditReceipt.count,2); // source unchanged
});

test('already-paid recovery receipt consumes duplicate exact support and quarantines a later unanchored proof without another API call',async t=>{
 const x=await fixture(t);
 const m=(await x.n.memory(x.v.id,x.v.revision)).memory;
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 let v=await x.n.mutate(x.v.id,{revision:x.v.revision,op:'memory',action:{type:'evidence-audit',items:m.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Earlier audit needs more original evidence'}))}});
 v=await x.n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 const candidates=(await x.n.memory(v.id,v.revision)).memory.candidates,a=candidates.find(c=>c.message===1),b=candidates.find(c=>c.message===2);
 const items=[
  {id:a.id,fingerprint:auditFingerprint(a),decision:'approve',privacy:'public',reason:'Later unsupported context',supportProof:[{message:2,quote:b.quote}]},
  {id:b.id,fingerprint:auditFingerprint(b),decision:'approve',privacy:'restricted',reason:'Exact original private utterance',supportProof:[{message:2,quote:b.quote},{message:2,quote:b.quote}],confirmedKnows:['Ada','Ben'],permissionProof:['Ada','Ben'].map(name=>({name,message:2,quote:b.quote}))}
 ];
 await createAuditVerdictReceipts(x.root).save(v.id,{version:1,story:v.id,revision:v.revision,archive:await x.n.auditArchiveSignature(v.id,v.revision),items});
 const service=createEvidenceService(x.n,null,()=>{throw Error('No provider allowed during local replay')},new Set(),x.root);
 const result=await service({story:v.id,revision:v.revision,auditOnly:true,auditReplay:true},signal());
 assert.equal(result.auditReplayApplied,2);assert.equal(result.auditReplayApproved,1);assert.equal(result.auditReplayQuarantined,1);assert.equal(result.auditReplayPending,0);assert.equal((await service.status(v.id)).auditReceipt,null);
 const after=(await x.n.memory(v.id)).memory;assert.equal(after.facts.length,1);assert.deepEqual(after.facts[0].knows,['Ada','Ben']);assert.equal(after.evidenceQuarantine.length,1);assert.equal(after.candidates.length,0);assert.equal(x.calls(),0);
});
