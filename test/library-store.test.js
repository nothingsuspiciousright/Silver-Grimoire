import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {createLibrary} from '../lib/library-store.js';
const original=Buffer.from('\uFEFF'+JSON.stringify({chat_metadata:{unknown:1},character_name:'Вайолет'})+'\r\n'+JSON.stringify({mes:'Розы⠀',name:'Вайолет',swipes:['Розы⠀','Луна'],unknown:{keep:true}})+'\r\n');
async function sandbox(t){const root=await mkdtemp(join(tmpdir(),'starlight-test-'));t.after(()=>rm(root,{recursive:true,force:true}));return {root,lib:createLibrary(root)}}
test('lossless import, restart, duplicate and search',async t=>{
 const {root,lib}=await sandbox(t);const a=await lib.importStream(Readable.from([original.subarray(0,7),original.subarray(7)]),'Ветка.jsonl');
 assert.equal(a.duplicate,false);assert.equal(a.entry.messages,1);assert.equal(a.entry.id,createHash('sha256').update(original).digest('hex'));
 assert.deepEqual(await readFile((await lib.source(a.entry.id)).path),original);
 const restarted=createLibrary(root);const b=await restarted.importStream(Readable.from([original]),'duplicate.jsonl');assert.equal(b.duplicate,true);assert.equal(b.entry.title,'Ветка.jsonl');
 const c=await restarted.list({query:'вайолет'});assert.equal(c.total,1);assert.equal(c.entries[0].id,a.entry.id);
 assert.equal((await restarted.list({offset:1})).entries.length,0);
});
test('reject invalid, grouped, empty and interrupted uploads without visible entries',async t=>{
 const {root,lib}=await sandbox(t);
 for(const s of ['{bad','{"mes":42}','{"chat_metadata":{"group_id":4}}\n{"mes":"a"}','\n'])await assert.rejects(lib.importStream(Readable.from([Buffer.from(s)]),'bad.jsonl'));
 async function* broken(){yield Buffer.from('{"mes":"a"}\n');throw Error('interrupted')}
 await assert.rejects(lib.importStream(broken(),'partial.jsonl'));
 assert.equal((await lib.list()).total,0);assert.deepEqual(await readdir(join(root,'incoming')),[]);
 await assert.rejects(lib.source('../escape'),e=>e.status===404);
});
test('parallel identical imports publish exactly one immutable copy',async t=>{
 const {lib}=await sandbox(t);const results=await Promise.all([lib.importStream(Readable.from([original]),'A'),lib.importStream(Readable.from([original]),'B')]);
 assert.equal(results.filter(x=>x.duplicate).length,1);assert.equal((await lib.list()).total,1);
});
test('corrupt original is not silently replaced during duplicate import',async t=>{
 const {lib}=await sandbox(t);const a=await lib.importStream(Readable.from([original]),'A');const path=(await lib.source(a.entry.id)).path;
 await writeFile(path,Buffer.alloc(original.length,88));await assert.rejects(lib.importStream(Readable.from([original]),'A'),/checksum mismatch/);
 assert.deepEqual(await readFile(path),Buffer.alloc(original.length,88));
});
