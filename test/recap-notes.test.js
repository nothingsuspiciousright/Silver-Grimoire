import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createChronicleService} from '../lib/chronicle-service.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {readPsycheAnnotations} from '../lib/psyche-recap.js';
import {psycheCitation} from '../lib/psyche-mirror.js';
import {inspectRecaps} from '../lib/recap-diagnostics.js';
import {collectEchoCandidates} from '../lib/echoes.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {recapEnvelope,recapSource,emptyMemory} from '../lib/memory-core.js';
import {buildAuxiliaryInput} from '../lib/memory-auxiliary.js';
import {splitMessage,streamProjection,cleanCopy} from '../public/manuscript-core.js';
import {storyText} from '../public/reader-core.js';

const quote='Берегите⠀его.';
const prose='<ru>Капитан оставил один конверт. «'+quote+'»</ru>';
const pose='[CURRENT POSES AND PHYSICAL CONTACT]У стола.[/CURRENT POSES AND PHYSICAL CONTACT]';
const hidden='HIDDEN [BELIEF | owner: Captain | known: none]: Captain suspected the seal was forged.';
const interior='INTERIOR [PRIVATE | owner: Captain | known: Captain]: Captain decided to guard the letter.';
const thread='UNRESOLVED [subject: seal | thread: stamp]: Who stamped the letter?';
const marker=(source='self',words=quote)=>'ECHO '+JSON.stringify({source,quote:words,speaker:'Captain',addressee:'Visitor',context:'Grotto',significance:'Warning',scope:'current',hidden:true,knows:['Captain','Visitor']});
const notes=[hidden,interior,thread,marker()].join('\n');
const block=(body=notes)=>'<!--SC_MEMORY\n'+body+'\n-->';
const delta='<!--SC_WORLD_DELTA [{"op":"ADD","id":"letter","kind":"item","text":"Envelope on table","scope":"KNOWN","known":["Captain"]}]-->';
const text='The captain left one envelope. Echo returned from the sea.';
const fold=body=>'<en><details closed><summary>recap</summary>\n'+body+'\n</details></en>';
const raw=prose+pose+block()+delta+'\n'+fold(text);
const row=(mes=raw,id='a',is_user=false)=>({mes,is_user,name:is_user?'Visitor':'Captain',_memoryRef:{id,hash:'hash-'+id}});
const state=()=>({...emptyMemory(),mode:'chronicle',recent:1,budget:20000});
const read=r=>readPsycheAnnotations(r,recapEnvelope(r.mes));
const echoes=r=>collectEchoCandidates([{row:r,message:1}]);
const turn=(r,depth=3,extra={})=>compile({rows:[r,...Array.from({length:depth},(_,i)=>row('Next '+i,'n'+i,i%2===0))],
 preset:defaultPreset(),settings:{recapDepth:depth,recapOnly:true,context:100000,output:8000},memory:state(),draft:'.',...extra});

test('the reader shows only literary prose in the fold, including old and styled recaps',()=>{
 for(const mes of [raw,prose+pose+fold(text+'\n'+notes),prose+pose+fold(notes+'\n'+text).replaceAll(' ','⠀').replace('details⠀closed','details closed')]){
  const parts=splitMessage(mes).parts;
  assert.deepEqual(parts.map(p=>p.kind),['prose','stat','recap']);
  assert.equal(parts.at(-1).text,text);
  assert.doesNotMatch(JSON.stringify(parts),/SC_MEMORY|WORLD_DELTA|forged|ECHO|UNRESOLVED|guard/);
  assert.equal(storyText(mes,'raw'),mes);
  assert.doesNotMatch(cleanCopy(mes),/SC_MEMORY|WORLD_DELTA|forged|ECHO|UNRESOLVED|guard/);
 }
 const rich=prose+fold(hidden+'\n'+text+'\n'+marker()).replace('details closed','details class="story"').replace('summary>\n','summary>').replace('\n</details>','</details>');
 const visible=splitMessage(rich,0,false,true).parts.at(-1).text;
 assert.match(visible,/class="story"/);
 assert.ok(visible.includes(text));
 assert.doesNotMatch(visible,/forged|ECHO/);
 assert.equal(splitMessage('<ru>'+hidden+'</ru>').parts[0].text,hidden);
 assert.equal(splitMessage(prose+fold(notes)).parts.length,1);
});

