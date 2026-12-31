import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {candidatePacket} from '../lib/candidate-contract.js';
import {buildAuditInput} from '../lib/evidence-service.js';
import {auditFingerprint,parseAuditResponse} from '../lib/astral-auditor.js';
import {awarenessVersion,originAwarenessSubjects,chronosEnabled} from '../lib/chronos.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
const q='Ada North read the public notice announcing the silver telescope exhibition.';
const entities=[{id:'ada',en:'Ada North',ru:'Ада Норт'},{id:'bea',en:'Bea South',ru:'Беа Саут'}];
const row=(i,mes,extra={})=>({mes,_memoryRef:{id:'r'+i,hash:'h'+i},...extra});
const rows=[row(0,'<ru>'+q+'</ru><en>Ada North read a notice.</en>'),row(1,'<ru>Bea South stood nearby.</ru><en>Bea stood nearby.</en>'),row(2,'<ru>Ada North returned to the library.</ru><en>Ada returned.</en>')];
const refs=rows.map(r=>r._memoryRef),read=async r=>rows.find(x=>x._memoryRef.id===r.id);
const fresh=()=>({...emptyMemory(),mode:'chronicle',worldPulseEnabled:true,sharedAllocatorEnabled:true,recent:2,budget:24000,stableConfig:{enabled:false,living:true},epochConfig:{enabled:true,target:40},evidenceConfig:{genesis:true,anima:true},entities});
const candidate=(i,text,extra={})=>({kind:'genesis',message:i,quote:text,text,category:'event',scope:'current',hidden:false,knows:[],...extra});
const n={async *contextRows(){yield* rows}};
const body={story:'s',context:100000,maxOutput:16000,auditOnly:true};
const counter={method:'fixture',measure:async msgs=>JSON.stringify(msgs).length/3};
const proof=(subject,quote=q,message=1)=>({subject,state:'known',basis:'read',message,quote});
async function batch(memory=fresh(),items=[candidate(1,q)]){return memoryAction(memory,{type:'evidence-batch',origin:'model',from:1,to:rows.length,items},refs,read)}
async function verdict(s,proofs,extra={}){const c=s.candidates[0];return memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Source-supported public event',awarenessProofs:proofs,...extra}]},refs,read)}

test('public extraction can retain empty knows and offer a source-bound origin observation with Deep Archive off',async()=>{
 const packet=candidatePacket({items:[candidate(1,q)],questions:[]});
 assert.equal(packet.items[0].hidden,false);assert.deepEqual(packet.items[0].knows,[]);
 // Contradictory privacy fields must still become restricted; never reinterpret
 // a private audience as a public awareness proposal.
 const privatePacket=candidatePacket({items:[candidate(1,q,{knows:['Ada North']})],questions:[]});
 assert.equal(privatePacket.items[0].hidden,true);
 const s=await batch(),c=s.candidates[0];assert(chronosEnabled(s));
 assert.deepEqual(originAwarenessSubjects(c,rows[0],entities),['Ada North']);
 const request=await buildAuditInput(n,body,counter,{revision:1,messages:rows.length,memory:s});
 const claim=JSON.parse(request.messages[1].content).candidates[0];
 assert.deepEqual(claim.knows,[]);assert.deepEqual(claim.awarenessSubjects,['Ada North']);
 assert.match(request.messages[0].content,/awarenessSubjects is supplied/);
 const parsed=parseAuditResponse(JSON.stringify({decisions:[{id:c.id,decision:'approve',reason:'Read the notice',privacy:'public',awarenessProofs:[proof('Ada North')]}]}),[c.id]);
 assert.equal(parsed[0].awarenessProofs.length,1);
 const result=await verdict(s,parsed[0].awarenessProofs);
 const f=result.facts[0];assert.equal(f.hidden,false);assert.deepEqual(f.knows,[]);assert.equal(f.permissionProof,undefined);
 assert.equal(f.individualAwareness.length,1);
 assert.equal(f.individualAwareness[0].version,awarenessVersion(f));
 assert.equal(result.evidenceReport.results[0].awarenessCount,1);
 const cpl=compile({rows,memory:result,preset:defaultPreset(),draft:'Ada North asked about the silver telescope exhibition.',settings:{context:100000,output:16000}});
 assert(!cpl.blocked);const text=cpl.trace.flatMap((t,i)=>t.source==='memory:verified'?[cpl.messages[i].content]:[]).join('\n');
 assert.match(text,/Ada North read the public notice announcing the silver telescope exhibition\.[^\n]*CHRONOS/);
 assert.match(text,/"Ada North","known","m1","read"/);assert.match(text,/Missing names mean unknown/);
 assert(cpl.budget.memoryBudget.delivered<=result.budget);
});

test('origin observations reject hidden, guessed, later, repeated, ambiguous and nonoriginal locators without blocking fact approval',async()=>{
 const s=await batch(),c=s.candidates[0];
 const no=await verdict(s,[proof('Bea South'),proof('Ada North','Ada North read a notice.'),proof('Ada North','Ada North returned to the library.',3),proof('Ada North','Ada North')]);
 assert.equal(no.facts.length,1);assert.equal(no.facts[0].individualAwareness,undefined);
 const hidden=await verdict(s,[proof('Ada North')],{privacy:'restricted',confirmedKnows:[],permissionProof:[]});
 assert.equal(hidden.facts[0].hidden,true);assert.equal(hidden.facts[0].individualAwareness,undefined);
 const dup=await verdict(s,[proof('Ada North'),proof('Ada North')]);assert.equal(dup.facts[0].individualAwareness.length,1);
 assert.deepEqual(originAwarenessSubjects(c,rows[0],[...entities,{id:'different',en:'Ada North',ru:'Ада Норт'}]),[]);
 assert.deepEqual(originAwarenessSubjects(c,{...rows[0],mes:rows[0].mes.replace(q,q+' '+q)},entities),[]);
 assert.deepEqual(originAwarenessSubjects(c,{...rows[0],is_hidden:true},entities),[]);
 assert.deepEqual(originAwarenessSubjects(c,{...rows[0],mes:rows[0].mes.replace('<ru>','<ru>[FLASHBACK]\n')},entities),[]);
 assert.deepEqual(originAwarenessSubjects({...c,hidden:true,knows:[]},rows[0],entities),[]);
 assert.deepEqual(originAwarenessSubjects({...c,text:'Bea South read the notice.'},rows[0],entities),[]);
 const small=await buildAuditInput(n,{...body,maxOutput:512},counter,{revision:1,messages:rows.length,memory:s});
 assert.equal(JSON.parse(small.messages[1].content).candidates[0].awarenessSubjects,undefined);
 assert.equal(small.candidates.length,1);
 for(const off of [{epochConfig:{enabled:false}},{memoryPaused:true},{worldPulseEnabled:false},{evidenceConfig:{genesis:true,anima:false}}]){
  const m={...s,...off};assert(!chronosEnabled(m));
  const packet=await buildAuditInput(n,body,counter,{revision:1,messages:rows.length,memory:m});
  assert.equal(JSON.parse(packet.messages[1].content).candidates[0].awarenessSubjects,undefined);
 }
});

test('later source-local Chronos review works with epochs on, Deep Archive off, without enabling graph inference',async()=>{
 const first=await batch(),reviewed=await verdict(first,[proof('Ada North')]),target=reviewed.facts[0],version=awarenessVersion(target);
 const later='Ada North told Bea South about the public silver telescope notice.';
 const observation={op:'AWARENESS',version,subject:'Bea South',state:'known',basis:'told',quote:later};
 const nextRows=[rows[0],row(1,'<ru>'+later+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([observation])+'-->\n<en><details><summary>recap</summary>'+later+'</details></en>')];
 const nextRefs=nextRows.map(r=>r._memoryRef),nextRead=async r=>nextRows.find(x=>x._memoryRef.id===r.id);
 const m=await memoryAction(reviewed,{type:'evidence-batch',origin:'model',from:2,to:2,items:[candidate(2,later)]},nextRefs,nextRead);
 const packet=await buildAuditInput({async *contextRows(){yield* nextRows}},body,counter,{revision:2,messages:2,memory:m});
 const p=JSON.parse(packet.messages[1].content),o=p.candidates[0].chronosOptions?.[0];
 assert(o);assert.equal(o.subject,'Bea South');assert.equal(o.target,target.id);
 assert.equal(p.graphEarlier,undefined);
 const c=m.candidates[0],saved=await memoryAction(m,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Source confirms disclosure',awarenessConfirmations:[{key:o.key,target:o.target,version:o.version}]}]},nextRefs,nextRead);
 const f=saved.facts.find(f=>f.id===target.id);
 assert.deepEqual(f.knows,[]);assert.equal(f.individualAwareness.length,2);
 assert.equal(f.text,target.text);assert.equal(saved.evidenceReport.results[0].awarenessConfirmed,1);
});
