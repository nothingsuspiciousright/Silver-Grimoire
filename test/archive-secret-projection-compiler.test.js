import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

// Synthetic reviewed history, not a customer's story. The archive's ordinary
// single-source list contains a clipped secret despite the reviewed fact.
const secret='Ada North read the secret note: the cobalt wax seal identifies the lost observatory ledger; she alone knows the exact marking.';
const row=(i,text,ops=[])=>{
 const mes='<ru>'+text+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+text+'</details></en>';
 return {mes,_memoryRef:{id:'secret-copy-'+i,hash:createHash('sha256').update(mes).digest('hex')}};
};
test('compiler labels an exact clipped archive secret and keeps current revealed audience separate from the historical copy',()=>{
 const rows=Array.from({length:1500},(_,i)=>row(i,'An attendant catalogued exhibit '+i+' at the local museum.'));
 rows[1]=row(1,secret,[{op:'ADD',kind:'knowledge',id:'seal',text:secret,scope:'HIDDEN',known:['Ada North']}]);
 const volumes=[];
 for(let i=0;i+80<=rows.length-14;i+=80){
  const part=rows.slice(i,i+80),text='# Narrative Chronicle\n'+part.map((r,j)=>'- [m'+(i+j+1)+'] '+(i+j===1?secret.slice(0,100):'An attendant catalogued exhibit '+(i+j)+'.')).join('\n');
  volumes.push({id:'vol-'+i,title:'Book '+i,from:i+1,to:i+80,source:part.map(r=>r._memoryRef),text,approvedAt:'reviewed'});
 }
 const fact={id:'seal-fact',kind:'genesis',scope:'current',category:'secret',text:secret,quote:secret,source:rows[1]._memoryRef,hidden:true,knows:['Ada North'],message:2};
 const state={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,sharedAllocatorEnabled:true,worldPulseEnabled:true,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes,facts:[fact],entities:[{id:'a',en:'Ada North',ru:'Ada North',canonicalByUser:true},{id:'b',en:'Bela South',ru:'Bela South',canonicalByUser:true}]};
 const before=JSON.stringify({rows,state});
 const run=rs=>compile({rows:rs,memory:state,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft:'Ada North examined the cobalt wax seal and the lost observatory ledger.',storyFormat:true});
 const c=run(rows);assert(!c.blocked);assert.equal(c.memory.evidence.sharedAllocation.status,'selected');assert(c.memory.evidence.archiveSecretDuplicates.linesAnnotated>=1);
 const wire=c.messages.filter((m,i)=>c.trace[i]?.source?.startsWith('memory:')).map(m=>m.content).join('\n'),matches=wire.split('\n').filter(l=>l.includes('cobalt wax seal identifies'));
 assert(matches.length>0);assert(matches.every(l=>l.includes('HIDDEN')&&l.includes('Ada North')&&!l.includes('Bela South')),matches.join('\n'));
 const reveal=[...rows.slice(0,-1),row(rows.length-1,'Ada North explicitly told Bela South about the cobalt wax seal and the lost observatory ledger.',[{op:'REVEAL',id:'seal',known:['Bela South']}])];
 const later=run(reveal);assert(!later.blocked);
 const laterWP=later.messages.find(m=>m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
 assert(laterWP.split('\n').some(l=>l.includes('"seal"')&&l.includes('"HIDDEN"')&&l.includes('"Ada North"')&&l.includes('"Bela South"')));
 const historical=later.messages.flatMap(m=>m.content.split('\n')).filter(l=>l.includes('declared audience at cited event')&&l.includes('cobalt wax seal identifies'));
 assert(historical.every(l=>l.includes('HIDDEN · KNOWS: Ada North')&&!l.includes('Bela South')));
 assert.equal(JSON.stringify({rows,state}),before);
});
