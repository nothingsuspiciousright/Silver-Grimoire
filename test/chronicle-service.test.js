import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {completedChronicleJob,createChronicleService} from '../lib/chronicle-service.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
test('Chronicle frozen stream, interruption, restart, backup and explicit draft save',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-chronicle-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const data=join(root,'data'),n=createNarrative(data,createLibrary(data));let v=await n.create({title:'Archive',text:'<ru>FULL</ru><en>RECAP</en>'});const id=v.id;
 for(const text of ['Ordinary fallback','Tail'])v=await n.mutate(id,{revision:v.revision,op:'append',text});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 const m=await act({type:'volume-draft',from:1,to:2,title:'Test volume'});
 const requests=[],mock=async(url,o)=>{const p=JSON.parse(o.body);requests.push(p);assert.equal(p.verbosity,undefined);assert.equal(p.tools,undefined);if(requests.length===1)return new Response('data: '+JSON.stringify({choices:[{delta:{content:'Partial'}}]})+'\n\n',{headers:{'content-type':'text/event-stream'}});return Response.json({model:'new-model',choices:[{message:{content:' continued [m2]\n<<<CHRONICLE_COMPLETE_1_2>>>'},finish_reason:'stop'}]})};
 // Exercise interruption/resume, not token rejection: the fallback estimator
 // counts bytes conservatively and the fixed source/permission protocol has grown.
 const body={story:id,revision:v.revision,draftId:m.draft.id,context:32000,maxOutput:1000,prompt:'Frozen instruction',connection:{endpoint:'https://example.test/v1',key:'fixture',model:'gpt-5',stream:true,verbosity:'high',webSearch:true,media:true,requestReasoning:true}};
 let c=createChronicleService(data,n,null,mock);
 const liveEvents=[];await assert.rejects(c.generate({...body,op:'start'},new AbortController().signal,e=>liveEvents.push(e)));
 const firstMetrics=liveEvents.find(e=>e.type==='metrics').metrics;assert.equal(firstMetrics.requestedModel,'gpt-5');assert(firstMetrics.inputEstimated>0);assert(firstMetrics.inputEstimated<=firstMetrics.inputLimit);assert.match(firstMetrics.tokenizerMethod,/reserve/);assert.equal(liveEvents.filter(e=>e.type==='metrics').at(-1).metrics.providerModel,null);
 let state=await c.status(id);assert.equal(state.job.text,'Partial');assert.equal(state.job.status,'interrupted');assert.equal((await n.memory(id)).memory.volumes.length,0);
 const backup=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,backup);await restoreBackup(backup,restored);const r=createNarrative(restored,createLibrary(restored));assert.equal((await createChronicleService(restored,r).status(id)).job.text,'Partial');
 c=createChronicleService(data,n,null,mock);
 liveEvents.length=0;await c.generate({...body,op:'resume',jobId:state.job.id,prompt:'Changed instruction',connection:{...body.connection,model:'new-model',stream:false}},new AbortController().signal,e=>liveEvents.push(e));
 assert.equal(liveEvents.find(e=>e.type==='metrics').metrics.requestedModel,'new-model');assert.equal(liveEvents.filter(e=>e.type==='metrics').at(-1).metrics.providerModel,'new-model');
 state=await c.status(id);assert.equal(state.job.text,'Partial continued [m2]');assert.match(requests[1].messages[0].content,/Frozen instruction/);assert.doesNotMatch(requests[1].messages[0].content,/Changed instruction/);assert.match(requests[0].messages[1].content,/Ordinary fallback/);assert.doesNotMatch(requests[0].messages[1].content,/FULL/);
 const saved=await c.mutate({story:id,revision:v.revision,jobId:state.job.id,op:'commit'});v=await n.snapshot(id);assert.equal(v.revision,saved.revision);assert.equal((await n.memory(id)).memory.draft.text,'Partial continued [m2]');assert.equal((await n.memory(id)).memory.volumes.length,0);assert.equal((await c.status(id)).job,null);
 await act({type:'volume-apply',id:m.draft.id});assert.equal((await n.memory(id)).memory.volumes[0].text,'Partial continued [m2]');
});
test('Chronicle rejects changed source before resuming or saving',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-chronicle-stale-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Stale',text:'First'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Tail'});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const d=(await n.memory(id)).memory.draft;let calls=0;
 const c=createChronicleService(root,n,null,async()=>{calls++;return Response.json({choices:[{message:{content:'Draft [m1]\n<<<CHRONICLE_COMPLETE_1_1>>>'},finish_reason:'stop'}]})});
 const body={story:id,revision:v.revision,draftId:d.id,context:32000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}};
 await c.generate({...body,op:'start'},new AbortController().signal,()=>{});const j=(await c.status(id)).job;
 v=await n.mutate(id,{revision:v.revision,op:'edit',message:(await n.snapshot(id)).rowIds[0],text:'Changed'});
 await assert.rejects(c.generate({...body,revision:v.revision,op:'resume',jobId:j.id},new AbortController().signal,()=>{}),e=>e.status===409);assert.equal(calls,1);
 await assert.rejects(c.mutate({story:id,revision:v.revision,jobId:j.id,op:'commit'}),e=>e.status===409);
 assert.equal((await c.status(id)).job.text,'Draft [m1]');
});

