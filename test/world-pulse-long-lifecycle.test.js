import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
// Synthetic life-cycle stress: source-validated volumes, repeated arcs,
// explicit completions, day observations and updated object IDs. No user data.
const cast=['Ada North','Bela South','Ciro Lane','Dara Reed','Evan Hall','Faye Lake','Galen West','Hana Field','Ivy Wood','Jon Vale','Kira Wells','Lio Moss'],places=['Old harbor','North observatory','Town library','Railway station','Stone bridge','Clockmaker workshop','Garden pavilion','Museum archive'],objects=['amber seal','porcelain compass','silver thimble','cedar box','glass lantern','blue ribbon','brass pendant','linen notebook','ivory button','paper crane'];
const add=(id,kind,text,known,extra={})=>({op:'ADD',id,kind,text,scope:'HIDDEN',known,...extra});
const makeRow=(n,mes,is_user=false)=>({mes,is_user,_memoryRef:{id:'row_'+n,hash:createHash('sha256').update(mes).digest('hex')}});
const wrap=(text,ops)=>'<ru>'+text+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+text+'</details></en>';
function makeNatural(n){
 const rows=[],facts=[],volumes=[],sourceTexts=[], current=new Set();
 const anchors=[
 add('cobalt_seal','knowledge','Ada North read the secret note: the cobalt wax seal identifies the lost observatory ledger; she alone knows the exact marking.',['Ada North']),
 add('ada_allergy','health','Ada North has an enduring allergic reaction to cedar pollen; she must avoid direct exposure.',['Ada North','Bela South'],{lifetime:'persistent'}),
 add('return_silver_key','task','Ada North must return the borrowed silver observatory key to Bela South by the agreed date.',['Ada North','Bela South'],{due:{date:'2090-03-30',time:'16:00'},slot:'obligation:ada:return-silver-key'}),
 add('ada_camera','item','Ada North currently owns and carries a green camera with a brass clasp; it remains in her satchel.',['Ada North'],{lifetime:'persistent'})];
 let day='2007-03-01';
 function emit(turn,text,ops,place){
  const ref=makeRow(rows.length,'<mobile_header location="'+place+'" time="12:00" date="'+day+'" />'+wrap(text,ops));rows.push(ref);sourceTexts.push(text);
  for(const o of ops.filter(x=>x.op==='ADD'&&(['knowledge','relationship','trait','preference'].includes(x.kind)||x.kind==='state'&&x.lifetime==='persistent'))){
   facts.push({id:'f_'+o.id,kind:'genesis',scope:'current',category:o.kind==='knowledge'?'secret':'event',text:o.text,quote:o.text,source:ref._memoryRef,hidden:true,knows:o.known,message:rows.length});
  }
 }
 for(let turn=0;rows.length<n;turn++){
  rows.push(makeRow(rows.length,'The next scene continues with a short conversation or a quiet action from Ada North.',true));sourceTexts.push('Player advances the scene.');
  if(rows.length>=n)break;
  if(turn<anchors.length){const a=anchors[turn];emit(turn,a.text,[a],'North observatory');continue}
  const arc=Math.floor(turn/50),phase=turn%50,i=arc%cast.length,a=cast[i],b=cast[(i+1)%cast.length],place=places[arc%places.length],item=objects[arc%objects.length],ops=[];
  const paragraphs=[];
  if(phase===0||turn===4){
   day=new Date(Date.UTC(2007,2,1+arc)).toISOString().slice(0,10);
   ops.push({op:'DAY',date:day});
   const o=add('observation_'+arc,'state',a+' examined the visitor log in '+place+'.',['Ada North',a],{lifetime:'day'});
   ops.push(o);paragraphs.push(o.text);
  }
  if(phase===1){const o=add('arc_task_'+arc,'task',a+' agreed to catalog the exhibit '+(1000+arc)+' at '+place+'.',[a,b]);ops.push(o);paragraphs.push(o.text);}
  if(phase===20&&arc>0){const text=a+' finished cataloging exhibit '+(1000+arc)+' at '+place+'.';ops.push({op:'DONE',id:'arc_task_'+arc,text});paragraphs.push(text);}
  if(phase%5===2){
   const o=add('arc_clue_'+turn,'knowledge',a+' read the private card marked '+(1000+turn)+' describing the '+item+' in '+place+'. The holder knows the exact inscription from this card.',[a,b]);ops.push(o);paragraphs.push(o.text);
  }
  if(phase===5){
   const id='arc_item_'+i,text=a+' stores the marked '+item+' at '+place+'.';
   if(current.has(id)){ops.push({op:'UPDATE',id,text});}else{ops.push(add(id,'item',text,[a,b],{lifetime:'persistent'}));current.add(id);}paragraphs.push(text);
  }
  if(phase===8){const id='arc_trait_'+i,text=a+' has a lasting preference for the quiet '+place+' during work.';
   if(!current.has(id)){ops.push(add(id,'preference',text,[a,b]));paragraphs.push(text);current.add(id);}
  }
  if(phase===15){const o=add('photo_'+arc,'state',a+' photographed the documented '+item+' in '+place+'.',[a,b],{lifetime:'persistent'});ops.push(o);paragraphs.push(o.text);}
  if(!paragraphs.length)paragraphs.push(a+' and '+b+' continued the ordinary scene at '+place+'. A different minor conversation unfolded as they passed the shelves.');
  emit(turn,paragraphs.join(' '),ops,place);
 }
 for(let i=0;i+80<=rows.length-16;i+=80){const part=rows.slice(i,i+80);volumes.push({id:'v'+i,title:'Book '+i,from:i+1,to:i+80,approvedAt:'reviewed',source:part.map(r=>r._memoryRef),text:'# Narrative Chronicle\n'+sourceTexts.slice(i,i+80).map((t,j)=>'- [m'+(i+j+1)+'] '+t.slice(0,100)).join('\n')})}
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,worldPulseEnabled:true,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes,facts:facts.filter(f=>f.message<=volumes.at(-1)?.to)};
 return {rows,memory,covered:new Set(volumes.flatMap(v=>v.source.map(r=>r.id)))};
} 
const clues={
 return:'At the north observatory, Ada North and Bela South entered the archive. Bela held an antique ledger while Ada tilted a piece of cobalt wax toward the lamp. They paused in the quiet of the room.',
 unrelated:'Ada North and Bela South wandered past a quiet orchard, listening to cicadas and considering the ripeness of fresh peaches. Neither wished to speak.',
 dense:'At the north observatory, Ada North, Bela South, Ciro Lane, Dara Reed, Evan Hall, Faye Lake, Galen West, Hana Field, Ivy Wood, Jon Vale, Kira Wells and Lio Moss entered the archive. Bela held an antique ledger while Ada tilted a piece of cobalt wax toward the lamp. The group paused in the quiet of the room.'
};

