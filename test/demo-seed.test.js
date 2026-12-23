import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createDemoSeeder} from '../lib/demo-seed.js';
import {splitMessage} from '../public/manuscript-core.js';
test('demo seed is repeatable, isolated, bound and renderable',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-demo-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const lib=createLibrary(root),id=createIdentity(root),n=createNarrative(root,lib,id);
 const user=await n.create({title:'Private story',text:'User text'});
 const seed=createDemoSeeder(lib,id,n);
 assert.deepEqual(await seed(),{stories:3,identities:9});
 assert.deepEqual(await seed(),{stories:3,identities:9});
 assert.equal((await lib.list()).total,3);assert.equal((await id.list()).items.length,9);
 const list=(await n.list()).stories;assert.equal(list.length,4);assert.equal((await n.snapshot(user.id)).revision,0);
 for(const story of list.filter(x=>x.demoKey)){
  assert.equal(story.messages,3);assert(story.identity.facet);assert.equal(story.identity.media.length,2);
  const card=await id.get(story.identity.character);assert(card.portrait);assert.equal((await id.asset(card.portrait)).type,'image/png');
  let raw='';for await(const line of n.exportRows(story.id,story.revision))raw+=line;
  const rows=raw.trim().split('\n').map(JSON.parse);assert.equal(rows.length,4);
  const parts=splitMessage(rows[1].mes).parts;assert(parts.some(p=>p.kind==='stat'));assert(parts.some(p=>p.kind==='recap'));assert.equal(rows[3].swipes.length,2);
 }
});
