import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRerankerCache} from '../lib/reranker-cache.js';
test('reranker cache preserves exact logits across restarts, not across query or model changes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-rerank-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'cache.json'),modelKey='a'.repeat(64);let evaluated=0;
 const rerank=async(q,docs)=>{evaluated+=docs.length;return docs.map(d=>-q.length-d.length-.125)};
 let cache=await createRerankerCache({file,modelKey,rerank});
 const a=await cache.rerank('private cue',['secret original','another record','secret original']);
 assert.equal(evaluated,2);assert.equal(a[0],a[2]);await cache.flush();
 const raw=await readFile(file,'utf8');assert.doesNotMatch(raw,/private cue|secret original|another record/);
 cache=await createRerankerCache({file,modelKey,rerank});
 assert.deepEqual(await cache.rerank('private cue',['another record','secret original']),[a[1],a[0]]);
 assert.equal(evaluated,2);assert.equal(cache.stats().hits,2);
 await cache.rerank('different cue',['secret original']);assert.equal(evaluated,3);
 await cache.rerank('private cue',['edited original']);assert.equal(evaluated,4);await cache.flush();
 cache=await createRerankerCache({file,modelKey:'b'.repeat(64),rerank});
 assert.equal(cache.stats().state,'discarded');await cache.rerank('private cue',['secret original']);assert.equal(evaluated,5);
 await writeFile(file,'{"schema":1,"modelKey":"'+modelKey+'","entries":[],"checksum":"bad"}');
 cache=await createRerankerCache({file,modelKey,rerank});assert.equal(cache.stats().state,'discarded');
});
test('invalid or failed reranker responses are never cached',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-rerank-'));t.after(()=>rm(root,{recursive:true,force:true}));
 let calls=0;
 const cache=await createRerankerCache({file:join(root,'cache.json'),modelKey:'c'.repeat(64),rerank:async()=>{calls++;return calls===1?[NaN]:[-8]}});
 await assert.rejects(cache.rerank('cue',['record']),/Invalid reranker cache scores/);
 assert.equal(cache.stats().entries,0);
 assert.deepEqual(await cache.rerank('cue',['record']),[-8]);assert.equal(calls,2);
 assert.deepEqual(await cache.rerank('cue',['record']),[-8]);assert.equal(calls,2);
});

test('reranker cache stops on the caller deadline without replacing committed pairs',async t=>{
 const root=await mkdtemp(join(tmpdir(),'reranker-deadline-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'cache.json'),modelKey='a'.repeat(64),rerank=async(q,docs)=>docs.map(()=>.5);
 const cache=await createRerankerCache({file,modelKey,rerank});await cache.rerank('a',['b']);await cache.flush();
 const original=await readFile(file);await cache.rerank('a',['c']);
 const controller=new AbortController();controller.abort(Error('stop cache'));
 await assert.rejects(cache.flush({signal:controller.signal}),/stop cache/);
 await assert.rejects(cache.flush({deadline:performance.now()-1}),/deadline exceeded/);
 assert.deepEqual(await readFile(file),original);
 await assert.rejects(createRerankerCache({file,modelKey,rerank,signal:controller.signal}),/stop cache/);
 await cache.flush();assert.equal(JSON.parse(await readFile(file,'utf8')).entries.length,2);
});

test('same cache can reuse valid logits across stages with independent evaluators and abort signals',async t=>{
 const root=await mkdtemp(join(tmpdir(),'reranker-stage-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const file=join(root,'cache.json'),modelKey='a'.repeat(64),early=new AbortController(),later=new AbortController();let calls=0;
 const cache=await createRerankerCache({file,modelKey,signal:early.signal,rerank:async(q,docs)=>{early.signal.throwIfAborted();calls++;return docs.map(()=>1.25)}});
 assert.deepEqual(await cache.rerank('q',['old']),[1.25]);await cache.flush();
 early.abort();
 assert.deepEqual(await cache.rerank('q',['old','new'],{signal:later.signal,rerank:async(q,docs)=>{later.signal.throwIfAborted();calls++;assert.deepEqual(docs,['new']);return [2.75]}}),[1.25,2.75]);
 assert.equal(calls,2);await cache.flush();const persisted=await readFile(file);
 const abort=new AbortController();
 await assert.rejects(cache.rerank('q',['never'],{signal:abort.signal,rerank:async()=>{abort.abort();return [9]}}),{name:'AbortError'});
 await cache.flush();assert.deepEqual(await readFile(file),persisted);
});
