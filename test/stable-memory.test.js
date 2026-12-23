import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
import {volumeSignature,recallRank,inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
const ref=i=>({id:'r'+i,hash:'h'+i});
const row=(i,mes)=>({mes,_memoryRef:ref(i)});
const vol=(id,i,text)=>({id,title:id,source:[ref(i)],text,from:i+1,to:i+1});
const long='The old folding caliper was made of quartz. '+('A lengthy ordinary description. '.repeat(60));
const v=vol('v1',0,long),secret=vol('v2',1,'HIDDEN: Noah knows the secret. '+('Private details. '.repeat(50)));
const cfg={enabled:true,recallBudget:4000,maxRecall:3};
const base={...emptyMemory(),mode:'chronicle',recent:1,budget:16000,stableConfig:cfg,volumes:[v,secret],capsules:[{volume:'v1',signature:volumeSignature(v),text:'An old instrument was found.',pins:['The old folding caliper was made of quartz.']},{volume:'v2',signature:volumeSignature(secret),text:'Short.',pins:[]}],facts:[{id:'secretfact',kind:'genesis',hidden:true,knows:[],text:'Protected evidence',source:ref(1)}],evidenceConfig:{genesis:false,anima:false}};
const rows=[row(0,long),row(1,secret.text),row(2,'Где штангенциркуль?')];
test('reviewed stable backbone preserves pins and marked-secret full volume; recall is optional',()=>{
 const p=projectMemory(base,rows,'','Где штангенциркуль?');
 assert.equal(p.stable.stable,1);assert.equal(p.stable.protectedFull,1);assert.equal(p.covered.length,2);
 assert(p.blocks.some(b=>b.content.includes('PROTECTED EXACT EXCERPTS')));
 assert(p.blocks.some(b=>b.content.includes('Private details.')));
 assert(p.blocks.some(b=>b.content.includes('HIDDEN · KNOWS: NONE CONFIRMED · Protected evidence')));
 assert.equal(p.optional.length,1);assert.equal(p.optional[0].source,'memory:recall:v1');
 const q=projectMemory({...base,capsules:[{...base.capsules[0],signature:'stale'}]},rows,'','caliper');assert.equal(q.stable.stable,0);assert.equal(q.optional.length,0);
});
test('recall never displaces allocated history and savings reflect recall expense',()=>{
 const input={rows,memory:base,settings:{context:16000,output:1000},preset:defaultPreset(),draft:'Where is the caliper?'};
 const p=compile(input);assert.equal(p.blocked,false);assert.equal(p.memory.stable.included,1);
 const order=p.trace.map(x=>x.source);
 assert(order.indexOf('memory:v2')<order.indexOf('history:2'));
 assert(order.indexOf('memory:recall:v1')>order.indexOf('draft'));
 assert.equal(order.filter(s=>s==='memory:recall:v1').length,1);
 const q=compile({...input,memory:{...base,stableConfig:{...cfg,maxRecall:0}}});
 assert.equal(p.budget.kept,q.budget.kept);assert(p.budget.estimated>q.budget.estimated);assert(p.savings.archive.estimated<q.savings.archive.estimated);
 const tight=compile({...input,settings:{context:2048,output:1000}});assert.equal(tight.memory.stable.included,0);
});
test('ambiguous name aliases do not expand across distinct identities',()=>{
 const entities=[{id:'a',en:'Noah',ru:'Ноа',aliases_en:['Smith'],aliases_ru:[]},{id:'b',en:'Noah',ru:'Ноа',aliases_en:['Jones'],aliases_ru:[]}];
 assert.equal(recallRank('Ноа',[{id:'x',title:'x',text:'Smith'}],entities).length,0);
 assert.equal(recallRank('Smith',[{id:'x',title:'x',text:'Smith'}],entities)[0].entities[0],'a');
});
test('branch excludes later sources, ungrounded names and pending jobs',()=>{
 const s={...base,entities:[{id:'manual'},{id:'early',source:ref(0)},{id:'late',source:ref(3)}],facts:[{id:'early',source:ref(0)},{id:'late',source:ref(3)}],draft:{id:'pending'},summary:{manual:true,text:'Future'},summaryEnabled:true,memoryLinks:[{id:'x',from:'early',to:'late',evidence:'late'}]};
 const b=inheritStableMemory(s,[ref(0),ref(1),ref(2)]);
 assert.deepEqual(b.facts.map(x=>x.id),['early']);assert.deepEqual(b.entities.map(x=>x.id),['early']);assert.equal(b.draft,null);assert.equal(b.summary,null);assert.equal(b.memoryLinks.length,0);assert.equal(b.volumes.length,2);
 assert.equal(s.facts.length,2);
});
test('backbone approval and relation temporal guard persist via narrative revisions',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-stable-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let a=await n.create({title:'Stable',text:long});const id=a.id;
 for(const text of ['Later event','Dream event','Tail'])a=await n.mutate(id,{revision:a.revision,op:'append',text});
 const act=async action=>{a=await n.mutate(id,{revision:a.revision,op:'memory',action});return (await n.memory(id)).memory};
 await act({type:'settings',mode:'chronicle',recent:1,budget:16000});
 let m=await act({type:'volume-draft',from:1,to:1,title:'Archive'});m=await act({type:'volume-apply',id:m.draft.id});
 const volume=m.volumes[0],signature=volumeSignature(volume);
 await assert.rejects(act({type:'stable-capsule',volume:volume.id,signature,text:'Short',pins:['not present'],reviewed:true}));
 await act({type:'stable-capsule',volume:volume.id,signature,text:'Instrument discovered.',pins:['The old folding caliper was made of quartz.'],reviewed:true});
 await act({type:'stable-config',...cfg});
 const entry=(message,quote,category,scope)=>({kind:'genesis',message,quote,text:quote,category,scope});
 m=await act({type:'evidence-batch',from:1,to:3,items:[entry(1,'The old folding caliper was made of quartz.','obligation','current'),entry(2,'Later event','event','current'),entry(3,'Dream event','event','dream')]});
 m=await act({type:'evidence-review',items:m.candidates.map(c=>({id:c.id,decision:'approve'}))});
 const [x,y,z]=m.facts;
 await assert.rejects(act({type:'stable-link',kind:'resolves',from:x.id,to:z.id,evidence:z.id}));
 m=await act({type:'stable-link',kind:'resolves',from:x.id,to:y.id,evidence:y.id});assert.equal(m.memoryLinks.length,1);
 const branch=await n.mutate(id,{revision:a.revision,op:'branch',message:(await n.snapshot(id)).rowIds[1]});
 const b=(await n.memory(branch.id)).memory;assert.equal(b.facts.length,2);assert.equal(b.memoryLinks.length,1);assert.equal(b.capsules.length,1);
});

