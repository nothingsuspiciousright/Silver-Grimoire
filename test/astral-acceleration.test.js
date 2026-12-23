import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {narrativeFixture} from '../scripts/benchmark-narrative.mjs';
import {providerBody} from '../lib/gateway/index.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';

test('indexed membership agrees with linear selection for parents, paths, companions and experience',()=>{
 const records=[
  {id:'parent',index:1,line:'whole parent',score:8,sceneEligible:true,episodeCard:true,constellation:true,archiveGroup:'a'},
  {id:'excerpt',index:2,line:'excerpt',score:7,parentCard:'parent',sceneEligible:true},
  {id:'child',index:3,line:'child',score:9,sceneEligible:true,episodeCard:true,constellation:true,associationPath:['parent','child'],archiveGroup:'a'},
  {id:'other',index:4,line:'other',score:6,sceneEligible:true,denseForeground:true,denseRank:1},
  {id:'companion',index:5,line:'companion',score:0,sceneEligible:false},
  {id:'experience',index:0,line:'older practice',score:0,sceneEligible:false},
 ];
 const options={protectedLines:['protected'],optionalRecords:records,recalls:[{id:'recall',cost:7,score:5}],recallBudget:100,maxRecall:2,episodeLinks:new Map([['other',['companion']]]),experienceLinks:new Map([['companion',['experience']]]),render:(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure:s=>s.length};
 for(const target of [1,15,35,100,500])assert.deepEqual(balanceLivingMemory({...options,target}),balanceLivingMemory({...options,target,indexedMembership:false}));
});
const config={protocol:'gemini',model:'gemini-test',params:{},geminiOptions:{},promptPostProcessing:'semi'};
for(const n of [1000,10000,30000])test('Astral Acceleration · exact request parity at '+n+' messages',{timeout:180000},async t=>{
 const {rows,state}=await narrativeFixture(n,{progression:true});
 const preset=defaultPreset(),settings={context:100000,output:16000,regex:false};
 const input={rows,memory:state,preset,settings,seed:'acceleration',macroNow:0,macroRandomSeed:'acceleration'};
 const snapshot=JSON.stringify({rows,state});
 const scenarios=['Professor Abraham Ronen. Ravenclaw points bell.','Ada buys bread at the market.'];
 let callsBefore=0,callsAfter=0,msBefore=0,msAfter=0;
 for(const draft of scenarios){
  let start=performance.now();
  const baseline=compile({...input,draft},{estimate:s=>{callsBefore++;return estimate(s)},memoize:true,method:'parity fixture'},{reference:true});
  msBefore+=performance.now()-start;start=performance.now();
  const optimized=compile({...input,draft},{estimate:s=>{callsAfter++;return estimate(s)},memoize:true,method:'parity fixture'});
  msAfter+=performance.now()-start;
  assert.equal(baseline.blocked,false,JSON.stringify(baseline.warnings));
  assert.deepEqual(optimized.messages,baseline.messages);
  assert.deepEqual(providerBody(config,optimized.messages,settings.output),providerBody(config,baseline.messages,settings.output));
  assert.deepEqual(optimized.trace,baseline.trace);
  assert.deepEqual(optimized.budget,baseline.budget);
  assert.deepEqual(optimized.warnings,baseline.warnings);
  assert.deepEqual(optimized.memory.sourceIds,baseline.memory.sourceIds);
  assert.deepEqual(optimized.memory.evidence?.composer,baseline.memory.evidence?.composer);
  assert.equal(optimized.blocked,baseline.blocked);
 }
 assert.equal(JSON.stringify({rows,state}),snapshot);
 assert(callsAfter<callsBefore,'Expected fewer underlying token-count calls');
 t.diagnostic(JSON.stringify({messages:n,callsBefore,callsAfter,msBefore:Math.round(msBefore),msAfter:Math.round(msAfter),providerCalls:0,exactWireParity:true}));
});
test('token-count cache is per invocation and never changes an unmarked callback',()=>{
 const input={rows:[{name:'User',is_user:true,mes:'Repeat the sentence.'}],preset:defaultPreset(),settings:{context:100000,output:8000},draft:'Repeat the sentence.',macroNow:0,seed:'fixture'};
 const a=compile(input,{memoize:true,estimate:s=>estimate(s)});
 const b=compile(input,{memoize:true,estimate:s=>estimate(s)+20});
 const ref=compile(input,{estimate:s=>estimate(s)+20});
 assert.deepEqual(b.budget,ref.budget);
 assert.notEqual(a.budget.estimated,b.budget.estimated);
});
