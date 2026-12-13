import test from 'node:test';
import assert from 'node:assert/strict';
import {linkLacuna} from '../lib/lacuna.js';
import {psycheHistory,selectPsyche} from '../lib/psyche-history.js';
import {readPsycheAnnotations} from '../lib/psyche-recap.js';
import {collectVolumePsyche,verifiedVolumePsyche,psycheSource} from '../lib/psyche-ledger.js';
import {emptyMemory,memoryAction,projectMemory,recapEnvelope} from '../lib/memory-core.js';
const q='UNRESOLVED [subject: Ada | thread: letter-sender]: Identity of the letter sender was not established.';
const u='UPDATE [subject: Ada | thread: letter-sender]: Bea claimed she knew the sender.';
const row=(id,hash,body)=>({_memoryRef:{id,hash},mes:'<ru>Ordinary prose.</ru><en>'+body+'</en>'});
const parse=r=>readPsycheAnnotations(r,recapEnvelope(r.mes));
const e=(id,kind,message,extra={})=>({id,kind,message,line:1,subject:'Ada',threadKey:'letter-sender',status:'attributed',quote:'annotation '+id,text:kind==='update'?'Bea claimed she knew the sender.':'Identity of the letter sender was not established.',...extra});
const measure=s=>Math.ceil(s.length/3);
test('Lacuna parses explicit threads, retains old schema-3 representation and rejects malformed keys',async()=>{
 const r=row('a','h',q+'\n'+u);
 assert.deepEqual(parse(r).records.map(x=>x.threadKey),['letter-sender','letter-sender']);
 const old=psycheSource(r,r._memoryRef,recapEnvelope,{schema:3});
 assert.equal(old.records[0].subject,'Ada | thread: letter-sender');assert.equal(old.records[0].threadKey,undefined);
 const v={id:'v',source:[r._memoryRef],psyche:{schema:3,...old}};
 assert.deepEqual(verifiedVolumePsyche([{v,start:0,end:1}],[r],recapEnvelope).invalidVolumes,[]);
 const p=await collectVolumePsyche(v.source,async()=>r,recapEnvelope);assert.equal(p.schema,4);
 assert.equal(verifiedVolumePsyche([{v:{...v,psyche:p},start:0,end:1}],[r],recapEnvelope).records.length,2);
 assert.equal(parse(row('x','z','UNRESOLVED [subject: Ada | thread: invalid key]: Unknown.')).warnings[0].code,'malformed-lacuna-thread');
});
test('Lacuna never closes a question from an update, a rumor or absence of evidence',()=>{
 const input=psycheHistory([e('a','unresolved',1),e('b','update',3),e('c','update',4,{subject:'Bea'}),e('d','update',0),e('same','update',1)]);
 const h=linkLacuna(input);
 assert.equal(h.lacuna.questions,1);assert.equal(h.lacuna.linkedUpdates,1);assert.equal(h.lacuna.unlinkedUpdates,3);assert.equal(h.lacuna.verifiedClosures,0);
 const question=h.episodes.find(x=>x.id==='a');assert.equal(question.lacuna.status,'later-declarations-unreviewed');assert.deepEqual(question.lacuna.recentUpdates[0].confirmedKnows,[]);
 assert.equal(input.episodes.find(x=>x.id==='a').lacuna,undefined);
 const p=selectPsyche(h,'Ada asked about the letter',{measure,budget:2000});
 assert.deepEqual(p.selected,['a']);assert.match(p.content,/later-declarations-unreviewed/);assert.match(p.content,/attributed-unreviewed/);
 assert.equal(selectPsyche(h,'Ada',{measure,budget:2000}).selected.length,0);
 assert.equal(selectPsyche(h,'Ada letter',{measure,budget:1}).selected.length,0);
 const ambiguous=linkLacuna(psycheHistory([e('a','unresolved',1),e('b','update',3),e('c','unresolved',4,{text:'Different question.'})]));
 assert.equal(ambiguous.lacuna.ambiguousThreads,1);assert.equal(ambiguous.lacuna.linkedUpdates,0);
});
test('Chronicle Lacuna uses active source chronology and stale updates never survive a changed swipe',async()=>{
 const rows=[row('a','h1',q),row('b','h2',u),row('c','h3','protected')],refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000};
 for(const at of [1,2]){
  s=await memoryAction(s,{type:'volume-draft',from:at,to:at},refs,read);
  s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'Ordinary archived history.'},refs,read);
  s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 }
 const p=projectMemory(s,rows,'','Ada letter',null,measure);
 assert.equal(p.psyche.lacuna.linkedUpdates,1);assert.ok(p.blocks.some(b=>b.source==='memory:psyche'&&b.content.includes('later-declarations-unreviewed')));
 const stale=projectMemory(s,[rows[0],row('b','changed','different scene'),rows[2]],'','Ada letter',null,measure);
 assert.equal(stale.psyche.lacuna.linkedUpdates,0);assert.ok(!stale.blocks.some(b=>b.source==='memory:psyche'&&b.content.includes('Bea claimed')));
 assert.equal(projectMemory(s,rows,'','Ada letter',null,measure).psyche.lacuna.linkedUpdates,1);
});