test('full clone preserves disabled or stale reviewed memory without inheriting auxiliary jobs',()=>{
 const s={...base,mode:'off',stableConfig:{enabled:false},summary:{manual:true,text:'MANUAL SUMMARY'},summaryEnabled:true,summaryVersions:[{id:'prior',manual:true,text:'Prior'}],draft:{id:'pending'},candidates:[{id:'pending-evidence'}],questions:[{id:'pending-ask'}],evidenceChecks:[{id:'old-check'}]};
 const clone=inheritStableMemory(s,rows.map(r=>r._memoryRef),{clone:true});
 assert.deepEqual(clone.volumes,s.volumes);assert.deepEqual(clone.facts,s.facts);assert.deepEqual(clone.summary,s.summary);assert.deepEqual(clone.summaryVersions,s.summaryVersions);assert.equal(clone.mode,'off');assert.equal(clone.draft,null);assert.equal(clone.candidates.length,0);assert.equal(clone.questions.length,0);assert.equal(clone.evidenceChecks.length,0);clone.facts[0].text='Independent';assert.notEqual(clone.facts[0].text,s.facts[0].text);
});

test('dated numbered Chronicle events cool only under pressure and preserve exact recall context',async()=>{
 const {livingVolumeProjection,archiveProjection,epochSnapshot}=await import('../lib/stable-memory.js');
 const event='- **E2 (Ordinary event)** [m2]: A silver telescope stood on the desk. '+('An ordinary astronomical observation. '.repeat(25));
 const protectedLine='- **E3 (Promise)** [m3]: Ada promised to return the book.';
 const text=['# Narrative Chronicle','### Monday, September 8, 1890','- **E1 (Start)** [m1]: The class began.',event,protectedLine,'- **E4 (End)** [m4]: The class ended.','','# Hidden Knowledge','Ada knows the secret.'].join('\n');
 const p=livingVolumeProjection({text},0,4);
 assert(p);assert.deepEqual(p.deferred.map(x=>x.text),[event]);
 assert.equal(p.deferred[0].date,'### Monday, September 8, 1890');
 assert.equal(text.slice(...p.deferred[0].offset),event);
 assert(p.body.includes(protectedLine));assert(p.body.includes('Ada knows the secret.'));
 const v={id:'v',title:'Volume',from:1,to:4,text,source:[0,1,2,3].map(ref)};
 const s={...emptyMemory(),mode:'chronicle',budget:16000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},volumes:[v]};
 const accepted=[{v,start:0,end:4}];
 const warm=archiveProjection(s,accepted,'silver telescope',[],null,[],x=>x.length,null,{balance:true});
 assert(warm.blocks[0].content.includes(event));
 const cold=archiveProjection(s,accepted,'silver telescope',[],null,[],x=>x.length,null,{balance:true,archiveTarget:100});
 assert.equal(cold.diag.living.coldFullVolumes,1);
 assert(!cold.blocks[0].content.includes(event));
 assert(cold.blocks[0].content.includes(protectedLine));assert(cold.blocks[0].content.includes('Ada knows the secret.'));
 assert(cold.optional.some(b=>b.content.includes('### Monday, September 8, 1890\n'+event)));
 assert.equal(v.text,text);
 // The newest approved epoch is also eligible under actual pressure.
 const first={...v,id:'a',title:'A',from:1,to:2,source:v.source.slice(0,2),text:'A long ordinary history. '.repeat(200)};
 const second={...v,id:'b',title:'B',from:3,to:4,source:v.source.slice(2),text:'Another ordinary history. '.repeat(200)};
 const e={id:'e',title:'Epoch',volumes:['a','b']};
 const es={...s,volumes:[first,second],epochs:[e],epochConfig:{enabled:true,target:40}};
 e.distillation={text,signature:epochSnapshot(es,'e').signature,approvedAt:'2026-01-01'};
 const ea=[{v:first,start:0,end:2},{v:second,start:2,end:4}];
 const ep=archiveProjection(es,ea,'silver telescope',[],null,[],x=>x.length,null,{balance:true,archiveTarget:100});
 assert.equal(ep.diag.living.coldEpochs,1);
 assert(ep.blocks[0].content.includes('Ada knows the secret.'));
 assert(ep.optional.some(b=>b.source.startsWith('memory:recall:epoch:e:')&&b.content.includes(event)));
});

