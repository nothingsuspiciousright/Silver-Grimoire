import test from 'node:test';
import assert from 'node:assert/strict';
import {linkMetamorphosis} from '../lib/metamorphosis.js';
import {psycheHistory,selectPsyche} from '../lib/psyche-history.js';
import {readPsycheAnnotations} from '../lib/psyche-recap.js';
import {collectVolumePsyche,verifiedVolumePsyche,psycheSource} from '../lib/psyche-ledger.js';
import {emptyMemory,memoryAction,projectMemory,recapEnvelope} from '../lib/memory-core.js';
const a='INTERIOR [BELIEF | owner: Ada | known: Ada | arc: letter-trust | change: observed]: Suspected the letter was dishonest.';
const b='HIDDEN [BELIEF | owner: Ada | known: Ada | arc: letter-trust | change: reconsidered]: Began to doubt her interpretation of the letter.';
const row=(id,hash,body)=>({_memoryRef:{id,hash},mes:'<ru>Ordinary story.</ru><en>'+body+'</en>'});
const parse=r=>readPsycheAnnotations(r,recapEnvelope(r.mes));
const measure=s=>Math.ceil(s.length/3);
test('v5 parses explicit psychological arcs without changing prior schema semantics',async()=>{
 const r=row('a','h',a+'\n'+b);
 assert.deepEqual(parse(r).records.map(x=>x.declaredChange),['observed','reconsidered']);
 assert.equal(parse(r).records[1].readerVisibility,'withheld');
 const old=psycheSource(r,r._memoryRef,recapEnvelope,{schema:4});assert.equal(old.records.length,0);assert.equal(old.warnings.length,2);
 const v={id:'v',source:[r._memoryRef],psyche:{schema:4,...old}};
 assert.deepEqual(verifiedVolumePsyche([{v,start:0,end:1}],[r],recapEnvelope).invalidVolumes,[]);
 const p=await collectVolumePsyche(v.source,async()=>r,recapEnvelope);assert.equal(p.schema,5);
 assert.equal(verifiedVolumePsyche([{v:{...v,psyche:p},start:0,end:1}],[r],recapEnvelope).records.length,2);
 assert.equal(parse(row('x','z',a.replace('observed','invented'))).warnings[0].code,'malformed-psyche-arc');
 const residue='INTERIOR [RESIDUE | owner: Ada | known: Ada | item: blue-letter | arc: letter-memory | change: changed]: The letter recalled a different winter.';
 assert.equal(parse(row('r','h',residue)).records[0].itemKey,'blue-letter');
});
const episode=(id,kind,message,extra={})=>({id,kind,message,line:1,owner:'Ada',hidden:true,declaredAudience:['Ada'],status:'attributed',quote:'annotation '+id,text:'Letter interpretation changed.',arcKey:'letter-trust',declaredChange:'observed',...extra});
test('chronology preserves conflicting experiences and rejects incompatible owner or audience joins',()=>{
 const input=psycheHistory([episode('a','belief',1,{text:'Suspected the letter.'}),episode('b','belief',4,{declaredChange:'reconsidered',readerVisibility:'withheld'})]);
 const h=linkMetamorphosis(input);
 assert.equal(h.metamorphosis.linked,2);assert.equal(h.metamorphosis.reviewedTransitions,0);
 assert.equal(h.episodes[0].evolution.related[0].readerVisibility,'withheld');
 assert.equal(input.episodes[0].evolution,undefined);
 assert.equal(h.episodes[0].text,'Suspected the letter.');
 const selected=selectPsyche(h,'Ada letter',{measure,budget:2000});
 assert.match(selected.content,/attributed-sequence/);assert.match(selected.content,/not infer current state/i);
 assert.equal(selectPsyche(h,'letter',{measure,budget:2000}).selected.length,0);
 for(const x of [{owner:'Bea'},{kind:'private'},{declaredAudience:['Ada','Bea']},{message:1},{itemKey:'different'},{scope:'dream'}]){
  const z=linkMetamorphosis(psycheHistory([episode('a','belief',1),episode('b','belief',2,x)]));
  assert.equal(z.metamorphosis.ambiguous,1);assert.equal(z.metamorphosis.linked,0);
 }
});
test('active-volume replay drops changed psychological observations and restores them on undo',async()=>{
 const rows=[row('a','h1',a),row('b','h2',b),row('c','h3','protected')],refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000};
 for(const at of [1,2]){
  s=await memoryAction(s,{type:'volume-draft',from:at,to:at},refs,read);
  s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'Ordinary archived history.'},refs,read);
  s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 }
 const p=projectMemory(s,rows,'','Ada letter',null,measure);
 assert.equal(p.psyche.metamorphosis.linked,2);
 const stale=projectMemory(s,[rows[0],row('b','changed','different scene'),rows[2]],'','Ada letter',null,measure);
 assert.equal(stale.psyche.metamorphosis.linked,0);assert.equal(stale.psyche.metamorphosis.isolated,1);
 assert.ok(!stale.blocks.some(b=>b.content.includes('Began to doubt')));
 assert.equal(projectMemory(s,rows,'','Ada letter',null,measure).psyche.metamorphosis.linked,2);
});

