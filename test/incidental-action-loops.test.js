import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {incidentalActionLoops} from '../lib/incidental-action-loops.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
const row=(prose,i,{is_user=false,extra={},is_hidden=false}={})=>{
 const mes=is_user?prose:'<ru>'+prose+'</ru>\n<en><details><summary>recap</summary>Scene.</details></en>';
 return {name:is_user?'Ada':'NPC',is_user,extra,is_hidden,mes,_memoryRef:{id:'q'+i,hash:createHash('sha256').update(mes).digest('hex')}};
};
const garment=[
 'The collar slipped to one side. Ren straightened the collar.',
 'The sweater slipped again. Ren adjusted the sweater.',
 'Her collar slipped once more. Ren readjusted the collar.'
];
const russian=[
 'Воротника край снова сполз. Рен поправил воротник.',
 'Шерстяная кофта съехала на плечо. Рен подтянул кофту обратно.',
 'Ворот свитера снова сбился. Рен поправил ворот свитера.'
];
const rowsFor=arr=>arr.flatMap((x,i)=>[row(x,i*2),row('Продолжай разговор о погоде.',i*2+1,{is_user:true})]);
test('distinct recent reset and completion turns trigger a single bounded narrative pacing hint in Russian and English',()=>{
 for(const scenes of [garment,russian]){
  const rows=rowsFor(scenes),before=JSON.stringify(rows),p=incidentalActionLoops(rows,{draft:'.'});
  assert.equal(p.diag.incidentalArcs,1);assert.equal(p.diag.incidentalEvidence[0].kind,'garment');assert.equal(p.diag.incidentalEvidence[0].cycleTurns,3);
  assert.match(p.text,/clothing readjustment/);assert.match(p.text,/genuine new causes/);
  assert.equal(JSON.stringify(rows),before);
 }
});
test('legitimate deliberate player request and new established clothing action suppress only the relevant recurrence cue',()=>{
 const rows=rowsFor(garment);
 for(const draft of ['Please adjust my collar.','I change my sweater for a clean one.','Поправь, пожалуйста, ворот свитера.','Она сняла кофту.']){
  assert.equal(incidentalActionLoops(rows,{draft}).diag.incidentalArcs,0,draft);
 }
 assert.equal(incidentalActionLoops(rows,{draft:'Поговорим о книге.'}).diag.incidentalArcs,1);
});
test('uncompleted plans, different objects, single repeated prose row, private notes or quoted dialogue are not enough',()=>{
 const examples=[
  ['The collar slipped. Ren wanted to adjust the collar.','The collar slipped. Ren tried to adjust the collar.','The collar slipped. Ren had not adjusted the collar.'],
  ['The collar slipped. Ren straightened the collar.','The glasses slipped. Ren adjusted the glasses.','The blanket slipped. Ren pulled the blanket.'],
  [garment.join(' '),'A quiet conversation.','A new day.'],
  ['"The collar slipped and Ren straightened the collar."','"The collar slipped and Ren straightened the collar."','"The collar slipped and Ren straightened the collar."'],
  ['The collar slipped. The doctor adjusted the collar with his stethoscope.','The collar slipped. The doctor adjusted the collar with his stethoscope.','The collar slipped. The doctor adjusted the collar with his stethoscope.']
 ];
 for(const a of examples)assert.equal(incidentalActionLoops(rowsFor(a)).diag.incidentalArcs,0,a.join(' | '));
});
test('covered, hidden, narrator and previous distant evidence never trigger the current cue',()=>{
 const rows=rowsFor(garment);
 assert.equal(incidentalActionLoops(rows,{covered:new Set(['q0'])}).diag.incidentalArcs,0);
 const hidden=rows.map((r,i)=>i===0?{...r,is_hidden:true}:r);
 assert.equal(incidentalActionLoops(hidden).diag.incidentalArcs,0);
 const narrator=rows.map((r,i)=>i===0?{...r,extra:{type:'narrator'}}:r);
 assert.equal(incidentalActionLoops(narrator).diag.incidentalArcs,0);
 const later=[...rows,...Array.from({length:12},(_,i)=>row('They discuss the local newspaper.',100+i))];
 assert.equal(incidentalActionLoops(later).diag.incidentalArcs,0);
});
test('ordinary send and swipe include one late recurrence cue; originals remain unchanged and token budget is respected',()=>{
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,stableConfig:{living:true},sharedAllocatorEnabled:true};
 const rows=rowsFor(garment),before=JSON.stringify(rows);
 const input={memory,rows,preset:defaultPreset(),settings:{context:100000,output:15000},persona:{name:'Ada'},sharedMemoryAllocator:true};
 for(const [generationType,draft] of [['send','.'],['swipe','']]){
  const p=compile({...input,generationType,draft});
  assert.equal(p.blocked,false);
  assert.equal(p.memory.narrativeLoops.incidentalArcs,1);
  const i=p.trace.findIndex(t=>t.source==='memory:incidental-loop-instruction');
  assert.ok(i>=0,JSON.stringify(p.memory.narrativeLoops));
  assert.equal(p.trace.filter(t=>t.source==='memory:incidental-loop-instruction').length,1);
  assert.ok(i>p.trace.findIndex(t=>t.source==='history:0'));
  assert.ok(p.budget.memoryBudget.delivered<=24000);
 }
 assert.equal(JSON.stringify(rows),before);
});

test('parallel scenes are not foreground evidence, but foreground after the explicit end is considered',()=>{
 const hidden=garment.map(s=>'[MEANWHILE - Another room]\n'+s+'\n[MEANWHILE - END]\nThey discuss the weather.');
 assert.equal(incidentalActionLoops(rowsFor(hidden)).diag.incidentalArcs,0);
 const resumed=garment.map(s=>'[MEANWHILE - Another room]\nRain falls.\n[MEANWHILE - END]\n'+s);
 assert.equal(incidentalActionLoops(rowsFor(resumed)).diag.incidentalArcs,1);
});

test('consequential medical or physical-event rows are not counted as incidental adjustment evidence',()=>{
 const rows=rowsFor(garment).map((r,i)=>{
  if(i%2)return r;
  const mes=r.mes.replace('<en>','<!--SC_WORLD_DELTA '+JSON.stringify([{op:'ADD',id:'fresh_physical_trauma',kind:'health',text:'A new injury is treated.'}])+'-->\n<en>');
  return {...r,mes,_memoryRef:{...r._memoryRef,hash:createHash('sha256').update(mes).digest('hex')}};
 });
 assert.equal(incidentalActionLoops(rows).diag.incidentalArcs,0);
});

test('late recurrence guidance is charged as an instruction rather than an archive or fact',()=>{
 const rows=rowsFor(garment),memory={...emptyMemory(),mode:'chronicle',budget:24000,stableConfig:{living:true},sharedAllocatorEnabled:true};
 const input={memory,rows,preset:defaultPreset(),settings:{context:100000,output:15000},persona:{name:'Ada'},sharedMemoryAllocator:true};
 const cue=compile({...input,draft:'.'}),without=compile({...input,draft:'Please adjust my collar.'});
 assert.equal(cue.memory.narrativeLoops.incidentalCueDelivered,true);
 assert.equal(without.memory.narrativeLoops.incidentalCueDelivered,false);
 assert.equal(cue.budget.memoryBudget.delivered,without.budget.memoryBudget.delivered);
 assert.ok(cue.budget.memoryInstructionTokens>without.budget.memoryInstructionTokens);
});
