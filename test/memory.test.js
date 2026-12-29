import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
import {recapSource} from '../lib/memory-core.js';
test('archive draft/apply, missing recap fallback, exact source integrity and branch isolation',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-memory-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const data=join(root,'data'),identity=createIdentity(data),n=createNarrative(data,createLibrary(data),identity),s=createSpectrum(data,n,identity);
 let v=await n.create({title:'Memory',text:'<ru>'+('Old narrative '.repeat(100))+'</ru><en>Old recap</en>'});const id=v.id;
 for(const text of ['Ordinary message without recap','Protected current'])v=await n.mutate(id,{revision:v.revision,op:'append',text});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 const preview=()=>s.preview({story:id,revision:v.revision});
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 await assert.rejects(act({type:'volume-draft',from:1,to:3}),e=>e.status===400);
 let m=await act({type:'volume-draft',from:1,to:2,title:'First'});
 assert.equal(m.draft.fallbacks,1);assert.match(m.draft.text,/Ordinary message/);assert.equal((await preview()).memory.covered,0);
 m=await act({type:'volume-apply',id:m.draft.id});
 let p=await preview();assert.equal(p.blocked,false);assert.equal(p.memory.covered,2);assert(p.savings.archive.estimated>0);
 assert.equal(p.messages.filter(x=>x.content.includes('Ordinary message')).length,1);assert(!p.messages.some(x=>x.content.includes('Old narrative')));
 const first=(await n.snapshot(id)).rowIds[0];
 v=await n.mutate(id,{revision:v.revision,op:'alternate',message:first,text:'Changed swipe'});
 p=await preview();assert.equal(p.memory.covered,0);assert.equal(p.memory.skipped,1);assert(p.messages.some(x=>x.content==='Changed swipe'));
 v=await n.mutate(id,{revision:v.revision,op:'undo'});assert.equal((await preview()).memory.covered,2);
 const branch=await n.mutate(id,{revision:v.revision,op:'branch',message:first});assert.equal((await n.memory(branch.id)).memory.mode,'chronicle');assert.equal((await n.memory(branch.id)).memory.volumes.length,0);
 const backup=join(root,'backup'),restored=join(root,'restore');await makeBackup(data,backup);await restoreBackup(backup,restored);const r=createNarrative(restored,createLibrary(restored));assert.equal((await r.memory(id)).memory.volumes.length,1);
});
test('reviewed hidden evidence, independent Palimpest draft and conflict handling',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-facts-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root),createIdentity(root)),s=createSpectrum(root,n,createIdentity(root));
 let v=await n.create({title:'Secret',text:'The key is hidden'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Current'});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'palimpest',recent:1,budget:16000});
 await assert.rejects(act({type:'candidate',message:1,quote:'invented',text:'Wrong',kind:'genesis'}),e=>e.status===422);
 let m=await act({type:'candidate',message:1,quote:'key is hidden',text:'A key is hidden',kind:'genesis',hidden:true,knows:['Noah']});
 await act({type:'approve',id:m.candidates[0].id});
 m=await act({type:'book-draft',from:1,to:1,title:'Book',text:'Earlier scene'});
 assert.equal(m.book,null);m=await act({type:'book-apply',id:m.bookDraft.id});
 const p=await s.preview({story:id,revision:v.revision});assert.equal(p.blocked,false);assert(p.messages.some(x=>x.content.includes('HIDDEN · KNOWS: Noah')));
 const conflict=await s.preview({story:id,revision:v.revision,settings:{summary:'Legacy summary'}});assert.equal(conflict.blocked,true);
 const first=(await n.snapshot(id)).rowIds[0];v=await n.mutate(id,{revision:v.revision,op:'edit',message:first,text:'Different'});
 assert.equal((await s.preview({story:id,revision:v.revision})).blocked,true);
});
test('missing or ambiguous recap retains original',()=>{assert.equal(recapSource({mes:'<en>A</en><en>B</en>'}).fallback,true);assert.equal(recapSource({mes:'<en></en>'}).fallback,true);assert.equal(recapSource({is_user:true,mes:'<en>Literal</en>'}).text,'<en>Literal</en>')});

