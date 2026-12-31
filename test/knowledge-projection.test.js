import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {audienceProjection,AUDIENCE_NARRATIVE_RULES} from '../lib/knowledge-projection.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
const text='Evan privately told Rowan about the blue van.';
const original='Evan closed the door and told Rowan: "I drive a blue van."';
const outside='Ivy knocked on the door.';
const row=(i,mes)=>({mes,_memoryRef:{id:'r'+i,hash:createHash('sha256').update(mes).digest('hex')}});
const rows=[row(0,'<ru>'+original+' '+outside+'</ru>'),row(1,'Ivy wonders who he is.')];
const fact=(id,over={})=>({id,kind:'genesis',category:'event',scope:'current',source:rows[0]._memoryRef,quote:original,text,hidden:false,knows:[],...over});
test('same-source private assertion defeats conflicting public copy; no recipients inferred or stored facts edited',()=>{
 const proven=fact('p',{hidden:true,knows:['Evan','Rowan']});
 const bad=fact('bad',{text:'Rowan learned which vehicle Evan drives.'});
 const unrelated=fact('door',{quote:outside,text:'Ivy knocked.'});
 const duplicate=fact('duplicate');
 const f=[proven,bad,unrelated,duplicate],snapshot=structuredClone(f);
 const res=audienceProjection(f,rows);
 assert.deepEqual([...res.restricted],['bad','duplicate']);
 for(const id of res.restricted){
  const x=res.facts.find(x=>x.id===id);assert.equal(x.hidden,true);assert.deepEqual(x.knows,[]);
 }
 assert.equal(res.facts[2],unrelated);
 assert.deepEqual(f,snapshot);
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:1,facts:f};
 const p=projectMemory(memory,rows,'','Ivy Rowan Evan blue van');
 assert.equal(p.blocked,false);assert.equal(p.evidence.audienceProjection.restricted,2);
 const verified=p.blocks.find(x=>x.source==='memory:verified').content;
 assert.match(verified,/HIDDEN · KNOWS: Evan, Rowan/);
 assert.match(verified,/HIDDEN · KNOWS: NONE CONFIRMED · AUDIENCE CONFLICT/);
 assert.doesNotMatch(verified,/KNOWS: Ivy/);
 assert.match(verified,/GENESIS · event · Ivy knocked/);
 assert.deepEqual(memory.facts,snapshot);
});
test('source-specific World Pulse anchor restricts only the identical claim, not other details or another source',()=>{
 const f=fact('unqualified');
 const other=fact('other',{source:rows[1]._memoryRef,quote:rows[1].mes});
 const anchor={source:0,scope:'KNOWN',known:['Evan','Rowan'],text};
 assert.deepEqual([...audienceProjection([f,other],rows,[anchor]).restricted],['unqualified']);
 assert.equal(audienceProjection([f,other],rows,[{...anchor,scope:'UNSPECIFIED',known:[]}]).restricted.size,0);
 assert.equal(audienceProjection([f,other],rows,[{...anchor,scope:'UNSPECIFIED',known:[],audienceDeferred:true}]).restricted.size,1);
 assert.equal(audienceProjection([f],rows,[{...anchor,ref:{id:'r0',hash:'stale'}}]).restricted.size,0);
 assert.equal(audienceProjection([f],[{...rows[0],worldPulseSwipeMismatch:true}],[anchor]).restricted.size,0);
});
test('normal RP compile carries claim-specific knowledge gate even outside Living projection',()=>{
 const p=compile({rows,preset:defaultPreset(),memory:{...emptyMemory(),mode:'chronicle',budget:24000,recent:1},settings:{context:64000,output:1000},draft:'Ivy asks about him.'});
 assert.equal(p.blocked,false);
 const gates=p.messages.filter(x=>typeof x.content==='string'&&x.content.includes(AUDIENCE_NARRATIVE_RULES));
 assert.equal(gates.length,1);
 assert.equal(p.trace.filter(t=>t.source==='memory:divergence-instruction').length,1);
 assert.match(gates[0].content,/Questions must not presuppose inaccessible facts; correct guesses remain unconfirmed/);
});
test('legacy valid hash but presence-only recipient is narrowed on delivery, not invalidated or persisted',()=>{
 const source=rows[0]._memoryRef;
 const p=fact('legacy',{hidden:true,knows:['Rowan','Ivy'],permissionProof:[{name:'Rowan',source,quote:original},{name:'Ivy',source,quote:'Ivy'}]});
 const copy=structuredClone(p);
 const m={...emptyMemory(),mode:'chronicle',budget:24000,recent:1,facts:[p]};
 const projected=projectMemory(m,rows,'','Evan blue van');
 assert.equal(projected.blocked,false);
 assert.equal(projected.evidence.audienceProjection.narrowed,1);
 assert.match(projected.blocks.find(x=>x.source==='memory:verified').content,/HIDDEN · KNOWS: Rowan · AUDIENCE PROOF UNCONFIRMED/);
 assert.deepEqual(m.facts,[copy]);
});
test('World Pulse same-source restriction reaches real Genesis projection, and a mixed ownership row grants no audience',()=>{
 const claim='Ivy photographed Bea wearing Evan’s scarf.';
 const source=row(0,'<ru>Ivy photographed Bea wearing a scarf.</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([{op:'ADD',id:'photo',kind:'state',text:claim,scope:'KNOWN',known:['Ivy','Bea']}])+'-->\n<en><details closed><summary>recap</summary>Ivy took a photograph.</details></en>');
 const tail=row(1,'Ivy asks a shopkeeper whose scarf it is.');
 const record=fact('legacy',{source:source._memoryRef,quote:'Ivy photographed Bea wearing a scarf.',text:claim});
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,facts:[record]};
 const p=projectMemory(memory,[source,tail],'','Ivy scarf');
 assert.equal(p.blocked,false);assert.equal(p.evidence.audienceProjection.restricted,1);
 assert.equal(p.worldPulse.audienceDeferred,1);
 assert.match(p.blocks.find(x=>x.source==='memory:verified').content,/HIDDEN · KNOWS: NONE CONFIRMED · AUDIENCE CONFLICT/);
 assert.match(p.blocks.find(x=>x.source==='memory:world-pulse').content,/Ownership omitted/);
 assert.equal(memory.facts[0].hidden,false);
});

