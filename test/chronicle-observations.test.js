import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryAction,emptyMemory,projectMemory,recapEnvelope} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {buildAuditInput} from '../lib/evidence-service.js';
import {buildAuxiliaryInput} from '../lib/memory-auxiliary.js';
import {psycheCitation} from '../lib/psyche-mirror.js';
import {nominaProof} from '../lib/nomina.js';
import {psycheSource,verifiedVolumePsyche,collectVolumePsyche} from '../lib/psyche-ledger.js';
import {reviewObservations} from '../lib/chronicle-observations.js';
import {inspectRecaps} from '../lib/recap-diagnostics.js';
import {collectEchoCandidates,validEchoSource,echoCatalog,projectEchoPrivacy} from '../lib/echoes.js';

const row=(id,mes,name)=>({mes,name,is_user:!!name,_memoryRef:{id,hash:'hash-'+id}});
const tail=row('tail','.','Нора');
const state=()=>({...emptyMemory(),mode:'chronicle',recent:1,budget:20000});
const refs=rs=>rs.map(r=>r._memoryRef);
const reader=rs=>async ref=>rs.find(r=>r._memoryRef.id===ref.id);
const run=(rs,s,action)=>memoryAction(s,action,refs(rs),reader(rs));
const intake=async(rs,originalVolumes=false)=>{
 const source=refs(rs.slice(0,-1));
 const memory={...state(),draft:{id:'d',from:1,to:source.length,source},chronicleAux:{originalVolumes}};
 const n={async *contextRows(){yield*rs},snapshot:async()=>({id:'s',revision:1,messages:rs.length,rowIds:refs(rs).map(r=>r.id)}),memory:async()=>({memory})};
 const {messages}=await buildAuxiliaryInput(n,{kind:'chronicle',story:'s',revision:1,draftId:'d',includeEvidence:true,context:100000,maxOutput:4000});
 return {instructions:messages[0].content,records:JSON.parse(messages[1].content)};
};
const fold=s=>'<en><details closed><summary>recap</summary>\n'+s+'\n</details></en>';
const block=s=>'<!--SC_MEMORY\n'+s+'\n-->';
const interior='INTERIOR [PRIVATE | owner: Nora | known: Nora]: Nora decided to keep the ring.';
const open='UNRESOLVED [subject: seal]: Who broke the seal?';
const scene='UNRESOLVED [subject: seal]: Nora stands beside the window.';
const actor=row('u','Я вернулась.','Нора');
const said='Мастер Марков остался на пристани.';
const thought='INTERIOR [PRIVATE | owner: Ivan | known: Ivan]: Ivan concluded that Markov was still at the pier and had the key.';
const assistant=row('a','<ru>Нора слушала. — "'+said.replaceAll(' ','⠀')+'"</ru>'+fold(['Nora heard Ivan.',interior,scene,open,thought].join('\n')));

