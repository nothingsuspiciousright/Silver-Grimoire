import test from 'node:test';
import assert from 'node:assert/strict';
import {psycheCitation,mirrorIssue} from '../lib/psyche-mirror.js';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {buildAuditInput} from '../lib/evidence-service.js';
const belief='HIDDEN [BELIEF | owner: Ada | known: Ada]: Suspected Bea had lied.';
const unknown='UNRESOLVED [subject: Ada | thread: letter]: Sender unknown.';
const original='Ada privately decided that she would no longer trust Bea, and maintained that decision for months.';
const rows=[{mes:'<ru>Ordinary story.</ru><en>'+belief+'\n'+unknown+'</en>',_memoryRef:{id:'r1',hash:'h1'}},{mes:'<ru>'+original+'</ru><en>Ada reconsidered.</en>',_memoryRef:{id:'r2',hash:'h2'}}];
const refs=rows.map(r=>r._memoryRef),read=async r=>rows.find(x=>x._memoryRef.id===r.id);
const item=(message,quote,extra={})=>({kind:'genesis',category:'event',scope:'current',message,quote,text:quote,...extra});
const verdict=(c,extra={})=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Reviewed',...extra});
async function prepare(items){return memoryAction({...emptyMemory(),mode:'chronicle'},{type:'evidence-batch',origin:'model',from:1,to:2,items},refs,read)}
test('Mirror detects recap psychology without mistaking ordinary original text or user quotes for annotations',()=>{
 assert.deepEqual(psycheCitation(rows[0],'Suspected Bea had lied.').kinds,['belief']);
 assert.deepEqual(psycheCitation(rows[0],unknown).kinds,['unresolved']);
 assert.equal(psycheCitation(rows[0],'Ordinary story.'),null);
 assert.equal(psycheCitation({...rows[0],is_user:true},belief),null);
 assert.equal(mirrorIssue({kind:'genesis',quote:belief},rows[0]).startsWith('Mirror:'),true);
});
test('auditor cannot promote a psychological annotation to an objective fact, even with approve',async()=>{
 let s=await prepare([item(1,'Suspected Bea had lied.',{text:'Bea lied.'}),item(1,unknown,{text:'The sender was Bea.'})]);
 s=await memoryAction(s,{type:'evidence-audit',items:s.candidates.map(c=>verdict(c))},refs,read);
 assert.equal(s.facts.length,0);assert.equal(s.evidenceQuarantine.length,2);assert.ok(s.evidenceQuarantine.every(x=>x.audit.reason.startsWith('Mirror:')));
});
test('manual approval cannot bypass Mirror; editing to an original citation remains possible',async()=>{
 let s=await prepare([item(1,belief)]);
 const c=s.candidates[0];s=await memoryAction(s,{type:'evidence-review',items:[{id:c.id,decision:'approve'}]},refs,read);
 assert.equal(s.facts.length,0);assert.equal(s.candidates.length,1);assert.equal(s.evidenceReport.results[0].status,'error');
});
test('psychological Anima requires original evidence, restricted scope and explicit slot',async()=>{
 const base={kind:'anima',category:'condition',slot:'condition:psyche:ada:trust-bea',hidden:true,knows:[]};
 let s=await prepare([item(1,belief,base),item(2,original,{...base,hidden:false}),item(2,original,base)]);
 s=await memoryAction(s,{type:'evidence-audit',items:s.candidates.map(c=>verdict(c,{confirmedKnows:[],permissionProof:[]}))},refs,read);
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].hidden,true);assert.equal(s.facts[0].quote,original);
 assert.equal(s.evidenceQuarantine.length,2);
});
test('existing Astral audit packet conditionally marks psychological citations and includes original prose',async()=>{
 const s=await prepare([item(1,belief)]);
 const packet=await buildAuditInput({async *contextRows(){yield* rows}},{story:'s',context:32000,maxOutput:1000},{measure:async m=>m.reduce((n,x)=>n+x.content.length,0)},{revision:1,messages:2,memory:s});
 const body=JSON.parse(packet.messages[1].content);
 assert.deepEqual(body.candidates[0].psycheCitation.kinds,['belief']);assert.match(packet.messages[0].content,/Mirror: candidates/);
 assert.ok(body.evidence[0].original||body.records[0].original);
});

