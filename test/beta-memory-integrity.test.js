import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,recapSource,projectMemory,prefixDigest} from '../lib/memory-core.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';

const ref=i=>({id:'row-'+i,hash:'hash-'+i});
const row=(i,mes)=>({mes,_memoryRef:ref(i)});
const fact=(i,id,hidden=false)=>({id,kind:'genesis',text:'FACT-'+id,quote:'Scene '+i,source:ref(i),hidden,knows:hidden?['Ada']:[],scope:'current'});
const volume=(id,from,to)=>({id,title:id,source:Array.from({length:to-from},(_,i)=>ref(from+i)),from:from+1,to,text:'Archived '+from+'–'+to});

test('ambiguous, nested and unfinished recap never silently replace original narrative',()=>{
 const malformed=['<ru>BODY_A</ru><en>A</en><en>B</en>','<ru>BODY_B</ru><en>A</en><en>unfinished','<ru>BODY_C</ru><en><en>nested</en></en>','<ru>BODY_D</ru><en> </en>'];
 for(const mes of malformed)assert.equal(recapSource({mes}).fallback,true);
 const p=compile({rows:[...malformed.map((mes,i)=>row(i,mes)),row(4,'<ru>Valid prose</ru><en>Valid recap</en>')],preset:defaultPreset(),settings:{recapOnly:true,recapDepth:0,context:48000,output:4096}});
 assert.equal(p.blocked,false,p.warnings.join('; '));for(const mes of malformed)assert(p.messages.some(x=>x.content===mes));assert(p.messages.some(x=>x.content==='<en>Valid recap</en>'));assert.equal(p.savings.missingRecaps,4);
});

test('ordinary Chronicle branch keeps grounded secrets, archive and summary, not future records',()=>{
 const refs=Array.from({length:12},(_,i)=>ref(i)),s={...emptyMemory(),mode:'chronicle',recent:2,volumes:[volume('early',0,3),volume('late',8,10)],facts:[fact(1,'early',true),fact(9,'future',true)],entities:[{id:'manual'},{id:'early',en:'Ada',ru:'Ада',aliases_en:[],aliases_ru:[],source:ref(1)},{id:'future',en:'Later',ru:'Позже',aliases_en:[],aliases_ru:[],source:ref(9)}],summaryEnabled:true,summary:{id:'s',text:'Grounded summary',coverage:{end:3,signature:prefixDigest(refs,3)}},draft:{id:'pending'},memoryLinks:[{id:'future-link',from:'early',to:'future',evidence:'future'}]};
 const inherited=inheritStableMemory(s,refs.slice(0,6));
 assert(inherited);assert.equal(inherited.stableConfig.enabled,false);assert.deepEqual(inherited.volumes.map(x=>x.id),['early']);assert.deepEqual(inherited.facts.map(x=>x.id),['early']);assert.deepEqual(inherited.entities.map(x=>x.id),['early']);assert.equal(inherited.summary.text,'Grounded summary');assert.equal(inherited.draft,null);assert.equal(inherited.memoryLinks.length,0);
 const p=projectMemory(inherited,refs.slice(0,6).map((_,i)=>row(i,'Scene '+i)));
 assert.equal(p.blocked,false,p.notes.join('; '));assert(p.blocks.some(x=>x.content.includes('HIDDEN · KNOWS: Ada')&&x.content.includes('FACT-early')));assert(!p.blocks.some(x=>x.content.includes('FACT-future')));
 assert.equal(inheritStableMemory({...s,summary:{manual:true,text:'Unverified future'}},refs.slice(0,6)).summary,null);
 assert.equal(s.facts.length,2);
});

