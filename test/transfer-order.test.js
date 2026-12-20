import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyMemory} from '../lib/memory-core.js';
import {epochSnapshot} from '../lib/stable-memory.js';
import {searchNavigator} from '../lib/semantic-navigator.js';
import {transferOrder} from '../lib/transfer-order.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';

const entities=[{id:'a',en:'Lara',ru:'Лара'},{id:'b',en:'Denis',ru:'Денис'}].map(e=>({...e,canonicalByUser:true}));
const direct='Lara gave Denis a silver watch at the station.';
const reverse='Denis gave Lara a silver watch at the station.';
const queries=['Лара подарила Денису серебряные часы на станции.','Денис подарил Ларе серебряные часы на станции.'];
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const row=(id,mes,is_user=false)=>({name:is_user?'Player':'Narrator',mes,is_user,_memoryRef:{id,hash:hash(mes)}});

test('local role order requires a shared action and unambiguous names in one clause',()=>{
 for(const [query,en] of [
  ['Подарок Лары Денису','gave'],['Лара одолжила Денису часы','lent'],
  ['Лара⠀передала⠀Денису⠀часы','handed'],['Лара отправила Денису часы','sent'],
  ['Лара вернула Денису часы','returned']
 ]){
  const matches=transferOrder(query,entities);
  assert.ok(matches('Lara '+en+' Denis a watch.'));
  assert.ok(!matches('Denis '+en+' Lara a watch.'));
  assert.ok(!matches("Lara "+en+" Denis's watch to her sister."));
  assert.ok(!matches('Lara '+en+' Denis and Ruth two watches.'));
  assert.ok(!matches(direct+' '+reverse));
 }
 const gift=transferOrder(queries[0],entities);
 assert.ok(!gift('Lara lent Denis a watch.'));
 assert.ok(!gift('Lara gave Denis nothing.'));
 assert.ok(!gift('Lara gave Denis a watch and Denis gave Lara a flute.'));
 for(const query of ['Лара не подарила Денису часы','Denis was given a watch by Lara.',
  'Лара подарила. Денису принесли часы.',direct+' '+reverse,'A stranger gave Denis a watch.']){
  assert.equal(transferOrder(query,entities),null);
 }
 for(const alias of ['Лара','Денису'])assert.equal(transferOrder(queries[0],[...entities,{id:'c',ru:alias}]),null);
});

test('a role hint only changes rank after automatic evidence checks, never confirmed direction',()=>{
 const {memory:{volumes}}=archive([reverse,direct]);
 const accepted=volumes.map(v=>({v,start:v.from-1,end:v.to}));
 const args={accepted,entities,manual:false};
 const n=searchNavigator({...args,query:queries[0]});
 assert.equal(n.direction,'none');
 assert.deepEqual(n.hits.map(h=>h.text),[direct,reverse]);
 assert.ok(n.hits[0].reasons.some(r=>r.includes('ranking only')&&r.includes('transfer')));
 assert.ok(!n.hits[1].reasons.some(r=>r.includes('transfer')));
 assert.equal(searchNavigator({...args,query:'Лара → Денис: часы'}).hits.length,0);
 assert.equal(searchNavigator({...args,query:'Подарок Лары Денису'}).hits.length,0);
});
function archive(texts){
 const rows=[],volumes=[],epochs=[];
 for(const [i,text] of texts.entries()){
  rows.push(row('u'+i,'Earlier.',true),row('a'+i,'<ru>'+text+'</ru><en>'+text+'</en>'));
  volumes.push({id:'v'+i,title:'Earlier chapter',text,from:rows.length-1,to:rows.length,source:rows.slice(-2).map(r=>r._memoryRef),approvedAt:'fixture'});
 }
 for(let i=0;i<16;i++)rows.push(row('present'+i,'The lamps were lit.',i%2===0));
 const memory={...emptyMemory(),mode:'chronicle',recent:14,worldPulseEnabled:false,volumes,entities,epochs,epochConfig:{enabled:true,target:40},stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:1}};
 const epoch={id:'old',title:'Earlier',volumes:volumes.map(v=>v.id)};
 epochs.push(epoch);
 epoch.distillation={signature:epochSnapshot(memory,epoch.id).signature,text:'The daily routine continued.',approvedAt:'fixture'};
 return {rows,memory};
}

test('one archive slot follows the gift in either direction, including a dot and a swipe',t=>{
 const root=mkdtempSync(join(tmpdir(),'transfer-order-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const sibling='Lara gave Denis a silver watch at the station near Lumen Bay.';
 const distractors=['Lara gave Denis a silver flute at the station.','Lara gave Denis a wooden watch at the station.','Lara gave Denis a silver watch at the tower.'];
 const stories=[archive([sibling,...distractors]),archive([reverse,direct,...distractors]),archive([...distractors,direct,reverse])];
 const before=hash(stories);
 function run(i,budget,query,mode){
  const {memory,rows}=stories[i],history=rows.slice();
  if(mode!=='send')history[history.length-1]=row('last','<mobile_header location="Вокзал"/><ru>'+query+'</ru>');
  if(mode==='swipe')history.push(row('point','.',true));
  const result=compile({rows:history,memory:{...memory,budget},astral:{root,story:hash(i).slice(0,32)},preset:defaultPreset(),settings:{context:100000,output:8000},
   draft:mode==='send'?query:mode==='dot'?'.':'',generationType:mode==='swipe'?'swipe':'normal'});
  assert.equal(result.blocked,false);
  assert.ok(result.budget.memoryBudget.delivered<=budget);
  assert.equal(result.memory.stable.included,1);
  if(mode!=='send')assert.equal(result.messages.filter(m=>m.role==='user').at(-1).content,'.');
  return result.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 }
 assert.ok(run(0,10000,queries[0],'send').includes(sibling));
 for(const i of [1,2])for(const budget of [10000,30000])for(const mode of ['send','dot','swipe'])for(const [j,query] of queries.entries()){
  const wire=run(i,budget,query,mode);
  assert.ok(wire.includes(j?reverse:direct),[i,budget,mode,query].join(' '));
  assert.ok(!wire.includes(j?direct:reverse));
  assert.ok(!wire.includes('Lumen Bay'));
 }
 assert.equal(hash(stories),before);
});