test('Nomina recovery checks both literary spellings even when the name occurs in an older mental note',async()=>{
 const pair={message:1,ru:'Нора',en:'Nora',quote:'Nora',ruQuote:'Нора'};
 const rs=[assistant,tail];
 let s=await run(rs,state(),{type:'volume-draft',from:1,to:1});
 s=await run(rs,s,{type:'volume-generated-apply',id:s.draft.id,text:'Past [m1]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:[pair]}});
 const [c]=s.candidates;
 assert.equal(c.kind,'entity');
 assert.equal(psycheCitation(assistant,c.quote,c),null);
 assert.ok(psycheCitation(assistant,c.quote,{...c,kind:'genesis'}));
 assert.ok(psycheCitation(assistant,c.quote,{...c,hidden:true}));
 assert.ok(psycheCitation(assistant,c.quote,{...c,entity:{...c.entity,aliases_en:['Else']}}));
 for(const body of [fold('Arrival.\n'+interior),block(interior)+fold('Arrival.')]){
  const r=row('x','<ru>Нора слушала.</ru>'+body);
  assert.equal(nominaProof(r,pair),null);
  assert.ok(psycheCitation(r,c.quote,c));
 }
 s=await run(rs,s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Earlier psycheCitation'}]});
 assert.equal(s.evidenceQuarantine.length,1);
 s=await run(rs,s,{type:'evidence-requeue-recovery'});
 const packet=await buildAuditInput({async *contextRows(){yield*rs}},{story:'s',context:32000,maxOutput:1000},{method:'fixture',measure:async()=>1000},{revision:1,messages:rs.length,memory:s});
 const [hint]=JSON.parse(packet.messages[1].content).candidates;
 assert.equal(hint.psycheCitation,undefined);
 assert.equal(hint.previousReason,'Earlier psycheCitation');
 assert.match(packet.messages[0].content,/previous rejection citing psycheCitation is historical/);
 assert.equal(s.entities.length,0);
 const [pending]=s.candidates;
 s=await run(rs,s,{type:'evidence-audit',items:[{id:pending.id,fingerprint:auditFingerprint(pending),decision:'approve',privacy:'public',reason:'Public bilingual spelling'}]});
 assert.equal(s.entities[0].ru,pair.ru);
 assert.equal(s.facts.length,0);
});

test('Old ledgers authenticate excluded lines too. New ledgers store the selected NPC records',async()=>{
 const rs=[actor,assistant],source=refs(rs);
 const raw=psycheSource(assistant,source[1],recapEnvelope);
 const v={id:'archive',source,psyche:{schema:5,...raw}};
 const checked=()=>verifiedVolumePsyche([{v,start:0,end:2}],rs,recapEnvelope);
 const original=JSON.stringify(v);
 const prior=checked();
 assert.equal(raw.records.length,4);
 assert.deepEqual(prior.records.map(r=>r.kind),['unresolved','private']);
 assert.equal(prior.records[0].text,'Who broke the seal?');
 assert.equal(prior.spoken[0].message,2);
 assert.deepEqual(prior.recoveredVolumes,['archive']);
 assert.deepEqual(prior.records[1].confirmedKnows,[]);
 assert.equal(JSON.stringify(v),original);
 v.psyche.records[0].text='Forged player thought.';
 assert.deepEqual(checked().invalidVolumes,['archive']);
 assert.equal(checked().spoken,undefined);
 v.psyche=await collectVolumePsyche(source,reader(rs),recapEnvelope);
 assert.equal(v.psyche.schema,9);
 assert.equal(v.psyche.records.length,2);
 // The legacy ledger's projection records a source-backed recovery. A fresh
 // curated ledger authenticates the same records without recovering again.
 const {recoveredVolumes,...expected}=prior;
 const fresh=checked();
 assert.equal(fresh.recoveredVolumes,undefined);
 assert.deepEqual(fresh,expected);
 v.psyche.records.pop();
 assert.deepEqual(checked().invalidVolumes,['archive']);
});

test('Unknowns and linked changes survive. Identity is specific to the turn and whole name',()=>{
 const list=['Sender unknown.','Its cause had not been established.','Where is the seal','Nora has not yet found the key.','Nora is missing.','Кто взял печать?'].map(text=>({kind:'unresolved',text}));
 list.push({kind:'unresolved',threadKey:'red',text:'Ada is at the pier.'},{kind:'update',text:'Ada has found the key.'},{kind:'private',owner:'Nora Vale',text:'Nora Vale felt worried.'});
 const player={kind:'belief',owner:'Nora',text:'Nora believed the seal was forged.'};
 assert.deepEqual(reviewObservations(assistant,actor,[...list,player]).records,list);
 assert.deepEqual(reviewObservations({...assistant,extra:{generation_identity:{user:'Nora'}}},null,[player]).records,[]);
 assert.deepEqual(reviewObservations({...assistant,extra:{generation_identity:{user:'Ada'}}},actor,[player]).records,[player]);
 assert.deepEqual(reviewObservations(assistant,null,[player]).records,[player]);
});

test('Chronicle compares spoken and unspoken parts in both input modes. A saved hidden note gets bounded narrator guidance',async()=>{
 const rs=[actor,assistant,tail],before=structuredClone(rs);
 for(const original of [false,true]){
  const {instructions,records:[,a]}=await intake(rs,original);
  assert.match(instructions,/Keep any additional inference private/);
  assert.deepEqual(a.psycheAnnotations.map(r=>r.kind),['unresolved','private']);
  assert.equal(a.spokenEvidence[0].quote,said);
  assert.doesNotMatch(a.text,/UNRESOLVED|Nora decided/);
 }
 const report=await inspectRecaps(state(),rs,rs.length);
 assert.equal(report.psyche,2);
 assert.deepEqual(report.issues.map(x=>x.code),['psyche-player','psyche-snapshot','psyche-speech']);
 assert.doesNotMatch(JSON.stringify(report),/Марков|Markov|Nora/);
 const s=await run(rs,state(),{type:'volume-draft',from:1,to:2});
 const m=await run(rs,s,{type:'volume-generated-apply',id:s.draft.id,text:'Past [m2]\n- HIDDEN [m2] Ivan inferred something.',jobId:'fixture',finish:'stop'});
 const view=x=>projectMemory(x,rs).blocks.map(b=>b.content).join('\n');
 assert.match(view(m),/spokenEvidence \[m2\]/);
 assert.doesNotMatch(view({...m,psycheEnabled:false}),/spokenEvidence/);
 assert.doesNotMatch(view({...m,volumes:[{...m.volumes[0],text:'Past [m2]'}]}),/spokenEvidence/);
 assert.deepEqual(rs,before);
});

const marker=(quote,source='self')=>'ECHO '+JSON.stringify({source,quote,speaker:'Nora',addressee:'unknown',context:'At the pier',significance:'Pledge',scope:'current',hidden:false,knows:[]});
const pick=rs=>collectEchoCandidates(rs.map((row,i)=>({row,message:i+1})));
const part='Я вернусь сюда, когда растает лёд.';
const line='— "Уже поздно," — сказала она. — "'+part+'"';
const proposal='Уже поздно. '+part;
const interrupted=(speech=line,words=proposal)=>row('a','<ru>'+speech.replaceAll(' ','⠀')+'</ru>'+fold('Night.\n'+marker(words)));

test('Interrupted dialogue recovers one literal span and one pending proposal, including old inline notes',async()=>{
 const r=interrupted(),rs=[r,tail],before=structuredClone(rs);
 const [echo]=pick(rs);
 assert.equal(echo.quote,part.replaceAll(' ','⠀'));
 assert.ok(validEchoSource(echo,r));
 const info=await inspectRecaps(state(),rs,2);
 assert.equal(info.issues[0].code,'echo-fragment');
 assert.deepEqual(info.messages,[1]);
 const action={type:'evidence-recover-echoes',messages:info.messages};
 const s=await run(rs,state(),action);
 assert.equal(s.facts.length,0);
 assert.equal(s.candidates[0].quote,echo.quote);
 assert.equal((await run(rs,s,action)).candidates.length,1);
 const protectedInfo=await inspectRecaps({...state(),recent:2},rs,2);
 assert.deepEqual([protectedInfo.recent,protectedInfo.missing],[1,0]);
 const {records:[a]}=await intake(rs);
 assert.equal(a.echoHints[0].quote,part);
 assert.doesNotMatch(a.text,/ECHO/);
 assert.deepEqual(rs,before);
});

test('Changed words, two turns, duplicate spans and intervening actions never produce a partial match',()=>{
 for(const [speech,words] of [[line,proposal.replace('поздно','светло')],[line,proposal.replace('лёд','снег')],[line+'\n'+line],[line+'\n'+part],[line.replace('сказала она','она вышла')],[line.replace('сказала она','возразил Иван')],[line.replace('она. —','она.\n—')],[line.replace(part,'Да.'),'Уже поздно. Да.']]){
  assert.deepEqual(pick([interrupted(speech,words)]),[]);
 }
});

const delta=scope=>'<!--SC_WORLD_DELTA '+JSON.stringify([{op:'ADD',id:'parcel',kind:'item',text:'A parcel was hidden.',scope,known:['Nora']}])+'-->';
const secret=(scope='HIDDEN',previous=true,legacy=false)=>{
 const hint=marker(part,previous?'previous_user':'self');
 return row('x','<ru>'+(previous?'Наступила тишина.':part)+'</ru>'+(legacy?'':block(hint))+delta(scope)+fold('Evening.'+(legacy?'\n'+hint:'')));
};

test('A same-turn World Pulse restriction protects previous user speech through recovery, extraction and competing public suggestions',async()=>{
 const u=row('u',part.replaceAll(' ','⠀'),'Нора'),r=secret(),rs=[u,r,tail];
 const before=structuredClone(rs);
 const [echo]=pick(rs);
 assert.deepEqual([echo.hidden,echo.message,echo.knows],[true,1,[]]);
 const info=await inspectRecaps(state(),rs,rs.length);
 assert.deepEqual(info.messages,[2]);
 assert.deepEqual(info.issues.map(w=>w.code),['echo-spaces-restored','echo-world-restricted']);
 assert.doesNotMatch(JSON.stringify(info),/Nora|parcel|вернусь/);
 const recovered=await run(rs,state(),{type:'evidence-recover-echoes',messages:[2]});
 assert.equal(recovered.candidates[0].hidden,true);
 assert.deepEqual(recovered.candidates[0].knows,[]);
 for(const hidden of [true,false]){
  const competing={...echo,quote:part,hidden,knows:hidden?['Ada']:[]};
  const s=await run(rs,state(),{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:2,items:[competing]});
  assert.equal(s.candidates.length,1);
  const [c]=s.candidates;
  assert.deepEqual([c.hidden,c.knows],[true,[]]);
  const audited=await run(rs,s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Unsupported public verdict'}]});
  assert.equal(audited.facts.length,0);
  assert.equal(echoCatalog([c],new Map()).total,0);
 }
 for(const original of [true,false]){
  const {records:[,a]}=await intake(rs,original);
  assert.deepEqual([a.echoHints[0].hidden,a.echoHints[0].knows],[true,[]]);
 }
 assert.deepEqual(rs,before);
});

test('Only active complete turns qualify. Old and new outgoing history preserve privacy at full and recap depth',()=>{
 assert.equal(pick([secret('KNOWN',false)])[0].hidden,false);
 for(const legacy of [false,true]){
  const r=secret('HIDDEN',false,legacy);
  const before=r.mes;
  assert.deepEqual(pick([{...r,swipes:['Alternative'],swipe_id:0}]),[]);
  assert.deepEqual(pick([{...r,worldPulseSwipeMismatch:true}]),[]);
  assert.deepEqual(pick([{...r,mes:before.slice(0,-1)}]),[]);
  assert.equal(pick([r])[0].hidden,true);
  assert.equal(projectEchoPrivacy({...r,is_user:true},r.mes),before);
  for(const depth of [1,4]){
   const rows=[r,...Array.from({length:depth},(_,i)=>row('n'+i,'Moving on.',i%2===0?'Нора':null))];
   const request=compile({rows,preset:defaultPreset(),settings:{recapDepth:3,recapOnly:true,context:100000,output:8000},memory:state(),draft:'.'});
   const history=request.messages.filter(m=>m.role==='assistant').map(m=>m.content).join('\n');
   assert.match(history,/"hidden":true/);
   assert.doesNotMatch(history,/"hidden":false|SC_WORLD_DELTA/);
  }
  assert.equal(r.mes,before);
 }
});
