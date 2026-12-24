// Opt-in deterministic continuous-story laboratory. No provider endpoints,
// credentials, or user data are read. The authored "provider" replies are
// deliberately fixed fixture responses, not a claim about LLM quality.
// Usage: node scripts/continuity-20k-lab.mjs [even message count, default 20000] [--disk]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {emptyMemory,memoryAction,tickChronicle} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
const args=process.argv.slice(2),disk=args.includes('--disk'),count=Number(args.find(a=>a!=='--disk')??20000);
assert(Number.isSafeInteger(count)&&count>=2000&&count<=20000&&count%2===0,'Use an even count between 2000 and 20000');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const elapsed=t=>Math.round(performance.now()-t);
const step=200,recent=16,budget=24000;
const cap=(at)=>Math.floor(count*at/2)*2;
const branchBegin=cap(.30),branchEnd=cap(.40),branchClue=branchBegin+2;
const publicAt=20,swipeAt=cap(.08),middleAt=cap(.47),lateAt=cap(.82);
const actors=['Ada','Rowan','Iris','Bea','Mira','Noah','Cora','Jules'];
const places=['archive','harbor','greenhouse','observatory','tower','garden','station','workshop'];
const actions=[
 ['They shared tea and sorted receipts before leaving.','Tea and receipts occupied the visit.'],
 ['Wind scattered the notes and they carefully collected each one.','The scattered notes were recovered.'],
 ['They read aloud the notice and agreed to wait until morning.','A notice was read and the discussion paused.'],
 ['They traded a wry remark, then returned a borrowed chair.','They exchanged a joke and returned furniture.'],
 ['They checked the clock, found no fault, and moved to the next room.','A clock was checked without finding a fault.'],
 ['They followed a mistaken path before finding the open gate.','A mistaken route led back to the gate.']
];
const ancient={id:'ancient',at:publicAt,text:'Ada repaired the cracked mahogany violin beside the western pier.',query:'cracked mahogany violin western pier',ru:'Что случилось с треснувшей скрипкой из красного дерева у западного причала?'};
const secrets=[
 {id:'swipe_signal',at:swipeAt,owner:'Ada',other:'Rowan',text:'The sapphire compass reveals the lighthouse code.',query:'sapphire compass lighthouse code',ru:'Сапфировый компас и код маяка'},
 {id:'middle_signal',at:middleAt,owner:'Iris',other:'Mira',text:'The amber key opens the glass cabinet.',query:'amber key glass cabinet',ru:'Янтарный ключ от стеклянного шкафа'},
 {id:'late_signal',at:lateAt,owner:'Cora',other:'Noah',text:'The silver portrait conceals a signature.',query:'silver portrait signature',ru:'Серебряный портрет скрывает подпись'}
];
const atSecret=new Map(secrets.map(s=>[s.at,s]));
const hiddenLine=(p,at,knows)=>'- HIDDEN [m'+at+'] [KNOWS: '+JSON.stringify(knows)+']: '+p;
const envelope=(prose,recap,ops=[])=>'<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
const bind=(id,row)=>({...row,_memoryRef:{id,hash:hash(row)}});
const events=new Map();
function selectedRow(at){
 if(at%2===1)return bind('turn-'+at,{name:'Player',is_user:true,mes:['What did you notice?','Let us continue our work.','Was anything changed?','Should we wait here?'][((at-1)/2)%4]});
 const i=at/2,a=actors[(i*7+Math.floor(i/19))%8],b=actors[(i*3+2)%8],place=places[(i*5+Math.floor(i/13))%8],action=actions[(i*7+Math.floor(i/17))%actions.length];
 let prose=a+' and '+b+' met at the '+place+'. '+action[0],recap=action[1],ops=[],items=[],lines=[];
 if(at===2){
  const text='Ada must return the original glass lantern by Monday morning.';
  prose+=' '+text;recap+=' '+text;
  ops.push({op:'ADD',id:'lantern_duty',kind:'task',text,scope:'HIDDEN',known:['Ada'],due:{date:'2030-05-06',time:'09:00'}});
 }
 if(at===branchBegin){prose+=' A separate alternate timeline begins.';recap+=' An alternate timeline began.';ops.push({op:'BRANCH',id:'mirror-timeline'})}
 else if(at===branchEnd){prose+=' The original timeline resumes.';recap+=' Main timeline resumed.';ops.push({op:'BRANCH',id:'main'})}
 else if(at===branchClue){
  const text='Only Rowan knows the mirror-timeline crystal door sequence.';
  prose+=' '+text;recap+=' Rowan discovered a clue in the alternate timeline.';
  ops.push({op:'ADD',id:'alternate_crystal',kind:'knowledge',text,scope:'HIDDEN',known:['Rowan']});
 }else if(i%12===0){
  const text=a+' recorded catalog number '+i+' in the station equipment ledger, including its inventory details and dated shipping references.';
  prose+=' '+text;recap+=' An inventory detail was noted.';
  ops.push({op:'ADD',id:'ledger_'+i,kind:'knowledge',text,scope:i%24===0?'HIDDEN':'KNOWN',known:[a]});
 }
 // One reviewed public event per volume, plus crafted older recall probes.
 const publicText=at===publicAt?ancient.text:at%step===20?'The harbor committee issued route chart '+Math.floor(at/step)+' with an updated departure platform.':null;
 if(publicText){
  prose+=' '+publicText;recap+=' '+publicText;lines.push('- '+publicText+' [m'+at+']');
  items.push({kind:'genesis',category:'event',scope:'current',message:at,quote:publicText,text:publicText,hidden:false,knows:[]});
 }
 if(atSecret.has(at)){
  const s=atSecret.get(at),quote=s.owner+' told '+s.other+' privately: '+s.text+' Only '+s.owner+' and '+s.other+' knew this.';
  prose+=' '+quote;recap+=' A private conversation took place.';
  ops.push({op:'ADD',id:s.id,kind:'knowledge',text:s.text,scope:'HIDDEN',known:[s.owner,s.other]});
  items.push({kind:'genesis',category:'secret',scope:'current',message:at,quote,text:s.text,hidden:true,knows:[s.owner,s.other]});
 }
 if(items.length)events.set(at,{items,lines});
 const mes=envelope(prose,recap,ops),row={name:'Narrator',is_user:false,mes,extra:{generation_identity:{user:'Player'}}};
 if(at===swipeAt){
  const bad=envelope('UNSELECTED_VARIANT_ZEBRA: Rowan invented a nonexistent copper badge.','A discarded alternative.',[{op:'ADD',id:'unselected_badge',kind:'knowledge',text:'An imaginary copper badge exists.',scope:'HIDDEN',known:['Rowan']}]);
  row.swipes=[bad,mes];row.swipe_id=1;
 }
 return bind('turn-'+at,row);
}
function scriptedVolume(from,to,selectedEvents=events){
 const list=[...selectedEvents].filter(([n])=>n>=from&&n<=to).sort((a,b)=>a[0]-b[0]);
 const items=list.flatMap(([,x])=>x.items);
 const text=['# Narrative Chronicle','- The travelers progressed through ordinary meetings and repairs. [m'+from+']',...list.flatMap(([,x])=>x.lines),'- The chapter reached its next waypoint. [m'+to+']',...(items.some(x=>x.hidden)?['# Hidden Knowledge',...items.filter(x=>x.hidden).map(x=>hiddenLine(x.text,x.message,x.knows))]:[])].join('\n');
 // A matching source quote is not proof of an invented conclusion; the
 // independent scripted reviewer explicitly rejects this negative candidate.
 if(from===1&&selectedEvents===events)items.push({kind:'genesis',category:'event',scope:'current',message:publicAt,quote:ancient.text,text:'Ada owned a nonexistent diamond crown.',hidden:false,knows:[]});
 return {text,items,questions:[],kind:'both'};
}
function scriptedAudit(c){
 const d={id:c.id,fingerprint:auditFingerprint(c),decision:c.text.includes('nonexistent diamond crown')?'reject':'approve',reason:'Independent deterministic review of synthetic original source',privacy:c.hidden?'restricted':'public'};
 if(c.hidden)Object.assign(d,{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.quote}))});
 return d;
}
function decodePulse(text){
 let fields=[],active=[];
 for(const l of (text??'').split('\n')){
  if(l.startsWith('Historical / other-branch HIDDEN evidence')||l.startsWith('Chapter review candidates')||l.startsWith('WORLD PULSE requests'))break;
  if(l.startsWith('FIELDS '))fields=JSON.parse(l.slice(7));else if(l.startsWith('{"id"'))active.push(JSON.parse(l));else if(l.startsWith('["')&&fields.length)active.push(Object.fromEntries(JSON.parse(l).map((v,i)=>[fields[i],v])));
 }
 return active;
}
function wire(c,source){
 return c.trace.map((t,i)=>t.source===source?c.messages[i]?.content:'').filter(x=>typeof x==='string').join('\n');
}
function report(c,t,meta={}){
 const active=decodePulse(wire(c,'memory:world-pulse')),truth=meta.target?active.find(r=>r.id===meta.target.id):null;
 return {ms:elapsed(t),blocked:c.blocked,covered:c.memory.covered,skipped:c.memory.skipped,estimated:c.budget.estimated,available:c.budget.available,method:c.budget.method,delivered:c.budget.memoryBudget?.delivered,layers:c.budget.layers,branch:c.memory.worldPulse?.branch,activeProjected:active.length,activeReplay:c.memory.worldPulse?.active,deferred:c.memory.worldPulse?.coldHand??null,...(meta.target?{pulseRecall:!!truth,correctAudience:truth?JSON.stringify(truth.known)===JSON.stringify([meta.target.owner,meta.target.other]):null}:{}),...(c.blocked?{warnings:c.warnings.slice(-5)}:{})};
}
const rows=[],refs=[],byId=new Map(),storageRoot=mkdtempSync(join(tmpdir(),'starlight-20k-'));
const storage={root:storageRoot,story:'f'.repeat(32)};
let s={...emptyMemory(),mode:'chronicle',budget,recent,worldPulseEnabled:true,evidenceConfig:{genesis:true,anima:true},stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:4}};
const preset=defaultPreset();preset.prompts[0].content+='\n'+('Maintain neutral narrative continuity and preserve source-bound chronology. '.repeat(420));
const settings={context:100000,output:15000,recapOnly:true,recapDepth:4};
const buildStart=performance.now(),checkpoints=[],probes=[],failures=[];
let drafts=0,audits=0,maxVolumeMs=0,diskStore=null,diskStory=null,diskRows=null,diskImportMs=null;
const loadDisk=async revision=>{const result=[];for await(const r of diskStore.contextRows(diskStory.id,revision))result.push(r);return result};
const read=async r=>byId.get(r.id),act=async action=>s=await memoryAction(s,action,refs,read);
const compileAt=(query,memory=s,visible=rows)=>{const t=performance.now(),c=compile({rows:visible,memory,preset,settings,draft:query,persona:{name:'Player'},astral:storage});return {c,t}};
const hard=(condition,label)=>{if(!condition)failures.push(label)};
async function applyDraft(selectedEvents=events){
 const t=performance.now(),{from,to,id}=s.draft,reply=scriptedVolume(from,to,selectedEvents);
 await act({type:'volume-generated-apply',id,jobId:'continuity-'+from,finish:'stop',text:reply.text,bundledEvidence:{kind:reply.kind,items:reply.items,questions:reply.questions}});
 drafts++;
 assert.equal(s.volumes.at(-1).from,from);assert.equal(s.volumes.at(-1).to,to);
 if(s.candidates.length){await act({type:'evidence-audit',items:s.candidates.map(scriptedAudit)});audits++}
 assert.equal(s.candidates.length,0);
 maxVolumeMs=Math.max(maxVolumeMs,elapsed(t));
}
try{
 // Optional full-size real JSONL source import and revisioned edits. The
 // planner is still fed growing prefixes only, not future stored turns.
 if(disk){
  const t=performance.now(),root=join(storageRoot,'source-storage'),library=createLibrary(root);
  diskStore=createNarrative(root,library);
  function* jsonl(){for(let at=1;at<=count;at++){const {_memoryRef,...body}=selectedRow(at);yield JSON.stringify(body)+'\n'}}
  const {entry}=await library.importStream(Readable.from(jsonl()),'Synthetic laboratory.jsonl');
  diskStory=await diskStore.create({source:entry.id,title:'Synthetic continuous laboratory'});
  assert.equal(diskStory.messages,count);
  diskRows=await loadDisk(diskStory.revision);assert.equal(diskRows.length,count);
  assert.equal(diskRows[swipeAt-1].swipe_id,1);assert.equal(diskRows[swipeAt-1].mes,diskRows[swipeAt-1].swipes[1]);
  diskImportMs=elapsed(t);console.log('DISK_IMPORT '+JSON.stringify({messages:count,ms:diskImportMs,bytes:entry.bytes}));
 }
 await act({type:'chronicle-config',autoPrepare:true,recapsPerVolume:step/2,autoEpoch:false,volumesPerEpoch:5,reservePercent:5});
 const checkpointAt=new Set([cap(.20),Math.min(branchBegin+step,cap(.35)),branchEnd+step,cap(.60),cap(.80),count]);
 // Only newly arrived source rows are visible to the archive planner. Every
 // completed volume goes through actual draft, source validation and apply.
 for(let at=1;at<=count;at++){
  const r=diskRows?diskRows[at-1]:selectedRow(at);rows.push(r);refs.push(r._memoryRef);byId.set(r._memoryRef.id,r);
  if(at>=step+recent&&(at-recent)%step===0){
   s=await tickChronicle(s,refs,read);assert(s.draft?.automatic,s.chronicleStatus?.state);
   assert.equal(s.draft.to,at-recent);assert.equal(s.draft.from,at-recent-step+1);
   await applyDraft();
  }
  if(checkpointAt.has(at)){
   const branch=at>=branchBegin&&at<branchEnd?'mirror-timeline':'main',q=branch==='mirror-timeline'?'mirror-timeline crystal door sequence':'Ada sapphire compass lighthouse code';
   const replay=replayAnima(rows),{c,t}=compileAt(q),metric=report(c,t);
   hard(replay.errors.length===0,'journal errors at '+at);
   hard(replay.branch===branch,'wrong branch at '+at);
   hard(metric.branch===branch,'compiled branch wrong at '+at);
   hard(!c.blocked&&metric.delivered<=budget&&metric.estimated<=metric.available,'budget blocked/overflow at '+at);
   const active=decodePulse(wire(c,'memory:world-pulse'));
   hard(active.length<=replay.active.length,'projected active count exceeds replay at '+at);
   if(branch==='mirror-timeline'){
    hard(!active.some(x=>x.id==='lantern_duty'||x.id==='swipe_signal'),'main active leak in mirror branch');
    hard(active.some(x=>x.id==='alternate_crystal'),'missing branch clue');
   }else{
    hard(active.some(x=>x.id==='lantern_duty'&&x.status==='active'),'main duty missing at '+at);
    hard(!active.some(x=>x.id==='alternate_crystal'),'alternate active leak in main branch');
   }
   checkpoints.push({at,...metric,journalErrors:replay.errors.length});
   console.log('CHECKPOINT '+JSON.stringify(checkpoints.at(-1)));
  }
 }
 assert.equal(rows.length,count);
 assert.equal(s.volumes.length,Math.floor((count-recent)/step));
 assert.equal(drafts,s.volumes.length);
 assert.equal(audits,drafts);
 assert(!s.facts.some(f=>f.text.includes('nonexistent diamond crown')));
 for(const p of [ancient,...secrets])assert(s.facts.some(f=>f.message===p.at&&f.text===p.text));
 const replay=replayAnima(rows);assert.equal(replay.branch,'main');assert.equal(replay.errors.length,0);
 assert(replay.branches.get('mirror-timeline').rows.has('alternate_crystal'));
 const constructionMs=elapsed(buildStart),before=hash({s,rows});
 for(const target of [ancient,...secrets])for(const mode of ['exact','bilingual']){
  const {c,t}=compileAt(mode==='exact'?target.query:target.ru);
  const delivered=c.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
  const memoryOnly=c.trace.map((x,i)=>x.source.startsWith('memory:')?c.messages[i]?.content:'').filter(x=>typeof x==='string').join('\n');
  const metric={target:target.id,mode,ageMessages:count-target.at,...report(c,t,{target:target.owner?target:null}),exactRecall:delivered.includes(target.text),memoryRecall:memoryOnly.includes(target.text)};
  hard(!c.blocked&&metric.delivered<=budget&&metric.estimated<=metric.available,'budget issue on '+target.id+'/'+mode);
  hard(!delivered.includes('UNSELECTED_VARIANT_ZEBRA')&&!delivered.includes('nonexistent diamond crown'),'discarded/rejected content leaked');
  if(metric.correctAudience!==undefined&&metric.correctAudience!==null)hard(metric.correctAudience,'incorrect private audience '+target.id+'/'+mode);
  probes.push(metric);console.log('PROBE '+JSON.stringify(metric));
 }
 assert.equal(hash({s,rows}),before,'compilation mutated original sources');
 // Exercise historical selection and edit invalidation on isolated snapshots.
 const saved=rows[swipeAt-1],{_memoryRef,...base}=saved;
 const switched=bind(_memoryRef.id,{...base,mes:base.swipes[0],swipe_id:0});
 let switchedRows=rows.slice();switchedRows[swipeAt-1]=switched;
 if(disk){
  diskStory=await diskStore.mutate(diskStory.id,{revision:diskStory.revision,op:'select',message:_memoryRef.id,variant:0});
  switchedRows=await loadDisk(diskStory.revision);
  assert.equal(switchedRows[swipeAt-1].mes,base.swipes[0]);
  diskStory=await diskStore.mutate(diskStory.id,{revision:diskStory.revision,op:'undo'});
  const restored=await loadDisk(diskStory.revision);
  assert.deepEqual(restored.map(r=>r._memoryRef),refs,'undo did not restore selected source identities');
 }
 const alternateReplay=replayAnima(switchedRows);
 hard(!alternateReplay.active.some(r=>r.id==='swipe_signal')&&alternateReplay.active.some(r=>r.id==='unselected_badge'),'selected historical swipe replay wrong');
 const switchProjection=compileAt(secrets[0].query,s,switchedRows).c;
 hard(switchProjection.blocked&&switchProjection.memory.skipped>0,'stale historical swipe not blocked');
 hard(!wire(switchProjection,'memory:verified').includes(secrets[0].text),'stale swipe reviewed fact leaked');
 const mismatchRows=rows.slice();mismatchRows[swipeAt-1]={...saved,swipe_id:0};
 hard(!replayAnima(mismatchRows).active.some(r=>r.id==='swipe_signal'||r.id==='unselected_badge'),'mismatched swipe treated as evidence');
 const editIndex=publicAt-1,old=rows[editIndex],edit={id:ancient.id,at:publicAt,text:'Ada repaired the cracked maple violin beside the western pier.'};
 const {_memoryRef:editRef,...oldBody}=old;
 const edited=bind(editRef.id,{...oldBody,mes:oldBody.mes.replaceAll(ancient.text,edit.text)});
 let editedRows=rows.slice();editedRows[editIndex]=edited;
 if(disk){
  diskStory=await diskStore.mutate(diskStory.id,{revision:diskStory.revision,op:'edit',message:editRef.id,text:edited.mes});
  editedRows=await loadDisk(diskStory.revision);
  assert.equal(editedRows[editIndex].mes,edited.mes);
 }
 const stale=compileAt(ancient.query,s,editedRows).c;
 hard(stale.blocked&&stale.memory.skipped>0,'old edit not detected');
 hard(!wire(stale,'memory:verified').includes(ancient.text),'stale edited fact leaked');
 const chapter=s.volumes.find(v=>v.from<=publicAt&&v.to>=publicAt);
 const repairedRefs=editedRows.map(r=>r._memoryRef),repairMap=new Map(editedRows.map(r=>[r._memoryRef.id,r])),repairRead=async r=>repairMap.get(r.id);
 let repaired=await memoryAction(s,{type:'volume-remove',id:chapter.id,resetEvidence:true},repairedRefs,repairRead);
 repaired=await memoryAction(repaired,{type:'volume-draft',from:chapter.from,to:chapter.to,title:'Rebuilt chapter after edit'},repairedRefs,repairRead);
 const repairedEvents=new Map(events);repairedEvents.set(publicAt,{lines:['- '+edit.text+' [m'+publicAt+']'],items:[{kind:'genesis',category:'event',scope:'current',message:publicAt,text:edit.text,quote:edit.text,hidden:false,knows:[]}]});
 const reply=scriptedVolume(chapter.from,chapter.to,repairedEvents);
 repaired=await memoryAction(repaired,{type:'volume-generated-apply',id:repaired.draft.id,jobId:'repair-old-source',finish:'stop',text:reply.text,bundledEvidence:{kind:reply.kind,items:reply.items,questions:reply.questions}},repairedRefs,repairRead);
 repaired=await memoryAction(repaired,{type:'evidence-audit',items:repaired.candidates.map(scriptedAudit)},repairedRefs,repairRead);
 const rebuilt=compileAt('cracked maple violin western pier',repaired,editedRows).c;
 const rebuiltWire=rebuilt.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
 hard(!rebuilt.blocked&&rebuilt.memory.skipped===0,'rebuild of stale volume failed');
 hard(rebuiltWire.includes(edit.text)&&!rebuiltWire.includes(ancient.text),'edited original not exclusively recalled');
 assert.equal(hash({s,rows}),before,'snapshot tests mutated base');
 const summary={mode:'scripted original evidence and independent review; no model calls; estimates, not API usage',messages:rows.length,volumes:s.volumes.length,audits,facts:s.facts.length,constructionMs,maxVolumeMs,rssMiB:Math.round(process.memoryUsage().rss/1048576),peakRssMiB:Math.round(process.resourceUsage().maxRSS/1024),diskStore:disk?{importMs:diskImportMs,realSelectionEditUndo:true}:null,activeReplay:replay.active.length,branches:[...replay.branches.keys()],journalErrors:replay.errors.length,checkpoints:checkpoints.length,recall:{total:probes.length,exact:probes.filter(p=>p.exactRecall).length,memoryOnly:probes.filter(p=>p.memoryRecall).length,privatePulse:probes.filter(p=>p.pulseRecall).length},mutations:{selectedHistoricalSwipeBlocked:switchProjection.blocked,oldEditBlocked:stale.blocked,rebuildBlocked:rebuilt.blocked,editedRecall:rebuiltWire.includes(edit.text),baseUnchanged:true},hardFailures:failures};
 console.log('SUMMARY '+JSON.stringify(summary));
 if(failures.length)process.exitCode=1;
}finally{rmSync(storageRoot,{recursive:true,force:true})}
