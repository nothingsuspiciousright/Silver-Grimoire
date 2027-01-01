import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory} from '../lib/memory-core.js';
import {evidenceAction,quarantineSources} from '../lib/evidence-core.js';
import {auditFingerprint,parseAuditResponse} from '../lib/astral-auditor.js';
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


test('recovery consolidates explicitly reviewed public same-source Anima paraphrases without rewriting existing facts',async()=>{
 const s={...emptyMemory(),mode:'chronicle'};
 const create=text=>({kind:'anima',message:2,quote:'The lantern was lit.',text,category:'object',scope:'current',slot:'object:lantern'});
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[create('The lantern is lit')]},refs,read);
 const old=s.candidates[0];await evidenceAction(s,{type:'evidence-audit',items:[{...audit(old,'approve'),privacy:'public'}]},refs,read);
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[create('The lantern had been lit')]},refs,read);
 const c=s.candidates[0];await evidenceAction(s,{type:'evidence-audit',items:[audit(c)]},refs,read);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,read);
 const reviewed=s.candidates[0],before=structuredClone(s.facts);
 await evidenceAction(s,{type:'evidence-audit',items:[{...audit(reviewed,'approve'),privacy:'public',historyOnly:true,replacement:reviewed.text,lifecycle:'unknown',uncertainty:'Later state unknown',consolidateWith:old.id,consolidateFingerprint:auditFingerprint(s.facts[0])}]},refs,read);
 assert.deepEqual(s.facts,before);assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.evidenceReport.results[0].status,'consolidated');assert.equal(s.evidenceReport.results[0].duplicateOf,old.id);
});

test('historical unknown state accepts exact earlier attached original without advancing primary; recounted scope repair is explicit',async()=>{
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[
 {kind:'anima',message:2,quote:'The lantern was lit.',text:'The key is found',category:'object',scope:'current',slot:'object:key',support:[{message:1,quote:'The key was found.'}]},
 {kind:'genesis',message:3,quote:'The door opened.',text:'The door opened earlier',category:'event',scope:'flashback',sourceMode:'recounted'}
 ]},refs,read);
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(c=>audit(c))},refs,read);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,read);
 const a=s.candidates.find(c=>c.kind==='anima'),g=s.candidates.find(c=>c.kind==='genesis');
 await evidenceAction(s,{type:'evidence-audit',items:[
 {...audit(a,'approve'),privacy:'public',historyOnly:true,lifecycle:'unknown',uncertainty:'Later fate unknown',replacement:'The key had been found.',stateProof:{message:1,quote:'The key was found.'}},
 {...audit(g,'approve'),privacy:'public',scopeCorrection:'current',replacement:'The door was reported to have opened earlier.',scopeProof:{message:3,quote:'The door opened.'}}
 ]},refs,read);
 assert.equal(s.facts.length,2);assert.equal(s.facts.find(c=>c.kind==='anima').source.id,'two');assert.equal(s.facts.find(c=>c.kind==='genesis').scope,'current');assert.equal(s.facts.find(c=>c.kind==='genesis').auditRevision.originalScope,'flashback');
});

test('recovery privacy repair binds original quote and retains earlier evidence when anchoring a disclosure',async()=>{
 const localRead=async ref=>({mes:({one:'<ru>Ada told the secret.</ru><en>Ada has a secret.</en>',two:'Ben answered Ada about the secret.',three:'<ru>A private letter arrived.</ru><en>Letter arrived.</en>'})[ref.id]});
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[
 {kind:'genesis',message:1,quote:'Ada has a secret.',text:'Ada told Ben the secret',category:'secret',scope:'current',hidden:true,knows:['Ada','Ben']},
 {kind:'genesis',message:3,quote:'Letter arrived.',text:'A private letter arrived',category:'event',scope:'current'}
 ]},refs,localRead);
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(c=>audit(c))},refs,localRead);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,localRead);
 const a=s.candidates.find(c=>c.hidden),b=s.candidates.find(c=>!c.hidden);
 await evidenceAction(s,{type:'evidence-audit',items:[
 {...audit(a,'approve'),privacy:'restricted',disclosureProof:{message:2,quote:'Ben answered Ada about the secret.'},confirmedKnows:['Ada','Ben'],permissionProof:[{name:'Ada',message:1,quote:'Ada told the secret.'},{name:'Ben',message:2,quote:'Ben answered Ada about the secret.'}]},
 {...audit(b,'approve'),privacy:'restricted',originalProof:{message:3,quote:'A private letter arrived.'},confirmedKnows:[],permissionProof:[]}
 ]},refs,localRead);
 assert.equal(s.facts.length,2);const secret=s.facts.find(c=>c.id===a.id);assert.equal(secret.source.id,'two');assert.equal(secret.support[0].source.id,'one');assert.equal(secret.knows.length,2);assert.equal(s.facts.find(c=>c.id===b.id).hidden,true);
});


