import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {warmOriginalSemanticIndex,searchOriginalSemanticIndex} from '../lib/original-semantic-index.js';
import {originalArchiveDenseRows,emptyMemory} from '../lib/memory-core.js';
import {originalSemanticCards,originalDenseCueSupport,originalDensePassages,originalDenseNeedsDialogueExpansion} from '../lib/original-archive-recall.js';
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

test('bounded second pass considers distinct source rows only when the first pass has no admission',()=>withIndex(async cacheDir=>{
 const question='brass compass broken needle?',answer='The brass compass had a broken needle. The traveler put it down.';
 const text=[...Array.from({length:10},(_,i)=>'The traveler looked at ordinary historical equipment in a crowded harbor, exhibit number '+i+'.'),answer,'Someone folded a blanket.','The room was quiet.','The traveler waited.'];
 const records=text.map((mes,i)=>({mes:'<ru>'+mes+'</ru>',_memoryRef:{id:'d'+i,hash:sha(mes)}}));
 const s={...state,volumes:[{id:'diverse',title:'Early history',text:'# Chronicle\n\n- A visit [m1–m11].',source:records.slice(0,11).map(r=>r._memoryRef),from:1,to:11,approvedAt:'reviewed'}]};
 const cat=originalArchiveDenseRows(s,records);
 const em=async ts=>ts.map(t=>t.startsWith('query:')?vec(1):vec(t.includes(answer)?.84:.90));
 const runs=[];const rr=async(q,docs)=>{runs.push(docs);return docs.map(t=>t.includes(answer)?4:-5)};
 await warm(cacheDir,cat,{embed:em});
 const r=await searchOriginalSemanticIndex(cat,question,{...opts,cacheDir,embed:em,rerank:rr});
 assert.equal(r.hits.length,1);assert.equal(r.hits[0].admission,'diverse');assert.equal(r.hits[0].ref.id,'d10');
 assert.equal(r.widening.candidates,1);assert.equal(runs.length,2);assert(runs[0].every(x=>!x.includes(answer)));assert(runs[1][0].includes(answer));
 const p=compile({memory:s,rows:records,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500},draft:question,linguistic:{originalArchiveDense:r}});
 assert(p.trace.map((t,i)=>t.source.startsWith("memory:")?p.messages[i].content:"").join("\n").includes(answer));
 const project=h=>originalSemanticCards(s,[{v:s.volumes[0],start:0,end:11}],{rows:records,primary:question,sceneText:question,linguistic:{originalArchiveDense:h},measure:estimate});
 assert.equal(project(r).cards.length,1);
 const forged={...r,hits:[{...r.hits[0],crossGap:-1}]};
 assert.equal(project(forged).cards.length,0);
 // A normal confident first pass is kept as-is; no additional local BGE.
 let calls=0;const known=await searchOriginalSemanticIndex(cat,question,{...opts,cacheDir,embed:em,rerank:async(_,docs)=>{calls++;return docs.map((_,i)=>i===0?5:-8)}});
 assert(known.hits.length);assert.equal(calls,1);assert.equal(known.widening.state,'not-needed');
 // A timeout during optional expansion preserves the original empty result.
 const controller=new AbortController();let count=0;
 const interrupted=await searchOriginalSemanticIndex(cat,question,{...opts,cacheDir,embed:em,signal:controller.signal,rerank:async(_,docs)=>{if(++count===2){controller.abort();throw Error('aborted')}return docs.map(()=>-5)}});
 assert.equal(interrupted.hits.length,0);assert.equal(interrupted.widening.state,'deadline');
 const noTopic=await searchOriginalSemanticIndex(cat,'Warm soup and a quiet evening.',{...opts,cacheDir,embed:em,rerank:rr});
 assert.equal(noTopic.hits.length,0);assert.equal(noTopic.widening.candidates,0);
}));
test('long dialogue-led source gaps gain exact complete windows; existing vectors are retained and only missing windows embedded',()=>withIndex(async cacheDir=>{
 const clue='My former name was Lady Meriel of the North, and I served the old queen.';
 const long='— '+('The traveler spoke about the many years spent in the distant coastal settlement. The conversation turned to the history of the old kingdom. '.repeat(5))+clue+' '+('She continued describing the long journey through the lonely mountains. '.repeat(8));
 const text='The visitors gathered around the wooden table.\n\n'+long+'\n\nThe narrator described the quiet courtyard.';
 const source={ref:{id:'long-dialogue',hash:sha(text)},index:0,prose:text};
 const spans=originalDensePassages(source),old=spans.filter(x=>!x.dialogueContinuation),added=spans.filter(x=>x.dialogueContinuation);
 assert(originalDenseNeedsDialogueExpansion(source));assert(old.length>0&&added.length>0);
 assert(!old.some(x=>x.text.includes(clue)));assert(added.some(x=>x.text.includes(clue)));
 assert(spans.every(x=>x.text===text.slice(x.from,x.to)&&x.to-x.from<=620));
 assert.equal(spans.length,old.length+added.length);assert.deepEqual(spans.slice(0,old.length),old);
 const restricted={...source,prose:text.replace('The conversation turned','Privately, the conversation turned')};
 assert(!originalDensePassages(restricted).some(x=>x.dialogueContinuation));
 const loc=join(cacheDir,story+'-original-semantic-v1');await mkdir(loc,{recursive:true});
 const encoded=Buffer.from(Int8Array.from({length:384},(_,i)=>i===0?100:i===1?80:0).buffer).toString('base64');
 const oldRecord={key:JSON.stringify([source.ref.id,source.ref.hash]),complete:true,entries:old.map(x=>({from:x.from,to:x.to,digest:x.digest,vector:encoded}))};
 const oldRows=[oldRecord];await writeFile(join(loc,'0.json'),JSON.stringify({schema:1,modelKey,rows:oldRows,checksum:sha(JSON.stringify(oldRows))}));
 const cat={rows:[source],entities:[]};let calls=[];
 const em=async ts=>{calls.push(...ts);return ts.map(t=>t.startsWith('query:')?vec(1):vec(t.includes(clue)?.87:.81))};
 const done=await warm(cacheDir,cat,{embed:em});assert.equal(done.indexed,1);assert.equal(calls.length,added.length);assert.deepEqual(calls,added.map(x=>'passage: '+x.text));
 const disk=JSON.parse(await readFile(join(loc,'0.json'),'utf8')).rows[0];assert.equal(disk.dialogueVersion,1);assert(disk.complete);
 assert.deepEqual(disk.entries.slice(0,old.length),oldRecord.entries);
 const again=await warmOriginalSemanticIndex(cat,{...opts,cacheDir,embed:async()=>{throw Error('must not re-embed')}});assert.equal(again.added,0);assert.equal(again.indexed,1);
 const rr=async(q,ds)=>ds.map(d=>d.includes(clue)?4:-6);
 const hit=await searchOriginalSemanticIndex(cat,'What was the former name of the traveler?',{...opts,cacheDir,embed:em,rerank:rr});assert(hit.hits.some(h=>added.some(x=>x.digest===h.digest&&x.text.includes(clue))));
}));
test('newly indexed long dialogue window reaches actual compiler with uncertain attribution, exact source and no permission promotion',()=>withIndex(async cacheDir=>{
 const target='My former name was Lady Meriel of the North, and I served the old queen.';
 const text='The visitors gathered around the wooden table.\n\n— '+('The traveler spoke about many years spent in the distant coastal settlement. The conversation turned to the history of the old kingdom. '.repeat(5))+target+' '+('The traveler continued describing the long journey through the lonely mountains. '.repeat(7));
 const sourceRows=[text,...alternatives,'The visitors awaited a reply.','The room was quiet.','A traveler unfolded a blanket.'].map((mes,i)=>({mes:'<ru>'+mes+'</ru>',_memoryRef:{id:'ld'+i,hash:sha(mes)}}));
 const s={...state,volumes:[{id:'dialogue',title:'Early history',text:'# Narrative Chronicle\n\n- A visit [m1–m6].',source:sourceRows.slice(0,6).map(r=>r._memoryRef),from:1,to:6,approvedAt:'reviewed'}]};
 const cat=originalArchiveDenseRows(s,sourceRows),query='Who served the old queen as a magistrate?';
 const em=async ts=>ts.map(t=>t.startsWith('query:')?vec(1):vec(t.includes(target)?.87:.80)),rr=async(q,ds)=>ds.map(d=>d.includes(target)?5:-6);
 await warm(cacheDir,cat,{embed:em});
 const hit=await searchOriginalSemanticIndex(cat,query,{...opts,cacheDir,embed:em,rerank:rr});
 assert(hit.hits.some(h=>h.ref.id==='ld0'));
 const user={mes:query,is_user:true,_memoryRef:{id:'dialogue-user',hash:sha(query)}};
 for(const [rs,draft,mode] of [[sourceRows,query,'send'],[[...sourceRows,user],'','swipe']]){
  const p=compile({rows:rs,memory:s,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500},draft,generationType:mode,replacementPending:mode==='swipe',linguistic:{originalArchiveDense:hit}});
  const wire=p.trace.map((t,i)=>t.source.startsWith('memory:')?p.messages[i].content:'').join('\n');assert(!p.blocked);assert(wire.includes(target));assert(wire.includes('speaker is not inferred'));assert(wire.includes('no new character knowledge'));assert(p.budget.memoryBudget.delivered<=24000);
 }
}));
test('bounded dialogue-source corroboration recovers exact actor-linked passage only on explicit topical query',()=>withIndex(async cacheDir=>{
 const clue='My former title was Lady Meriel of the North, and I served the old queen at her court.';
 const long=(middle)=>'Ada North spoke to the visitors.\n\n— '+('The traveler recalled former duties at the old queen’s court and spoke about distant settlements. '.repeat(5))+middle+' '+('The speaker continued describing a long journey through the lonely mountains. '.repeat(7));
 const texts=[long(clue),long('The former court steward watched the arrival of the new musicians.'),long('The queen received ceremonial visitors in a different hall.'),...alternatives.slice(0,3),'A fresh scene.','The room was quiet.','The traveler waited.'];
 const rs=texts.map((mes,i)=>({mes:'<ru>'+mes+'</ru>',_memoryRef:{id:'dl'+i,hash:sha(mes)}}));
 const s={...state,entities:[{id:'ada',en:'Ada North',ru:'Ада Норт'}],volumes:[{id:'dlv',title:'Early history',text:'# Narrative Chronicle\n\n- A visit [m1–m6].',source:rs.slice(0,6).map(r=>r._memoryRef),from:1,to:6,approvedAt:'reviewed'}]};
 const cat=originalArchiveDenseRows(s,rs),query='What was Ada North’s former title at the old queen’s court?';
 const em=async ts=>ts.map(t=>t.startsWith('query:')?vec(1):vec(t.includes(clue)?.86:.84)),rr=async(_,ds)=>ds.map(d=>d.includes(clue)?-3.2:-8);
 assert(originalDenseCueSupport(query,cat.rows[0].prose,cat.entities).actor);
 await warm(cacheDir,cat,{embed:em});
 const hit=await searchOriginalSemanticIndex(cat,query,{...opts,cacheDir,embed:em,rerank:rr});
 assert.equal(hit.hits[0]?.admission,'dialogue-source',JSON.stringify(hit.widening));assert.equal(hit.hits[0]?.ref.id,'dl0');
 const args={memory:s,rows:rs,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500},draft:query,linguistic:{originalArchiveDense:hit}};
 const compiled=compile(args),mem=p=>p.trace.map((t,i)=>t.source.startsWith('memory:')?p.messages[i].content:'').join('\n');
 assert(mem(compiled).includes(clue));assert(mem(compiled).includes('speaker is not inferred'));assert(!compiled.blocked);
 const altered={...hit,hits:hit.hits.map(h=>({...h,contextDigest:'0'.repeat(64)}))};assert(!mem(compile({...args,linguistic:{originalArchiveDense:altered}})).includes(clue));
 const names=await searchOriginalSemanticIndex(cat,'Ada North.',{...opts,cacheDir,embed:em,rerank:rr});assert.equal(names.hits.length,0);
 const unrelated=await searchOriginalSemanticIndex(cat,'What music did Ada North play at dinner?',{...opts,cacheDir,embed:em,rerank:async(q,ds)=>ds.map(()=>-9)});assert.equal(unrelated.hits.length,0);
}));

