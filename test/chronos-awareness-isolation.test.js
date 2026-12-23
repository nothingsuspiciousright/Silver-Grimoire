import test from 'node:test';
import assert from 'node:assert/strict';
import {awarenessVersion,bindAuditedAwareness,replayIndividualAwareness,sourceAwarenessOptions,collectLivingAwareness,knowledgeEvidence} from '../lib/chronos.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
const row=(i,mes,extra={})=>({mes,_memoryRef:{id:'r'+i,hash:'h'+i},...extra});
const factRow=row(0,'<ru>The key is beneath the blue vase.</ru><en>Key location.</en>');
const fact={id:'f',kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text:'The key is beneath the blue vase.',quote:'The key is beneath the blue vase.',source:factRow._memoryRef};
const version=awarenessVersion(fact);
const exact='Ada read the note naming the blue vase.';
function event(r,quote=exact){return {version,subject:'Ada',state:'known',basis:'read',source:r._memoryRef,quote};}
const candidates=[
 row(1,'<ru>'+exact+'</ru><en>Recap only.</en>',{swipes:[]}),
 row(2,'<ru>'+exact+'</ru><en>Recap only.</en>',{swipes:['old']}),
 row(3,'<ru>'+exact+'</ru><en>Recap only.</en>',{worldPulseSwipeMismatch:true}),
 row(4,exact,{is_hidden:true}),
 row(5,exact,{extra:{type:'narrator'}}),
 row(6,'<ru>Ada stood by the door.</ru><en>'+exact+'</en>'),
 row(7,'[CURRENT POSES AND PHYSICAL CONTACT]\n'+exact+'\n[/CURRENT POSES AND PHYSICAL CONTACT]'),
 row(8,'Ada. She looked at the door.'),
 row(9,exact+' '+exact),
 row(10,'<ru>'+exact+'</ru><en>Recap.</en>'),
 row(11,'Ada was present.'),
];
test('Chronos binds only unique original prose from selected eligible sources; names, narration, and recap cannot establish personal awareness',async()=>{
 const rows=[factRow,...candidates],refs=rows.map(r=>r._memoryRef),byId=new Map(rows.map(r=>[r._memoryRef.id,r]));
 const proposals=candidates.map((r,i)=>({...event(r,i===7?'Ada':i===10?'Ada was present.':exact),message:i+2}));
 const bound=await bindAuditedAwareness({...fact,knows:['Ada']},fact,proposals,refs,async r=>byId.get(r.id));
 assert.deepEqual(bound.map(e=>e.source.id),['r1','r10']);
 const replay=replayIndividualAwareness([fact],proposals,evidenceRowMap(rows));
 assert.deepEqual(replay.histories[0].observations.map(o=>o.source.id),['r1','r10']);
 assert.equal(replay.rejected.length,9);
});
test('Chronos date label needs actual original permission proof, not an exact name in narration',()=>{
 const f={...fact,hidden:true,knows:['Ada'],permissionProof:[{name:'Ada',source:candidates[7]._memoryRef,quote:'Ada'}]};
 assert.equal(knowledgeEvidence(f,evidenceRowMap([factRow,...candidates])),'');
 f.permissionProof=[{name:'Ada',source:candidates[0]._memoryRef,quote:exact}];
 assert.match(knowledgeEvidence(f,evidenceRowMap([factRow,...candidates])),/Ada by m2/);
});
test('ordinary World Pulse provisional annotations and audit locators cannot promote a name-only quote',()=>{
 const make=(i,quote)=>row(i,'<ru>'+exact+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([{op:'AWARENESS',version,subject:'Ada',state:'known',basis:'read',quote}])+'-->\n<en><details><summary>recap</summary>Ada read a note.</details></en>');
 const good=make(1,exact),bad=make(2,'Ada');
 const options=new Map([[version,fact]]);
 assert.equal(sourceAwarenessOptions(good,options).length,1);
 assert.equal(sourceAwarenessOptions(bad,options).length,0);
 const rows=[factRow,good,bad],state=replayAnima(rows),observations=collectLivingAwareness([fact],rows,state,evidenceRowMap(rows));
 assert.equal(observations.events.length,1);
 assert.equal(observations.reviewedHistories.length,0);
 assert.equal(observations.events[0].source.id,'r1');
});
