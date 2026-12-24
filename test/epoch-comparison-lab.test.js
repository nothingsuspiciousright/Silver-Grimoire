import test from 'node:test';
import assert from 'node:assert/strict';
import {foregroundArchiveRank,continuityRank} from '../lib/stable-memory.js';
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
 assert(noisy.summary[24000].beforeDelivered>=10);
 assert(noisy.summary[24000].afterDelivered>=10);
 t.diagnostic('EPOCH_COMPARISON '+JSON.stringify({distinct:clean.summary[24000],noisy:noisy.summary[24000]}));
});

test('Independent archive foreground: distinct anchors dominate unrelated scene; unmatched cue preserves ordinary carryover',()=>{
 const volumes=[
  {id:'old',title:'Earlier voyage',text:'A marigold bookmark was tucked into the sandstone atlas.'},
  {id:'recent',title:'Busy workshop',text:'A crowded workshop counted the wooden stools, polished tools and repaired cabinet hinges.'},
  {id:'unrelated',title:'Elsewhere',text:'The mountains were capped in frost.'}
 ];
 const primary='Where was the marigold bookmark hidden?',query=primary+' The crowded workshop counted wooden stools, polished tools and repaired cabinet hinges.';
 assert.equal(continuityRank(query,volumes)[0].volume,'recent');
 const hits=foregroundArchiveRank(query,volumes,[],null,[],primary);
 assert.equal(hits[0].volume,'old');assert.equal(hits[0].foreground,true);
 assert(hits[0].score<=80);assert.equal(new Set(hits.map(h=>h.volume)).size,hits.length);
 assert.deepEqual(foregroundArchiveRank(query,volumes,[],null,[],'Who owns the sapphire crown?'),continuityRank(query,volumes));
 assert.deepEqual(foregroundArchiveRank(query,volumes,[],null,[],'bookmark'),continuityRank(query,volumes),'single uncorroborated token must not activate foreground priority');
});