test('cold original index is not searched or reranked; a verified shard still restores ordinary recall',()=>withIndex(async cacheDir=>{
 const {hasOriginalSemanticIndex}=await import('../lib/original-semantic-index.js');
 const dir=join(cacheDir,story+'-original-semantic-v1');
 assert.equal(await hasOriginalSemanticIndex({...opts,cacheDir}),false);
 await mkdir(dir,{recursive:true});await writeFile(join(dir,'0.json.tmp'),'partial');
 assert.equal(await hasOriginalSemanticIndex({...opts,cacheDir}),false);
 const a=await awaken({memory:state,rows,draft:q,semanticStory:story},{enabled:true,bge:true,cacheDir,identifyE5:async()=>modelKey,identifyBGE:async()=>modelKey,embed,rerank});
 assert.equal(a.originalDenseState,'no-index');assert.equal(a.originalDenseHits,0);
 await warm(cacheDir);assert.equal(await hasOriginalSemanticIndex({...opts,cacheDir}),true);
 const b=await awaken({memory:state,rows,draft:q,semanticStory:story},{enabled:true,bge:true,cacheDir,identifyE5:async()=>modelKey,identifyBGE:async()=>modelKey,embed,rerank});
 assert.equal(b.originalDenseState,'complete');assert.equal(b.originalDenseHits,1);
}));

