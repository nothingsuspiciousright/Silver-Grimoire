import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDraftStore} from '../lib/draft-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
test('drafts survive reopen, remain per story and library, and reject stale writes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-drafts-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const a='a'.repeat(32),b='b'.repeat(32),data=join(root,'data'),store=createDraftStore(data);
 const first={text:'Привет\n  ✧',role:'user',updatedAt:10},second={text:'Another chat',role:'assistant',updatedAt:20};
 await Promise.all([store.write(a,first),store.write(b,second)]);
 await store.write(a,{...first,text:'older',updatedAt:9});
 const reopened=createDraftStore(data);assert.deepEqual(await reopened.read(a),first);assert.deepEqual(await reopened.read(b),second);
 assert.equal(await createDraftStore(join(root,'other')).read(a),null);
 await reopened.write(a,{text:'',role:'user',updatedAt:30});await reopened.write(a,first);assert.equal((await reopened.read(a)).text,'');
 await assert.rejects(reopened.write('../bad',first));
 const backup=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,backup);await restoreBackup(backup,restored);assert.deepEqual(await createDraftStore(restored).read(b),second);
});

test('impersonate compare-and-swap never overwrites newer or different draft',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-draft-cas-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const id='a'.repeat(32),store=createDraftStore(root),start={text:'Existing',role:'assistant',updatedAt:10};
 await store.write(id,start);
 await assert.rejects(store.replaceIfCurrent(id,{...start,text:'Wrong'},'Suggested'),/Черновик изменился/);
 assert.deepEqual(await store.read(id),start);
 await assert.rejects(store.replaceIfCurrent(id,start,'Suggested',()=>{throw Error('Stale history')}),/Stale history/);
 assert.deepEqual(await store.read(id),start);
 const result=await store.replaceIfCurrent(id,start,'Suggested',()=>{});assert.equal(result.role,'user');assert.equal(result.text,'Suggested');assert(result.updatedAt>10);
 await assert.rejects(store.replaceIfCurrent(id,start,'Late suggestion'),/Черновик изменился/);
 assert.deepEqual(await store.read(id),result);
});

test('impersonation provenance is server-created, follows edits, never follows cleared or forged drafts',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-draft-origin-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const story='a'.repeat(32),store=createDraftStore(root);
 const forged=await store.write(story,{text:'Ordinary draft',role:'user',updatedAt:10,impersonate:{id:'b'.repeat(32),model:'fake'}});
 assert.equal(forged.impersonate,undefined);
 const origin=await store.replaceIfCurrent(story,forged,'Generated text',()=>{},'original-model');
 assert.equal(origin.impersonate.model,'original-model');assert.equal(origin.impersonate.edited,false);
 assert.deepEqual(await store.impersonationProvenance(story,origin.updatedAt,origin.text,origin.impersonate.id),{model:'original-model',edited:false});
 assert.equal(await store.impersonationProvenance(story,origin.updatedAt,'Wrong text',origin.impersonate.id),null);
 assert.equal(await store.impersonationProvenance(story,origin.updatedAt,origin.text,'c'.repeat(32)),null);
 const edited=await store.write(story,{...origin,text:'Generated text with edits',updatedAt:origin.updatedAt+1,impersonate:{...origin.impersonate,model:'fake override'}});
 assert.deepEqual(await store.impersonationProvenance(story,edited.updatedAt,edited.text,edited.impersonate.id),{model:'original-model',edited:true});
 const cleared=await store.write(story,{...edited,text:'',updatedAt:edited.updatedAt+1});
 assert.equal(cleared.impersonate,undefined);
 const normal=await store.write(story,{...edited,text:'New manual message',updatedAt:cleared.updatedAt+1});
 assert.equal(normal.impersonate,undefined);
});
