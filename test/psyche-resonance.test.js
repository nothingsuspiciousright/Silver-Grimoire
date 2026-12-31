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

test('Psyche separates an explicitly incidental name from a person discussed or acting',()=>{
 const entities=[{id:'owen',en:'Owen Finch',ru:'Оуэн Финч'},{id:'rowan',en:'Rowan Gray',ru:'Роуэн Грей'},{id:'mara',en:'Mara Bell',ru:'Мара Белл'}];
 const text='Owen Finch suspected Rowan Gray had hidden lanterns after the storeroom inspection.';
 const h=psycheHistory([{...e('belief',text,'Owen Finch'),kind:'belief'}]);
 for(const q of ['Mara Bell checks the hidden lanterns while Owen Finch is away.','Mara Bell checks the hidden lanterns while Owen Finch is away.'.replaceAll(' ','⠀'),'Mara Bell checks the hidden lanterns; the name Owen Finch is printed on the stationery.','Мара Белл осматривает фонари, пока Оуэн Финч отсутствует.','Мара Белл осматривает фонари; имя Оуэн Финч напечатано на бланке.']){
  const local=prepareResonance(q,entities);assert.equal(local.participant('Owen Finch').incidentalOnly,true,q);assert.equal(resonanceMatch(local,h.episodes[0],{contextual:true}).score,0,q);
  const p=selectPsyche(h,q+'\nOwen Finch',{measure,budget:2000,entities,sceneCues:[q],sceneText:q,sharedAllocator:true});assert.equal(p.offer.items.length,0,q);
 }
 for(const q of ['Owen Finch examines the hidden lanterns.','What did Owen Finch suspect about the hidden lanterns?','Owen Finch is away. What did Owen Finch suspect about the hidden lanterns?']){
  const local=prepareResonance(q,entities);assert.equal(local.participant('Owen Finch').incidentalOnly,false,q);assert(resonanceMatch(local,h.episodes[0],{contextual:true}).score>0,q);
  assert.deepEqual(selectPsyche(h,q,{measure,budget:2000,entities,sceneCues:[q]}).selected,['belief'],q);
 }
});

test('same owner and single shared topic do not substitute a different named relationship',()=>{
 const entities=[{id:'mira',en:'Mira Vale',ru:'Мира Вейл'},{id:'ilya',en:'Ilya Frost',ru:'Илья Фрост'},{id:'sofia',en:'Sofia Reed',ru:'Софья Рид'}];
 const a={...e('a','Mira Vale resented Ilya Frost for locking the rehearsal room.','Mira Vale'),kind:'belief'},b={...e('b','Mira Vale distrusted Sofia Reed after Sofia deliberately destroyed the rehearsal schedule.','Mira Vale'),kind:'belief'};
 const h=psycheHistory([a,b]);
 for(const [q,ids] of [['Mira Vale and Ilya Frost return to the rehearsal room.',['a']],['Mira Vale and Sofia Reed inspect the destroyed rehearsal schedule.',['b']],['Mira Vale asks Sofia Reed about the destroyed rehearsal schedule, and Ilya Frost about locking the rehearsal room.',['a','b']]]){
  const result=selectPsyche(h,q,{measure,budget:3000,entities,sceneCues:[q],sceneText:q});assert.deepEqual(result.selected.sort(),ids,q);
 }
});

