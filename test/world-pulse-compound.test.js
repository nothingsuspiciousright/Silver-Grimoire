import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

const row=(i,prose,ops=[])=>{const mes='<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+prose+'</details></en>';return {mes,_memoryRef:{id:'r'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
const add=(id,text,known,kind='state',extra={})=>({op:'ADD',id,text,known,kind,scope:'HIDDEN',...extra});
const secret='A judge placed Evan North under a 100-yard restraining order and required him to attend a private hearing.';
const observed='Ivy and Rowan heard Bea discuss the picnic and observed Evan North standing near the gate outside his 100-yard restraining zone.';
const memory={...emptyMemory(),mode:'chronicle',recent:2,budget:24000,stableConfig:{enabled:true,living:true}};
const anchor=(p,id,source)=>p.audienceAnchors.find(r=>r.id===id&&r.source===source);
const compileText=(rows,m=memory,draft='Ivy waves at Rowan.')=>compile({rows,memory:m,preset:defaultPreset(),settings:{context:64000,output:1000},draft}).messages.map(x=>x.content).join('\n');

test('compound observation cannot grant an unrelated earlier restricted qualifier, active or historical',()=>{
 const rows=[row(0,secret,[add('private_order',secret,['Evan','Parent'])]),row(1,'Ivy and Rowan waited.',[add('watch_gate','Ivy and Rowan waited near the gate.',['Ivy','Rowan'])]),row(2,'Ivy heard about the picnic. From the window she saw Evan North near the gate. The court order was narrator context.',[{op:'UPDATE',id:'watch_gate',text:observed}])];
 const before=JSON.stringify(rows),raw=replayAnima(rows);
 assert.deepEqual(raw.active.find(r=>r.id==='watch_gate').known,['Ivy','Rowan']);
 const p=projectWorldPulse(rows,memory);
 assert.deepEqual(anchor(p,'private_order',0).known,['Evan','Parent']);
 assert.deepEqual(anchor(p,'watch_gate',2).known,[]);
 assert.equal(anchor(p,'watch_gate',2).audienceDeferred,true);
 assert.equal(anchor(p,'watch_gate',2).text,observed);
 assert.match(compileText(rows),/Mixed claim overlaps an earlier restricted detail/);
 assert.equal(JSON.stringify(rows),before);
 const next=[...rows,row(3,'Rowan waved goodbye.',[{op:'UPDATE',id:'watch_gate',text:'Rowan waved goodbye.'}])],n=projectWorldPulse(next,memory);
 assert.deepEqual(anchor(n,'watch_gate',2).known,[]);
 assert.deepEqual(anchor(n,'watch_gate',3).known,['Ivy','Rowan']);
});
test('independent observed proximity and explicit disclosure remain distinct; another person and sibling cannot seed restriction',()=>{
 const base=row(0,secret,[add('private_order',secret,['Evan','Parent'])]);
 for(const text of [
  'Ivy and Rowan observed Evan North standing near the gate.',
  'Ivy and Rowan observed Ellis South outside his 100-yard restraining zone.',
  'Evan North showed Ivy and Rowan his written 100-yard restraining order.',
  'Ivy saw Evan North near the gate and Evan told Ivy and Rowan about his 100-yard restraining order.'
 ]){
  const next=row(1,text,[add('new_observation',text,['Ivy','Rowan'])]);
  const p=projectWorldPulse([base,next],memory);assert.deepEqual(anchor(p,'new_observation',1).known,['Ivy','Rowan'],text);
 }
 const noSecret=row(0,'Someone opened the gate.'),sibling={...noSecret,swipes:[base.mes,noSecret.mes],swipe_id:1};
 assert.deepEqual(anchor(projectWorldPulse([sibling,row(1,observed,[add('mixed',observed,['Ivy','Rowan'])])],memory),'mixed',1).known,['Ivy','Rowan']);
});
test('existing explicit disclosure and source-bound reviewed whole-claim permission supersede overlap caution',()=>{
 const base=row(0,secret,[add('private_order',secret,['Evan','Parent'])]);
 const disclosure=row(1,'Evan North read his court order to Ivy and Rowan.',[{op:'REVEAL',id:'private_order',known:['Ivy','Rowan']}]);
 const ob=row(2,observed,[add('mixed',observed,['Ivy','Rowan'])]);
 assert.deepEqual(anchor(projectWorldPulse([base,disclosure,ob],memory),'mixed',2).known,['Ivy','Rowan']);
 const confirmed=row(1,observed,[add('mixed',observed,['Ivy','Rowan'])]);
 const fact={kind:'genesis',category:'event',scope:'current',text:observed,quote:observed,source:confirmed._memoryRef,hidden:true,knows:['Ivy','Rowan'],permissionProof:['Ivy','Rowan'].map(name=>({name,source:confirmed._memoryRef,quote:observed}))};
 assert.deepEqual(anchor(projectWorldPulse([base,confirmed],{...memory,facts:[fact]}),'mixed',1).known,['Ivy','Rowan']);
 assert.deepEqual(anchor(projectWorldPulse([base,confirmed],{...memory,facts:[{...fact,permissionProof:[]}]}),'mixed',1).known,[]);
});

test('pressure rotates old covered unscheduled background threads and episodic snapshots without clearing their states',()=>{
 const rows=[];
 const push=(text,ops)=>rows.push(row(rows.length,text,ops));
 push('Ada North privately wondered whether the amber compass exhibition would go ahead.',[add('compass_exhibition','Ada North wondered whether the amber compass exhibition would go ahead.',['Ada North'],'thread')]);
 push('Ada promised to return the sapphire key.',[add('return_key','Ada promised to return the sapphire key.',['Ada North'],'thread')]);
 push('Ada North delivered a folded program to Bea South.',[add('folded_program','Ada North delivered a folded program to Bea South.',['Ada North','Bea South'])]);
 push('Ada North still holds the sealed program.',[add('ongoing_custody','Ada North still holds the sealed program.',['Ada North'])]);
 push('Ada North has an injured wrist.',[add('wrist','Ada North has an injured wrist.',['Ada North'],'health',{lifetime:'persistent'})]);
 for(let i=0;i<55;i++)push('Distant archive inventory '+i+'.',[add('distant_'+i,'A different distant archive inventory entry '+i+' was recorded and checked against its extensive original inventory register.',['Dara'],'knowledge')]);
 const covered=new Set(rows.map(r=>r._memoryRef.id));
 for(let i=0;i<40;i++)push('The garden was quiet.',[]);
 const opts={measure:estimate,projectionBudget:5000,coveredSources:covered,query:'The garden was quiet.',sceneText:'The garden was quiet.'};
 const a=projectWorldPulse(rows,memory),b=projectWorldPulse(rows,memory,opts);
 assert(b.diagnostics.coldHand);assert(b.diagnostics.coldHand.backgroundThreadDeferred>0);assert(b.diagnostics.coldHand.episodicStateDeferred>0);
 assert.doesNotMatch(b.base,/"compass_exhibition"|"folded_program"/);
 for(const id of ['return_key','ongoing_custody','wrist'])assert(b.base.includes('"'+id+'"'),id);
 assert.equal(a.diagnostics.active,b.diagnostics.active);
 assert.deepEqual(a.audienceAnchors,b.audienceAnchors);
 const direct=projectWorldPulse(rows,memory,{...opts,query:'What about the amber compass exhibition?',primary:'amber compass exhibition',sceneText:'Ada North asks about the amber compass exhibition.'});
 assert.match(direct.base,/"compass_exhibition"/);
 const event=projectWorldPulse(rows,memory,{...opts,query:'What about the folded program?',primary:'folded program',sceneText:'Ada asks about the folded program.'});
 assert.match(event.base,/"folded_program"/);
 const original=replayAnima(rows);assert.equal(original.active.find(r=>r.id==='compass_exhibition').status,'active');
 assert.equal(original.active.find(r=>r.id==='folded_program').status,'active');
 const uncovered=projectWorldPulse(rows,memory,{...opts,coveredSources:new Set([...covered].filter(id=>!['r0','r2'].includes(id)))});
 assert.match(uncovered.base,/"compass_exhibition"/);assert.match(uncovered.base,/"folded_program"/);
});
