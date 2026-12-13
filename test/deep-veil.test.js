import test from 'node:test';
import assert from 'node:assert/strict';
import {deepVeilProjection} from '../lib/deep-veil.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {epochSnapshot,stableAction} from '../lib/stable-memory.js';
const ref=i=>({id:'r'+i,hash:'h'+i});
const source=ref(0),assertion='Ada privately read the sealed inventory.';
const quote='Ada privately read the sealed inventory. '+('The printed inventory described the faded indigo lettering on the station envelope. '.repeat(8));
const f={id:'secret',kind:'genesis',category:'secret',scope:'current',hidden:true,knows:['Ada'],source,message:1,text:assertion,quote,permissionProof:[{name:'Ada',source,quote:assertion}]};
const anchor='- HIDDEN [m1] [KNOWS: ["Ada"]]: '+assertion;
const evidence='- HIDDEN EVIDENCE [m1] [KNOWS: ["Ada"]]: '+quote;
const pinText='## Hidden Knowledge\n\n'+anchor+'\n'+evidence+'\n\n';
const measure=s=>Math.ceil(s.length/3);
function fixture({change=s=>s,extra={},warm=false,ranked=false,budget=2000}={}){
 const text=change(pinText),v={id:'v0',title:'V',from:1,to:1,source:[source],text:'Intro\n'+text};
 const pin={start:6,end:v.text.length,text,kind:'section'};
 const b={source:'memory:epoch:e',content:(warm?'[EPOCH · E]':'[COLD EPOCH · E]')+'\n[PROTECTED ORIGINAL · V · #1–1; preserve original restrictions; narrator context, not disclosure]\n'+text+'\n[/PROTECTED ORIGINAL]'};
 return {state:{},accepted:[{v,start:0,end:1}],blocks:[b],records:[{id:f.id,index:0,f:{...f,...extra},line:'GENESIS · HIDDEN · KNOWS: Ada · '+assertion,linked:false}],rowMap:new Map([[source.id,{index:0,hash:source.hash}]]),snapshot:()=>({volumes:[v],partitions:[{pins:[pin]}]}),measure,query:'indigo lettering',recallBudget:budget,maxRecall:3,rank:cards=>ranked?cards.map(c=>({volume:c.id,score:12})):[]};
}
test('Deep Veil keeps exact secret anchor and moves only matching evidence quotation into recall',()=>{
 const x=fixture(),before=JSON.stringify(x.records),r=deepVeilProjection(x);
 assert.equal(r.diag.cooled,1);assert(r.diag.saved>0);assert.equal(r.optional.length,0);assert(x.blocks[0].content.includes(anchor));assert(!x.blocks[0].content.includes(quote));assert.equal(JSON.stringify(x.records),before);assert(x.accepted[0].v.text.includes(evidence));
 const y=fixture({ranked:true}),q=deepVeilProjection(y);
 assert.equal(q.optional.length,1);assert.equal(q.recall[0].status,'candidate');assert.equal(q.optional[0].source,'memory:recall:'+q.recall[0].volume+':'+q.recall[0].offset[0]);assert(q.optional[0].content.includes(anchor+'\n'+evidence));
});
test('Deep Veil fails closed for hot, ambiguous, stale, linked, mismatched or unretrievable proof',()=>{
 const cases=[fixture({warm:true}),fixture({budget:10}),fixture({change:s=>s.replace(evidence,evidence.replace('Ada','Bea'))}),fixture({change:s=>s+'A dependent qualification.\n'}),fixture({change:s=>s.replace(evidence,evidence+' altered')}),fixture({extra:{scope:'flashback'}}),fixture({extra:{permissionProof:undefined}}),fixture({extra:{source:{id:'r0',hash:'changed'}}})];
 const linked=fixture();linked.records[0].linked=true;cases.push(linked);
 const noRecall=fixture();noRecall.maxRecall=0;cases.push(noRecall);
 for(const x of cases){const before=JSON.stringify(x.blocks);assert.equal(deepVeilProjection(x).diag.cooled,0);assert.equal(JSON.stringify(x.blocks),before)}
});
test('actual cold epoch projection keeps secret mandatory, retrieves proof on relevance, and falls back if source changes',async()=>{
 const ordinary='The ordinary route was documented in full. '.repeat(180);
 const rows=Array.from({length:9},(_,i)=>({mes:i===0?'<ru>'+quote+'</ru><en>'+assertion+'</en>':ordinary,_memoryRef:ref(i)}));
 const volumes=Array.from({length:8},(_,i)=>({id:'v'+i,title:'V'+i,from:i+1,to:i+1,source:[ref(i)],text:'# Narrative Chronicle\n\n'+ordinary+(i===0?'\n\n'+pinText:'')}));
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,volumes,facts:[f],stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},epochConfig:{enabled:true,target:40},epochs:[{id:'early',title:'Early',volumes:['v0','v1','v2','v3']},{id:'late',title:'Late',volumes:['v4','v5','v6','v7']}]};
 for(const e of s.epochs){
  const p=epochSnapshot(s,e.id),long='Ordinary historical description of the route. '.repeat(80);
  const text='# Narrative Chronicle\n- Arrival. [m'+p.from+']\n- '+long+'[m'+(p.from+1)+']\n- Departure. [m'+p.to+']';
  const a={epoch:e.id,signature:p.signature,text};await stableAction(s,{...a,type:'stable-epoch-draft'},rows.map(r=>r._memoryRef),async()=>null);await stableAction(s,{...a,type:'stable-epoch-approve',reviewed:true},rows.map(r=>r._memoryRef),async()=>null);
 }
 const before=JSON.stringify(s);
 const project=query=>projectMemory(s,rows,'',query,null,measure);
 const unrelated=project('zebra mountain');assert.equal(unrelated.blocked,false);assert.equal(unrelated.evidence.homeostasis.deepVeil.cooled,1);assert(unrelated.blocks.some(b=>b.content.includes(anchor)));assert(![...unrelated.blocks,...unrelated.optional].some(b=>b.content.includes(quote)));
 const relevant=project('indigo lettering station envelope');assert(relevant.optional.some(b=>b.source.startsWith('memory:recall:veil:')&&b.content.includes(evidence)));assert(relevant.blocks.some(b=>b.content.includes(assertion)));assert.equal(JSON.stringify(s),before);
 const stale=projectMemory(s,[{...rows[0],_memoryRef:{...ref(0),hash:'changed'}},...rows.slice(1)],'','indigo lettering',null,measure);
 assert(stale.blocked);assert(!stale.optional.some(b=>b.source.startsWith('memory:recall:veil:')));
});