test('Summary can coexist without double coverage; archive ordering survives a stale earlier volume',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-order-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root),createIdentity(root)),s=createSpectrum(root,n,createIdentity(root));
 let v=await n.create({title:'Order',text:'<en>FIRST</en>'});const id=v.id;
 for(const text of ['MIDDLE','<en>LATER</en>','TAIL'])v=await n.mutate(id,{revision:v.revision,op:'append',text});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 for(const i of [1,3]){const m=await act({type:'volume-draft',from:i,to:i,title:'Volume '+i});await act({type:'volume-apply',id:m.draft.id})}
 let m=await act({type:'summary-draft',from:2,to:2,title:'Summary',text:'OVERALL SUMMARY'});
 await act({type:'summary-apply',id:m.summaryDraft.id});await act({type:'summary-toggle',enabled:true});
 let p=await s.preview({story:id,revision:v.revision});
 assert.equal(p.blocked,false);assert.equal(p.memory.covered,2);
 assert.equal(p.messages.filter(x=>x.content.includes('OVERALL SUMMARY')).length,1);
 let a=p.messages.findIndex(x=>x.content.includes('[CHRONICLE · Volume 1 · historical archive;')),b=p.messages.findIndex(x=>x.content==='MIDDLE'),c=p.messages.findIndex(x=>x.content.includes('[CHRONICLE · Volume 3 · historical archive;'));
 assert(a>=0&&a<b&&b<c);
 const first=(await n.snapshot(id)).rowIds[0];v=await n.mutate(id,{revision:v.revision,op:'edit',message:first,text:'REVISED FIRST'});
 p=await s.preview({story:id,revision:v.revision});assert.equal(p.memory.covered,1);
 a=p.messages.findIndex(x=>x.content==='REVISED FIRST');b=p.messages.findIndex(x=>x.content==='MIDDLE');c=p.messages.findIndex(x=>x.content.includes('[CHRONICLE · Volume 3 · historical archive;'));assert(a>=0&&a<b&&b<c);
 await act({type:'settings',mode:'off',recent:1,budget:16000});
 p=await s.preview({story:id,revision:v.revision});assert.equal(p.memory.covered,0);assert(p.messages.some(x=>x.content.includes('OVERALL SUMMARY')));
 const middle=(await n.snapshot(id)).rowIds[1];v=await n.mutate(id,{revision:v.revision,op:'edit',message:middle,text:'REVISED MIDDLE'});
 p=await s.preview({story:id,revision:v.revision});assert.equal(p.blocked,true);assert(!p.messages.some(x=>x.content.includes('OVERALL SUMMARY')));
});

test('automatic Chronicle schedules review drafts on append, counts fallback, groups epochs and preserves paused state',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-auto-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root)),id=(await n.create({title:'Automation',text:'<en>First recap</en>'})).id;
 let v=await n.snapshot(id);
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 const append=async(text,role='assistant')=>{v=await n.mutate(id,{revision:v.revision,op:'append',text,role});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 let m=await act({type:'chronicle-config',autoPrepare:true,recapsPerVolume:2,autoEpoch:true,volumesPerEpoch:2,reservePercent:48});
 assert.equal(m.chronicleStatus.state,'waiting');
 await append('User reply','user');await append('Fallback second');m=await append('Protected user','user');
 assert.equal(m.draft.from,1);assert.equal(m.draft.to,3);assert.equal(m.draft.fallbacks,1);assert.equal(m.volumes.length,0);
 m=await act({type:'volume-apply',id:m.draft.id});assert.equal(m.volumes.length,1);
 await append('<en>Third recap</en>');await append('Another user','user');await append('<en>Fourth recap</en>');m=await append('Tail','user');
 assert.equal(m.draft.from,4);assert.equal(m.draft.to,7);assert.equal(m.volumes.length,1);
 m=await act({type:'volume-apply',id:m.draft.id});assert.equal(m.epochs.length,1);assert.equal(m.epochs[0].automatic,true);assert.equal(m.epochs[0].volumes.length,2);
 await append('<en>Fifth</en>');await append('<en>Sixth</en>');m=await append('Tail again','user');
 m=await act({type:'volume-discard',id:m.draft.id});assert.equal(m.chronicleStatus.state,'paused');m=await append('New after discard');assert.equal(m.draft,null);
 m=await act({type:'chronicle-prepare'});assert(m.draft);
 const old=(await n.snapshot(id)).rowIds[0];v=await n.mutate(id,{revision:v.revision,op:'edit',message:old,text:'Changed first'});
 m=await act({type:'volume-discard',id:m.draft.id});m=await act({type:'chronicle-prepare'});assert.equal(m.chronicleStatus.state,'stale');assert.equal(m.draft,null);
});

