import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {replayAnima,stripDelta,animaPrompt,packAnimaRows,historicalAnimaLines} from '../lib/world-pulse/anima.mjs';
import {projectWorldPulse,worldPulseEnabled} from '../lib/world-pulse/adapter.mjs';
import {splitMessage,streamProjection,cleanCopy} from '../public/manuscript-core.js';
const row=(i,mes,is_user=false)=>({mes,is_user,name:is_user?'Player':'Narrator',_memoryRef:{id:'row'+i,hash:'hash'+i}});
const reply=(text,ops=[])=>'<ru>'+text+'</ru>'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->':'')+'\n<en><details><summary>recap</summary>'+text+'</details></en>';
const add={op:'ADD',id:'letter_pending',kind:'task',text:'Deliver the sealed letter',scope:'HIDDEN',known:['Alice']};
const memory={mode:'chronicle',recent:5,evidenceConfig:{anima:true},volumes:[],facts:[],candidates:[]};

test('a discovery alone calls for a delta and the shipped example can start an empty journal',()=>{
 const {base,full}=projectWorldPulse([],memory);
 assert.equal(base,full);
 assert.match(base,/MEANWHILE.*Who learned what/);
 assert.match(base,/Consequential discovery\/disclosure alone needs a knowledge\/state delta/);
 assert.match(base,/only confirmed knowers/);
 assert.match(base,/REVEAL.*only new confirmed recipients/);
 assert.match(base,/Omit the comment if no operation qualifies/);
 const examples=base.match(/<!--SC_WORLD_DELTA [^\r\n]*?-->/g);
 assert.equal(examples?.length,1);
 const scene='Ada and Bea read the ledger together.';
 const plain=reply(scene);
 assert.equal(replayAnima([row(0,plain)]).applied,0);
 const stored=row(0,plain.replace('<en>',examples[0]+'\n<en>'));
 const journal=replayAnima([stored]);
 assert.deepEqual(journal.errors,[]);
 assert.equal(journal.active.length,1);
 const [fact]=journal.active;
 assert.equal(fact.kind,'knowledge');
 assert.equal(fact.scope,'HIDDEN');
 assert.deepEqual(fact.known,['Ada','Bea']);
 assert.equal(stripDelta(stored.mes),plain);
});

