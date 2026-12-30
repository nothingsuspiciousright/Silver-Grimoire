import test from 'node:test';
import assert from 'node:assert/strict';
import {RESOURCE_AVAILABILITY_RULE} from '../lib/resource-availability.js';
import {ANIMA_GUIDANCE,replayAnima} from '../lib/world-pulse/anima.mjs';
import {REVIEW_GUIDANCE,reviewCheckpoint,reviewedExcerpt} from '../lib/world-pulse/aeterna.mjs';
import {ANIMA_CONTINUITY_RULES} from '../lib/memory-layers.js';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {compile,compileAssistant,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

const row=(text,ops=[],date='2025-01-18')=>({mes:'<mobile_header location="Station" time="10:00" date="'+date+'"/><ru>'+text+'</ru>'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->':'')+'<en><details><summary>recap</summary>The meeting took place.</details></en>'});
const add=(id,slot,text,known)=>({op:'ADD',kind:'state',id,subject:'Station supply',slot,text,scope:'HIDDEN',known,lifetime:'persistent'});
const galley=add('galley_fuel_empty','condition:resource:station-galley:fuel','The galley fuel is exhausted; Ada reported this to Bea.',['Ada','Bea']);
const reserve=add('generator_fuel_restricted','condition:resource:station-generator:fuel','The generator reserve is separate and restricted; Cam confirmed this.',['Cam']);
const origin='Ada told Bea that the galley fuel is exhausted. Cam said the generator reserve is separate and restricted.';
const memory={...emptyMemory(),mode:'chronicle',recent:4,budget:24000,sequence:[],stableConfig:{living:true},worldPulseEnabled:true,sharedAllocatorEnabled:true};
test('live generation, reviewed state and ordinary Anima extraction share the same resource contract',()=>{
 for(const rule of [ANIMA_GUIDANCE,REVIEW_GUIDANCE,ANIMA_CONTINUITY_RULES]){
  assert(rule.includes(RESOURCE_AVAILABILITY_RULE));
  assert.match(rule,/separate stock/);assert.match(rule,/no inventory of routine meals/);
 }
 assert.match(ANIMA_GUIDANCE,/resource conditions use kind:state, lifetime:"persistent"/);
});
test('separate scarce stocks remain separate across an ordinary allocation, day transition and unrelated scene',()=>{
 const rows=[row(origin,[galley,reserve]),row('Cam authorized a single exceptional allocation from the generator reserve. No new delivery occurred.'),row('Ada drank tea.',[],'2025-01-19')];
 const before=replayAnima(rows);
 assert.equal(before.active.find(r=>r.id===galley.id).text,galley.text);
 assert.equal(before.active.find(r=>r.id===reserve.id).text,reserve.text);
 for(const generationType of ['normal','swipe']){
  const view=projectWorldPulse([...rows,row('The unrelated visitor arrived.',[],'2025-01-19')],memory,{generationType,sceneText:'Dora talks to Elena about music.',playerName:'Dora',primary:'A song',sharedAllocator:true});
  assert.match(view.base,/galley_fuel_empty/);assert.match(view.base,/generator_fuel_restricted/);
  assert.match(view.base,/The galley fuel is exhausted/);assert.match(view.base,/generator reserve is separate/);
 }
 const next=row('Ada told Bea a new fuel shipment has arrived for the galley.',[{op:'UPDATE',id:galley.id,text:'The galley has been explicitly resupplied; Ada informed Bea.'}],'2025-01-19');
 const current=replayAnima([...rows,next]);
 assert.equal(current.active.find(r=>r.id===galley.id).text,'The galley has been explicitly resupplied; Ada informed Bea.');
 assert.equal(current.active.find(r=>r.id===reserve.id).text,reserve.text);
 assert.deepEqual(current.active.find(r=>r.id===galley.id).known,['Ada','Bea']);
 assert.deepEqual(current.active.find(r=>r.id===reserve.id).known,['Cam']);
});
test('source-bound review can recover missing conditions, but a stale or fabricated quote cannot',()=>{
 const rows=[row(origin),row('The night passed.',[],'2025-01-19')];
 const a=reviewedExcerpt(rows,0,'Ada told Bea that the galley fuel is exhausted.',{allowRecap:false});
 const b=reviewedExcerpt(rows,0,'Cam said the generator reserve is separate and restricted.',{allowRecap:false});
 assert.ok(a&&b);assert.equal(replayAnima(rows).active.length,0);
 const review=reviewCheckpoint(rows,[{...galley,evidence:[a]},{...reserve,evidence:[b]}],{at:1,branch:'main',allowedRefs:[0],partialReview:true,sourceCoverage:{original:[],archive:[]}});
 const replay=replayAnima(rows,{checkpoints:[review]});assert.equal(replay.acceptedCheckpoints.length,1);
 assert.deepEqual(replay.active.map(r=>r.known),[['Ada','Bea'],['Cam']]);
 assert.equal(replayAnima([row('All supplies are fine.'),rows[1]],{checkpoints:[review]}).active.length,0);
 assert.throws(()=>reviewCheckpoint(rows,[{...galley,evidence:[{ref:0,quote:'Fabricated fuel manifest.',sourceKind:'original'}]}]));
});
test('the contract reaches existing World Pulse in ordinary RP without a new instruction block',()=>{
 const rows=[{...row(origin,[galley,reserve]),_memoryRef:{id:'a',hash:'a'}}];
 const input={rows,memory,preset:defaultPreset(),draft:'Tea, please.',settings:{context:64000,output:1000}};
 const compiled=compile(input);assert.equal(compiled.blocked,false);
 const deliveries=compiled.messages.filter(m=>m.content.includes(RESOURCE_AVAILABILITY_RULE));
 assert.equal(deliveries.length,1);assert.match(deliveries[0].content,/CURRENT WORLD STATE/);
 assert.equal(compileAssistant(rows,'Tea, please.',{context:64000,output:1000}).messages.filter(m=>m.content.includes(RESOURCE_AVAILABILITY_RULE)).length,0);
});