test('24k Living hand stays bounded when protected history alone exceeds target and rotates by scene',()=>{
 const telescope='Ada knows the location of the silver telescope.';
 const compass='Noah knows the location of the amber compass.';
 const rs=[row(0,telescope),row(1,compass),row(2,'The next scene begins.')];
 // The fake char counter must fit either whole card plus current fixed
 // guidance, while both cards together still exceed the 24k test budget.
 const sectionA='Silver telescope observatory. '+('Astronomical observation. '.repeat(550));
 const sectionB='Amber compass workshop. '+('Cartographic observation. '.repeat(550));
 const text=['# Entities',sectionA,'# Narrative Chronicle',sectionB,'# Hidden Knowledge','Ada knows the location of the silver telescope. Noah knows the location of the amber compass.'].join('\n');
 const archive={id:'bounded',title:'Bounded archive',from:1,to:2,source:[ref(0),ref(1)],text};
 const facts=[{id:'telescope',kind:'genesis',category:'secret',scope:'current',hidden:true,knows:['Ada'],quote:telescope,text:telescope,source:ref(0)},{id:'compass',kind:'genesis',category:'secret',scope:'current',hidden:true,knows:['Noah'],quote:compass,text:compass,source:ref(1)}];
 const state={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes:[archive],facts};
 const before=JSON.stringify(state);
 const project=q=>projectMemory(state,rs,'',q,null,x=>x.length,null,{adaptiveMandatoryBudget:true});
 const a=project('silver telescope'),b=project('amber compass');
 for(const p of [a,b]){
  assert.equal(p.blocked,false,p.notes.join(' / '));
  assert.equal(p.budgetAllocation.effective,24000);
  assert.equal(p.budgetAllocation.expanded,false);
  assert(p.tokens<=24000);
  assert(p.tokens+p.optionalBudget<=24000);
  assert.deepEqual(p.covered,['r0','r1']);
  assert.equal(p.evidence.hand.archiveCandidates,3);
 }
 assert(a.evidence.hand.selectedIds.includes('telescope'));
 assert(b.evidence.hand.selectedIds.includes('compass'));
 assert(!a.evidence.hand.selectedIds.includes('compass'));
 assert(!b.evidence.hand.selectedIds.includes('telescope'));
 assert(a.blocks.some(x=>x.content.includes('HIDDEN · KNOWS: Ada')));
 assert(b.blocks.some(x=>x.content.includes('HIDDEN · KNOWS: Noah')));
 assert(a.blocks.some(x=>x.content.includes(sectionA)));
 assert(b.blocks.some(x=>x.content.includes(sectionB)));
 assert.equal(JSON.stringify(state),before);
 // Run the actual compiler as well: large enough to exceed 24k with its
 // normal token estimator, even though the overall 100k context can fit it.
 const large={...state,volumes:[{...archive,text:['# Entities',sectionA.repeat(3),'# Narrative Chronicle',sectionB.repeat(3),'# Hidden Knowledge',telescope+' '+compass].join('\n')}]};
 const input={rows:rs,memory:large,settings:{context:100000,output:16000},preset:defaultPreset(),draft:'silver telescope'};
 const compiled=compile(input);
 assert.equal(compiled.blocked,false,compiled.warnings.join(' / '));
 assert.equal(compiled.budget.memoryBudget.effective,24000);
 const layers=compiled.budget.layers;
 assert(layers.archive+layers.verified+layers.recall+layers.worldPulse+layers.psyche<=24000);
 assert(compiled.memory.evidence.hand.archiveCandidates>=3);
});

