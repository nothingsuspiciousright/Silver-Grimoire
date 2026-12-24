import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
const row=(mes,i)=>({mes,_memoryRef:{id:'unknown-fixture-'+i,hash:sha(mes)}});
const verified=c=>c.trace.map((t,i)=>t.source==='memory:verified'?c.messages[i]?.content??'':'').join('\n');
function fixture({count=2,budget=24000,living=true}={}){
 const texts=['Iris said she had kept the cerulean astrolabe behind the balcony curtains.','Rowan said the amber compass was hidden in the wooden case.',...Array.from({length:Math.max(0,count-2)},(_,i)=>'A prior historical report '+i+' described equipment plans in the outlying station. '+('The written description of the earlier situation contained considerable additional historical detail. '.repeat(12)))];
 const rows=texts.map(row);rows.push(row('The present story settled into a quiet afternoon.',rows.length));
 const facts=texts.map((text,i)=>({id:'unknown-'+i,kind:'anima',category:'condition',scope:'current',slot:'condition:review-'+i,text,quote:rows[i].mes,source:rows[i]._memoryRef,message:i+1,hidden:i<2,knows:i===0?['Iris']:[],historyOnly:true,lifecycle:'unknown',uncertainty:'Future review at message 998 says it was destroyed.',auditRevision:{reason:'Future audit prose'}}));
 return {rows,memory:{...emptyMemory(),mode:'chronicle',recent:1,budget,worldPulseEnabled:false,evidenceConfig:{genesis:true,anima:true},stableConfig:{enabled:true,living,recallBudget:0,maxRecall:0},facts}};
}
const run=(f,draft)=>compile({...f,draft,preset:defaultPreset(),persona:{name:'Iris'},settings:{context:100000,output:10000}});
test('Last verified uncertainty assertion is delivered verbatim with exact holders, never audit commentary, in both modes',()=>{
 for(const living of [true,false]){
  const f=fixture({living}),before=JSON.stringify(f.memory),c=run(f,'What did Iris say about the cerulean astrolabe?'),body=verified(c);
  assert(!c.blocked,c.warnings.join('\n'));assert.equal(c.budget.factSelection.selected,2);
  for(const [i,holder] of ['Iris','NONE CONFIRMED'].entries()){
   const record=f.memory.facts[i],line=body.split('\n').find(l=>l.includes(record.text));assert(line,record.slot);
   assert.match(line,/UNKNOWN STATE · HISTORICAL ONLY/);
   assert(line.includes('HIDDEN · KNOWS: '+holder+' · '));
  }
  assert.match(body,/Subsequent state is not established by verified evidence/);
  assert.doesNotMatch(body,/998|was destroyed|Future audit prose/);
  assert.equal(JSON.stringify(f.memory),before);
 }
});
test('Pressure hand retains every unknown marker while relevant exact historical values fit as optional records',()=>{
 const f=fixture({count:9,budget:1700}),before=JSON.stringify(f.memory),c=run(f,'What did Iris say about the cerulean astrolabe behind the balcony?'),body=verified(c);
 assert(!c.blocked,c.warnings.join('\n'));assert(c.memory.evidence.hand,'must exercise pressure hand');
 assert(c.budget.memoryBudget.delivered<=1700);assert.equal(c.budget.memoryBudget.expansion,0);
 for(const r of f.memory.facts)assert(body.includes(r.slot),r.slot+' marker missing');
 const target=f.memory.facts[0],line=body.split('\n').find(l=>l.includes(target.text));
 assert(line&&line.includes('HISTORICAL ONLY')&&line.includes('HIDDEN · KNOWS: Iris'));
 assert(c.memory.evidence.homeostasis.uncertaintyContextual>0);
 assert(c.memory.evidence.homeostasis.uncertaintyContextualSelected>0);
 const delivered=f.memory.facts.filter(r=>body.includes(r.text));
 assert(delivered.length<f.memory.facts.length,'actual pressure condition must defer at least one full old value');
 assert.equal(c.budget.factSelection.selected,delivered.length,'marker alone does not count as delivered fact');
 assert.doesNotMatch(body,/998|was destroyed|Future audit prose/);
 assert.equal(JSON.stringify(f.memory),before);
});
test('Editing a selected original removes its historical unknown assertion',()=>{
 const f=fixture(),original=f.memory.facts[0].text,rows=f.rows.map((r,i)=>i===0?row('The original no longer contained that assertion.',i):r),memory=inheritStableMemory(f.memory,rows.map(r=>r._memoryRef)),c=run({rows,memory},'Where is the cerulean astrolabe?');
 assert(!verified(c).includes(original));
});
