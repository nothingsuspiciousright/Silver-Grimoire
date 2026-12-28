import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {originalArchiveRecall,rankOriginalArchivePool} from '../lib/original-archive-recall.js';
import {emptyMemory,originalArchivePool} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {awaken} from '../lib/astral-awakening.js';

const source='The brass compass rested inside a padded canvas satchel. The needle was cracked across its north end.';
const refs=Array.from({length:24},(_,i)=>({id:'m'+(i+1),hash:'h'+(i+1)}));
const row=(i,body)=>({mes:'<ru>'+body+'</ru>',_memoryRef:refs[i]});
const rows=refs.map((r,i)=>row(i,'An ordinary historical scene. The visitors walked through the courtyard.'));
rows[4]=row(4,source);
const v={id:'old',title:'Early history',text:'# Narrative Chronicle\n\n- The travelers spent a quiet afternoon in town [m5].',source:refs.slice(0,20),from:1,to:20,approvedAt:'reviewed'};
const accepted=[{v,start:0,end:20}];
const state={...emptyMemory(),mode:'chronicle',recent:3,budget:24000,sharedAllocatorEnabled:true,stableConfig:{living:true},worldPulseEnabled:false,volumes:[v]};
const primary='brass compass and canvas satchel';const sceneText='A traveler empties the luggage beside the station.';
const pull=(extra={},memory=state)=>originalArchiveRecall(memory,accepted,{rows,primary,sceneText,measure:estimate,...extra});

test('an unfocused recap cannot hide an exact independently matched original detail without a registered actor',()=>{
 const before=JSON.stringify({rows,state}),r=pull();
 assert(r.cards.length===1);const c=r.cards[0];assert(c.independentOriginal);
 assert(c.f.text.includes('brass compass'));assert(c.f.text.includes('cracked across'));
 assert.equal(c.f.hidden,true);assert.deepEqual(c.f.knows,[]);
 assert.equal(c.originalMessage,5);assert.deepEqual(c.sourceRanges,[[5,5]]);
 assert.equal(source.slice(...c.originalOffset),c.f.text);
 assert.deepEqual(c.originalSource,refs[4]);assert.match(c.line,/no new character knowledge/);
 assert.equal(JSON.stringify({rows,state}),before);
 for(const q of ['quiet afternoon','a cup of tea','Alice.','blue and green','a nice new bag']){
  assert.equal(pull({primary:q}).cards.length,0,q);
 }
});
test('bilingual lexical variants retrieve ordinary source detail without a recap citation',()=>{
 const r=pull({primary:'латунный компас и холщовая сумка'});
 assert(r.cards.some(c=>c.f.text.includes('brass compass')),JSON.stringify(r.diag));
});
test('original source lane is closed on selected hash, branch, protected audiences, markup, and recap-only content',()=>{
 for(const change of [
  {is_user:true},{is_hidden:true},{extra:{type:'narrator'}},{extra:{excludeFromContext:true}},
  {_memoryRef:{...refs[4],hash:'stale'}},{swipes:['wrong'],swipe_id:0},
  {mes:'<ru>[FLASHBACK: earlier timeline]\n'+source+'</ru>'},
  {mes:'<ru>Unrelated original.</ru><en>'+source+'</en>'},
  {mes:'<ru>'+source+'</ru><ru>'+source+'</ru>'}
 ]){
  const altered=rows.slice();altered[4]={...altered[4],...change};
  assert.equal(pull({rows:altered}).cards.length,0,JSON.stringify(change));
 }
 assert.equal(pull({current:rows.map((_,i)=>i!==4)}).cards.length,0);
 assert.equal(pull({segments:rows.map((_,i)=>i<10?0:1)}).cards.length,0);
 assert.equal(pull({}, {...state,facts:[{kind:'genesis',hidden:true,scope:'current',source:refs[4],knows:['Mira'],text:'An undisclosed object.'}]}).cards.length,0);
 const restricted={...v,text:v.text+'\n\n# Hidden Knowledge\n\n- HIDDEN [m5]: restricted details.'};
 assert.equal(originalArchiveRecall(state,[{v:restricted,start:0,end:20}],{rows,primary,sceneText,measure:estimate}).cards.length,0);
});
test('a same-source exact heading can retain its neighboring description, without stitching disconnected text',()=>{
 const altered=rows.slice();altered[4]=row(4,'THE HARBOR SIGNALS\n\nThe harbor signals use colored pennants. The set contains seven pennants and two banners.\n\nA later unrelated description.');
 const r=pull({rows:altered,primary:'harbor signals pennants'});
 assert(r.cards.some(c=>c.f.text.includes('seven pennants')));
 assert(r.cards.every(c=>!c.f.text.includes('later unrelated')));
});
test('actual compiler send and saved-user swipe use the new lane only in the experimental memory mode',()=>{
 const messages=rows.slice(),last={mes:primary,is_user:true,_memoryRef:{id:'reply',hash:'reply'}};
 const args={memory:state,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500}};
 const run=(rs,draft,generationType,memory=state)=>compile({...args,memory,rows:rs,draft,generationType,replacementPending:generationType==='swipe'});
 const wire=p=>p.trace.map((t,i)=>t.source.startsWith('memory:')?p.messages[i].content:'').join('\n');
 for(const p of [run(messages,primary,'normal'),run([...messages,last],'','swipe')]){
  assert(!p.blocked,p.warnings.join(' '));
  assert(p.memory.evidence.hand.independentOriginalSelected>=1,JSON.stringify(p.memory.evidence.hand));
  assert(wire(p).includes('brass compass'));
  assert.equal(wire(p).split('brass compass').length-1,1);
  assert(p.budget.memoryBudget.delivered<=24000);
 }
 const legacy=run(messages,primary,'normal',{...state,sharedAllocatorEnabled:false});
 assert(!wire(legacy).includes('brass compass'));
 const stale=messages.slice();stale[4]={...stale[4],_memoryRef:{id:'m5',hash:'changed'}};
 assert.equal(run(stale,primary,'normal').memory.evidence?.hand?.independentOriginalSelected??0,0);
});

