import test from 'node:test';
import assert from 'node:assert/strict';
import {planElasticMemory,equivalentElasticProjection} from '../lib/elastic-memory.js';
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