test('two actual original-source lanes load their shared BGE cache at most once while keeping both results',()=>withIndex(async cacheDir=>{
 const {createRerankerCache}=await import('../lib/reranker-cache.js');
 const f={id:'known',kind:'genesis',scope:'current',category:'event',hidden:false,knows:[],source:rows[1]._memoryRef,text:alternatives[0],quote:alternatives[0]};
 const memory={...state,facts:[f]},cat=originalArchiveDenseRows(memory,rows);
 await warm(cacheDir,cat);
 const files=[],queryBatches=[],options={...opts,embed:async texts=>{if(texts.every(t=>t.startsWith('query: ')))queryBatches.push(JSON.stringify(texts));return embed(texts)},rerank:async(q,docs)=>docs.map(d=>d.includes('brass compass')||d.includes(alternatives[0])?4:-10),cacheDir,enabled:true,bge:true,identifyE5:async()=>modelKey,identifyBGE:async()=> 'c'.repeat(64),timeout:5000,createPairs:async o=>{files.push(o.file);return createRerankerCache(o)}};
 const a=await awaken({memory,rows,draft:'brass compass and canvas satchel',semanticStory:story,generationType:'send'},options);
 assert.equal(a.indexed,1);assert.equal(a.originalState,'complete');assert.equal(a.originalDenseState,'complete');assert(a.originalHits>0);assert(a.originalDenseHits>0);
 assert.equal(files.filter(x=>x.endsWith('-original-rerank.json')).length,1);assert.equal(files.filter(x=>x.endsWith(story+'-rerank.json')).length,1);
 assert(queryBatches.length>0);assert.equal(queryBatches.length,new Set(queryBatches).size,'all enabled original lanes share exact query batches within this compilation');
}));
