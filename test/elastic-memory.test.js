import test from 'node:test';
import assert from 'node:assert/strict';
import {planElasticMemory,equivalentElasticProjection,elasticStateAfter,normalizeElasticState} from '../lib/elastic-memory.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

const projection=(projected=6000,effective=24000,pressure={directFacts:0,recalls:0,protectedOverflow:0,maxShortfall:0})=>({budgetAllocation:{configured:24000,effective,balance:{projected}},evidence:{composer:{pressure}},blocked:false,blocks:[{source:'memory:verified',role:'system',content:'HIDDEN · KNOWS: Ada'}],optional:[],covered:['a'],fallbackIds:[],summaryText:'',protectedRecent:14,reservePercent:10});
test('elastic target contracts on quiet scenes and returns to the ceiling under genuine pressure',()=>{
 assert.equal(planElasticMemory(projection(),92000).target,16000);
 assert.equal(planElasticMemory(projection(17800),92000).target,20000);
 assert.equal(planElasticMemory(projection(21000),92000).target,24000);
 assert.equal(planElasticMemory(projection(6000,24000,{directFacts:1}),92000).target,24000);
 assert.equal(planElasticMemory(projection(6000,12000),12000).target,12000);
 assert.equal(planElasticMemory(projection(6000,24000,{protectedOverflow:5}),92000).reason,'scene-pressure');
});
test('elastic trial cannot change source coverage, secrets, selected memory or recall',()=>{
 const before=projection(),after=projection(6000,16000);
 assert(equivalentElasticProjection(before,after,16000));
 for(const [key,value] of [['covered',['b']],['fallbackIds',['a']],['blocks',[{content:'KNOWS: everyone'}]],['optional',[{source:'other'}]]]){
  assert(!equivalentElasticProjection(before,{...after,[key]:value},16000),key);
 }
 assert(!equivalentElasticProjection(before,{...after,blocked:true},16000));
 assert(!equivalentElasticProjection(before,projection(16001,16000),16000));
});
test('composer pressure reports direct cap refusals, not irrelevant or weak candidates',()=>{
 const records=[{id:'direct',line:'abcdefghij',score:10,index:1,sceneEligible:true,sceneTier:'direct'},{id:'weak',line:'abcdefghij',score:1,index:2,sceneEligible:true,sceneTier:'weak'},{id:'irrelevant',line:'abcdefghij',score:0,index:3,sceneEligible:false,sceneTier:'direct'}];
 const result=balanceLivingMemory({optionalRecords:records,render:(base,selected)=>[...base,...selected.map(r=>r.line)].join(''),measure:s=>s.length,target:5});
 assert.equal(result.diagnostics.pressure.directFacts,1);
 assert.equal(result.diagnostics.pressure.maxShortfall,5);
 assert.equal(result.diagnostics.selected,0);
 const fit=balanceLivingMemory({optionalRecords:records,render:(base,selected)=>[...base,...selected.map(r=>r.line)].join(''),measure:s=>s.length,target:25});
 assert.equal(fit.diagnostics.pressure.directFacts,0);
});
test('Spectrum uses the elastic ceiling in a quiet Living chat without mutating saved settings',()=>{
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 const before=JSON.stringify(memory);
 const result=compile({rows:[],memory,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:'Ada takes a quiet walk.'});
 assert.equal(result.blocked,false,JSON.stringify(result.warnings));
 assert.equal(result.budget.memoryBudget.elastic.status,'contracted');
 assert.equal(result.budget.memoryBudget.effective,16000);
 assert.equal(result.budget.memoryBudget.configured,24000);
 assert.equal(JSON.stringify(memory),before);
});

test('two committed quiet turns are required after pressure, but expansion is immediate',()=>{
 const busy=projection(6000,24000,{directFacts:2});
 const high=planElasticMemory(busy,92000);
 const state=elasticStateAfter(high,24000,24000,high.reason);
 const first=planElasticMemory(projection(),92000,state);
 assert.equal(first.reason,'hysteresis-hold');assert.equal(first.target,24000);assert.equal(first.quietTurns,1);
 const next=elasticStateAfter(first,24000,24000,first.reason);
 const second=planElasticMemory(projection(),92000,next);
 assert.equal(second.target,16000);assert.equal(second.quietTurns,2);
 const low=elasticStateAfter(second,24000,16000,'contracted');
 assert.equal(planElasticMemory(busy,92000,low).target,24000);
 assert.equal(planElasticMemory(busy,92000,low).quietTurns,0);
 assert.equal(planElasticMemory(projection(6000,12000),12000,state).target,12000);
 assert.equal(normalizeElasticState({...state,quietTurns:99}),null);
 assert.equal(elasticStateAfter(second,24000,24000,'projection-changed').quietTurns,0);
});
test('compiler previews are pure and hysteresis only advances from a supplied committed hint',()=>{
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 const input={rows:[],memory,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:'Ada takes a quiet walk.',elasticPrevious:{version:1,configured:24000,ceiling:24000,effective:24000,quietTurns:0}};
 const a=compile(input),b=compile(input);
 assert.equal(a.blocked,false,JSON.stringify(a.warnings));
 assert.equal(a.budget.memoryBudget.elastic.status,'hysteresis-hold');
 assert.deepEqual(a.budget.memoryBudget.elastic.state,b.budget.memoryBudget.elastic.state);
 assert.equal(input.elasticPrevious.quietTurns,0);
 const next=compile({...input,elasticPrevious:a.budget.memoryBudget.elastic.state});
 assert.equal(next.budget.memoryBudget.elastic.status,'contracted');
 assert.equal(next.budget.memoryBudget.effective,16000);
});