test('reviewed same-day obligation survives zero lexical overlap in both normal and budgeted memory',async()=>{
 const {obligationDay,storyDay}=await import('../lib/narrative-calendar.js');
 const text='Ada is scheduled for a mandatory flying technique inspection on Thursday, September 11, 1890 after Herbology.';
 const obligation={id:'inspection',kind:'anima',category:'obligation',scope:'current',slot:'obligation:ada_inspection',due:'Thursday after Herbology',text,quote:text,message:1,source:ref(0),hidden:false,knows:[]};
 const day=storyDay('1890-09-11');
 assert.equal(obligationDay(obligation),day);
 assert.equal(obligationDay({...obligation,due:'Friday after Herbology'}),null);
 assert.equal(obligationDay({...obligation,text:text+' An earlier appointment was September 4, 1890.'}),null);
 assert.equal(obligationDay({...obligation,text:'Ada has a scheduled inspection on Thursday.'}),null);
 const rs=[row(0,text),row(1,'Unrelated scene cue.')];
 const archive={id:'a',title:'Archive',from:1,to:1,source:[ref(0)],text:'# Narrative Chronicle\nA previous school day.'};
 const state={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},evidenceConfig:{genesis:true,anima:true},volumes:[archive],facts:[obligation]};
 const before=JSON.stringify(state);
 for(const deckPressure of [false,true]){
  const p=projectMemory(state,rs,'','Unrelated scene cue.',null,x=>x.length,null,{deckPressure,adaptiveMandatoryBudget:true,calendar:{day,anchor:'Unrelated scene cue.'}});
  assert.equal(p.blocked,false,p.notes.join(' / '));assert(p.tokens<=24000);
  assert(p.blocks.some(b=>b.content.includes(text)));
  assert(p.evidence.relevanceSnapshot.items.some(i=>i.id==='inspection'&&i.chosen&&i.reason==='due-today'));
  if(deckPressure)assert(p.evidence.temporalHand.dueTodayIds.includes('inspection'));
 }
 assert.equal(JSON.stringify(state),before);
});

