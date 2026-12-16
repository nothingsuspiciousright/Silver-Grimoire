import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {evidenceProjection} from '../lib/evidence-core.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';

const sourceIds=['child','teen','adult','flash'];
const positions=new Map(sourceIds.map((id,index)=>[id,{index}]));
const state=(id,text,slot='condition:ivo:woods',extra={})=>({
 id,kind:'anima',category:'condition',scope:'current',slot,source:{id},text,hidden:false,knows:[],...extra
});
const first=state('child','Ivo fears the woods.');
const middle=state('teen','Ivo can enter the woods with assistance.');
const last=state('adult','Ivo enters the woods alone without fear.');

test('Temporal continuity: the latest same-slot source wins, old values remain and input order is immaterial',()=>{
 for(const facts of [[first,middle,last],[last,first,middle]]){
  const p=evidenceProjection(facts,positions);
  assert.deepEqual(p.active.map(f=>f.id),['adult']);
  assert.deepEqual(p.historical.map(f=>f.id).sort(),['child','teen']);
  assert.deepEqual(p.conflicts,[]);
 }
 const p=evidenceProjection([first,middle,last,state('flash','Ivo feared the woods as a child.',first.slot,{scope:'flashback'})],positions);
 assert.deepEqual(p.active.filter(f=>f.scope==='current').map(f=>f.id),['adult']);
 assert.equal(p.active.find(f=>f.id==='flash').scope,'flashback');
});

test('Temporal continuity: exact-slot conflicts, stale slots, restricted changes and retained-prefix replay',()=>{
 const conflict=evidenceProjection([first,last,{...last,id:'competing',text:'Ivo still fears the woods.'}],positions);
 assert.deepEqual(conflict.conflicts,[first.slot]);
 assert.deepEqual(conflict.active,[]);
 const stale=evidenceProjection([first,middle,last],positions,{staleSlots:new Set([first.slot])});
 assert.deepEqual(stale.active,[]);
 assert.equal(stale.historical.length,3);
 const restricted=evidenceProjection([first,{...last,hidden:true,knows:['Ivo']}],positions);
 assert.deepEqual(restricted.active.map(f=>f.id),['adult']);
 assert.deepEqual(restricted.historical.map(f=>f.id),['child']);
 assert.deepEqual(evidenceProjection([first,middle],positions).active.map(f=>f.id),['teen']);
});

// Deliberately red on the current implementation; do not merge this audit
// branch as a green baseline. Slot aliases need a reviewed upstream identity
// or a conservative conflict disposition, not automatic fuzzy merging.
test('Temporal continuity gap: equivalent state keys must not silently certify incompatible current values',{todo:'Known projection limitation; validate upstream semantic extraction and review before choosing a fix'},()=>{
 const p=evidenceProjection([first,{...middle,slot:'condition:ivo:forest'},{...last,slot:'condition:ivo:woodland-fear'}],positions);
 assert.ok(p.active.length===1||p.conflicts.length>0,'three competing semantic states are simultaneously active without a conflict');
});

test('Temporal continuity: archived appearance versus latest state in a mocked provider request',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-temporal-continuity-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createSpectrum(root,n,identity);
 const old='Ivo had blond hair in his childhood.';
 const change='Years later, Ivo has black hair.';
 let v=await n.create({title:'Synthetic temporal continuity',text:old});
 const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:change});
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Ivo looks at his childhood photograph.'});
 const act=async action=>{v=await n.mutate(id,{revision:v.revision,op:'memory',action});return (await n.memory(id,v.revision)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await act({type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:3});
 const item=(message,quote,text)=>({kind:'anima',message,quote,text,category:'condition',scope:'current',slot:'condition:ivo:hair',hidden:false,knows:[]});
 let m=await act({type:'evidence-batch',from:1,to:2,items:[item(1,old,'Ivo has blond hair.'),item(2,change,'Ivo has black hair.')]});
 m=await act({type:'evidence-review',items:m.candidates.map(c=>({id:c.id,decision:'approve'}))});
 assert.equal(m.facts.length,2);
 m=await act({type:'volume-draft',from:1,to:1,title:'Childhood'});
 await act({type:'draft-edit',id:m.draft.id,text:old});
 m=(await n.memory(id,v.revision)).memory;
 await act({type:'volume-apply',id:m.draft.id});
 const requests=[];
 const generate=createGeneration(n,s,identity,async(_url,o)=>{
  requests.push(JSON.parse(o.body));
  return Response.json({choices:[{message:{content:'Ivo puts the photograph down.'},finish_reason:'stop'}]});
 },null,()=>{});
 const connection={endpoint:'https://example.invalid/v1',model:'mock-model',key:'fixture',stream:false};
 const result=await generate({story:id,revision:v.revision,draft:'Remember the photograph.',connection},new AbortController().signal,()=>{});
 assert.equal(requests.length,1);
 const wire=requests[0].messages.map(x=>x.content).join('\n');
 assert.ok(wire.includes(old),'childhood history should be delivered');
 assert.ok(wire.includes('Ivo has black hair.'),'new state should be delivered');
 assert.ok(!wire.includes('Ivo has blond hair.'),'obsolete state assertion must not reappear as current');
 assert.match(wire,/historical archive|exact historical|historical narrator|historical context/i);
 assert.equal((await n.memory(id,result.revision)).memory.facts.length,2,'old and new records remain stored');
});
