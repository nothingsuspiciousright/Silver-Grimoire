import test from 'node:test';
import assert from 'node:assert/strict';
import {sealColdSecrets} from '../lib/eternal-deck.js';
import {prioritizeNominaHints} from '../lib/nomina.js';
const source={id:'r0',hash:'h0'},topic='station inventory';
const text='The station inventory contains a private description of the faded blue markings and the unusual numbered entries in the sealed envelope. '+('The confidential record contains the exact observations from that evening. '.repeat(8)).trim();
const f={id:'secret',kind:'genesis',category:'secret',scope:'current',hidden:true,knows:['Ada'],text,quote:text,source,message:1,permissionProof:[{name:'Ada',source,quote:'Ada read the inventory.'}]};
const card='- HIDDEN CARD [m1] [KNOWS: ["Ada"]] [TOPIC: "station inventory"]: '+text;
const measure=s=>Math.ceil(s.length/3);
function fixture({change=s=>s,extra={},query='zebra mountain',warm=false,rank=()=>[],boundary=40,budget=4000}={}){
 const raw=change('## Hidden Knowledge\n\n'+card+'\n\n'),v={id:'v',title:'V',from:1,to:1,source:[source],text:raw};
 const block={source:'memory:epoch:e',content:(warm?'[EPOCH · E]':'[COLD EPOCH · E]')+'\n[PROTECTED ORIGINAL · V · #1–1; preserve original restrictions; narrator context, not disclosure]\n'+raw+'\n[/PROTECTED ORIGINAL]'};
 const rec={id:'secret',index:0,f:{...f,...extra},line:'GENESIS · HIDDEN · KNOWS: Ada · secret · '+text,linked:false};
 return {state:{},accepted:[{v,start:0,end:1}],blocks:[block],records:[rec],rowMap:new Map([['r0',{index:0,hash:'h0'}]]),snapshot:()=>({volumes:[v],partitions:[{pins:[{start:0,end:raw.length,text:raw,kind:'section'}]}]}),measure,query,recentBoundary:boundary,recallBudget:budget,maxRecall:3,rank};
}
test('Eternal Deck cold card keeps exact topic, audience and source in a compact seal without touching originals',()=>{
 const x=fixture(),before=JSON.stringify(x.records[0].f),p=sealColdSecrets(x);
 assert.equal(p.sealed,1);assert(p.saved>0);assert(x.records[0].line.includes('KNOWS: Ada'));assert(x.records[0].line.includes(topic));assert.match(x.records[0].line,/SEAL S1-/);assert(!x.records[0].line.includes(text));assert(!x.blocks[0].content.includes(text));assert(x.accepted[0].v.text.includes(text));assert.equal(JSON.stringify(x.records[0].f),before);
});
test('Eternal Deck always restores full assertion for topic, holder or positive rank; no stored changes',()=>{
 for(const x of [fixture({query:'Ada arrived'}),fixture({query:'station inventory'}),fixture({rank:cards=>cards.map(c=>({volume:c.id,score:1}))})]){
  const before=JSON.stringify(x.blocks);assert.equal(sealColdSecrets(x).sealed,0);assert.equal(JSON.stringify(x.blocks),before);assert(x.records[0].line.includes(text));
 }
});
test('Eternal Deck rejects ambiguous and stale cards, current sources and references',()=>{
 const cases=[fixture({warm:true}),fixture({boundary:0}),fixture({budget:5}),fixture({change:s=>s+'Dependent context.\n'}),fixture({change:s=>s.replace('["Ada"]','["Bea"]')}),fixture({change:s=>s.replace('"station inventory"','"invented subject"')}),fixture({extra:{source:{id:'r0',hash:'changed'}}}),fixture({extra:{permissionProof:undefined}}),fixture({extra:{kind:'anima'}}),fixture({extra:{uncertainty:'unresolved'}})];
 const linked=fixture();linked.records[0].linked=true;cases.push(linked);
 const folded=fixture();folded.records[0].line+=' · AEGIS A1 (m1)';cases.push(folded);
 for(const x of cases){const before=JSON.stringify({blocks:x.blocks,records:x.records});assert.equal(sealColdSecrets(x).sealed,0);assert.equal(JSON.stringify({blocks:x.blocks,records:x.records}),before)}
});
test('Nomina prioritizes recurring new spellings without inventing pairs or discarding original hints',()=>{
 const rows=[{nameHints:{en:['Known Person','Other Name','Anne Alwater'],ru:['Известный Человек','Другое Имя','Энн Алвотер']}},{nameHints:{en:['Anne Alwater','Known Person'],ru:['Энн Алвотер','Известный Человек']}}];
 const initial=structuredClone(rows);prioritizeNominaHints(rows,[{en:'Known Person',ru:'Известный Человек'}]);
 assert.equal(rows[0].nameHints.en[0],'Anne Alwater');assert.equal(rows[0].nameHints.ru[0],'Энн Алвотер');
 assert.deepEqual(rows[0].nameHints.registeredPairs,[{en:'Known Person',ru:'Известный Человек'}]);
 for(let i=0;i<rows.length;i++)for(const lang of ['en','ru'])assert.deepEqual([...rows[i].nameHints[lang]].sort(),[...initial[i].nameHints[lang]].sort());
});
