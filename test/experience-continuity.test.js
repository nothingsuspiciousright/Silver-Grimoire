import test from 'node:test';
import assert from 'node:assert/strict';
import {episodeCompanions,experienceContinuity,relevanceSnapshot} from '../lib/astral-relevance.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
const rec=(id,text,index,score=0,extra={})=>({id,index,line:text,score,sceneTier:score?'direct':'unmatched',sceneEligible:!!score,f:{id,text,kind:'genesis',scope:'current',category:'event',hidden:false,knows:[],source:{id:'m'+index,hash:'verified'},...extra}});
const award=rec('award','Professor Abraham Ronen awarded ten points to Ravenclaw after Anne Alwater summoned her tide-table book to the red chalk line without ringing the bell.',202,3.76);
const technique=rec('technique','Anne Alwater followed Ominis Gaunt and cast precise Accio, halting her tide-table book at the chalk line without impact.',202);
const practice=rec('practice','Anne Alwater\'s custom acacia wand accepted Arresto Momentum on a tossed velvet cushion, suspending it midair before lowering it silently.',120);
const other=rec('other','Nero Alwater cast Arresto Momentum on a tossed velvet cushion, suspending it midair.',118);
const planned=rec('planned','Anne Alwater planned to cast Arresto Momentum on a tossed velvet cushion.',110);
const privateRecord=rec('private','Anne Alwater cast Arresto Momentum on a tossed velvet cushion, suspending it midair.',100,0,{hidden:true,knows:['Anne']});
const future=rec('later','Anne Alwater cast Arresto Momentum on a tossed velvet cushion, suspending it midair.',210);
const render=(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n');
const run=(records,target=20000,protectedLines=[])=>{
 const episodeLinks=episodeCompanions(records),experienceLinks=experienceContinuity(records,[],episodeLinks);
 return balanceLivingMemory({protectedLines,optionalRecords:records,episodeLinks,experienceLinks,render,measure:s=>s.length,target});
};
test('Ronen progression recalls prior demonstrated motion control across different sources and implements no invented skill state',()=>{
 const records=[award,technique,practice,other,planned,privateRecord,future],before=JSON.stringify(records);
 const links=experienceContinuity(records,[],episodeCompanions(records));
 assert.deepEqual(links.get('technique'),['practice']);
 const result=run(records);
 assert.deepEqual(result.diagnostics.selectedIds,['practice','award','technique']);
 assert.equal(result.diagnostics.experienceContinuity.admissions[0].anchor,'technique');
 assert(result.content.includes(practice.line));
 const snapshot=relevanceSnapshot({records,selectedIds:result.diagnostics.selectedIds,episodeAdmissions:result.diagnostics.episodeCoherence.admissions,experienceAdmissions:result.diagnostics.experienceContinuity.admissions});
 assert.equal(snapshot.items.find(x=>x.id==='practice').reason,'experience-history');
 assert.equal(JSON.stringify(records),before);
});
test('experience requires an actual admitted seed and never exceeds the common memory cap',()=>{
 assert.equal(run([technique,practice]).diagnostics.selected,0);
 const direct={...technique,score:5,sceneTier:'direct',sceneEligible:true};
 const limited=run([direct,practice],4000,['x'.repeat(3800)]);
 assert.deepEqual(limited.diagnostics.selectedIds,['technique']);
 assert.equal(limited.diagnostics.pressure.experience,1);
 assert(limited.content.length<=4000);
});
test('experience also links non-magical practice by literal subject and distinct shared topic words',()=>{
 const old=rec('old','Ada Lovelace practiced playing the violin with a shoulder rest.',10);
 const next=rec('next','Ada Lovelace performed a violin exercise using the shoulder rest.',80,5);
 const unrelated=rec('unrelated','Nero Alwater practiced playing the violin with a shoulder rest.',20);
 assert.deepEqual(experienceContinuity([old,next,unrelated]).get('next'),['old']);
});

test('partial name registry cannot assign another participant’s performance to a known observer',()=>{
 const entities=[{id:'ominis',en:'Ominis Gaunt',ru:'Оминус Мракс'}];
 const links=experienceContinuity([award,technique,practice],entities,episodeCompanions([award,technique,practice],entities));
 assert.deepEqual(links.get('technique'),['practice']);
});

test('actual swipe ranking: eight higher scoring archive or restricted records cannot hide the ninth anchor',()=>{
 const scores=[18.8,11.13,11,10.45,10,9.06,4.1,3.96];
 const decoys=scores.map((score,i)=>({...rec('decoy-'+i,'Unrelated scene background '+i,300+i,score,{hidden:true,knows:['Other']}),archiveCard:i%2===0}));
 const records=[...decoys,award,technique,{...practice,f:{...practice.f,category:'object'}}];
 const links=experienceContinuity(records,[],episodeCompanions(records));
 assert.deepEqual(links.get('technique'),['practice']);
 const result=run(records);
 assert(result.diagnostics.selectedIds.includes('practice'));
 assert.equal(result.diagnostics.experienceContinuity.admissions.find(x=>x.id==='practice')?.anchor,'technique');
});
test('eight valid performance descriptors without a prior match do not consume the proposal quota',()=>{
 const names=['Ada Lovelace','Grace Hopper','Marie Curie','Isaac Newton','Alan Turing','Katherine Johnson','Charles Darwin','Niels Bohr'];
 const decoys=names.map((name,i)=>rec('unmatched-'+i,name+' performed a solo violin exercise.',300+i,20-i));
 const records=[...decoys,award,technique,practice];
 assert.deepEqual(experienceContinuity(records,[],episodeCompanions(records)).get('technique'),['practice']);
 assert(run(records).diagnostics.selectedIds.includes('practice'));
});
test('proposal quota is bounded after matching; admission still requires a selected seed',()=>{
 const names=['Ada Lovelace','Grace Hopper','Marie Curie','Isaac Newton','Alan Turing','Katherine Johnson','Charles Darwin','Niels Bohr','Rosalind Franklin'];
 const records=names.flatMap((name,i)=>[rec('old-'+i,name+' cast Arresto Momentum on a tossed cushion, suspending it midair.',10+i),rec('new-'+i,name+' cast precise Accio, halting a moving book.',100+i,20-i)]);
 const links=experienceContinuity(records);
 assert.equal(links.size,8);
 assert(!links.has('new-8'));
 const result=run(records);
 assert(result.diagnostics.experienceContinuity.admissions.length<=4);
});