test('current-cue owner and counterpart gates also constrain marker hints in real send and swipe payloads',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const {collectVolumePsyche}=await import('../lib/psyche-ledger.js');const {recapEnvelope}=await import('../lib/memory-core.js');
 const {effectiveChronicle}=await import('../lib/chronicle-settings.js');const {providerBody}=await import('../lib/gateway/index.js');const {createHash}=await import('node:crypto');
 const entities=[['Owen Finch','Оуэн Финч'],['Rowan Gray','Роуэн Грей'],['Mara Bell','Мара Белл'],['Mira Vale','Мира Вейл'],['Ilya Frost','Илья Фрост'],['Sofia Reed','Софья Рид']].map(([en,ru],i)=>({id:'person-'+i,en,ru,canonicalByUser:true}));
 const entries=[['Owen Finch','Owen Finch suspected Rowan Gray had hidden lanterns after the storeroom inspection.','lantern-suspicion'],['Mira Vale','Mira Vale resented Ilya Frost for locking the rehearsal room.','rehearsal-trust'],['Mira Vale','Mira Vale distrusted Sofia Reed after Sofia deliberately destroyed the rehearsal schedule.','schedule-distrust']];
 const row=(i,t,recap=t,user=false)=>{const mes=user?t:'<ru>'+t+'</ru><en><details><summary>recap</summary>'+recap+'</details></en>';return {name:user?'Player':'Narrator',is_user:user,mes,_memoryRef:{id:'precision-'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
 const rows=Array.from({length:500},(_,i)=>row(i,'Ordinary quiet journey through the countryside; the visitors walked home.'));
 for(const [j,[owner,t,arc]] of entries.entries()){const i=5+j*40;rows[i]=row(i,t,'INTERIOR [BELIEF | owner: '+owner+' | known: '+owner+' | arc: '+arc+' | change: observed]: '+t)}
 const byId=new Map(rows.map(r=>[r._memoryRef.id,r])),volumes=[];
 for(let i=0;i+40<=rows.length-14;i+=40){const v={id:'volume-'+i,title:'Historical chapter',from:i+1,to:i+40,source:rows.slice(i,i+40).map(r=>r._memoryRef),text:'# Narrative Chronicle\n- Ordinary journey [m'+(i+1)+']\n- The visitors returned home. [m'+(i+40)+']'};const p=await collectVolumePsyche(v.source,async ref=>byId.get(ref.id),recapEnvelope);if(p)v.psyche=p;volumes.push(v)}
 const memory=effectiveChronicle({...emptyMemory(),mode:'chronicle',recent:14,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},volumes,entities},null),before=JSON.stringify({rows,memory});
 for(const [q,expected] of [['Mara Bell checks the hidden lanterns from the storeroom inspection while Owen Finch is away.',[]],['Mara Bell checks the hidden lanterns from the storeroom inspection; the name Owen Finch is printed on the stationery.',[]],['Мара Белл осматривает фонари, пока Оуэн Финч отсутствует.'.replaceAll(' ','⠀'),[]],['Owen Finch asks Rowan Gray about the hidden lanterns after the storeroom inspection.',[0]],['Owen Finch is away. What did Owen Finch suspect Rowan Gray had done with the hidden lanterns?',[0]],['Mira Vale and Ilya Frost return to the rehearsal room.',[1]],['Mira Vale and Sofia Reed inspect the destroyed rehearsal schedule.',[2]]])for(const mode of ['send','swipe']){
  const p=compile({rows:mode==='swipe'?[...rows,row(rows.length,q,q,true)]:rows,memory,preset:defaultPreset(),persona:{name:'Reader'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:4,regex:false},draft:mode==='swipe'?'':q,generationType:mode,replacementPending:mode==='swipe',storyFormat:true});
  assert.equal(p.blocked,false,q);assert(p.budget.memoryBudget.delivered<=24000,q);
  const wire=providerBody({protocol:'openai',model:'fixture',params:{},promptPostProcessing:'none'},p.messages,16000).messages.map(m=>m.content??'').join('\n');
  const hits=entries.flatMap(([,t,arc],i)=>wire.includes(t)||wire.includes('"arc":"'+arc+'"')?[i]:[]);
  assert.deepEqual(hits,expected,mode+' '+q);
  const psyche=p.messages.filter((m,i)=>p.trace[i]?.source==='memory:psyche').map(m=>m.content).join('\n');
  if(psyche)assert.match(psyche,/"confirmedKnows":\[\]/);
 }
 assert.equal(JSON.stringify({rows,memory}),before);
});