test('only complete provider output is eligible for automatic Chronicle application',()=>{
 for(const finish of ['stop','STOP','end_turn','stop_sequence','done'])assert.equal(completedChronicleJob({status:'ready',finish,text:'Compressed memory'}),true);
 for(const finish of ['length','MAX_TOKENS','cancelled','interrupted',null,'unknown'])assert.equal(completedChronicleJob({status:'ready',finish,text:'Partial'}),false);
 assert.equal(completedChronicleJob({status:'interrupted',finish:'stop',text:'Partial'}),false);
 assert.equal(completedChronicleJob({status:'ready',finish:'stop',text:'  '}),false);
 assert.equal(completedChronicleJob({status:'ready',finish:'stop',text:'Edited',edited:true}),false);
});

test('combined Chronicle generation splits appendix and commits source-bound candidates without extraction request',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-combined-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Combined',text:'<ru>Blue lantern.</ru><en>Blue lantern.</en>'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Tail'});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const d=(await n.memory(id)).memory.draft;let calls=0;
 const c=createChronicleService(root,n,null,async(url,o)=>{calls++;assert.match(JSON.parse(o.body).messages[0].content,/STARLIGHT_EVIDENCE_JSON/);return Response.json({choices:[{message:{content:'A lantern was found. [m1]\n<<<CHRONICLE_COMPLETE_1_1>>>\n<<<STARLIGHT_EVIDENCE_JSON>>>\n'+JSON.stringify({items:[{kind:'genesis',message:1,quote:'Blue lantern.',text:'Blue lantern.',category:'object',scope:'current'}],questions:[]})+'\n<<<END_STARLIGHT_EVIDENCE_JSON>>>'},finish_reason:'stop'}]})});
 // A deliberately undersized context must still be rejected before dispatch.
 // The synthetic model has no vocabulary; the conservative UTF-8 byte
 // upper bound for the full combined instruction needs realistic headroom.
 await assert.rejects(c.generate({op:'start',story:id,revision:v.revision,draftId:d.id,includeEvidence:true,context:4096,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{}),e=>e.status===422);
 assert.equal(calls,0);assert.equal((await c.status(id)).job,null);
 const job=await c.generate({op:'start',story:id,revision:v.revision,draftId:d.id,includeEvidence:true,context:100000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{});
 assert.equal(job.text,'A lantern was found. [m1]');assert.equal(job.evidenceCount,1);
 const saved=await c.mutate({story:id,revision:v.revision,jobId:job.id,op:'commit',autoApply:true});
 const data=await n.memory(id,saved.revision);assert.equal(calls,1);assert.equal(data.memory.volumes[0].text,'A lantern was found. [m1]');assert.equal(data.memory.candidates.length,1);assert.equal(data.memory.facts.length,0);assert.equal(data.evidenceAutoPlan,null);
});

