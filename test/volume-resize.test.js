import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createChronicleService} from '../lib/chronicle-service.js';

async function fixture(t,n,target){
 const root=await mkdtemp(join(tmpdir(),'volume-resize-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const store=createNarrative(root,createLibrary(root)),locks=new Set();
 const service=createChronicleService(root,store,null,()=>{throw Error('unexpected provider request')},locks);
 let v=await store.create({title:'test',text:'<en>Recap 1</en>'}),revision=0;
 const id=v.id,mem=async()=>(await store.memory(id)).memory;
 const act=async action=>{v=await store.mutate(id,{op:'memory',revision:v.revision,action});return mem()};
 const append=async text=>{v=await store.mutate(id,{op:'append',revision:v.revision,text})};
 const set=async recapsPerVolume=>{await store.chronicleSettings.save({revision,settings:{recent:1,budget:16000,autoPrepare:true,recapsPerVolume,volumesPerEpoch:5,reservePercent:0,context:100000,maxOutput:8192}});revision++};
 const change=async(op,extra={})=>{const d=(await mem()).draft;v=await service.mutate({op,story:id,revision:v.revision,settingsRevision:revision,draftId:d?.id??null,...extra});return mem()};
 for(let i=2;i<=n+1;i++)await append('<en>Recap '+i+'</en>');
 await set(target);await act({type:'chronicle-enable',enabled:true});
 return {root,id,store,locks,mem,act,append,set,change};
}
test('40 → 60 → 20 reuses unarchived rows, preserves approved volumes and carries the remainder',async t=>{
 const {id,store,mem,set,change,act}=await fixture(t,40,40);
 const old=await mem();assert.equal(old.draft.to,40);
 await set(60);assert.equal((await store.memory(id)).resizePending,true);
 const larger=await change('resize-draft');assert.equal(larger.draft,null);
 assert.deepEqual([larger.chronicleStatus.count,larger.chronicleStatus.target],[40,60]);
 await set(20);const smaller=await change('resize-draft');assert.deepEqual(smaller.draft.source,old.draft.source.slice(0,20));
 const first=await act({type:'volume-apply',id:smaller.draft.id});
 assert.deepEqual(first.draft.source,old.draft.source.slice(20));
 await set(35);const waiting=await change('resize-draft');assert.deepEqual(waiting.volumes,first.volumes);
 assert.equal(waiting.chronicleStatus.count,20);assert.equal(waiting.draft,null);
});
test('35/40 becomes 35/60; reducing to 20 leaves 15, including after reopening',async t=>{
 const {mem,set,act,change,root,id}=await fixture(t,35,40);
 assert.equal((await mem()).chronicleStatus.count,35);await set(60);
 assert.equal((await mem()).chronicleStatus.count,35);await set(20);
 const ready=await change('resize-draft');await act({type:'volume-apply',id:ready.draft.id});
 const reloaded=(await createNarrative(root,createLibrary(root)).memory(id)).memory;
 assert.equal(reloaded.chronicleStatus.count,15);assert.equal(reloaded.volumes.length,1);
});
test('manual edits survive resize and a later automatic tick',async t=>{
 const {mem,act,append,set}=await fixture(t,4,2);
 const {draft}=await mem();await act({type:'draft-edit',id:draft.id,text:'my text'});
 await set(4);await append('protected tail');assert.equal((await mem()).draft.text,'my text');
});
test('delete is locked and checks the matching checkpoint, then pauses without deleting sources',async t=>{
 const {root,id,store,locks,mem,act,append,set,change}=await fixture(t,5,2);
 const before=await mem(),m=await act({type:'volume-apply',id:before.draft.id}),draft=m.draft;
 await mkdir(join(root,'chronicle-jobs'));
 const jobId='a'.repeat(32);
 await writeFile(join(root,'chronicle-jobs',id+'.json'),JSON.stringify({id:jobId,schema:1,story:id,draftId:draft.id,source:draft.source,messages:[],text:'interrupted'}));
 await set(3);await append('more');assert.equal((await mem()).draft.id,draft.id);
 locks.add(id);await assert.rejects(change('discard-draft',{jobId}),e=>e.status===409);locks.clear();
 await assert.rejects(change('discard-draft'),e=>e.status===409);
 const saved=await change('discard-draft',{jobId});assert.equal(saved.draft,null);
 assert.deepEqual(saved.volumes,m.volumes);assert.deepEqual(saved.facts,m.facts);
 assert.equal((await createChronicleService(root,store).status(id)).job,null);
 await append('next');assert.equal((await mem()).draft,null);
 const again=await act({type:'chronicle-prepare'});assert.equal(again.draft.from,3);assert.equal(again.draft.to,5);
});
