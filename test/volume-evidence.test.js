import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
const refs=[{id:'one',hash:'a'},{id:'two',hash:'b'}],read=async()=>({mes:'A blue lantern was found.'});
const item={kind:'genesis',message:1,quote:'A blue lantern was found.',text:'A blue lantern was found.',category:'event',scope:'current'};
test('deleting a volume clears its candidate/checkpoint/question but retains independent evidence',async()=>{
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const id=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-apply',id,jobId:'fixture',finish:'stop',text:'History',bundledEvidence:{kind:'both',items:[item],questions:[{message:1,text:'Where is the lantern?'}]}},refs,read);
 assert.equal(s.candidates[0].volumeId,id);assert.equal(s.questions[0].volumeId,id);
 s=await memoryAction(s,{type:'evidence-batch',origin:'manual',from:1,to:1,items:[{...item,text:'Independent observation.'}]},refs,read);
 s=await memoryAction(s,{type:'volume-remove',id,resetEvidence:true},refs,read);
 assert.equal(s.volumes.length,0);assert.equal(s.candidates.length,1);assert.equal(s.candidates[0].origin,'manual');assert.equal(s.questions.length,0);assert.equal(s.evidenceChecks.length,1);
});
test('legacy orphan cleanup matches bundled checkpoint, not independent records with same source',async()=>{
 const s={...emptyMemory(),mode:'chronicle',facts:[{id:'old',origin:'model',source:refs[0],createdAt:'2026-01-01T00:00:00.000Z'},{id:'manual',origin:'manual',source:refs[0]}],evidenceChecks:[{id:'check',origin:'model',bundled:true,from:1,to:1,signature:createHash('sha256').update(JSON.stringify([['one','a']])).digest('hex'),candidateIds:['old'],createdAt:'2026-01-01T00:00:00.003Z'}],questions:[{id:'q',source:refs[0],createdAt:'2026-01-01T00:00:00.002Z'}]};
 const result=await memoryAction(s,{type:'volume-evidence-cleanup',resetEvidence:true},refs,read);
 assert.deepEqual(result.facts.map(f=>f.id),['manual']);assert.equal(result.evidenceChecks.length,0);assert.equal(result.questions.length,0);
});

test('bundled evidence certifies only layers enabled when a saved draft is applied',async()=>{
 const {planEvidenceExtraction}=await import('../lib/evidence-core.js');
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const id=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-edit',id,jobId:'fixture',finish:'stop',text:'History',bundledEvidence:{kind:'both',items:[item,{...item,kind:'anima',slot:'object:lantern'}],questions:[]}},refs,read);
 const paused=await memoryAction(s,{type:'evidence-config',genesis:false,anima:false},refs,read);
 const noEvidence=await memoryAction(paused,{type:'volume-apply',id},refs,read);
 assert.equal(noEvidence.volumes.length,1);assert.equal(noEvidence.evidenceChecks.length,0);
 s=await memoryAction(s,{type:'evidence-config',genesis:true,anima:false},refs,read);
 s=await memoryAction(s,{type:'volume-apply',id},refs,read);
 assert.equal(s.evidenceChecks[0].kind,'genesis');assert.equal(s.candidates.length,1);assert.equal(planEvidenceExtraction(s,refs),null);
 s=await memoryAction(s,{type:'evidence-config',genesis:true,anima:true},refs,read);
 assert.equal(planEvidenceExtraction(s,refs).volume,id);
});


test('resetting candidates retains the selected volume and approved memory, reopens manual extraction only for that volume',async()=>{
 const {planEvidenceExtractions}=await import('../lib/evidence-core.js');
 const source=[...refs,{id:'three',hash:'c'}];
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},source,read);
 const first=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-apply',id:first,jobId:'fixture',finish:'stop',text:'First history',bundledEvidence:{kind:'both',items:[item,{...item,text:'Another observation.'}],questions:[{message:1,text:'Where is the lantern?'}]}},source,read);
 const approved=s.candidates[0].id;
 s=await memoryAction(s,{type:'approve',id:approved},source,read);
 s=await memoryAction(s,{type:'volume-draft',from:2,to:2},source,read);
 const second=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-apply',id:second,jobId:'fixture',finish:'stop',text:'Second history',bundledEvidence:{kind:'both',items:[{...item,message:2}],questions:[]}},source,read);
 s=await memoryAction(s,{type:'evidence-batch',origin:'manual',kind:'both',from:1,to:1,items:[{...item,text:'Independent observation.'}]},source,read);
 const other=s.candidates.filter(c=>c.volumeId!==first).map(c=>c.id);
 const secondVolume=structuredClone(s.volumes[1]),firstVolume=structuredClone(s.volumes[0]),pending=s.candidates.find(c=>c.volumeId===first);
 s.evidenceQuarantine.push({...pending,id:'quarantined'});
 s=await memoryAction(s,{type:'volume-evidence-reset',id:first},source,read);
 assert.equal(s.volumes.length,2);assert.equal(s.volumes[0].text,firstVolume.text);assert.deepEqual(s.volumes[0].source,firstVolume.source);assert.deepEqual(s.volumes[1],secondVolume);
 assert.deepEqual(s.candidates.map(c=>c.id),other);assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.questions.length,0);assert.equal(s.facts[0].id,approved);
 assert.equal(s.evidenceChecks.some(c=>c.volumeId===first),false);
 const plans=planEvidenceExtractions(s,source);
 assert.deepEqual(plans.map(p=>[p.volume,p.from,p.to,p.manualOnly]),[[first,1,1,true]]);
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',volumeId:first,kind:'both',from:1,to:1,items:[{...item,text:'Another observation.'}],questions:[]},source,read);
 assert.equal(s.candidates.filter(c=>c.volumeId===first).length,1);
 assert.deepEqual(planEvidenceExtractions(s,source),[]);
 await assert.rejects(()=>memoryAction(s,{type:'volume-evidence-reset',id:first},[{...source[0],hash:'changed'},...source.slice(1)],read),/Источник тома изменился/);
});