test('Braille Chronicle is requested natively and leaves exact bundled quotes intact',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-braille-chronicle-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Braille',text:'<ru>Blue lantern.</ru><en>Blue lantern.</en>'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Tail'});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 await n.chronicleSettings.save({revision:0,settings:{recent:1,budget:16000,autoPrepare:false,recapsPerVolume:20,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,profile:'',context:100000,maxOutput:1000,prompt:'',brailleVolumes:true}});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const d=(await n.memory(id)).memory.draft;let calls=0;
 const volume='## Narrative⠀Chronicle\n- A⠀lantern⠀was⠀found. [m1]';
 const c=createChronicleService(root,n,null,async(url,o)=>{
  calls++;const p=JSON.parse(o.body);assert.match(p.messages[0].content,/U\+2800 BRAILLE PATTERN BLANK/);assert.match(p.messages[0].content,/Anne⠀gave⠀Ominis/);assert.match(p.messages[1].content,/Blue lantern\./);
  return Response.json({choices:[{message:{content:volume+'\n<<<CHRONICLE_COMPLETE_1_1>>>\n<<<STARLIGHT_EVIDENCE_JSON>>>\n'+JSON.stringify({items:[{kind:'genesis',message:1,quote:'Blue lantern.',text:'Blue lantern.',category:'object',scope:'current'}],questions:[]})+'\n<<<END_STARLIGHT_EVIDENCE_JSON>>>'},finish_reason:'stop'}]});
 });
 const job=await c.generate({op:'start',story:id,revision:v.revision,draftId:d.id,includeEvidence:true,context:100000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{});
 assert.equal(job.text,volume);assert.equal(job.evidenceCount,1);
 const saved=await c.mutate({story:id,revision:v.revision,jobId:job.id,op:'commit',autoApply:true});
 const m=(await n.memory(id,saved.revision)).memory;assert.equal(calls,1);assert.equal(m.volumes[0].text,volume);assert.equal(m.candidates[0].quote,'Blue lantern.');
});

test('original source mode supplies prose rather than recap and retains exact quote candidates',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-original-chronicle-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Original',text:'<ru>A blue lantern was hidden.</ru><en>A lantern.</en>'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Tail'});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 await n.chronicleSettings.save({revision:0,settings:{recent:1,budget:16000,autoPrepare:false,recapsPerVolume:20,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,profile:'',context:100000,maxOutput:1000,prompt:'',originalVolumes:true}});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const d=(await n.memory(id)).memory.draft;
 let calls=0;
 const c=createChronicleService(root,n,null,async(url,o)=>{
  calls++;const p=JSON.parse(o.body);assert.match(p.messages[0].content,/original messages, not summaries/);assert.doesNotMatch(p.messages[0].content,/U\+2800 BRAILLE PATTERN BLANK/);
  const records=JSON.parse(p.messages[1].content);assert.equal(records[0].text,'<ru>A blue lantern was hidden.</ru>');assert.equal(records[0].message,1);assert.equal(records[0].sourceKind,'original');
  return Response.json({choices:[{message:{content:'A lantern was hidden. [m1]\n<<<CHRONICLE_COMPLETE_1_1>>>\n<<<STARLIGHT_EVIDENCE_JSON>>>\n'+JSON.stringify({items:[{kind:'genesis',message:1,quote:'A blue lantern was hidden.',text:'A blue lantern was hidden.',category:'object',scope:'current'}],questions:[]})+'\n<<<END_STARLIGHT_EVIDENCE_JSON>>>'},finish_reason:'stop'}]});
 });
 const job=await c.generate({op:'start',story:id,revision:v.revision,draftId:d.id,includeEvidence:true,context:100000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{});
 const saved=await c.mutate({story:id,revision:v.revision,jobId:job.id,op:'commit',autoApply:true});
 const m=(await n.memory(id,saved.revision)).memory;assert.equal(calls,1);assert.equal(m.volumes[0].from,1);assert.equal(m.volumes[0].to,1);assert.equal(m.candidates[0].quote,'A blue lantern was hidden.');
});
test('original source preserves user text and refuses recap-only rows',async()=>{
 const {volumeOriginalSource}=await import('../lib/memory-auxiliary.js');
 assert.equal(volumeOriginalSource({is_user:true,mes:'<en>Literal user text</en>'},1).text,'<en>Literal user text</en>');
 assert.equal(volumeOriginalSource({mes:'<ru>Привет⠀мир.</ru>\n<en>Recap.</en>'},2).text,'<ru>Привет⠀мир.</ru>\n');
 assert.throws(()=>volumeOriginalSource({mes:'<en>Only recap.</en>'},3),/Original source unavailable/);
});

test('coverage guard rejects early stop, even with a completion marker but no final citation',async()=>{const {checkVolumeCoverage}=await import('../lib/chronicle-evidence.js');assert.equal(checkVolumeCoverage('Events [41–54]',41,80).complete,false);assert.equal(checkVolumeCoverage('Events [41–54]\n<<<CHRONICLE_COMPLETE_41_80>>>',41,80).complete,false);assert.deepEqual(checkVolumeCoverage('Events [m80]\n<<<CHRONICLE_COMPLETE_41_80>>>',41,80),{text:'Events [m80]',complete:true})});

