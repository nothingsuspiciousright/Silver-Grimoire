import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createCredentials} from '../lib/credentials.js';
test('stored profile key survives new store, never returned by status, restricted to origin',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-keys-'));t.after(()=>rm(root,{recursive:true,force:true}));const id=randomUUID(),url='https://proxy.example';
 await createCredentials(root).set(id,url,'fixture-secret');
 const next=createCredentials(root);assert.deepEqual(await next.status(id,url),{saved:true});assert.equal((await next.resolve({profileId:id,endpoint:url+'/v1',key:''})).key,'fixture-secret');
 assert.deepEqual(await next.status(id,'https://other.invalid'),{saved:false});await assert.rejects(next.resolve({profileId:id,endpoint:'https://other.invalid',key:''}),/not saved/);
 await assert.rejects(next.set('../oops',url,'secret'));await next.clear(id);assert.deepEqual(await next.status(id,url),{saved:false});
});

test('named keys persist independently of profiles, encrypted on disk and origin-bound',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-pool-'));t.after(()=>rm(root,{recursive:true,force:true}));const a=randomUUID(),b=randomUUID(),url='https://proxy.example';
 const c=createCredentials(root);await c.set(a,url,'first-fixture-key','First');await c.set(a,url,'second-fixture-key','Second');
 const rows=await c.list(a,url);assert.equal(rows.entries.length,2);assert.deepEqual(rows.entries.map(e=>e.name),['First','Second']);
 assert(!JSON.stringify(rows).includes('fixture-key'));const raw=await readFile(join(root,'credentials','vault-v1.json'),'utf8');assert(!raw.includes('fixture-key'));
 await c.attach(b,url,rows.entries[0].id);await c.clear(a);
 const next=createCredentials(root);assert.deepEqual(await next.status(a,url),{saved:false});assert.equal((await next.resolve({profileId:b,endpoint:url,key:''})).key,'first-fixture-key');
 await assert.rejects(next.attach(a,'https://other.invalid',rows.entries[0].id),/different server/);
 await next.renameKey(rows.entries[0].id,'Named again');assert.equal((await next.list(a,url)).entries[0].name,'Named again');
 await next.setupPassword('local-test-password');assert.equal((await createCredentials(root).reveal(rows.entries[0].id,'local-test-password')).key,'first-fixture-key');
 await assert.rejects(next.reveal(rows.entries[0].id,'wrong-password'),/Incorrect/);
});
test('legacy key migrates from an alternate library without losing its profile binding',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-vault-migrate-'));t.after(()=>rm(root,{recursive:true,force:true}));const other=join(root,'alternate'),id=randomUUID(),url='https://proxy.example';
 await mkdir(join(other,'credentials'),{recursive:true});const old=join(other,'credentials',id+'.json');await writeFile(old,JSON.stringify({origin:url,key:'legacy-fixture-secret'}));
 const c=createCredentials(root,{legacyRoots:[other]});assert.deepEqual(await c.status(id,url),{saved:true});await assert.rejects(readFile(old),{code:'ENOENT'});
 const next=createCredentials(root);assert.equal((await next.resolve({profileId:id,endpoint:url,key:''})).key,'legacy-fixture-secret');
 assert(!(await readFile(join(root,'credentials','vault-v1.json'),'utf8')).includes('legacy-fixture-secret'));
});

test('an edited address retains the profile key on path and port changes, and can explicitly rebind to a new host',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-rebind-'));t.after(()=>rm(root,{recursive:true,force:true}));const id=randomUUID(),other=randomUUID(),from='https://proxy.example/v1',port='https://proxy.example:8443/v2',host='https://other.invalid/v1',secret='fixture-retained-secret';
 const c=createCredentials(root);await c.set(id,from,secret,'Personal');
 assert.equal((await c.resolve({profileId:id,endpoint:'https://proxy.example/v2'})).key,secret);
 assert.deepEqual(await c.status(id,port),{saved:false});await assert.rejects(c.resolve({profileId:id,endpoint:port}),/not saved/);
 await assert.rejects(c.rebind(id,from,port,false),e=>e.status===403);await assert.rejects(c.rebind(other,from,port,true),e=>e.status===404);
 assert.deepEqual(await c.rebind(id,from,port,true),{saved:true});assert.deepEqual(await c.rebind(id,port,host,true),{saved:true});
 const restarted=createCredentials(root);for(const endpoint of [from,port,host])assert.equal((await restarted.resolve({profileId:id,endpoint,key:''})).key,secret);
 assert.equal((await restarted.list(id,host)).entries.length,3);assert.equal((await restarted.list(id,host)).entries.every(x=>x.name==='Personal'),true);
 assert(!JSON.stringify(await restarted.list(id,host)).includes(secret));assert(!(await readFile(join(root,'credentials','vault-v1.json'),'utf8')).includes(secret));
 await restarted.rebind(id,from,host,true);assert.equal((await restarted.list(id,host)).entries.length,3);
 await restarted.set(id,host,'different-fixture-key');assert.deepEqual(await restarted.rebind(id,from,host,true),{saved:true,reusedExisting:true});assert.equal((await restarted.resolve({profileId:id,endpoint:host})).key,'different-fixture-key');assert.equal((await restarted.resolve({profileId:id,endpoint:from})).key,secret);
});
