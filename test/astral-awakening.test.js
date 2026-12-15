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
