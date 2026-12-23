import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createScopedCompiler,isolatedTask} from '../lib/isolated-runtime.js';
import {tokenizedCompile} from '../lib/tokenized-compile.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {defaultPreset,estimate} from '../lib/spectrum-core.js';
import {providerBody} from '../lib/gateway/index.js';
import {narrativeFixture} from '../scripts/benchmark-narrative.mjs';

test('scoped compiler recycles on story, tokenizer, timeout, quota and errors',async()=>{
 let launches=0,closes=0;
 const client=createScopedCompiler({maxJobs:2,createClient:options=>{
  const generation=++launches;let closed=false;
  return {async request(op,data){assert(!closed);assert.equal(op,'compile');if(data.fail)throw Error('fixture error');return {generation,input:data,timeout:options.timeout,blocked:!!data.blocked}},close(){assert(!closed);closed=true;closes++}};
 }});
 const run=(scope,data={},timeout=1000)=>client.compile(data,{scope,timeout});
 try{
  assert.equal((await run('a',{draft:'one'})).generation,1);
  assert.equal((await run('a',{draft:'two'})).generation,1);
  assert.equal((await run('a')).generation,2);
  assert.equal((await run('b')).generation,3);
  assert.equal((await run('b',{tokenizerModel:'gemini'})).generation,4);
  assert.equal((await run('b',{tokenizerModel:'gemini'},2000)).generation,5);
  await assert.rejects(run('b',{tokenizerModel:'gemini',fail:true},2000),/fixture error/);
  assert.equal((await run('b',{tokenizerModel:'gemini'},2000)).generation,6);
  assert.equal((await run(null)).generation,7);
  assert.equal((await run('b',{blocked:true})).generation,8);
  assert.equal((await run('b')).generation,9);
 }finally{client.close()}
 assert.equal(closes,launches);
});
const config={protocol:'gemini',model:'gemini-test',params:{},geminiOptions:{},promptPostProcessing:'semi'};
const check=(a,b)=>{
 assert.deepEqual(a.messages,b.messages);
 assert.deepEqual(providerBody(config,a.messages,16000),providerBody(config,b.messages,16000));
 assert.deepEqual(a.trace,b.trace);assert.deepEqual(a.budget,b.budget);
 assert.deepEqual(a.warnings,b.warnings);assert.equal(a.blocked,b.blocked);
 assert.deepEqual(a.memory?.sourceIds,b.memory?.sourceIds);
 assert.deepEqual(a.memory?.evidence?.composer,b.memory?.evidence?.composer);
 assert.deepEqual(a.macroVariables,b.macroVariables);
 assert.deepEqual(a.globalVariableChanges,b.globalVariableChanges);
 assert.deepEqual(a.loreEffects,b.loreEffects);
};
for(const n of [1000,10000,30000])test('warm compiler matches fresh processes through edits and swipes: '+n,{timeout:180000},async t=>{
 const {rows,state}=await narrativeFixture(n,{progression:true});
 const input={rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000,regex:false},seed:'warm',macroNow:0,macroRandomSeed:'warm',promptPostProcessing:'semi'};
 const warm=createScopedCompiler(),scope='fixture',timeout=60000;
 const edited=[...rows];edited[119]={...rows[119],mes:'A different training scene.',_memoryRef:{...rows[119]._memoryRef,hash:'changed'}};
 const variants=[{...input,draft:'Professor Abraham Ronen. Ravenclaw points bell.'},{...input,draft:'Ada buys bread at the market.',generationType:'swipe'},{...input,rows:edited,draft:'Professor Abraham Ronen. Ravenclaw points bell.'}];
 let coldMs=0,warmMs=0;
 try{for(const variant of variants){
  let at=performance.now();const cold=await isolatedTask('compile',variant,{component:'compiler',timeout});coldMs+=performance.now()-at;
  at=performance.now();const reused=await warm.compile(variant,{scope,timeout});warmMs+=performance.now()-at;
  check(reused,cold);
 }}finally{warm.close()}
 t.diagnostic(JSON.stringify({messages:n,scenarios:variants.length,coldMs:Math.round(coldMs),warmMs:Math.round(warmMs),exactWireParity:true,providerCalls:0}));
});
test('warm tokenizer reuses exact counts but recompiles changed text',async t=>{
 const {rows,state}=await narrativeFixture(1000,{progression:true});
 let loads=0,counts=0;
 const make=()=>createLocalTokenizer({loader:async()=>{loads++;return {name:'fixture',approximate:true,count:s=>{counts++;return estimate(s)-6}}}});
 const engine=make();
 const input={rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000,regex:false},seed:'warm',macroNow:0,macroRandomSeed:'warm',tokenizerModel:'gemini-test',draft:'Ada buys bread at the market.'};
 try{
  await tokenizedCompile(input,{tokenizer:engine});
  const prior=counts,loadsBefore=loads;
  const warm=await tokenizedCompile(input,{tokenizer:engine}),warmCalls=counts-prior;
  assert.equal(loads,loadsBefore);
  const fresh=make(),at=counts;
  try{const cold=await tokenizedCompile(input,{tokenizer:fresh});check(warm,cold);assert(warmCalls<counts-at);t.diagnostic(JSON.stringify({warmCalls,coldCalls:counts-at}));}finally{fresh.close()}
  const changed={...input,draft:'A completely different scene.'},other=make();
  try{check(await tokenizedCompile(changed,{tokenizer:engine}),await tokenizedCompile(changed,{tokenizer:other}));}finally{other.close()}
 }finally{engine.close()}
});
