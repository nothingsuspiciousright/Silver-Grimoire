import test from 'node:test';
import assert from 'node:assert/strict';
import {episodeCompanions,relevanceSnapshot} from '../lib/astral-relevance.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
import {planElasticMemory} from '../lib/elastic-memory.js';

const record=(id,text,{index=201,source='m202',hash='verified',score=0,tier='unmatched',...f}={})=>({id,index,line:text,score,sceneTier:tier,sceneEligible:tier==='direct',f:{id,text,kind:'genesis',scope:'current',category:'event',hidden:false,knows:[],source:{id:source,hash},...f}});
const award=record('award','Ronen awarded ten points after Anne summoned her tide-table book to the red chalk line without ringing the bell.',{score:3.76,tier:'direct'});
const technique=record('technique','Anne followed Ominis and cast precise Accio, halting her tide-table book at the chalk line without impact.');
const unrelated=record('unrelated','Anne shared strawberries with Samantha at dinner.');
const otherSource=record('other','Anne stopped her tide-table book at the chalk line.',{index:119,source:'m120'});
const differentHash=record('stale','Anne stopped the tide-table book at the chalk line.',{hash:'old'});
const restricted=record('restricted','Anne stopped the tide-table book at the chalk line.',{hidden:true,knows:['Anne']});
const chain=record('chain','Anne used a tide-table book at a chalk line.',{score:0});
const render=(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n');
const run=(records,target=10000,protectedLines=[])=>balanceLivingMemory({protectedLines,optionalRecords:records,episodeLinks:episodeCompanions(records),render,measure:s=>s.length,target});

test('Ronen regression: zero-score technique accompanies the independently selected award',()=>{
 const records=[award,technique,unrelated,otherSource,differentHash,restricted];
 const before=JSON.stringify(records),links=episodeCompanions(records);
 assert.deepEqual([...links],[['award',['technique']]]);
 const result=run(records);
 assert.deepEqual(result.diagnostics.selectedIds,['award','technique']);
 assert(result.content.includes(technique.line));
 assert.equal(result.diagnostics.episodeCoherence.admissions[0].anchor,'award');
 const snap=relevanceSnapshot({records,selectedIds:result.diagnostics.selectedIds,episodeAdmissions:result.diagnostics.episodeCoherence.admissions});
 assert.equal(snap.items.find(r=>r.id==='technique').reason,'episode-companion');
 assert.equal(snap.items.find(r=>r.id==='technique').episodeAnchor,'award');
 assert.equal(JSON.stringify(records),before);
});
test('a companion never independently activates, propagates, or exceeds the shared budget',()=>{
 assert.equal(run([technique,chain]).diagnostics.selected,0);
 const result=run([award,technique],2000,['x'.repeat(1850)]);
 assert.deepEqual(result.diagnostics.selectedIds,['award']);
 assert.equal(result.diagnostics.pressure.episodeCompanions,1);
 assert(result.content.length<=2000);
 const plan=planElasticMemory({budgetAllocation:{configured:24000,effective:24000,balance:{projected:12000}},evidence:{composer:{pressure:result.diagnostics.pressure}}},92000);
 assert.equal(plan.reason,'scene-pressure');
 const absent=run([award,technique],2000,['x'.repeat(1990)]);
 assert.equal(absent.diagnostics.episodeCoherence.admissions.length,0);
});
test('weak, carry-only, reported and restricted facts do not activate new episode companions',()=>{
 for(const anchor of [{...award,sceneTier:'weak'},{...award,carryOnly:true},{...award,f:{...award.f,sourceMode:'reported'}},{...award,f:{...award.f,hidden:true}}])assert.equal(episodeCompanions([anchor,technique]).size,0);
});