test('entirely rejected bundled extraction retains diagnostics and incomplete coverage',async()=>{
 const {planEvidenceExtraction}=await import('../lib/evidence-core.js');
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const id=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-apply',id,jobId:'fixture',finish:'stop',text:'History',bundledEvidence:{kind:'both',items:[{...item,message:99,quote:'Invented source'}],questions:[]}},refs,read);
 assert.equal(s.volumes[0].text,'History');
 assert.equal(s.candidates.length,0);
 assert.equal(s.evidenceChecks[0].incomplete,true);
 assert.equal(s.evidenceChecks[0].extractionResults[0].status,'rejected');
 assert.equal(planEvidenceExtraction(s,refs).manualOnly,true);
});

test('full volume evidence reset removes approved owned records but retains the volume and independent memory',async()=>{
 const {planEvidenceExtractions,planNominaBackfill}=await import('../lib/evidence-core.js');
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const id=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-apply',id,jobId:'fixture',finish:'stop',text:'History',bundledEvidence:{kind:'both',items:[item,{...item,text:'Another observation.'}],questions:[{message:1,text:'Where?'}]}},refs,read);
 const approved=s.candidates[0].id;
 s=await memoryAction(s,{type:'approve',id:approved},refs,read);
 s=await memoryAction(s,{type:'evidence-batch',origin:'manual',kind:'both',from:1,to:1,items:[{...item,text:'Independent observation.'}]},refs,read);
 const manual=s.candidates.find(c=>c.origin==='manual');
 s=await memoryAction(s,{type:'approve',id:manual.id},refs,read);
 const pending=s.candidates.find(c=>c.volumeId===id);
 s.evidenceQuarantine.push({...pending,id:'quarantine'});
 s.entities.push({id:'owned-name',en:'Ada',ru:'Ада',volumeId:id,origin:'model'},{id:'independent-name',en:'Bea',ru:'Беа'});
 s.memoryLinks.push({from:approved,to:manual.id,evidence:approved});
 const original=structuredClone(s.volumes[0]);
 s=await memoryAction(s,{type:'volume-evidence-reset',id,resetApproved:true},refs,read);
 assert.equal(s.volumes.length,1);assert.equal(s.volumes[0].text,original.text);assert.deepEqual(s.volumes[0].source,original.source);
 assert.deepEqual(s.facts.map(f=>f.id),[manual.id]);assert.deepEqual(s.entities.map(e=>e.id),['independent-name']);
 assert.equal(s.candidates.length,0);assert.equal(s.evidenceQuarantine.length,0);assert.equal(s.questions.length,0);assert.equal(s.memoryLinks.length,0);
 assert.equal(s.evidenceChecks.some(c=>c.volumeId===id),false);
 assert.deepEqual(planEvidenceExtractions(s,refs).map(p=>[p.volume,p.from,p.to,p.manualOnly]),[[id,1,1,true]]);
 assert.equal(planNominaBackfill(s,refs).ranges[0].volume,id);
});

test('owned extraction retains invalid primary and supporting citations for the same independent audit',async()=>{
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const {planEvidenceExtraction}=await import('../lib/evidence-core.js');
 const source=[...refs,{id:'three',hash:'c'}],readRow=async r=>({mes:r.id==='one'?'A blue lantern was found.':'Ada took the lantern.'});
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:2},source,readRow);
 const id=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-apply',id,jobId:'fixture',finish:'stop',text:'History',bundledEvidence:{kind:'both',items:[{...item,message:2,quote:'Ada took a lamp.',text:'Ada took the lantern.',support:[{message:1,quote:'A blue lamp was found.'}]}],questions:[]}},source,readRow);
 const c=s.candidates[0];assert.deepEqual(new Set(c.citationRepair),new Set(['one','two']));
 assert.equal(s.facts.length,0);assert.equal(s.evidenceChecks[0].incomplete,undefined);assert.equal(planEvidenceExtraction(s,source),null);
 const verdict={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Original confirms the event',privacy:'public'};
 const denied=await memoryAction(s,{type:'evidence-audit',items:[verdict]},source,readRow);
 assert.equal(denied.facts.length,0);assert.equal(denied.evidenceQuarantine.length,1);
 const good=await memoryAction(s,{type:'evidence-audit',items:[{...verdict,citationProofs:[{message:2,quote:'Ada took the lantern.'},{message:1,quote:'A blue lantern was found.'}]}]},source,readRow);
 assert.equal(good.facts.length,1);assert.equal(good.facts[0].quote,'Ada took the lantern.');assert.equal(good.facts[0].support[0].quote,'A blue lantern was found.');assert.equal(good.facts[0].citationRepair,undefined);
});

