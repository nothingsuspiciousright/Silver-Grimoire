import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {emptyMemory} from '../lib/memory-core.js';
import {epochSnapshot} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {mirrorFixture,entities} from '../scripts/living-world-mirrors.mjs';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {astralCandidates,astralSession} from '../lib/astral-index.js';
import {searchNavigator} from '../lib/semantic-navigator.js';

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round=n=>Math.round(n*1000)/1000;
function fixture(){
 const {docs,probes,negatives}=mirrorFixture(),rows=[],volumes=[],epochs=[],byDoc=new Map(docs.map(d=>[d.id,d])),docVolume=new Map();
 // Near misses and targets have independently sourced volumes. Background
 // records are batched to keep the compiler benchmark tractable.
 const chunks=docs.filter(d=>!d.id.startsWith('background-')).map(d=>[d]),background=docs.filter(d=>d.id.startsWith('background-'));
 for(let i=0;i<background.length;i+=12)chunks.push(background.slice(i,i+12));
 // Deterministically interleave targets, hard negatives and ordinary history.
 chunks.sort((a,b)=>hash(a[0].id).localeCompare(hash(b[0].id)));
 function row(mes,is_user){const id='mirror-row-'+rows.length,r={name:is_user?'Player':'Narrator',is_user,mes,_memoryRef:{id,hash:hash(mes)}};rows.push(r);return r}
 for(const [i,chunk] of chunks.entries()){
  const from=rows.length+1;row('We continued the historical scene.',true);
  const source=chunk.map(d=>d.text).join('\n\n');row('<ru>'+source+'</ru><en>'+source+'</en>',false);
  const to=rows.length,id='mirror-volume-'+i;
  const text=chunk.map(d=>d.text).join('\n\n');
  volumes.push({id,title:'Archived chapter '+i,from,to,source:rows.slice(from-1,to).map(r=>r._memoryRef),text,approvedAt:'fixture'});
  for(const d of chunk)docVolume.set(d.id,id);
 }
 for(let i=0;i<16;i++)row(i%2?'The present scene continued quietly.':'She waited in silence.',i%2===0);
 const state={...emptyMemory(),mode:'chronicle',budget:20000,recent:14,worldPulseEnabled:false,volumes,entities:entities.map(e=>({...e,canonicalByUser:true})),stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},epochConfig:{enabled:true,target:40},epochs};
 for(let i=0;i<volumes.length;i+=10){
  const batch=volumes.slice(i,i+10);assert(batch.length>=2);
  const epoch={id:'mirror-epoch-'+i,title:'Earlier history '+i,volumes:batch.map(v=>v.id)};epochs.push(epoch);
  const snap=epochSnapshot(state,epoch.id);assert(snap);assert.equal(snap.protectedCount,0);
  // Deliberately omit the target details from the reviewed compressed backbone.
  // All original details remain in the source-bound Deep Archive.
  epoch.distillation={signature:snap.signature,text:'The academy continued its ordinary routines. Several encounters took place.',approvedAt:'fixture'};
 }
 return {rows,state,docs,probes,negatives,byDoc,docVolume};
}
function content(c){return c.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n')}
function metrics(rs){
 const n=rs.length,rate=key=>round(rs.filter(r=>r[key]).length/n);
 return {queries:n,delivered:rs.filter(r=>r.delivered).length,deliveryRate:rate('delivered'),availableToModel:rate('usableDelivery'),decoyDelivered:rate('decoyDelivered'),decoyOnly:rate('decoyOnly'),blocked:rs.filter(r=>r.blocked).length,medianMs:round(rs.map(r=>r.ms).sort((a,b)=>a-b)[Math.floor(n/2)]),averageRecallTokens:Math.round(rs.reduce((s,r)=>s+r.recallTokens,0)/n),meanRecallBlocks:round(rs.reduce((s,r)=>s+r.included,0)/n)};
}
test('Living World Trials IV · Last Mile: archived target delivery through real Spectrum compiler',{timeout:240000},t=>{
 const {rows,state,docs,probes,negatives,byDoc,docVolume}=fixture();
 const root=mkdtempSync(join(tmpdir(),'starlight-last-mile-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const storage={root,story:'c'.repeat(32)},frozen=hash({rows,state}),accepted=state.volumes.map(v=>({v,start:v.from-1,end:v.to}));
 const profiles=[
  {id:'off',budget:20000,maxRecall:0,recallBudget:0,context:100000},
  {id:'one',budget:20000,maxRecall:1,recallBudget:1000,context:100000},
  {id:'default',budget:20000,maxRecall:3,recallBudget:4000,context:100000},
  {id:'wide',budget:30000,maxRecall:6,recallBudget:8000,context:100000}
 ];
 const stages=[],records=Object.fromEntries(profiles.map(p=>[p.id,[]]));
 for(const [i,p] of probes.entries()){
  const d=byDoc.get(p.targetId),volume=docVolume.get(d.id);
  const focus=buildAstralFocus(rows,p.query,state).query;
  const session=astralSession(storage);
  const shortlist=astralCandidates(accepted,focus,null,state.entities,session,{manual:false});
  const rank=shortlist.hits.findIndex(h=>h.id===volume&&d.text.slice(...h.span).includes(d.target));
  const nav=searchNavigator({accepted,entities:state.entities,query:focus,manual:false,limit:24,astral:session});
  const navRank=nav.hits.findIndex(h=>h.volume===volume&&h.text.includes(d.target));
  stages.push({id:p.id,shortlistRank:rank<0?null:rank+1,navigatorRank:navRank<0?null:navRank+1,navigatorPartial:nav.partial,navigatorTimeout:nav.timedOut});
  for(let j=0;j<profiles.length;j++){
   const profile=profiles[(i+j)%profiles.length],memory={...state,budget:profile.budget,stableConfig:{...state.stableConfig,maxRecall:profile.maxRecall,recallBudget:profile.recallBudget}};
   const start=performance.now(),c=compile({rows,memory,preset:defaultPreset(),settings:{context:profile.context,output:8000},draft:p.query,astral:storage}),ms=performance.now()-start;
   const wire=content(c),delivered=wire.includes(d.target),decoyDelivered=p.decoys.some(id=>wire.includes(byDoc.get(id).text.trim())||wire.includes(byDoc.get(id).text.split('. ').at(-1)));
   const candidates=(c.memory.stable?.recall??[]).filter(r=>r.volume===volume);
   const included=c.memory.stable?.included??0,recallTokens=c.budget.layers.recall??0;
   assert.equal(c.memory.covered,state.volumes.reduce((n,v)=>n+v.source.length,0));
   assert.equal(c.memory.stable?.epochs,state.epochs.length);
   assert(included<=profile.maxRecall);assert(recallTokens<=profile.recallBudget);
   if(profile.id==='off'){assert.equal(delivered,false,'Target unexpectedly leaked through mandatory archive or raw history: '+p.id);assert.equal(included,0)}
   records[profile.id].push({id:p.id,delivered,usableDelivery:delivered&&!c.blocked,decoyDelivered,decoyOnly:decoyDelivered&&!delivered,blocked:c.blocked,ms:round(ms),included,recallTokens,targetStatuses:candidates.map(r=>r.status),warnings:c.warnings.slice(0,3)});
  }
 }
 const negativeResults=negatives.map(query=>{
  const c=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000},draft:query,astral:storage});
  return {query,blocked:c.blocked,recallBlocks:c.memory.stable?.included??0,recallTokens:c.budget.layers.recall??0};
 });
 const summary=Object.fromEntries(Object.entries(records).map(([id,rs])=>[id,metrics(rs)]));
 const defaultMisses=records.default.filter(r=>!r.usableDelivery).map(r=>({...r,...stages.find(s=>s.id===r.id)}));
 assert.equal(hash({rows,state}),frozen);
 t.diagnostic('LIVING_WORLD_LAST_MILE '+JSON.stringify({documents:docs.length,volumes:state.volumes.length,epochs:state.epochs.length,rows:rows.length,method:'actual compiled messages; estimated tokens; synthetic reviewed archive, no model calls',profiles,summary,stages,defaultMisses,negativeResults,records}));
 // Report the first measured quality baseline, rather than tuning to this set.
 // Integrity, no-recall isolation and configured limits are hard assertions.
});
