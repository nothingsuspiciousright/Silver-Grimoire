import test from 'node:test';
import assert from 'node:assert/strict';
import {runMunichCase,MUNICH_SIZES} from '../scripts/benchmark-munich.mjs';
for(const n of MUNICH_SIZES)test('Munich Benchmark '+n+' messages',{timeout:120000},async t=>{
 const r=await runMunichCase(n);
 t.diagnostic('MUNICH_RESULT '+JSON.stringify(r));
 for(const [key,ok] of Object.entries(r.safety))assert.equal(ok,true,key);
 for(const [key,ok] of Object.entries(r.goals))assert.equal(ok,true,key);
});