test('compact covered disposition resolves same-source public duplicate without generating historical fields',async()=>{
 const s={...emptyMemory(),mode:'chronicle'};
 const item=text=>({kind:'anima',message:2,quote:'The lantern was lit.',text,category:'object',scope:'current',slot:'object:lantern'});
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[item('The lantern is lit')]},refs,read);
 const a=s.candidates[0];await evidenceAction(s,{type:'evidence-audit',items:[{...audit(a,'approve'),privacy:'public'}]},refs,read);
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[item('The lantern was lit')]},refs,read);
 await evidenceAction(s,{type:'evidence-audit',items:s.candidates.map(c=>audit(c))},refs,read);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,read);
 const c=s.candidates[0],old=s.facts[0],before=structuredClone(s.facts);
 const v={id:c.id,fingerprint:auditFingerprint(c),decision:'covered',coveredBy:old.id,coveredFingerprint:auditFingerprint(old),proof:{message:2,quote:'The lantern was lit.'},reason:'Equivalent state'};
 await evidenceAction(s,{type:'evidence-audit',items:[{...v,proof:{message:2,quote:'Fabricated proof'}}]},refs,read);
 assert.equal(s.candidates.length,1);assert.equal(s.evidenceReport.results[0].status,'error');
 await evidenceAction(s,{type:'evidence-audit',items:[v]},refs,read);
 assert.deepEqual(s.facts,before);assert.equal(s.candidates.length,0);assert.equal(s.evidenceReport.results[0].status,'consolidated');
});

test('redundant original proof is a no-op only for the same exact original and still needs a privacy verdict',async()=>{
 const s=await fixture(),[a,b,c]=s.candidates;
 const proof=(candidate,message,quote)=>({...audit(candidate,'approve'),privacy:'public',originalProof:{message,quote}});
 await evidenceAction(s,{type:'evidence-audit',items:[
  proof(a,1,a.quote),proof(b,2,'lantern was lit.'),proof(c,1,a.quote)
 ]},refs,read);
 assert.deepEqual(s.facts.map(f=>f.id),[a.id]);assert.equal(s.facts[0].quote,a.quote);
 assert.equal(s.facts[0].auditRevision,undefined);
 assert.deepEqual(s.evidenceQuarantine.map(q=>q.id),[b.id,c.id]);
 const other=await fixture(),[x]=other.candidates;
 await evidenceAction(other,{type:'evidence-audit',items:[{...audit(x,'approve'),originalProof:{message:1,quote:x.quote}}]},refs,read);
 assert.equal(other.facts.length,0);assert.equal(other.evidenceQuarantine[0].id,x.id);
});

test('manual approval repairs only exact original citations, keeping the audit trail and audience',async()=>{
 const rows=[{mes:'<ru>Ada closed the door.</ru><en>Ada shut it.</en>'},{mes:'<ru>She turned the key.</ru><en>Locked.</en>'}];
 const original=async ref=>rows[refs.indexOf(ref)];
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:2,items:[{kind:'genesis',message:2,quote:'Locked.',text:'Ada locked the door.',hidden:true,knows:[],category:'event',scope:'current',support:[{message:1,quote:'Ada shut it.'}]}]},refs,original);
 const c=s.candidates[0];
 await evidenceAction(s,{type:'evidence-audit',items:[audit(c)]},refs,original);
 const approve=citationProofs=>evidenceAction(s,{type:'evidence-quarantine-review',items:[{id:c.id,decision:'approve',citationProofs}]},refs,original);
 const first={message:1,quote:'Ada closed the door.'},last={message:2,quote:'She turned the key.'};
 for(const proofs of [undefined,[last],[first,{message:2,quote:'Locked.'}],[last,last],[first,{message:2,quote:'invented'}]]){
  await approve(proofs);
  assert.equal(s.evidenceReport.results[0].needsOriginal,true);
  assert.equal(s.facts.length,0);assert.equal(s.evidenceQuarantine.length,1);
 }
 const q=s.evidenceQuarantine[0];
 assert.deepEqual((await quarantineSources(q,refs,original)).missing.map(x=>x.text),[last.quote,first.quote]);
 await assert.rejects(quarantineSources(q,[refs[0],{...refs[1],hash:'changed'}],original),/Source changed/);
 await approve([first,last]);
 assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.facts[0].id,c.id);
 assert.equal(s.facts[0].hidden,true);assert.deepEqual(s.facts[0].knows,[]);
 assert.equal(s.facts[0].quote,last.quote);assert.equal(s.facts[0].support[0].quote,first.quote);
 assert.equal(s.facts[0].auditRevision.previousCitations.length,2);
 await approve([first,last]);assert.equal(s.facts.length,1);
});