test('epistemic guidance preserves per-detail restrictions, exact-beat causality and legitimate sources in the delivered RP prompt',()=>{
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,facts:[fact('private',{hidden:true,knows:['Evan','Rowan']}),fact('copy')]};
 const input={rows,preset:defaultPreset(),memory,settings:{context:64000,output:1000},draft:'Ivy asks about the vehicle; Rowan may explain later.'};
 const p=compile(input),wire=p.messages.map(m=>m.content).join('\n');
 assert.equal(p.blocked,false);
 assert.equal(wire.split(AUDIENCE_NARRATIVE_RULES).length-1,1);
 assert.match(wire,/Narrator context and unmarked history do not establish NPC knowledge/);
 assert.match(wire,/Audience restrictions override duplicates, recaps and links until actual disclosure or acquisition/);
 assert.match(wire,/Knowing an event does not grant its details/);
 assert.match(wire,/At the exact beat an NPC speaks, acts, thinks or suspects/);
 assert.match(wire,/actual perception, prior disclosure, an established ability used at the acquisition beat, or deduction from personally accessible evidence/);
 assert.match(wire,/Scene\/POV cuts \(MEANWHILE\) transfer no knowledge/);
 assert.match(wire,/Later reveals never justify earlier awareness; never invent offscreen acquisition/);
 assert.match(wire,/Questions must not presuppose inaccessible facts; correct guesses remain unconfirmed/);
 assert.match(wire,/ask openly, or let an informed character disclose it naturally/);
 assert.match(wire,/HIDDEN · KNOWS: Evan, Rowan/);
 assert.match(wire,/HIDDEN · KNOWS: NONE CONFIRMED · AUDIENCE CONFLICT/);
 assert.doesNotMatch(wire,/KNOWS: Ivy/);
 for(const disabled of [{...input,memory:{...memory,mode:'off'}},{...input,memory:{...memory,memoryPaused:true}},{...input,utilityMode:true}]){
  const q=compile(disabled);
  assert.ok(q.messages.every(m=>!m.content.includes(AUDIENCE_NARRATIVE_RULES)));
 }
});

test('the actual roleplay request separates sensory capacity from an acquisition beat and blocks retroactive witnesses',()=>{
 const p=compile({rows,preset:defaultPreset(),memory:{...emptyMemory(),mode:'chronicle',budget:24000,recent:1},settings:{context:64000,output:1000},draft:'Ivy asks about the private remark.'});
 const gates=p.messages.filter(x=>typeof x.content==='string'&&x.content.includes(AUDIENCE_NARRATIVE_RULES));
 assert.equal(gates.length,1);
 assert.match(gates[0].content,/established ability used at the acquisition beat/);
 assert.match(gates[0].content,/Ability, proximity, surveillance and being mentioned in someone’s thoughts do not establish acquisition/);
 assert.match(gates[0].content,/Do not retroactively invent a witness, report, overhearing or mind-reading/);
 assert.match(gates[0].content,/ordinary and extraordinary senses can act naturally/);
});

