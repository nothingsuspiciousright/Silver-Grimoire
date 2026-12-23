import test from 'node:test';
import assert from 'node:assert/strict';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory,recapEnvelope} from '../lib/memory-core.js';
import {literaryRecap,stripMemoryNotes} from '../public/recap-notes.js';
import {readNominaMarkers} from '../lib/nomina.js';

test('ordinary Chronicle compilation requests name-use observations in the existing invisible envelope',()=>{
 const rows=[{mes:'<ru>Ada entered.</ru><en><details closed><summary>recap</summary>Ada arrived.</details></en>',_memoryRef:{id:'a',hash:'h'}}];
 const p=compile({rows,memory:{...emptyMemory(),mode:'chronicle',budget:24000,recent:1},preset:defaultPreset(),settings:{context:64000,output:1000},draft:'What shall I call you?'});
 assert.equal(p.blocked,false);
 const text=p.messages.map(m=>m.content).filter(x=>typeof x==='string').join('\n');
 assert.match(text,/NOMINA \{"source":"self","canonical":/);
 assert.match(text,/giverRole speaker\/creator\/unknown/);
 assert.match(text,/A private nickname or real name is relationship-specific knowledge/);
 assert.match(text,/one annotation per line/);
});
test('mixed SC_MEMORY envelope accepts name variant, ECHO and private psychology; technical naming stays invisible',()=>{
 const quote='Ada said to Bea: "My real name is Liora."';
 const note='NOMINA '+JSON.stringify({source:'self',canonical:'Ada',variant:'Liora',kind:'real-name',giver:'Ada',giverRole:'speaker',quote,lang:'en',scope:'current',hidden:true,knows:['Ada','Bea']});
 const mes='<ru>'+quote+'</ru>\n<!--SC_MEMORY\nINTERIOR [BELIEF | owner: Bea | known: Bea]: Bea suspected the name mattered.\n'+note+'\nECHO '+JSON.stringify({source:'self',quote:'My real name is Liora.',speaker:'Ada',addressee:'Bea',context:'private exchange',significance:'real name disclosed',scope:'current',hidden:true,knows:['Ada','Bea']})+'\n-->\n<en><details closed><summary>recap</summary>Ada introduced herself.</details></en>';
 const env=recapEnvelope(mes);assert.ok(env.notes&&!env.noteError);
 const [marker]=readNominaMarkers({message:1,row:{mes}});
 assert.equal(marker.kind,'real-name');assert.deepEqual(marker.knows,['Ada','Bea']);assert.equal(marker.giver,'Ada');
 assert.doesNotMatch(stripMemoryNotes(mes),/NOMINA \{/);
 assert.equal(literaryRecap('A recap.\n'+note+'\nA second sentence.'),'A recap.\nA second sentence.');
});