test('no technical comment appears mid-stream or in an interrupted answer',()=>{
 const head=prose+pose;
 for(let i=head.length;i<=raw.length;i++){
  const preview=streamProjection(raw.slice(0,i));
  assert.doesNotMatch(preview,/<!--|SC_MEM|SC_WORLD|forged|BELIEF|UNRESOLVED|ECHO|Envelope on table/);
  assert.ok(preview.startsWith(head));
 }
 const interrupted=prose+block().slice(0,-3);
 assert.equal(streamProjection(interrupted),prose);
 assert.equal(read(row(interrupted)).records.length,0);
 assert.equal(echoes(row(interrupted)).length,0);
 assert.equal(recapSource(row(interrupted)).text,prose);
});

test('Psyche, Lacuna, ECHO and World Pulse coexist independently with the final literary recap',async()=>{
 const r=row(),before=structuredClone(r);
 assert.equal(recapEnvelope(r.mes).text,text);
 assert.deepEqual(recapSource(r),{text,fallback:false});
 assert.deepEqual(read(r).records.map(a=>a.kind),['belief','private','unresolved']);
 assert.equal(read(r).records[0].readerVisibility,'withheld');
 assert.equal(read(r).records[0].quote,hidden);
 assert.equal(read(r).records[2].threadKey,'stamp');
 assert.deepEqual(psycheCitation(r,hidden).kinds,['belief']);
 assert.equal(echoes(r)[0].quote,quote);
 assert.equal(echoes(r)[0].hidden,true);
 const pulse=replayAnima([r]);
 assert.equal(pulse.applied,1);
 assert.equal(pulse.errors.length,0);
 const info=await inspectRecaps(state(),[r],1);
 assert.deepEqual([info.psyche,info.echoes,info.recent,info.missing],[3,1,1,0]);
 assert.doesNotMatch(JSON.stringify(info),/forged|Captain|Берегите/);
 const both=row(prose+block()+fold(text+'\n'+notes));
 assert.equal(read(both).records.length,3);
 assert.equal(echoes(both).length,1);
 assert.deepEqual(r,before);
});

test('shortened history retains the private notes on the chosen swipe and the updated generation rules',()=>{
 for(const depth of [3,4]){
  const request=turn(row(),depth);
  assert.equal(request.blocked,false);
  const past=request.messages.filter(m=>m.role==='assistant').map(m=>m.content).join('\n');
  assert.ok(past.includes(block())&&past.includes(fold(text)));
  assert.doesNotMatch(past,/Капитан оставил|SC_WORLD_DELTA/);
  const system=request.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
  assert.match(system,/<!--SC_MEMORY/);
  assert.match(system,/full literary recap/);
  assert.match(system,/Envelope on table/);
  assert.doesNotMatch(system,/Inside the existing <en> recap|Before closing the existing hidden/);
  const changed=turn(row(prose+fold(text),'other'),depth);
  assert.doesNotMatch(changed.messages.filter(m=>m.role==='assistant').map(m=>m.content).join('\n'),/forged|SC_MEMORY/);
 }
});

test('duplicates, code inside dialogue, bad placement and incomplete recaps cannot promote hidden notes',async()=>{
 for(const mes of [prose+block()+block()+fold(text),prose+fold(text)+block(),'<ru>'+block()+'</ru>'+fold(text),
   prose+block()+'Stray text'+fold(text),prose+block()+fold(text).slice(0,-1),prose+block('Unrelated text\n'+notes)+fold(text)]){
  assert.equal(read(row(mes)).records.length,0);
  assert.equal(echoes(row(mes)).length,0);
 }
 const info=await inspectRecaps(state(),[row(prose+block()+block()+fold(text))],1);
 assert.equal(info.issues[0].code,'recap-notes');
 assert.doesNotMatch(JSON.stringify(info),/forged|SC_MEMORY/);
 assert.equal(read(row(raw,'user',true)).records.length,0);
 assert.equal(echoes(row(raw,'user',true)).length,0);
 assert.equal(echoes(row(prose+block(marker('self','Fabricated quote'))+fold(text))).length,0);
});

