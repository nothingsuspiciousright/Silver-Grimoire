import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createChronicleService} from '../lib/chronicle-service.js';
import {recapSource,emptyMemory,memoryAction,memoryRowKind} from '../lib/memory-core.js';
import {buildAuxiliaryInput,createMemoryAuxiliary} from '../lib/memory-auxiliary.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {inspectRecaps} from '../lib/recap-diagnostics.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {buildEvidenceInput,buildAuditInput} from '../lib/evidence-service.js';

const row=(id,mes,is_user=false)=>({mes,is_user,name:is_user?'Player':'Narrator',_memoryRef:{id,hash:'hash-'+id}});
const wrap=text=>'<en><details closed><summary>recap</summary>\n'+text+'\n</details></en>';
const prose='<mobile_header location="Grotto" date="1890-09-06"/><ru>Капитан⠀оставил⠀один⠀конверт. Шкатулка сыграла три ноты. «Берегите его.»</ru>';
const wireProse=prose.replaceAll('⠀',' ');
const wrong='The captain left three envelopes. The music box played three notes.';
const right='The captain left one envelope. The music box played three notes.';
const state=()=>({...emptyMemory(),mode:'chronicle',recent:1,budget:20000});

test('only explicit conflicting counts for the same object trigger original prose',()=>{
 const check=(text,summary)=>recapSource(row('a','<ru>'+text+'</ru>'+wrap(summary)));
 for(const [text,summary] of [
  ['Она вручила ему два ключа.','She gave him 4 keys.'],
  ['На столе лежали 5 писем.','Two letters lay on the table.'],
  ['Он оставил один кремовый конверт.','He left three cream envelopes.'],
  ['Она получила один конверт от капитана.','She took three envelopes from the captain.'],
  ['Nora bought two tickets.','Нора купила три билета.'],
  ['На столе три свечи.','На столе одна свеча.']
 ]){
  const source=check(text,summary);
  assert.equal(source.text,'<ru>'+text+'</ru>');
  assert.equal(source.fallback,true);
  assert.equal(source.reason,'recap-quantity');
 }
 for(const [text,summary] of [
  ['Один конверт и три ноты.','Three notes, one envelope.'],
  ['Он оставил один конверт.','He played three notes.'],
  ['Один конверт, потом три конверта.','Three envelopes.'],
  ['В ящике от двух до пяти писем.','Two letters.'],
  ['В ящике 5–7 писем.','Two letters.'],
  ['Два письма.','She had from two to five letters.'],
  ['Три письма.','She had two to five letters.'],
  ['103 конверта.','He left one hundred and three envelopes.'],
  ['Она взяла двадцать три конверта.','She took 23 envelopes.'],
  ['One envelope.','One envelope.\nECHO {"quote":"three envelopes"}\nHIDDEN [BELIEF | owner: Ada | known: none]: Ada believed there were four envelopes.'],
  ['Один конверт.','He could have left three envelopes.'],
  ['Один конверт.','He did not leave three envelopes.']
 ])assert.equal(check(text,summary).text,summary,summary);
 const user=row('user',prose+wrap(wrong),true);
 assert.equal(recapSource(user).text,user.mes);
 assert.equal(memoryRowKind(row('bad',prose+wrap(wrong))),'fallback');
 assert.equal(memoryRowKind(row('ok',prose+wrap(right))),'recap');
});

