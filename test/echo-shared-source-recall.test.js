import test from 'node:test';
import assert from 'node:assert/strict';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {effectiveChronicle} from '../lib/chronicle-settings.js';
import {narrativeFixture} from '../scripts/benchmark-narrative.mjs';
import {assess} from '../lib/shared-memory-relevance.js';
const exact='EXACT WORDS: "Still here."';
const cue='Ada and Rowan enter the observatory. Ada examines the brass telescope near the window. Sebastian asks about Nero.';
const delivered=c=>c.messages.filter((m,i)=>c.trace[i]?.source?.startsWith('memory:')).map(m=>m.content).join('\n');
test('unified 1500-message hand keeps source-validated ECHO significance without opening unrelated quotes',async()=>{
 const {rows,state}=await narrativeFixture(1500,{progression:true}),memory=effectiveChronicle(state,null),before=JSON.stringify({rows,memory});
 const run=(draft,rs=rows,s=memory)=>compile({rows:rs,memory:s,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft,storyFormat:true});
 const c=run(cue),wire=delivered(c);
 assert.equal(c.blocked,false);assert.equal(c.memory.evidence.sharedAllocation.status,'selected');assert.equal(c.memory.evidence.echoResonance.matched,1);assert.equal(c.memory.evidence.echoResonance.selected,1);
 assert.equal(wire.split(exact).length-1,1);assert.match(wire,/Ada → Rowan: quiet reassurance; significance: a promise/);
 assert(c.budget.memoryBudget.delivered<=24000);
 for(const q of ['Ada.','A stranger examines the brass telescope in the observatory.','Ada buys fresh bread at the market.']){
  const p=run(q);assert(!delivered(p).includes(exact),q);assert.equal(p.memory.evidence.echoResonance.matched,0,q);
 }
 const edited=[...rows];edited[3]={...rows[3],mes:rows[3].mes.replace('Still here.','Farewell.'),_memoryRef:{...rows[3]._memoryRef,hash:'changed'}};
 const broken=run(cue,edited);assert(!delivered(broken).includes(exact));assert(broken.blocked);
 assert.equal(JSON.stringify({rows,memory}),before);
});
test('common relevance respects bounded ECHO evidence only as optional verified current-scene signal',()=>{
 const source={id:'verified:echo',text:'Ada and Rowan shared a promise.',score:3,tier:2,eligible:true,echoSourceResonance:'echo-source-context'};
 const shared={...source,id:'verified:bridge',echoSourceResonance:'echo-shared-source'};
 const archive={...source,id:'verified:archive-card:whole',wideArchive:true};
 const bad={...source,id:'verified:disabled',eligible:false};
 const offer=(items,layer='verified')=>({layer,items,render:()=>''});
 const check=(discontinuity=false)=>assess([offer([source,shared,archive,bad]),offer([{...source,id:'wp:fake'}],'world-pulse')],{primary:'Ada examines the telescope.',scene:'Ada examines the telescope.',entities:[{id:'a',en:'Ada',ru:'Ада'}],discontinuity});
 const a=check();assert.equal(a[0].items[0].tier,2);assert.equal(a[0].items[1].tier,1);assert.equal(a[0].items[2].eligible,false);assert.equal(a[0].items[3].eligible,false);assert.equal(a[1].items[0].eligible,false);
 assert(check(true).every(o=>o.items.every(x=>!x.eligible)));
});