test('reviewed extraction receipts survive forks, including empty successful scans; changed or reset sources do not',async()=>{
 const {createHash}=await import('node:crypto');
 const {inheritedEvidenceChecks}=await import('../lib/stable-memory.js');
 const {planEvidenceExtractions,planNominaBackfill}=await import('../lib/evidence-core.js');
 const rs=[ref(0),ref(1),ref(2),ref(3)];
 const signature=(from,to)=>createHash('sha256').update(JSON.stringify(rs.slice(from-1,to).map(r=>[r.id,r.hash]))).digest('hex');
 const fact={id:'approved',kind:'genesis',text:'A fact.',source:rs[0],volumeId:'one'};
 const receipt=(id,volumeId,from,to,kind='both',candidateIds=[])=>({id,volumeId,from,to,kind,signature:signature(from,to),candidateIds,reviewed:true,origin:'model'});
 const parent={...emptyMemory(),mode:'chronicle',recent:1,volumes:[vol('one',0,'A fact.'),vol('two',1,'No new facts.'),vol('future',2,'Future.')],facts:[fact],evidenceConfig:{genesis:true,anima:true},evidenceChecks:[receipt('first','one',1,1,'both',['approved']),receipt('empty','two',2,2),receipt('nomina','one',1,1,'nomina'),receipt('future','future',3,3)]};
 const before=JSON.stringify(parent),branch=inheritStableMemory(parent,rs.slice(0,3));
 assert.deepEqual(branch.evidenceChecks.map(c=>c.id),['first','empty','nomina']);
 assert.equal(planEvidenceExtractions(branch,rs.slice(0,3)).length,0);
 assert.deepEqual(planNominaBackfill(branch,rs.slice(0,3)).ranges.map(r=>r.volume),['two']);
 const legacy={...branch,evidenceChecks:[]};
 assert.deepEqual(inheritedEvidenceChecks(parent,legacy,rs.slice(0,3)).map(c=>c.id),['first','empty','nomina']);
 assert.deepEqual(inheritedEvidenceChecks(parent,{...legacy,volumes:legacy.volumes.map(v=>v.id==='one'?{...v,evidenceRetry:true}:v)},rs.slice(0,3)).map(c=>c.id),['empty']);
 assert.deepEqual(inheritedEvidenceChecks(parent,{...legacy,facts:[]},rs.slice(0,3)).map(c=>c.id),['empty']);
 assert.deepEqual(inheritedEvidenceChecks(parent,legacy,[{...rs[0],hash:'changed'},rs[1],rs[2]]).map(c=>c.id),['empty']);
 assert.equal(JSON.stringify(parent),before);
});
