import test from 'node:test';
import assert from 'node:assert/strict';
import {runEpochComparison} from '../scripts/epoch-comparison-lab.mjs';
function checkSafety(r){
 const s=r.safety;
 assert.equal(s.volumes,10);assert.equal(s.epochsApplied,2);assert.equal(s.protectedEpochs,1);
 for(const key of ['originalVolumesUnchanged','factsUnchanged','questionsUnchanged','compileNonMutating','counterfactualMatchesPreEpoch','editedSecretAbsent','editedEpochInvalidated'])assert.equal(s[key],true,key);
 assert.deepEqual(s.missingLedger,[]);assert.deepEqual(s.quarantine,[]);
 assert.deepEqual(s.questions.map(q=>q.status),['open','resolved']);
 for(const x of r.results){
  assert.equal(x.before.openQuestions,1);assert.equal(x.after.openQuestions,1);
  assert.equal(x.before.lifecycle.fulfilled,1);assert.deepEqual(x.before.lifecycle,x.after.lifecycle);
  if(x.probe==='old-quote')assert(x.before.exactQuote&&x.after.exactQuote);
  if(x.probe==='private')assert(x.after.privateCopies>0);
  assert(x.after.memory<=x.budget);assert(x.before.memory<=x.budget);assert(x.saved>0);
  assert(!x.before.blocked&&!x.after.blocked);assert(!x.before.audienceError&&!x.after.audienceError);
  assert(!x.before.staleActive&&!x.after.staleActive);assert(!x.before.negativeFabrication&&!x.after.negativeFabrication);
  if(['promise','old-promise','private','old-quote','relation','closed'].includes(x.probe))assert.equal(x.after.delivered.length,1,x.probe);
 }
}
test('Epoch comparison: matched before/after compiler, protected knowledge, source invalidation and independent recall probes',{timeout:120000},async t=>{
 const clean=await runEpochComparison({budgets:[24000]});checkSafety(clean);
 assert(clean.summary[24000].afterDelivered>=10,'At least ten of eleven fixed targets must remain available after compression');
 // Do not disguise the remaining paraphrase miss as an invariant or fail if
 // retrieval improves. Record target delivery rather than guaranteeing prose.
 const noisy=await runEpochComparison({budgets:[24000],tail:'noisy'});checkSafety(noisy);
 assert(noisy.summary[24000].afterDelivered>=6);
 t.diagnostic('EPOCH_COMPARISON '+JSON.stringify({distinct:clean.summary[24000],noisy:noisy.summary[24000]}));
});
