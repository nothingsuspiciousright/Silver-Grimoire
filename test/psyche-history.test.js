import test from 'node:test';
import assert from 'node:assert/strict';
import {psycheHistory,selectPsyche} from '../lib/psyche-history.js';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
const mk=(id,kind,text,owner='Al',message=1)=>({id,kind,text,owner,message,line:1,quote:'annotation '+id,status:'attributed',declaredAudience:[owner],confirmedKnows:[]});
const records=[mk('b','belief','Edward preferred Munich.'),mk('p','private','Felt jealousy in Munich.','Al',2),mk('r','residue','Munich recalled a friend.','Edward',3),{...mk('u','update','No longer believed that.','Al',4),subject:'Munich'}, {...mk('x','unresolved','Cause of the smile unknown.',null,5),subject:'Edward smile'}];
const measure=s=>Math.ceil(s.length/3);
test('Interiora keeps episodes chronological without rewriting beliefs, impulses or states',()=>{
 const h=psycheHistory([...records].reverse());assert.deepEqual(h.episodes.map(x=>x.id),['b','p','r','u','x']);
 assert.equal(h.counts.belief,1);assert.equal(h.counts.private,1);assert.equal(h.unlinkedUpdates,1);assert.equal(h.episodes[3].transitionStatus,'unlinked');
 assert.ok(h.episodes.every(x=>x.temporalStatus==='historical-observation'));assert.equal(records[0].temporalStatus,undefined);
});
test('Parallax recall requires owner/subject and distinct content, preserves epistemic status and respects budget',()=>{
 const h=psycheHistory(records);
 const x=selectPsyche(h,'Al returned to Munich',{measure,budget:1000});
 assert.deepEqual(x.selected,['p','b']);assert.match(x.content,/SUBJECTIVE BELIEF \(not objective fact\)/);assert.match(x.content,/not established current states/);assert.doesNotMatch(x.content,/No longer believed|recalled a friend/);
 for(const q of ['Al','Munich','Alfred Munich'])assert.equal(selectPsyche(h,q,{measure,budget:1000}).selected.length,0);
 assert.equal(selectPsyche(h,'Al Munich',{measure,budget:1}).selected.length,0);
 assert.deepEqual(selectPsyche(h,'Al Munich',{measure,budget:1000,already:['annotation p']}).selected,['b']);
});
test('Chronicle uses bounded optional historical context only for an active verified source',async()=>{
 const row=(id,hash,body)=>({_memoryRef:{id,hash},mes:'<ru>ordinary story</ru><en><details closed><summary>recap</summary>\n'+body+'\n</details></en>'});
 const rows=[row('a','v1','HIDDEN [BELIEF | owner: Al | known: Al]: Suspected Edward preferred Munich.'),row('b','v2','protected')],refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(x=>x._memoryRef.id===ref.id);
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'Ordinary historical prose.'},refs,read);s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 let p=projectMemory(s,rows,'','Al Munich',null,measure);assert.equal(p.psyche.recall.selected,1);assert.ok(p.blocks.some(b=>b.source==='memory:psyche'));assert.ok(p.tokens<=s.budget);
 p=projectMemory(s,rows,'','Al',null,measure);assert.equal(p.psyche.recall.selected,0);
 p=projectMemory({...s,budget:256},rows,'','Al Munich',null,measure);assert.equal(p.psyche.recall.selected,0);
 p=projectMemory(s,[row('a','changed','ordinary'),rows[1]],'','Al Munich',null,measure);assert.equal(p.psyche.recall.selected,0);assert.ok(!p.blocks.some(b=>b.source==='memory:psyche'));
});

test('observed scene owner can recall an attributed belief without topic cues, never certifying a current state',()=>{
 const h=psycheHistory(records);
 const x=selectPsyche(h,'tea and weather',{measure,budget:1500,sceneText:'Al sits at the table.'});
 assert(x.selected.includes('b'));assert.match(x.content,/SUBJECTIVE BELIEF/);assert.match(x.content,/not established current states/);
 assert.equal(selectPsyche(h,'tea and weather',{measure,budget:1500,sceneText:'Someone else sits at the table.'}).selected.length,0);
});

test('Psyche preserves current owner and topic cues after the retrieval query grows beyond its window limit',()=>{
 const h=psycheHistory([mk('r1','residue','The observatory recalls a winter farewell.','Ada',1),mk('r2','residue','The observatory recalls a winter farewell.','Ada',40),mk('r3','residue','The observatory recalls a winter farewell.','Ada',80),mk('other','residue','The observatory recalls a winter farewell.','Bea',81)]);
 const crowded='Ada enters the observatory. '+Array.from({length:20},(_,i)=>'Ordinary unrelated journey '+i+'.').join(' ');
 const options={measure,budget:2000};
 assert.equal(selectPsyche(h,crowded,options).selected.length,0);
 const recalled=selectPsyche(h,crowded,{...options,sceneCues:['Ada enters the observatory.']});
 assert.deepEqual(recalled.selected,['r3']);
 assert.match(recalled.content,/"distinctMessages":3/);
 assert.equal(selectPsyche(h,crowded,{...options,sceneCues:['Ada eats breakfast.','An unknown traveller visits the observatory.']}).selected.length,0);
 assert.equal(selectPsyche(h,crowded,{...options,sceneCues:['Ada enters the observatory.'],entities:[{id:'a',en:'Ada'},{id:'b',en:'Ada'}]}).selected.length,0);
});

test('shared Psyche accepts a distinctive exact owner-topic pair without Nomina, not a bare name or unrelated owner',async()=>{
 const {assess}=await import('../lib/shared-memory-relevance.js');
 const h=psycheHistory([{...mk('secret','residue','The compass reminded Ada of a winter crossing.','Ada'),hidden:true,readerVisibility:'withheld'}]);
 for(const [q,expected] of [['Ada examines the compass.',true],['Ada.',false],['Bea examines the compass.',false],['Ada pours tea.',false]]){
  const p=selectPsyche(h,q,{measure,budget:2000,sharedAllocator:true,sceneText:q,sceneCues:[q]});const a=assess([p.offer],{primary:q,scene:q,entities:[],discontinuity:false})[0].items.filter(x=>x.eligible);assert.equal(a.length,expected?1:0,q);
  if(expected){const rendered=p.offer.render(new Set(a.map(x=>x.id)));assert.match(rendered,/"readerVisibility":"withheld"/);assert.match(rendered,/"confirmedKnows":\[\]/);assert.match(rendered,/"privateToCharacters":true/);const shifted=assess([p.offer],{primary:q,scene:q,entities:[],discontinuity:true})[0].items;assert(shifted.every(x=>!x.eligible));}
 }
});