test('5000-message lifecycle-rich history retains anchors and retrieves a returning clue without irrelevant cross-layer copies',()=>{
 const {rows,memory}=makeNatural(4998);
 for(const kind of ['return','unrelated','dense']){
  const scene=clues[kind],rs=[...rows,makeRow(rows.length,'The group proceeds.',true),makeRow(rows.length+1,'<mobile_header location="A distinct active scene" time="19:00" date="2007-03-01" />'+wrap(scene,[]))],before=JSON.stringify({rows:rs,memory});
  const c=compile({rows:rs,memory,preset:defaultPreset(),persona:{name:'Ada North'},settings:{context:120000,output:3000,recapOnly:true,recapDepth:4},draft:'.'});
  assert.equal(c.blocked,false,kind+': '+c.warnings.join(' '));assert(c.budget.memoryBudget.delivered<=24000,kind);
  assert.equal(c.memory.worldPulse.errors,0);assert(c.memory.evidence.factSelection.total>500);
  const wp=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
  for(const id of ['ada_allergy','return_silver_key','ada_camera'])assert(wp.includes('"'+id+'"'),kind+': '+id);
  assert.equal(wp.includes('"cobalt_seal"'),kind!=='unrelated',kind);
  const wireMemory=c.messages.filter((m,i)=>c.trace[i]?.source?.startsWith('memory:')).map(m=>String(m.content)).join('\n');
  assert.equal(wireMemory.includes('cobalt wax seal identifies'),kind!=='unrelated',kind);
  if(kind==='unrelated'){assert(c.memory.evidence.crossLayerRelevance.verifiedDuplicatesDeferred>=1);assert(c.memory.evidence.crossLayerRelevance.archiveLinesDeferred>=1);}

  assert.equal(JSON.stringify({rows:rs,memory}),before);
 }
});

for(const n of [1500,3000,5000])test('experimental unified hand retains hard facts and relevant old clues without filling unrelated scenes at '+n+' messages',()=>{
 const {rows,memory}=makeNatural(n-2);
 const people=cast.map((x,i)=>({id:'actor'+i,en:x,ru:x}));
 memory.entities=people;
 for(const kind of ['return','unrelated','dense']){
  const scene=clues[kind],rs=[...rows,makeRow(rows.length,'The group proceeds.',true),makeRow(rows.length+1,'<mobile_header location="A distinct active scene" time="19:00" date="2007-03-01" />'+wrap(scene,[]))],before=JSON.stringify({rows:rs,memory});
  const c=compile({sharedMemoryAllocator:true,rows:rs,memory,preset:defaultPreset(),persona:{name:'Ada North'},settings:{context:120000,output:3000,recapOnly:true,recapDepth:4},draft:'.'});
  assert.equal(c.memory.evidence.sharedAllocation?.status,'selected',kind+' '+JSON.stringify(c.memory.evidence.sharedAllocation));
  assert.equal(c.blocked,false,kind+': '+c.warnings.join(' '));assert(c.budget.memoryBudget.delivered<=24000,kind);
  assert.equal(c.memory.worldPulse.errors,0);
  const wp=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
  for(const id of ['ada_allergy','return_silver_key','ada_camera'])assert(wp.includes('"'+id+'"'),kind+': '+id);
  const wireMemory=c.messages.filter((m,i)=>c.trace[i]?.source?.startsWith('memory:')).map(m=>String(m.content)).join('\n');
  assert.equal(wireMemory.includes('cobalt wax seal identifies'),kind!=='unrelated',kind);
  assert.equal(JSON.stringify({rows:rs,memory}),before);
 }
});
