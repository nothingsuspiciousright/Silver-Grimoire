import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCelestialLibrary} from '../lib/celestial-library.js';
import {retrieveDocuments,allocateReferenceBlocks} from '../lib/celestial-retrieval.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
test('references are opt-in, relevant, literal and limited to unused context',()=>{
 const docs=[{id:'a',title:'Garden',text:'A sapphire gate {{user}}',enabled:true},{id:'b',title:'Other',text:'sapphire secret',enabled:false}];
 const hits=retrieveDocuments(docs,'sapphire');assert.equal(hits.length,1);assert.equal(hits[0].id,'a');
 assert.equal(allocateReferenceBlocks(hits,s=>s.length,0).tokens,0);
 const r=allocateReferenceBlocks(hits,s=>s.length,1000);assert.equal(r.blocks.length,1);assert(r.blocks[0].content.includes('{{user}}'));assert(r.tokens<=1000);
});
test('documents are story-scoped, revisioned and included in verified backup',async t=>{
 const tmp=await mkdtemp(join(tmpdir(),'celestial-'));t.after(()=>rm(tmp,{recursive:true,force:true}));
 const root=join(tmp,'data'),store=createCelestialLibrary(root),story='a'.repeat(32),other='b'.repeat(32);
 let v=await store.mutate({story,revision:0,op:'add',title:'World',text:'The sapphire gate',enabled:false});
 assert.equal((await store.search(story,'sapphire')).hits.length,0);assert.equal((await store.list(other)).documents.length,0);
 await assert.rejects(store.mutate({story,revision:0,op:'delete',id:v.documents[0].id}));
 v=await store.mutate({story,revision:v.revision,op:'enable',id:v.documents[0].id,enabled:true});
 assert.equal((await store.search(story,'sapphire')).hits.length,1);assert.equal((await store.search(other,'sapphire')).hits.length,0);
 await makeBackup(root,join(tmp,'backup'));await restoreBackup(join(tmp,'backup'),join(tmp,'restored'));
 assert.deepEqual(await createCelestialLibrary(join(tmp,'restored')).list(story),v);
});
