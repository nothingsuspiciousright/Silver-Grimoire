import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {normalizeEmbedding,rankDense,denseHit,prepareDense,buildDenseIndex} from '../lib/semantic-resonance.js';
import {recallRank} from '../lib/stable-memory.js';
import {sceneRankHistory} from '../lib/astral-relevance.js';
const vector=(a,b=0)=>[a,b,...Array(382).fill(0)];
const sha=s=>createHash('sha256').update(s).digest('hex');
test('dense hints require exact query and unchanged record, and enter relevance without lexical overlap',async()=>{
 const text='An ivory compass was stored inside the cabinet.',q='Ориентир для путешествия';
 const docs=[{id:'a',digest:sha(text),vectors:[normalizeEmbedding(vector(1))]},{id:'b',digest:sha('unrelated'),vectors:[normalizeEmbedding(vector(0,1))]}];
 const dense=await prepareDense(q,docs,{embed:async inputs=>inputs.map(()=>vector(1))});
 assert.equal(dense.ranked[0].id,'a');assert.equal(dense.hits.length,1);
 assert.equal(denseHit({dense},q,'a',text).rank,1);
 assert.equal(denseHit({dense},q+'!', 'a',text),null);
 assert.equal(denseHit({dense},q,'a',text+' changed'),null);
 const hits=recallRank(q,[{id:'a',title:'',text}],[],{dense});
 assert.equal(hits[0].dense.rank,1);
 const relevance=sceneRankHistory([{id:'a',f:{text},index:0}],new Map(hits.map(x=>[x.volume,x])),new Map(),[],{query:q});
 assert.equal(relevance.records[0].sceneEligible,true);
 assert.equal(recallRank(q,[{id:'a',title:'',text}],[],null).some(x=>x.dense),false);
});
test('dense vectors reject malformed inputs and unrelated results',()=>{
 assert.throws(()=>normalizeEmbedding([1,2]),/384/);
 assert.throws(()=>normalizeEmbedding(vector(0)),/norm/);
 assert.equal(rankDense(vector(1),[{id:'x',digest:'x',vectors:[normalizeEmbedding(vector(0,1))]}]).hits.length,0);
});
test('dense indexing requires matching evidence and never mutates source state',async()=>{
 const text='The silver compass was stored away.',row={mes:text,is_user:false,_memoryRef:{id:'r',hash:'h'}};
 const f={id:'f',kind:'genesis',scope:'current',category:'object',text,quote:text,source:row._memoryRef};
 const state={facts:[f,{...f,id:'stale',source:{id:'r',hash:'wrong'}}]};
 const before=JSON.stringify(state);const inputs=[];
 const docs=await buildDenseIndex(state,[row],{embed:async xs=>{inputs.push(...xs);return xs.map(()=>vector(1))}});
 assert.deepEqual(docs.map(d=>d.id),['f']);assert.deepEqual(inputs,['passage: '+text]);assert.equal(JSON.stringify(state),before);
});