test('recovery can join separately verified earlier question, player reply and later disclosure without granting new holders',async()=>{
 const rows=[{mes:'A guard asked Mira whether she had sent the sealed letter.'},{mes:'To the council only.',is_user:true},{mes:'The guard heard Mira’s answer and privately postponed the hearing.'}];
 const localRead=async ref=>rows[refs.indexOf(ref)];
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[{kind:'genesis',message:2,quote:rows[1].mes,text:'Mira told the guard she sent the sealed letter to the council.',category:'event',scope:'current',hidden:true,knows:['Mira','Guard']}]},refs,localRead);
 const a=s.candidates[0];await evidenceAction(s,{type:'evidence-audit',items:[{...audit(a),reason:'Bare quote lacks speaker and addressee'}]},refs,localRead);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,localRead);
 const c=s.candidates[0],v={...audit(c,'approve'),privacy:'restricted',supportProof:[{message:1,quote:rows[0].mes}],disclosureProof:{message:3,quote:rows[2].mes},confirmedKnows:['Mira','Guard'],permissionProof:[{name:'Mira',message:2,quote:rows[1].mes},{name:'Guard',message:3,quote:rows[2].mes}]};
 const invalid=structuredClone(s);
 await evidenceAction(invalid,{type:'evidence-audit',items:[{...v,confirmedKnows:['Mira','Guard','Stranger'],permissionProof:[...v.permissionProof,{name:'Stranger',message:3,quote:rows[2].mes}]}]},refs,localRead);
 assert.equal(invalid.facts.length,0);
 await evidenceAction(s,{type:'evidence-audit',items:[v]},refs,localRead);
 assert.equal(s.facts.length,1,JSON.stringify(s.evidenceReport));const fact=s.facts[0];
 assert.equal(fact.source.id,'three');assert.deepEqual(fact.support.map(p=>p.source.id),['one','two']);assert.deepEqual(fact.knows,['Mira','Guard']);
});


