import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runAbstentionLab} from '../scripts/abstention-memory-lab.mjs';
const worlds=JSON.parse(readFileSync(new URL('../scripts/abstention-worlds.json',import.meta.url),'utf8'));
test('abstention fixture compiles distinct source-bound causal chains without mutating memory or audiences',async()=>{
 const w={...worlds[0],queries:worlds[0].queries.filter(q=>['p4','n14'].includes(q[0]))};
 const r=await runAbstentionLab({worlds:[w],useTokenizer:false});
 assert.equal(r.safety[0].facts,50);
 assert.equal(r.safety[0].rows,480);
 assert(r.safety[0].unchanged);
 assert.equal(r.summary.overBudget,0);
 assert.equal(r.summary.blocked,0);
 assert.equal(r.summary.privacyErrors,0);
 assert.equal(r.summary.hit,2);
});
test('identity corpus keeps distinct repeated events and separate source-bound facts',async()=>{
 const worlds=JSON.parse(readFileSync(new URL('../scripts/identity-worlds.json',import.meta.url),'utf8'));
 const w={...worlds[0],queries:worlds[0].queries.filter(q=>['p1','n6'].includes(q[0]))};
 const r=await runAbstentionLab({worlds:[w],useTokenizer:false});
 assert.equal(r.safety[0].facts,25);assert.equal(r.safety[0].rows,480);
 assert.equal(r.safety[0].unchanged,true);assert.equal(r.summary.overBudget,0);assert.equal(r.summary.privacyErrors,0);
 assert.equal(r.summary.otherHits,2);
});