test('a period and a swipe use the original for the disputed turn only, at depths 3 and 4',()=>{
 const older=row('old','<ru>Старый ответ.</ru>'+wrap('An older event.'));
 const bad=row('bad',prose+wrap(wrong));
 for(const depth of [3,4])for(const swipe of [false,true]){
  const rows=[older,bad,...Array.from({length:depth},(_,i)=>row('r'+i,'Next '+i,i%2===0))];
  if(swipe)rows.push(row('dot','.',true));
  const before=structuredClone(rows),settings={context:100000,output:8000,recapOnly:true,recapDepth:depth};
  const run=()=>compile({rows,preset:defaultPreset(),settings,memory:state(),draft:swipe?'':'.',generationType:swipe?'swipe':'normal'});
  const result=run(),wire=result.messages.map(m=>m.content).join('\n');
  assert.equal(result.blocked,false);
  assert.ok(wire.includes(prose)&&!wire.includes(wrong));
  assert.ok(wire.includes('An older event.')&&!wire.includes('Старый ответ.'));
  assert.equal(result.messages.filter(m=>m.role==='user').at(-1).content,'.');
  assert.equal(result.trace.find(t=>t.source==='history:1').recapFallback,'recap-quantity');
  assert.equal(result.trace.filter(t=>t.source==='memory:recap-instruction').length,1);
  assert.deepEqual(rows,before);
  rows[1]=row('new-swipe',prose+wrap(right));
  const changed=run().messages.map(m=>m.content).join('\n');
  assert.ok(changed.includes(right)&&!changed.includes(prose));
 }
 const focus=buildAstralFocus([bad,row('recent','<ru>The captain waited.</ru>')],'.',state());
 assert.ok(!focus.query.includes('three envelopes'));
});

test('the recap check only accompanies an existing Chronicle recap turn',()=>{
 const recent=row('last',prose+wrap(wrong));
 const base={rows:[recent],preset:defaultPreset(),settings:{context:100000,recapOnly:true,recapDepth:4},memory:state(),draft:'.'};
 const check=options=>compile({...base,...options});
 for(const options of [{memory:emptyMemory()},{rows:[row('a','<ru>Письмо лежало на столе.</ru>')]},{utilityMode:true}]){
  assert.ok(!check(options).trace.some(t=>t.source==='memory:recap-instruction'));
 }
 const result=check({});
 assert.equal(result.trace.filter(t=>t.source==='memory:recap-instruction').length,1);
 assert.equal(result.messages.filter(m=>m.role==='assistant').at(-1).content,prose);
 assert.equal(recent.mes,prose+wrap(wrong));
});

test('the same mixed sources reach draft and Chronicle without a provider call or rewriting the story',async()=>{
 const marker='ECHO '+JSON.stringify({source:'self',quote:'Берегите его.',speaker:'Captain',addressee:'Nora',context:'Grotto',significance:'Warning',scope:'current',hidden:false,knows:[]});
 const psyche='INTERIOR [PRIVATE | owner: Captain | known: Captain]: Captain decided to guard the letter.';
 const rows=[row('a','<ru>Море шумело.</ru>'+wrap('The sea roared.')),row('b','Я жду.',true),
  row('c',prose+wrap([wrong,psyche,marker].join('\n'))),row('d','KEEP RECENT',true)];
 const refs=rows.map(r=>r._memoryRef),before=structuredClone(rows);
 const memory=await memoryAction(state(),{type:'volume-draft',from:1,to:3},refs,async ref=>rows.find(r=>r._memoryRef.id===ref.id));
 assert.equal(memory.draft.fallbacks,1);
 assert.ok(memory.draft.text.includes(prose)&&!memory.draft.text.includes(wrong));
 const narrative={snapshot:async()=>({id:'s',revision:4,messages:rows.length,rowIds:refs.map(r=>r.id)}),
  memory:async()=>({memory}),async *contextRows(){yield*rows}};
 const body={story:'s',revision:4,draftId:memory.draft.id,kind:'chronicle',context:100000,maxOutput:4000,includeEvidence:true};
 const build=async()=>JSON.parse((await buildAuxiliaryInput(narrative,body)).messages[1].content);
 const parts=await build();
 assert.deepEqual(parts.map(p=>[p.message,p.sourceKind,p.text]),[[1,'recap','The sea roared.'],[2,'original',rows[1].mes],[3,'original',wireProse]]);
 assert.equal(parts[2].psycheAnnotations[0].owner,'Captain');
 const info=await inspectRecaps(memory,rows,rows.length);
 assert.equal(info.echoes,1);
 assert.equal(info.psyche,1);
 assert.deepEqual(info.issues.find(x=>x.code==='recap-quantity')?.positions.map(x=>x.message),[3]);
 assert.ok(!JSON.stringify(info).includes('Captain'));
 memory.chronicleAux={originalVolumes:true};
 assert.deepEqual((await build()).map(p=>p.text),['<ru>Море шумело.</ru>',rows[1].mes,wireProse]);
 assert.deepEqual(rows,before);
});