test('Psyche-only disposition retains one source-local tentative reaction without retry or promotion',async()=>{
 const original='Ada wondered if she was imagining things; she was uneasy for a moment.',annotation='Ada doubted the archivist.';
 const rows=[{mes:'<ru>'+original+'</ru>\n<!--SC_MEMORY\nINTERIOR [BELIEF | owner: Ada | known: Ada]: '+annotation+'\n-->\n<en><details closed><summary>recap</summary>They spoke.</details></en>'}];
 const refs=[{id:'private-scene',hash:'private-source'}],read=async ref=>rows[0];
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'anima',from:1,to:1,items:[{kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:archivist-doubt',hidden:true,knows:['Ada'],message:1,quote:annotation,text:'Ada permanently distrusted the archivist.'}]},refs,read);
 const c=s.candidates[0];assert.ok(c);
 const item={id:c.id,decision:'reject',reason:'Only a tentative feeling is supported, not a lasting state.',privacy:'restricted',psycheOnlyProof:{message:1,quote:original}};
 const parsed=parseAuditResponse(JSON.stringify({decisions:[item]}),[c.id])[0];
 assert.deepEqual(parsed.psycheOnlyProof,item.psycheOnlyProof);
 assert.throws(()=>parseAuditResponse(JSON.stringify({decisions:[{...item,decision:'approve'}]}),[c.id]));
 const wrong=structuredClone(s);
 await evidenceAction(wrong,{type:'evidence-audit',items:[{...parsed,fingerprint:auditFingerprint(c),psycheOnlyProof:{message:1,quote:'A fabricated quote'}}]},refs,read);
 assert.equal(wrong.evidenceQuarantine.length,1);assert.equal(wrong.facts.length,0);
 const other=structuredClone(s);other.candidates[0].knows=['Bea'];const different=other.candidates[0];
 await evidenceAction(other,{type:'evidence-audit',items:[{...parsed,fingerprint:auditFingerprint(different)}]},refs,read);
 assert.equal(other.evidenceQuarantine.length,1);assert.equal(other.facts.length,0);
 await evidenceAction(s,{type:'evidence-audit',items:[{...parsed,fingerprint:auditFingerprint(c)}]},refs,read);
 assert.equal(s.evidenceReport.results[0].status,'psyche-only');assert.equal(s.candidates.length,0);assert.equal(s.facts.length,0);assert.equal(s.evidenceQuarantine.length,0);
 assert.deepEqual(s.evidenceAuditLog[0].archivedCandidate,c);
 assert.equal(s.evidenceAuditLog[0].psycheOnlyProof.quote,original);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,read);
 assert.equal(s.candidates.length,0);assert.equal(s.evidenceQuarantine.length,0);
});

test('legacy contaminated spoken quote is only requeued with exact speech; repaired citations require independent audit',async()=>{
 const s={...emptyMemory(),mode:'chronicle'};
 const rs=[{id:'quoted',hash:'q'},{id:'citation',hash:'c'}];
 const rows=[{is_user:true,mes:'"Привет", сказала она соседке тихо.'},{mes:'<ru>The lantern is lit.</ru><en>Someone seemed pleased.</en>'}];
 const read=async r=>rows[rs.findIndex(x=>x.id===r.id)];
 const echo={id:'echo',kind:'genesis',category:'quote',scope:'current',text:'A greeting addressed to her neighbor',source:rs[0],quote:rows[0].mes,hidden:true,knows:['Nora'],origin:'model',audit:{status:'quarantine',reason:'Stored quote includes narration'}};
 const citation={id:'citation',kind:'anima',category:'state',scope:'current',text:'Someone seemed pleased',source:rs[1],quote:'Not in source prose',citationRepair:['citation'],hidden:false,knows:[],origin:'model',audit:{status:'quarantine',reason:'State or permission proof was not supplied in original prose [citationProofs #2]'}};
 s.evidenceQuarantine=[echo,citation];
 await evidenceAction(s,{type:'evidence-requeue-verdict-repair'},rs,read);
 assert.equal(s.facts.length,0);
 assert.equal(s.evidenceQuarantine.length,0);
 assert.equal(s.candidates.find(x=>x.id==='echo').quote,'Привет');
 assert.deepEqual(s.candidates.find(x=>x.id==='echo').knows,['Nora']);
 assert.deepEqual(s.candidates.find(x=>x.id==='citation').citationRepair,['citation']);
 assert(s.candidates.every(x=>x.recoveryPending));
});

test('recovery saves a narrower historical report and an object observation without certifying the proposed state',async()=>{
 const sources=[
  {mes:'<ru>Ada told Ben, "I think the guard accepted the explanation."</ru><en>The guard believed the story.</en>'},
  {mes:'<ru>A blue key rested on the table.</ru><en>A key lay there.</en>'}
 ];
 const rs=sources.map((_,i)=>({id:'scene-'+i,hash:'selected-'+i})),read=async r=>sources[rs.findIndex(x=>x.id===r.id)];
 const s={...emptyMemory(),mode:'chronicle'};
 s.evidenceQuarantine=[
  {id:'belief',kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:guard:belief',text:'The guard definitely believed the explanation.',quote:'The guard believed the story.',message:1,source:rs[0],citationRepair:[rs[0].id],hidden:true,knows:['Ada','Ben','Guard'],origin:'model',audit:{status:'quarantine',reason:'Original supports only reported belief'}},
  {id:'item',kind:'anima',category:'object',scope:'current',slot:'object:branded-key:custody',text:'Ben owns and carries the branded key.',quote:'A key lay there.',message:2,source:rs[1],bundled:true,hidden:false,knows:[],origin:'model',audit:{status:'quarantine',reason:'Original shows location only'}}
 ];
 await evidenceAction(s,{type:'evidence-requeue-recovery'},rs,read);
 assert.equal(s.candidates.length,2);assert.equal(s.facts.length,0);
 const p1={message:1,quote: 'Ada told Ben, "I think the guard accepted the explanation."'},p2={message:2,quote:'A blue key rested on the table.'};
 const decisions=[
  {id:'belief',decision:'approve',reason:'Tentative speech only',observationOnly:true,privacy:'restricted',replacement:'Ada told Ben she thought the guard accepted the explanation.',originalProof:p1,citationProofs:[p1],confirmedKnows:[],permissionProof:[]},
  {id:'item',decision:'approve',reason:'Past observation only',observationOnly:true,privacy:'restricted',replacement:'A blue key was observed resting on the table.',originalProof:p2,confirmedKnows:[],permissionProof:[]}
 ];
 const parsed=parseAuditResponse(JSON.stringify({decisions}),['belief','item']).map(d=>({...d,fingerprint:auditFingerprint(s.candidates.find(c=>c.id===d.id))}));
 for(const invalid of [
  {...parsed[0],privacy:'public'},
  {...parsed[0],originalProof:{...p1,quote:'fabricated'}},
  {...parsed[0],confirmedKnows:['Stranger'],permissionProof:[{...p1,name:'Stranger'}]},
  {...parsed[0],lifecycle:'fulfilled'}
 ]){
  const copy=structuredClone(s);await evidenceAction(copy,{type:'evidence-audit',items:[invalid]},rs,read);assert.equal(copy.facts.length,0);
 }
 const notRecovery=structuredClone(s);delete notRecovery.candidates[0].recoveryPending;await evidenceAction(notRecovery,{type:'evidence-audit',items:[parsed[0]]},rs,read);assert.equal(notRecovery.facts.length,0);
 await evidenceAction(s,{type:'evidence-audit',items:parsed},rs,read);
 assert.deepEqual(s.evidenceReport.results.map(x=>x.status),['approve','approve'],JSON.stringify(s.evidenceReport.results));
 assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.candidates.length,0);
 assert.deepEqual(s.facts.map(f=>[f.kind,f.category,f.slot,f.hidden,f.knows]),[['genesis','event','',true,[]],['genesis','object','',true,[]]]);
 assert(s.facts.every(f=>f.auditRevision.previousSlot&&f.auditRevision.originalText&&f.auditRevision.observationProof));
 assert.equal(s.facts[0].auditRevision.originalText,'The guard definitely believed the explanation.');
 assert.equal(s.facts[1].auditRevision.originalText,'Ben owns and carries the branded key.');
});

test('recovery support normalizes repeated sources without inventing chronology or losing exact original quotes',async()=>{
 const rows=[{mes:'A key was found. Ada put it on the shelf.'},{mes:'Ada opened the cabinet. The key was on the shelf.'},{mes:'Later Ada locked the cabinet.'}];
 const localRead=async ref=>rows[refs.indexOf(ref)];
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[{kind:'genesis',message:2,quote:'Ada opened the cabinet.',text:'Ada opened the cabinet while the key was on the shelf.',category:'event',scope:'current',support:[{message:1,quote:'A key was found.'}]}]},refs,localRead);
 await evidenceAction(s,{type:'evidence-audit',items:[audit(s.candidates[0])]},refs,localRead);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,localRead);
 const c=s.candidates[0],decision={...audit(c,'approve'),privacy:'public',supportProof:[{message:1,quote:'A key was found.'},{message:1,quote:'Ada put it on the shelf.'},{message:2,quote:'Ada opened the cabinet.'},{message:2,quote:'The key was on the shelf.'}]};
 const invalid=structuredClone(s);
 await evidenceAction(invalid,{type:'evidence-audit',items:[{...decision,supportProof:[...decision.supportProof,{message:3,quote:'Later Ada locked the cabinet.'}]}]},refs,localRead);
 assert.equal(invalid.facts.length,0);assert.equal(invalid.candidates.length,0);assert.equal(invalid.evidenceQuarantine.length,1);assert.match(invalid.evidenceReport.results[0].reason,/later than the verified primary/);assert.equal(invalid.evidenceAuditLog[0].recoverySupportReview.proofs.length,5);
 await evidenceAction(s,{type:'evidence-audit',items:[decision]},refs,localRead);
 assert.equal(s.facts.length,1,JSON.stringify(s.evidenceReport));assert.equal(s.candidates.length,0);
 const f=s.facts[0];assert.equal(f.message,2);assert.equal(f.quote,'Ada opened the cabinet.');assert.deepEqual(f.support.map(x=>[x.message,x.quote]),[[1,'A key was found.']]);
 assert.deepEqual(f.auditRevision.recoverySupportProofs.map(x=>[x.message,x.quote]),[[1,'Ada put it on the shelf.'],[2,'The key was on the shelf.']]);assert.deepEqual(f.knows,[]);
});

