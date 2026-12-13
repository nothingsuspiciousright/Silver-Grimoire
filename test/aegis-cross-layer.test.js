import test from 'node:test';
import assert from 'node:assert/strict';
import {foldEpochSecretCopies} from '../lib/aegis-cross-layer.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {epochSnapshot,stableAction} from '../lib/stable-memory.js';
const refs=Array.from({length:3},(_,i)=>({id:'r'+i,hash:'h'+i}));
const detail='The private letter records an unusual sequence of observations at the abandoned station, the sealed inventory, the rain damaged register, and the exact date of the confidential meeting.';
const disclosure='Ada read the letter in private. '+detail;
const raw='- HIDDEN [m1] [KNOWS: ["Ada"]]: '+detail;
const fact={id:'private',kind:'genesis',category:'secret',scope:'current',hidden:true,knows:['Ada'],source:refs[0],message:1,quote:detail,text:detail,permissionProof:[{name:'Ada',source:refs[0],quote:'Ada read the letter in private.'}]};
const measure=s=>Math.ceil(s.length/3);
const pin={kind:'section',text:'## Hidden Knowledge\n\n'+raw+'\n\n'};
const v={id:'v',title:'V',from:1,to:1,source:[refs[0]]};
const wrapper='[PROTECTED ORIGINAL · V · #1–1 · section; obey original knowledge restrictions; not public disclosure]\n'+pin.text+'\n[/PROTECTED ORIGINAL]';
function fixture(extra={},change=s=>s){
 const f={...fact,...extra},rec={id:f.id,index:0,f,line:'GENESIS · HIDDEN · KNOWS: Ada · secret · '+f.text,linked:false};
 const text=change(pin.text),block={source:'memory:epoch:e',content:'[EPOCH · E]\n'+wrapper.replace(pin.text,text)+'\n[/EPOCH]'};
 return {state:{},accepted:[{v,start:0,end:1}],blocks:[block],records:[rec],rowMap:new Map([['r0',{index:0,hash:'h0'}]]),snapshot:()=>({volumes:[v],partitions:[{pins:[{...pin,text}]}]}),measure};
}
test('exact structured protected duplicate references a mandatory record and preserves the stored assertion',()=>{
 const x=fixture(),before=JSON.stringify(x.records[0].f),p=foldEpochSecretCopies(x);
 assert.equal(p.references,1);assert(p.saved>0);assert(!x.blocks[0].content.includes(detail));assert.match(x.blocks[0].content,/HIDDEN: same assertion and audience as verified AEGIS A1/);
 assert(x.records[0].line.includes(detail));assert.match(x.records[0].line,/AEGIS A1 \(m1\)/);assert.equal(JSON.stringify(x.records[0].f),before);
});
test('cross-layer folding fails closed for altered scope, audience, source, text, context or uncertain provenance',()=>{
 const cases=[fixture({knows:['Bea']}),fixture({scope:'flashback'}),fixture({sourceBasis:'recap'}),fixture({kind:'anima'}),fixture({permissionProof:undefined}),fixture({source:{id:'r0',hash:'changed'}}),fixture({unconfirmedKnows:['Bea']}),fixture({},s=>s.replace('private letter','confidential letter')),fixture({},s=>s+'A dependent explanation.\n'),fixture({},s=>s.replace('[m1]','[m2]'))];
 const linked=fixture();linked.records[0].linked=true;cases.push(linked);
 const ambiguous=fixture();ambiguous.records.push({...ambiguous.records[0],id:'other'});cases.push(ambiguous);
 for(const x of cases){const before=JSON.stringify({blocks:x.blocks,records:x.records});assert.equal(foldEpochSecretCopies(x).references,0);assert.equal(JSON.stringify({blocks:x.blocks,records:x.records}),before)}
});
test('projection folds only when verified memory and active epoch are actually delivered; stale source cannot use the reference',async()=>{
 const ordinary='Ordinary historical context. '.repeat(150);
 const rows=[{mes:'<ru>'+disclosure+'</ru><en>'+detail+'</en>',_memoryRef:refs[0]},{mes:ordinary,_memoryRef:refs[1]},{mes:'Tail',_memoryRef:refs[2]}];
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},epochConfig:{enabled:true,target:40},volumes:[{...v,text:'# Narrative Chronicle\n\n'+ordinary+'\n\n'+pin.text},{id:'w',title:'W',from:2,to:2,source:[refs[1]],text:ordinary}],epochs:[{id:'e',title:'E',volumes:['v','w']}],facts:[fact]};
 const p=epochSnapshot(s,'e'),a={epoch:'e',signature:p.signature,text:'Ordinary events were recorded.'};
 await stableAction(s,{...a,type:'stable-epoch-draft'},refs,async()=>null);await stableAction(s,{...a,type:'stable-epoch-approve',reviewed:true},refs,async()=>null);
 const before=JSON.stringify(s),q=projectMemory(s,rows,'','Ada letter',null,measure);
 assert.equal(q.blocked,false);assert.equal(q.evidence.homeostasis.crossLayer.references,1);
 const wire=q.blocks.map(b=>b.content).join('\n');assert.equal(wire.split(detail).length,2);assert.match(wire,/HIDDEN · KNOWS: Ada/);assert.equal(JSON.stringify(s),before);
 const missing=projectMemory({...s,facts:[]},rows,'','Ada letter',null,measure);assert(missing.blocks.some(b=>b.content.includes(raw)));assert(!missing.blocks.some(b=>b.content.includes('verified AEGIS A1')));
 const stale=projectMemory(s,[{...rows[0],_memoryRef:{id:'r0',hash:'changed'}},...rows.slice(1)],'','Ada letter',null,measure);assert(stale.blocked);assert(!stale.blocks.some(b=>b.content.includes('verified AEGIS A1')));
});
