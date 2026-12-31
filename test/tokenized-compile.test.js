import test from 'node:test';
import assert from 'node:assert/strict';
import {tokenizedCompile} from '../lib/tokenized-compile.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {defaultPreset} from '../lib/spectrum-core.js';
test('selected tokenizer governs allocation and diagnostics; absent pack falls back consistently',async()=>{
 const input={rows:[{mes:'А'.repeat(3300),is_user:false}],draft:'next',settings:{context:2048,output:256},preset:defaultPreset(),tokenizerModel:'gemini-4-carbon',localTokenizer:true};
 const tokenizer=createLocalTokenizer({loader:async()=>({name:'fixture',approximate:true,count:s=>Math.ceil(s.length/10)})});
 const a=await tokenizedCompile(input,{tokenizer});
 assert(!a.blocked,a.warnings.join('; '));assert.equal(a.budget.tokenizerStatus,'local');assert.equal(a.budget.estimated,a.tokenization.textTokens+6*a.messages.length);assert.equal(a.budget.kept,2);assert.equal(a.budget.safety,0);assert.equal(a.budget.available,1792);
 const bad=createLocalTokenizer({loader:async()=>{throw Error('missing')}});
 const b=await tokenizedCompile(input,{tokenizer:bad});assert.equal(b.budget.tokenizerStatus,'fallback');assert.equal(b.budget.safety,0);assert.equal(b.budget.kept,1);
});

test('context allocation uses the full configured input budget with a local counter',async()=>{
 const tokenizer=createLocalTokenizer({loader:async()=>({name:'fixture',approximate:true,count:s=>s.length})});
 const input={assistantOnly:true,rows:[{mes:'x'.repeat(1740),is_user:false}],draft:'',settings:{context:2048,output:256},tokenizerModel:'gemini-4-carbon',localTokenizer:true};
 const result=await tokenizedCompile(input,{tokenizer});
 assert.equal(result.budget.safety,0);
 assert.equal(result.budget.available,1792);
 assert.equal(result.budget.kept,1);
 assert.equal(result.budget.estimated,1746);
 assert.equal(result.blocked,false);
 const overflow=await tokenizedCompile({...input,rows:[{mes:'x'.repeat(1793),is_user:false}]},{tokenizer});
 assert.equal(overflow.budget.kept,0);
 assert.equal(overflow.blocked,true);
});

test('isolated snapshot shares one verified focus between Awakening and compiler, including fallback, never between jobs',async()=>{
 const {buildAstralFocus}=await import('../lib/astral-focus.js');
 const {emptyMemory}=await import('../lib/memory-core.js');
 const text='The brass compass was left beside the oak cabinet.';
 const row={is_user:true,mes:text,_memoryRef:{id:'r',hash:'h'}};
 const fact={id:'a',kind:'genesis',scope:'current',category:'object',text,quote:text,source:row._memoryRef,hidden:false,knows:[]};
 const input={memory:{...emptyMemory(),mode:'chronicle',stableConfig:{living:true},facts:[fact]},rows:[row],draft:'Where is the brass compass?',preset:defaultPreset(),settings:{context:64000,output:1500},seed:'focus-test'};
 const embed=async xs=>xs.map(()=>[1,...Array(383).fill(0)]),failed=async()=>{throw Error('offline')};
 const comparison=p=>({messages:p.messages,trace:p.trace,budget:p.budget,blocked:p.blocked,awaken:p.memory.awakening.status});
 let calls=0;const focusBuilder=(...args)=>{calls++;return buildAstralFocus(...args)};
 for(const backend of [embed,failed]){
  const awakeningOptions={enabled:true,bge:false,embed:backend};
  calls=0;const baseline=await tokenizedCompile(input,{awakeningOptions,focusBuilder});assert.equal(calls,2);
  calls=0;const isolated=await tokenizedCompile(input,{awakeningOptions,focusBuilder,isolatedSnapshot:true});assert.equal(calls,1);assert.deepEqual(comparison(isolated),comparison(baseline));
 }
 const options={awakeningOptions:{enabled:true,bge:false,embed},focusBuilder,isolatedSnapshot:true};
 calls=0;await tokenizedCompile(input,options);await tokenizedCompile({...input,draft:'A different cue'},options);assert.equal(calls,2,'each job constructs its own focus');
 const changed={...input,rows:[{...row,_memoryRef:{...row._memoryRef,hash:'changed'}}]};
 const result=await tokenizedCompile(changed,options),reference=await tokenizedCompile(changed,{...options,isolatedSnapshot:false});assert.deepEqual(comparison(result),comparison(reference));
 calls=0;await tokenizedCompile(input,{...options,awakeningOptions:{enabled:false}});assert.equal(calls,1);
});