test('typed details use matching units, respect ambiguity and ignore header, pose and marker numbers',()=>{
 const check=(a,b)=>recapSource(row('t','<mobile_header time="12:10"/><ru>'+a+'</ru>[CURRENT POSES] 08:40 '+wrap(b)));
 for(const [a,b] of [['Встреча в 07:30.','Meet at 07:45.'],['Билет стоил 15 евро.','Ticket cost 50 euros.'],
  ['Она вошла в комнату 307.','She entered room 370.'],['Дата 1890-04-12.','Date 1890-04-13.']]){
  assert.equal(check(a,b).reason,'recap-detail',a);
 }
 for(const [a,b] of [['Он ушёл.','He left at 16:00.'],['В 09:10 и в 12:30.','At 10:00.'],
  ['Цена 10 евро.','He had 20 dollars.'],['В 20:00.','At 8:00 pm.'],['Комната 31.','Room 31.'],
  ['Две книги.','Two books.\nINTERIOR [PRIVATE | owner: Leon | known: Leon]: Leon wanted four books.']]){
  assert.equal(check(a,b).fallback,false,a);
 }
});

test('compact candidate recovery and the audit read the selected original and retain exact proofs',async()=>{
 const bad=row('bad',prose+wrap(wrong)),ok=row('ok','<ru>Гроза.</ru>'+wrap('A storm.'));
 const rows=[bad,ok],before=structuredClone(rows);
 const plan={signature:'plan',kind:'genesis',from:1,to:2,volume:'old'};
 const memory=state();
 const record={memory,revision:1,messages:2,evidencePlans:[plan]};
 const n={snapshot:async()=>({id:'s',revision:1,messages:2,rowIds:['bad','ok']}),memory:async()=>record,async *contextRows(){yield*rows}};
 const body={story:'s',revision:1,context:100000,maxOutput:4000};
 const packet=await buildEvidenceInput(n,{...body,...plan,batchRecovery:true});
 assert.deepEqual(JSON.parse(packet.messages[1].content).records.map(r=>[r.sourceKind,r.text]),[['original',wireProse],['recap','A storm.']]);
 const quote='Капитан⠀оставил⠀один⠀конверт.';
 memory.candidates=[{id:'cand',kind:'genesis',category:'event',scope:'current',text:'A single envelope was left.',message:1,quote,source:bad._memoryRef,origin:'model'}];
 const audit=await buildAuditInput(n,body,{method:'fixture',measure:async()=>1000},record);
 const data=JSON.parse(audit.messages[1].content);
 assert.equal(data.records.find(r=>r.message===1).sourceKind,'original');
 assert.ok(!audit.messages[1].content.includes('three envelopes'));
 assert.ok(audit.messages[1].content.includes('один конверт'));
 assert.equal(audit.candidates[0].quote,quote);
 assert.deepEqual(rows,before);
});

test('30 responses use one mixed Chronicle request, with no request on overflow',async()=>{
 const bad=new Set([1,13,30]);
 const rows=Array.from({length:30},(_,i)=>row('a'+i,prose+wrap(bad.has(i+1)?wrong:right)));
 const refs=rows.map(r=>r._memoryRef);
 rows.push(row('now','Protected tail',true));
 const memory={...state(),draft:{id:'draft',source:refs,from:1,to:30}};
 const n={snapshot:async()=>({id:'s',revision:7,messages:rows.length,rowIds:rows.map(r=>r._memoryRef.id)}),memory:async()=>({memory}),async *contextRows(){yield*rows}};
 const body={story:'s',revision:7,draftId:'draft',kind:'chronicle',context:100000,maxOutput:4000,
  connection:{endpoint:'https://example.test/v1',model:'test-model',key:'fixture'}};
 let calls=0;
 const run=createMemoryAuxiliary(n,null,async(url,options)=>{
  calls++;
  const messages=JSON.parse(options.body).messages;
  const records=JSON.parse(messages.find(m=>m.role==='user').content);
  assert.equal(records.length,30);
  assert.equal(records.filter(r=>r.sourceKind==='recap').length,27);
  assert.deepEqual(records.filter(r=>r.sourceKind==='original').map(r=>r.message),[...bad]);
  for(const r of records)assert.equal(r.text,bad.has(r.message)?wireProse:right);
  return Response.json({model:'test-model',choices:[{message:{content:'Volume'},finish_reason:'stop'}]});
 });
 const signal=new AbortController().signal;
 await assert.rejects(run({...body,context:4100},signal),e=>e.status===422);
 assert.equal(calls,0);
 await run(body,signal);
 assert.equal(calls,1);
});

