import test from 'node:test';
import assert from 'node:assert/strict';
import {runCausalLab} from '../scripts/causal-memory-lab.mjs';

test('independent long archives preserve reviewed causes and audience history',async()=>{
 const r=await runCausalLab({useTokenizer:false});
 assert.equal(r.summary.linksOffered,4);
 assert.equal(r.summary.linksAccepted,4);
 assert.equal(r.summary.blocked,0);
 assert.equal(r.summary.overBudget,0);
 assert.equal(r.summary.beliefPromoted,0);
 for(const w of r.safety){
  assert(w.revokedLink&&w.hiddenScope&&w.beliefAttributed&&w.noFutureFact&&w.guard&&w.unchanged);
  assert.deepEqual(w.before.slice().sort(),w.audienceExpected.slice().sort());
  assert.deepEqual(w.after.slice().sort(),[...w.audienceExpected,w.recipient].sort());
  assert.deepEqual(w.edited.slice().sort(),w.audienceExpected.slice().sort());
  assert(!w.after.includes(w.outsider));
 }
 for(const q of r.results.filter(q=>q.query==='backwards')){
  assert.equal(q.hits,q.targets.length,JSON.stringify(q));
 }
});
