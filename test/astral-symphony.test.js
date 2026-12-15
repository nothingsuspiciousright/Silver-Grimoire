import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyMemory} from '../lib/memory-core.js';
import {defaultPreset} from '../lib/spectrum-core.js';
import {tokenizedCompile} from '../lib/tokenized-compile.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
const vector=(i=0)=>Array.from({length:384},(_,j)=>j===i?1:0);
const fixture=()=>{
 const rows=Array.from({length:8},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'f'+i,kind:'genesis',category:'event',scope:'current',text,quote:rows[i].mes,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[
  fact(0,'An ivory compass was stored in the cabinet.'),
  fact(1,'A scarlet vase stood beside the window.'),
  fact(2,'Restricted archive details remain confidential.',{hidden:true,knows:['Ada']}),
  fact(5,'The future key was placed in the courtyard.')
 ]};
 return {memory,rows,draft:'An instrument for navigation.',settings:{context:100000,output:8000},preset:defaultPreset(),seed:'symphony-fixed',semanticStory:'a'.repeat(32)};
};
const memoryText=result=>result.messages.filter((_,i)=>result.trace[i]?.source==='memory:verified').map(m=>m.content).join('\n');
const check=result=>{
 assert.equal(result.blocked,false,JSON.stringify(result.warnings));
 assert.equal(result.budget.memoryBudget.configured,24000);
 assert.equal(result.budget.memoryBudget.expansion,0);
 assert(result.budget.memoryBudget.delivered<=24000);
};
test('Symphony delivers verified semantic recall through the actual compiler; fallback preserves ordinary prompt',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'astral-symphony-'));
 try{
  const input=fixture(),before=structuredClone(input);
  const options={enabled:true,bge:false,cacheDir:dir,identifyE5:async()=>'a'.repeat(64),embed:async texts=>texts.map(t=>vector(t.startsWith('query: ')||t.includes('ivory compass')?0:1))};
  const cold=await tokenizedCompile(input,{awakeningOptions:options});
  check(cold);assert.equal(cold.memory.awakening.status,'local-e5');assert.equal(cold.memory.awakening.indexed,4);
  assert(memoryText(cold).includes('An ivory compass was stored in the cabinet.'));
  assert(memoryText(cold).includes('HIDDEN · KNOWS: Ada'));
  const warm=await tokenizedCompile(input,{awakeningOptions:options});
  check(warm);assert.equal(warm.memory.awakening.passages.misses,0);
  assert.deepEqual(warm.messages,cold.messages);
  const ordinary=await tokenizedCompile(input,{awakeningOptions:{enabled:false}});
  const offline=await tokenizedCompile(input,{awakeningOptions:{...options,identifyE5:async()=>{throw Error('offline')},embed:async()=>{throw Error('offline')}}});
  check(offline);assert.equal(offline.memory.awakening.status,'fallback');assert.deepEqual(offline.messages,ordinary.messages);
  const prefix=input.rows.slice(0,5),memory=inheritStableMemory(input.memory,prefix.map(r=>r._memoryRef));
  const branch=await tokenizedCompile({...input,semanticStory:'b'.repeat(32),rows:prefix,memory},{awakeningOptions:options});
  check(branch);assert.equal(branch.memory.awakening.indexed,3);
  assert(!branch.messages.some(m=>m.content.includes('The future key was placed in the courtyard.')));
  assert.deepEqual(input,before);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('Symphony checkpoints partially indexed vectors and resumes rather than losing all completed work',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'astral-symphony-resume-'));
 try{
  const input=fixture();
  input.memory.facts.push(...Array.from({length:4},(_,i)=>({...input.memory.facts[0],id:'extra'+i,text:'Independent assertion '+i})));
  let batches=0;
  const options={enabled:true,bge:false,cacheDir:dir,identifyE5:async()=>'a'.repeat(64),embed:async texts=>{
   if(texts[0].startsWith('passage: ')&&++batches===2)throw Error('interrupted indexing');
   return texts.map(()=>vector());
  }};
  const stopped=await tokenizedCompile(input,{awakeningOptions:options});
  check(stopped);assert.equal(stopped.memory.awakening.status,'fallback');
  const resumed=await tokenizedCompile(input,{awakeningOptions:{...options,embed:async texts=>texts.map(()=>vector())}});
  check(resumed);assert.equal(resumed.memory.awakening.status,'local-e5');
  assert(resumed.memory.awakening.passages.hits>=4);
  assert(resumed.memory.awakening.passages.misses>0);
 }finally{await rm(dir,{recursive:true,force:true})}
});
