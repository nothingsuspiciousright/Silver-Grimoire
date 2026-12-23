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
