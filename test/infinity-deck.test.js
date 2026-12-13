import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {epochSnapshot,stableAction,inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {createHash} from 'node:crypto';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ref=i=>({id:'r'+i,hash:'h'+i});
const word=i=>'tarv'+[Math.floor(i/676),Math.floor(i/26)%26,i%26].map(n=>String.fromCharCode(97+n)).join('');
const row=(i,text)=>({name:'Narrator',is_user:false,mes:'<ru>'+text+'</ru><en><details><summary>recap</summary>'+text+'</details></en>',_memoryRef:ref(i)});
async function fixture(count=1000){
 const rows=[],facts=[],volumes=[],epochs=[];
 const ordinary='A journey proceeded through the valley. '.repeat(180);
 const target=17;
 for(let i=0;i<count;i++){
  const topic=word(i),holder='Custodian'+word(i);
  const text='The '+topic+' inventory contains '+('a private observation in the confidential ledger. '.repeat(10)).trim()+'.';
  const source=ref(i),proof=holder+' read the inventory in private.';
  rows.push(row(i,proof+' '+text));
  facts.push({id:'card'+i,kind:'genesis',category:'secret',scope:'current',hidden:true,knows:[holder],text,source,message:i+1,quote:text,permissionProof:[{name:holder,source,quote:proof}]});
 }
 const card=(f,i)=>'- HIDDEN'+(i%2?' CARD':'')+' [m'+(i+1)+'] [KNOWS: '+JSON.stringify(f.knows)+']'+(i%2?' [TOPIC: '+JSON.stringify(word(i))+']':'')+': '+f.text;
 for(let start=0;start<count;start+=50){
  const end=Math.min(count,start+50),id='v'+start;
  const hidden=facts.slice(start,end).map((f,j)=>card(f,start+j)).join('\n');
  volumes.push({id,title:'Volume '+start,from:start+1,to:end,source:rows.slice(start,end).map(r=>r._memoryRef),text:'# Narrative Chronicle\n\n'+ordinary+'\n\n## Hidden Knowledge\n'+hidden+'\n',approvedAt:'fixture'});
  if(volumes.length%2===0)epochs.push({id:'e'+start,title:'Epoch '+start,volumes:volumes.slice(-2).map(v=>v.id),partitionVersion:2});
 }
 for(let i=count;i<count+54;i++)rows.push(row(i,'Zebra mountain.'));
 for(let i=count;i<count+2;i++)volumes.push({id:'v'+i,title:'V'+i,from:i+1,to:i+1,source:[ref(i)],text:ordinary,approvedAt:'fixture'});
 epochs.push({id:'newest',title:'Newest',volumes:volumes.slice(-2).map(v=>v.id),partitionVersion:2});
 const s={...emptyMemory(),mode:'chronicle',recent:14,budget:20000,volumes,epochs,facts,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},epochConfig:{enabled:true,target:40}};
 const refs=rows.map(r=>r._memoryRef);
 for(const e of epochs){
  const p=epochSnapshot(s,e.id);
  const text='# Narrative Chronicle\n- Arrival. [m'+p.from+']\n- '+('A long ordinary description of the journey. '.repeat(40))+'[m'+p.from+']\n- Departure. [m'+p.to+']';
  const a={epoch:e.id,signature:p.signature,text};await stableAction(s,{...a,type:'stable-epoch-draft'},refs,async()=>null);await stableAction(s,{...a,type:'stable-epoch-approve',reviewed:true},refs,async()=>null);
 }
 return {s,rows,target};
}
const body=p=>[...p.blocks,...p.optional].map(b=>b.content).join('\n');
test('Infinity Requiem: a thousand unique protected cards across actual cold epochs, compilation, scene change and rollback',{timeout:180000},async t=>{
 const {s,rows,target}=await fixture(),before=digest({s,rows});
 const project=q=>projectMemory(s,rows,'',q,null,estimate,null,{adaptiveMandatoryBudget:true});
 const unrelated=project('zebra mountain'),d=unrelated.evidence.homeostasis.deck;
 assert.equal(unrelated.blocked,false);assert.equal(d.eligible,1000);assert(d.indexedOnly>950);assert(d.activeSealTokens<=1000);
 assert(unrelated.tokens+unrelated.optional.reduce((n,b)=>n+estimate(b.content),0)<=s.budget);
 assert(!body(unrelated).includes(s.facts[target].text));assert(body(unrelated).includes('OBSIDIAN:'));assert(!body(unrelated).includes('see mandatory verified seal')||d.sealed>0);
 const targetWord=word(target),relevant=project(targetWord);
 assert.equal(relevant.blocked,false);assert(relevant.evidence.homeostasis.deck.warm>=1);
 assert(body(relevant).includes(s.facts[target].text));assert(body(relevant).includes('KNOWS: '+s.facts[target].knows[0]));
 const oldTarget=word(18),legacy=project(oldTarget);assert(body(legacy).includes(s.facts[18].text));
 const cooledAgain=project('zebra mountain');assert.equal(body(cooledAgain),body(unrelated));
 const compiled=compile({rows,memory:s,preset:defaultPreset(),settings:{context:100000,output:8000},draft:targetWord});
 const wire=compiled.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
 assert.equal(compiled.blocked,false);assert(wire.includes(s.facts[target].text));assert(wire.includes(s.facts[target].knows[0]));
 const changed=[...rows];changed[target]={...rows[target],_memoryRef:{...rows[target]._memoryRef,hash:'changed'}};
 const stale=projectMemory(s,changed,'',targetWord,null,estimate,null,{adaptiveMandatoryBudget:true});
 assert(stale.blocked);assert(stale.staleFacts.includes('card'+target));assert(!stale.evidence.homeostasis?.deck?.indexedOnly);
 const branch=inheritStableMemory(s,rows.slice(0,100).map(r=>r._memoryRef));assert(branch.facts.every(f=>f.message<=100));assert(!branch.facts.some(f=>f.id==='card999'));
 assert.equal(digest({s,rows}),before);
 t.diagnostic('INFINITY_DECK_RESULT '+JSON.stringify({cards:s.facts.length,epochs:s.epochs.length,eligible:d.eligible,indexedOnly:d.indexedOnly,legacy:d.legacy,activeSealTokens:d.activeSealTokens,unrelatedTokens:unrelated.tokens,relevantTokens:relevant.tokens,compiledMemory:compiled.budget.layers,storageUnchanged:true}));
});