test('Chronicle reserve is independent of Summary and blocks rather than silently dropping protected history',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const rows=Array.from({length:5},(_,i)=>({mes:'x'.repeat(1500),is_user:i%2===0,_memoryRef:{id:String(i),hash:'h'+i}}));
 const memory={mode:'chronicle',schema:1,recent:3,chronicleConfig:{reservePercent:48},budget:16000};
 const p=compile({rows,memory,settings:{context:2048,output:1000},preset:defaultPreset()});
 assert.equal(p.blocked,true);assert(p.warnings.some(w=>w.includes('Chronicle reserve')));assert.equal(p.budget.chronicleReserve.percent,48);
 const q=compile({rows,memory:{...memory,mode:'off'},settings:{context:2048,output:1000},preset:defaultPreset()});
 assert.equal(q.budget.chronicleReserve,null);
});

// Real disk-backed revisions: the same story feeds Chronicle, Summary and Genesis.
test('source mutation quarantines stale draft, Summary and hidden fact; undo restores them and redo quarantines again',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-cross-memory-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 let v=await n.create({title:'Branch integrity',text:'<ru>Ada knows the silver key.</ru><en>Silver key discovered.</en>'});const id=v.id;
 for(const text of ['Second scene','Protected tail'])v=await n.mutate(id,{revision:v.revision,op:'append',text});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 const preview=()=>s.preview({story:id,revision:v.revision});
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 let m=await act({type:'candidate',message:1,quote:'Ada knows the silver key.',text:'HIDDEN_SENTINEL',kind:'genesis',hidden:true,knows:['Ada']});await act({type:'approve',id:m.candidates[0].id});
 m=await act({type:'summary-draft',from:1,to:1,title:'Summary',text:'SUMMARY_SENTINEL'});await act({type:'summary-apply',id:m.summaryDraft.id});await act({type:'summary-toggle',enabled:true});
 m=await act({type:'volume-draft',from:1,to:2,title:'Draft'});const draft=m.draft.id,first=(await n.snapshot(id)).rowIds[0];
 const good=await preview();assert(!good.blocked);assert(good.messages.some(x=>x.content.includes('HIDDEN · KNOWS: Ada')&&x.content.includes('HIDDEN_SENTINEL')));assert(good.messages.some(x=>x.content.includes('SUMMARY_SENTINEL')));
 v=await n.mutate(id,{revision:v.revision,op:'alternate',message:first,text:'Different timeline'});m=(await n.memory(id)).memory;assert.equal(m.chronicleStatus.state,'stale-draft');assert.equal(m.draft.id,draft);
 let bad=await preview();assert(bad.blocked);assert(!bad.messages.some(x=>x.content.includes('HIDDEN_SENTINEL')||x.content.includes('SUMMARY_SENTINEL')));await assert.rejects(act({type:'volume-apply',id:draft}),e=>e.status===409);
 v=await n.mutate(id,{revision:v.revision,op:'undo'});assert.equal((await n.memory(id)).memory.chronicleStatus.state,'draft');assert(!(await preview()).blocked);
 v=await n.mutate(id,{revision:v.revision,op:'redo'});assert((await preview()).blocked);assert.equal((await n.memory(id)).memory.chronicleStatus.state,'stale-draft');
 v=await n.mutate(id,{revision:v.revision,op:'undo'});v=await n.mutate(id,{revision:v.revision,op:'delete',message:first});assert((await preview()).blocked);assert.equal((await n.memory(id)).memory.chronicleStatus.state,'stale-draft');
 v=await n.mutate(id,{revision:v.revision,op:'undo'});m=await act({type:'volume-apply',id:draft});assert.equal(m.volumes.length,1);assert(!(await preview()).blocked);
});