test('Chronicle separates source text from notes in both source modes and on a count conflict',async()=>{
 for(const originalVolumes of [true,false])for(const conflict of [true,false]){
  const preceding=row('Моё письмо.','p',true);
  const body=block([hidden,thread,marker('previous_user',preceding.mes)].join('\n'));
  const r=row(prose+pose+body+delta+fold(conflict?'He left three envelopes.':text));
  const rows=[preceding,r,row('Protected','tail',true)],source=rows.slice(0,2).map(r=>r._memoryRef);
  const memory={...state(),draft:{id:'d',from:1,to:2,source},chronicleAux:{originalVolumes}};
  const n={snapshot:async()=>({id:'s',revision:5,messages:3,rowIds:['p','a','tail']}),memory:async()=>({memory}),async *contextRows(){yield*rows}};
  const b={story:'s',revision:5,draftId:'d',kind:'chronicle',context:100000,maxOutput:3000,includeEvidence:true};
  const data=await buildAuxiliaryInput(n,b);
  const [user,record]=JSON.parse(data.messages[1].content);
  assert.equal(user.text,preceding.mes);
  assert.equal(record.text,originalVolumes||conflict?(prose+pose).replaceAll('⠀',' '):text);
  assert.deepEqual(record.psycheAnnotations.map(a=>a.kind),['belief','unresolved']);
  assert.equal(record.echoHints[0].message,1);
  assert.equal(record.echoHints[0].quote,preceding.mes);
  assert.equal(record.echoHints[0].hidden,true);
  assert.equal(rows[1].mes,r.mes);
 }
});

test('one combined volume request commits the hidden Psyche ledger and a restricted ECHO for audit after reload',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'chronicle-notes-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const n=createNarrative(dir,createLibrary(dir));
 let v=await n.create({title:'Literary recap',text:raw});
 const id=v.id;
 v=await n.mutate(id,{revision:v.revision,op:'append',text:'Protected'});
 for(const action of [{type:'settings',mode:'chronicle',recent:1,budget:20000},{type:'volume-draft',from:1,to:1}]){
  v=await n.mutate(id,{revision:v.revision,op:'memory',action});
 }
 const draft=(await n.memory(id)).memory.draft;
 assert.ok(draft.text.includes(text));
 assert.doesNotMatch(draft.text,/forged|ECHO|SC_MEMORY|SC_WORLD_DELTA/);
 let calls=0;
 const c=createChronicleService(dir,n,null,async(url,o)=>{
  calls++;
  const records=JSON.parse(JSON.parse(o.body).messages.find(m=>m.role==='user').content);
  assert.equal(records[0].text,text);
  assert.equal(records[0].psycheAnnotations.length,3);
  assert.equal(records[0].echoHints[0].hidden,true);
  const content=['One envelope was left. [m1]','<<<CHRONICLE_COMPLETE_1_1>>>','<<<STARLIGHT_EVIDENCE_JSON>>>',
   '{"items":[],"questions":[],"names":[]}','<<<END_STARLIGHT_EVIDENCE_JSON>>>'].join('\n');
  return Response.json({choices:[{message:{content},finish_reason:'stop'}]});
 });
 const job=await c.generate({op:'start',story:id,revision:v.revision,draftId:draft.id,includeEvidence:true,context:100000,maxOutput:4000,
  connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}},new AbortController().signal,()=>{});
 const saved=await c.mutate({story:id,revision:v.revision,jobId:job.id,op:'commit',autoApply:true});
 const again=createNarrative(dir,createLibrary(dir));
 const {memory}=await again.memory(id,saved.revision);
 assert.equal(calls,1);
 assert.equal(memory.volumes[0].text,'One envelope was left. [m1]');
 assert.deepEqual(memory.volumes[0].psyche.records.map(r=>r.kind),['belief','private','unresolved']);
 assert.equal(memory.candidates.length,1);
 assert.equal(memory.candidates[0].quote,quote);
 assert.equal(memory.candidates[0].hidden,true);
 assert.equal(memory.facts.length,0);
 const stored=[];
 for await(const r of again.contextRows(id,saved.revision))stored.push(r.mes);
 assert.deepEqual(stored,[raw,'Protected']);
});

test('optional writers can be disabled without suppressing literary recaps or exposing partial notes',()=>{
 const memory={...state(),evidenceConfig:{genesis:false,anima:false},psycheEnabled:false};
 const result=turn(row(prose+fold(text)),3,{memory});
 const system=result.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 assert.match(system,/full literary recap/);
 assert.doesNotMatch(system,/SC_MEMORY|SC_WORLD_DELTA/);
 assert.equal(recapSource(row(prose+fold(text))).text,text);
 assert.equal(storyText('Plain story.'+block()+fold(text),'story'),'Plain story.');
 assert.equal(echoes(row('A warning. '+quote+block(marker())+fold(text)))[0].quote,quote);
 const adapted=raw.replace(hidden,hidden.replaceAll(' ','⠀'));
 assert.equal(read(row(adapted)).records[0].quote,hidden.replaceAll(' ','⠀'));
 assert.equal(read(row(adapted)).records[0].owner,'Captain');
});
