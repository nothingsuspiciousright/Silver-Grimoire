import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createIdentity} from '../lib/identity-store.js';
test('persona short title and token estimates are separate from full persona and facets; restore uses migration IDs',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-titles-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=createIdentity(root);
 const a=await store.save({kind:'persona',name:'Mell',description:'Original text',facets:[{name:'Alternate',description:'Facet text'}]}),b=await store.save({kind:'persona',name:'Mell',description:'Other',shortTitle:''});
 await writeFile(join(root,'migration-map.json'),JSON.stringify({schema:1,entries:[{kind:'persona',avatar:'one.png',id:a.id},{kind:'persona',avatar:'two.png',id:b.id}]}));
 const res=await store.restorePersonaTitles({titles:[{avatar:'one.png',title:'Ballerina'},{avatar:'two.png',title:'Do not overwrite'}]});assert.equal(res.restored,1);assert.equal(res.skipped,1);
 const r=await store.get(a.id);assert.equal(r.shortTitle,'Ballerina');assert.equal(r.description,'Original text');assert.equal((await store.get(b.id)).shortTitle,'');
 const row=(await store.list()).items.find(x=>x.id===a.id);assert.equal(row.shortTitle,'Ballerina');assert.equal(row.estimatedTokens,Math.ceil(Buffer.byteLength(r.description)/3)+6);assert.ok(row.facets[0].estimatedTokens>0);assert.equal((await store.restorePersonaTitles({titles:[{avatar:'one.png',title:'New'}]})).restored,0)
});