test('full clone retains reviewed Summary and Genesis with Stable Memory disabled; branch drops unverified legacy overview',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-clone-memory-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 let v=await n.create({title:'Original',text:'Ada knows the silver key.'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Later scene'});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});let m=await act({type:'candidate',message:1,quote:'silver key',text:'HIDDEN_CLONE_SENTINEL',kind:'genesis',hidden:true,knows:['Ada']});await act({type:'approve',id:m.candidates[0].id});
 await act({type:'summary-current-edit',text:'SUMMARY_CLONE_SENTINEL'});await act({type:'summary-toggle',enabled:true});
 const clone=await n.mutate(id,{revision:v.revision,op:'clone'});let cm=(await n.memory(clone.id)).memory;assert.equal(cm.mode,'chronicle');assert.equal(cm.stableConfig.enabled,false);assert.equal(cm.facts.length,1);assert.equal(cm.summary.text,'SUMMARY_CLONE_SENTINEL');
 const p=await s.preview({story:clone.id,revision:clone.revision});assert(!p.blocked,p.warnings.join('; '));assert(p.messages.some(x=>x.content.includes('HIDDEN_CLONE_SENTINEL')));assert(p.messages.some(x=>x.content.includes('SUMMARY_CLONE_SENTINEL')));
 const first=(await n.snapshot(id)).rowIds[0];v=await n.mutate(id,{revision:v.revision,op:'edit',message:first,text:'A different past'});
 const stale=await n.mutate(id,{revision:v.revision,op:'clone'});assert.equal((await n.memory(stale.id)).memory.facts.length,1);assert((await s.preview({story:stale.id,revision:stale.revision})).blocked);
 v=await n.mutate(id,{revision:v.revision,op:'spectrum',settings:{summary:'UNVERIFIED_FUTURE_SENTINEL'}});const branch=await n.mutate(id,{revision:v.revision,op:'branch',message:first});assert.equal((await n.snapshot(branch.id)).spectrum.summary,'');assert.equal((await n.snapshot(id)).spectrum.summary,'UNVERIFIED_FUTURE_SENTINEL');
});

test('Spectrum preview gives regeneration a temporary tail slot, but not ordinary previews',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-regenerate-memory-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 let v=await n.create({title:'Regenerate boundary',text:'<ru>Original archived prose</ru><en>Archive recap</en>'});const id=v.id;
 for(const text of ['Archived second','Protected user','Final assistant'])v=await n.mutate(id,{revision:v.revision,op:'append',text});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:2,budget:16000});
 const m=await act({type:'volume-draft',from:1,to:2});await act({type:'volume-apply',id:m.draft.id});
 for(const swipe of [false,true]){
  const p=await s.preview({story:id,revision:v.revision,generationMode:'regenerate',swipe});
  assert.equal(p.memory.covered,2);assert.equal(p.memory.integrity.fallbackRequired,0);assert.equal(p.blocked,false,p.warnings.join('; '));
  assert(!p.messages.some(x=>x.content.includes('Final assistant')));
 }
 const p=await s.preview({story:id,revision:v.revision});assert.equal(p.memory.covered,2);assert(p.messages.some(x=>x.content.includes('Final assistant')));
});


