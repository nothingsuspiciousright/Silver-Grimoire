import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
import {recallHistoricalObjectStates} from '../lib/historical-state-recall.js';

const sha=text=>createHash('sha256').update(text).digest('hex');
const make=(i,text)=>({mes:'<ru>'+text+'</ru><en><details closed><summary>recap</summary>Ordinary scene.</details></en>',_memoryRef:{id:'history-synthetic-'+i,hash:sha(text)},extra:{generation_identity:{user:'Ember'}}});
const old='Ember left the jade flute behind the cedar screen.';
const current='Lark received the jade flute and set it on the piano.';
const otherOld='Ember kept the pearl watch in her red satchel.';
const otherNew='Lark put the pearl watch in a cupboard.';
const slot='object:jade-flute:custody',otherSlot='object:pearl-watch:custody';
async function setup(){
 const rows=Array.from({length:90},(_,i)=>make(i, i===4?old:i===23?otherOld:i===46?current:i===53?otherNew:'A clerk made an ordinary inventory note. The rain tapped the sill.'));
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id&&r._memoryRef.hash===ref.hash);
 let s={...emptyMemory(),mode:'chronicle',recent:4,budget:6000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:1000,maxRecall:3},evidenceConfig:{genesis:true,anima:true}};
 for(const [from,to] of [[1,40],[41,86]]){
  s=await memoryAction(s,{type:'volume-draft',from,to},refs,read);
  s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'# Narrative Chronicle\nOrdinary work and conversation took place.'},refs,read);
  s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 }
 const items=[[5,old,slot],[24,otherOld,otherSlot],[47,current,slot],[54,otherNew,otherSlot]].map(([message,text,slot])=>({message,quote:text,text,slot,kind:'anima',category:'object',scope:'current',hidden:false,knows:[]}));
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:86,items},refs,read);
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Exact independently authored original supports this statement.'}))},refs,read);
 assert.equal(s.facts.length,4);
 return {rows,s};
}
const run=({rows,s},draft)=>compile({rows,memory:s,preset:defaultPreset(),persona:{name:'Ember'},settings:{context:30000,output:4000},draft});
const verified=p=>p.trace.map((t,i)=>t.source==='memory:verified'?p.messages[i].content:'').join('\n');
test('explicit historical query recalls superseded object state alongside later value, not unrelated older objects',async()=>{
 const x=await setup(),before=JSON.stringify(x.s);
 const p=run(x,'Where originally was the jade flute stored?');
 assert.equal(p.blocked,false,p.warnings.join('; '));
 const text=verified(p);
 assert.ok(text.includes('HISTORICAL ANIMA')&&text.includes(old)&&text.includes('LATER VERIFIED PUBLIC STATE')&&text.includes(current),text);
 assert.ok(!text.includes(otherOld),text);
 assert.equal(p.memory.evidence.historicalObjectRecall.selected,1);
 assert.equal(JSON.stringify(x.s),before);
 const now=run(x,'Where is the jade flute now?');
 assert.ok(!verified(now).includes(old),verified(now));
 assert.equal(now.memory.evidence.historicalObjectRecall.selected,0);
 assert.ok(verified(now).includes(current));
});
test('historical recall never admits stale, restricted, ambiguous or conflicting states',()=>{
 const src=(id,index)=>({id,hash:sha(id),index});
 const a=src('old',1),b=src('new',4);
 const base={kind:'anima',category:'object',scope:'current',slot,hidden:false,knows:[]};
 const f={...base,id:'old',source:a,text:old},n={...base,id:'new',source:b,text:current};
 const args={primary:'Where was the jade flute originally?',query:'Where was the jade flute originally?',rowMap:new Map([[a.id,a],[b.id,b]]),measure:s=>s.length/4,budget:6000};
 assert.equal(recallHistoricalObjectStates([f],[n],args).length,1);
 for(const [previous,latest,extra] of [
  [{...f,hidden:true,knows:['Ember']},[n],{}],
  [f,[{...n,hidden:true,knows:['Lark']}],{}],
  [{...f,source:{...a,hash:'stale'}},[n],{}],
  [f,[n,{...n,id:'conflicting',text:'Other value'}],{}],
  [f,[n],{blockedSlots:[slot]}],
  [f,[n],{primary:'Where is the jade flute now?'}],
  [f,[n],{primary:'How old is the jade flute?'}],
  [f,[n],{primary:'What should we do before repairing the jade flute?'}],
  [f,[n],{primary:'Where originally was the sapphire telescope?',query:'Where originally was the sapphire telescope?'}]
 ])assert.equal(recallHistoricalObjectStates([previous],latest,{...args,...extra}).length,0);
});

test('explicit historical state shares existing foreground cap, ahead of broad dense matches without raising budget',()=>{
 const prior={id:'historical',line:'HISTORICAL prior state with later state',historicalStateForeground:true,score:25,index:1,sceneTier:'direct',sceneEligible:true};
 const dense=Array.from({length:6},(_,i)=>({id:'dense-'+i,line:'dense candidate '+i+' '.repeat(40),score:30-i,denseForeground:true,denseRank:i+1,index:10+i,sceneTier:'direct',sceneEligible:true}));
 const result=balanceLivingMemory({protectedLines:['Fixed protected facts'],optionalRecords:[...dense,prior],render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:t=>t.length,target:280,fixed:100});
 assert.ok(result.content.includes(prior.line));
 assert.deepEqual(result.diagnostics.historicalForegroundSelected,['historical']);
 assert.ok(result.diagnostics.selectedTokens+100<=280);
 assert.ok(result.content.includes('Fixed protected facts'));
});