test('single volume removal clears matching orphan groups and receipts, but not independent or uncertain evidence',async()=>{
 const source=[...refs,{id:'three',hash:'c'},{id:'four',hash:'d'}];
 const signature=xs=>createHash('sha256').update(JSON.stringify(xs.map(r=>[r.id,r.hash]))).digest('hex');
 const old=(id,volumeId,extra={})=>({...item,id,volumeId,origin:'model',source:source[0],...extra});
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:2},source,read);
 const id=s.draft.id;
 s=await memoryAction(s,{type:'volume-generated-apply',id,jobId:'fixture',finish:'stop',text:'History',bundledEvidence:{kind:'both',items:[item],questions:[]}},source,read);
 const owned=s.candidates[0].id;
 s=await memoryAction(s,{type:'approve',id:owned},source,read);
 const manual=old('manual',null,{origin:'manual'});
 s.facts.push(manual,old('old-fact','old-vol'),old('outside','wide-vol',{source:source[2]}),old('wide-inside','wide-vol'),old('stale','stale-vol',{source:{id:'one',hash:'stale'}}),old('later','later-vol',{support:[{source:source[2],quote:'Later evidence'}]}),old('mixed','mixed-vol'),old('manual-owned','mixed-vol',{origin:'manual'}));
 s.entities.push({id:'old-name',en:'Ada',ru:'Ада',volumeId:'old-vol',origin:'model',source:source[0]},{id:'manual-name',en:'Bea',ru:'Беа',canonicalByUser:true,source:source[0],aliasProofs:[{alias:'B',volumeId:'old-vol',source:source[1]},{alias:'Bee',volumeId:'wide-vol',source:source[2]}]});
 s.questions.push({id:'old-question',volumeId:'old-vol',origin:'model',source:source[1],text:'Old question?'});
 s.evidenceChecks.push({id:'old-check',volumeId:'old-vol',origin:'model',from:1,to:2,signature:signature(source.slice(0,2)),candidateIds:['old-fact']});
 s.evidenceAuditLog.push({id:'old-fact',echoReceipt:{key:'old'}},{id:owned,echoReceipt:{key:'new'}},{id:'independent-log',echoReceipt:{key:'independent'}});
 const original=structuredClone(source);
 s=await memoryAction(s,{type:'volume-remove',id},source,read);
 assert.equal(s.volumes.length,0);assert.deepEqual(source,original);
 assert.deepEqual(s.facts.map(f=>f.id).sort(),['later','manual','manual-owned','mixed','outside','stale','wide-inside']);
 assert.deepEqual(s.entities.map(e=>e.id),['manual-name']);assert.deepEqual(s.entities[0].aliasProofs.map(p=>p.alias),['Bee']);
 assert.equal(s.questions.length,0);assert.equal(s.evidenceChecks.length,0);assert.deepEqual(s.evidenceAuditLog.map(e=>e.id),['independent-log']);
});

test('ten delete-and-rebuild cycles do not accumulate volume-owned auto-memory',async()=>{
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'evidence-batch',origin:'manual',kind:'both',from:1,to:1,items:[{...item,text:'Independent observation.'}]},refs,read);
 const manual=s.candidates[0].id;s=await memoryAction(s,{type:'approve',id:manual},refs,read);
 for(let i=0;i<10;i++){
  s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
  const id=s.draft.id;
  s=await memoryAction(s,{type:'volume-generated-apply',id,jobId:'fixture',finish:'stop',text:'History '+i,bundledEvidence:{kind:'both',items:[item],questions:[{message:1,text:'Where?'}]}},refs,read);
  assert.equal(s.volumes.length,1);const owned=s.candidates.find(c=>c.volumeId===id).id;
  s=await memoryAction(s,{type:'approve',id:owned},refs,read);
  assert.equal(s.facts.length,2);
  s=await memoryAction(s,{type:'volume-remove',id},refs,read);
  assert.deepEqual(s.facts.map(f=>f.id),[manual]);assert.equal(s.candidates.length,0);assert.equal(s.questions.length,0);assert.equal(s.volumes.length,0);
 }
});
