// Deterministic narrative laboratory. No model/provider credentials or
// real story data. The oracle describes the authored scene independently
// from the journal annotations and is checked against the outgoing prompt.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {awarenessVersion,replayIndividualAwareness} from '../lib/chronos.js';
import {evidenceRowMap} from '../lib/evidence-sources.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';

const casts=[
 ['Ada','Bela','Ciro','Dara'],['Bela','Ciro','Dara','Ada'],
 ['Ciro','Dara','Ada','Bela'],['Dara','Ada','Bela','Ciro'],
 ['Ada North','Ada South','Bela North','Bela South'],['Aria','Arin','Arlo','Arden']
];
// Dramatic irony, hidden object provenance, red herring, mistaken identity,
// secret correspondence, temporal loops. Generated scenarios are original.
const objects=['scarf','wallet','watch','necklace','coat','satchel'];
const modes=[false,true];
const row=(n,mes,extra={})=>({...extra,mes,_memoryRef:{id:'r'+n,hash:createHash('sha256').update(mes).digest('hex')}});
const story=(prose,ops=[],recap=prose)=>'<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
const hidden=(id,text,known,kind='knowledge')=>({op:'ADD',id,kind,text,scope:'HIDDEN',known});
const memory=(facts=[],living=true)=>({...emptyMemory(),mode:'chronicle',budget:24000,recent:2,facts,stableConfig:{enabled:true,living,recallBudget:4000,maxRecall:3},worldPulseEnabled:true,psycheEnabled:true,psycheResonanceEnabled:true,evidenceConfig:{genesis:true,anima:true}});
const fact=(id,r,text,quote,over={})=>({id,kind:'genesis',category:'event',scope:'current',source:r._memoryRef,text,quote,hidden:false,knows:[],...over});
function pulseRows(text){
 const rows=[];let fields=[];
 for(const line of text.split('\n')){
  if(line.startsWith('Historical /')||line.startsWith('Chapter review')||line.startsWith('WORLD PULSE requests'))break;
  if(line.startsWith('FIELDS ')){fields=JSON.parse(line.slice(7));continue}
  if(line.startsWith('{"id":'))rows.push(JSON.parse(line));
  else if(line.startsWith('[')&&fields.length&&line.startsWith('["')){const values=JSON.parse(line);rows.push(Object.fromEntries(fields.map((k,i)=>[k,values[i]])))}
 }
 return rows;
}
const body=messages=>messages.find(m=>m.role==='system'&&typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content;
const verified=messages=>messages.find(m=>m.role==='system'&&typeof m.content==='string'&&m.content.includes('[VERIFIED MEMORY'))?.content;
const compiled=(rs,s,draft)=>compile({rows:rs,memory:s,preset:defaultPreset(),settings:{context:64000,output:1000},draft});
const order=(values,reverse)=>reverse?[...values].reverse():values;

for(const [owner,witness,observer,outsider] of casts){
 test('lab · disguised ownership and claim-specific audience · '+owner,()=>{
  let cases=0;
  for(const item of objects)for(const living of modes)for(const reverse of modes){
   const observed=observer+' photographed '+witness+' wearing a '+item+'.';
   const secret=owner+' owns the '+item+'.';
   const mixed=observer+' photographed '+witness+' wearing '+owner+'’s '+item+'.';
   const privateSpeech=owner+' privately told '+witness+': "That '+item+' belongs to me."';
   const publicAction=outsider+' knocked on the door.';
   const rs=[row(0,story(privateSpeech+' '+observed+' '+publicAction,order([hidden('photo',mixed,[observer,witness]),hidden('ownership',secret,[owner,witness],'item')],reverse))),row(1,outsider+' asks about the '+item+'.')];
   const original=fact('private',rs[0],secret,privateSpeech,{hidden:true,knows:[owner,witness]});
   const copied=fact('copy',rs[0],secret,privateSpeech);
   const unrelated=fact('door',rs[0],publicAction,publicAction);
   const mixedCopy=fact('mixedcopy',rs[0],mixed,observed);
   const s=memory(order([original,copied,unrelated,mixedCopy],reverse),living);
   const before=structuredClone(s),p=compiled(rs,s,outsider+' asks '+observer+' about the '+item+'.');
   assert.equal(p.blocked,false);
   const records=pulseRows(body(p.messages));
   const photo=records.find(x=>x.id==='photo'),ownership=records.find(x=>x.id==='ownership');
   assert.deepEqual(photo.known,[observer,witness]);assert.ok(photo.text.includes('a '+item));assert.ok(!photo.text.includes(owner+'’s'));
   assert.deepEqual(ownership.known,[owner,witness]);assert.equal(ownership.text,secret);
   const v=verified(p.messages);
   const copies=v.split('\n').filter(x=>x.includes(secret)||x.includes(mixed));
   assert.ok(copies.some(x=>x.includes('KNOWS: '+owner+', '+witness)));
   assert.ok(copies.every(x=>x.includes('HIDDEN · KNOWS:')),'A duplicate may never be projected as unrestricted');
   assert.ok(v.split('\n').some(x=>x.includes(publicAction)&&!x.includes('HIDDEN')));
   assert.deepEqual(s,before,'compilation must not mutate the memory ledger');
   cases++;
  }
  assert.equal(cases,24);
 });
 test('lab · selective revelation, incorrect operation and reset · '+owner,()=>{
  const clue='The letter locates the key in the tower.',theory='The sender may be an impostor.';
  const base=row(0,story(owner+' and '+witness+' read the letter.',[{op:'DAY',date:'2026-01-01'},hidden('clue',clue,[owner,witness]),hidden('theory',theory,[owner,witness])]));
  const reveal=row(1,story(owner+' read the location aloud to '+observer+'.',[{op:'REVEAL',id:'clue',known:[observer]}]));
  const other=row(1,story(owner+' put the letter away.'));
  const alt=row(2,story('The timeline resets.',[{op:'BRANCH',id:'loop_two'}]));
  const back=row(3,story('The original timeline resumes.',[{op:'BRANCH',id:'main'}]));
  const tampered=[{op:'UPDATE',id:'clue',text:'New claim.',known:[outsider]},{op:'RESTRICT',id:'clue',known:[outsider],evidence:[{ref:1,quote:'invented'}]}, {op:'REVEAL',id:'missing',known:[outsider]}, {op:'REVEAL',id:'clue',known:[outsider],evidence:[{ref:1,quote:'invented'}]}];
  for(const living of modes)for(const variant of ['revealed','unselected','otherBranch','returned','invalid0','invalid1','invalid2','invalid3','nextDay']){
   let rs=[base,reveal],expected=[owner,witness,observer];
   if(variant==='unselected'){rs=[base,{...other,swipes:[reveal.mes,other.mes],swipe_id:1}];expected=[owner,witness]}
   if(variant==='otherBranch')rs.push(alt);
   if(variant==='returned')rs.push(alt,back);
   if(variant==='nextDay')rs.push(row(2,story('The next day begins.',[{op:'DAY',date:'2026-01-02'}])));
   if(variant.startsWith('invalid'))rs.push(row(2,story(outsider+' waited.',[{op:'UPDATE',id:'theory',text:'Should rollback.'},tampered[Number(variant.at(-1))]])));
   const p=compiled(rs,memory([],living),outsider+' asks about the letter.');
   assert.equal(p.blocked,false,variant);
   const entries=pulseRows(body(p.messages));
   if(variant==='otherBranch'){assert.equal(entries.length,0);continue}
   assert.deepEqual(entries.find(x=>x.id==='clue').known,expected,variant);
   assert.deepEqual(entries.find(x=>x.id==='theory').known,[owner,witness]);
   assert.equal(entries.find(x=>x.id==='theory').text,theory);
   assert.ok(entries.every(x=>!x.known.includes(outsider)));
   if(variant.startsWith('invalid'))assert.equal(replayAnima(rs).errors.length,1);
  }
 });
 test('lab · knowledge chronology and source mutations · '+owner,()=>{
  const proposition='The sealed letter names the east tower.';
  const start=row(0,story(proposition)),f=fact('claim',start,proposition,proposition);
  const seen=observer+' read the letter naming the east tower.';
  const doubt=observer+' suspected the tower might be a decoy.';
  const forget=observer+' explicitly forgot the location of the tower.';
  const rows=[start,row(1,story(seen)),row(2,story(doubt)),row(3,story(forget))];
  const events=[['known','read',seen],['suspicion','explicit-suspicion',doubt],['unavailable','explicit-forgetting',forget]].map(([state,basis,quote],i)=>({version:awarenessVersion(f),subject:observer,state,basis,quote,source:rows[i+1]._memoryRef}));
  for(const reverse of modes)for(const through of [0,1,2,3])for(const mutation of ['none','stale','swipe','hidden','recapOnly','changedClaim']){
   let rs=rows,fs=[f],expected=['none','known','suspicion','unavailable'][through];
   if(mutation==='stale')rs=[start,row(1,story('Different scene.')),...rows.slice(2)];
   if(mutation==='swipe')rs=[start,{...rows[1],swipes:['other'],swipe_id:0},...rows.slice(2)];
   if(mutation==='hidden')rs=[start,{...rows[1],is_hidden:true},...rows.slice(2)];
   if(mutation==='recapOnly')rs=[start,{...rows[1],mes:story('An unrelated event.',[],seen)},...rows.slice(2)];
   if(mutation==='changedClaim')fs=[{...f,text:'The letter names the west tower.'}];
   if(through===1&&mutation!=='none'||mutation==='changedClaim')expected='none';
   const r=replayIndividualAwareness(fs,order(events,reverse),evidenceRowMap(rs),{through});
   const actual=r.histories[0]?.current.state??'none';
   assert.equal(actual,expected,mutation+' through '+through);
   assert.ok(r.histories.every(h=>h.subject===observer));
  }
 });
}

// A true local provider-boundary test: captured HTTP request body, not a
// preview alone. The stub is injected in-process; example.invalid is never
// contacted. Regeneration must exclude the very response being replaced.
test('lab · full wire, partial disclosure and regeneration with every enabled core memory layer',async t=>{
 const root=await mkdtemp(join(tmpdir(),'memory-lab-wire-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createRoleplaySpectrum(root,n,identity);
 await s.saveShared({settings:{context:64000,output:1000}});
 let v=await n.create({title:'Synthetic laboratory',text:'Dara waited at the gate.'});
 const action=async a=>v=await n.mutate(v.id,{revision:v.revision,op:'memory',action:a});
 await action({type:'settings',mode:'chronicle',recent:4,budget:24000});
 await action({type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:3});
 const initial=story('Ada and Bela read the letter.',[hidden('loc','The letter names the east tower.',['Ada','Bela']),hidden('motive','Bela privately suspects the sender.',['Bela'],'belief')]);
 const disclosed=story('Ada read the location to Ciro.',[{op:'REVEAL',id:'loc',known:['Ciro']}]);
 const replacement=story('Ada put away the letter without reading it aloud.');
 const requests=[],answers=[initial,disclosed,replacement];
 const g=createGeneration(n,s,identity,async(_url,options)=>{
  requests.push(JSON.parse(options.body).messages);
  return Response.json({choices:[{message:{content:answers[requests.length-1]},finish_reason:'stop'}]});
 });
 const connection={endpoint:'https://example.invalid/v1',key:'',keyless:true,model:'synthetic',stream:false};
 for(const draft of ['Wait.','Ask about the letter.'])v=await g({story:v.id,revision:v.revision,draft,connection},new AbortController().signal,()=>{});
 const delivered=v;
 v=await g({story:v.id,revision:v.revision,mode:'regenerate',connection},new AbortController().signal,()=>{});
 assert.equal(requests.length,3);
 for(const index of [1,2]){
  const records=pulseRows(body(requests[index]));
  assert.deepEqual(records.find(x=>x.id==='loc').known,['Ada','Bela']);
  assert.deepEqual(records.find(x=>x.id==='motive').known,['Bela']);
  assert.ok(!requests[index].some(x=>x.role==='assistant'&&typeof x.content==='string'&&x.content.includes('SC_WORLD_DELTA')));
 }
 const next=await s.preview({story:v.id,revision:v.revision,draft:'Ask Ciro.'});
 assert.deepEqual(pulseRows(body(next.messages)).find(x=>x.id==='loc').known,['Ada','Bela']);
 const oldSnapshot=await n.snapshot(delivered.id,delivered.revision);
 const historicalDelivery=await n.readMemoryDelivery(delivered.id,oldSnapshot.rowIds.at(-1),delivered.revision,0);
 const oldPulse=historicalDelivery.entries.find(x=>x.source==='memory:world-pulse');
 assert.ok(historicalDelivery.wireObserved&&oldPulse.confirmed);
 assert.deepEqual(pulseRows(oldPulse.text).find(x=>x.id==='loc').known,['Ada','Bela']);
});

test('lab · one selected-source invariant across journal, fact and legacy empty swipe arrays',()=>{
 const claim='Ada read the sealed letter.';
 const valid=row(0,story(claim,[hidden('letter',claim,['Ada'])]),{swipes:[]});
 const invalid={...valid,swipes:['Different variant.'],swipe_id:0};
 for(const r of [valid,invalid]){
  const p=compiled([r,row(1,'Bela waited.')],memory([],true),'Bela asks.');
  const j=replayAnima([r]);
  const entries=body(p.messages)?pulseRows(body(p.messages)):[];
  assert.equal(j.active.length,r===valid?1:0);
  assert.equal(entries.some(x=>x.id==='letter'),r===valid);
 }
});
