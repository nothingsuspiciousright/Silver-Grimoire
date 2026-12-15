import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {rerankDense} from '../lib/semantic-reranker.js';
import {denseHit} from '../lib/semantic-resonance.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
test('Cross encoder can recover a lower E5 candidate and accepts negative raw logits',async()=>{
 const records=new Map(Array.from({length:48},(_,i)=>['r'+i,{text:'record '+i}]));
 const ranked=[...records].map(([id,f],i)=>({id,digest:sha(f.text),similarity:.9-i*.005}));
 const result={query:'indirect cue',ranked,hits:[]};
 const out=await rerankDense(result,records,{rerank:async(q,docs)=>docs.map(d=>d==='record 40'?-2:-11)});
 assert.equal(out.crossEvaluated,48);
 assert.equal(out.hits.length,1);
 assert.equal(out.hits[0].id,'r40');
 assert.equal(out.hits[0].crossScore,-2);
 assert.equal(denseHit({dense:out},result.query,'r40','record 40').view,'cross');
 assert.equal(denseHit({dense:out},result.query,'r40','changed'),null);
 assert.equal(denseHit({dense:out},'different cue','r40','record 40'),null);
 assert.equal(result.hits.length,0);
});
test('Cross encoder abstains on flat logits and excludes changed records',async()=>{
 const records=new Map([['a',{text:'current'}],['b',{text:'valid'}],['c',{text:'valid other'}]]);
 const ranked=[{id:'a',digest:sha('stale'),similarity:.9},{id:'b',digest:sha('valid'),similarity:.8},{id:'c',digest:sha('valid other'),similarity:.79}];
 const result=await rerankDense({query:'cue',ranked,hits:[]},records,{rerank:async(q,docs)=>{assert.deepEqual(docs,['valid','valid other']);return [-10,-10]}});
 assert.equal(result.crossEvaluated,2);assert.equal(result.hits.length,0);
 await assert.rejects(rerankDense({query:'cue',ranked,hits:[]},records,{rerank:async()=>[NaN,0]}),/Invalid reranker scores/);
});
