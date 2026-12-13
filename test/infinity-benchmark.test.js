import test from 'node:test';
import assert from 'node:assert/strict';
import {runInfinityCase,INFINITY_SIZES,runFinalCase,FINAL_SIZES} from '../scripts/benchmark-memory.mjs';
// Hard integrity failures are regressions. The 20k/recall/availability goals
// are reported independently, including failures, until the engine meets them.
for(const n of INFINITY_SIZES)test('Infinity Benchmark '+n+' messages',{timeout:180000},t=>{
 const r=runInfinityCase(n);
 t.diagnostic('INFINITY_RESULT '+JSON.stringify(r));
 for(const [key,ok] of Object.entries(r.safety))assert.equal(ok,true,key);
 // All supported sizes, including 30k, must meet the release criteria.
 for(const [key,ok] of Object.entries(r.goals))assert.equal(ok,true,key);
 for(const p of r.results){
  assert.equal(p.projectionBlocked,false);
  assert.equal(p.skipped,0);
  assert(p.foundation<=3000);
  assert(p.foundationPresent&&p.secretPresent&&p.secretScopeExplicit&&p.latestState&&p.journalCurrent);
  assert(p.covered>0);
  assert(Number.isFinite(p.projectedMemory)&&Number.isFinite(p.deliveredMemory));
 }
});

for(const n of FINAL_SIZES)test('Infinity Final combined layers '+n+' messages',{timeout:180000},t=>{
 const r=runFinalCase(n);
 t.diagnostic('INFINITY_FINAL_RESULT '+JSON.stringify(r));
 for(const [key,ok] of Object.entries(r.safety))assert.equal(ok,true,key);
 for(const [key,ok] of Object.entries(r.goals))assert.equal(ok,true,key);
});
