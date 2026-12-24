import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createLuminance} from '../lib/luminance-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
test('Luminance preserves stable message marks, snapshots and library backup without mutating story',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-luminance-'));t.after(()=>rm(root,{recursive:true,force:true}));const data=join(root,'data'),n=createNarrative(data,createLibrary(data)),store=createLuminance(data,n);
 let v=await n.create({title:'Moon',text:'Original quote'});const story=v.id,message=(await n.snapshot(story)).rowIds[0],base={op:'add',story,message,revision:v.revision};
 await assert.rejects(store.mutate({...base,kind:'reaction',text:'♡'}));await store.mutate({...base,kind:'ribbon'});assert.equal((await store.marks(story)).filter(x=>x.kind==='ribbon').length,1);await store.mutate({...base,kind:'ribbon'});assert.equal((await store.marks(story)).filter(x=>x.kind==='ribbon').length,0);
 const moon=await store.mutate({...base,kind:'moon'});await assert.rejects(store.mutate({...base,kind:'gold'}));const quote=await store.mutate({...base,kind:'quote',text:'Original quote'});await store.mutate({...base,kind:'note',text:'Private note'});
 assert.equal((await n.snapshot(story)).revision,v.revision);assert.equal((await store.list()).total,3);assert.equal((await store.marks(story)).length,2);
 v=await n.mutate(story,{op:'edit',message,text:'Changed',revision:v.revision});assert.equal((await store.locate(moon.item.id)).index,0);assert.equal((await store.locate(quote.item.id)).changed,true);assert.equal((await store.list({kind:'quote'})).items[0].text,'Original quote');
 await assert.rejects(store.mutate({...base,kind:'moon'}),e=>e.status===409);await store.mutate({op:'remove',id:moon.item.id});assert.equal((await store.marks(story)).length,1);
 const backup=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,backup);await restoreBackup(backup,restored);assert.equal((await createLuminance(restored,n).list()).total,2);
});

test('lunar bookmarks keep multiple favorite episodes while reading ribbon moves only within its story',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-ribbon-'));t.after(()=>rm(root,{recursive:true,force:true}));const n=createNarrative(root,createLibrary(root)),store=createLuminance(root,n);
 let a=await n.create({title:'First',text:'One'}),b=await n.create({title:'Other',text:'Other story'});
 a=await n.mutate(a.id,{op:'append',revision:a.revision,text:'Two'});const ids=(await n.snapshot(a.id)).rowIds,other=(await n.snapshot(b.id)).rowIds[0];
 const mark=(story,message,kind)=>store.mutate({op:'add',story:story.id,message,revision:story.revision,kind});
 await mark(a,ids[0],'moon');await mark(a,ids[1],'moon');await mark(a,ids[0],'ribbon');await mark(b,other,'ribbon');await mark(a,ids[1],'ribbon');
 const list=await store.marks(a.id);assert.equal(list.filter(x=>x.kind==='moon').length,2);assert.deepEqual(list.filter(x=>x.kind==='ribbon').map(x=>x.message),[ids[1]]);
 assert.deepEqual((await store.marks(b.id)).filter(x=>x.kind==='ribbon').map(x=>x.message),[other]);
});