test('Canon guard refuses a changed durable psyche state without explicit transition proof',async()=>{
 const old='Ada privately believed Bea had betrayed her.',next='Ada privately believed Bea was loyal to her.';
 const rows=[old,next].map((mes,i)=>({mes:'<ru>'+mes+'</ru>',_memoryRef:{id:'cg'+i,hash:'h'+i}})),refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 const make=(i,text)=>({kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:trust-bea',hidden:true,knows:['Ada'],text,quote:text,message:i+1});
 let s=await memoryAction({...emptyMemory(),mode:'chronicle'},{type:'evidence-batch',origin:'model',from:1,to:2,items:[make(0,old),make(1,next)]},refs,read);
 const candidates=[...s.candidates];
 const v=(c,extra={})=>verdict(c,{confirmedKnows:['Ada'],permissionProof:[{name:'Ada',message:c.message,quote:c.quote}],...extra});
 s=await memoryAction(s,{type:'evidence-audit',items:[v(candidates[0])]},refs,read);
 assert.equal(s.facts.length,1);
 const rejected=await memoryAction(s,{type:'evidence-audit',items:[v(candidates[1])]},refs,read);
 assert.equal(rejected.facts.length,1);assert.match(rejected.evidenceQuarantine.at(-1).audit.reason,/Canon guard/);
 const isolated=await memoryAction(s,{type:'evidence-audit',items:[v(candidates[1],{replacement:next,stateProof:{message:2,quote:next}})]},refs,read);
 assert.equal(isolated.facts.length,1);assert.match(isolated.evidenceQuarantine.at(-1).audit.reason,/independent original development/);
 const userRead=async ref=>({...await read(ref),is_user:ref.id===refs[1].id});
 const accepted=await memoryAction(s,{type:'evidence-audit',items:[v(candidates[1],{replacement:next,stateProof:{message:2,quote:next}})]},refs,userRead);
 assert.equal(accepted.facts.length,2);
});
test('Canon guard quarantines an exact private proposition reintroduced as a public event',async()=>{
 const text='The sealed letter described a private meeting.';
 const rows=[0,1].map(i=>({mes:'<ru>'+text+'</ru>',_memoryRef:{id:'cg'+i,hash:'h'+i}})),refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let s=await memoryAction({...emptyMemory(),mode:'chronicle'},{type:'evidence-batch',origin:'model',from:1,to:2,items:[item(1,text,{hidden:true,knows:[]}),item(2,text,{hidden:false,knows:[]})]},refs,read);
 const [a,b]=s.candidates;
 s=await memoryAction(s,{type:'evidence-audit',items:[verdict(a,{confirmedKnows:[],permissionProof:[]}),verdict(b,{privacy:'public'})]},refs,read);
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].hidden,true);assert.match(s.evidenceQuarantine.at(-1).audit.reason,/Canon guard/);
});

test('Canon guard permits gradual multi-source psychological development without requiring author confirmation',async()=>{
 const old='Ada privately distrusted Bea.',first='Ada let Bea guard the only key.',next='Ada privately began trusting Bea after her repeated loyalty.';
 const rows=[old,first,next].map((mes,i)=>({mes:'<ru>'+mes+'</ru>',_memoryRef:{id:'grad'+i,hash:'h'+i}})),refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 const make=(i,text,extra={})=>({kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:trust-bea',hidden:true,knows:['Ada'],text,quote:text,message:i+1,...extra});
 let s=await memoryAction({...emptyMemory(),mode:'chronicle'},{type:'evidence-batch',origin:'model',from:1,to:3,items:[make(0,old),make(2,next,{support:[{message:2,quote:first}]})]},refs,read);
 const [a,b]=s.candidates;
 const v=(c,extra={})=>verdict(c,{confirmedKnows:['Ada'],permissionProof:[{name:'Ada',message:c.message,quote:c.quote}],...extra});
 s=await memoryAction(s,{type:'evidence-audit',items:[v(a),v(b,{replacement:next,stateProof:{message:3,quote:next}})]},refs,read);
 assert.equal(s.facts.length,2);assert.equal(s.facts.at(-1).text,next);
});
