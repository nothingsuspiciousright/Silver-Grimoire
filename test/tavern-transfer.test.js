import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {createTavernTransfer,tavernTransferPath} from '../lib/tavern-transfer.js';
import {createLibrarySelection} from '../lib/library-selection.js';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {invitation,chat,files,encrypted,uploadHeaders,send} from './tavern-transfer-fixture.js';
async function setup(t,opts={}){const root=await mkdtemp(join(tmpdir(),'tavern-transfer-')),base=join(root,'active');await mkdir(base);await writeFile(join(base,'marker'),'original');let active=0;const service=createTavernTransfer(base,{allowLoopback:true,beginActivity:()=>{active++;return {finish(){active--}}},...opts});t.after(async()=>{await service.close();await rm(root,{recursive:true,force:true})});const start=async()=>invitation((await service.start('127.0.0.1')).code);return {root,base,service,start,active:()=>active}}
async function until(fn){for(let i=0;i<100;i++){if(await fn())return;await delay(20)}throw Error('timed out')}
test('QR receiver authenticates the real HTTP upload and creates a separate lazy library only after confirmation',async t=>{
 const {root,base,service,start,active}=await setup(t),p=await start();assert.equal(service.status().state,'waiting');assert.equal(service.status().code,undefined);assert.equal(service.status().key,undefined);await assert.rejects(service.start('127.0.0.1'));
 assert.equal((await send(p,encrypted(p),{...uploadHeaders(p),'X-Tavern-Proof':'X'.repeat(43)})).status,404);assert.equal(service.status().state,'waiting');
 const archive=encrypted(p);assert.ok(!archive.includes(Buffer.from('Synthetic transfer')));const r=await send(p,archive);assert.equal(r.status,200);assert.equal(service.status().state,'ready');await until(()=>active()===0);assert.equal((await readdir(root)).some(x=>x.endsWith('.migrations')),false);
 await assert.rejects(service.commit('f'.repeat(64)));const scan=service.status().scan;assert.equal(scan.counts.chats.count,2);const v=await service.commit(scan.validation.fingerprint);assert.equal(v.state,'complete');assert.equal(v.result.stats.lazyStories,2);assert.equal(v.result.stats.characters,1);assert.equal(await readFile(join(base,'marker'),'utf8'),'original');assert.equal((await (await createLibrarySelection(base)).current()).id,'original');assert.equal((await readdir(root)).some(x=>x.startsWith('.tavern-transfer-')),false);
 const narrative=createNarrative(v.result.root,createLibrary(v.result.root),createIdentity(v.result.root));const list=await narrative.list();assert.equal(list.stories.length,2);assert.notEqual(list.stories[0].id,list.stories[1].id);assert.deepEqual(await readFile(join(v.result.root,'migration-sources','chats/Sample/first.jsonl'),'utf8'),chat);await assert.rejects(send(p,archive));await service.cancel();assert.equal(service.status().state,'idle');
});
test('tampered ciphertext and disallowed paths cannot publish or leave a temporary source',async t=>{
 const {root,service,start}=await setup(t);let p=await start(),b=encrypted(p);b[b.length-1]^=1;assert.equal((await send(p,b)).status,400);await until(async()=>!(await readdir(root)).some(x=>x.startsWith('.tavern-transfer-')));assert.equal(service.status().state,'failed');await assert.rejects(service.commit('x'));await service.cancel();
 p=await start();assert.equal((await send(p,encrypted(p,[...files,['secrets.json','{"key":"synthetic"}']]))).status,400);await until(async()=>!(await readdir(root)).some(x=>x.startsWith('.tavern-transfer-')));await service.cancel();
 for(const path of ['../settings.json','chats/../../settings.json','characters/CON.json','chats/a/secrets.json','extensions/exec.js','chats/a:/b.jsonl','characters/foo.json.'])assert.equal(tavernTransferPath(path),false,path);
 assert.equal(tavernTransferPath('chats/Сова/История.jsonl'),true);
});
test('cancel releases a genuinely stalled authenticated HTTP upload and operation ledger',async t=>{
 const {root,service,start,active}=await setup(t),p=await start();const q=request(`http://${p.ip}:${p.port}/tavern-transfer`,{method:'POST',headers:{...uploadHeaders(p),'Content-Length':1000}});q.on('error',()=>{});q.on('response',x=>x.resume());q.write('partial');await until(()=>active()===1&&service.status().state==='receiving');await Promise.race([service.cancel(),delay(2000).then(()=>{throw Error('cancel stalled')})]);assert.equal(active(),0);assert.equal(service.status().state,'idle');assert.deepEqual(await readdir(root),['active']);q.destroy();
});
test('expired QR closes listener; public IP and loopback are not permitted in production',async t=>{
 const {service,start,root}=await setup(t,{ttl:100});const p=await start();await until(()=>service.status().state==='idle');await assert.rejects(send(p));assert.deepEqual(await readdir(root),['active']);const real=createTavernTransfer(join(root,'active'));await assert.rejects(real.start('8.8.8.8'));await assert.rejects(real.start('127.0.0.1'));
});