test('fresh generation from a saved draft rechecks the source and bundles a candidate after reload',async t=>{
 const root=await mkdtemp(join(tmpdir(),'recap-reload-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const story=createNarrative(root,createLibrary(root));
 const source=prose+wrap(wrong);
 let v=await story.create({title:'Reload',text:source});
 const id=v.id;
 const edit=async action=>{v=await story.mutate(id,{revision:v.revision,op:'memory',action})};
 v=await story.mutate(id,{revision:v.revision,op:'append',text:'Protected tail'});
 await edit({type:'settings',mode:'chronicle',recent:1,budget:16000});
 await edit({type:'volume-draft',from:1,to:1});
 const draftId=(await story.memory(id)).memory.draft.id;
 await edit({type:'draft-edit',id:draftId,text:wrong});
 const reloaded=createNarrative(root,createLibrary(root));
 let calls=0;
 const quote='Капитан оставил один конверт.';
 const service=createChronicleService(root,reloaded,null,async(url,o)=>{
  calls++;
  const {messages}=JSON.parse(o.body);
  const records=JSON.parse(messages.find(m=>m.role==='user').content);
  assert.equal(records.length,1);
  assert.equal(records[0].sourceKind,'original');
  assert.equal(records[0].text,wireProse);
  assert.ok(!JSON.stringify(messages).includes('three envelopes'));
  const items=[{kind:'genesis',message:1,quote,text:quote,category:'object',scope:'current'}];
  const content=[quote+' [m1]','<<<CHRONICLE_COMPLETE_1_1>>>','<<<STARLIGHT_EVIDENCE_JSON>>>',
   JSON.stringify({items,questions:[]}),'<<<END_STARLIGHT_EVIDENCE_JSON>>>'].join('\n');
  return Response.json({choices:[{message:{content},finish_reason:'stop'}]});
 });
 const body={op:'start',story:id,revision:v.revision,draftId,includeEvidence:true,context:100000,maxOutput:4000,
  connection:{endpoint:'https://example.test/v1',key:'fixture',model:'fixture',stream:false}};
 const job=await service.generate(body,new AbortController().signal,()=>{});
 assert.equal(job.evidenceCount,1);
 assert.equal((await reloaded.memory(id)).memory.draft.text,wrong);
 const saved=await service.mutate({story:id,revision:v.revision,jobId:job.id,op:'commit',autoApply:true});
 const {memory}=await reloaded.memory(id,saved.revision);
 assert.equal(calls,1);
 assert.equal(memory.volumes[0].text,quote+' [m1]');
 assert.equal(memory.candidates.length,1);
 assert.equal(memory.candidates[0].quote,'Капитан⠀оставил⠀один⠀конверт.');
 assert.equal(memory.facts.length,0);
 const stored=[];
 for await(const r of reloaded.contextRows(id,saved.revision))stored.push(r.mes);
 assert.deepEqual(stored,[source,'Protected tail']);
});

test('multiple independent scene clock anchors do not become a false recap detail contradiction',()=>{
 const raw='<ru>[MEANWHILE - Workshop, 21:03]\nThe crew gathered near the door.</ru>';
 const recap='At 20:57, the caretaker left. At 21:03 in the workshop, the crew did not know whether the courier had arrived.';
 const r=row('clock',raw+wrap(recap));
 assert.equal(recapSource(r).fallback,false);
 // The supplementary anchor is used only to abstain from a false conflict;
 // a genuine single changed timestamp still falls back to the original.
 assert.equal(recapSource(row('wrong',raw+wrap('At 20:57, the crew gathered near the door.'))).reason,'recap-detail');
 assert.equal(recapSource(row('hypothetical',raw+wrap('At 20:57, the crew gathered. At 21:03, if the gate is open, they may leave.'))).reason,'recap-detail');
});