test('mixed motive in a publicly classified Genesis copy inherits restriction without deleting outward speech',()=>{
 const prose='Ada North told Bea South to check the noticeboard.';
 const claim='Jealous of Teacher Gray’s attention to Bea South, Ada North told Bea South to check the noticeboard.';
 const source=row(0,'<ru>'+prose+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([{op:'ADD',id:'remark',kind:'knowledge',text:claim,scope:'HIDDEN',known:['Ada North','Bea South']}])+'-->\n<en><details closed><summary>recap</summary>'+prose+'</details></en>');
 const record=fact('mixed-motive',{source:source._memoryRef,quote:prose,text:claim});
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,facts:[record]},snapshot=structuredClone(memory);
 const p=projectMemory(memory,[source,row(1,'Bea asks about the noticeboard.')],'','Ada North Bea South noticeboard');
 assert.equal(p.blocked,false);assert.equal(p.evidence.audienceProjection.restricted,1);
 assert.match(p.blocks.find(x=>x.source==='memory:verified').content,/HIDDEN · KNOWS: NONE CONFIRMED · AUDIENCE CONFLICT/);
 const journal=p.blocks.find(x=>x.source==='memory:world-pulse').content;
 assert.match(journal,/Ada North told Bea South to check the noticeboard/);assert.doesNotMatch(journal,/Jealous of Teacher Gray/);assert.match(journal,/Private motive omitted/);
 assert.deepEqual(memory,snapshot);
});

test('private journal closure restricts a same-source unqualified outcome without granting earlier invitees knowledge',()=>{
 const request='Avery invited Bea to the workshop after lunch.';
 const outcome='Bea visited Cora; alone in the workshop Avery put the spare tag in a drawer.';
 const event=(i,text,ops)=>row(i,'<ru>'+text+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n<en><details closed><summary>recap</summary>'+text+'</details></en>');
 const start=event(0,request,[{op:'ADD',kind:'task',id:'workshop_invitation',scope:'HIDDEN',known:['Avery','Bea'],text:request}]);
 const close=event(1,outcome,[{op:'DONE',id:'workshop_invitation',outcome}]);
 const record=fact('unqualified-outcome',{source:close._memoryRef,quote:outcome,text:outcome});
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,facts:[record]},snapshot=structuredClone(memory);
 const p=projectMemory(memory,[start,close,row(2,'Bea asks Cora about the workshop.')],'','Avery workshop spare tag');
 assert.equal(p.blocked,false);assert.equal(p.evidence.audienceProjection.restricted,1);
 assert.match(p.blocks.find(x=>x.source==='memory:verified').content,/HIDDEN · KNOWS: NONE CONFIRMED · AUDIENCE CONFLICT/);
 assert.deepEqual(memory,snapshot);
});

test('late witness restriction also prevents the same composite from becoming a public Genesis assertion',()=>{
 const prose='An unidentified visitor dropped a parcel beside Ada North. Bea South arrived after the crash and saw it on the floor.';
 const claim='An unidentified visitor dropped the parcel beside Ada North as Bea South entered the hall after the crash.';
 const source=row(0,'<ru>'+prose+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([{op:'ADD',kind:'knowledge',id:'parcel',text:claim,scope:'HIDDEN',known:['Ada North','Bea South']}])+'-->\n<en><details closed><summary>recap</summary>'+prose+'</details></en>');
 const record=fact('unqualified-incident',{source:source._memoryRef,quote:prose,text:claim});
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,facts:[record]},snapshot=structuredClone(memory);
 const p=projectMemory(memory,[source,row(1,'Bea asks about the parcel.')],'','Ada North Bea South parcel');
 assert.equal(p.blocked,false);assert.equal(p.evidence.audienceProjection.restricted,1);
 assert.match(p.blocks.find(x=>x.source==='memory:verified').content,/HIDDEN · KNOWS: NONE CONFIRMED · AUDIENCE CONFLICT/);
 assert.match(p.blocks.find(x=>x.source==='memory:world-pulse').content,/Partial witness: Bea South/);
 assert.deepEqual(memory,snapshot);
});