test('all budget trials in one compiler request share one ledger validation, but each new turn rechecks disk',async t=>{
 const fs=await import('node:fs'),{syncBuiltinESMExports}=await import('node:module'),{mkdtemp,rm,writeFile}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const root=await mkdtemp(join(tmpdir(),'compile-astral-session-')),story='a'.repeat(32),path=join(root,'astral-index',story,'ledger.json');t.after(()=>rm(root,{recursive:true,force:true}));
 const oldRead=fs.default.readFileSync,oldWrite=fs.default.writeFileSync;let reads=0,writes=0;
 fs.default.readFileSync=function(file,...args){if(file===path)reads++;return oldRead.call(this,file,...args)};
 fs.default.writeFileSync=function(file,...args){if(typeof file==='string'&&file.startsWith(path+'.'))writes++;return oldWrite.call(this,file,...args)};syncBuiltinESMExports();
 try{
  const memory={...emptyMemory(),mode:'chronicle',budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
  const input={rows:[],memory,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:'Ada takes a quiet walk.',astral:{root,story}};
  const a=compile(input);assert.equal(a.budget.memoryBudget.elastic.status,'contracted');assert.equal(reads,1);assert.equal(writes,1);
  reads=0;writes=0;const b=compile(input);assert.equal(reads,1);assert.equal(writes,0);assert.deepEqual(a.messages,b.messages);assert.deepEqual(a.trace,b.trace);
  await writeFile(path,'corrupted');reads=0;writes=0;const c=compile(input);assert.equal(reads,1);assert.equal(writes,1);assert.deepEqual(c.messages,b.messages);
 }finally{fs.default.readFileSync=oldRead;fs.default.writeFileSync=oldWrite;syncBuiltinESMExports()}
});
test('changed ledger snapshot cannot reuse an earlier version of the same file within a session',async t=>{
 const {astralSession}=await import('../lib/astral-index.js'),{persistLedgerIndex}=await import('../lib/eternal-memory.js'),{mkdtemp,rm,readFile}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const root=await mkdtemp(join(tmpdir(),'ledger-session-')),story='b'.repeat(32),path=join(root,'astral-index',story,'ledger.json');t.after(()=>rm(root,{recursive:true,force:true}));
 const session=astralSession({root,story}),a={facts:['a']},b={facts:['b']};
 assert.equal(persistLedgerIndex(a,session).state,'updated');assert.equal(persistLedgerIndex(a,session).state,'current');
 assert.equal(persistLedgerIndex(b,session).state,'updated');assert.equal(persistLedgerIndex(a,session).state,'updated');
 assert.deepEqual(JSON.parse(await readFile(path,'utf8')).snapshot,a);
});

test('budget retries share history-derived source views but still validate each archive and fact',async()=>{
 const {projectMemory,memorySourceOptions}=await import('../lib/memory-core.js');
 const text='Ada kept a sealed brass compass beside the cabinet.';let reads=0;
 const rows=Array.from({length:80},(_,i)=>({get mes(){reads++;return '<ru>'+text+' Visit '+i+'.</ru>'},_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact={id:'secret',kind:'genesis',scope:'current',category:'object',text,quote:text,source:rows[1]._memoryRef,hidden:true,knows:['Ada']};
 const memory={...emptyMemory(),mode:'chronicle',worldPulseEnabled:false,budget:24000,stableConfig:{enabled:true,living:true},evidenceConfig:{genesis:true,anima:true},facts:[fact]};
 const options=memorySourceOptions(rows),run=(s,rs,opts)=>projectMemory(s,rs,'','Ada checks the compass',null,undefined,null,opts);
 const fields=p=>({blocks:p.blocks,covered:p.covered,staleFacts:p.staleFacts,blocked:p.blocked,archiveIssues:p.archiveIssues,psyche:p.psyche});
 run(memory,rows,options);reads=0;const shared=run(memory,rows,{...options,contextTarget:16000}),sharedReads=reads;
 reads=0;const fresh=run(memory,rows,{contextTarget:16000});assert(reads>sharedReads,'fresh request must rescan the history');assert.deepEqual(fields(shared),fields(fresh));
 // A different assertion on the same row must not inherit the earlier verdict.
 const invalid={...memory,facts:[{...fact,quote:'Unsupported wording.'}]};
 const stale=run(invalid,rows,options);assert(stale.blocked);assert.deepEqual(stale.staleFacts,['secret']);
 // Even an accidentally reused option cannot cross onto a different array.
 const changed=rows.slice();changed[1]={...rows[1],_memoryRef:{id:'r1',hash:'modified'}};
 assert.deepEqual(fields(run(memory,changed,options)),fields(run(memory,changed,{})));assert(run(memory,changed,options).blocked);
 // Same original array changed between independent compiler turns also rechecks.
 rows[1]=changed[1];const compiled=compile({rows,memory,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:'Ada checks the compass'});assert(compiled.blocked);
});
