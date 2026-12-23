import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const clues=['cerulean astrolabe','vermilion sextant'];
function fixture(n){
 const rows=Array.from({length:n},(_,i)=>({name:i%2?'Narrator':'Player',is_user:i%2===0,mes:'Recorded passage '+i+'.',_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const volumes=[],facts=[];
 for(let start=0;start+40<=n-14;start+=40){
  const i=start/40,source=rows.slice(start,start+40).map(r=>r._memoryRef);
  const clue=clues[i]??('archive marker '+i);
  const assertion='The '+clue+' remains concealed in a locked cabinet.';
  rows[start+1].mes=assertion;
  facts.push({id:'f'+i,kind:'genesis',category:'secret',scope:'current',text:assertion,quote:assertion,source:source[1],message:start+2,hidden:true,knows:[i===0?'Iris':i===1?'Rowan':'Keeper']});
  // The first six volumes are deliberately much larger than the entire
  // 24k hand even before any verified assertions or live world state.
  const padding=i<6?('An independent historical observation remained documented. '.repeat(330)):'A brief historical record.';
  volumes.push({id:'v'+i,title:'Volume '+(i+1),from:start+1,to:start+40,source,approvedAt:'fixture',text:'# Narrative Chronicle\n- Passage recorded. [m'+(start+1)+']\n# Hidden Knowledge\n'+assertion+'\n'+padding});
 }
 const state={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},volumes,facts};
 return {rows,state};
}
for(const n of [300,3000,30000])test('24k hand stress: '+n+' source-linked messages, two separate old secret cues',()=>{
 const {rows,state}=fixture(n),before=hash({rows,state});
 const opts={adaptiveMandatoryBudget:true};
 const selected=[];
 for(const [i,q] of clues.entries()){
  const p=projectMemory(state,rows,'',q,null,estimate,null,opts);
  const body=p.blocks.map(b=>b.content).join('\n'),f=state.facts[i],other=state.facts[1-i];
  assert.equal(p.blocked,false,p.notes.join(' / '));
  assert(p.tokens+p.optional.reduce((sum,b)=>sum+estimate(b.content),0)<=24000);
  assert.equal(p.budgetAllocation.expanded,false);
  assert.equal(p.covered.length,state.volumes.length*40);
  assert(p.evidence.hand,'fixture must exercise the overflow hand');
  assert(p.evidence.hand.selectedIds.includes(f.id),'old relevant fact should re-enter the hand');
  assert(!p.evidence.hand.selectedIds.includes(other.id),'unrelated independent fact should rotate out');
  assert(body.includes(f.text)&&body.includes('HIDDEN · KNOWS: '+f.knows[0]));
  assert(!body.includes(other.text));
  const counts=p.evidence.factSelection;
  assert.equal(counts.total,state.facts.length);
  assert.equal(counts.selected,1);
  assert.equal(counts.genesis.selected,1);
  assert.equal(counts.anima.total,0);
  selected.push(p.evidence.hand.selectedIds);
 }
 assert.notDeepEqual(selected[0],selected[1]);
 const final=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:16000},draft:clues[0]});
 assert(!final.blocked,final.warnings.join(' / '));
 assert(final.budget.memoryBudget.delivered<=24000);
 assert.equal(final.budget.memoryBudget.expansion,0);
 assert(final.messages.some(m=>typeof m.content==='string'&&m.content.includes(state.facts[0].text)));
 assert.equal(final.budget.factSelection.total,state.facts.length);
 assert.equal(hash({rows,state}),before);
});
