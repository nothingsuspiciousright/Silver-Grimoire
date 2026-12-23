import test from 'node:test';
import assert from 'node:assert/strict';
import {runElasticCase,runElasticTransition} from '../scripts/benchmark-elastic.mjs';
const verify=(r,t)=>{t.diagnostic(JSON.stringify(r));assert.deepEqual(Object.entries(r.checks).filter(([,ok])=>!ok),[],'Elastic acceptance failed; see per-turn diagnostics');};
test('Elastic Memory controlled scene demand and hysteresis',{timeout:180000},t=>verify(runElasticTransition(),t));
for(const n of [1000,10000,30000])test('Elastic Memory compiler replay: '+n+' source messages',{timeout:180000},async t=>verify(await runElasticCase(n),t));
