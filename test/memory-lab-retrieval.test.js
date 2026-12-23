import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {tokenizedCompile} from '../lib/tokenized-compile.js';
import {volumeSignature} from '../lib/stable-memory.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
const ref=i=>({id:'r'+i,hash:'h'+i});
const texts=['Ariadne promised Basil to return the silver compass at the bridge.','Basil lent Ariadne the engraved silver compass.','Ariadne returned the engraved silver compass to Basil at the bridge.','A second identical compass belongs to Cora.','The sapphire key opened the observatory.','The observatory held a star map.','The star map revealed a northern road.','Ariadne burned the treaty instead of signing it, dissolving the alliance.','On a separate dream timeline, Basil lost the compass.','The adventurers returned to town.'];
const proof=(link,facts)=>({...link,proof:{fromFingerprint:auditFingerprint(facts.find(f=>f.id===link.from)),toFingerprint:auditFingerprint(facts.find(f=>f.id===link.to)),evidenceFingerprint:auditFingerprint(facts.find(f=>f.id===link.evidence))}});
const make=()=>{
 const rows=texts.map((mes,i)=>({mes,_memoryRef:ref(i)}));
 const fact=(i,id,kind,category,extra={})=>({id,kind,category,scope:'current',source:ref(i),message:i+1,text:texts[i],quote:texts[i],hidden:false,knows:[],...extra});
 const facts=[fact(0,'promise','genesis','obligation'),fact(1,'loan','genesis','object'),fact(1,'custody-before','anima','object',{slot:'object:engraved-compass:custody'}),fact(2,'returned','genesis','object'),fact(2,'custody-after','anima','object',{slot:'object:engraved-compass:custody'}),fact(3,'twin-compass','anima','object',{slot:'object:other-compass:ownership'}),fact(4,'key','genesis','event'),fact(5,'map','genesis','event'),fact(6,'road','genesis','event'),fact(7,'treaty','genesis','divergence'),fact(8,'dream','genesis','event',{scope:'dream'})];
 const links=[{id:'l1',kind:'related',from:'key',to:'map',evidence:'map'},{id:'l2',kind:'related',from:'map',to:'road',evidence:'road'}];
 const volumes=[{id:'v',title:'Volume',source:rows.slice(0,9).map(r=>r._memoryRef),from:1,to:9,text:'# Narrative Chronicle\n'+texts.slice(0,9).map((t,i)=>'- **E'+(i+1)+' (Scene)** [m'+(i+1)+']: '+t).join('\n')}];
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:4,awakening:true},volumes,facts,memoryLinks:links.map(l=>proof(l,facts))};
 return {rows,memory,settings:{context:50000,output:4096},preset:defaultPreset(),draft:'sapphire key'};
};
const wire=p=>p.messages.filter(x=>x.role==='system').map(x=>x.content).join('\n');
function pressure(x){
 for(let k=0;k<25;k++){
  const i=x.rows.length,t='Workshop note '+k+': A mechanic polished gears and catalogued screws. '+('Routine technical description. '.repeat(80));
  x.rows.splice(-1,0,{mes:t,_memoryRef:ref(i)});
  x.memory.volumes.push({id:'filler'+k,title:'Workshop '+k,source:[ref(i)],from:i,to:i,text:'# Narrative Chronicle\n### Thursday, September 11, 1890\n- **E1 (Ordinary event)** [m'+i+']: '+t});
 }
}
test('promise, returned object, similar item, alternate timeline and divergence survive actual compiler with no false state',()=>{
 const input=make(),before=JSON.stringify(input),p=compile(input),w=wire(p);
 assert.equal(p.blocked,false,p.warnings.join(' / '));
 assert.match(w,/GENESIS · obligation · Ariadne promised Basil/);
 assert.match(w,/ANIMA · object · STATE KEY: object:engraved-compass:custody · Ariadne returned/);
 assert.doesNotMatch(w,/ANIMA · object · STATE KEY: object:engraved-compass:custody · Basil lent/);
 assert.match(w,/ANIMA · object · STATE KEY: object:other-compass:ownership · A second identical compass belongs to Cora/);
 assert.match(w,/GENESIS · event · NARRATIVE SCOPE: dream · On a separate dream timeline/);
 assert.match(w,/GENESIS · divergence · Ariadne burned the treaty/);
 assert.equal(p.memory.relicarium.activeStates,2);assert.equal(p.memory.relicarium.historicalStates,1);
 assert.equal(p.memory.divergence.records[0].id,'treaty');assert.equal(JSON.stringify(input),before);
});
test('graph chain selected as whole across three budgets, retained history and pressure avoid elastic shrink',()=>{
 const input=make();pressure(input);
 for(const budget of [6000,12000,24000]){
  const p=compile({...input,memory:{...input.memory,budget}}),w=wire(p);
  assert.equal(p.blocked,false,p.warnings.join(' / '));
  assert.equal(p.memory.covered,34);
  assert.equal(p.memory.evidence.graph.eligibleGroups,1);
  assert.deepEqual(p.memory.evidence.graph.selectedFactIds,['key','map','road']);
  assert.match(w,/\[REVIEWED EVENT CHAIN · historical context, not new inference\]/);
  assert.match(w,/REVIEWED LINK related · key → map/);assert.match(w,/REVIEWED LINK related · map → road/);
  assert.equal(p.budget.memoryBudget.configured,budget);
  assert(p.budget.memoryBudget.delivered<=budget);
  assert(p.budget.estimated<=p.budget.available);
  assert.equal(p.budget.memoryBudget.elastic.reason,'scene-pressure');
 }
});
test('private branch of graph is not grouped or granted to witnesses',()=>{
 const input=make();
 input.memory.facts[6]={...input.memory.facts[6],hidden:true,knows:['Ariadne']};
 input.memory.memoryLinks=input.memory.memoryLinks.map(l=>proof(l,input.memory.facts));
 const p=compile(input),w=wire(p);
 assert.equal(p.memory.evidence.graph.pinnedComponents,1);
 assert.equal(p.memory.evidence.graph.eligibleGroups,0);
 assert.match(w,/GENESIS · HIDDEN · KNOWS: Ariadne · event · The sapphire key opened the observatory/);
 assert.match(w,/REVIEWED LINK related · key → map · evidence map · HIDDEN · obey individual record permissions/);
 assert.doesNotMatch(w,/\[REVIEWED EVENT CHAIN[^\n]*\]/);
});
test('quiet elastic contraction preserves exact actual hand, then holds for hysteresis',()=>{
 const input=make(),p=compile(input);
 assert.equal(p.budget.memoryBudget.elastic.status,'contracted');
 assert.equal(p.budget.memoryBudget.effective,16000);
 const tight=compile({...input,memory:{...input.memory,budget:16000}});
 assert.deepEqual(p.messages,tight.messages);
 const previous={version:1,configured:24000,ceiling:24000,effective:24000,quietTurns:0};
 const held=compile({...input,elasticPrevious:previous});
 assert.equal(held.budget.memoryBudget.elastic.reason,'hysteresis-hold');
 assert.equal(held.budget.memoryBudget.effective,24000);
 const again=compile({...input,elasticPrevious:held.budget.memoryBudget.elastic.state});
 assert.equal(again.budget.memoryBudget.effective,16000);
 assert.deepEqual(again.messages,p.messages);
});
test('legacy saved links cannot bypass current-timeline, source-order, role or fingerprint guards',()=>{
 const input=make();
 input.memory.memoryLinks.push(
  {id:'bad-dream',kind:'resolves',from:'promise',to:'dream',evidence:'dream'},
  {id:'bad-backwards',kind:'causes',from:'road',to:'key',evidence:'road'},
  {id:'bad-role',kind:'resolves',from:'key',to:'map',evidence:'map'},
  {id:'bad-reveal',kind:'reveals',from:'key',to:'map',evidence:'map'},
  {id:'bad-witness',kind:'causes',from:'key',to:'road',evidence:'key'},
  {id:'bad-proof',kind:'related',from:'key',to:'map',evidence:'map',proof:{toFingerprint:'stale'}},
  proof({id:'bad-signed-dream',kind:'resolves',from:'promise',to:'dream',evidence:'dream'},input.memory.facts),
  {id:'old-unproven',kind:'causes',from:'key',to:'road',evidence:'road'},
  proof({id:'good-resolve',kind:'resolves',from:'promise',to:'returned',evidence:'returned'},input.memory.facts),
  proof({id:'good-historical',kind:'contradicts',from:'returned',to:'dream',evidence:'dream'},input.memory.facts)
 );
 const before=JSON.stringify(input.memory.memoryLinks),p=compile(input),w=wire(p);
 assert.equal(p.memory.stable.links,4);
 assert.match(w,/REVIEWED LINK resolves · promise → returned/);
 assert.match(w,/REVIEWED LINK contradicts · returned → dream/);
 assert.doesNotMatch(w,/REVIEWED LINK resolves · promise → dream|REVIEWED LINK causes · road → key|REVIEWED LINK resolves · key → map|REVIEWED LINK reveals · key → map|REVIEWED LINK causes · key → road/);
 assert.equal(JSON.stringify(input.memory.memoryLinks),before);
});
test('remote archive callback returns dated source excerpt once; recent context survives',()=>{
 const passage='The old folding caliper was made of quartz. '+('An ordinary account of the voyage. '.repeat(80));
 const rows=[{mes:passage,_memoryRef:ref(0)},{mes:'Years later the crew docked at a new harbor.',_memoryRef:ref(1)}];
 const archive={id:'ancient',title:'First voyage',from:1,to:1,source:[ref(0)],text:passage};
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,stableConfig:{enabled:true,recallBudget:4000,maxRecall:3},volumes:[archive],capsules:[{volume:archive.id,signature:volumeSignature(archive),text:'A folding instrument was discovered.',pins:['The old folding caliper was made of quartz.']}]};
 const input={rows,memory,settings:{context:20000,output:2000},preset:defaultPreset(),draft:'Где штангенциркуль?'};
 const recalled=compile(input),w=wire(recalled);
 assert.equal(recalled.blocked,false);assert.equal(recalled.memory.stable.included,1);
 assert.equal(recalled.trace.filter(t=>t.source==='memory:recall:ancient').length,1);
 assert.match(w,/The old folding caliper was made of quartz/);
 assert(recalled.messages.some(m=>m.content.includes('Years later the crew docked')));
 const tight=compile({...input,settings:{context:2500,output:1500}});
 assert.equal(tight.memory.stable.included,0);
 assert.doesNotMatch(tight.trace.map(t=>t.source).join(' '),/memory:recall:ancient/);
});
test('Awakening uses deterministic local dense mock, excludes stale sources and falls back without paid model requests',async()=>{
 const input=make();let calls=0;
 const embed=async texts=>{calls++;return texts.map(t=>{const v=Array(384).fill(0);v[/sapphire|observatory|celestial/i.test(t)?0:1]=1;return v})};
 input.draft='Where did the celestial observatory lead?';
 const p=await tokenizedCompile(input,{awakeningOptions:{enabled:true,bge:false,embed}});
 assert.equal(p.memory.awakening.status,'local-e5');
 assert(p.memory.awakening.indexed>=10);assert(calls>0);
 assert.equal(p.blocked,false,p.warnings.join(' / '));assert.match(wire(p),/The sapphire key opened the observatory/);
 const q=await tokenizedCompile(input,{awakeningOptions:{enabled:true,bge:false,embed:async()=>{throw Error('local backend down')}}});
 assert.equal(q.memory.awakening.status,'fallback');assert.equal(q.blocked,false);assert.match(wire(q),/The sapphire key opened the observatory/);
 const stale={...input,rows:input.rows.map((r,i)=>i===4?{...r,mes:'Edited unrelated scene',_memoryRef:{...r._memoryRef,hash:'changed'}}:r)};
 const invalid=await tokenizedCompile(stale,{awakeningOptions:{enabled:true,bge:false,embed}});
 assert.equal(invalid.memory.awakening.indexed,p.memory.awakening.indexed-1);
 assert(invalid.blocked);
 const disabled=await tokenizedCompile(input,{awakeningOptions:{enabled:false,embed:async()=>{throw Error('must not call')}}});
 assert.equal(disabled.memory.awakening.status,'inactive');
});
test('same given name in two identities does not cross-expand archive alias recall',()=>{
 const a='Smith hid a quartz medallion in the observatory. '+('Ordinary workshop notes. '.repeat(80));
 const b='Jones hid a bronze medallion beneath the bridge. '+('Ordinary harbor notes. '.repeat(80));
 const rows=[{mes:a,_memoryRef:ref(0)},{mes:b,_memoryRef:ref(1)},{mes:'The twins returned to town.',_memoryRef:ref(2)}],volumes=[{id:'smith',title:'Observatory',source:[ref(0)],text:a,from:1,to:1},{id:'jones',title:'Bridge',source:[ref(1)],text:b,from:2,to:2}];
 const entities=[{id:'smith-person',en:'Noah',ru:'Ноа',aliases_en:['Smith'],aliases_ru:[],canonicalByUser:true},{id:'jones-person',en:'Noah',ru:'Ноа',aliases_en:['Jones'],aliases_ru:[],canonicalByUser:true}];
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,stableConfig:{enabled:true,recallBudget:4000,maxRecall:3},volumes,entities,capsules:volumes.map(v=>({volume:v.id,signature:volumeSignature(v),text:'A medallion was hidden.',pins:[]}))};
 const input={rows,memory,settings:{context:20000,output:2000},preset:defaultPreset(),draft:'Ноа'};
 const ambiguous=compile(input);
 assert.equal(ambiguous.memory.stable.included,0);
 const distinct=compile({...input,draft:'Smith'});
 assert.equal(distinct.memory.stable.included,1);
 assert(distinct.trace.some(t=>t.source==='memory:recall:smith'));
 assert(!distinct.trace.some(t=>t.source==='memory:recall:jones'));
});
test('auditor two-fingerprint graph proof needs exact original witness',()=>{
 const input=make(),[a,b]=input.memory.facts.slice(6,8);
 const link={id:'auditor-link',kind:'causes',from:a.id,to:b.id,evidence:b.id,approval:'astral-auditor',proof:{source:b.source,quote:b.quote,fromFingerprint:auditFingerprint(a),toFingerprint:auditFingerprint(b)}};
 input.memory.memoryLinks=[link];
 const valid=compile(input);
 assert.match(wire(valid),/REVIEWED LINK causes · key → map/);
 const invalid=compile({...input,memory:{...input.memory,memoryLinks:[{...link,proof:{...link.proof,quote:'unseen causal proof'}}]}});
 assert.doesNotMatch(wire(invalid),/REVIEWED LINK causes · key → map/);
});
