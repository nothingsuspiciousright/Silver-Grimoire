import test from 'node:test';
import assert from 'node:assert/strict';
import {psycheHistory,selectPsyche} from '../lib/psyche-history.js';
import {prepareResonance,resonanceMatch} from '../lib/psyche-resonance.js';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
const entity={id:'ada',en:'Ada',ru:'Ада',aliases_en:[],aliases_ru:[]};
const e=(id,text,owner='Ada',message=1)=>({id,kind:'residue',text,owner,message,line:1,status:'attributed',quote:'annotation '+id,hidden:true,declaredAudience:[owner],confirmedKnows:[]});
const measure=s=>Math.ceil(s.length/3);
test('Resonance uses verified bilingual participant and independent local content anchors',()=>{
 const h=psycheHistory([e('a','The letter recalled winter.'),e('b','The letter recalled winter.','Bea'),e('c','The cup recalled winter.')]);
 const p=selectPsyche(h,'Ада письмо зима',{measure,budget:2000,entities:[entity]});
 assert.deepEqual(p.selected,['a']);assert.equal(p.resonance.semantic,1);assert.equal(p.resonance.bilingualNames,1);
 assert.match(p.content,/"owner":"Ada"/);assert.match(p.content,/"confirmedKnows":\[\]/);
 for(const q of ['Ада','письмо зима','Ада письмо','Ада. Письмо зима'])assert.equal(selectPsyche(h,q,{measure,budget:2000,entities:[entity]}).selected.length,0);
 const duplicate={...entity,id:'different',ru:'Другая'};
 const blocked=selectPsyche(h,'Ada letter winter',{measure,budget:2000,entities:[entity,duplicate]});
 assert.equal(blocked.selected.length,0);assert.equal(blocked.resonance.ambiguousOwners,2);
 assert.equal(selectPsyche(h,'Ада письмо зима',{measure,budget:2000}).selected.length,0);
});
test('dictionary precision rejects name-only and single semantic cues, without promoting search results to evidence',()=>{
 const h=psycheHistory([e('a','The letter recalled winter.')]);
 const selected=selectPsyche(h,'Ада письмо зима',{measure,budget:2000,entities:[entity],semanticLimit:0});
 assert.equal(selected.selected.length,0);assert.equal(selected.resonance.semanticDeferred,1);
 const p=selectPsyche(h,'Ада письмо зима',{measure,budget:1,entities:[entity]});assert.equal(p.selected.length,0);
 const dedup=selectPsyche(h,'Ada letter',{measure,budget:2000,entities:[entity],already:['annotation a']});
 assert.equal(dedup.selected.length,0);assert.equal(dedup.resonance.duplicates,1);
});
test('projectMemory uses approved bilingual names and excludes replaced source variants',async()=>{
 const line='INTERIOR [RESIDUE | owner: Ada | known: Ada]: The letter recalled winter.';
 const row=(id,hash,body)=>({_memoryRef:{id,hash},mes:'<ru>Ordinary prose.</ru><en>'+body+'</en>'});
 const rows=[row('a','h1',line),row('b','h2','protected')],refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,entities:[entity]};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'Ordinary archived history.'},refs,read);
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 const p=projectMemory(s,rows,'','Ада письмо зима',null,measure);
 assert.equal(p.psyche.recall.selected,1);assert.equal(p.psyche.recall.resonance.semantic,1);
 const stale=projectMemory(s,[row('a','changed','different scene'),rows[1]],'','Ада письмо зима',null,measure);
 assert.equal(stale.psyche.recall.selected,0);
});

test('declined full Russian owner retains the original attributed arc without a name-only callback',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const {collectVolumePsyche}=await import('../lib/psyche-ledger.js');const {recapEnvelope}=await import('../lib/memory-core.js');
 const {effectiveChronicle}=await import('../lib/chronicle-settings.js');const {createHash}=await import('node:crypto');
 const owner='Ilya Frost',target='Ilya Frost associated the brass key and the lock with an apology.';
 const annotation='INTERIOR [RESIDUE | owner: Ilya Frost | known: Ilya Frost | arc: apology-key | change: observed]: '+target;
 const row=(i,t,recap=t)=>{const mes='<ru>'+t+'</ru><en><details><summary>recap</summary>'+recap+'</details></en>';return {mes,_memoryRef:{id:'declined-'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
 const rows=Array.from({length:500},(_,i)=>row(i,'Ordinary quiet journey through the countryside.'));rows[5]=row(5,target,annotation);
 const entities=[{id:'i',en:owner,ru:'Илья Фрост',canonicalByUser:true},{id:'s',en:'Sofia Reed',ru:'Софья Рид',canonicalByUser:true}];
 const volumes=[];const byId=new Map(rows.map(r=>[r._memoryRef.id,r]));
 for(let i=0;i+40<=rows.length-14;i+=40){const v={id:'volume-'+i,title:'Historical chapter',from:i+1,to:i+40,source:rows.slice(i,i+40).map(r=>r._memoryRef),text:'# Narrative Chronicle\n- Ordinary journey [m'+(i+1)+']\n- The visitors returned home. [m'+(i+40)+']'};const p=await collectVolumePsyche(v.source,async ref=>byId.get(ref.id),recapEnvelope);if(p)v.psyche=p;volumes.push(v)}
 const memory=effectiveChronicle({...emptyMemory(),mode:'chronicle',recent:14,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},volumes,entities},null),before=JSON.stringify({rows,memory});
 const run=(draft,rs=rows)=>compile({rows:rs,memory,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft,storyFormat:true});
 const psyche=p=>p.messages.filter((m,i)=>p.trace[i]?.source==='memory:psyche').map(m=>m.content).join('\n');
 const p=run('Илье Фросту протянули латунный ключ от замка.');assert.equal(p.blocked,false);assert(psyche(p).includes(target),JSON.stringify(p.memory.psyche));assert.match(psyche(p),/"owner":"Ilya Frost"/);assert.match(psyche(p),/"confirmedKnows":\[\]/);assert(p.budget.memoryBudget.delivered<=24000);
 for(const q of ['Илье Фросту улыбнулись.','Софье Рид протянули латунный ключ от замка.','Илье Рид протянули латунный ключ от замка.','Латунный ключ от замка лежал на столе.'])assert(!psyche(run(q)).includes(target),q);
 assert.equal(JSON.stringify({rows,memory}),before);
});