test('recovery state transition accepts exact support only before its independently established final primary',async()=>{
 const rows=[{mes:'Ada promised Ben the recipe.'},{mes:'Ada wrote the recipe on a card.'},{mes:'Ada handed Ben the written recipe.'}],localRead=async ref=>rows[refs.indexOf(ref)];
 const s={...emptyMemory(),mode:'chronicle'};
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:3,items:[{kind:'anima',message:1,quote:rows[0].mes,text:'Ada promised Ben the recipe.',category:'obligation',slot:'obligation:ada:recipe',scope:'current'}]},refs,localRead);
 await evidenceAction(s,{type:'evidence-audit',items:[audit(s.candidates[0])]},refs,localRead);
 await evidenceAction(s,{type:'evidence-requeue-recovery'},refs,localRead);
 const c=s.candidates[0];await evidenceAction(s,{type:'evidence-audit',items:[{...audit(c,'approve'),privacy:'public',replacement:'Ada handed Ben the written recipe.',historyOnly:true,lifecycle:'fulfilled',stateProof:{message:3,quote:rows[2].mes},supportProof:[{message:1,quote:rows[0].mes},{message:2,quote:rows[1].mes},{message:3,quote:rows[2].mes}]}]},refs,localRead);
 assert.equal(s.facts.length,1,JSON.stringify(s.evidenceReport));const f=s.facts[0];assert.equal(f.message,3);assert.equal(f.lifecycle,'fulfilled');assert.deepEqual(f.support.map(p=>p.message),[1,2]);assert.equal(f.quote,rows[2].mes);
});