for(const count of [300,1000,3000])test('memory compiler scale '+count+' rows: archive, protected tail and stale fallback',()=>{
 const rows=Array.from({length:count},(_,i)=>row(i,'<ru>Scene '+i+' '+('Narrative '.repeat(10))+'</ru><en>Recap '+i+'</en>'));
 const recent=14,coveredEnd=Math.floor((count-recent)/40)*40;
 const volumes=Array.from({length:coveredEnd/40},(_,i)=>volume('v'+i,i*40,(i+1)*40));
 const memory={...emptyMemory(),mode:'chronicle',recent,budget:32000,volumes,facts:[fact(1,'early',true)],chronicleConfig:{...emptyMemory().chronicleConfig,reservePercent:48}};
 const input={rows,memory,preset:defaultPreset(),settings:{context:48000,output:4096,recapOnly:true,recapDepth:14}};
 const good=compile(input);assert.equal(good.blocked,false,good.warnings.join('; '));assert.equal(good.memory.covered,coveredEnd);assert.equal(good.savings.archivedRowsSkipped,coveredEnd);assert.equal(good.messages.filter(x=>x.content.startsWith('[CHRONICLE · ')).length,volumes.length);assert(good.messages.some(x=>x.content.includes('HIDDEN · KNOWS: Ada')));
 assert(good.messages.some(x=>x.content===rows.at(-1).mes));assert.equal(Object.values(good.budget.layers).reduce((a,b)=>a+b,0),good.budget.estimated);
 const changed=rows.slice();changed[40]={...changed[40],mes:'EDITED_SOURCE_40',_memoryRef:{id:ref(40).id,hash:'edited'}};
 const stale=compile({...input,rows:changed});assert.equal(stale.blocked,false,stale.warnings.join('; '));assert.equal(stale.memory.covered,coveredEnd-40);assert.equal(stale.memory.integrity.fallbackRequired,40);assert.equal(stale.memory.integrity.fallbackMissing,0);assert(stale.messages.some(x=>x.content==='EDITED_SOURCE_40'));assert(stale.messages.some(x=>x.content===rows[41].mes));
});

test('regeneration at #94 with two volumes and fourteen protected slots preserves both archives',()=>{
 const rows=Array.from({length:94},(_,i)=>({...row(i,'Scene '+i+' '+('ordinary text '.repeat(20))),is_user:i%2===0}));
 const memory={...emptyMemory(),mode:'chronicle',recent:14,budget:16000,volumes:[volume('v1',0,40),volume('v2',40,80)]};
 const input={rows,memory,preset:defaultPreset(),settings:{context:100000,output:8000}};
 const normal=compile(input);assert.equal(normal.memory.covered,80);
 for(const generationType of ['regenerate','swipe']){
  const p=compile({...input,rows:rows.slice(0,-1),replacementPending:true,generationType});
  assert.equal(p.memory.covered,80);assert.equal(p.memory.skipped,0);assert.equal(p.memory.integrity.fallbackRequired,0);assert.equal(p.blocked,false,p.warnings.join('; '));
  assert(!p.trace.some(m=>m.source==='history:93'));assert(p.trace.some(m=>m.source==='history:92'));
 }
 const deleted=compile({...input,rows:rows.slice(0,-1)});
 assert.equal(deleted.memory.covered,40);assert.equal(deleted.memory.integrity.archiveIssues[0].reason,'protected-tail');
 const changed=rows.slice(0,-1);changed[50]={...changed[50],_memoryRef:{...ref(50),hash:'changed'}};
 const stale=compile({...input,rows:changed,replacementPending:true,generationType:'swipe'});
 assert.equal(stale.memory.covered,40);assert.equal(stale.memory.integrity.archiveIssues[0].reason,'changed-source');
 const missing=projectMemory({...memory,volumes:[volume('invalid',0,94)],recent:1},rows.slice(0,-1),'','',null,undefined,null,{replacementPending:true});
 assert.equal(missing.covered.length,0);
 const factFromRemoved=compile({...input,rows:rows.slice(0,-1),replacementPending:true,generationType:'regenerate',memory:{...memory,facts:[fact(93,'removed-response')]}});
 assert(factFromRemoved.blocked);assert(!factFromRemoved.messages.some(m=>m.content.includes('FACT-removed-response')));
});

test('Chronicle automatically grows mandatory memory allowance without changing saved settings or exceeding total context',()=>{
 const rows=[row(0,'Old scene'),row(1,'Recent scene'),{...row(2,'Newest question'),is_user:true}];
 const v={...volume('first',0,1),text:'Historical archive. '.repeat(180)};
 const memory={...emptyMemory(),mode:'chronicle',recent:2,budget:256,volumes:[v]};
 const good=compile({rows,memory,preset:defaultPreset(),settings:{context:12000,output:1024}});
 assert.equal(good.blocked,false,good.warnings.join('; '));
 assert.equal(good.memory.budgetAllocation.configured,256);
 assert(good.memory.budgetAllocation.expanded);
 assert.equal(good.memory.budgetAllocation.optional,0);
 assert(good.messages.some(m=>m.content.includes(v.text.trim())));
 assert(good.messages.some(m=>m.content==='Recent scene'));
 assert(good.messages.some(m=>m.content==='Newest question'));
 assert.equal(memory.budget,256);
 const small=compile({rows,memory,preset:defaultPreset(),settings:{context:2048,output:1024}});
 assert.equal(small.blocked,true);
 const direct=projectMemory(memory,rows);
 assert.equal(direct.blocked,true);
});
