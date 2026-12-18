import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createDraftStore} from '../lib/draft-store.js';
import {createRecoveryVault} from '../lib/recovery-vault.js';

async function setup(t){
 const root=await mkdtemp(join(tmpdir(),'starlight-empty-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),library=createLibrary(root),narrative=createNarrative(root,library,identity),drafts=createDraftStore(root),vault=createRecoveryVault(root,narrative),card=await identity.save({kind:'character',payload:{name:'Alice'}});
 const create=()=>narrative.create({title:'Alice · история',empty:true,binding:{character:card.id}});
 const discard=v=>drafts.discardEmpty(v.id,()=>narrative.discardUnstarted(v.id,v.revision,async()=>!vault.hasActiveStory(v.id)&&!(await vault.list(v.id)).entries.length));
 return {root,identity,library,narrative,card,drafts,vault,create,discard};
}
test('unstarted RP and assistant welcome disappear rather than entering trash',async t=>{
 const {narrative,create,discard}=await setup(t);
 const rp=await create(),assistant=await narrative.create({assistant:true});
 assert.equal(rp.unstarted,true);assert.equal(assistant.unstarted,true);assert.equal(rp.messages,0);assert.equal(assistant.messages,1);
 assert.deepEqual(await discard(rp),{discarded:true});assert.deepEqual(await discard(assistant),{discarded:true});
 assert.deepEqual((await narrative.list()).stories,[]);assert.deepEqual((await narrative.list({trash:true})).stories,[]);
 await assert.rejects(narrative.snapshot(rp.id),e=>e.status===404);
 assert.deepEqual(await discard(rp),{discarded:false});
});
test('draft check is serialized with writes; clearing the draft permits cleanup',async t=>{
 const {narrative,drafts,create,discard}=await setup(t),v=await create();
 const write=drafts.write(v.id,{text:'Unsent words',role:'user',updatedAt:1},()=>narrative.assertDraftStory(v.id)),leave=discard(v);
 await write;assert.deepEqual(await leave,{discarded:false});assert.equal((await drafts.read(v.id)).text,'Unsent words');
 await drafts.write(v.id,{text:'',role:'user',updatedAt:2},()=>narrative.assertDraftStory(v.id));
 assert.deepEqual(await discard(v),{discarded:true});assert.equal(await drafts.read(v.id),null);
 await assert.rejects(drafts.write(v.id,{text:'Late write',role:'user',updatedAt:3},()=>narrative.assertDraftStory(v.id)),e=>e.status===404);
 assert.equal(await drafts.read(v.id),null);
});
test('messages, edited empty stories, favorites, custom names and descendants are never auto-deleted',async t=>{
 const {narrative,card,create,discard}=await setup(t);
 const original=await create(),added=await narrative.mutate(original.id,{revision:0,op:'append',role:'user',text:'First message'});
 assert.deepEqual(await discard(original),{discarded:false});
 const undone=await narrative.mutate(original.id,{revision:added.revision,op:'undo'});assert.equal(undone.messages,0);assert.equal(undone.unstarted,false);assert.deepEqual(await discard(undone),{discarded:false});
 const renamed=await create(),named=await narrative.mutate(renamed.id,{revision:0,op:'rename',title:'Future story'});assert.deepEqual(await discard(named),{discarded:false});
 const favorite=await create(),starred=await narrative.mutate(favorite.id,{revision:0,op:'story-favorite',favorite:true});assert.deepEqual(await discard(starred),{discarded:false});
 const custom=await narrative.create({title:'Custom title',empty:true,binding:{character:card.id}});assert.deepEqual(await discard(custom),{discarded:false});
 const source=await create();const clone=await narrative.mutate(source.id,{revision:0,op:'clone'});assert.deepEqual(await discard(source),{discarded:false});assert.deepEqual(await discard(clone),{discarded:false});
 const welcome=await narrative.create({assistant:true}),started=await narrative.mutate(welcome.id,{revision:0,op:'append',role:'user',text:'Hello'});assert.deepEqual(await discard(started),{discarded:false});
 const greeting=await narrative.create({title:'Alice · история',text:'Greeting',binding:{character:card.id}});assert.deepEqual(await discard(greeting),{discarded:false});
});
test('old unmarked empty chats and recoverable generations stay intact',async t=>{
 const {root,identity,library,narrative,vault,create,discard}=await setup(t);
 const old=await create(),file=join(root,'stories',old.id,'0000000000.json'),data=JSON.parse(await readFile(file,'utf8'));delete data.unstarted;await writeFile(file,JSON.stringify(data));
 const fresh=createNarrative(root,library,identity);assert.deepEqual(await fresh.discardUnstarted(old.id,0),{discarded:false});
 const pending=await create();
 const session=vault.begin({story:pending.id,revision:0,mode:'send',draft:'Unsent',title:pending.title});assert.equal(vault.hasActiveStory(pending.id),true);
 assert.deepEqual(await discard(pending),{discarded:false});session.append('Partial opening');await session.finish('interrupted');
 assert.deepEqual(await discard(pending),{discarded:false});assert.equal((await vault.list(pending.id)).entries.length,1);
});
