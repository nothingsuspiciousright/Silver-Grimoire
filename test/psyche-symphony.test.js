import test from 'node:test';
import assert from 'node:assert/strict';
import {runSymphonyCase,SYMPHONY_SIZES} from '../scripts/benchmark-psyche-symphony.mjs';
for(const n of SYMPHONY_SIZES)test('Psyche Final Symphony '+n+' messages',{timeout:180000},async t=>{
 const r=await runSymphonyCase(n);t.diagnostic('PSYCHE_SYMPHONY_RESULT '+JSON.stringify(r));
 for(const [key,ok] of Object.entries(r.safety))assert.equal(ok,true,key);
 for(const [key,ok] of Object.entries(r.goals))assert.equal(ok,true,key);
});

test('a small source-verified private canon absent from the source volume survives the budgeted hand and wire with Psyche on or off',async()=>{
 const {symphonyFixture}=await import('../scripts/benchmark-psyche-symphony.mjs');
 const {projectMemory}=await import('../lib/memory-core.js');
 const {compile,defaultPreset,estimate}=await import('../lib/spectrum-core.js');
 const {createMemoryDelivery,confirmMemoryDelivery}=await import('../lib/generation.js');
 const {providerBody}=await import('../lib/gateway/index.js');
 const {rows,state}=await symphonyFixture(1000),before=JSON.stringify(state),mark=state.facts.find(f=>f.id==='letter-mark').text;
 const query='Ada letter winter',user={mes:query,is_user:true,_memoryRef:{id:'probe-cue',hash:'probe-cue'}};
 assert(!state.volumes[0].text.includes(mark));
 for(const psycheEnabled of [true,false]){
  const memory={...state,psycheEnabled,sharedAllocatorEnabled:true};
  const p=projectMemory(memory,rows,'',query,null,estimate,null,{deckPressure:true,adaptiveMandatoryBudget:true});
  assert(!p.blocked,p.notes.join(' / '));assert(p.evidence.hand);assert(p.tokens<=memory.budget);
  const line=p.blocks.find(b=>b.source==='memory:verified')?.content.split('\n').find(l=>l.includes(mark));
  assert(line?.includes('HIDDEN · KNOWS: Bea'));
  for(const input of [{rows,draft:query,generationType:'send'},{rows:[...rows,user],draft:'',generationType:'swipe',replacementPending:true}]){
   const compiled=compile({...input,memory,preset:defaultPreset(),settings:{context:100000,output:8000}});
   assert(!compiled.blocked,compiled.warnings.join(' / '));assert(compiled.budget.memoryBudget.delivered<=memory.budget);
   const delivery=createMemoryDelivery(compiled,input.generationType);
   const body=providerBody({protocol:'openai',model:'synthetic-model',params:{},promptPostProcessing:'none',stream:false},compiled.messages,8000);
   confirmMemoryDelivery(delivery,JSON.stringify(body));
   const entry=delivery.entries.find(e=>e.source==='memory:verified');
   assert(entry?.confirmed);assert(entry.text.split('\n').some(l=>l.includes(mark)&&l.includes('HIDDEN · KNOWS: Bea')));
   if(!psycheEnabled)assert(!delivery.entries.some(e=>e.source==='memory:psyche'));
  }
 }
 assert.equal(JSON.stringify(state),before);
});

test('near-full archive releases room only for an actually missed attributed experience, without losing canon', {timeout:180000},async()=>{
 const {symphonyFixture}=await import('../scripts/benchmark-psyche-symphony.mjs');
 const {projectMemory}=await import('../lib/memory-core.js');
 const {compile,defaultPreset,estimate}=await import('../lib/spectrum-core.js');
 const {createMemoryDelivery,confirmMemoryDelivery}=await import('../lib/generation.js');
 const {providerBody}=await import('../lib/gateway/index.js');
 const {rows,state}=await symphonyFixture(10000),before=JSON.stringify(state);
 const query='Ada letter winter',user={mes:query,is_user:true,_memoryRef:{id:'probe-cue',hash:'probe-cue'}};
 const memory={...state,budget:20200};
 const project=(draft,m=memory)=>projectMemory(m,rows,'',draft,null,estimate,null,{adaptiveMandatoryBudget:true});
 const p=project(query);
 assert(!p.blocked);assert(p.evidence.psychePressure?.recovered>0);assert(p.psyche.recall.selected>=2);assert(p.tokens<=memory.budget);
 const check=(blocks)=>{
  const verified=blocks.find(b=>b.source==='memory:verified')?.content??'';
  assert.match(verified,/HIDDEN · KNOWS: Bea[^\n]*The sealed envelope bears a private mark/);
  assert.match(verified,/The blue letter was destroyed in the fire/);
  assert.match(blocks.find(b=>b.source==='memory:psyche')?.content??'',/The letter recalled winter/);
 };
 check(p.blocks);
 for(const input of [{rows,draft:query,generationType:'send'},{rows:[...rows,user],draft:'',generationType:'swipe',replacementPending:true}]){
  const c=compile({...input,memory,preset:defaultPreset(),settings:{context:100000,output:8000}});
  assert(!c.blocked,c.warnings.join(' / '));assert(c.budget.memoryBudget.delivered<=memory.budget);
  const d=createMemoryDelivery(c,input.generationType);
  confirmMemoryDelivery(d,JSON.stringify(providerBody({protocol:'openai',model:'synthetic-model',params:{},promptPostProcessing:'none',stream:false},c.messages,8000)));
  check(d.entries.filter(e=>e.confirmed).map(e=>({...e,content:e.text})));
 }
 const off=project(query,{...memory,psycheEnabled:false});assert(!off.evidence.psychePressure);assert(!off.blocks.some(b=>b.source==='memory:psyche'));
 assert(off.blocks.some(b=>b.source==='memory:verified'&&b.content.includes('HIDDEN · KNOWS: Bea')));
 const unrelated=project('Ada checks the weather');assert(!unrelated.evidence.psychePressure);assert(!unrelated.blocks.some(b=>b.source==='memory:psyche'));
 const wrong=project('Bea letter winter');assert(!wrong.blocks.some(b=>b.source==='memory:psyche'&&b.content.includes('"owner":"Ada"')));
 // Refuse the voluntary retry if it would replace a protected archive or
 // silently remove an already delivered unrelated restricted canon fact.
 const protectedVolume={...memory,budget:20300,volumes:memory.volumes.map((v,i)=>i===0?{...v,text:v.text+'\n# Hidden Knowledge\n- A private diary remains secret.'}:v)};
 const protectedResult=project(query,protectedVolume);
 assert(!protectedResult.blocked);assert(!protectedResult.evidence.psychePressure);
 assert(protectedResult.blocks.some(b=>b.content.includes('A private diary remains secret.')));
 const extra={...memory.facts[1],id:'unrelated-restricted',category:'event',source:rows[9]._memoryRef,message:10,quote:'An ordinary encounter numbered 9.',text:'An ordinary encounter numbered 9.'};
 const extraMemory={...memory,budget:20300,facts:[...memory.facts,extra]};
 const retained=project(query,extraMemory);
 assert(!retained.blocked);assert(!retained.evidence.psychePressure);
 assert(retained.blocks.some(b=>b.source==='memory:verified'&&b.content.includes(extra.text)));

 assert.equal(JSON.stringify(state),before);
});
