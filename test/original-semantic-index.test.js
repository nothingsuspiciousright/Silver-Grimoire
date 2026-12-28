import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {warmOriginalSemanticIndex,searchOriginalSemanticIndex} from '../lib/original-semantic-index.js';
import {originalArchiveDenseRows,emptyMemory} from '../lib/memory-core.js';
import {originalSemanticCards,originalDenseCueSupport} from '../lib/original-archive-recall.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {createOriginalIndexBackground} from '../lib/original-index-background.js';
import {awaken} from '../lib/astral-awakening.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
const target='The brass compass rested inside a padded canvas satchel. The needle was cracked across its north end.';
const q='Магнитный навигационный прибор повреждён; нужно понять, куда идти.';
const alternatives=['The baker sold a basket of bread at the crowded market.','A musician tuned the wooden violin before rehearsal.','The gardener planted yellow roses beside a stone fountain.','The merchant counted a stack of gold coins at the counter.','The child watched a flock of birds from the window.'];
const rows=[target,...alternatives,'The visitors took their seats.','The room was quiet.','A traveler unfolded a blanket.'].map((text,i)=>({mes:'<ru>'+text+'</ru>',_memoryRef:{id:'m'+i,hash:sha(text)}}));
const v={id:'early',title:'Early history',text:'# Narrative Chronicle\n\n- The travelers visited town [m1–m6].',source:rows.slice(0,6).map(r=>r._memoryRef),from:1,to:6,approvedAt:'reviewed'};
const state={...emptyMemory(),mode:'chronicle',recent:3,budget:24000,sharedAllocatorEnabled:true,stableConfig:{living:true},volumes:[v]};
const catalog=originalArchiveDenseRows(state,rows),story='a'.repeat(32),modelKey='b'.repeat(64);
const vec=(x)=>[x,Math.sqrt(1-x*x),...Array(382).fill(0)];
const embed=async ts=>ts.map(s=>s.startsWith('query:')?vec(1):vec(s.includes('brass compass')?.86:.81));
const rerank=async (query,docs)=>docs.map(d=>d.includes('brass compass')?-4:-10);
const opts={story,modelKey,embed,rerank};
async function withIndex(fn){const cacheDir=await mkdtemp(join(tmpdir(),'original-test-'));try{return await fn(cacheDir)}finally{await rm(cacheDir,{recursive:true,force:true})}}
async function warm(cacheDir,cat=catalog,extra={}){for(let i=0;i<20;i++){const r=await warmOriginalSemanticIndex(cat,{...opts,cacheDir,...extra});if(r.state==='complete')return r}throw Error('not warm')}
test('independent passage index retrieves a paraphrase with no literal anchors, then compiler selects exact guarded text',()=>withIndex(async cacheDir=>{
 assert.equal(originalDenseCueSupport(q,target).topics,0);
 const done=await warm(cacheDir);assert.equal(done.rows,6);assert.equal(done.indexed,6);
 const hit=await searchOriginalSemanticIndex(catalog,q,{...opts,cacheDir});assert.equal(hit.hits.length,1);assert.equal(hit.hits[0].admission,'contrast');assert.equal(hit.hits[0].ref.id,'m0');
 const args={memory:state,rows,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500},draft:q,linguistic:{originalArchiveDense:hit}};
 const p=compile(args);assert.equal(p.memory.evidence.hand.denseOriginalSelected,1,JSON.stringify(p.memory.evidence.hand));
 const wire=p.trace.map((t,i)=>t.source.startsWith('memory:')?p.messages[i].content:'').join('\n');assert(wire.includes(target));assert.match(wire,/no new character knowledge/);assert(p.budget.memoryBudget.delivered<=24000);
 const bad={...hit,hits:[{...hit.hits[0],digest:'0'.repeat(64)}]};
 assert.equal(compile({...args,linguistic:{originalArchiveDense:bad}}).memory.evidence.hand.denseOriginalSelected,0);
 const privateMemory={...state,facts:[{kind:'genesis',hidden:true,scope:'current',source:rows[0]._memoryRef,knows:['Mira'],text:'A restricted detail.'}]};
 assert.equal(compile({...args,memory:privateMemory}).memory.evidence.hand.denseOriginalSelected,0);
 const cacheFolder=join(cacheDir,story+'-original-semantic-v1');
 const disk=(await Promise.all((await readdir(cacheFolder)).map(x=>readFile(join(cacheFolder,x),'utf8')))).join('');
 assert(!disk.includes('brass compass'));assert(!disk.includes('gardener'));
 const noEmb=await warmOriginalSemanticIndex(catalog,{...opts,cacheDir,embed:async()=>{throw Error('unexpected embed')}});assert.equal(noEmb.added,0);
 const wrong=await searchOriginalSemanticIndex(catalog,q,{...opts,cacheDir,modelKey:'c'.repeat(64)});assert.equal(wrong.hits.length,0);
 const quiet=await searchOriginalSemanticIndex(catalog,'Tea and warm soup.',{...opts,cacheDir,rerank:async(_,docs)=>docs.map(()=>-9)});assert.equal(quiet.hits.length,0);
}));
test('aborted warm slice preserves completed batches and cannot publish uncompleted vectors',()=>withIndex(async cacheDir=>{
 const first=await warmOriginalSemanticIndex(catalog,{...opts,cacheDir,limit:1});assert.equal(first.added,1);
 const controller=new AbortController();
 await assert.rejects(warmOriginalSemanticIndex(catalog,{...opts,cacheDir,signal:controller.signal,embed:async ts=>{controller.abort();return embed(ts)}}));
 const result=await warm(cacheDir);assert.equal(result.indexed,6);
 const deleted={...catalog,rows:catalog.rows.filter(r=>r.index!==0)};
 const hit=await searchOriginalSemanticIndex(deleted,q,{...opts,cacheDir});assert(!hit.hits.some(h=>h.ref.id==='m0'));
}));
test('warm queue pauses for foreground and discards replaced snapshots',async()=>{
 const started=[],signals=[];let resolve;
 const queue=createOriginalIndexBackground({idleMs:1,tickMs:1,run:async(data,signal)=>{started.push(data.revision);signals.push(signal);await new Promise(r=>resolve=r);return {state:'complete'}}});
 try{
  queue.enqueue({semanticStory:story,revision:1},1);await new Promise(r=>setTimeout(r,20));assert.deepEqual(started,[1]);
  queue.pause();assert(signals[0].aborted);queue.enqueue({semanticStory:story,revision:2},1);resolve();await queue.waitForIdle();assert.deepEqual(started,[1]);
  queue.resume();await new Promise(r=>setTimeout(r,20));assert.deepEqual(started,[1,2]);queue.clear();assert(signals[1].aborted);resolve();await queue.waitForIdle();
 }finally{queue.close()}
});
test('real Awakening/compiler pipeline feeds the same independent hit on send, prior-user swipe and NPC dot continuation',()=>withIndex(async cacheDir=>{
 await warm(cacheDir);
 const opt={...opts,cacheDir,enabled:true,bge:true,identifyE5:async()=>modelKey,identifyBGE:async()=> 'c'.repeat(64),timeout:5000};
 const user={mes:q,is_user:true,_memoryRef:{id:'user-cue',hash:sha(q)}};
 const npc={mes:'<ru>'+q+'</ru>',_memoryRef:{id:'npc-cue',hash:sha(q)}};
 for(const input of [
  {rows,draft:q,generationType:'send'},
  {rows:[...rows,user],draft:'',generationType:'swipe',replacementPending:true},
  {rows:[...rows,npc],draft:'.',generationType:'send'}
 ]){
  const a=await awaken({...input,memory:state,semanticStory:story},opt);
  assert.equal(a.originalDenseState,'complete',JSON.stringify(a));
  assert.equal(a.originalDenseHits,1);
  const p=compile({...a.input,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500}});
  assert.equal(p.memory.evidence.hand.denseOriginalSelected,1,JSON.stringify(p.memory.evidence.hand));
 }
}));
