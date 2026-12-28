import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {repeatedInteriorProjection,projectRepeatedInterior,historicalPoseProjection,projectHistoricalPose} from '../lib/psyche-history-projection.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
const note=(tag='INTERIOR',owner='Ada',known='Ada',change='observed',suffix='felt concerned about the lantern.')=>`${tag} [PRIVATE | owner: ${owner} | known: ${known} | arc: ada-lantern | change: ${change}]: ${owner} ${suffix}`;
const hidden='HIDDEN [PRIVATE | owner: Bea | known: Bea | arc: bea-message | change: observed]: Bea decided to reserve the letter.';
const pose='[CURRENT POSES AND PHYSICAL CONTACT]\nAda sets the lantern on the desk. Price $& per item.\n[/CURRENT POSES AND PHYSICAL CONTACT]';
const row=(i,n=note(),{extra='',poseText=pose,prose='Ada adjusted the lantern, leaving it steady on the desk.'}={})=>{const mes=`<ru>${prose}</ru>\n${poseText}\n<!--SC_MEMORY\n${n}\n${hidden}\n${extra}\n-->\n<en><details closed><summary>recap</summary>Ada left the lantern on the desk.</details></en>`;return {name:'NPC',mes,_memoryRef:{id:'m'+i,hash:hash(mes)}}};
const user={name:'Player',is_user:true,mes:'.',_memoryRef:{id:'u',hash:'u'}};
const rows=Array.from({length:6},(_,i)=>row(i));const memory={...emptyMemory(),mode:'chronicle',recent:2,budget:24000,stableConfig:{living:true}};
test('only intermediate observed INTERIOR marks are deferred; exact sources, hidden notes and first/latest remain',()=>{
 const before=JSON.stringify(rows),p=repeatedInteriorProjection(rows);
 assert.equal(p.diag.annotationsDeferred,4);assert.equal(p.diag.arcs,1);
 const out=rows.map((r,i)=>projectRepeatedInterior(r.mes,p.deferred.get(i)));
 assert.equal(out.filter(x=>x.includes(note())).length,2);
 assert(out.every(x=>x.includes(hidden)&&x.includes('Ada adjusted the lantern')&&x.includes('Ada left the lantern')));
 assert.equal(out[0],rows[0].mes);assert.equal(out.at(-1),rows.at(-1).mes);
 assert.equal(JSON.stringify(rows),before);
});
test('changed/withdrawn observations, audience or identity ambiguity, and non-live scopes are not collapsed',()=>{
 const changed=[row(0),row(1),row(2,note('INTERIOR','Ada','Ada','changed')),row(3),row(4)];
 assert.equal(repeatedInteriorProjection(changed).diag.annotationsDeferred,0);
 for(const mixed of [[row(0),row(1),row(2,note('HIDDEN'))],[row(0),row(1),row(2,note('INTERIOR','Ada','Ada, Bea'))],[row(0),row(1),row(2,note('INTERIOR','Bea','Bea'))],[row(0),row(1),row(2,note(),{prose:'[FLASHBACK: yesterday]\nAda adjusted the lantern.'})]]){
  assert.equal(repeatedInteriorProjection(mixed).diag.annotationsDeferred,0);
 }
 const spoof=[row(0),row(1),{...row(2),swipes:['wrong'],swipe_id:0}];assert.equal(repeatedInteriorProjection(spoof).diag.annotationsDeferred,0);
});
test('past physical snapshots retain original text, latest remains current, and regex removal is respected',()=>{
 const poses=historicalPoseProjection(rows);assert.equal(poses.size,5);const prior=projectHistoricalPose(rows[0].mes,poses.get(0));assert(prior.includes('[PAST POSES AND PHYSICAL CONTACT · at that turn]'));
 assert(prior.includes('Price $& per item.'));assert(!prior.includes('[CURRENT POSES AND PHYSICAL CONTACT]'));
 assert.equal(projectHistoricalPose(rows[5].mes,poses.get(5)),rows[5].mes);
 assert.equal(projectHistoricalPose('plain text',poses.get(0)),'plain text');
 const malformed=[row(0),row(1,note(),{poseText:pose+pose})];assert(!historicalPoseProjection(malformed).has(1));
});
test('compiler applies source presentation only with Chronicle; generated history is unchanged in both send and swipe',()=>{
 for(const recapOnly of [false,true]){
  const run=(inputRows,draft,generationType,m=memory)=>compile({rows:inputRows,memory:m,preset:defaultPreset(),persona:{name:'Player'},settings:{context:100000,output:1500,recapOnly,recapDepth:4},draft,generationType,replacementPending:generationType==='swipe'});
  for(const p of [run(rows,'.','send'),run([...rows,user],'','swipe')]){
   assert(!p.blocked);assert.equal(p.memory.narrativeLoops.annotationsDeferred,4);
   const history=p.trace.map((t,i)=>t.source.startsWith('history:')?p.messages[i].content:'').join('\n');
   assert.equal(history.split(note()).length-1,2);assert.equal(history.split(hidden).length-1,6);
   assert.equal(history.split('[CURRENT POSES AND PHYSICAL CONTACT]').length-1,1);
   assert(history.includes('Price $& per item.'));assert(p.messages.some(m=>m.content.includes('A genre is a palette')));
  }
  assert.equal(run(rows,'.','send',{...memory,memoryPaused:true}).memory.narrativeLoops.annotationsDeferred,0);
 }
});
