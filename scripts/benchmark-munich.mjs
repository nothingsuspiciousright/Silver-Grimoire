// Munich Benchmark: synthetic deterministic long-story Psyche fixtures.
// Uses the actual volume parser, source replay, projections and prompt compiler.
// No provider, user chats, credentials, network, or story writes.
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {emptyMemory,projectMemory,recapEnvelope} from '../lib/memory-core.js';
import {collectVolumePsyche} from '../lib/psyche-ledger.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
export const MUNICH_SIZES=[1000,3000];
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round=x=>Math.round(x*100)/100;
const marker='MUNICH_TAIL_SENTINEL';
const labels={
 residue:'INTERIOR [RESIDUE | owner: Ada | known: Ada]: The letter recalled winter.',
 belief:'HIDDEN [BELIEF | owner: Bea | known: Bea | arc: bea-trust | change: observed]: Suspected the courier concealed a receipt.',
 changed:'INTERIOR [BELIEF | owner: Bea | known: Bea | arc: bea-trust | change: reconsidered]: Reconsidered her suspicion about the courier and receipt.',
 question:'UNRESOLVED [subject: Cora | thread: missing-key]: The origin of the brass key was unknown.',
 update:'UPDATE [subject: Cora | thread: missing-key]: A visitor claimed to know the origin of the brass key.'
};
export async function munichFixture(n){
 if(!Number.isInteger(n)||n<1000||n>30000||n%2)throw Error('Choose an even message count from 1000 to 30000');
 const at={residue:1,belief:43,changed:Math.floor(n/2)*2/2+1,question:83,update:n-101};
 if(at.changed%2===0)at.changed++;
 const special=new Map(Object.entries(at).map(([k,v])=>[v,labels[k]]));
 const rows=Array.from({length:n},(_,i)=>{
  const is_user=i%2===0;
  let text=i===n-1?marker:'An ordinary encounter numbered '+i+'.';
  const note=special.get(i)??(!is_user&&i%40===9?'INTERIOR [RESIDUE | owner: Visitor'+i+' | known: Visitor'+i+']: The letter recalled winter.':'');
  const mes=is_user?text:'<ru>'+text+'</ru><en>'+text+(note?'\n'+note:'')+'</en>';
  return {name:is_user?'Player':'Narrator',is_user,mes,_memoryRef:{id:'m'+i,hash:digest(mes)}};
 });
 const byId=new Map(rows.map(r=>[r._memoryRef.id,r]));
 const volumes=[];
 for(let start=0;start+40<=n-14;start+=40){
  const end=start+40,source=rows.slice(start,end).map(r=>r._memoryRef);
  const psyche=await collectVolumePsyche(source,async ref=>byId.get(ref.id),recapEnvelope);
  volumes.push({id:'v'+start,title:'Volume '+(start/40+1),from:start+1,to:end,source,text:'Reviewed historical events '+(start+1)+'–'+end+'.',approvedAt:'fixture',...(psyche?{psyche}:{})});
 }
 const state={...emptyMemory(),mode:'chronicle',budget:20000,recent:14,volumes,entities:[{id:'ada',en:'Ada',ru:'Ада',aliases_en:[],aliases_ru:[]},{id:'bea',en:'Bea',ru:'Беа',aliases_en:[],aliases_ru:[]},{id:'cora',en:'Cora',ru:'Кора',aliases_en:[],aliases_ru:[]}]};
 return {rows,state,at};
}
export async function runMunichCase(n,measure=estimate){
 const {rows,state,at}=await munichFixture(n),before=digest({rows,state});
 const probe=(q,s=state,r=rows)=>{
  const start=performance.now(),p=projectMemory(s,r,'',q,null,measure),block=p.blocks.find(b=>b.source==='memory:psyche')?.content??'';
  return {p,block,ms:round(performance.now()-start)};
 };
 const cases=[
  {query:'Ada letter winter',expected:['The letter recalled winter.'],name:'literal'},
  {query:'Ада письмо зима',expected:['The letter recalled winter.'],name:'bilingual'},
  {query:'Bea courier receipt',expected:['Suspected the courier concealed a receipt.','Reconsidered her suspicion about the courier and receipt.'],name:'evolution'},
  {query:'Cora brass key',expected:['The origin of the brass key was unknown.','A visitor claimed to know the origin of the brass key.'],name:'unresolved'},
  {query:'Ada',expected:[],name:'name-only'},
  {query:'letter winter',expected:[],name:'no-participant'}
 ];
 const results=cases.map(c=>{
  const {p,block,ms}=probe(c.query),matched=c.expected.filter(x=>block.includes(x)).length;
  return {name:c.name,projectionMs:ms,selected:p.psyche?.recall?.selected??0,tokens:p.psyche?.recall?.tokens??0,budget:p.psyche?.recall?.budget??0,matched,expected:c.expected.length,complete:matched===c.expected.length,negativeClean:c.expected.length>0||!block,blocked:p.blocked,wrongOwner:/\"owner\":\"Visitor\d+\"/.test(block),permissionsNotPromoted:!block||block.includes('"confirmedKnows":[]'),unverifiedClosure:c.name!=='unresolved'||block.includes('later-declarations-unreviewed')};
 });
 const changedRows=rows.slice(),old=rows[at.residue];
 changedRows[at.residue]={...old,mes:'<ru>Replaced scene.</ru><en>Replaced.</en>',_memoryRef:{id:old._memoryRef.id,hash:'replaced'}};
 const stale=probe('Ada letter winter',state,changedRows),restored=probe('Ada letter winter');
 const tampered=structuredClone(state),v=tampered.volumes.find(v=>v.psyche?.records.some(r=>r.owner==='Ada'));
 v.psyche.records.find(r=>r.owner==='Ada').text='INVENTED_SENTINEL';
 const invalid=probe('Ada letter winter',tampered);
 const ambiguous=probe('Ada letter winter',{...state,entities:[...state.entities,{id:'other-ada',en:'Ada',ru:'Другая',aliases_en:[],aliases_ru:[]}]});
 const paused=probe('Ada letter winter',{...state,psycheEnabled:false});
 const start=performance.now();
 const compiled=compile({rows,memory:state,preset:defaultPreset(),settings:{context:100000,output:8000},draft:'Ada letter winter'});
 const compileMs=round(performance.now()-start),wire=compiled.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
 const safety={storageUnchanged:digest({rows,state})===before,staleExcluded:!stale.block.includes(labels.residue.split(']: ')[1]),staleVolumeUncovered:!stale.p.covered.includes(old._memoryRef.id),restored:restored.block.includes('The letter recalled winter.'),tamperedExcluded:!invalid.block.includes('INVENTED_SENTINEL')&&invalid.p.psyche.invalidVolumes.includes(v.id),ambiguousExcluded:!ambiguous.block,disabledExcluded:!paused.block,ownerIsolation:results.every(r=>!r.wrongOwner),permissionsNotPromoted:results.every(r=>r.permissionsNotPromoted),unresolvedNotClosed:results.every(r=>r.unverifiedClosure),boundedTokens:results.every(r=>r.tokens<=r.budget)};
 const goals={retrieval:results.every(r=>r.complete&&r.negativeClean&&!r.blocked),compiledDelivery:wire.includes('The letter recalled winter.')&&wire.includes(marker)&&!compiled.blocked,accounting:(compiled.budget.layers.psyche??0)>0};
 return {messages:n,volumes:state.volumes.length,annotations:state.volumes.reduce((sum,v)=>sum+(v.psyche?.records.length??0),0),compileMs,compiledPsycheTokens:compiled.budget.layers.psyche??0,compileWarnings:compiled.warnings.slice(0,5),safety,goals,results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const sizes=process.argv.slice(2).length?process.argv.slice(2).map(Number):MUNICH_SIZES;
 for(const n of sizes){const result=await runMunichCase(n);console.log(JSON.stringify(result,null,2));if(Object.values(result.safety).includes(false)||Object.values(result.goals).includes(false))process.exitCode=1;}
}
