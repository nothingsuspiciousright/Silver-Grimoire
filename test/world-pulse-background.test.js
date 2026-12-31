import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {estimate,compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
const envelope=(prose,ops=[])=>'<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>They continued.</details></en>';
function fixture(){
 const rows=[],add=(text,ops=[])=>{const mes=envelope(text,ops);rows.push({mes,_memoryRef:{id:'r'+rows.length,hash:createHash('sha256').update(mes).digest('hex')}})};
 const hidden=(id,kind,text,extra={})=>({op:'ADD',id,kind,text,scope:'HIDDEN',known:['Арден Ветров'],...extra});
 add('Ада готовила чай.\n[MEANWHILE - Old harbor]\nАрден Ветров quietly considered reopening his disputed contract and read the emerald ledger.\n[MEANWHILE - END]\nАда закрыла окно.',[
  hidden('arden_contract_thread','thread','Arden Vetrov still wishes to reopen the disputed shipping contract.'),
  hidden('arden_ledger_observation','knowledge','Arden Vetrov privately read the emerald ledger.'),
  hidden('arden_license_state','state','Arden Vetrov is barred from the harbor under the council order.',{lifetime:'persistent'}),
  hidden('arden_council_duty','task','Arden Vetrov must attend the council hearing.',{due:{date:'2027-02-01',time:'09:00'}}),
 ]);
 add('Ada planned a community exhibition.',[{op:'ADD',id:'ada_exhibition',kind:'thread',text:'Ada wants to arrange a community exhibition of botanical prints.',scope:'KNOWN',known:['Ada']}]);
 for(let i=0;i<24;i++)add('Ада тихо сидела возле окна и вязала шарф.');
 return {rows,covered:new Set(rows.slice(0,2).map(r=>r._memoryRef.id)),memory:{...emptyMemory(),mode:'chronicle',worldPulseEnabled:true,stableConfig:{enabled:true,living:true,recallBudget:3000,maxRecall:3},recent:4,budget:24000}};
}
test('quiet scenes defer covered old private cutaway observations and threads without resolving them or changing knowledge',()=>{
 const {rows,memory,covered}=fixture(),raw=JSON.stringify(rows),opts={measure:estimate,coveredSources:covered,projectionBudget:24000,query:'Arden Vetrov and the emerald ledger',playerName:'Ada'};
 const quiet=projectWorldPulse(rows,memory,{...opts,sceneText:'Ада пьёт чай у окна.'}),baseline=projectWorldPulse(rows,memory,opts);
 assert.equal(quiet.diagnostics.active,baseline.diagnostics.active);
 assert.deepEqual(quiet.audienceAnchors,baseline.audienceAnchors);
 assert.equal(JSON.stringify(rows),raw);
 assert.equal(quiet.diagnostics.sceneBackground.deferred,2);
 assert.doesNotMatch(quiet.base,/"arden_contract_thread"|"arden_ledger_observation"/);
 const [foreground,background]=quiet.base.split('Background continuity');
 assert.match(foreground,/arden_council_duty/);assert.match(background,/arden_license_state/);assert.match(background,/ada_exhibition/);assert.match(background,/not current scene instructions/);
 assert(replayAnima(rows).active.some(r=>r.id==='arden_contract_thread'&&r.status==='active'));
 const recalled=projectWorldPulse(rows,memory,{...opts,sceneText:'Ада спрашивает про Ардена Ветрова и его договор.'});
 assert.match(recalled.base,/arden_contract_thread/);assert.match(recalled.base,/arden_ledger_observation/);assert.equal(recalled.diagnostics.sceneBackground.deferred,0);
 const surname=projectWorldPulse(rows,memory,{...opts,sceneText:'Ада спрашивает про Ветрова.'});assert.match(surname.base,/arden_contract_thread/);assert.match(surname.base,/arden_ledger_observation/);
 const uncovered=projectWorldPulse(rows,memory,{...opts,coveredSources:new Set(),sceneText:'Ада пьёт чай у окна.'});
 assert.match(uncovered.base,/arden_contract_thread/);assert.match(uncovered.base,/arden_ledger_observation/);assert.equal(uncovered.diagnostics.sceneBackground.deferred,0);
});
test('the actual generation request separates background threads and discourages unchanged cutaways',()=>{
 const {rows,memory}=fixture();const v=compile({rows,memory,preset:defaultPreset(),persona:{name:'Ada'},settings:{context:100000,output:5000,recapOnly:true,recapDepth:4},draft:'Ада продолжает вязать шарф.'});
 assert(!v.blocked,v.warnings.join('\n'));const pulse=v.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'));
 assert(pulse);assert.match(pulse.content,/Background continuity/);assert.match(pulse.content,/Open threads are background, not scene requirements/);
 const wire=v.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');assert.match(wire,/Do not cut away just to repeat unchanged motives/);assert(v.memory.worldPulse.sceneBackground.classified>0);
});

test('glued close has the same World Pulse scope and selection as standalone close',()=>{
 const {rows,memory,covered}=fixture();
 const opts={measure:estimate,coveredSources:covered,projectionBudget:24000,query:'Arden Vetrov and the emerald ledger',playerName:'Ada',sceneText:'Ада пьёт чай у окна.'};
 const normal=projectWorldPulse(rows,memory,opts);
 const text=rows[0].mes.replace('\n[MEANWHILE - END]','[MEANWHILE - END]');
 const repaired=[{...rows[0],mes:text},...rows.slice(1)];
 const result=projectWorldPulse(repaired,memory,opts);
 assert.deepEqual(result.diagnostics.sceneBackground,normal.diagnostics.sceneBackground);
 assert.equal(result.diagnostics.sceneBackground.deferred,2);
 assert.equal(repaired[0].mes,text);
});
