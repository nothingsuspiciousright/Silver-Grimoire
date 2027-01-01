import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalTokenizer,validatedCompilerCounts,compilerCountLimit} from '../lib/local-tokenizer.js';
import {createScopedCompiler} from '../lib/isolated-runtime.js';
import {defaultPreset} from '../lib/spectrum-core.js';

test('seeded numeric counts require the same loaded tokenizer family and exact UTF-16 identity',async()=>{
 let calls=0;const loader=async family=>({name:family,approximate:true,count:s=>{calls++;return s.charCodeAt(0)||0}});
 const a=createLocalTokenizer({loader}),b=createLocalTokenizer({loader});
 try{
  const x=await a.prepare('gemini-4-carbon');assert.equal(x.count('\ud800'),0xd800);assert.equal(x.count('\ufffd'),0xfffd);
  const original=a.snapshotCounts('gemini-4-carbon');assert.equal(original.length,2);assert.notEqual(original[0][0],original[1][0]);
  const y=await b.prepare('gemini-4-neon');b.seedCounts('gemini-4-neon',original);
  assert.equal(y.count('\ud800'),0xd800);assert.equal(y.count('\ufffd'),0xfffd);assert.equal(calls,2);
  await b.prepare('claude-opus');b.seedCounts('gemini-4-neon',original);assert.equal(b.snapshotCounts('claude-opus').length,0);
  assert.deepEqual(validatedCompilerCounts([['bad',1]]),[]);assert.deepEqual(validatedCompilerCounts([[original[0][0],-1]]),[]);
  assert.deepEqual(validatedCompilerCounts(Array(compilerCountLimit+1).fill(original[0])),[]);
 }finally{a.close();b.close()}
});

test('scoped cold compiler carries only bounded counts, clears on story/model switch, and never returns hashes',async()=>{
 const hash='1'.repeat(64),seed=[[hash,12]],seen=[];let closed=0;
 const c=createScopedCompiler({createClient:()=>({async request(op,data){seen.push(data.compilerCountSeed);return {messages:[],budget:{tokenizerStatus:'local'},compilerCountCache:seed}},close(){closed++;return true}})});
 const run=(model,countScope)=>c.compile({tokenizerModel:model},{scope:null,countScope});
 try{
  assert(!Object.hasOwn(await run('gemini-4-carbon','first'),'compilerCountCache'));
  await run('gemini-4-neon','first');await run('gemini-4-neon','second');await run('claude-opus','second');await run('claude-opus',null);
  assert.deepEqual(seen,[[],seed,[],[],undefined]);assert.equal(closed,5);
  await run('gemini-4-carbon','first');await c.close();await run('gemini-4-carbon','first');assert.deepEqual(seen.slice(-2),[[],[]]);
 }finally{await c.close()}
});

test('real cold compiler produces identical wire and budget after count reuse on changed and repeated text',async t=>{
 const cold=createScopedCompiler(),cache=createScopedCompiler();t.after(()=>Promise.all([cold.close(),cache.close()]));
 const input={rows:[{mes:'A garden and a red key.',name:'Ada'},{mes:'A sealed letter.',is_user:true}],preset:defaultPreset(),settings:{context:16000,output:4096,regex:false},tokenizerModel:'gemini-4-carbon',seed:'stable',skipOptionalAwakening:true};
 for(const draft of ['Find the letter.','Where is the red key?','Where is the red key?']){
  const a=await cold.compile({...input,draft},{scope:null}),b=await cache.compile({...input,draft},{scope:null,countScope:'one-story'});
  assert.equal(a.budget.tokenizerStatus,'local');assert.deepEqual(a.messages,b.messages);assert.deepEqual(a.trace,b.trace);assert.deepEqual(a.budget,b.budget);assert(!Object.hasOwn(b,'compilerCountCache'));
 }
});

test('cancelled cold job cannot publish new counts; fallback only receives previously completed counts',async()=>{
 const existing=[['a'.repeat(64),8]],newer=[['b'.repeat(64),10]],seen=[];let abort=null;
 const c=createScopedCompiler({createClient:()=>({async request(op,data){
  seen.push(data.compilerCountSeed);
  if(data.draft==='stop'){abort.abort(Error('Stop'));return {budget:{tokenizerStatus:'local'},compilerCountCache:newer}}
  if(data.draft==='timeout'&&!data.skipOptionalAwakening)throw Object.assign(Error('deadline'),{code:'ISOLATED_TIMEOUT'});
  return {budget:{tokenizerStatus:'local'},compilerCountCache:data.draft==='timeout'?newer:existing};
 },close(){return true}})});
 try{
  const args={scope:null,countScope:'story',semanticFallback:true};
  await c.compile({tokenizerModel:'gemini-4-carbon',draft:'first'},args);
  abort=new AbortController();await assert.rejects(c.compile({tokenizerModel:'gemini-4-carbon',draft:'stop'},{...args,signal:abort.signal}),/Stop/);
  const a=await c.compile({tokenizerModel:'gemini-4-carbon',draft:'timeout'},args);assert(!Object.hasOwn(a,'compilerCountCache'));
  await c.compile({tokenizerModel:'gemini-4-carbon',draft:'last'},args);
  assert.deepEqual(seen,[[],existing,existing,existing,newer]);
 }finally{await c.close()}
});

test('releasing an idle mobile compiler retires its process without losing the exact story count seed',async()=>{
 const seed=[['d'.repeat(64),17]],seen=[];let created=0,live=0,peak=0,closes=0;
 const c=createScopedCompiler({createClient:()=>{created++;live++;peak=Math.max(peak,live);let closed=false;return {
  async request(op,data){assert(!closed);seen.push(data.compilerCountSeed);return {budget:{tokenizerStatus:'local'},compilerCountCache:seed}},
  async close(){if(!closed){closed=true;live--;closes++}return true}
 }}});
 const run=story=>c.compile({tokenizerModel:'gemini-4-neon'},{scope:story,countScope:story});
 try{
  await run('one');assert.equal(live,1);assert.equal(await c.release(),true);assert.equal(live,0);
  await run('one');assert.equal(created,2);assert.equal(live,1);await c.release();
  await run('two');assert.deepEqual(seen,[[],seed,[]]);assert.equal(peak,1);assert.equal(closes,2);
 }finally{await c.close()}
});
test('failed idle retirement remains a fence for the next compiler',async()=>{
 let created=0,canExit=false;
 const c=createScopedCompiler({createClient:()=>{created++;return {
  async request(){return {budget:{tokenizerStatus:'local'}}},close(){return canExit}
 }}});
 const run=()=>c.compile({}, {scope:'one'});
 try{await run();assert.equal(await c.release(),false);await assert.rejects(run(),/has not exited/);assert.equal(created,1);
  canExit=true;await run();assert.equal(created,2);
 }finally{canExit=true;await c.close()}
});
