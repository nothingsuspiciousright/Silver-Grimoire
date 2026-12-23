import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createIdentity} from '../lib/identity-store.js';
test('bulk identity deletion hides cards, retains referenced definitions, and permits restoration',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-trash-'));t.after(()=>rm(root,{recursive:true,force:true}));const store=createIdentity(root);
 const a=await store.save({kind:'character',name:'Character A'}),b=await store.save({kind:'persona',name:'Persona B',description:'Original'});
 const items=[a,b].map(x=>({id:x.id,revision:x.revision}));const result=await store.bulk({op:'delete',items});assert.ok(result.results.every(x=>x.ok));
 assert.equal((await store.list()).items.length,0);assert.equal((await store.list({trash:true})).items.length,2);assert.equal((await store.get(b.id)).description,'Original');
 const existing=await store.binding({character:a.id,persona:b.id},{character:a.id,persona:b.id});assert.equal(existing.character,a.id);assert.equal(existing.persona,b.id);
 await assert.rejects(store.binding({character:a.id,persona:b.id}));
 await assert.rejects(store.bulk({op:'restore',items}));
 const restore=await store.bulk({op:'restore',items:result.results.map(({id,revision})=>({id,revision}))});assert.ok(restore.results.every(x=>x.ok));assert.equal((await store.list()).items.length,2);
});
