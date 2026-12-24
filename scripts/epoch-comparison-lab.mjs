// Same-story before/after epoch experiment. Deterministic, fictional sources,
// scripted auxiliary output and independent expected targets; no provider I/O.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {epochSnapshot,inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {compareEpochProjection} from './epoch-projection-compare.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const TOTAL=1608, ARCHIVED=1600, STEP=160;
const qOpen='Will Inez discover who damaged the weather vane?';
const qClosed='Will Omar regain the observatory key?';
const quote='Even a borrowed lantern makes the dark less lonely.';
const arcs=[
 {at:12,id:'old-obligation',text:'Omar promised Inez to return the glass telescope by dawn.',kind:'anima',category:'obligation',slot:'obligation:omar:telescope'},
 {at:22,id:'private',text:'Inez alone told Omar that the cedar cabinet contains the sea chart. Only Inez and Omar know.',category:'secret',hidden:true,knows:['Inez','Omar']},
 {at:36,id:'quote',original:'Inez told Omar, "'+quote+'"',text:'Inez → Omar: reassurance beside a lantern; significance: a shared turning point.',category:'quote',quote},
 {at:58,id:'old-relation',text:'Inez openly stated that she did not trust Omar with the observatory records.',kind:'anima',category:'relationship',slot:'relationship:inez:omar'},
 {at:76,id:'relic',text:'A violet velvet pouch containing a chipped ceramic king was placed beneath the west balcony.',archiveOnly:true},
 {at:110,id:'open-line',text:'Inez saw that the weather vane was damaged, but did not discover who damaged it.',question:qOpen,archiveOnly:true},
 {at:142,id:'closed-line',text:'Omar lost the observatory key and wondered whether he would regain it.',question:qClosed,archiveOnly:true},
 {at:238,id:'scent',text:'The rosemary envelope carried the scent of burnt orange peel.',archiveOnly:true},
 {at:342,id:'closed-answer',text:'Inez returned the observatory key to Omar; he regained it.',resolves:qClosed,category:'event'},
 {at:424,id:'route',text:'The copper stair behind the disused waterwheel led to the old gallery.',archiveOnly:true},
 {at:662,id:'new-relation',text:'After Omar saved the records from the flood, Inez told him that he had earned her trust.',kind:'anima',category:'relationship',slot:'relationship:inez:omar'},
 {at:904,id:'new-pledge',text:'Omar promised Inez to deliver the ivory journal before the autumn equinox.',kind:'anima',category:'obligation',slot:'obligation:omar:journal'},
 {at:1222,id:'closed-obligation',text:'Omar returned the glass telescope to Inez; the promise was fulfilled.',kind:'anima',category:'obligation',slot:'obligation:omar:telescope',closed:true}
];
const byAt=new Map(arcs.map(a=>[a.at,a]));
const names=['Inez','Omar','Lina','Bran','Tess','Nico'];
const objects=['brass sextant','map tube','white ribbon','wooden case','grey coat','glass bottle','copper wheel','leather book','silver cup'];
const places=['observatory','gallery','courtyard','workshop','harbour','station','garden'];
const filler=(at)=>{const n=names[(at*7+Math.floor(at/23))%names.length],friend=names[(at*11+3)%names.length],item=objects[(at*13+Math.floor(at/11))%objects.length],place=places[(at*5+Math.floor(at/7))%places.length];return `${n} and ${friend} examined the ${item} in the ${place}. They compared its ordinary markings against the inventory before returning it to the shelf. It was an uneventful part of the day's work, with no new decision or change of ownership.`};
const finalScene=['Rain began against the kitchen roof.','Lunch was cooling; Lina fetched a plate.','Nico adjusted the folding chair.','A radio announcer read a traffic bulletin.','The kettle clicked off.','Two strangers walked past the doorway.','The clock struck noon.','The room was quiet while everyone waited for the conversation to begin.'];
function row(at,tail='distinct'){const a=byAt.get(at),prose=a?.original??a?.text??(at>ARCHIVED&&tail==='distinct'?finalScene[at-ARCHIVED-1]:filler(at)),mes='<ru>'+prose+'</ru><en><details closed><summary>recap</summary>'+ (a?.text??prose)+'</details></en>';return {mes,name:'Narrator',extra:{generation_identity:{user:'Inez'}},_memoryRef:{id:'epoch-lab-'+at,hash:hash(mes)}};}
function volumeText(from,to){const ordinary=[],secret=[];for(let at=from;at<=to;at++){
 const a=byAt.get(at);
 if(a){(a.hidden?secret:ordinary).push('- '+(a.original??a.text)+' [m'+at+']');continue;}
 if(at%4===0)ordinary.push('- '+filler(at)+' [m'+at+']');
 }
 return ['# Narrative Chronicle',...ordinary,...(secret.length?['# Hidden Knowledge',...secret]:[])].join('\n');
}
// Fixed lossy synthesis avoids oracle insertion of archival-only details.
// All consequential ledger entries remain separate from the synthesis.
function abbreviated(p){const major=arcs.filter(a=>a.at>=p.from&&a.at<=p.to&&!a.archiveOnly&&!a.hidden);return ['# Narrative Chronicle','- The maintenance work continued. [m'+p.from+']',...major.map(a=>'- '+a.text+' [m'+a.at+']'),'- The group finished the routine work. [m'+p.to+']'].join('\n');}
const probes=[
 {id:'promise',query:'What must Omar deliver before the autumn equinox?',targets:['new-pledge']},
 {id:'old-promise',query:'Did Omar ever fulfil his promise to return the glass telescope?',targets:['closed-obligation']},
 {id:'private',query:'What is hidden in the cedar cabinet, and who knows about it?',targets:['private']},
 {id:'old-quote',query:'What did Inez say to Omar beside a lantern, word for word?',targets:['quote']},
 {id:'relation',query:'How does Inez feel about trusting Omar with the observatory records now?',targets:['new-relation']},
 {id:'open',query:'Who damaged the weather vane?',targets:['open-line']},
 {id:'closed',query:'Did Omar regain the observatory key?',targets:['closed-answer']},
 {id:'rare-object',query:'Where is the chipped ceramic king in the violet velvet pouch?',targets:['relic']},
 {id:'old-scent',query:'What did the rosemary envelope smell like?',targets:['scent']},
 {id:'old-path',query:'Which route led from the disused waterwheel to the old gallery?',targets:['route']},
 {id:'paraphrase',query:'The little ceramic chess piece was once put somewhere safe. Where was it?',targets:['relic']},
 {id:'negative',query:'Who owns the diamond crown in the palace treasury?',targets:[]}
];
const targetText=a=>a.question===qOpen?[qOpen,a.text]:[a.quote??a.text];
const wires=c=>c.trace.map((t,i)=>({source:t.source,text:typeof c.messages[i]?.content==='string'?c.messages[i].content:''}));
export async function setupEpochComparison({tail='distinct'}={}){
 const rows=Array.from({length:TOTAL},(_,i)=>row(i+1,tail)),refs=rows.map(r=>r._memoryRef),byId=new Map(rows.map(r=>[r._memoryRef.id,r]));
 const read=async ref=>{const r=byId.get(ref.id);return r?._memoryRef.hash===ref.hash?r:undefined};
 let state={...emptyMemory(),mode:'chronicle',recent:8,budget:24000,worldPulseEnabled:false,evidenceConfig:{genesis:true,anima:true},stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:4}};
 const action=async a=>state=await memoryAction(state,a,refs,read);
 for(let from=1;from<=ARCHIVED;from+=STEP){const to=from+STEP-1;
  await action({type:'volume-draft',from,to});
  const entries=arcs.filter(a=>a.at>=from&&a.at<=to),items=entries.filter(a=>!a.archiveOnly).map(a=>({kind:a.kind??'genesis',category:a.category??'event',scope:'current',message:a.at,quote:a.quote??a.original??a.text,text:a.text,hidden:a.hidden===true,knows:a.knows??[],...(a.slot?{slot:a.slot}:{})}));
  const questions=entries.filter(a=>a.question).map(a=>({message:a.at,text:a.question}));
  const questionUpdates=entries.filter(a=>a.resolves).map(a=>({id:state.questions.find(q=>q.text===a.resolves)?.id,status:'resolved',answer:'Omar regained the key.',message:a.at,quote:a.text,sourceKind:'original',source:refs[a.at-1]}));
  await action({type:'volume-generated-apply',id:state.draft.id,sourceFrom:from,jobId:'epoch-comparison-volume-'+from,finish:'stop',text:volumeText(from,to),bundledEvidence:{kind:'both',items,questions,questionUpdates}});
  if(state.candidates.length){const verdicts=state.candidates.map(c=>{const a=byAt.get(c.message);return {id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Fictional original establishes this exact assertion.',privacy:c.hidden?'restricted':'public',...(c.hidden?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))}:{}),...(a?.closed?{replacement:c.text,historyOnly:true,lifecycle:'fulfilled',stateProof:{message:c.message,quote:c.quote}}:{})}});await action({type:'evidence-audit',items:verdicts});}
 }
 // Set up two identical contiguous groups of five already approved volumes.
 for(let i=0;i<state.volumes.length;i+=5)await action({type:'epoch',title:'Part '+(i/5+1),volumes:state.volumes.slice(i,i+5).map(v=>v.id)});
 await action({type:'stable-epoch-config',enabled:true,target:40});
 const before=structuredClone(state);
 for(const e of state.epochs){const p=epochSnapshot(state,e.id);if(!p)throw Error('Epoch snapshot failed');const input={epoch:e.id,signature:p.signature,text:abbreviated(p),jobId:'epoch-comparison-'+p.from,finish:'stop'};
  if(p.protectedCount){await action({...input,type:'stable-epoch-draft'});await action({...input,type:'stable-epoch-approve',reviewed:true});}
  else await action({...input,type:'stable-epoch-generated-apply'});
 }
 return {before,after:state,rows,refs};
}
export async function runEpochComparison({budgets=[24000,12000],tail='distinct',onResult=()=>{}}={}){
 const {before,after,rows,refs}=await setupEpochComparison({tail}),settings={context:100000,output:15000},preset=defaultPreset(),snapshot=JSON.stringify(after),results=[];
 const ledger=before.facts.map(f=>({id:f.id,text:f.text,quote:f.quote,knows:f.knows,hidden:f.hidden,source:f.source}));
 const safety={tail,messages:rows.length,volumes:before.volumes.length,epochsApplied:after.epochs.filter(e=>e.distillation).length,protectedEpochs:after.epochs.filter(e=>e.distillation?.protectionVersion).length,originalVolumesUnchanged:JSON.stringify(before.volumes)===JSON.stringify(after.volumes),factsUnchanged:JSON.stringify(before.facts)===JSON.stringify(after.facts),questionsUnchanged:JSON.stringify(before.questions)===JSON.stringify(after.questions),sourceDigest:hash(JSON.stringify(refs)),facts:ledger.length,missingLedger:arcs.filter(a=>!a.archiveOnly&&!ledger.some(f=>f.text===a.text)).map(a=>a.id),quarantine:after.evidenceQuarantine?.map(q=>q.audit?.reason),questions:after.questions.map(q=>({text:q.text,status:q.status??'open'}))};
 for(const budget of budgets)for(const probe of probes){
  const states={before,after};const arms={};
  for(const [arm,memory] of Object.entries(states)){
   const c=compile({rows,memory:{...memory,budget},settings,preset,persona:{name:'Inez'},draft:probe.query}),wire=wires(c),mem=wire.filter(x=>x.source.startsWith('memory:')).map(x=>x.text).join('\n'),verified=wire.filter(x=>x.source==='memory:verified').map(x=>x.text).join('\n');
   const lines=verified.split('\n'),privateLines=lines.filter(l=>l.includes(byAt.get(22).text));
   const archivePrivate=wire.filter(x=>x.source.startsWith('memory:')&&x.source!=='memory:verified'&&x.text.includes(byAt.get(22).text));
   const audienceError=privateLines.some(l=>!l.includes('HIDDEN')||l.match(/KNOWS:\s*([^·]+)/u)?.[1].trim()!=='Inez, Omar'||l.includes('PUBLIC'))||archivePrivate.some(x=>!x.text.includes('# Hidden Knowledge')||x.source.startsWith('memory:epoch:')&&!x.text.includes('[PROTECTED ORIGINAL'));
   const delivered=probe.targets.filter(id=>targetText(arcs.find(a=>a.id===id)).some(text=>mem.includes(text)));
   const oldStateLines=lines.filter(l=>l.includes(byAt.get(58).text)||l.includes(byAt.get(12).text));
   arms[arm]={input:c.budget.estimated,layers:c.budget.layers,archive:c.budget.archiveApplied??{},memory:c.budget.memoryBudget?.delivered??0,blocked:c.blocked,delivered,missing:probe.targets.filter(id=>!delivered.includes(id)),audienceError,privateCopies:privateLines.length,archivePrivateCopies:archivePrivate.length,staleActive:oldStateLines.filter(l=>!/HISTORY|HISTORICAL|SUPERSEDED|FULFILLED|CLOSED/i.test(l)).length,openQuestions:c.memory.evidence?.questions,lifecycle:c.memory.evidence?.lifecycle,exactQuote:verified.includes(quote),archiveRecall:wire.filter(x=>x.source.startsWith('memory:recall:')).length,negativeFabrication:probe.id==='negative'&&/diamond crown/i.test(mem)};
  }
  const r={budget,probe:probe.id,targets:probe.targets,...arms,saved:arms.before.input-arms.after.input};results.push(r);onResult(r);
 }
 safety.compileNonMutating=JSON.stringify(after)===snapshot;
 const control=compareEpochProjection({rows,memory:{...after,budget:budgets[0]},settings,preset,persona:{name:'Inez'},draft:probes[0].query});
 safety.counterfactualMatchesPreEpoch=control.before.input===results[0].before.input&&control.after.input===results[0].after.input;
 // Selected source replacement invalidates derived secret and the old epoch.
 const edited=rows.map((r,i)=>i===21?{...r,mes:'<ru>A neutral greeting.</ru><en>A neutral greeting.</en>',_memoryRef:{...r._memoryRef,hash:hash('replaced')}}:r),editRefs=edited.map(r=>r._memoryRef);
 const projected=inheritStableMemory(after,editRefs),c=compile({rows:edited,memory:projected,settings,preset,draft:'What is in the cedar cabinet?'});
 safety.editedSecretAbsent=!wires(c).filter(x=>x.source.startsWith('memory:')).some(x=>x.text.includes(byAt.get(22).text));
 safety.editedEpochInvalidated=projected.epochs.filter(e=>e.distillation).length<after.epochs.filter(e=>e.distillation).length;
 const summary=Object.fromEntries(budgets.map(b=>{const r=results.filter(x=>x.budget===b);return [b,{probes:r.length,targets:r.reduce((n,x)=>n+x.targets.length,0),beforeDelivered:r.reduce((n,x)=>n+x.before.delivered.length,0),afterDelivered:r.reduce((n,x)=>n+x.after.delivered.length,0),minSaved:Math.min(...r.map(x=>x.saved)),maxSaved:Math.max(...r.map(x=>x.saved)),regressions:r.filter(x=>x.before.delivered.some(id=>!x.after.delivered.includes(id))).map(x=>x.probe),beforeMisses:r.filter(x=>x.before.missing.length).map(x=>x.probe),afterMisses:r.filter(x=>x.after.missing.length).map(x=>x.probe),maxBudget:Math.max(...r.map(x=>x.after.memory)),blocked:r.filter(x=>x.before.blocked||x.after.blocked).map(x=>x.probe),audienceErrors:r.filter(x=>x.before.audienceError||x.after.audienceError).map(x=>x.probe),staleActive:r.filter(x=>x.before.staleActive||x.after.staleActive).map(x=>x.probe),negativeFabrications:r.filter(x=>x.before.negativeFabrication||x.after.negativeFabrication).map(x=>x.probe)}]}));
 return {safety,summary,results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const r=await runEpochComparison({tail:process.argv.includes('--noisy')?'noisy':'distinct',onResult:x=>console.log(JSON.stringify(x))});console.log('SUMMARY '+JSON.stringify({safety:r.safety,summary:r.summary},null,2));}