const unitVector=()=>Array.from({length:384},(_,i)=>i===0?1:0);
test('semantic rerank binding contains only the live candidate ID and source digest, not any raw text',async()=>{
 const pool=originalArchivePool(state,rows,{primary,sceneText}),rank=await rankOriginalArchivePool(primary,pool,{embed:async texts=>texts.map(unitVector),rerank:async(q,docs)=>docs.map(()=>4)});
 assert(rank.hits.length);
 const h=rank.hits[0],c=pool.find(c=>c.id===h.id);
 assert.equal(h.digest,createHash('sha256').update(c.f.text).digest('hex'));
 assert(!JSON.stringify(rank).includes('needle was cracked'));
 const stale=pull({linguistic:{originalArchive:{query:primary,hits:[{...h,digest:'wrong'}]}}});
 assert.equal(stale.diag.semantic,0);
 const good=pull({linguistic:{originalArchive:rank}});
 assert(good.diag.semantic>0);
 const wrongQuery=pull({linguistic:{originalArchive:{...rank,query:'other topic'}}});
 assert.equal(wrongQuery.diag.semantic,0);
});
test('Awakening can inspect archived originals without any verified fact records and does not need an API provider',async()=>{
 const r=await awaken({memory:state,rows,draft:primary},{enabled:true,bge:true,timeout:5000,embed:async texts=>texts.map(unitVector),rerank:async(q,docs)=>docs.map(()=>4)});
 assert.equal(r.originalState,'complete');
 assert(r.originalPoolCount>0);assert(r.originalHits>0);
 const stopped=await awaken({memory:{...state,sharedAllocatorEnabled:false},rows,draft:primary},{enabled:true,bge:true,embed:async()=>{throw Error('unexpected')}});
 assert.equal(stopped.reason,'no-facts');
});
test('dot-only continuation follows the actual NPC cue and an unrelated new subject abstains',()=>{
 const scene=rows.slice();scene[scene.length-1]=row(23,'The traveler asks about the brass compass in the canvas satchel.');
 const options={memory:state,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500},rows:scene};
 const dot=compile({...options,draft:'.'}),quiet=compile({...options,draft:'Let us drink tea by the window.'});
 assert(dot.memory.evidence.hand.independentOriginalSelected>=1);
 assert.equal(quiet.memory.evidence.hand.independentOriginalCandidates,0);
});
test('many equally matched historical rows do not flood the independent lexical hand',()=>{
 const many=rows.map((r,i)=>i<20?row(i,'A brass compass was resting inside a canvas satchel near the station. Another traveler walked away.'):r);
 const r=pull({rows:many});
 assert.equal(r.cards.length,0);
});
test('a failed optional local semantic pass does not erase a strongly supported lexical original',async()=>{
 const r=await awaken({memory:state,rows,draft:primary},{enabled:true,bge:true,timeout:5000,embed:async texts=>texts.map(unitVector),rerank:async()=>{throw Error('local failure')}});
 assert.equal(r.originalState,'fallback');
 const p=compile({...r.input,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500}});
 assert(p.memory.evidence.hand.independentOriginalSelected>=1);
});
test('an applied compressed epoch can recall a detail absent from both synthesis and member summaries',async()=>{
 const {epochSnapshot}=await import('../lib/stable-memory.js');
 const volumes=[{...v,id:'first',from:1,to:10,source:refs.slice(0,10),text:'# Narrative Chronicle\n\n- '+('The travelers crossed the familiar courtyard. '.repeat(70))+'[m1–m10].'},{...v,id:'second',from:11,to:20,source:refs.slice(10,20),text:'# Narrative Chronicle\n\n- '+('They walked down an ordinary street. '.repeat(70))+'[m11–m20].'}];
 const epoch={id:'e',title:'Early epoch',volumes:volumes.map(v=>v.id),partitionVersion:2};
 const memory={...state,volumes,epochs:[epoch],epochConfig:{enabled:true}};
 const snap=epochSnapshot(memory,epoch.id);
 epoch.distillation={signature:snap.signature,approvedAt:'reviewed',protectionVersion:2,text:'# Narrative Chronicle\n\n- The travelers continued their journey [m1–m20].'};
 const p=compile({memory,rows,preset:defaultPreset(),persona:{name:'Traveler'},settings:{context:64000,output:1500},draft:primary});
 assert(!p.blocked,p.warnings.join(' '));assert.equal(p.memory.stable.epochs,1);
 assert(p.memory.evidence.hand.independentOriginalSelected>=1);
 const wire=p.trace.map((t,i)=>t.source.startsWith('memory:')?p.messages[i].content:'').join('\n');
 assert(wire.includes('brass compass'));assert(!wire.includes('The travelers crossed the familiar courtyard. '.repeat(20)));
});
test('multiple inflections of the same name or object never constitute two independent cues',()=>{
 const rs=rows.slice();rs[4]=row(4,'Компас лежал на подоконнике. Вчера над компасом работал мастер.');
 assert.equal(pull({rows:rs,primary:'компас компасом'}).cards.length,0);
});

