import test from 'node:test';
import assert from 'node:assert/strict';
import {playerMeaningCandidate} from '../lib/player-meaning.js';
import {collectEchoCandidates} from '../lib/echoes.js';
import {inspectRecaps} from '../lib/recap-diagnostics.js';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';

const row=(message,mes,is_user=false,extra={})=>({name:is_user?'Ada':'Story',mes,is_user,_memoryRef:{id:'id'+message,hash:'hash'+message},...extra});
const rows=[
 row(1,'Ada looked up. "I would let the strangers leave if they are innocent. I will never abandon them." ',true),
 row(2,'<ru>Bea looked towards the door.</ru><en>They spoke.</en>'),
 row(3,'Ada folded her hands and began silently praying.',true),
 row(4,'<ru>[MEANWHILE - Store]\n"Are you ready?"\n[MEANWHILE - END]\nBea turned to Ada. "What are you praying for?"</ru><en>Bea asked about it.</en>'),
 row(5,'"That they come home safe, Bea."',true),
 row(6,'<ru>Bea nodded.</ru><en>They spoke.</en>'),
 row(7,'"Could you bring me a cup of tea?"',true),
 row(8,'<ru>Bea brought tea.</ru><en>Tea arrived.</en>')
];
const ent=(i,rs=rows)=>({message:i+1,row:rs[i]});
const scan=rs=>collectEchoCandidates(rs.map((row,i)=>({row,message:i+1}))).filter(c=>c.playerMeaning);
const fresh=()=>({...emptyMemory(),mode:'chronicle',recent:1,budget:24000,evidenceConfig:{genesis:true,anima:true}});
test('independent source scan preserves consequential player choice and the complete prayer occasion',()=>{
 const found=scan(rows);
 assert.deepEqual(found.map(c=>c.message),[1,5]);
 assert.equal(found[0].quote,'I would let the strangers leave if they are innocent. I will never abandon them.');
 assert.deepEqual(found[0].knows,['Ada']);assert(found[0].hidden);
 assert.equal(found[1].quote,'That they come home safe, Bea.');
 assert.deepEqual(found[1].support,[{message:3,quote:'Ada folded her hands and began silently praying.'},{message:4,quote:'What are you praying for?'}]);
 assert.deepEqual(found[1].knows,['Ada','Bea']);assert(found[1].hidden);
 assert.match(found[1].text,/earlier prayer.*Original player action: Ada folded her hands/);
});
test('bilingual player meaning, exact display spaces and controls',()=>{
 const texts=[
  ['"Я не хочу никого терять. Я бы отпустила их, если они невиновны."',true],
  ['"Я⠀считаю,⠀что⠀милосердие⠀важнее⠀мести."',true],
  ['"I promise to protect my friends."',true],
  ['"I would like to order some tea."',false],
  ['"I promise I will make tea."',false],
  ['"Я не хочу терять эту книгу."',false],
  ['"Could we leave now?"',false],
  ['"I would never lose the blue scarf."',false],
  ['OOC: "I will never abandon them."',false],
  ['[DREAM] "I will never abandon them."',false],
  ['Bea said: "I will never abandon them."',false],
  ['Ada remembered Bea saying: "I will never abandon them."',false],
  ['"I will never abandon them." Bea replied: "I agree completely."',false]
 ];
 for(const [text,yes] of texts){const r=row(1,text,true);const c=playerMeaningCandidate({message:1,row:r});assert.equal(!!c,yes,text);if(c)assert(r.mes.includes(c.quote));}
 const long='I would not decide for them. '.repeat(11)+'I will never abandon them. '+'The scene went on. '.repeat(30);
 const c=playerMeaningCandidate({message:1,row:row(1,'"'+long+'"',true)});
 assert(c.quote.length<=600&&long.includes(c.quote)&&c.quote.endsWith('them.'));
});
test('prayer passage needs contiguous original main-scene action and question',()=>{
 const base=[rows[2],rows[3],rows[4]], entries=base.map((row,i)=>({row,message:i+1}));
 const candidate=(a,b,c)=>playerMeaningCandidate(c,b,a);
 assert(candidate(...entries));
 for(const bad of [
  {...entries[0],row:{...entries[0].row,name:'Clara'}},
  {...entries[0],row:{...entries[0].row,mes:'Ada drank tea.'}},
  {...entries[0],row:{...entries[0].row,is_hidden:true}},
  {...entries[0],row:{...entries[0].row,swipes:['Different selected text']}},
  {...entries[0],message:0}
 ])assert.equal(candidate(bad,entries[1],entries[2]),null);
 for(const mes of [
  '<ru>Bea asked nothing.</ru><en>What are you praying for?</en>',
  '<ru>[MEANWHILE - House]\n"What are you praying for?"\n[MEANWHILE - END]\nBea waited.</ru><en>They spoke.</en>',
  '<ru>[FLASHBACK]\n"What are you praying for?"</ru><en>They spoke.</en>',
  '<ru>"What are you praying for?"</ru><!--SC_WORLD_DELTA [{"op":"BRANCH","id":"other"}]--><en>They spoke.</en>'
 ])assert.equal(candidate(entries[0],{...entries[1],row:{...entries[1].row,mes}},entries[2]),null);
});
test('empty model extraction still queues independent quotes, never approves or grants audience',async()=>{
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 const s=await memoryAction(fresh(),{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:7,items:[]},refs,read);
 assert.deepEqual(s.candidates.map(c=>c.message),[1,5]);assert.equal(s.facts.length,0);
 assert(s.candidates.every(c=>c.hidden));
 assert.equal(s.candidates[1].support.length,2);
 const again=await memoryAction(s,{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:7,items:[]},refs,read);
 assert.equal(again.candidates.length,2);
 const candidate=again.candidates[1];
 // The existing audit independently verifies the speaker only; a recipient
 // merely mentioned is not granted access by the local discovery.
 const reviewed=await memoryAction(again,{type:'evidence-audit',items:[{id:candidate.id,fingerprint:auditFingerprint(candidate),decision:'approve',privacy:'restricted',confirmedKnows:['Ada'],permissionProof:[{name:'Ada',message:5,quote:candidate.quote}],reason:'Original author answered the prayer question.'}]},refs,read);
 assert.equal(reviewed.facts.length,1);assert.deepEqual(reviewed.facts[0].knows,['Ada']);
 assert.equal(reviewed.facts[0].quote,candidate.quote);
 assert.equal(reviewed.facts[0].support.length,2);
 const projected=projectMemory(reviewed,rows).blocks.map(b=>b.content).join('\n');
 assert.match(projected,/HIDDEN · KNOWS: Ada/);
 assert(!projected.includes('KNOWS: Ada, Bea'));
});
test('missing player declaration recovery respects protected tail and receipts',async()=>{
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 const report=await inspectRecaps(fresh(),rows,rows.length);
 assert(report.messages.includes(1)&&report.messages.includes(5));assert(!JSON.stringify(report).includes('come home'));
 const protectedReport=await inspectRecaps({...fresh(),recent:4},rows,rows.length);
 assert(!protectedReport.messages.includes(5));
 const s=await memoryAction(fresh(),{type:'evidence-recover-echoes',messages:[1,5]},refs,read);
 assert.deepEqual(s.candidates.map(c=>c.message),[1,5]);assert(s.candidates.every(c=>c.recoveryPending&&c.hidden));assert.equal(s.facts.length,0);
 const again=await memoryAction(s,{type:'evidence-recover-echoes',messages:[1,5]},refs,read);
 assert.equal(again.candidates.length,2);
});


