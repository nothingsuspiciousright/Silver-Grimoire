import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {evidenceAction,evidenceProjection} from '../lib/evidence-core.js';
import {auditFingerprint,parseAuditResponse} from '../lib/astral-auditor.js';
const row=(i,p,ops=[])=>{const mes='<ru>'+p+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>They continued.</details></en>';return{mes,extra:{generation_identity:{user:'Reader'}},_memoryRef:{id:'object-state-'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
const prior='Alice and Boris saw the security key K-731 resting in the desk drawer.';
const moved='In front of Alice, Carol took the same security key K-731 from the desk drawer and placed it in the archive safe.';
const movedAgain='In front of Carol, Dana took the same security key K-731 from the archive safe and placed it in the sealed cabinet.';
const other='Boris saw a second security key K-732 resting in the desk drawer.';
const source=[prior,moved,movedAgain,other,'A bell rings.','The gate closes.'];
const slot=['object:security-key:location','object:archive-security-key:custody','object:sealed-security-key:location','object:second-security-key:location'];
const holders=[['Alice','Boris'],['Alice','Carol'],['Carol','Dana'],['Boris']];
const refs=rows=>rows.map(r=>r._memoryRef),read=rows=>async ref=>rows.find(r=>ref?.id===r._memoryRef.id&&ref?.hash===r._memoryRef.hash);
const run=(s,rows)=>compile({rows,memory:s,preset:defaultPreset(),settings:{context:100000,output:15000},draft:'Where is security key K-731 now?',persona:{name:'Reader'}});
const line=(c,p)=>c.messages.flatMap(m=>String(m.content??'').split('\n')).filter(x=>x.startsWith('ANIMA')&&x.includes(p));
const approved=(c,rel={})=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified original observation.',privacy:'restricted',confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote})),...rel});
const relation=(old,message,quote)=>({objectSupersession:{from:old.id,fromFingerprint:auditFingerprint(old),proof:{message,quote}}});
async function fixture({bad=null,chain=false,second=false,firstSlot=slot[0],alternate=false,newSlot=slot[1]}={}){
 const rows=source.map((s,i)=>row(i,s,alternate&&i===1?[{op:'BRANCH',id:'other'}]:alternate&&i===5?[{op:'BRANCH',id:'main'}]:[])),r=refs(rows),reader=read(rows);
 let s={...emptyMemory(),mode:'chronicle',budget:24000,recent:1,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true}};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:4},r,reader);s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'# Chronicle\n[m1] First storage.\n[m2] Transfer.\n[m3] Later.\n[m4] A different item.'},r,reader);s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},r,reader);
 const add=async(i,customSlot=slot[i])=>{await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:i+1,to:i+1,items:[{kind:'anima',category:'object',scope:'current',message:i+1,quote:source[i],text:source[i],slot:customSlot,hidden:true,knows:holders[i]}]},r,reader);return s.candidates.at(-1)};
 const apply=async(c,rel)=>evidenceAction(s,{type:'evidence-audit',items:[approved(c,rel)]},r,reader);
 await apply(await add(0,firstSlot));const old=s.facts[0];
 let link=relation(old,2,moved);if(bad==='missing')link={};if(bad==='fingerprint')link.objectSupersession.fromFingerprint='0'.repeat(64);if(bad==='proof')link.objectSupersession.proof.quote='Fabricated handoff.';if(bad==='message')link.objectSupersession.proof.message=1;
 await apply(await add(1,newSlot),link);
 if(chain)await apply(await add(2),relation(s.facts[1],3,movedAgain));
 if(second)await apply(await add(3));
 return{s,rows,old};
}
test('same-item explicit reviewed handoff projects previous value as historical without revealing the new custodian to the old audience',async()=>{
 const{s,rows,old}=await fixture({second:true});assert.equal(s.facts.length,3);assert.equal(s.evidenceQuarantine.length,0);
 assert.equal(s.facts[1].objectSupersession?.from,old.id);const before=JSON.stringify(s),p=run(s,rows);
 assert.equal(p.blocked,false);assert.ok(line(p,prior).some(l=>l.includes('HISTORICAL LAST-KNOWN')&&l.includes('Alice, Boris')&&!l.includes('Carol')),JSON.stringify(line(p,prior)));
 assert.ok(line(p,moved).some(l=>!l.includes('HISTORICAL')&&l.includes('Alice, Carol')&&!l.includes('Boris')));
 assert.ok(line(p,other).some(l=>!l.includes('HISTORICAL')&&l.includes('Boris')));assert.equal(p.memory.evidence.objectSupersession.historical,1);assert.equal(JSON.stringify(s),before);assert.ok(p.budget.memoryBudget.delivered<=24000);
});
test('chains, changed sources and wrong references cannot resurrect or demote unrelated facts',async()=>{
 const{s,rows}=await fixture({chain:true});const p=run(s,rows);
 assert.equal(p.memory.evidence.objectSupersession.historical,2);assert.ok(line(p,prior).some(l=>l.includes('HISTORICAL')));assert.ok(line(p,moved).some(l=>l.includes('HISTORICAL')));
 assert.ok(line(p,movedAgain).some(l=>!l.includes('HISTORICAL')));
 for(const bad of ['missing','fingerprint','proof','message']){
  const x=await fixture({bad});const c=run(x.s,x.rows);assert.equal(x.s.facts.length,2,bad);assert.equal(x.s.facts[1].objectSupersession,undefined,bad);assert.ok(line(c,prior).some(l=>!l.includes('HISTORICAL')),bad);
 }
 const own=await fixture({firstSlot:'object:security-key:ownership'});assert.equal(own.s.facts[1].objectSupersession,undefined);
 const differentSerial=await fixture({firstSlot:'object:security-key-731:location',newSlot:'object:archive-security-key-732:custody'});assert.equal(differentSerial.s.facts[1].objectSupersession,undefined);assert.equal(differentSerial.s.facts.length,2);
 const old=s.facts[0],n=s.facts[1],map=new Map(rows.map((r,index)=>[r._memoryRef.id,{row:r,hash:r._memoryRef.hash,index}]));
 const changed=row(1,'It is a different key.');const tampered=new Map(map);tampered.set(n.source.id,{row:changed,hash:n.source.hash,index:1});assert.equal(evidenceProjection([old,n],tampered).objectSuperseded.length,0);
 assert.equal(evidenceProjection([old,n],new Map([[old.source.id,map.get(old.source.id)]])).objectSuperseded.length,0);
});
test('optional relation parser drops invalid metadata without affecting independent approval',()=>{
 const id='candidate',base={id,decision:'approve',reason:'Original observation.'};
 const good=parseAuditResponse(JSON.stringify({decisions:[{...base,objectSupersession:{from:'previous',proof:{message:2,quote:moved}}}]}),[id])[0];
 assert.equal(good.objectSupersession.from,'previous');
 const bad=parseAuditResponse(JSON.stringify({decisions:[{...base,objectSupersession:{from:id,proof:{message:2,quote:moved}}}]}),[id])[0];
 assert.equal(bad.objectSupersession,undefined);
});

