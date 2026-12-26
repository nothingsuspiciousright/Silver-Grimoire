import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';

const distribution=[...Array(44).fill('knowledge'),...Array(16).fill('state'),...Array(11).fill('item'),...Array(8).fill('relationship'),...Array(9).fill('thread'),...Array(4).fill('health'),...Array(3).fill('preference'),...Array(3).fill('belief'),...Array(2).fill('trait')];
// Deterministic interleaving. The ratio is modeled on an observed 298-message
// RP journal, not any private story contents.
const cast=['Ada North','Bela South','Ciro Lane','Dara Reed','Evan Hall','Faye Lake','Galen West','Hana Field','Ivy Wood','Jon Vale','Kira Wells','Lio Moss'],places=['Old harbor','North observatory','Town library','Railway station','Stone bridge','Clockmaker workshop','Garden pavilion','Museum archive'],objects=['amber seal','porcelain compass','silver thimble','cedar box','glass lantern','blue ribbon','brass pendant','linen notebook','ivory button','paper crane'];
const add=(id,kind,text,known,extra={})=>({op:'ADD',id,kind,text,scope:'HIDDEN',known,...extra});
const makeRow=(n,mes,is_user=false)=>({mes,is_user,_memoryRef:{id:'row_'+n,hash:createHash('sha256').update(mes).digest('hex')}});
const wrap=(text,ops)=>'<ru>'+text+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+text+'</details></en>';
function make(n){
 const rows=[],facts=[],volumes=[],sourceTexts=[];
 const anchors=[
 add('cobalt_seal','knowledge','Ada North read the secret note: the cobalt wax seal identifies the lost observatory ledger; she alone knows the exact marking.',['Ada North']),
 add('ada_allergy','health','Ada North has an enduring allergic reaction to cedar pollen; she must avoid direct exposure.',['Ada North','Bela South'],{lifetime:'persistent'}),
 add('return_silver_key','task','Ada North must return the borrowed silver observatory key to Bela South by the agreed date.',['Ada North','Bela South'],{due:{date:'2007-03-30',time:'16:00'},slot:'obligation:ada:return-silver-key'}),
 add('ada_camera','item','Ada North currently owns and carries a green camera with a brass clasp; it remains in her satchel.',['Ada North'],{lifetime:'persistent'})
 ];
 let c=0;
 function emit(text,ops){const ref=makeRow(rows.length,'<mobile_header location="Scene '+Math.floor(rows.length/24)+'" time="12:00" date="2007-03-01" />'+wrap(text,ops));rows.push(ref);sourceTexts.push(text);if(n>4&&ops.length&&rows.length%6===0){const o=ops[0];if(o.op==='ADD')facts.push({id:'f_'+o.id,kind:'genesis',scope:'current',category:o.kind==='knowledge'?'secret':'event',text:o.text,quote:text,source:ref._memoryRef,hidden:true,knows:o.known,message:rows.length});}}
 for(let turn=0;rows.length<n;turn++){
  rows.push(makeRow(rows.length,'The next ordinary scene takes place; the player asks about the conversation or task.',true));sourceTexts.push('Player asks about the scene.');
  if(rows.length>=n)break;
  if(turn<anchors.length){const a=anchors[turn];emit(a.text,[a]);continue}
  const ops=[];for(let op=0;op<(turn%7===0?2:1);op++){
   const k=distribution[(c*37)%distribution.length],i=c++,a=cast[(Math.floor(turn/12)*2)%cast.length],b=cast[(Math.floor(turn/12)*2+1)%cast.length],place=places[i%places.length],item=objects[i%objects.length],detail='number '+String(1000+i);
   let text,extra={};
   switch(k){
    case 'knowledge':text=a+' independently learned the '+detail+' inventory clue in the '+place+' from a letter shown by '+b+'. The document mentioned a '+item+' and named the keeper on duty; this knowledge belongs to the two actual participants.';break;
    case 'state':text=i%3===0?a+' delivered the '+item+' package '+detail+' at the '+place+' and thanked '+b+' for the visit.':a+' remains responsible for the condition marked '+detail+' at the '+place+', with its explicit restriction on access to the '+item+'; '+b+' knows the arrangement.';if(i%3!==0)extra.lifetime='persistent';break;
    case 'item':text=a+' acquired a distinct '+item+' marked '+detail+' from '+b+' at the '+place+'. It remains in '+a+'’s possession until an explicit transfer or loss.';extra.lifetime='persistent';break;
    case 'relationship':text=a+' and '+b+' established a recurring habit of discussing the '+item+' exhibit '+detail+' at the '+place+' in quiet conversation, with a mutually confirmed boundary on interference.';extra.lifetime='persistent';break;
    case 'thread':text=a+' wondered about the mysterious '+item+' clue '+detail+' in the '+place+' and intends to investigate when a suitable opportunity arises.';break;
    case 'health':text=a+' sustained a separate injury marked '+detail+' in the '+place+' and currently receives care from '+b+'; recovery has not yet been established.';extra.lifetime='persistent';break;
    case 'preference':text=a+' explicitly prefers the '+item+' motif '+detail+' for a recurring creative project at the '+place+' and told '+b+' about that preference.';break;
    case 'belief':text=a+' privately suspects the '+item+' clue '+detail+' found at the '+place+' might be a misleading clue, not a confirmed fact.';break;
    default:text=a+' explicitly established a distinctive skill '+detail+' in the '+place+' during work with '+b+', using the '+item+'.';break;
   }
   ops.push(add('detail_'+i,k,text,[a,b],extra));
  }
  emit(ops.map(o=>o.text).join(' '),ops);
 }
 for(let i=0;i+80<=rows.length-16;i+=80){const part=rows.slice(i,i+80);volumes.push({id:'v'+i,title:'Book '+i,from:i+1,to:i+80,approvedAt:'reviewed',source:part.map(r=>r._memoryRef),text:'# Narrative Chronicle\n'+sourceTexts.slice(i,i+80).map((t,j)=>'- [m'+(i+j+1)+'] '+t.slice(0,100)).join('\n')})}
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,worldPulseEnabled:true,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes,facts:facts.filter(f=>f.message<=volumes.at(-1)?.to)};
 return {rows,memory,covered:new Set(volumes.flatMap(v=>v.source.map(r=>r.id)))};
}

