import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createChronicleService} from '../lib/chronicle-service.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {epochSnapshot,stableAction,inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
const ref=i=>({id:'r'+i,hash:'h'+i});
const row=(i,mes)=>({mes,_memoryRef:ref(i)});
const v=(i,text)=>({id:'v'+i,title:'Volume '+i,from:i+1,to:i+1,source:[ref(i)],text});
const long='The quartz folding caliper was left beneath the oak desk. '+('An ordinary lengthy description. '.repeat(60));
const state=()=>({...emptyMemory(),mode:'chronicle',recent:1,budget:16000,epochConfig:{enabled:true,target:40},volumes:[v(0,long),v(1,'The red letter was returned. '+long)],epochs:[{id:'e',title:'Epoch',volumes:['v0','v1']} ]});
const rows=[row(0,long),row(1,'The red letter was returned. '+long),row(2,'Where is the quartz folding caliper?')];
test('epoch review replaces each member exactly once; fragment recall is bounded; stale source falls back',async()=>{
 const s=state(),p=epochSnapshot(s,'e'),refs=rows.map(r=>r._memoryRef);
 const action=a=>stableAction(s,a,refs,async()=>null);
 await action({type:'stable-epoch-draft',epoch:'e',signature:p.signature,text:'The instrument was found and the letter returned.'});
 assert.equal(projectMemory(s,rows).blocks.filter(b=>b.source.startsWith('memory:epoch:')).length,0);
 await action({type:'stable-epoch-approve',epoch:'e',signature:p.signature,text:s.epochs[0].distillationDraft.text,reviewed:true});
 const q=projectMemory(s,rows,'','quartz folding caliper');
 assert.equal(q.stable.epochs,1);assert.equal(q.covered.length,2);assert.equal(q.blocks.filter(b=>b.source.startsWith('memory:epoch:')).length,1);
 assert.equal(q.blocks.some(b=>b.source==='memory:v0'||b.source==='memory:v1'),false);assert(q.stable.epochSavings>0);
 assert(q.optional.length>0);for(const hit of q.optional)assert(hit.content.length<1600);
 const compiled=compile({rows,memory:s,settings:{context:16000,output:1000},preset:defaultPreset(),draft:'Where is the quartz folding caliper?'});
 assert.equal(compiled.blocked,false);assert.deepEqual(compiled.budget.archiveApplied,{epochs:1,volumes:0});assert.deepEqual(compiled.budget.archiveInventory,{volumes:2,epochs:1,distilled:1});assert(compiled.memory.stable.included>0);assert(compiled.memory.stable.recall.some(x=>x.status==='included'&&x.offset));
 const changed=[rows[0],{...rows[1],_memoryRef:{...ref(1),hash:'changed'}},rows[2]];
 assert.equal(projectMemory(s,changed).stable.epochs,0);assert.equal(s.volumes.length,2);
 const b=inheritStableMemory(s,[ref(0),ref(2)]);assert.equal(b?.epochs[0]?.distillation,undefined);
 await action({type:'stable-epoch-restore',epoch:'e'});assert.equal(projectMemory(s,rows).stable.epochs,0);assert.equal(s.volumes.length,2);
});
test('epoch refuses secret markers, overlapping memberships and gaps',async()=>{
 const s=state();s.volumes[0].text='HIDDEN: only Noah knows';assert.equal(epochSnapshot(s,'e'),null);
 const a=state();a.epochs.push({id:'other',title:'Other',volumes:['v1']});assert.equal(epochSnapshot(a,'e'),null);
 const b=state();b.volumes[1].source=[ref(2)];const p=epochSnapshot(b,'e');
 await assert.rejects(stableAction(b,{type:'stable-epoch-draft',epoch:'e',signature:p.signature,text:'Draft'},[ref(0),ref(1),ref(2),ref(3)],async()=>null),e=>e.status===409);
});
test('epoch API uses approved volumes, saves review draft, and never applies automatically',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-epoch-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let a=await n.create({title:'Epoch test',text:'<en>'+long+'</en>'});const id=a.id;
 for(const text of ['<en>'+long+'</en>','Tail'])a=await n.mutate(id,{revision:a.revision,op:'append',text});
 const act=async action=>{a=await n.mutate(id,{revision:a.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 for(let i=1;i<=2;i++){const m=await act({type:'volume-draft',from:i,to:i});await act({type:'volume-apply',id:m.draft.id})}
 let m=await act({type:'chronicle-config',autoPrepare:false,recapsPerVolume:20,autoEpoch:true,volumesPerEpoch:2,reservePercent:0});
 m=await act({type:'stable-epoch-config',enabled:true,target:40});const epoch=m.epochs[0];
 let calls=0;const service=createChronicleService(root,n,null,async(url,o)=>{calls++;const p=JSON.parse(o.body);assert.match(p.messages[0].content,/40 percent/);assert.match(p.messages[1].content,/quartz folding caliper/);return Response.json({model:'fixture',choices:[{message:{content:'The instrument was found. [m1] [m2]\n<<<CHRONICLE_COMPLETE_1_2>>>'},finish_reason:'stop'}]})});
 await service.generate({story:id,revision:a.revision,draftId:epoch.id,kind:'epoch',op:'start',context:20000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{});
 const job=(await service.status(id)).job;assert.equal(job.kind,'epoch');assert.equal(calls,1);
 const committed=await service.mutate({story:id,revision:a.revision,op:'commit',jobId:job.id});a=await n.snapshot(id);assert.equal(committed.revision,a.revision);
 m=(await n.memory(id)).memory;assert.equal(m.epochs[0].distillation,undefined);assert.equal(m.epochs[0].distillationDraft.text,'The instrument was found. [m1] [m2]');
 const d=m.epochs[0].distillationDraft;m=await act({type:'stable-epoch-approve',epoch:epoch.id,signature:d.signature,text:d.text,reviewed:true});
 assert.equal(m.volumes.length,2);assert.equal(m.epochs[0].distillation.text,d.text);
});

test('protected epoch preserves exact original private sections and marked passages, with costs and stale sources checked',async()=>{
 const s=state(),pin='## Hidden Knowledge\n\n- The ring is concealed. **Knows**: Noah only.\n\n### Private reaction\nHe fears the ring.\n\n';
 const marked='The letter was returned (see Hidden Knowledge).';
 s.volumes[0].text='## Narrative Chronicle\n\n'+long+'\n\n'+marked+'\n\n'+pin+'## Unresolved Threads\n\nThe caliper awaits repair.';
 const p=epochSnapshot(s,'e'),refs=rows.map(r=>r._memoryRef);
 assert.equal(p.protectedCount,2);assert(!p.partitions[0].compressible.includes('Noah only'));assert(p.partitions[0].pins.some(x=>x.text===pin));
 await stableAction(s,{type:'stable-epoch-draft',epoch:'e',signature:p.signature,text:'Instrument found; letter returned.'},refs,async()=>null);
 await stableAction(s,{type:'stable-epoch-approve',epoch:'e',signature:p.signature,text:s.epochs[0].distillationDraft.text,reviewed:true},refs,async()=>null);
 const result=projectMemory(s,rows,'','Noah ring');
 const block=result.blocks.find(b=>b.source==='memory:epoch:e');
 assert(block.content.includes(pin));assert(block.content.includes(marked));assert.equal(result.stable.epochProtectedPassages,2);assert(result.stable.epochSavings>0);
 assert(!result.optional.some(x=>x.content.includes('Noah only')));
 assert.equal(s.epochs[0].distillation.protectionVersion,1);
 s.volumes[0].text+=' changed';assert.equal(projectMemory(s,rows).stable.epochs,0);
});
test('protected partition handles Braille headings without rewriting source bytes and refuses ambiguous inline declarations',async()=>{
 const {epochProtection,intersectsProtected}=await import('../public/epoch-protection.js');
 const raw='## Narrative Chronicle\n\nPublic words.\n\n## Hidden⠀Knowledge\n\nA⠀secret. Knows: A.\n\n## Unresolved Threads\n\nLater.';
 const p=epochProtection(raw);assert.equal(p.pins.length,1);
 assert.equal(raw.slice(p.pins[0].start,p.pins[0].end),p.pins[0].text);
 assert(p.pins[0].text.includes('A⠀secret.'));assert(p.compressible.includes('Later.'));
 assert(intersectsProtected([p.pins[0].start,p.pins[0].start+1],p.pins));assert(!intersectsProtected([0,5],p.pins));
 assert.equal(epochProtection('HIDDEN: only Noah knows'),null);
 assert.equal(epochProtection('HIDDEN: ambiguous\n\n'+raw),null);
});

test('living archive moves only older applied epochs to cold storage and restores on disable',async()=>{
 const s=state();s.recent=1;s.volumes=[v(0,long),v(1,long),v(2,long),v(3,long)];s.epochs=[{id:'e',title:'Early',volumes:['v0','v1']},{id:'e2',title:'Late',volumes:['v2','v3']}];
 const rs=[row(0,long),row(1,long),row(2,long),row(3,long),row(4,'caliper')],refs=rs.map(r=>r._memoryRef);
 for(const e of s.epochs){const p=epochSnapshot(s,e.id),text='# Narrative Chronicle\n- Arrived. [m'+p.from+']\n- The quartz caliper was found. '+('A verified historical detail. '.repeat(20))+'[m'+p.from+']\n- Departed. [m'+p.to+']';await stableAction(s,{type:'stable-epoch-draft',epoch:e.id,signature:p.signature,text},refs,async()=>null);await stableAction(s,{type:'stable-epoch-approve',epoch:e.id,signature:p.signature,text,reviewed:true},refs,async()=>null)}
 const base=projectMemory(s,rs,'','quartz caliper');
 s.stableConfig={enabled:false,living:true,recallBudget:4000,maxRecall:3};
 const living=projectMemory(s,rs,'','quartz caliper');
 assert.equal(living.stable.living.coldEpochs,1);assert.equal(living.stable.living.hotEpochs,1);assert(living.stable.living.saved>0);
 assert.equal(living.covered.length,4);assert(living.blocks.some(b=>b.content.startsWith('[COLD EPOCH')));assert(living.tokens<base.tokens);
 assert.equal(s.volumes.length,4);assert(s.epochs.every(e=>e.distillation?.text));
 s.stableConfig.living=false;assert.equal(projectMemory(s,rs,'','quartz caliper').tokens,base.tokens);
});

test('legacy unstructured epoch retains the complete synthesis',async()=>{
 const s=state();s.recent=1;s.volumes=[v(0,long),v(1,long),v(2,long),v(3,long)];s.epochs=[{id:'e',title:'Early',volumes:['v0','v1']},{id:'e2',title:'Late',volumes:['v2','v3']}];
 const rs=[row(0,long),row(1,long),row(2,long),row(3,long),row(4,'quartz folding caliper')],refs=rs.map(r=>r._memoryRef);
 for(const e of s.epochs){const p=epochSnapshot(s,e.id),text='- [m'+p.from+'] Quartz folding caliper found.\n'+('A verified historical detail. '.repeat(30));await stableAction(s,{type:'stable-epoch-draft',epoch:e.id,signature:p.signature,text},refs,async()=>null);await stableAction(s,{type:'stable-epoch-approve',epoch:e.id,signature:p.signature,text,reviewed:true},refs,async()=>null)}
 s.stableConfig={enabled:false,living:true,recallBudget:4000,maxRecall:3};
 const q=projectMemory(s,rs,'','quartz folding caliper');
 assert(q.blocks.some(b=>b.content.includes('- [m1] Quartz folding caliper found.')&&b.content.includes('A verified historical detail.')));
 assert.equal(q.stable.living.preservedEpochs,1);assert.equal(q.stable.living.coldEpochs,0);assert.equal(q.covered.length,4);
});

test('structured cold epochs retain consequential sections and recall exact synthesis events',async()=>{
 const s=state();s.recent=1;s.budget=20000;s.worldPulseEnabled=false;
 s.volumes=[v(0,long),v(1,long),v(2,long),v(3,long)];
 s.epochs=[{id:'e',title:'Early',volumes:['v0','v1']},{id:'e2',title:'Late',volumes:['v2','v3']}];
 const rs=[row(0,long),row(1,long),row(2,long),row(3,long),row(4,'amber astrolabe')],refs=rs.map(r=>r._memoryRef);
 const event='- The amber astrolabe was recovered. '+('A careful historical account. '.repeat(12))+'[m1]';
 const old='# Narrative Chronicle\n- Arrival at the harbor. [m1]\n'+event+'\n- The ship departed. [m2]\n# Relationships\nAda and Noah reconciled.\n# Unresolved Threads\nThe debt remains unpaid.';
 for(const e of s.epochs){
  const p=epochSnapshot(s,e.id),text=e.id==='e'?old:'A later historical account.';
  await stableAction(s,{type:'stable-epoch-draft',epoch:e.id,signature:p.signature,text},refs,async()=>null);
  await stableAction(s,{type:'stable-epoch-approve',epoch:e.id,signature:p.signature,text,reviewed:true},refs,async()=>null);
 }
 s.stableConfig={enabled:true,living:true,recallBudget:4000,maxRecall:3};
 const before=structuredClone(s),q=projectMemory(s,rs,'','amber astrolabe');
 const block=q.blocks.find(b=>b.source==='memory:epoch:e');
 assert.equal(q.stable.living.structuredEpochs,1);assert.equal(q.stable.living.deferredEpochEvents,1);
 assert.match(block.content,/Ada and Noah reconciled/);assert.match(block.content,/The debt remains unpaid/);
 assert.match(block.content,/Arrival at the harbor/);assert.match(block.content,/The ship departed/);
 assert(!block.content.includes(event));
 const recall=q.optional.find(b=>b.source.startsWith('memory:recall:epoch:e:'));
 assert(recall);assert(recall.content.includes(event));assert.equal(q.covered.length,4);assert.deepEqual(s,before);
 const ambiguous=structuredClone(s);ambiguous.epochs[0].distillation.text='# Hidden Knowledge\nHIDDEN: only Noah knows.\n# Other\nUnclassified text.';
 const p=projectMemory(ambiguous,rs,'','amber astrolabe');
 assert.equal(p.stable.living.coldEpochs,0);
 assert(p.blocks.find(b=>b.source==='memory:epoch:e').content.includes('HIDDEN: only Noah knows.'));
});

test('epoch creation rejects incomplete and overlapping ranges, removal leaves originals',async()=>{
 const {memoryAction}=await import('../lib/memory-core.js');
 const s=state(),refs=rows.map(r=>r._memoryRef),read=async()=>null;
 await assert.rejects(memoryAction(s,{type:'epoch',title:'Single',volumes:['v0']},refs,read),/двух/);
 await assert.rejects(memoryAction(s,{type:'epoch',title:'Overlap',volumes:['v0','v1']},refs,read),/непересекающихся/);
 const removed=await memoryAction(s,{type:'epoch-remove',id:'e'},refs,read);
 assert.equal(removed.epochs.length,0);assert.deepEqual(removed.volumes,s.volumes);
 const next=await memoryAction(removed,{type:'epoch',title:'Valid',volumes:['v0','v1']},refs,read);
 assert.equal(next.epochs.length,1);assert.deepEqual(s.epochs.map(e=>e.id),['e']);
});

test('shared memory operation lock excludes concurrent Chronicle and Evidence requests',async()=>{
 const {createEvidenceService}=await import('../lib/evidence-service.js');
 const id='a'.repeat(32),locks=new Set([id]),mock=async()=>{throw Error('unexpected API request')};
 const c=createChronicleService('/unused',{},null,mock,locks),e=createEvidenceService({},null,mock,locks);
 await assert.rejects(c.generate({story:id},new AbortController().signal,()=>{}),err=>err.status===409);
 await assert.rejects(c.mutate({story:id}),err=>err.status===409);
 await assert.rejects(e({story:id},new AbortController().signal),err=>err.status===409);
 assert(locks.has(id));
});

test('automatic epoch grouping never creates an unsynthesizable group from an ambiguous volume',async()=>{
 const {memoryAction}=await import('../lib/memory-core.js');
 const s=state();s.recent=1;s.epochs=[];s.volumes=[v(0,'# Hidden Knowledge\nHIDDEN: only Ada knows.'),v(1,long),v(2,long),v(3,long)];
 // A non-contiguous or otherwise invalid group must not be committed; use
 // explicit overlapping source refs to exercise sourcePositions as well.
 const rs=[row(0,'private'),row(1,long),row(2,long),row(3,long),row(4,'tail')],refs=rs.map(r=>r._memoryRef);
 const next=await memoryAction(s,{type:'chronicle-config',autoPrepare:true,recapsPerVolume:2,autoEpoch:true,volumesPerEpoch:2,reservePercent:48},refs,async r=>rs.find(x=>x._memoryRef.id===r.id));
 for(const e of next.epochs)assert(epochSnapshot(next,e.id));
 assert.deepEqual(next.volumes,s.volumes);
});

test('removing or branching away from a member dissolves newly incomplete epochs but preserves original volumes',async()=>{
 const {memoryAction}=await import('../lib/memory-core.js');
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 const s=state(),refs=rows.map(r=>r._memoryRef);
 const removed=await memoryAction(s,{type:'volume-remove',id:'v1'},refs,async()=>null);
 assert.equal(removed.epochs.length,0);assert.deepEqual(removed.volumes.map(v=>v.id),['v0']);
 const branch=inheritStableMemory(s,refs.slice(0,2));
 assert(branch);assert.equal(branch.epochs.length,0);assert.deepEqual(branch.volumes.map(v=>v.id),['v0']);
 const legacy={...s,epochs:[{id:'legacy',title:'Old grouping',volumes:['v0']}]};
 assert.equal(inheritStableMemory(legacy,refs.slice(0,2)).epochs.length,1);
});
