import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
import {createChronicleService,completedChronicleJob} from '../lib/chronicle-service.js';
import {createEvidenceService} from '../lib/evidence-service.js';
import {automaticAuditOffer,readyCheckpointRecovery,memoryCheckpointAction} from '../public/memory-live.js';
import {EVIDENCE_START,EVIDENCE_END,volumeEnd} from '../lib/chronicle-evidence.js';

const connection={endpoint:'https://example.invalid/v1',key:'fixture',model:'fixture',stream:false};
const answer=content=>Response.json({choices:[{message:{content},finish_reason:'stop'}]});
const scene=(text,recap)=>'<ru>'+text+'</ru><en><details closed><summary>recap</summary>\n'+recap+'\n</details></en>';
const signal=()=>new AbortController().signal;
const open=dir=>{
 const identity=createIdentity(dir),n=createNarrative(dir,createLibrary(dir),identity);
 return {n,identity,s:createSpectrum(dir,n,identity)};
};

test('Chronicle from an interrupted backup through type repair, restricted recall, swipe and undo',async t=>{
 const root=await mkdtemp(join(tmpdir(),'star-cycle-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const data=join(root,'data'),backup=join(root,'backup'),restored=join(root,'restored');
 let {n,identity,s}=open(data);
 const original='Ada⠀gave Bea a compass.',belief='Ada suspected a forgery.',secret='The compass reminded Ada of a winter crossing.';
 let v=await n.create({title:'Harbour',text:scene(original,'Bea received the compass.')});
 const id=v.id,mutate=async body=>{v=await n.mutate(id,{revision:v.revision,...body})};
 const act=action=>mutate({op:'memory',action});
 const memory=async()=>(await n.memory(id)).memory;
 await mutate({op:'append',role:'user',text:'Bea walked to the pier.'});
 await mutate({op:'append',role:'assistant',text:scene(belief,'INTERIOR [BELIEF | owner: Ada | known: Ada]: '+belief+'\nHIDDEN [RESIDUE | owner: Ada | known: Ada]: '+secret)});
 await mutate({op:'append',role:'user',text:'LIVE_TAIL_ONE'});
 await mutate({op:'append',role:'assistant',text:'LIVE_TAIL_TWO'});
 await act({type:'settings',mode:'chronicle',recent:2,budget:20000});
 await act({type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:3});
 await act({type:'volume-draft',from:1,to:3});
 const revision=v.revision,body={story:id,revision,draftId:(await memory()).draft.id,context:160000,maxOutput:6000,includeEvidence:true,connection};
 const partial='At the harbour [m1]';
 const item={kind:'transfer',scope:'current',category:'gift',slot:'',due:'',hidden:false,knows:[],message:1,quote:'Bea received the compass.',text:'Bea accepted the compass from Ada.'};
 const walking={...item,message:2,kind:'genesis',category:'event',text:'Bea went to the pier.',quote:'Bea walked to the pier.'};
 const items=[item,walking,{...item,message:3,kind:'psyche',category:'psychology',text:belief,quote:belief,hidden:true}];
 const requests=[],mock=async(url,o)=>{
  requests.push(JSON.parse(o.body).messages);
  if(requests.length===1)return new Response('data: '+JSON.stringify({choices:[{delta:{content:partial}}]})+'\n\n',{headers:{'content-type':'text/event-stream'}});
  return answer(' Bea walked to the pier [m2]. Nothing else was said [m3].\n'+volumeEnd(1,3)+'\n'+EVIDENCE_START+'\n'+JSON.stringify({items})+'\n'+EVIDENCE_END);
 };
 let c=createChronicleService(data,n,null,mock);
 await assert.rejects(c.generate({...body,op:'start',connection:{...connection,stream:true}},signal(),()=>{}));
 const {job}=await c.status(id);
 assert.equal(job.status,'interrupted');assert.equal(job.text,partial);
 const commit=()=>c.mutate({story:id,revision:v.revision,jobId:job.id,op:'commit',autoApply:true});
 await assert.rejects(commit(),e=>e.status===409);
 assert.equal((await memory()).volumes.length,0);
 await makeBackup(data,backup);await restoreBackup(backup,restored);
 ({n,identity,s}=open(restored));c=createChronicleService(restored,n,null,mock);
 const resumed=await c.generate({...body,op:'resume',jobId:job.id},signal(),()=>{});
 assert.ok(completedChronicleJob(resumed));assert.equal(requests.length,2);
 assert.ok(requests[1].some(m=>m.content.includes(partial)));
 assert.doesNotMatch(JSON.stringify(requests),/LIVE_TAIL/);
 // A completed response may sit on disk while the selected swipe or
 // protected tail changes. The UI must never propose an impossible save.
 const ready=async()=> (await c.status(id)).job;
 const firstRow=(await n.snapshot(id)).rowIds[0];
 for(const change of [{op:'alternate',message:firstRow,text:'An alternate opening.'},
   {op:'memory',action:{type:'settings',mode:'chronicle',recent:3,budget:20000}}]){
  await mutate(change);
  const stale=await ready();
  assert.equal(stale.text,resumed.text);assert.equal(stale.orphan,true);
  assert.equal(readyCheckpointRecovery(stale,{enabled:true}),false);
  assert.equal(memoryCheckpointAction(stale),null);
  await assert.rejects(commit(),e=>e.status===409);
  await mutate({op:'undo'});
  assert.equal(readyCheckpointRecovery(await ready(),{enabled:true}),true);
 }
 // Simulate losing the success response after the story has committed
 // but before removing its job file. A restart must not apply it twice.
 c=createChronicleService(restored,{...n,mutate:async(...args)=>{
  await n.mutate(...args);throw Error('Lost commit acknowledgement');
 }},null,mock);
 await assert.rejects(commit(),/Lost commit acknowledgement/);
 ({n,identity,s}=open(restored));c=createChronicleService(restored,n,null,mock);
 v=await n.snapshot(id);assert.equal(await ready(),null);
 await assert.rejects(commit(),e=>e.status===409);assert.equal(requests.length,2);
 const pending=await memory();
 assert.equal(pending.volumes.length,1);
 assert.equal(pending.facts.length,0);
 assert.deepEqual(pending.candidates.map(x=>x.kind),['unclassified','genesis','unclassified']);
 assert.deepEqual(automaticAuditOffer(pending).ids,pending.candidates.map(x=>x.id).sort());
 const [visible,thought]=pending.volumes[0].psyche.records;
 assert.equal(visible.readerVisibility,'revealed');
 assert.equal(thought.readerVisibility,'withheld');assert.equal(thought.text,secret);
 assert.equal(thought.status,'attributed');assert.deepEqual(thought.confirmedKnows,[]);
 v=await n.snapshot(id);const [first,,third]=v.rowIds;
 const audits=[];
 const audit=createEvidenceService(n,null,async(url,o)=>{
  const [system,input]=JSON.parse(o.body).messages;
  const {candidates}=JSON.parse(input.content);audits.push({system,candidates});
  const decisions=candidates.map(x=>{
   const accepted={id:x.id,decision:'approve',privacy:'public',reason:'Confirmed by the original.'};
   if(x.message===1)return {...accepted,classification:{kind:'genesis',category:'object',scope:'current',slot:''},
    originalProof:{message:1,quote:'Ada gave Bea a compass.'}};
   if(x.message===2)return audits.length===1
    ? {id:x.id,decision:'quarantine',reason:'Check the destination separately.'}
    : {...accepted,originalProof:{message:2,quote:walking.quote}};
   return {...accepted,privacy:'restricted',confirmedKnows:[],permissionProof:[],
    classification:{kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:forgery'},
    originalProof:{message:3,quote:belief}};
  });
  return answer(JSON.stringify({decisions}));
 });
 const review=options=>audit({...body,revision:v.revision,auditOnly:true,...options},signal());
 await review({automaticVolumeAudit:true});
 assert.equal(audits.length,1);assert.match(audits[0].system.content,/classification.allowedKinds/);
 assert.match(audits[0].system.content,/Omit originalProof on ordinary approvals/);
 const reviewed=await memory();
 assert.equal(automaticAuditOffer(reviewed),null);assert.equal(reviewed.candidates.length,0);assert.equal(reviewed.facts.length,2);
 assert.deepEqual(reviewed.evidenceQuarantine.map(x=>x.message),[2]);
 v=await n.snapshot(id);
 const beforeRecovery=await s.preview({story:id,revision:v.revision,draft:'The compass at the pier.'});
 assert.equal(beforeRecovery.blocked,false);assert.ok(!beforeRecovery.messages.some(m=>m.content.includes(walking.text)));
 await act({type:'evidence-requeue-recovery'});
 const queued=await memory();
 assert.equal(automaticAuditOffer(queued),null);assert.deepEqual(queued.facts,reviewed.facts);
 await assert.rejects(review({automaticVolumeAudit:true}),e=>e.status===409);
 assert.equal(audits.length,1);
 await review({recoveryOnly:true});
 assert.deepEqual(audits[1].candidates.map(c=>c.id),[reviewed.evidenceQuarantine[0].id]);
 const state=await memory();
 assert.equal(state.evidenceQuarantine.length,0);assert.equal(state.candidates.length,0);assert.equal(state.facts.length,3);
 const gift=state.facts.find(x=>x.message===1),hidden=state.facts.find(x=>x.message===3);
 assert.equal(gift.quote,original);assert.equal(gift.kind,'genesis');
 assert.equal(hidden.kind,'anima');assert.equal(hidden.hidden,true);assert.deepEqual(hidden.knows,[]);
 v=await n.snapshot(id);
 const wires=[],generate=createGeneration(n,s,identity,async(url,o)=>{
  wires.push(JSON.parse(o.body).messages.map(x=>x.content).join('\n'));
  return answer('The harbour fell silent.');
 },null,()=>{});
 const send=()=>generate({story:id,revision:v.revision,draft:'Bea examines the compass while Ada waits.',connection},signal(),()=>{});
 v=await send();
 const verifyWire=wire=>{
  assert.ok(wire.includes(item.text));assert.ok(wire.includes(walking.text));assert.match(wire,/LIVE_TAIL_ONE[\s\S]*LIVE_TAIL_TWO/);
  assert.match(wire,/HIDDEN · KNOWS: NONE CONFIRMED[^\n]*Ada suspected a forgery\./);
  const privateLines=wire.split('\n').filter(line=>line.includes(secret));
  assert.equal(privateLines.length,1);
  const association=JSON.parse(privateLines[0].slice(privateLines[0].indexOf('{')));
  assert.equal(association.owner,'Ada');assert.equal(association.privateToCharacters,true);
  assert.equal(association.readerVisibility,'withheld');assert.deepEqual(association.confirmedKnows,[]);
  assert.doesNotMatch(wire,/STARLIGHT_EVIDENCE|CHRONICLE_COMPLETE|classification.allowedKinds|unclassified/);
 };
 verifyWire(wires[0]);
 // Check each source independently. Unchanged rows can still appear in
 // the raw history fallback even when the whole volume is invalidated.
 for(const [message,text,stale] of [[first,'Ada kept the compass.',[item.text]],[third,'Ada left the pier.',[belief,secret]]]){
  await mutate({op:'alternate',message,text});
  const changed=v.revision;
  const preview=await s.preview({story:id,revision:changed,draft:'Ada and the compass.'});
  assert.equal(preview.blocked,true);assert.ok(preview.messages.some(m=>m.content.includes(text)));
  for(const old of [...stale,partial])assert.ok(!preview.messages.some(m=>m.content.includes(old)),old);
  await assert.rejects(send(),e=>e.status===422);
  assert.equal(wires.length,1);assert.equal((await n.snapshot(id)).revision,changed);
  await mutate({op:'undo'});
 }
 v=await send();assert.equal(wires.length,2);verifyWire(wires[1]);
 assert.deepEqual((await memory()).facts,state.facts);
});