test('a dense 1000-message scene-local chronicle fits 24k and retrieves an old precise cue without dropping current health or obligation',()=>{
 const {rows,memory}=make(1000);
 const before=JSON.stringify({rows,memory});
 const cue='Ada North asks Bela South about the cobalt wax seal. She needs to keep her cedar pollen allergy and the borrowed silver key in mind.';
 const c=compile({rows,memory,preset:defaultPreset(),persona:{name:'Ada North'},settings:{context:120000,output:3000,recapOnly:true,recapDepth:4},draft:cue});
 const wp=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
 assert.equal(c.blocked,false,c.warnings.join('\n'));
 assert(c.budget.memoryBudget.delivered<=24000);
 for(const id of ['cobalt_seal','ada_allergy','return_silver_key'])assert(wp.includes('"'+id+'"'),id);
 assert(c.memory.worldPulse.coldHand.remoteActiveDeferred>0);
 assert.equal(JSON.stringify({rows,memory}),before);
});

test('1529-message hand leaves materially more room for verified facts without stripping a single protected journal claim',()=>{
 const {rows,memory}=make(1529),before=JSON.stringify({rows,memory});
 const cue='Ada North asks Bela South about the cobalt wax seal. She needs to keep her cedar pollen allergy and the borrowed silver key in mind.';
 const c=compile({rows,memory,preset:defaultPreset(),persona:{name:'Ada North'},settings:{context:120000,output:3000,recapOnly:true,recapDepth:4},draft:cue});
 const wp=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
 assert.equal(c.blocked,false,c.warnings.join('\n'));assert(c.budget.memoryBudget.delivered<=24000);
 assert(c.memory.worldPulse.metabolism.groupActiveSchemas);assert(c.memory.worldPulse.metabolism.groupSchemaSavings>1000);
 assert(c.budget.layers.verified>=2500);assert(c.memory.evidence.factSelection.selected>=20);
 for(const id of ['cobalt_seal','ada_allergy','return_silver_key','ada_camera'])assert(wp.includes('"'+id+'"'),id);
 assert.equal(JSON.stringify({rows,memory}),before);
});
