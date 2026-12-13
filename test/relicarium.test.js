import test from 'node:test';
import assert from 'node:assert/strict';
import {protectedObjectHistory,objectSlot,relicariumProjection,RELICARIUM_RULES} from '../lib/relicarium.js';
import {eternalCore} from '../lib/eternal-memory.js';
import {evidenceProjection} from '../lib/evidence-core.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {EVIDENCE_LAYER_RULES} from '../lib/memory-layers.js';
import {AUDIT_INSTRUCTION} from '../lib/astral-auditor.js';
const item=(id,kind,text,slot,extra={})=>({id,kind,category:'object',scope:'current',text,slot,hidden:false,knows:[],source:{id,hash:'h'+id},quote:text,...extra});
test('Relicarium protects supported main-timeline object history without promoting reported or recap-only claims',()=>{
 const facts=[item('gift','genesis','The letter was given.'),item('rumor','genesis','Rumored theft.',null,{sourceMode:'reported'}),item('dream','genesis','The letter vanished in a dream.',null,{scope:'dream'}),item('recap','genesis','A recap mentioned a box.',null,{sourceBasis:'recap'}),item('move','anima','Letter in desk.','object:letter:location')];
 assert.deepEqual(facts.filter(protectedObjectHistory).map(x=>x.id),['gift']);
 assert.deepEqual([...eternalCore(facts).ids],['gift','move']);
 assert.ok(EVIDENCE_LAYER_RULES.includes(RELICARIUM_RULES));assert.match(AUDIT_INSTRUCTION,/Core Items/);
});
test('Relicarium tracks separate facets and audience scopes using the existing Anima replay',()=>{
 const facts=[item('old','anima','Letter in kitchen.','object:letter:location'),item('owner','anima','Letter belongs to Ada.','object:letter:ownership'),item('move','anima','Letter in locked desk.','object:letter:location',{hidden:true,knows:['Ada']}),item('other','anima','Another letter in kitchen.','object:other-letter:location'),item('unknown','anima','Box whereabouts unknown.','object:box:location',{historyOnly:true,lifecycle:'unknown',uncertainty:'Whereabouts unknown'}),item('origin','genesis','Letter was given by Bea.')];
 const rowMap=new Map(facts.map((f,index)=>[f.id,{index,hash:f.source.hash}]));
 const p=evidenceProjection(facts,rowMap);
 assert.deepEqual(p.active.map(f=>f.id),['owner','move','other','origin']);
 assert.ok(p.historical.some(f=>f.id==='old'));
 const d=relicariumProjection(p,{counts:{residue:2,unresolved:1}});
 assert.equal(d.facets.ownership,1);assert.equal(d.facets.location,2);assert.equal(d.unknownStates,1);assert.equal(d.protectedHistory,1);assert.equal(d.attributedAssociations,2);
 assert.doesNotMatch(JSON.stringify(d),/Ada|locked desk|Bea/);
 assert.equal(objectSlot('object:legacy'),null);assert.equal(objectSlot('object:letter:location').key,'letter');
});
test('core item origin stays in bounded living memory without keyword recall or extra prompt blocks',()=>{
 const f=item('gift','genesis','Bea gave Ada the silver keepsake.');
 const rows=[{mes:f.quote,_memoryRef:f.source},{mes:'ordinary present scene',_memoryRef:{id:'tail',hash:'htail'}}];
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,facts:[f],stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0}};
 const p=projectMemory(s,rows,'','unrelated weather');
 assert.equal(p.blocked,false);assert.equal(p.relicarium.protectedHistory,1);assert.equal(p.blocks.filter(x=>x.content.includes(f.text)).length,1);assert.ok(p.evidence.core.protected>=1);
 const stale=projectMemory(s,[{...rows[0],_memoryRef:{...f.source,hash:'changed'}},rows[1]]);
 assert.equal(stale.relicarium.protectedHistory,0);assert.ok(!stale.blocks.some(x=>x.content.includes(f.text)));
});
