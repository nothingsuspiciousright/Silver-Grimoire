import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {rerankDense,rerankIntuition,rerankSynergy} from '../lib/semantic-reranker.js';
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

function intuitionFixture(){
 const records=new Map(Array.from({length:32},(_,i)=>['r'+i,{text:'record '+i}]));
 const ranked=[...records].map(([id,f],i)=>({id,digest:sha(f.text),similarity:i===0?.88:i===1?.86:.74-i*.001}));
 return {records,result:{query:'current cue',ranked,hits:ranked.slice(0,2).map((h,i)=>({...h,rank:i+1,score:9-i*.7}))}};
}
test('Intuition stops on strong E5/BGE agreement and preserves the second high-contrast E5 hit',async()=>{
 const {records,result}=intuitionFixture(),calls=[];
 const out=await rerankIntuition(result,records,{rerank:async(q,docs)=>{calls.push(...docs);return docs.map(d=>d==='record 0'?-2:-11)}});
 assert.equal(out.intuition.stage,'narrow');assert.equal(calls.length,8);
 assert.equal(out.hits[0].id,'r0');assert(out.hits.some(h=>h.id==='r1'));
 assert.deepEqual(out.intuition.preserved,['r1']);
 assert.equal(denseHit({dense:out},result.query,'r1','record 1').view,'fact');
});
test('Intuition widens when engines disagree, does not repeat evaluations, and keeps both E5 reserves',async()=>{
 const {records,result}=intuitionFixture(),calls=[];
 const out=await rerankIntuition(result,records,{rerank:async(q,docs)=>{calls.push(...docs);return docs.map(d=>{const i=Number(d.split(' ')[1]);return i>=12&&i<20?-2:-12})}});
 assert.equal(out.intuition.stage,'wide');assert.equal(calls.length,24);assert.equal(new Set(calls).size,24);
 assert.equal(out.hits.length,8);assert(out.hits.some(h=>h.id==='r0'));assert(out.hits.some(h=>h.id==='r1'));assert.deepEqual(out.intuition.preserved,['r0','r1']);
 assert(out.hits.some(h=>h.id==='r12'));
});
test('Intuition cannot preserve a stale document or force a flat weak E5 admission',async()=>{
 const {records,result}=intuitionFixture();records.get('r0').text='changed';result.hits=result.hits.slice(0,1);
 const out=await rerankIntuition(result,records,{rerank:async(q,docs)=>docs.map(()=>-10)});
 assert.equal(out.hits.length,0);
});

test('Synergy preserves every admitted cross hit and adds E5 only outside the foreground reservation',async()=>{
 const {records,result}=intuitionFixture();
 const rerank=async(q,docs)=>docs.map(d=>{const i=Number(d.split(' ')[1]);return i>=12&&i<20?-2:-12});
 const baseline=await rerankDense(result,records,{rerank,limit:24});
 const out=await rerankSynergy(result,records,{rerank,limit:24});
 assert.equal(baseline.hits.length,8);
 assert.deepEqual(out.hits.slice(0,8),baseline.hits);
 assert.equal(out.hits.length,10);
 assert.deepEqual(out.synergy.additionalE5,['r0','r1']);
 assert.deepEqual(out.hits.slice(8).map(h=>h.rank),[9,10]);
 assert.equal(new Set(out.hits.map(h=>h.id)).size,10);
 records.get('r0').text='changed';
 const stale=await rerankSynergy(result,records,{rerank,limit:24});
 assert(!stale.hits.some(h=>h.id==='r0'));
});

test('crowded public event templates diversify BGE candidates within the same limit, not storage',async()=>{
 const records=new Map(Array.from({length:80},(_,i)=>['r'+i,{kind:'genesis',category:'event',scope:'current',text:'The clerk inspects the cargo. Entry '+i}]));
 records.set('target',{kind:'genesis',category:'event',scope:'current',text:'The council moved the exhibition.'});
 records.set('hidden',{kind:'genesis',category:'event',scope:'current',hidden:true,knows:['A'],text:'The clerk inspects the cargo. Entry 300'});
 records.set('stale',{kind:'genesis',category:'event',scope:'current',text:'Changed source.'});
 const ranked=[...records].map(([id,f],i)=>({id,digest:sha(id==='stale'?'old':f.text),similarity:.8-i*.001}));
 const query='Why was the show relocated?',before=structuredClone([...records]),calls=[];
 const run=(query,score)=>rerankDense({query,ranked,hits:[]},records,{limit:24,rerank:async(q,docs)=>{calls.push(...docs);return docs.map(d=>d===records.get('target').text?score:-11)}});
 const strong=await run(query,-4);
 assert.equal(strong.crossEvaluated,4);
 assert.equal(strong.hits[0].id,'target');
 assert(calls.includes(records.get('hidden').text));
 assert(!calls.includes(records.get('stale').text));
 assert.deepEqual([...records],before);
 calls.length=0;
 const weak=await run(query,-10);
 assert.equal(weak.hits.length,0,'weak contrast cannot admit a candidate from beyond the original window');
 const numbered=await run('Entry 40',-4);
 assert.equal(numbered.crossEvaluated,24);
 assert(!numbered.crossRanked.some(h=>h.id==='target'),'numeric cues retain the ordinary shortlist');
});
