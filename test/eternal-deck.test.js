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
test('Eternal Deck retains explicit topic, while holder and rank-only cues offer bounded restricted recall',()=>{
 const direct=fixture({query:'station inventory'}),before=JSON.stringify(direct.blocks);
 assert.equal(sealColdSecrets(direct).sealed,0);assert.equal(JSON.stringify(direct.blocks),before);assert(direct.records[0].line.includes(text));
 for(const x of [fixture({query:'Ada arrived'}),fixture({rank:cards=>cards.map(c=>({volume:c.id,score:1}))})]){
  x.optionalCards=[];const p=sealColdSecrets(x);assert.equal(p.weakCandidates,1);assert(x.optionalCards[0].block.content.includes(text));assert(x.optionalCards[0].block.content.includes('KNOWS: Ada'));assert(!x.records[0].line.includes(text));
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

test('Obsidian uses bounded dormant seals and leaves no dangling references to indexed-only cards',()=>{
 const x=fixture();x.sealBudget=0;
 const before=JSON.stringify(x.records[0].f),p=sealColdSecrets(x);
 assert.equal(p.indexedOnly,1);assert.equal(p.activeSealTokens,0);assert.equal(p.sealed,0);
 assert.equal(x.records[0].line,'');assert(!x.blocks[0].content.includes('see mandatory verified seal'));
 assert(x.blocks[0].content.includes('indexed locally'));assert(!x.blocks[0].content.includes(text));
 assert.equal(JSON.stringify(x.records[0].f),before);assert(x.accepted[0].v.text.includes(text));
 const relevant=fixture({query:'Ada arrived'});relevant.sealBudget=0;
 relevant.optionalCards=[];assert.equal(sealColdSecrets(relevant).weakCandidates,1);assert(relevant.optionalCards[0].block.content.includes(text));
 const uncertain=fixture({extra:{permissionProof:undefined}});uncertain.sealBudget=0;
 assert.equal(sealColdSecrets(uncertain).indexedOnly,0);assert(uncertain.blocks[0].content.includes(text));
});
test('Obsidian keeps the dormant seal allowance bounded for a thousand independent source cards',()=>{
 const build=(query,rank=()=>[])=>{
  const x=fixture({query,rank}),v=x.accepted[0].v;
  const records=Array.from({length:1000},(_,i)=>{
   const source={id:'r'+i,hash:'h'+i},topic='inventory '+i,assertion='The '+topic+' records '+('a long private historical observation. '.repeat(10)).trim();
   const f={...x.records[0].f,id:'card'+i,source,text:assertion,quote:assertion,message:i+1,knows:['Ada '+i],permissionProof:[{name:'Ada '+i,source,quote:assertion}]};
   return {id:f.id,index:i,f,linked:false,line:'GENESIS · HIDDEN · KNOWS: '+f.knows[0]+' · '+assertion};
  });
  v.source=records.map(r=>r.f.source);v.to=1000;
  v.text='## Hidden Knowledge\n'+records.map((r,i)=>'- HIDDEN CARD [m'+(i+1)+'] [KNOWS: '+JSON.stringify(r.f.knows)+'] [TOPIC: '+JSON.stringify('inventory '+i)+']: '+r.f.text).join('\n')+'\n';
  x.accepted[0].end=1000;x.records=records;x.rowMap=new Map(records.map(r=>[r.f.source.id,{index:r.index,hash:r.f.source.hash}]));
  x.snapshot=()=>({volumes:[v],partitions:[{pins:[{kind:'section',start:0,end:v.text.length,text:v.text}]}]});
  x.blocks[0].content='[COLD EPOCH · E]\n[PROTECTED ORIGINAL · V · #1–1000; preserve original restrictions; narrator context, not disclosure]\n'+v.text+'\n[/PROTECTED ORIGINAL]';
  x.recentBoundary=1000;x.sealBudget=1024;
  return x;
 };
 const x=build('zebra mountain'),p=sealColdSecrets(x);
 assert.equal(p.eligible,1000);assert(p.indexedOnly>950);assert(p.activeSealTokens<=1024);
 assert.equal(x.blocks[0].content.split('indexed locally').length,2);
 const y=build('inventory 17',()=>[{volume:'card17',score:10}]),q=sealColdSecrets(y);
 assert(q.warm>=1);assert(y.records[17].line.includes(y.records[17].f.text));assert(y.blocks[0].content.includes(y.records[17].f.text));
});

test('Eternal Deck adapts old exact restricted lines with no invented topic, including Braille headings',()=>{
 const x=fixture({change:s=>s.replace('Hidden Knowledge','Hidden⠀Knowledge').replace('HIDDEN CARD','HIDDEN').replace(' [TOPIC: "station inventory"]','')});
 x.sealBudget=0;const p=sealColdSecrets(x);assert.equal(p.indexedOnly,1);assert.equal(p.legacy,1);assert(!x.blocks[0].content.includes(text));
 const y=fixture({change:s=>s.replace('HIDDEN CARD','HIDDEN').replace(' [TOPIC: "station inventory"]',''),query:'Ada arrived'});y.sealBudget=0;
 y.optionalCards=[];assert.equal(sealColdSecrets(y).weakCandidates,1);assert(y.optionalCards[0].block.content.includes(text));
});

test('unchanged reviewed restricted verdict can cool, but narrowed or altered audit cannot',()=>{
 const same=fixture({extra:{auditRevision:{originalText:text,originalKnows:['Ada'],reason:'confirmed'}}});
 same.sealBudget=0;assert.equal(sealColdSecrets(same).indexedOnly,1);
 for(const auditRevision of [{originalText:'different',originalKnows:['Ada'],reason:'narrowed'},{originalText:text,originalKnows:['Ada','Bea'],reason:'changed audience'},{originalText:text,originalKnows:['Ada'],originalHidden:false,reason:'restricted'}]){
  const x=fixture({extra:{auditRevision}});x.sealBudget=0;assert.equal(sealColdSecrets(x).indexedOnly,0);
 }
});
test('scene holder offers restricted recall; exact raw or synthesis copies prevent cooling',()=>{
 for(const configure of [
  x=>{x.sceneText='Ada silently pours tea.'},
  x=>{x.sceneText='Ада налила чай.';x.entities=[{id:'a',en:'Ada',ru:'Ада'}]},
  x=>{x.rawContext=['Another perspective: '+text]},
  x=>{x.blocks[0].content+='\nOther synthesis: '+text}
 ]){
  const x=fixture();x.sealBudget=0;x.optionalCards=[];configure(x);const p=sealColdSecrets(x);
  assert(p.sceneWarm+p.seamWarm>0);if(p.seamWarm){assert.equal(p.indexedOnly,0);assert(x.records[0].line.includes(text))}else{assert.equal(p.weakCandidates,1);assert(x.optionalCards[0].block.content.includes(text))}
 }
});
