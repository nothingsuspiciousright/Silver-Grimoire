import test from 'node:test';
import assert from 'node:assert/strict';
import {relicariumCatalog} from '../lib/relicarium.js';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
const measure=s=>Math.ceil(s.length/3);
test('Core Items catalogue separates public facet history and never returns restricted content',()=>{
 const item=(id,slot,text,extra={})=>({id,kind:'anima',category:'object',scope:'current',slot,text,source:{id,hash:'h'},...extra});
 const active=[item('a','object:letter:location','Letter in a desk.'),item('b','object:letter:ownership','Letter belongs to Ada.'),item('c','object:letter:custody','SECRET_SENTINEL',{hidden:true}),item('d','object:other:location','OTHER_SECRET',{knows:['Ada']}),item('e',null,'Historical gift.',{kind:'genesis'})];
 const historical=[item('f','object:letter:location','Letter in kitchen.'),item('g','object:letter:existence','Unknown fate.',{lifecycle:'unknown'})];
 const rowMap=new Map([...active,...historical].map((x,index)=>[x.id,{index,hash:'h'}]));
 const p=relicariumCatalog({active,historical},rowMap);
 assert.equal(p.totalItems,1);assert.equal(p.items[0].records.length,4);assert.equal(p.totalUnlinked,1);
 assert.ok(p.items[0].records.some(x=>x.status==='unknown'));assert.ok(p.items[0].records.some(x=>x.status==='historical'));
 assert.doesNotMatch(JSON.stringify(p),/SECRET/);
});
test('Psyche switches only gate optional recall; volume records and diagnostics survive',async()=>{
 const row=(id,hash,body)=>({_memoryRef:{id,hash},mes:'<ru>Ordinary prose.</ru><en>'+body+'</en>'});
 const rows=[row('a','h1','INTERIOR [RESIDUE | owner: Ada | known: Ada]: The letter recalled winter.'),row('b','h2','protected')],refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,entities:[{id:'ada',en:'Ada',ru:'Ада',aliases_en:[],aliases_ru:[]}]};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'Ordinary archived history.'},refs,read);
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 const p=projectMemory(s,rows,'','Ada letter',null,measure);assert.equal(p.psyche.recall.selected,1);
 for(const key of ['psycheEnabled','psycheMotifsEnabled']){
  const off=projectMemory({...s,[key]:false},rows,'','Ada letter',null,measure);assert.equal(off.psyche.attributed,1);assert.equal(off.psyche.recall.selected,0);assert.deepEqual(off.covered,p.covered);
 }
 const off=projectMemory({...s,psycheResonanceEnabled:false},rows,'','Ада письмо зима',null,measure);assert.equal(off.psyche.recall.selected,0);
 assert.equal(projectMemory({...s,psycheResonanceEnabled:false},rows,'','Ada letter',null,measure).psyche.recall.selected,1);
 assert.equal(s.volumes[0].psyche.records.length,1);
});
