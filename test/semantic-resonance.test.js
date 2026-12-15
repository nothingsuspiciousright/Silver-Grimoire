import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {normalizeEmbedding,rankDense,denseHit,prepareDense,prepareDenseHarmony,contrastDense,buildDenseIndex,prepareDenseMapping,fuseEvidenceViews} from '../lib/semantic-resonance.js';
import {recallRank} from '../lib/stable-memory.js';
import {sceneRankHistory} from '../lib/astral-relevance.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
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

test('Harmony keeps a foreground result despite stronger unrelated scene cosine',async()=>{
 const text='An ivory compass',background='The silent hallway',a={id:'a',digest:sha(text),similarity:.76,rank:5,score:6},b={id:'b',digest:sha(background),similarity:.95,rank:1,score:9};
 const seen=[];
 const result=await prepareDenseHarmony('merged focus',[],{primary:'current cue',background:['old scene','old scene'],prepare:async q=>{seen.push(q);return {hits:q==='current cue'?[a]:[b,{...a,score:9}],ranked:q==='current cue'?[a]:[b,a]}}});
 assert.deepEqual(seen,['current cue','old scene']);
 assert.equal(result.hits.find(x=>x.id==='a').rank,5);
 assert.equal(result.hits.find(x=>x.id==='a').foreground,true);
 assert.equal(result.hits.find(x=>x.id==='b').score,4);
 assert.equal(denseHit({dense:result},'merged focus','a',text).foreground,true);
 assert.equal(denseHit({dense:result},'wrong focus','a',text),null);
});
test('Harmony first opportunity is bounded and never displaces mandatory text',()=>{
 const records=[{id:'old',index:0,line:'x'.repeat(12),score:5,denseForeground:true,denseRank:1},{id:'large',index:1,line:'y'.repeat(20),score:4,denseForeground:true,denseRank:2},{id:'noise',index:2,line:'z'.repeat(35),score:99}];
 const opts={protectedLines:['m'.repeat(70)],optionalRecords:records,render:(base,picked)=>[...base,...picked.map(x=>x.line)].join(''),measure:s=>s.length,target:100};
 const result=balanceLivingMemory(opts);
 assert.deepEqual(result.diagnostics.denseForegroundSelected,['old']);
 assert.equal(result.diagnostics.denseForegroundBudget,15);
 assert(result.content.startsWith('m'.repeat(70)));
 assert(result.content.includes('x'.repeat(12)));
 assert(result.content.length<=100);
 const full=balanceLivingMemory({...opts,protectedLines:['m'.repeat(110)]});
 assert.deepEqual(full.diagnostics.denseForegroundSelected,[]);
 assert.equal(full.diagnostics.protectedOverflow,10);
});

test('Precision abstains on flat semantic neighborhoods without losing ranking diagnostics',()=>{
 const result={query:'cue',ranked:Array.from({length:40},(_,i)=>({id:'r'+i,digest:'x',similarity:.8-i*.0001}))};
 const flat=contrastDense(result);assert.equal(flat.hits.length,0);assert.equal(flat.abstained,true);assert.deepEqual(flat.ranked,result.ranked);
 const separated={...result,ranked:result.ranked.map((r,i)=>i===0?{...r,similarity:.86}:r)};
 const precise=contrastDense(separated);assert.deepEqual(precise.hits.map(x=>x.id),['r0']);assert(precise.hits[0].contrast>.012);
});

test('Mapping admits a verified original quote even without fact-vector similarity',async()=>{
 const quote='A chill ran through her at the sound of the distant bell.';
 const text='The visitor associated the arrival with apprehension.';
 const row={mes:'<ru>'+quote+'</ru><en>unverified recap</en>',is_user:false,_memoryRef:{id:'r',hash:'h'}};
 const f={id:'f',kind:'genesis',scope:'current',category:'event',text,quote,source:row._memoryRef};
 const state={facts:[f,{...f,id:'stale',source:{id:'r',hash:'changed'}},{...f,id:'recap',quote:'unverified recap'}]};
 const before=JSON.stringify({state,row}),seen=[];
 const embed=async inputs=>inputs.map(s=>{seen.push(s);return s==='passage: '+text?vector(0,1):vector(1)});
 const docs=await buildDenseIndex(state,[row],{includeSources:true,embed});
 assert.equal(docs.length,2);assert.equal(docs[0].sourceVectors.length,1);assert.equal(docs[1].sourceVectors.length,0);
 assert(!seen.some(s=>s.includes('unverified recap')));
 const q='A fearful reaction to a noise',res=await prepareDenseMapping(q,docs.filter(d=>d.id==='f'),{embed});
 assert.equal(res.hits[0].view,'source');
 assert.equal(res.hits[0].id,'f');
 assert.equal(denseHit({dense:res},q,'f',text).view,'source');
 assert.equal(denseHit({dense:res},q,'f',quote),null);
 assert.equal(JSON.stringify({state,row}),before);
});
test('Mapping preserves fact admissions and caps extra source-only matches',()=>{
 const facts={query:'cue',hits:[{id:'a',rank:1,score:9,similarity:.9}],ranked:[]};
 const sources={ranked:['b','c','d','e','a'].map((id,i)=>({id,similarity:.9-i*.005}))};
 const res=fuseEvidenceViews(facts,sources);
 assert.deepEqual(res.hits.map(h=>h.id),['a','b','c','d']);
 assert.equal(res.hits[0].view,'both');
 assert.equal(res.sourceOnlyAdded,3);
 assert.equal(facts.hits[0].view,undefined);
});
