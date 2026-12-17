import test from 'node:test';
import assert from 'node:assert/strict';
import {runNarrativeCase,runGrandNarrativeCase} from '../scripts/benchmark-narrative.mjs';

for(const n of [1000,10000,30000])test('Narrative Continuity end-to-end: '+n+' source messages',{timeout:180000},async t=>{
 const result=await runNarrativeCase(n);
 t.diagnostic(JSON.stringify(result));
 assert.deepEqual(Object.entries({...result.checks,...result.safety}).filter(([,ok])=>!ok),[],'Narrative benchmark failed; see per-probe diagnostic');
});

for(const n of [1000,10000,30000])test('Grand Narrative · native wire progression: '+n+' source messages',{timeout:180000},async t=>{
 const result=await runGrandNarrativeCase(n);
 t.diagnostic(JSON.stringify(result));
 assert.deepEqual(Object.entries(result.checks).filter(([,ok])=>!ok),[],'Grand Narrative benchmark failed; see chain and budget diagnostics');
});