test('Long psychological arcs retain their origin and latest observation even when a middle episode resonates',()=>{
 const h=linkMetamorphosis(psycheHistory(Array.from({length:8},(_,i)=>episode('a'+i,'belief',i+1,{text:'Observation '+(i+1),readerVisibility:i===7?'withheld':'revealed'}))));
 const middle=h.episodes[3].evolution;
 assert.equal(middle.observations,8);
 assert.deepEqual(middle.related.map(x=>x.message),[1,8]);
 assert.equal(middle.related[1].readerVisibility,'withheld');
 assert.deepEqual(h.episodes.at(-1).evolution.related.map(x=>x.message),[1,7]);
 assert.deepEqual(h.episodes[0].evolution.related.map(x=>x.message),[7,8]);
 assert.equal(h.metamorphosis.reviewedTransitions,0);
});

test('exact repeated observed arc text does not acquire extra weight through related snapshots',()=>{
 const h=linkMetamorphosis(psycheHistory([episode('a','belief',1,{readerVisibility:'revealed'}),episode('b','belief',2,{readerVisibility:'revealed'}),episode('c','belief',3,{readerVisibility:'revealed'}),episode('d','belief',4,{readerVisibility:'withheld'})]));
 const p=selectPsyche(h,'Ada letter',{measure,budget:4000});
 assert.equal(p.selected.length,1);assert.equal((p.content.match(/Letter interpretation changed\./g)||[]).length,2); // different reader visibility retained
 assert.match(p.content,/"observations":4/);
 assert.equal(h.episodes[0].evolution.related.length,2); // no ledger mutation
 const changed=linkMetamorphosis(psycheHistory([episode('a','belief',1,{readerVisibility:'revealed'}),episode('b','belief',2,{readerVisibility:'revealed',declaredChange:'changed'})]));
 assert.equal((selectPsyche(changed,'Ada letter',{measure,budget:4000}).content.match(/Letter interpretation changed\./g)||[]).length,2);
});

test('explicit private withdrawal of a preceding belief stays one attributed sequence, without widening knowledge',async()=>{
 const observed=episode('doubt','belief',1,{text:'Ada suspected the copper compass was stolen.'});
 const withdrawal=episode('shame','private',3,{text:'Ada regretted the accusation and no longer suspected Bea.',declaredChange:'withdrawn'});
 const h=linkMetamorphosis(psycheHistory([observed,withdrawal]));assert.equal(h.metamorphosis.linked,2);assert.equal(h.metamorphosis.reviewedTransitions,0);
 const {assess}=await import('../lib/shared-memory-relevance.js');const query='Ada thinks about the copper compass.';const p=selectPsyche(h,query,{measure,budget:3000,sceneText:query,sceneCues:[query],sharedAllocator:true});
 const admitted=assess([p.offer],{primary:query,scene:query,entities:[],discontinuity:false})[0].items.find(c=>c.id==='psy:doubt'&&c.eligible);assert(admitted);
 const wire=p.offer.render(new Set([admitted.id]));assert.match(wire,/"kind":"private","change":"withdrawn"/);assert(wire.includes(withdrawal.text));assert.match(wire,/"confirmedKnows":\[\]/);
 for(const change of [{declaredChange:'observed'},{owner:'Bea'},{declaredAudience:['Ada','Bea']},{scope:'dream'},{kind:'residue'}]){
  const z=linkMetamorphosis(psycheHistory([observed,{...withdrawal,...change}]));assert.equal(z.metamorphosis.linked,0);assert.equal(z.metamorphosis.ambiguous,1);
 }
 assert.equal(linkMetamorphosis(psycheHistory([observed,withdrawal]),{segments:[0,0,1]}).metamorphosis.linked,0);
});
test('parallel scenes of one timeline can preserve a declared correction; flashback, dream and branch transition remain barriers',async()=>{
 const {psycheTemporalSegments}=await import('../lib/psyche-marker-hints.js');
 const a={mes:'<ru>Ada doubted the letter.\n[MEANWHILE - village]\nBea read quietly.\n[MEANWHILE - END]</ru>'};
 const b={mes:'<ru>Ada reconsidered her doubt.</ru>'};
 const options={meanwhileSameTimeline:true,transitionRowsUnknown:true};
 const segments=psycheTemporalSegments([a,b],options);assert.deepEqual(segments,[0,0]);
 const first=episode('earlier','belief',1),latest=episode('later','belief',2,{declaredChange:'withdrawn'});
 assert.equal(linkMetamorphosis(psycheHistory([first,latest]),{segments}).metamorphosis.linked,2);
 for(const marker of ['FLASHBACK','DREAM','ALTERNATE']){const bad={mes:a.mes.replace('MEANWHILE',marker)};assert.equal(linkMetamorphosis(psycheHistory([first,latest]),{segments:psycheTemporalSegments([bad,b],options)}).metamorphosis.linked,0)}
 const branch={mes:'<ru>New timeline.</ru><!--SC_WORLD_DELTA [{"op":"BRANCH","id":"other"}]-->'};
 assert.equal(linkMetamorphosis(psycheHistory([first,latest]),{segments:psycheTemporalSegments([a,branch],options)}).metamorphosis.linked,0);
});
