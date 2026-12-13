import test from 'node:test';
import assert from 'node:assert/strict';
import {runSymphonyCase,SYMPHONY_SIZES} from '../scripts/benchmark-psyche-symphony.mjs';
for(const n of SYMPHONY_SIZES)test('Psyche Final Symphony '+n+' messages',{timeout:180000},async t=>{
 const r=await runSymphonyCase(n);t.diagnostic('PSYCHE_SYMPHONY_RESULT '+JSON.stringify(r));
 for(const [key,ok] of Object.entries(r.safety))assert.equal(ok,true,key);
 for(const [key,ok] of Object.entries(r.goals))assert.equal(ok,true,key);
});