test('Living memory lifecycle: real generation, branch, stale swipe, undo/redo and restored backup',async t=>{
 const {createGeneration}=await import('../lib/generation.js');
 const root=await mkdtemp(join(tmpdir(),'starlight-living-lifecycle-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const data=join(root,'data');
 const open=dir=>{const identity=createIdentity(dir),n=createNarrative(dir,createLibrary(dir),identity);return {identity,n,s:createSpectrum(dir,n,identity)}};
 let {identity,n,s}=open(data);
 const early='LIFECYCLE_EARLY_CANON',future='LIFECYCLE_FUTURE_CANON';
 let v=await n.create({title:'Living lifecycle',text:'Ada found the hidden key.'});const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'The current scene.'});
 const first=(await n.snapshot(id)).rowIds[0],fork=(await n.snapshot(id)).rowIds[1];
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id,v.revision)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await act({type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:3});
 let m=await act({type:'volume-draft',from:1,to:1,title:'Key discovery'});
 await act({type:'volume-apply',id:m.draft.id});
 m=await act({type:'candidate',message:1,quote:'Ada found the hidden key.',text:early,kind:'genesis',hidden:true,knows:['Ada']});
 await act({type:'approve',id:m.candidates[0].id});
 const requests=[],connection={endpoint:'https://example.invalid/v1',model:'mock-model',key:'fixture',stream:false};
 const generator=()=>createGeneration(n,s,identity,async(_url,o)=>{
  requests.push(JSON.parse(o.body));return Response.json({choices:[{message:{content:'Ada discovered a second clue.'},finish_reason:'stop'}]});
 },null,()=>{});
 const generate=(story,draft)=>generator()({story:story.id,revision:story.revision,draft,connection},new AbortController().signal,()=>{});
 const wire=()=>requests.at(-1).messages.map(x=>x.content).join('\n');
 v=await generate(v,'Where is the key?');
 assert.equal(v.messages,4);assert.match(wire(),/HIDDEN · KNOWS: Ada/);assert(wire().includes(early));assert(!wire().includes(future));
 assert.equal(wire().split('LIVING NARRATIVE: Memory is lived experience, not a checklist.').length-1,1);
 m=await act({type:'candidate',message:4,quote:'Ada discovered a second clue.',text:future,kind:'genesis',hidden:true,knows:['Ada']});
 m=await act({type:'approve',id:m.candidates[0].id});
 const beforeResizeFacts=structuredClone(m.facts),beforeResizeVolumes=structuredClone(m.volumes);
 for(const budget of [30000,20000]){
  m=await act({type:'settings',mode:'chronicle',recent:1,budget});
  assert.equal(m.budget,budget);
  assert.deepEqual(m.facts,beforeResizeFacts);
  assert.deepEqual(m.volumes,beforeResizeVolumes);
  const resized=await s.preview({story:id,revision:v.revision,draft:'Recall both clues.'});
  assert.equal(resized.blocked,false,resized.warnings.join('; '));
  const compiled=resized.messages.map(x=>x.content).join('\n');
  assert(compiled.includes(early));assert(compiled.includes(future));
 }
 const reviewed=v.revision,expectedFacts=m.facts,expectedVolumes=m.volumes;
 const page=await n.memoryPage(id,reviewed,'facts',{offset:0,limit:1});
 assert.equal(page.revision,reviewed);assert.equal(page.count,2);assert.equal(page.next,1);
 assert.deepEqual(page.records,expectedFacts.slice(0,1));
 const branch=await n.mutate(id,{revision:reviewed,op:'branch',message:fork});
 const branchMemory=(await n.memory(branch.id)).memory;
 assert.deepEqual(branchMemory.facts.map(x=>x.text),[early]);assert.equal(branchMemory.volumes.length,1);
 await generate(branch,'Recall the key.');assert(wire().includes(early));assert(!wire().includes(future));
 assert.equal((await n.snapshot(id)).revision,reviewed);
 const preview=()=>s.preview({story:id,revision:v.revision,draft:'Recall both clues.'});
 let p=await preview();assert.equal(p.blocked,false,p.warnings.join('; '));assert(p.messages.some(x=>x.content.includes(future)));
 v=await n.mutate(id,{revision:v.revision,op:'alternate',message:first,text:'A different discovery.'});
 const stale=v.revision; p=await preview();assert.equal(p.blocked,true);assert(!p.messages.some(x=>x.content.includes(early)));
 const calls=requests.length;
 await assert.rejects(generate(v,'Recall the key.'),e=>e.status===422);
 assert.equal(requests.length,calls);assert.equal((await n.snapshot(id)).revision,stale);
 // Historical pages remain pinned to the requested revision, not the live head.
 assert.deepEqual(await n.memoryPage(id,reviewed,'facts',{offset:0,limit:1}),page);
 v=await n.mutate(id,{revision:v.revision,op:'undo'});assert.equal((await preview()).blocked,false);
 v=await n.mutate(id,{revision:v.revision,op:'redo'});assert.equal((await preview()).blocked,true);
 v=await n.mutate(id,{revision:v.revision,op:'undo'});assert.equal((await preview()).blocked,false);
 const backup=join(root,'backup'),restored=join(root,'restored');
 await makeBackup(data,backup);await restoreBackup(backup,restored);
 ({identity,n,s}=open(restored));v=await n.snapshot(id);
 const recovered=(await n.memory(id,v.revision)).memory;
 assert.deepEqual(recovered.facts,expectedFacts);assert.deepEqual(recovered.volumes,expectedVolumes);
 const before=v.revision;v=await generate(v,'Recall both clues after restart.');
 assert.equal(v.revision,before+1);assert(wire().includes(early));assert(wire().includes(future));
 assert.deepEqual((await n.memory(id)).memory.facts,expectedFacts);
 assert.equal(requests.length,3);
});

