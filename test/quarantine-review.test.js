import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory} from '../lib/memory-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
const refs=[{id:'one',hash:'a'},{id:'two',hash:'b'},{id:'three',hash:'c'}];
const read=async ref=>({mes:({one:'The key was found.',two:'The lantern was lit.',three:'The door opened.'})[ref.id]});
async function fixture(){
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:refs.map((r,i)=>({kind:'genesis',message:i+1,quote:['The key was found.','The lantern was lit.','The door opened.'][i],text:['A key was found','A lantern was lit','A door opened'][i],category:'event',scope:'current'}))},refs,read);
 return s;
}
const audit=(c,decision='quarantine')=>({id:c.id,fingerprint:auditFingerprint(c),decision,reason:'Needs human review'});
test('quarantine review is gated on completion, direct decisions preserve audit history and resolve checkpoints',async()=>{
 const s=await fixture(),[a,b,c]=s.candidates;
 await evidenceAction(s,{type:'evidence-audit',items:[audit(a),audit(b,'reject')]},refs,read);
 await assert.rejects(()=>evidenceAction(s,{type:'evidence-quarantine-review',items:[{id:a.id,decision:'approve'}]},refs,read),/Finish Astral Auditor/);
 await evidenceAction(s,{type:'evidence-audit',items:[audit(c)]},refs,read);
 await evidenceAction(s,{type:'evidence-quarantine-review',items:[{id:a.id,decision:'approve'},{id:b.id,decision:'approve'},{id:c.id,decision:'reject'}]},refs,read);
 assert.deepEqual(s.evidenceReport.results.map(x=>x.status),['approve','error','reject']);
 assert.deepEqual(s.facts.map(x=>[x.id,x.approval]),[[a.id,'manual-review']]);
 assert.deepEqual(s.evidenceQuarantine.map(x=>x.id),[b.id]);
 assert.equal(s.evidenceAuditLog.filter(x=>x.status==='quarantine').length,2);
 assert.equal(s.evidenceAuditLog.filter(x=>x.status==='manual-approved').length,1);
 await evidenceAction(s,{type:'evidence-quarantine-review',items:[{id:b.id,decision:'reject'}]},refs,read);
 assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.evidenceChecks[0].reviewed,true);
});
test('changed sources cannot be directly approved and remain quarantined',async()=>{
 const s=await fixture(),[a,b,c]=s.candidates;
 await evidenceAction(s,{type:'evidence-audit',items:[audit(a),audit(b),audit(c)]},refs,read);
 await evidenceAction(s,{type:'evidence-quarantine-review',items:[{id:a.id,decision:'approve'}]},[{...refs[0],hash:'changed'},...refs.slice(1)],read);
 assert.equal(s.evidenceReport.results[0].status,'error');assert.equal(s.facts.length,0);assert.equal(s.evidenceQuarantine.length,3);
});