test('focus session is bound to the exact snapshot and cue, with no failed result retained',async()=>{
 const {createAstralFocusSession}=await import('../lib/astral-focus.js');let calls=0;
 const get=createAstralFocusSession((rows,draft,memory)=>{calls++;if(draft==='fail')throw Error('failed');return {rows,draft,memory}});
 const a=[],b=[],memory={};assert.equal(get(a,'cue',memory),get(a,'cue',memory));assert.equal(calls,1);
 get(b,'cue',memory);get(b,'new',memory);get(b,'new',null);get(a,'cue',memory);assert.equal(calls,5);
 assert.throws(()=>get(a,'fail',memory));assert.throws(()=>get(a,'fail',memory));assert.equal(calls,7);
});

test('archived originals are never tokenized merely to calculate savings; actual allocation and fallback remain exact',async()=>{
 const {compile,estimate}=await import('../lib/spectrum-core.js'),{emptyMemory,projectMemory}=await import('../lib/memory-core.js');
 const rows=Array.from({length:80},(_,i)=>({mes:'<ru>'+('A long discarded original scene. '.repeat(30))+i+'</ru><en>Recap '+i+'</en>',_memoryRef:{id:'r'+i,hash:'h'+i},is_user:false}));
 const volume={id:'v',title:'Volume',from:1,to:40,source:rows.slice(0,40).map(r=>r._memoryRef),text:'An ordinary journey was recorded.',approvedAt:'reviewed'};
 const base={...emptyMemory(),mode:'chronicle',recent:14,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:false,living:false},volumes:[volume]};
 const saved=new Set(rows.slice(0,40).map(r=>r.mes));let archivedCalls=0,otherCalls=0;
 const exact=s=>{if(saved.has(s))archivedCalls++;else otherCalls++;return Math.ceil(s.length/5)+6};
 const counter={name:'deterministic fixture',memoize:true,estimate:exact,method:'fixture counts'};
 const input={rows,memory:base,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:'The next scene begins.'};
 const p=compile(input,counter);assert.equal(p.blocked,false);assert.equal(p.memory.covered,40);assert.equal(archivedCalls,0);assert(otherCalls>0);
 const archive=p.messages.filter((m,i)=>p.trace[i].source==='memory:v');assert.equal(archive.length,1);
 assert.equal(p.savings.archive.estimateMethod,'utf8-estimate');assert.equal(p.savings.archive.estimated,rows.slice(0,40).reduce((n,r)=>n+estimate(r.mes),0)-estimate(archive[0].content));
 assert.equal(p.budget.estimated,p.messages.reduce((n,m)=>n+exact(m.content),0));assert.equal(p.budget.layers.archive,exact(archive[0].content));
 // The underlying projection keeps actual archive costs, irrespective of how
 // its diagnostic counterfactual is measured.
 const a=projectMemory(base,rows,'','',null,exact),b=projectMemory(base,rows,'','',null,exact,null,{archiveSavingsMeasure:estimate});
 assert.deepEqual(a.blocks,b.blocks);assert.equal(a.archiveTokens,b.archiveTokens);assert.equal(a.tokens,b.tokens);assert.notEqual(a.rawTokens,b.rawTokens);
 // A changed source invalidates the volume and the surviving originals are
 // genuine context candidates again, so their exact token costs must return.
 archivedCalls=0;const changed=rows.slice();changed[0]={...rows[0],_memoryRef:{id:'r0',hash:'changed'}};
 const q=compile({...input,rows:changed},counter);assert.equal(q.memory.covered,0);assert(archivedCalls>0);assert.equal(q.budget.estimated,q.messages.reduce((n,m)=>n+exact(m.content),0));
});