test('already marked original player speech keeps richer audited provenance and no duplicate proposal',async()=>{
 const q='I will never abandon them.';
 const marker='ECHO '+JSON.stringify({source:'previous_user',quote:q,speaker:'Ada',addressee:'Bea',context:'A choice to protect the stranded crew',significance:'A consequential promise',scope:'current',hidden:true,knows:['Ada','Bea']});
 const rs=[row(1,'"'+q+'"',true),row(2,'<ru>Bea nodded.</ru><en>'+marker+'</en>'),row(3,'"Tea?"',true),row(4,'<ru>Bea nodded.</ru><en>They spoke.</en>')];
 const collected=collectEchoCandidates(rs.map((row,i)=>({row,message:i+1})));
 assert.equal(collected.length,1);assert.equal(collected[0].playerMeaning,undefined);assert.match(collected[0].text,/stranded crew/);
 const refs=rs.map(r=>r._memoryRef),read=async ref=>rs.find(r=>r._memoryRef.id===ref.id);
 const s=await memoryAction(fresh(),{type:'evidence-recover-echoes',messages:[1,2]},refs,read);
 assert.equal(s.candidates.length,1);assert.match(s.candidates[0].text,/stranded crew/);assert(s.candidates[0].hidden);
});

test('approved volume with empty bundled extraction still queues significant player scenes',async()=>{
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let state=await memoryAction(fresh(),{type:'volume-draft',from:1,to:7},refs,read);
 const id=state.draft.id;
 state=await memoryAction(state,{type:'volume-generated-apply',id,jobId:'fixture',finish:'stop',text:'Chronicle volume',bundledEvidence:{kind:'both',items:[],questions:[]}},refs,read);
 assert.equal(state.volumes.length,1);assert.deepEqual(state.candidates.map(c=>c.message),[1,5]);assert(state.candidates.every(c=>c.volumeId===id&&c.hidden));
 assert.equal(state.facts.length,0);
 const c=state.candidates[1];
 state=await memoryAction(state,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',confirmedKnows:['Ada'],permissionProof:[{name:'Ada',message:5,quote:c.quote}],reason:'Original author answered the prayer question.'}]},refs,read);
 assert.equal(state.facts.length,1);assert.deepEqual(state.facts[0].support.map(v=>v.message),[3,4]);assert.deepEqual(state.facts[0].knows,['Ada']);
});