test('a supersession in an alternate timeline does not demote the main timeline original',async()=>{
 const{s,rows}=await fixture({alternate:true});const p=run(s,rows);
 assert.equal(p.blocked,false);
 assert.ok(line(p,prior).some(l=>!l.includes('HISTORICAL LAST-KNOWN')),JSON.stringify(line(p,prior)));
 assert.equal(line(p,moved).length,0);
 assert.notEqual(p.memory.evidence.objectSupersession?.historical,1);
});

test('public cross-slot historical custody is recalled with the exact later state, not left as a quiet-scene orphan',async()=>{
 const former='At the public inventory, Ada placed the jade flute behind the cedar screen.';
 const current='At the public inventory, Lark received the very same jade flute from Ada and put it on the piano.';
 const rows=Array.from({length:20},(_,i)=>row(i,i===0?former:i===1?current:'Rain fell outside the station.'));
 const r=refs(rows),reader=read(rows);let s={...emptyMemory(),mode:'chronicle',recent:2,budget:24000,sharedAllocatorEnabled:true,prevolumeNotesEnabled:true,stableConfig:{enabled:true,living:true}};
 for(const [from,to] of [[1,6],[7,12],[13,18]]){s=await memoryAction(s,{type:'volume-draft',from,to},r,reader);s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'# Narrative Chronicle\nOrdinary work and conversation.'},r,reader);s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},r,reader)}
 for(const [message,text,stateKey] of [[1,former,'object:jade-flute:location'],[2,current,'object:inventory-flute:custody']]){
  await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:message,to:message,items:[{kind:'anima',category:'object',scope:'current',message,quote:text,text,slot:stateKey,hidden:false,knows:[]}]},r,reader);
  const c=s.candidates.at(-1),d={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Exact original',privacy:'public'};if(message===2)d.objectSupersession={from:s.facts[0].id,fromFingerprint:auditFingerprint(s.facts[0]),proof:{message,quote:text}};await evidenceAction(s,{type:'evidence-audit',items:[d]},r,reader);
 }
 assert(s.facts[1].objectSupersession);const before=JSON.stringify(s),wire=q=>{const c=compile({rows,memory:s,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:64000,output:8000},draft:q});assert(!c.blocked);assert(c.budget.memoryBudget.delivered<=24000);return c.messages.map(m=>m.content).join('\n')};
 const quiet=wire('Ada sits with tea.');assert(!quiet.includes(former));assert(!quiet.includes(current));
 const past=wire('Where originally was the jade flute behind the cedar screen?');assert(past.includes(former));assert(past.includes(current));assert.match(past,/HISTORICAL ANIMA[^\n]*LATER VERIFIED PUBLIC STATE/);
 const hint=wire('Where was the jade flute behind the cedar screen?');assert(hint.includes(former));assert(hint.includes('ANIMA · object · STATE KEY: object:inventory-flute:custody · '+current));
 assert.equal(JSON.stringify(s),before);
});