test('free verdict repair archives already rejected exact annotation and same-name marker without granting knowledge or queuing API',async()=>{
 const annotation='Ada privately worried about the atlas.';
 const marker={source:'self',kind:'real-name',canonical:'Milo',variant:'Milo',giver:'Ada',giverRole:'speaker',quote:'Milo is my rabbit.',hidden:true,knows:['Ada','Bea'],scope:'current',lang:'en'};
 const rows=[
  {mes:'<ru>Ada looked uneasy.</ru>\n<!--SC_MEMORY\nINTERIOR [PRIVATE | owner: Ada | known: Ada]: '+annotation+'\n-->\n<en><details closed><summary>recap</summary>They spoke.</details></en>'},
  {mes:'<ru>Milo is my rabbit.</ru>\n<!--SC_MEMORY\nNOMINA '+JSON.stringify(marker)+'\n-->\n<en><details closed><summary>recap</summary>Ada introduced Milo.</details></en>'},
  {mes:'Bea found the atlas.'}
 ];
 const rr=rows.map((_,i)=>({id:'repair-'+i,hash:'source-'+i})),read=async r=>rows[rr.findIndex(x=>x.id===r.id)];
 const common={kind:'genesis',scope:'current',hidden:true,origin:'model',slot:'',due:'',audit:{status:'reject'}};
 const a={...common,id:'annotation',category:'condition',message:1,source:rr[0],quote:annotation,text:'Ada was worried about the atlas.',knows:['Ada']};
 const b={...common,id:'same-name',category:'secret',message:2,source:rr[1],quote:marker.quote,text:'Ada disclosed the real name of Milo as "Milo"',knows:marker.knows};
 const other={...a,id:'wrong-owner',knows:['Bea']},unresolved={...b,id:'model-uncertain',audit:{status:'quarantine'}};
 const s={...emptyMemory(),mode:'chronicle',evidenceQuarantine:[a,b,other,unresolved],candidates:[]};
 const stale=structuredClone(s);await evidenceAction(stale,{type:'evidence-rescue-exact'},rr.map(r=>({...r,hash:'changed'})),read);
 assert.equal(stale.evidenceQuarantine.length,4);
 await evidenceAction(s,{type:'evidence-rescue-exact'},rr,read);
 assert.deepEqual(s.evidenceQuarantine.map(c=>c.id),['wrong-owner','model-uncertain']);
 assert.equal(s.candidates.length,0);assert.equal(s.facts.length,0);assert.equal(s.entities.length,0);
 assert.deepEqual(s.evidenceAuditLog.map(x=>x.archivedCandidate.id).sort(),['annotation','same-name']);
 assert.deepEqual(s.evidenceReport.results.map(x=>x.status),['psyche-only','dismissed']);
 const before=structuredClone(s);await evidenceAction(s,{type:'evidence-rescue-exact'},rr,read);assert.deepEqual(s,before);
});

