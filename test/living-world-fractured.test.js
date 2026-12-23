import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptyMemory,memoryAction,tickChronicle,projectMemory} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {epochSnapshot,inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {fracturedFixture,fracturedVolume,fracturedAudit,epochReply} from '../scripts/living-world-fractured.mjs';
const verified=p=>p.blocks.filter(b=>b.source==='memory:verified').map(b=>b.content).join('\n');
const body=p=>[...p.blocks,...p.optional].map(b=>b.content).join('\n');
test('Living World Trials III · Fractured Timeline: incremental drafts, epochs, permissions, forks and budget replay',{timeout:180000},async t=>{
 const fixture=fracturedFixture(),{rows}=fixture,refs=rows.map(r=>r._memoryRef),map=new Map(rows.map(r=>[r._memoryRef.id,r]));
 const read=async r=>map.get(r.id),root=await mkdtemp(join(tmpdir(),'starlight-fractured-'));t.after(()=>rm(root,{recursive:true,force:true}));
 let s={...emptyMemory(),mode:'chronicle',budget:20000,recent:14,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 let visible=[],processed=0,protectedEpochs=0,automaticEpochs=0;const checkpoints=[];
 const act=async a=>{s=await memoryAction(s,a,visible.map(r=>r._memoryRef),read)};
 const project=(q,state=s,rs=visible,storage=null)=>projectMemory(state,rs,'',q,null,undefined,storage,{adaptiveMandatoryBudget:true});
 await act({type:'chronicle-config',autoPrepare:true,recapsPerVolume:20,autoEpoch:true,volumesPerEpoch:5,reservePercent:0});
 await act({type:'stable-epoch-config',enabled:true,target:40});
 for(let end=54;end<=rows.length;end+=40){
  visible=rows.slice(0,end);
  s=await tickChronicle(s,visible.map(r=>r._memoryRef),read);
  assert(s.draft?.automatic,s.chronicleStatus?.state);
  assert.equal(s.draft.from,processed+1);assert.equal(s.draft.to,processed+40);
  const {from,to,id}=s.draft,v=fracturedVolume(fixture,from,to);
  await act({type:'volume-generated-apply',id,jobId:'fractured-'+from,finish:'stop',text:v.text,bundledEvidence:{kind:'both',items:v.items,questions:v.questions,names:v.names}});
  processed=to;
  if(s.candidates.length){
   const items=s.candidates.map(c=>{const d=fracturedAudit(c,fixture,s);if(d.graphLink){const f=s.facts.find(f=>f.id===d.graphLink.from);d.graphLink.fromFingerprint=auditFingerprint(f)}return {...d,fingerprint:auditFingerprint(c)}});
   await act({type:'evidence-audit',items});
  }
  assert.equal(s.candidates.length,0);
  for(const e of s.epochs.filter(e=>!e.distillation)){
   const p=epochSnapshot(s,e.id);assert(p);
   const action={epoch:e.id,signature:p.signature,text:epochReply(p,fixture),jobId:'epoch-'+p.from,finish:'stop'};
   if(p.protectedCount){
    await assert.rejects(memoryAction(s,{...action,type:'stable-epoch-generated-apply'},visible.map(r=>r._memoryRef),read));
    await act({...action,type:'stable-epoch-draft'});await act({...action,type:'stable-epoch-approve',reviewed:true});protectedEpochs++;
   }else{await act({...action,type:'stable-epoch-generated-apply'});automaticEpochs++}
  }
  if([240,480,960,1000,2040,2640].includes(processed)){
   const p=project('amber brooch azure seal bronze medallion'),v=verified(p);
   checkpoints.push({processed,blocked:p.blocked,tokens:p.tokens,epochs:p.stable?.epochs,fulfilled:p.evidence?.lifecycle?.fulfilled,cancelled:p.evidence?.lifecycle?.cancelled,secretRecords:s.facts.filter(f=>f.category==='secret').map(f=>({message:f.message,knows:f.knows}))});
   assert.equal(p.blocked,false,p.notes.join('; '));
   if(processed===240){assert(v.includes('Mira owes Iris the return'));assert(!v.includes('Mira returned the amber brooch'))}
   if(processed>=480){assert(v.includes('FULFILLED'));assert(!v.includes('Mira owes Iris the return'))}
   if(processed===960)assert(!s.facts.some(f=>f.message===962));
   if(processed>=1000)assert.deepEqual(s.facts.find(f=>f.message===962)?.knows,['Мира','Ирис','Ада']);
   if(processed>=2040){assert(v.includes('CANCELLED'));assert(!v.includes('Leon promised Nora to deliver'))}
   if(processed>=2640){assert(v.includes('right desk drawer'));assert(!v.includes('left desk drawer'))}
  }
 }
 visible=rows;assert.equal(processed,2960);assert.equal(s.volumes.length,74);assert.equal(s.epochs.length,14);
 assert(automaticEpochs>0&&protectedEpochs>0);
 assert(s.entities.some(e=>e.en==='Elias Vale'));assert(s.entities.some(e=>e.en==='Elias Reed'));
 assert.equal(s.entities.filter(e=>e.en.startsWith('Elias ')).length,2);
 const early=s.facts.find(f=>f.message===102),late=s.facts.find(f=>f.message===962),causal=s.facts.find(f=>f.message===842);
 assert.deepEqual(early?.knows,['Мира','Ирис']);assert.deepEqual(late?.knows,['Мира','Ирис','Ада']);
 assert(s.memoryLinks.some(l=>l.to===causal?.id&&l.kind==='causes'));
 const snapshot=JSON.stringify(s),storage={root,story:'b'.repeat(32)},results=[];
 const scenes=[{id:'mnemonic',query:'Холодный дождь на перроне',expected:'Flora gave Ren a wool scarf'},{id:'causal',query:'astrolabe lens night observation',expected:'Rowan cancelled the night observation'},{id:'current',query:'bronze medallion',expected:'right desk drawer'}];
 for(const budget of [20000,30000,20000]){
  const state={...s,budget};
  for(const scene of scenes){
   const start=performance.now(),p=project(scene.query,state,rows,storage),ms=performance.now()-start,v=verified(p);
   const c=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000},draft:scene.query});
   const wire=c.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
   assert.equal(p.blocked,false,p.notes.join('; '));assert.equal(c.blocked,false,c.warnings.join('; '));
   assert(v.includes('right desk drawer'));assert(v.includes('FULFILLED')&&v.includes('CANCELLED'));
   assert(body(p).includes('The azure seal is behind the portrait'));
   assert(p.stable.epochProtectedPassages>0);
   results.push({budget,scene:scene.id,ms:Math.round(ms),tokens:p.tokens,recallTokens:p.optional.reduce((n,b)=>n+Math.ceil(Buffer.byteLength(b.content)/3)+6,0),delivered:wire.includes(scene.expected),projected:body(p).includes(scene.expected),mnemonicSelected:p.evidence.mnemonic?.selected??0,epochs:p.stable.epochs,epochSavings:p.stable.epochSavings,protectedPassages:p.stable.epochProtectedPassages,overBudget:p.tokens>budget});
  }
 }
 assert.equal(JSON.stringify(s),snapshot);
 const clone=inheritStableMemory(s,refs,{clone:true});assert.equal(clone.facts.length,s.facts.length);assert.equal(clone.epochs.length,s.epochs.length);
 const forkRows=rows.slice(0,400),fork=inheritStableMemory(s,refs.slice(0,400)),f=project('amber brooch azure seal',fork,forkRows);
 assert(fork.facts.every(f=>f.message<=400));assert(fork.volumes.every(v=>v.to<=386));assert(!fork.facts.some(f=>f.message===962||f.message===462));assert(verified(f).includes('Mira owes Iris the return'));assert(!verified(f).includes('Mira returned the amber brooch'));
 const staleRows=rows.slice();staleRows[101]={...staleRows[101],_memoryRef:{...refs[101],hash:'changed'}};
 const stale=project('azure seal',s,staleRows,storage);assert(stale.blocked);assert(stale.staleFacts.includes(early.id));assert(!verified(stale).includes(early.text));
 const brokenGraph=rows.slice();brokenGraph[601]={...brokenGraph[601],_memoryRef:{...refs[601],hash:'changed'}};
 const graph=project('astrolabe lens',s,brokenGraph);assert(!graph.evidence.graph?.selectedLinkIds?.some(id=>s.memoryLinks.some(l=>l.id===id&&l.to===causal.id)));
 assert.equal(JSON.stringify(s),snapshot);
 t.diagnostic('LIVING_WORLD_FRACTURED '+JSON.stringify({rows:rows.length,volumes:s.volumes.length,epochs:s.epochs.length,automaticEpochs,protectedEpochs,facts:s.facts.length,entities:s.entities.length,links:s.memoryLinks.length,checkpoints,results,safety:{fork:true,clone:true,staleSecret:true,staleGraph:true,immutable:true}}));
});