test('new character RP starts with living memory, default Spectrum context is 100k, explicit opt-out persists',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-celestial-defaults-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 const character=await identity.save({kind:'character',name:'Ada'});
 const plain=await n.create({title:'Unbound',text:'Original'});
 const assistant=await n.create({title:'Assistant',assistant:true});
 let rp=await n.create({title:'RP',text:'A new scene.',binding:{character:character.id}});
 const memory=async story=>(await n.memory(story.id)).memory;
 let m=await memory(rp);
 assert.equal(m.mode,'chronicle');assert.equal(m.budget,20000);assert.equal(m.chronicleConfig.autoPrepare,true);
 assert.equal(m.stableConfig.enabled,true);assert.equal(m.stableConfig.living,true);assert.equal(m.chronicleAux.profile,'@current');
 assert.equal((await memory(plain)).mode,'off');assert.equal((await memory(assistant)).mode,'off');
 const p=await s.preview({story:rp.id,revision:rp.revision,draft:'Continue the scene.'});
 assert.equal(p.settings.context,100000);assert.equal(p.budget.context,100000);assert.equal(p.providerSent,false);
 rp=await n.mutate(rp.id,{revision:rp.revision,op:'memory',action:{type:'chronicle-enable',enabled:false}});
 const restarted=createNarrative(root,createLibrary(root),identity);
 m=(await restarted.memory(rp.id)).memory;assert.equal(m.mode,'off');assert.equal(m.memoryPaused,true);
 assert.equal((await n.chronicleSettings.get()).settings,null);
});