test('ordinary audit automatically consolidates an exact old public duplicate in the same transaction',async()=>{
 const s=await fixture(),[a,b,c]=s.candidates;
 s.evidenceQuarantine=[{...a,id:'old-duplicate',audit:{status:'quarantine'}},{...a,id:'private-duplicate',hidden:true,knows:['Ada'],audit:{status:'quarantine'}}];
 await evidenceAction(s,{type:'evidence-audit',items:[{...audit(a,'approve'),privacy:'public'},audit(b),audit(c)]},refs,read);
 assert.equal(s.facts.length,1);assert.equal(s.candidates.length,0);
 assert.deepEqual(s.evidenceQuarantine.map(x=>x.id).sort(),['private-duplicate',b.id,c.id].sort());
 assert.equal(s.evidenceReport.localRepairs,1);
 assert.equal(s.evidenceAuditLog.find(x=>x.id==='old-duplicate').duplicateOf,a.id);
});

test('private self-name already covered by a fully reviewed ECHO closes locally, never widens the audience',async()=>{
 const words='Save it as Vale. That was my surname before moving.';
 const reply='Bea heard Ada’s words and replied that she had saved the name Vale.';
 const marker={source:'previous_user',canonical:'Ada',variant:'Vale',kind:'real-name',giver:'Ada',giverRole:'speaker',quote:'"'+words+'"',lang:'en',scope:'current',hidden:true,knows:['Ada','Bea']};
 const rr=[{id:'utterance',hash:'a'},{id:'reply',hash:'b'}];
 const rows=[{is_user:true,mes:marker.quote},{mes:'<ru>'+reply+'</ru>\n<!--SC_MEMORY\nNOMINA '+JSON.stringify(marker)+'\n-->\n<en><details closed><summary>recap</summary>Bea saved the name.</details></en>'}];
 const read=async r=>rows[rr.findIndex(x=>x.id===r.id)];
 const q={id:'name',kind:'genesis',category:'secret',scope:'current',slot:'',due:'',origin:'model',message:1,source:rr[0],quote:marker.quote,text:'Ada disclosed the real name of Ada as "Vale"',hidden:true,knows:['Ada','Bea'],audit:{status:'quarantine',reason:'Missing permissions'}};
 const fact={...q,id:'echo',category:'quote',quote:words,text:'Ada → Bea: A conversation; significance: Ada shared her earlier surname.',approval:'astral-auditor',unconfirmedKnows:[],permissionProof:[{name:'Ada',message:1,quote:words,source:rr[0]},{name:'Bea',message:2,quote:reply,source:rr[1],reply:true}]};
 delete fact.audit;
 const base={...emptyMemory(),mode:'chronicle',facts:[fact],evidenceQuarantine:[q]};
 const before=JSON.stringify(base.facts);
 for(const wrong of [
  {...fact,knows:['Ada'],permissionProof:fact.permissionProof.slice(0,1),unconfirmedKnows:['Bea']},
  {...fact,approval:'manual-review'},
  {...fact,quote:'That was my surname before moving.'},
  {...fact,permissionProof:[fact.permissionProof[0],{...fact.permissionProof[1],source:{id:'reply',hash:'changed'}}]}
 ]){const s=structuredClone({...base,facts:[wrong]});await evidenceAction(s,{type:'evidence-rescue-exact'},rr,read);assert.equal(s.evidenceQuarantine.length,1);}
 const s=structuredClone(base);
 await evidenceAction(s,{type:'evidence-rescue-exact'},rr,read);
 assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.candidates.length,0);assert.equal(s.entities.length,0);assert.equal(JSON.stringify(s.facts),before);
 assert.equal(s.evidenceReport.results[0].duplicateOf,'echo');assert.equal(s.evidenceAuditLog[0].archivedCandidate.id,'name');
});
