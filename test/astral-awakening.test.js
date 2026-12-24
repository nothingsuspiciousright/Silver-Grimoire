import test from 'node:test';
import assert from 'node:assert/strict';
import {awaken} from '../lib/astral-awakening.js';
test('Awakening skips disabled, paused, assistant and utility compilation',async()=>{
 const memory={mode:'chronicle',stableConfig:{living:true},facts:[{id:'one'}]};
 const embed=async()=>{throw Error('must not call')};
 for(const [input,enabled] of [[{memory},false],[{memory:{...memory,memoryPaused:true}},true],[{memory,assistantOnly:true},true],[{memory,utilityMode:'continue'},true]]){
  const out=await awaken(input,{enabled,embed});assert.equal(out.status,'inactive');assert.equal(out.input,input);
 }
});
test('Awakening failure retains the exact original compilation input',async()=>{
 const input={memory:{mode:'chronicle',stableConfig:{living:true},facts:[{id:'one'}]},rows:null,draft:'test'};
 const out=await awaken(input,{enabled:true,embed:async()=>{throw Error('offline')}});
 assert.equal(out.status,'fallback');assert.equal(out.input,input);
});

test('Awakening reuses verified passage cache across compilations and keeps E5 when BGE fails',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'awakening-test-'));
 try{
  const text='The silver compass rests in a cabinet.';
  const row={is_user:true,mes:text,_memoryRef:{id:'r',hash:'h'}};
  const memory={mode:'chronicle',stableConfig:{living:true},facts:[{id:'a',kind:'genesis',scope:'current',category:'world',text,quote:text,source:row._memoryRef,hidden:false,knows:[]}]};
  const input={memory,rows:[row],draft:'A navigation instrument.',semanticStory:'a'.repeat(32),linguistic:{anchors:[]}};
  const before=JSON.stringify(input),calls=[];
  const options={enabled:true,cacheDir:dir,identifyE5:async()=>'1'.repeat(64),identifyBGE:async()=>'2'.repeat(64),bge:true,embed:async xs=>{calls.push(...xs);return xs.map(()=>[1,...Array(383).fill(0)])},rerank:async()=>{throw Error('BGE offline')}};
  const first=await awaken(input,options);assert.equal(first.status,'local-e5');assert.equal(first.rerankState,'fallback');
  assert.equal(first.indexed,1);assert.equal(first.input.linguistic.dense.hits[0].id,'a');assert.equal(first.passages.misses,1);
  assert.equal(first.version,1);assert.equal(first.rerankReason,'evaluation-failed');assert.equal(first.ranking.items[0].id,'a');assert.equal(first.ranking.items[0].e5Rank,1);assert.equal(first.ranking.items[0].admitted,true);assert.equal(first.ranking.items[0].bgeScore,null);assert(!JSON.stringify(first.ranking).includes(text));
  calls.length=0;
  const second=await awaken(input,options);assert.equal(second.status,'local-e5');assert.equal(second.passages.hits,1);assert.equal(second.passages.misses,0);
  assert(!calls.some(s=>s.startsWith('passage: ')));assert.equal(JSON.stringify(input),before);
  const stale=await awaken({...input,rows:[{...row,_memoryRef:{id:'r',hash:'changed'}}]},options);
  assert.equal(stale.indexed,0);assert.equal(stale.hits,0);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('optional source refinement uses exact original evidence, caches it independently and preserves ordinary E5 on failure',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'awakening-source-'));
 try{
  const quote='The groundskeeper handed the brass latch key to the visitor by the oak door.';
  const text='The visitor obtained authorized access.';
  const ordinary='The brass lock hangs on the garden gate.';
  const rows=[{mes:'<ru>'+quote+'</ru><en>unsupported secret</en>',_memoryRef:{id:'r',hash:'h'}},{mes:ordinary,_memoryRef:{id:'r2',hash:'h2'}}];
  const fact={id:'a',kind:'genesis',scope:'current',category:'event',text,quote,source:rows[0]._memoryRef,hidden:true,knows:['Avery']};
  const other={...fact,id:'b',text:ordinary,quote:ordinary,source:rows[1]._memoryRef,hidden:false,knows:[]};
  const state={mode:'chronicle',stableConfig:{living:true},facts:[fact,other,{...fact,id:'stale',source:{id:'r',hash:'changed'}},{...fact,id:'recap',quote:'unsupported secret'}]};
  const input={memory:state,rows,draft:'Who received the brass latch key?',semanticStory:'b'.repeat(32)};
  const before=JSON.stringify(input),calls=[];
  const v=(i)=>Array.from({length:384},(_,j)=>i===j?1:0);
  let fail=true;
  const embed=async xs=>xs.map(s=>{calls.push(s);if(s==='passage: '+quote&&fail)throw Error('source worker offline');return s==='passage: '+text?v(1):v(0)});
  const options={enabled:true,bge:false,cacheDir:dir,identifyE5:async()=>'2'.repeat(64),embed};
  const fallback=await awaken(input,options);
  assert.equal(fallback.status,'local-e5');
  assert.equal(fallback.sourceState,'fallback');
  assert(fallback.input.linguistic.dense.hits.some(h=>h.id==='b'));
  assert(!fallback.input.linguistic.dense.hits.some(h=>h.id==='a'));
  fail=false;calls.length=0;
  const first=await awaken(input,options);
  assert.equal(first.sourceState,'complete');
  assert(first.input.linguistic.dense.hits.some(h=>h.id==='a'&&h.view==='source'));
  assert(first.input.linguistic.dense.hits.some(h=>h.id==='b'));
  assert(!first.input.linguistic.dense.hits.some(h=>h.id==='stale'||h.id==='recap'));
  assert(!calls.some(s=>s.includes('unsupported secret')));
  assert(!calls.includes('passage: '+text),'fact vectors reused');
  assert(!JSON.stringify(first.ranking).includes(quote));
  calls.length=0;
  const warm=await awaken(input,options);
  assert.equal(warm.sourceState,'complete');assert.equal(warm.sourcePassages.misses,0);
  assert(!calls.some(s=>s.startsWith('passage: ')));
  const stale=await awaken({...input,rows:[{...rows[0],_memoryRef:{id:'r',hash:'new'}},rows[1]]},options);
  assert(!stale.input.linguistic.dense.hits.some(h=>h.id==='a'));
  assert.equal(JSON.stringify(input),before);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('source refinement retains BGE admissions and independent source rank in the shared reservation',async()=>{
 const text='The visitor obtained authorized access.',quote='Avery received the bronze key at the door.';
 const distractors=['The bronze key was polished.','The bronze key was displayed.','The bronze key was inventoried.','The bronze key was photographed.'];
 const rows=[quote,...distractors].map((mes,i)=>({mes,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const facts=rows.map((row,i)=>({id:'f'+i,kind:'genesis',scope:'current',category:'event',text:i===0?text:row.mes,quote:row.mes,source:row._memoryRef}));
 const input={memory:{mode:'chronicle',stableConfig:{living:true},facts},rows,draft:'Who received the bronze key?'};
 const vectors=xs=>xs.map(s=>Array.from({length:384},(_,i)=>i===(s==='passage: '+text?1:0)?1:0));
 const result=await awaken(input,{enabled:true,bge:true,embed:async xs=>vectors(xs),rerank:async(q,docs)=>docs.map(d=>d===distractors[0]?10:-10)});
 assert.equal(result.rerankState,'synergy');assert.equal(result.sourceState,'complete');
 const hits=result.input.linguistic.dense.hits;
 assert(hits.some(h=>h.id==='f1'&&h.view==='cross'&&h.rank===1));
 assert(hits.some(h=>h.id==='f0'&&h.view==='source'&&h.rank>=1&&h.rank<=8));
});

test('interrupted source indexing checkpoints completed passage batches without rebuilding ordinary facts',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'awakening-source-checkpoint-'));
 try{
  const rows=Array.from({length:9},(_,i)=>({mes:'A messenger brought a sealed envelope marked '+i+'.',_memoryRef:{id:'r'+i,hash:'h'+i}}));
  const facts=rows.map((row,i)=>({id:'f'+i,kind:'genesis',scope:'current',category:'event',text:'A letter arrived on day '+i+'.',quote:row.mes,source:row._memoryRef}));
  const input={rows,memory:{mode:'chronicle',stableConfig:{living:true},facts},draft:'Where is the sealed envelope?',semanticStory:'c'.repeat(32)};
  let interrupt=true;const calls=[];
  const embed=async xs=>{calls.push(...xs);if(interrupt&&xs.includes('passage: '+rows[4].mes))throw Error('interrupted source batch');return xs.map(()=>[1,...Array(383).fill(0)])};
  const options={enabled:true,bge:false,cacheDir:dir,identifyE5:async()=>'3'.repeat(64),embed};
  const first=await awaken(input,options);
  assert.equal(first.status,'local-e5');assert.equal(first.sourceState,'fallback');assert.equal(first.sourcePassages.entries,4);
  interrupt=false;calls.length=0;
  const next=await awaken(input,options);
  assert.equal(next.sourceState,'complete');assert.equal(next.sourcePassages.hits,4);
  assert.equal(next.sourcePassages.misses,5);assert.equal(next.passages.misses,0);
  assert(!calls.includes('passage: '+rows[0].mes));assert(calls.includes('passage: '+rows[8].mes));
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('adaptive BGE widens only after a completed narrow result, memoizes pairs and never vetoes it',async()=>{
 const rows=Array.from({length:50},(_,i)=>({mes:'The sealed parcel number '+String(i).padStart(2,'0')+' arrived.',_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const facts=rows.map((r,i)=>({id:'f'+String(i).padStart(2,'0'),kind:'genesis',category:'event',scope:'current',text:r.mes,quote:r.mes,source:r._memoryRef}));
 const input={memory:{mode:'chronicle',stableConfig:{living:true},facts},rows,draft:'Which sealed parcel arrived?'};
 const allEqual=async xs=>xs.map(()=>[1,...Array(383).fill(0)]);
 const evaluated=[],rerank=async(q,docs)=>docs.map(d=>{evaluated.push(d);return d.includes('number 30 ')?15:d.includes('number 00 ')?10:-10});
 const complete=await awaken(input,{enabled:true,bge:true,embed:allEqual,rerank});
 assert.equal(complete.rerankState,'synergy');assert.equal(complete.wideningState,'complete');assert.equal(complete.wideAdded,1);
 const hits=complete.input.linguistic.dense.hits;
 assert(hits.some(h=>h.id==='f00'&&h.crossScore===10&&!h.wide));
 assert(hits.some(h=>h.id==='f30'&&h.crossScore===15&&h.wide===true));
 assert.equal(evaluated.length,48);assert.equal(new Set(evaluated).size,48);
 evaluated.length=0;
 const interrupted=await awaken(input,{enabled:true,bge:true,embed:allEqual,rerank:async(q,docs)=>{if(docs.some(d=>d.includes('number 24 ')))throw Error('Wide stage interrupted');return rerank(q,docs)}});
 assert.equal(interrupted.rerankState,'synergy');assert.equal(interrupted.wideningState,'fallback');assert.equal(interrupted.wideAdded,0);
 assert(interrupted.input.linguistic.dense.hits.some(h=>h.id==='f00'&&h.crossScore===10));
 assert.equal(evaluated.length,24);
 const v=(i)=>Array.from({length:384},(_,j)=>i===j?1:0),agreeEmbed=async xs=>xs.map(s=>s.includes('passage:')&&!s.includes('number 00 ')?v(1):v(0));
 evaluated.length=0;
 const agreement=await awaken(input,{enabled:true,bge:true,embed:agreeEmbed,rerank});
 assert.equal(agreement.rerankState,'synergy');assert.equal(agreement.wideningState,'agreement');assert.equal(evaluated.length,24);
 evaluated.length=0;
 const absent=await awaken(input,{enabled:true,bge:true,embed:async xs=>xs.map(s=>s.startsWith('passage:')?v(1):v(0)),rerank});
 assert.equal(absent.rerankState,'synergy');assert.equal(absent.wideningState,'no-e5-admissions');assert.equal(evaluated.length,24);

});

test('compound cue uses named interrogative topics rather than conjunctions, and never grants new candidates',async()=>{
 const {compoundQuestionCue}=await import('../lib/astral-awakening.js');
 const {preserveAgreedRanks}=await import('../lib/semantic-reranker.js');
 const entities=[{id:'a',en:'Tess',ru:'Тесс'},{id:'b',en:'Niko',ru:'Нико'}];
 assert(compoundQuestionCue('Что Тесс предположила и что реально произошло?',entities));
 assert(compoundQuestionCue('Did Niko know, and what actually happened?',entities));
 assert(!compoundQuestionCue('Who bought the lunar palace, and what was its price?',entities));
 assert(!compoundQuestionCue('Tess walked and looked at the sky.',entities));
 assert(!compoundQuestionCue('What did Niko say?',entities));
 const a={id:'a',digest:'hash',rank:5,score:8,foreground:true},stale={id:'b',digest:'new',rank:4,foreground:true};
 const out=preserveAgreedRanks([a,stale],[{id:'a',digest:'hash',rank:2},{id:'b',digest:'old',rank:1},{id:'c',digest:'else',rank:1}]);
 assert.equal(out.promoted,1);assert.deepEqual(out.hits,[{...a,rank:2},stale]);
 assert.equal(a.rank,5);
});
