import test from 'node:test';
import assert from 'node:assert/strict';
import {createQueryEmbeddingMemo} from '../lib/query-embedding-memo.js';
const vector=x=>[x,Math.sqrt(1-x*x),...Array(382).fill(0)];
test('only identical ordered query batches reuse exact vectors; a caller cannot mutate the memo',async()=>{
 const calls=[];const embed=async texts=>{calls.push([...texts]);return texts.map((_,i)=>vector(.8+i*.01))};
 const local=createQueryEmbeddingMemo(embed);
 const batch=['query: первое','query: второе'];const a=await local(batch);a[0][0]=42;
 const b=await local(batch);assert.deepEqual(b,[vector(.8),vector(.81)]);b[1][0]=42;assert.deepEqual(await local(batch),[vector(.8),vector(.81)]);assert.equal(calls.length,1);
 await local([...batch].reverse());await local(['query: первое']);assert.equal(calls.length,3,'batch shape and order remain independent');
 for(let i=0;i<2;i++){await local(['passage: one']);await local(['query: two','passage: one'])}
 assert.equal(calls.length,7,'passage or mixed batches must not be memoized');
 const other=createQueryEmbeddingMemo(embed);await other(batch);assert.equal(calls.length,8,'memo lifetime is strictly one request');
});
test('failed and aborted stages do not poison a later stage; cancellation still applies to memo hits',async()=>{
 const whole=new AbortController(),early=new AbortController(),later=new AbortController();let calls=0;
 const embed=async texts=>{calls++;if(calls===1)throw Error('offline');if(calls===2)early.abort();return texts.map(()=>vector(.9))};
 const memo=createQueryEmbeddingMemo(embed,{signal:whole.signal});
 await assert.rejects(memo(['query: same'],early.signal),/offline/);
 await assert.rejects(memo(['query: same'],early.signal),{name:'AbortError'});
 assert.deepEqual(await memo(['query: same'],later.signal),[vector(.9)]);assert.equal(calls,3);
 await assert.rejects(memo(['query: same'],early.signal),{name:'AbortError'});
 assert.deepEqual(await memo(['query: same'],later.signal),[vector(.9)]);assert.equal(calls,3);
 whole.abort();await assert.rejects(memo(['query: same'],later.signal),{name:'AbortError'});assert.equal(calls,3);
});
test('bounded memo evicts old batches and refuses malformed embeddings',async()=>{
 let calls=0;const memo=createQueryEmbeddingMemo(async xs=>{calls++;return xs.map(x=>x==='query: invalid'?[NaN]:vector(.9))},{limit:2});
 await memo(['query: one']);await memo(['query: two']);await memo(['query: three']);await memo(['query: one']);assert.equal(calls,4);
 await memo(['query: invalid']);await memo(['query: invalid']);assert.equal(calls,6);
});