test('near-identical historical sources are distinguished only by an actual additional matched cue',()=>{
 const alt=rows.slice();
 alt[4]=row(4,'The traveler returned the brass compass inside a padded canvas satchel to the guide near the station.');
 alt[7]=row(7,'The traveler borrowed the brass compass inside a padded canvas satchel from the guide near the station.');
 const broad=pull({rows:alt,primary:'brass compass and padded canvas satchel'});
 assert.equal(broad.cards.length,2,JSON.stringify(broad.cards));
 const exact=pull({rows:alt,primary:'returned brass compass and padded canvas satchel'});
 assert.equal(exact.cards.length,1,JSON.stringify(exact.cards));
 assert.equal(exact.cards[0].originalMessage,5);
 assert(exact.diag.distinguishedDeferred>=1);
 const pool=pull({rows:alt,primary:'brass compass and padded canvas satchel',returnPool:true});
 assert(pool.pool.some(c=>c.originalMessage===5)&&pool.pool.some(c=>c.originalMessage===8));
});

test('an extra cue in an unrelated neighboring sentence must not suppress a competing historical episode',()=>{
 const alt=rows.slice();
 alt[4]=row(4,'The traveler set the brass compass inside a padded canvas satchel beside the old guide near the quiet village station before the journey.');
 alt[7]=row(7,'The traveler set the brass compass inside a padded canvas satchel beside the old guide near the quiet village station before the journey. The caretaker returned an umbrella.');
 const r=pull({rows:alt,primary:'returned brass compass and padded canvas satchel'});
 assert(r.cards.some(c=>c.originalMessage===5),JSON.stringify(r.cards));
 assert(r.cards.some(c=>c.originalMessage===8),JSON.stringify(r.cards));
});

test('compiler keeps the precise action rather than its near-duplicate in send and swipe without raising the memory budget',()=>{
 const alt=rows.slice();
 alt[4]=row(4,'The traveler returned the brass compass inside a padded canvas satchel to the guide near the station.');
 alt[7]=row(7,'The traveler borrowed the brass compass inside a padded canvas satchel from the guide near the station.');
 for(const mode of ['send','swipe']){
  const input={preset:defaultPreset(),memory:state,rows:alt,draft:'returned brass compass and padded canvas satchel',generationType:mode,persona:{name:'Traveler'},settings:{context:64000,output:1500},sharedMemoryAllocator:true};
  const p=compile(input),ambiguous=compile({...input,draft:'brass compass and padded canvas satchel'});
  const hand=p.memory.evidence?.hand,ids=hand?.selectedIds??[];
  assert(ids.some(x=>x.startsWith('archive-card:original:m5:')),JSON.stringify(ids));
  assert(!ids.some(x=>x.startsWith('archive-card:original:m8:')),JSON.stringify(ids));
  assert(p.budget.memoryBudget.delivered<=ambiguous.budget.memoryBudget.delivered);
  assert.equal(p.blocked,false);
 }
});
