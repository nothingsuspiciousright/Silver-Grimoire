import test from 'node:test';
import assert from 'node:assert/strict';
import {runPrecisionLab} from '../scripts/precision-memory-lab.mjs';
test('independent precision worlds preserve active state, explicit audience, edits and future boundaries without provider calls',async()=>{
 const r=await runPrecisionLab({arms:['ordinary']});
 assert.equal(r.summary.ordinary.cases,27);assert.equal(r.summary.ordinary.targets,25);
 assert.equal(r.summary.ordinary.blocked,0);assert.equal(r.summary.ordinary.audienceErrors,0);assert.equal(r.summary.ordinary.staleErrors,0);
 assert(r.summary.ordinary.maxMemory<=r.budget);
 for(const world of r.safety){assert.deepEqual(world.missingGold,[]);assert(world.unchanged);assert(world.future.every(x=>x.absent));assert(world.edits.every(x=>x.absent));}
 assert(r.safety.find(x=>x.world==='museum').pulse.some(x=>x.id==='catalog'&&x.status==='done'));
 assert(r.safety.find(x=>x.world==='expedition').pulse.some(x=>x.id==='cord'&&x.status==='done'));
 assert(r.safety.find(x=>x.world==='expedition').pulse.some(x=>x.id==='lamp'&&x.status==='active'));
});
