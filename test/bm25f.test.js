import test from 'node:test';
import assert from 'node:assert/strict';
import {bm25Tokens,buildBm25Fields,validBm25Fields,rankBm25Fields,rankBm25Groups,bm25DocumentScores,bm25Bonus} from '../public/bm25f-core.js';
import {buildAstralVolume,validAstralVolume} from '../public/astral-index-core.js';
const docs=(xs)=>xs.map((body,i)=>({id:String(i),body,title:''}));
test('BM25F rewards rarity, normalizes length, saturates repeated terms and uses both fields',()=>{
 const rare=bm25DocumentScores(docs(['quartz lantern','lantern stone','lantern water','lantern fire']),'quartz lantern');
 assert(rare.get('0')>rare.get('1'));
 const lengths=bm25DocumentScores(docs(['quartz compass','quartz compass '+ 'filler '.repeat(90)]),'quartz compass');
 assert(lengths.get('0')>lengths.get('1'));
 const tf=bm25DocumentScores(docs(['quartz','quartz quartz','quartz quartz quartz','quartz quartz quartz quartz']),'quartz');
 assert(tf.get('1')>tf.get('0'));assert(tf.get('3')-tf.get('2')<tf.get('1')-tf.get('0'));
 const field=bm25DocumentScores([{id:'a',body:'stone',title:'quartz'},{id:'b',body:'stone',title:'water'}],'quartz');assert(field.get('a')>0);assert.equal(field.get('b'),0);
 assert.equal(bm25Bonus(0),0);assert(bm25Bonus(100)<3);
});
test('global document frequencies span independently rebuilt volumes and old schemas are rejected',()=>{
 const a=buildBm25Fields([{body:'quartz lantern'}]),b=buildBm25Fields([{body:'lantern fire'}]);
 const merged=rankBm25Fields([{id:'a',index:a},{id:'b',index:b}],bm25Tokens('quartz lantern'));
 assert(merged.get('a').get(0)>merged.get('b').get(0));
 assert(validBm25Fields(a,1));assert(!validBm25Fields(a,2));
 const index=buildAstralVolume('quartz compass');assert(validAstralVolume(index,14));assert(!validAstralVolume({...index,schema:1},14));
});
test('prototype-like terms and bilingual normalization are safe',()=>{
 const index=buildBm25Fields([{body:'constructor __proto__ Ёлка'}]);const scores=rankBm25Fields([{id:'a',index:JSON.parse(JSON.stringify(index))}],bm25Tokens('constructor елка'));
 assert(scores.get('a').get(0)>0);assert.deepEqual(bm25Tokens('Ёлка елка'),['елка','елка']);
});

test('query-only transient postings retain exact full-corpus BM25F scores',()=>{
 const documents=docs(['quartz compass quartz','quartz ordinary stone','ordinary stone and weather']);
 const terms=bm25Tokens('quartz compass');
 const full=rankBm25Fields([{id:'a',index:buildBm25Fields(documents)}],terms).get('a');
 const sparse=buildBm25Fields(documents,new Set(terms));
 assert.equal(Object.hasOwn(sparse.postings.body,'ordinary'),false);
 assert.deepEqual(sparse.lengths,buildBm25Fields(documents).lengths);
 assert.deepEqual(rankBm25Fields([{id:'a',index:sparse}],terms).get('a'),full);
});

test('BM25F alternatives compete rather than inflate repeated synonym matches',()=>{
 const entries=[{id:'a',index:buildBm25Fields([{body:'lantern lamp'},{body:'lantern candle'}])}];
 const a=rankBm25Fields(entries,['lantern']).get('a');
 const b=rankBm25Fields(entries,['lamp']).get('a');
 const grouped=rankBm25Groups(entries,[new Map([['lantern',1],['lamp',.6]])]).get('a');
 assert.equal(grouped.get(0),Math.max(a.get(0),b.get(0)*.6));assert.equal(grouped.get(1),a.get(1));
});
