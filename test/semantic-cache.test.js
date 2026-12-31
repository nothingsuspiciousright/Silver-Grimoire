import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPassageCache} from '../lib/semantic-cache.js';
const vector=[1,...Array(383).fill(0)];
test('Passage cache reuses exact vectors, invalidates changed inputs and model identity, and keeps no plaintext',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'semantic-cache-')),file=join(dir,'cache.json');
 let calls=0;const embed=async inputs=>{calls+=inputs.length;return inputs.map(()=>vector)};
 try{
  const cold=await createPassageCache({file,modelKey:'a'.repeat(64),embed});
  assert.deepEqual(await cold.embed(['passage: private original']),[vector]);await cold.flush();
  assert.equal(calls,1);assert.equal(cold.stats().misses,1);
  assert(!((await readFile(file,'utf8')).includes('private original')));
  if(process.platform!=='win32')assert.equal((await stat(file)).mode&0o777,0o600);
  const warm=await createPassageCache({file,modelKey:'a'.repeat(64),embed});
  assert.deepEqual(await warm.embed(['passage: private original','passage: amended']),[vector,vector]);
  assert.equal(warm.stats().hits,1);assert.equal(warm.stats().misses,1);assert.equal(calls,2);
  await assert.rejects(warm.embed(['query: do not cache']),/Only passage/);await warm.flush();
  const changed=await createPassageCache({file,modelKey:'b'.repeat(64),embed});
  assert.equal(changed.stats().state,'discarded');
  await changed.embed(['passage: private original']);assert.equal(changed.stats().hits,0);assert.equal(calls,3);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('an optional original-passage cache can cap its own footprint without changing the ordinary cache',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'semantic-small-cache-')),file=join(dir,'small.json');
 try{
  const embed=async texts=>texts.map(()=>vector);
  const cache=await createPassageCache({file,modelKey:'a'.repeat(64),embed,entryLimit:2,byteLimit:1024*1024});
  await cache.embed(['passage: alpha','passage: beta','passage: gamma']);await cache.flush({partial:true});
  const saved=JSON.parse(await readFile(file,'utf8'));assert.equal(saved.entries.length,2);
  const reopened=await createPassageCache({file,modelKey:'a'.repeat(64),embed,entryLimit:2,byteLimit:1024*1024});
  await reopened.embed(['passage: alpha','passage: gamma']);assert.equal(reopened.stats().hits,1);assert.equal(reopened.stats().misses,1);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('expired or cancelled cache access preserves the prior complete on-disk checkpoint',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'semantic-deadline-')),file=join(dir,'cache.json'),modelKey='a'.repeat(64),embed=async xs=>xs.map(()=>vector);
 try{
  const c=await createPassageCache({file,modelKey,embed});await c.embed(['passage: original']);await c.flush();
  const original=await readFile(file);await c.embed(['passage: subsequent']);
  const controller=new AbortController();controller.abort(Error('cancelled cache'));
  await assert.rejects(c.flush({partial:true,signal:controller.signal}),/cancelled cache/);
  await assert.rejects(c.flush({partial:true,deadline:performance.now()-1}),/deadline exceeded/);
  assert.deepEqual(await readFile(file),original);
  await assert.rejects(createPassageCache({file,modelKey,embed,signal:controller.signal}),/cancelled cache/);
  await c.flush({partial:true});assert.equal(JSON.parse(await readFile(file,'utf8')).entries.length,2);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('existing full-precision legacy vectors migrate without recomputation, compact hits stay identical and corruption is never used',async()=>{
 const {writeFile}=await import('node:fs/promises'),{createHash}=await import('node:crypto');
 const hash=s=>createHash('sha256').update(s).digest('hex');
 const dir=await mkdtemp(join(tmpdir(),'semantic-compact-')),file=join(dir,'cache.json'),modelKey='a'.repeat(64);
 const raw=Array.from({length:384},(_,i)=>Math.sin(i*1.34567)+Math.cos(i*.79631)),norm=Math.hypot(...raw),v=raw.map(x=>x/norm);
 const words=Array.from({length:75},(_,i)=>'passage: original '+i),legacy={schema:1,modelKey,entries:words.map(x=>[hash(x),v])};
 try{
  await writeFile(file,JSON.stringify(legacy));const oldSize=(await stat(file)).size;
  let calls=0;const embed=async xs=>{calls+=xs.length;return xs.map(()=>v)};
  const first=await createPassageCache({file,modelKey,embed});assert.deepEqual(await first.embed(words.slice(0,2)),[v,v]);assert.equal(calls,0);
  await first.flush({partial:true});const compact=JSON.parse(await readFile(file,'utf8'));assert.equal(compact.schema,2);assert.equal(compact.entries.length,75);
  assert.equal(typeof compact.entries[0][1],'string');assert.equal(compact.entries[0][1].length,4096);assert.ok((await stat(file)).size<oldSize*.7);
  const reopened=await createPassageCache({file,modelKey,embed});assert.deepEqual(await reopened.embed(words),words.map(()=>v));assert.equal(calls,0);
  await reopened.embed(['passage: new']);await reopened.flush({partial:true});
  const checkpoint=JSON.parse(await readFile(file,'utf8'));assert.equal(checkpoint.entries.length,76,'partial writes preserve unused vectors');
  const corrupt=checkpoint.entries.find(x=>x[0]===hash(words[0]));corrupt[1]='A'.repeat(4096);
  await writeFile(file,JSON.stringify(checkpoint));
  const corrupted=await createPassageCache({file,modelKey,embed});
  assert.deepEqual(await corrupted.embed(words.slice(0,2)),[v,v]);assert.equal(calls,2,'only the new passage and corrupted vector needed inference');
  assert.equal(corrupted.stats().hits,1);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('chunked compact cache write refuses an oversized checkpoint without touching its previous file',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'semantic-compact-limit-')),file=join(dir,'cache.json'),modelKey='a'.repeat(64);
 const raw=Array.from({length:384},(_,i)=>Math.sin(i*1.34567)),norm=Math.hypot(...raw),v=raw.map(x=>x/norm),embed=async xs=>xs.map(()=>v);
 try{
  const c=await createPassageCache({file,modelKey,embed,byteLimit:163840});
  await c.embed(['passage: original']);await c.flush();const before=await readFile(file);
  await c.embed(Array.from({length:80},(_,i)=>'passage: extra '+i));await c.flush({partial:true});
  assert.deepEqual(await readFile(file),before);
 }finally{await rm(dir,{recursive:true,force:true})}
});
