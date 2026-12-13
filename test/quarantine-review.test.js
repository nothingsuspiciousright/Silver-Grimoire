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


test('review lists newest story sources first without changing stored audit order',async()=>{
 const {newestEvidenceForReview}=await import('../lib/evidence-core.js');
 const s=await fixture(),[a,b,c]=s.candidates;
 // Stored message numbers can be stale after insertion or deletion.
 const records=[{...a,message:99},{...c,message:1},{...b,message:2},{id:'missing',source:{id:'deleted',hash:'x'},message:500}];
 const memory={...s,candidates:records,evidenceQuarantine:[...records].reverse()};
 const view=newestEvidenceForReview(memory,refs);
 assert.deepEqual(view.candidates.map(x=>x.id),[c.id,b.id,a.id,'missing']);
 assert.deepEqual(view.evidenceQuarantine.map(x=>x.id),[c.id,b.id,a.id,'missing']);
 assert.deepEqual(memory.candidates.map(x=>x.id),[a.id,c.id,b.id,'missing']);
 const shifted=newestEvidenceForReview(memory,[refs[2],refs[0],refs[1]]);
 assert.deepEqual(shifted.candidates.map(x=>x.id),[b.id,a.id,c.id,'missing']);
 const ambiguous=newestEvidenceForReview(memory,[...refs,refs[2]]);
 assert.deepEqual(ambiguous.candidates.map(x=>x.id),[b.id,a.id,c.id,'missing']);
});


test('technical verdict recovery is explicit, preserves sources and requires a new audit',async()=>{
 const s=await fixture(),[a,b,c]=s.candidates;
 await evidenceAction(s,{type:'evidence-audit',items:[{...audit(a),reason:'Public knowledge classification required; original supports event'},audit(b,'reject'),audit(c)]},refs,read);
 await evidenceAction(s,{type:'evidence-requeue-verdict-repair'},refs,read);
 assert.equal(s.facts.length,0);assert.deepEqual(s.candidates.map(x=>[x.id,x.recoveryPending]),[[a.id,true]]);
 assert.deepEqual(s.evidenceQuarantine.map(x=>x.id),[b.id,c.id]);assert.equal(s.candidates[0].quote,a.quote);
 assert.equal(s.evidenceAuditLog.some(x=>x.id===a.id&&x.status==='quarantine'),true);
 const {automaticAuditOffer}=await import('../public/memory-live.js');
 assert.equal(automaticAuditOffer(s,{continuation:true}),null);
 await evidenceAction(s,{type:'evidence-audit',items:[{...audit(s.candidates[0],'approve'),privacy:'public'}]},refs,read);
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].id,a.id);assert.equal(s.facts[0].recoveryPending,undefined);
});
test('technical recovery retains stale sources and does not restore semantic rejects',async()=>{
 const s=await fixture(),[a,b,c]=s.candidates;
 await evidenceAction(s,{type:'evidence-audit',items:[{...audit(a),reason:'State or permission proof was not supplied in original prose; incomplete'},audit(b,'reject'),audit(c)]},refs,read);
 await evidenceAction(s,{type:'evidence-requeue-verdict-repair'},[{...refs[0],hash:'changed'},...refs.slice(1)],read);
 assert.equal(s.candidates.length,0);assert.equal(s.evidenceQuarantine.length,3);assert.equal(s.evidenceReport.results[0].status,'retained');
});


test('archive recovery rechecks both deferred and rejected candidates once and preserves verified support',async()=>{
 const s=await fixture(),[a,b,c]=s.candidates;
 await evidenceAction(s,{type:'evidence-audit',items:[audit(a),audit(b,'reject'),audit(c)]},refs,read);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,read);
 assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.candidates.length,3);
 assert(s.candidates.every(x=>x.recoveryPending&&x.recoveryReason));
 const recovered=s.candidates.find(x=>x.id===c.id);
 await evidenceAction(s,{type:'evidence-audit',items:[{...audit(recovered,'approve'),privacy:'public',supportProof:[{message:1,quote:'The key was found.'}]}]},refs,read);
 assert.equal(s.facts.length,1);assert.equal(s.facts[0].support[0].source.id,'one');assert.equal(s.facts[0].recoveryPending,undefined);
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(x=>audit(x,'reject'))},refs,read);
 assert.equal(s.candidates.length,0);assert.equal(s.evidenceQuarantine.length,2);
 assert(s.evidenceQuarantine.every(x=>!x.recoveryPending));
});