test('a private cutaway reaches the next request, and only the disclosed clue gains a new holder',async t=>{
 const root=await mkdtemp(join(tmpdir(),'pulse-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity);
 const spectrum=createRoleplaySpectrum(root,n,identity);
 await spectrum.saveShared({settings:{context:100000,output:8000}});
 let v=await n.create({title:'Observatory',text:'Mira is in the garden.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:4,budget:10000}});
 const clue={op:'ADD',kind:'knowledge',id:'signal_origin',text:'The log locates the signal in the east tower.',scope:'HIDDEN',known:['Iris','Leo']};
 const theory={...clue,id:'signal_cause',text:'The observer proposed that fog might distort the signal.'};
 const answers=[
  reply('Mira rested in the garden. [MEANWHILE] Iris and Leo read the log together. '+clue.text+' '+theory.text,[clue,theory]),
  reply('Iris read Mira the log entry locating the signal in the east tower.',[{op:'REVEAL',id:clue.id,known:['Mira']}])
 ];
 const requests=[];
 const generate=createGeneration(n,spectrum,identity,async(_,options)=>{
  const content=answers[requests.length];
  requests.push(JSON.parse(options.body).messages);
  return Response.json({choices:[{message:{content},finish_reason:'stop'}]});
 });
 const connection={endpoint:'https://example.invalid/v1',key:'',keyless:true,model:'mock',stream:false};
 for(const draft of ['Wait.','Ask Iris about the signal.']){
  v=await generate({story:v.id,revision:v.revision,draft,connection},new AbortController().signal,()=>{});
  const message=(await n.snapshot(v.id)).rowIds.at(-1);
  const delivery=await n.readMemoryDelivery(v.id,message,v.revision,0);
  const entries=delivery.entries.filter(e=>e.source==='memory:world-pulse');
  assert.equal(entries.length,1);
  assert.ok(delivery.wireObserved&&entries[0].confirmed);
  assert.match(entries[0].text,/Consequential discovery\/disclosure alone needs a knowledge\/state delta/);
 }
 assert.equal(requests.length,2);
 const records=messages=>messages.filter(m=>m.role==='system'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))
  .flatMap(m=>m.content.split('\n').filter(line=>line.startsWith('{"id":')).map(JSON.parse));
 const initial=[clue,theory].map(({id,known})=>[id,known]);
 const audience=messages=>records(messages).map(({id,known})=>[id,known]);
 assert.deepEqual(audience(requests[0]),[]);
 assert.deepEqual(audience(requests[1]),initial);
 assert.ok(records(requests[1]).every(r=>r.scope==='HIDDEN'&&r.kind==='knowledge'));
 assert.equal(records(requests[1])[1].text,theory.text);
 assert.ok(!requests[1].some(m=>m.role==='assistant'&&m.content.includes('SC_WORLD_DELTA')));
 const next=await spectrum.preview({story:v.id,revision:v.revision,draft:'.'});
 assert.deepEqual(audience(next.messages),[[clue.id,['Iris','Leo','Mira']],initial[1]]);
 const retry=await spectrum.preview({story:v.id,revision:v.revision,generationMode:'regenerate'});
 assert.deepEqual(audience(retry.messages),initial);
 assert.deepEqual((await n.memory(v.id)).memory.facts,[]);
});

test('original journal restores selected timeline and rejects malformed atomic updates',()=>{
 const rows=[row(0,reply('Alice keeps a sealed letter.',[add])),row(1,reply('Alice delivered the letter.',[{op:'DONE',id:add.id}]))];
 assert.equal(replayAnima(rows).active[0].status,'done');
 assert.equal(replayAnima(rows.slice(0,-1)).active[0].status,'active');
 const bad=row(1,reply('Alice waited.',[{op:'DONE',id:add.id},{op:'UPDATE',id:'unknown_id',text:'wrong'}]));
 assert.equal(replayAnima([rows[0],bad]).active[0].status,'active');
 assert.equal(replayAnima([rows[0],bad]).errors.length,1);
 const p=projectWorldPulse([rows[0],{...rows[1],worldPulseSwipeMismatch:true}],memory);
 assert.match(p.base,/"status":"active"/);
 assert.doesNotMatch(p.base,/"status":"done"/);
});

test('volume-owned exact source produces dynamic hint and ACK retires it',()=>{
 const rows=[row(0,reply('Alice keeps a sealed letter.',[add])),...Array.from({length:7},(_,i)=>row(i+1,'Time passes.',true))];
 const v={id:'v',approvedAt:'today',source:[rows[0]._memoryRef]};
 const m={...memory,volumes:[v],facts:[{kind:'anima',scope:'current',category:'obligation',text:'Deliver the sealed letter',quote:'Alice keeps a sealed letter.',source:rows[0]._memoryRef,volumeId:v.id,hidden:true,knows:['Alice']}]};
 assert.equal(projectWorldPulse(rows,{...m,candidates:m.facts,facts:[]}).diagnostics.hints,0);
 const p=projectWorldPulse(rows,m);assert.equal(p.diagnostics.hints,1);
 assert.doesNotMatch(p.base,/ackTemplate/);
 assert.match(p.full,/ACK records review only/);
 assert.match(p.full,/Consequential discovery\/disclosure alone needs a knowledge\/state delta/);
 const id=p.full.match(/"id":"(hint_[^"]+)"/)[1];
 const ack={op:'ACK',id,evidence:[{ref:0,quote:'Alice keeps a sealed letter.'}]};
 const next=[...rows,row(8,reply('Alice checks the letter.',[ack]))];
 assert.equal(projectWorldPulse(next,m).diagnostics.hints,0);
 assert.equal(projectWorldPulse(next.slice(0,-1),m).diagnostics.hints,1);
 assert.equal(projectWorldPulse([{...rows[0],_memoryRef:{id:'row0',hash:'edited'}},...rows.slice(1)],m).diagnostics.hints,0);
});

test('journal is hidden from rendering and copy but retained in raw source',()=>{
 const raw=reply('Alice waits.',[add]);
 assert.match(raw,/SC_WORLD_DELTA/);
 assert.doesNotMatch(stripDelta(raw),/SC_WORLD_DELTA/);
 assert.doesNotMatch(JSON.stringify(splitMessage(raw)),/SC_WORLD_DELTA/);
 assert.doesNotMatch(streamProjection('<ru>Alice waits.</ru><!--SC_WORLD_DELTA [{"op":'),/SC_WORLD_DELTA/);
 assert.equal(cleanCopy(raw),'Alice waits.');
 assert.equal(worldPulseEnabled(memory),true);
 assert.equal(worldPulseEnabled({...memory,worldPulseEnabled:false}),false);
 assert.equal(worldPulseEnabled({...memory,mode:'off'}),false);
});

test('Metabolism packs active journal losslessly, preserving exact IDs, statuses, scope and source',()=>{
 const ops=Array.from({length:12},(_,i)=>({op:'ADD',id:'item_'+i,kind:'item',text:'The item '+i+' is retained.',scope:i%2?'HIDDEN':'UNSPECIFIED',known:i%2?['Alice']:[],...(i===2?{subject:'Alice',slot:'item_two',due:{date:'1890-09-08',time:null}}:{})}));
 const rows=[row(0,reply('Items are kept.',ops)),row(1,reply('One item is delivered.',[{op:'DONE',id:'item_3',text:'Delivered to Alice.'}]))];
 const state=replayAnima(rows),measure=s=>s.length,m={...memory,stableConfig:{living:true}};
 const plain=animaPrompt(state),packed=animaPrompt(state,{compactActive:true});
 const original=plain.split('\n').filter(l=>l.startsWith('{"id":')).map(JSON.parse);
 let fields=[];const decoded=[];
 for(const l of packed.split('\n')){
  if(l.startsWith('FIELDS '))fields=JSON.parse(l.slice(7));
  else if(l.startsWith('["item_'))decoded.push(Object.fromEntries(JSON.parse(l).map((v,i)=>[fields[i],v])));
 }
 assert.equal(original.length,12);assert.deepEqual(decoded,original);
 assert(decoded.some(r=>r.id==='item_3'&&r.status==='done'&&r.scope==='HIDDEN'&&r.known[0]==='Alice'));
 const p=projectWorldPulse(rows,m,{measure});
 assert.equal(p.diagnostics.metabolism.format,'columnar');assert(p.diagnostics.metabolism.saved>0);assert.equal(p.diagnostics.metabolism.activeRetained,12);
 assert(!projectWorldPulse(rows,memory,{measure}).base.includes('FIELDS '));
 assert(!projectWorldPulse(rows.slice(0,1),m,{measure}).base.includes('Delivered to Alice.'));
});
test('Metabolism retains historical private evidence and only uses packing when measured smaller',()=>{
 const rows=[row(0,reply('Alice knows the old location.',[{op:'ADD',id:'private_place',kind:'knowledge',text:'Old location',scope:'HIDDEN',known:['Alice']} ])),row(1,reply('Alice knows the new location.',[{op:'UPDATE',id:'private_place',text:'New location'}]))];
 const state=replayAnima(rows);
 assert(animaPrompt(state,{compactActive:true}).includes('Historical / other-branch HIDDEN evidence'));
 assert(animaPrompt(state,{compactActive:true}).includes('Old location'));
 const p=projectWorldPulse(rows,{...memory,stableConfig:{living:true}},{measure:s=>s.length});
 assert.equal(p.diagnostics.metabolism.protectedHistoryRetained,1);assert.equal(p.diagnostics.metabolism.format,'objects');
});

test('Veil packs historical journal rows losslessly without making old holders current',()=>{
 const ops=Array.from({length:12},(_,i)=>({op:'ADD',id:'secret_'+i,kind:'knowledge',text:'Old secret '+i,scope:'HIDDEN',known:['Alice','Raven']}));
 const rows=[row(0,reply('Old secrets.',ops)),row(1,reply('New secrets.',ops.map((o,i)=>({op:'UPDATE',id:o.id,text:'New secret '+i}))))];
 const state=replayAnima(rows),original=historicalAnimaLines(state.protectedHistory).map(JSON.parse);
 let fields=[];const decoded=[];
 for(const l of historicalAnimaLines(state.protectedHistory,true)){
  if(l.startsWith('FIELDS '))fields=JSON.parse(l.slice(7));
  else if(l.startsWith('['))decoded.push(Object.fromEntries(JSON.parse(l).map((v,i)=>[fields[i],v])));
 }
 assert.equal(original.length,12);assert.deepEqual(decoded,original);
 assert(decoded.every(r=>r.superseded&&r.known.includes('Alice')&&r.text.startsWith('Old secret')));
 const p=projectWorldPulse(rows,{...memory,stableConfig:{living:true}},{measure:s=>s.length});
 assert.equal(p.diagnostics.veil.historyFormat,'columnar');assert(p.diagnostics.veil.saved>0);assert.equal(p.diagnostics.veil.historicalRetained,12);
 assert.match(p.base,/Historical rows only/);
 assert(!projectWorldPulse(rows.slice(0,1),{...memory,stableConfig:{living:true}},{measure:s=>s.length}).base.includes('New secret'));
});

test('Living Awareness replays provisional later knowledge from selected completed original prose only',async()=>{
 const {awarenessVersion}=await import('../lib/chronos.js');
 const first=row(0,reply('Imelda recommended ash to Anne.'));
 const fact={id:'ash-fact',kind:'genesis',scope:'current',category:'event',hidden:false,knows:[],text:'Imelda recommended ash to Anne.',quote:'Imelda recommended ash to Anne.',source:first._memoryRef};
 const version=awarenessVersion(fact),quote='Anne told Sebastian about Imelda’s ash recommendation.';
 const observation={op:'AWARENESS',version,subject:'Sebastian',state:'known',basis:'told',quote};
 const learned=row(1,reply(quote,[observation]));
 const m={...memory,stableConfig:{enabled:true,living:true},facts:[fact]};
 const a=projectWorldPulse([first,learned],m);
 assert.equal(a.awareness.events.length,1);
 assert.equal(a.awareness.histories[0].current.state,'known');
 assert.equal(a.diagnostics.chronos.provisional,true);
 assert.equal(a.awareness.events[0].source.id,'row1');
 assert(!a.base.includes('ash recommendation'));assert.deepEqual(fact.knows,[]);
 const lost=row(2,reply('Sebastian explicitly forgot the conversation.',[{...observation,state:'unavailable',basis:'explicit-forgetting',quote:'Sebastian explicitly forgot the conversation.'}]));
 const b=projectWorldPulse([first,learned,lost],m);
 assert.equal(b.awareness.histories[0].current.state,'unavailable');
 assert.equal(b.awareness.histories[0].observations.length,2);
 assert.equal(projectWorldPulse([first,learned],m).awareness.histories[0].current.state,'known');
 for(const bad of [
  {...learned,worldPulseSwipeMismatch:true},
  {...learned,swipe_id:1,swipes:[learned.mes,'different selected text']},
  row(1,reply('Sebastian waited.',[observation])),
  row(1,reply('Sebastian waited.',[{...observation,quote:'Unverified recap'}])),
  row(1,'<ru>'+quote+'</ru><!--SC_WORLD_DELTA '+JSON.stringify([observation])+'-->'),
  row(1,reply(quote,[{...observation,version:'stale-version'}])),
  row(1,reply(quote,[observation]),true)
 ]){
  const p=projectWorldPulse([first,bad],m);
  assert.equal(p.awareness.events.length,0);
 }
 assert.equal(projectWorldPulse([first,learned],{...m,facts:[{...fact,hidden:true}]}).awareness.events.length,0);
 assert.equal(projectWorldPulse([first,learned],{...m,facts:[{...fact,text:'A different claim'}]}).awareness.events.length,0);
});
test('Living Awareness isolates branches and optional malformed annotations cannot roll back ordinary world operations',async()=>{
 const {awarenessVersion}=await import('../lib/chronos.js');
 const first=row(0,reply('Imelda recommended ash to Anne.',[add]));
 const fact={id:'ash-fact',kind:'genesis',scope:'current',category:'event',hidden:false,knows:[],text:'Imelda recommended ash to Anne.',quote:'Imelda recommended ash to Anne.',source:first._memoryRef};
 const quote='Anne told Sebastian about the ash broom.';
 const op={op:'AWARENESS',version:awarenessVersion(fact),subject:'Sebastian',state:'known',basis:'told',quote};
 const main=row(1,reply(quote,[op,{op:'AWARENESS',state:'invalid'},{op:'DONE',id:add.id}]));
 const m={...memory,stableConfig:{enabled:true,living:true},facts:[fact]};
 const normal=projectWorldPulse([first,main],m);
 assert.equal(normal.awareness.events.length,1);assert.equal(normal.awareness.rejected,1);
 assert.equal(replayAnima([first,main]).active[0].status,'done');
 const fork=row(2,reply('A different timeline begins.',[{op:'BRANCH',id:'alternate'}]));
 const cross=row(3,reply(quote,[op]));
 const other=projectWorldPulse([first,main,fork,cross],m);
 assert.equal(other.awareness.events.length,0);assert.equal(other.awareness.deferred,2);
 const back=row(4,reply('The main timeline resumes.',[{op:'BRANCH',id:'main'}]));
 const returned=projectWorldPulse([first,main,fork,cross,back],m);
 assert.equal(returned.awareness.events.length,1);
 assert.equal(returned.awareness.histories[0].current.message,2);
});

test('complete original journal tolerates bounded text overflow without truncating or relaxing reviewed proposals',async()=>{
 const {cleanAnimaProposal}=await import('../lib/world-pulse/aeterna.mjs');
 const text='A witnessed event. '.repeat(25).trim();
 assert.ok(text.length>400&&text.length<=480);
 const original=row(0,reply('Alice keeps a sealed letter.',[{...add,text}]));
 const replay=replayAnima([original]);
 assert.equal(replay.active[0].text,text);
 assert.equal(replay.errors.length,0);
 const later=row(1,reply('Alice waits.',[{op:'UPDATE',id:add.id,text:'B'.repeat(480)}]));
 assert.equal(replayAnima([original,later]).active[0].text.length,480);
 const oversized=row(1,reply('Alice waits.',[{op:'UPDATE',id:add.id,text:'B'.repeat(481)}]));
 assert.equal(replayAnima([original,oversized]).active[0].text,text);
 const proposal={op:'UPDATE',id:add.id,expectedText:text,text:'A brief change.',evidence:[{ref:0,quote:'Alice keeps a sealed letter.'}]};
 assert.equal(cleanAnimaProposal(proposal,[0]).animaProposal.expectedText,text);
 assert.deepEqual(cleanAnimaProposal({...proposal,text},[0]),{});
});

test('identical metadata on an original update is harmless; changed audience is never applied',()=>{
 const original=row(0,reply('Alice knows the room.',[{op:'ADD',id:'room_location',kind:'location',text:'First room',scope:'HIDDEN',known:['Alice','Bea'],lifetime:'day'}]));
 const update={op:'UPDATE',id:'room_location',text:'Second room',scope:'HIDDEN',known:['Bea','Alice'],kind:'location',lifetime:'day'};
 const accepted=replayAnima([original,row(1,reply('Alice and Bea enter the second room.',[update]))]);
 assert.equal(accepted.active[0].text,'Second room');
 assert.deepEqual(accepted.active[0].known,['Alice','Bea']);
 assert.equal(accepted.errors.length,0);
 const denied=replayAnima([original,row(1,reply('Alice enters alone.',[{...update,known:['Alice']}]))]);
 assert.equal(denied.active[0].text,'First room');
 assert.deepEqual(denied.active[0].known,['Alice','Bea']);
 assert.equal(denied.errors.length,1);
});

test('isolated original audience conflicts retain independent operations but cannot disclose changed rows',()=>{
 const original=row(0,reply('Alice knows the room.',[{op:'DAY',date:'2013-10-12'},{op:'CLOCK',time:'18:00'},{op:'ADD',id:'room_location',kind:'location',text:'First room',scope:'HIDDEN',known:['Alice']},add]));
 const conflict={op:'UPDATE',id:'room_location',text:'A private second room',scope:'HIDDEN',known:['Bea']};
 const independent={op:'ADD',id:'garden_note',kind:'knowledge',text:'Charlie read the garden note',scope:'HIDDEN',known:['Charlie']};
 const next=ops=>row(1,reply('Independent scenes.',ops));
 const replay=replayAnima([original,next([conflict,independent,{op:'CLOCK',time:'18:15'}])]);
 assert.equal(replay.active.find(r=>r.id==='room_location').text,'First room');
 assert.deepEqual(replay.active.find(r=>r.id==='room_location').known,['Alice']);
 assert.deepEqual(replay.active.find(r=>r.id==='garden_note').known,['Charlie']);
 assert.equal(replay.time,'18:15');
 assert.equal(replay.recoveredBlocks,1);
 assert.equal(replay.errors.length,1);
 const diag=projectWorldPulse([original,next([conflict,independent,{op:'CLOCK',time:'18:15'}])],memory).diagnostics;
 assert.equal(diag.rejectedBlocks,0);assert.equal(diag.deferredOperations,1);assert.equal(diag.recoveredBlocks,1);
 for(const unsafe of [
  [conflict,independent,{op:'UPDATE',id:'unknown_id',text:'missing'}],
  [conflict,independent,{op:'DAY',date:'2013-10-13'}],
  [conflict,independent,{op:'UPDATE',id:'room_location',text:'duplicate target'}],
  [conflict,independent,{op:'REVEAL',id:add.id,known:['Bea']}],
  [{...conflict,known:42},independent],
  [conflict,independent,{op:'CLOCK',time:'17:59'}]
 ]){
  const failed=replayAnima([original,next(unsafe)]);
  assert.equal(failed.active.some(r=>r.id==='garden_note'),false);
  assert.equal(failed.time,'18:00');
  assert.equal(failed.recoveredBlocks,0);
 }
});

test('existing state updates remain atomic even alongside an isolated audience conflict',()=>{
 const original=row(0,reply('Alice knows the room.',[{op:'ADD',id:'room_location',kind:'location',text:'First room',scope:'HIDDEN',known:['Alice']},add]));
 const conflict={op:'UPDATE',id:'room_location',text:'Second room',scope:'HIDDEN',known:['Bea']};
 const done={op:'DONE',id:add.id,text:'Delivered.'};
 const replay=replayAnima([original,row(1,reply('Ambiguous report.',[conflict,done]))]);
 assert.equal(replay.active.find(r=>r.id===add.id).status,'active');
 assert.equal(replay.errors.length,1);
 assert.equal(replay.recoveredBlocks,0);
 const independent={op:'ADD',id:'garden_note',kind:'knowledge',text:'Charlie read a note',scope:'HIDDEN',known:['Charlie']};
 const partial=replayAnima([original,row(1,reply('Ambiguous report.',[conflict,done,independent]))]);
 assert.equal(partial.active.find(r=>r.id===add.id).status,'active');
 assert.equal(partial.active.find(r=>r.id==='garden_note').status,'active');
 assert.equal(partial.recoveredBlocks,1);
 assert.equal(partial.errors.filter(x=>x.partial).length,2);
});