test('restart preserves completed checkpoint and applies without another provider request',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-ready-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Recovered',text:'Blue lantern.'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Tail'});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 v=await n.mutate(id,{revision:v.revision,op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const d=(await n.memory(id)).memory.draft;let calls=0;
 const mock=async()=>{calls++;return Response.json({choices:[{message:{content:'Blue lantern [m1]\n<<<CHRONICLE_COMPLETE_1_1>>>'},finish_reason:'stop'}]})};
 const c=createChronicleService(root,n,null,mock);
 const j=await c.generate({op:'start',story:id,revision:v.revision,draftId:d.id,context:24000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{});
 const restarted=createChronicleService(root,n,null,async()=>{throw Error('Unexpected provider request')});
 const state=await restarted.status(id);assert.equal(state.job.id,j.id);assert.equal(completedChronicleJob(state.job),true);
 const saved=await restarted.mutate({op:'commit',story:id,revision:v.revision,jobId:j.id,autoApply:true});
 assert.equal(calls,1);assert.equal((await n.memory(id,saved.revision)).memory.volumes.length,1);assert.equal((await restarted.status(id)).job,null);
});

test('Chronicle start uses one coherent memory read, preserves the wire and skips memory when no job exists',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-coherent-view-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Coherent',text:'<ru>A blue lantern was hidden.</ru><en>A lantern.</en>'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',text:'Tail'});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const record=await n.memory(v.id,v.revision);const d=record.memory.draft;
 const {buildAuxiliaryInput}=await import('../lib/memory-auxiliary.js');
 const inputBody={story:v.id,revision:v.revision,kind:'chronicle',draftId:d.id,context:100000,maxOutput:16000,includeEvidence:true};
 const expected=await buildAuxiliaryInput(n,inputBody),snap=await n.snapshot(v.id);
 let reads=0,snapshots=0,requests=0;
 const instrument={...n,async memory(...args){reads++;return n.memory(...args)},async snapshot(...args){snapshots++;return n.snapshot(...args)}};
 const prepared={snap,memory:record.memory};
 const reused=await buildAuxiliaryInput(instrument,inputBody,null,'',prepared);assert.deepEqual(reused,expected);assert.equal(reads,0);assert.equal(snapshots,0);
 await assert.rejects(buildAuxiliaryInput(instrument,{...inputBody,story:'other'},null,'',prepared),e=>e.status===409);
 const service=createChronicleService(root,instrument,null,async(url,o)=>{requests++;const p=JSON.parse(o.body);assert.deepEqual(p.messages[1],expected.messages[1]);assert.ok(p.messages[0].content.startsWith(expected.messages[0].content));return Response.json({choices:[{message:{content:'Lantern [m1]\n<<<CHRONICLE_COMPLETE_1_1>>>'},finish_reason:'stop'}]})});
 assert.equal((await service.status(v.id)).job,null);assert.equal(reads,0);assert.equal(snapshots,1);
 snapshots=0;const job=await service.generate({...inputBody,op:'start',connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{});
 assert.equal(requests,1);assert.equal(reads,1);assert.equal(snapshots,2);assert.equal(job.status,'ready');
 assert.equal((await service.status(v.id)).job.id,job.id);assert.equal(reads,2);assert.equal((await n.snapshot(v.id)).revision,v.revision);
});

test('Chronicle new job rejects settings changed during preparation without spending or creating checkpoint',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-settings-race-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let v=await n.create({title:'Settings',text:'<ru>Secret original.</ru><en>Short recap.</en>'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',text:'Tail'});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:16000}});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'volume-draft',from:1,to:1}});
 const d=(await n.memory(v.id)).memory.draft;let requests=0,changed=false;
 const instrument={...n,async *contextSelection(...args){for await(const row of n.contextSelection(...args)){if(!changed){changed=true;await n.chronicleSettings.save({revision:0,settings:{recent:1,budget:16000,recapsPerVolume:20,volumesPerEpoch:5,reservePercent:0,context:100000,maxOutput:16000,originalVolumes:true}})}yield row}}};
 const service=createChronicleService(root,instrument,null,async()=>{requests++;throw Error('Must not dispatch')});
 const body={story:v.id,revision:v.revision,draftId:d.id,context:100000,maxOutput:16000,includeEvidence:true,op:'start',connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}};
 await assert.rejects(service.generate(body,new AbortController().signal,()=>{}),e=>e.status===409&&/Настройки Chronicle/.test(e.message));
 assert.equal(requests,0);assert.equal((await service.status(v.id)).job,null);assert.equal((await n.snapshot(v.id)).revision,v.revision);
});