test('branch at fifth message keeps Chronicle active before first volume with Deep Archive disabled',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-early-fork-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 const character=await identity.save({kind:'character',name:'Test character'});
 const settings={recent:8,budget:24000,recapsPerVolume:40,autoPrepare:true,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,profile:'@current',context:100000,maxOutput:8192,prompt:'',livingEnabled:true,stableEnabled:false};
 await n.chronicleSettings.save({revision:0,settings});
 let parent=await n.create({title:'Original',text:'Greeting',binding:{character:character.id}});
 for(let i=2;i<=8;i++)parent=await n.mutate(parent.id,{revision:parent.revision,op:'append',role:i%2?'assistant':'user',text:'Scene '+i});
 const message=(await n.snapshot(parent.id)).rowIds[4],memory=async story=>(await n.memory(story.id,undefined,{review:true})).memory;
 let m=await memory(parent);assert.equal(m.mode,'chronicle');assert.equal(m.stableConfig.enabled,false);assert.equal(m.volumes.length,0);
 const branch=await n.mutate(parent.id,{revision:parent.revision,op:'branch',message});
 assert.equal(branch.messages,5);m=await memory(branch);
 assert.equal(m.mode,'chronicle');assert.equal(m.memoryPaused,false);assert.equal(m.stableConfig.enabled,false);assert.equal(m.stableConfig.living,true);assert.equal(m.budget,24000);assert.equal(m.volumes.length,0);assert.equal(m.facts.length,0);assert.equal(m.draft,null);
 const p=await s.preview({story:branch.id,revision:branch.revision,draft:'Continue the scene.'});assert.equal(p.memory.mode,'chronicle');assert(!p.messages.some(x=>x.content.includes('Scene 8')));
 assert.equal((await createNarrative(root,createLibrary(root),identity).memory(branch.id)).memory.mode,'chronicle');
 parent=await n.mutate(parent.id,{revision:parent.revision,op:'memory',action:{type:'chronicle-enable',enabled:false}});
 const paused=await n.mutate(parent.id,{revision:parent.revision,op:'branch',message});
 assert.equal((await memory(paused)).mode,'off');assert.equal((await memory(paused)).memoryPaused,true);
 assert.equal((await memory(branch)).mode,'chronicle');
});

test('explicit new RP actions default on without changing existing manually paused chats or Assistant',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-ui-rp-default-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const library=createLibrary(root),identity=createIdentity(root),n=createNarrative(root,library,identity);
 const settings={recent:8,budget:24000,recapsPerVolume:40,autoPrepare:true,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,profile:'@current',context:100000,maxOutput:8192,prompt:'',livingEnabled:true,stableEnabled:false};
 await n.chronicleSettings.save({revision:0,settings});
 const mem=async v=>(await n.memory(v.id)).memory;
 const normal=await n.create({title:'Free RP',text:'Greeting',roleplay:true});
 assert.equal((await mem(normal)).mode,'chronicle');assert.equal((await mem(normal)).budget,24000);
 const {entry}=await library.importStream(Readable.from([JSON.stringify({name:'Narrator',is_user:false,mes:'Imported greeting'})+'\n']),'RP.jsonl');
 const imported=await n.create({source:entry.id,title:'Imported RP',roleplay:true});
 assert.equal((await mem(imported)).mode,'chronicle');
 const assistantImport=await n.create({source:entry.id,title:'Assistant import',assistant:true,roleplay:true});
 assert.equal((await mem(assistantImport)).mode,'off');
 const plain=await n.create({title:'Old uninitialized story',text:'Greeting'});
 const clone=await n.mutate(plain.id,{revision:plain.revision,op:'clone',roleplay:true});
 assert.equal((await mem(clone)).mode,'chronicle');assert.equal((await mem(plain)).mode,'off');
 const paused=await n.mutate(normal.id,{revision:normal.revision,op:'memory',action:{type:'chronicle-enable',enabled:false}});
 const branch=await n.mutate(paused.id,{revision:paused.revision,op:'branch',message:(await n.snapshot(paused.id)).rowIds[0],roleplay:true});
 assert.equal((await mem(branch)).mode,'chronicle');assert.equal((await mem(branch)).memoryPaused,false);assert.equal((await mem(paused)).memoryPaused,true);
 const assistant=await n.create({title:'Assistant',assistant:true,roleplay:true});
 assert.equal((await mem(assistant)).mode,'off');assert.equal((await mem(await n.mutate(assistant.id,{revision:assistant.revision,op:'clone',roleplay:true}))).mode,'off');
});
