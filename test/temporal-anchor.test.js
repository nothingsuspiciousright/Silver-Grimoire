import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {temporalAnchor} from '../lib/temporal-anchor.js';

const ref=(i,mes)=>({mes,_memoryRef:{id:'source-'+i,hash:createHash('sha256').update(mes).digest('hex')}});
const scene=(date,time,text,delta=[])=>'<mobile_header location="Gate house" date="'+date+'" time="'+time+' · Evening" />\n<ru>'+text+'</ru>\n'+(delta.length?'<!--SC_WORLD_DELTA '+JSON.stringify(delta)+'-->\n':'')+'<en><details closed><summary>recap</summary>Earlier ordinary events.</details></en>';
const original='Nora told Eli she would take the blue wagon, leave the terrier with Jo, and come back by nine.';
const rows=[
 ref(0,scene('Fri, 11 | Oct','18:00','The previous evening Nora walked alone.')),
 ref(1,scene('Sat, 12 | Oct','19:08','The room was quiet.\n\n'+original)),
 ref(2,scene('Sat, 12 | Oct','21:21','The wagon returned damaged. FUTURE_OUTCOME_ONLY.')),
 ref(3,scene('Tue, 15 | Oct','14:15','A traveler looked at a photograph.')),
 ref(4,scene('Sat, 12 | Oct','19:56','The traveler rewound time.\n[TIMESKIP - Tue 15 Oct 14:15 → Sat 12 Oct 19:52]\nThe traveler arrived.'))
];
const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:1,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},worldPulseEnabled:true,temporalTravelEnabled:true};
const estimate=s=>Math.ceil(Buffer.byteLength(s)/3);
const compileScene=(rs,s=memory,draft='Continue.')=>compile({rows:rs,memory:s,preset:defaultPreset(),settings:{context:64000,output:1000},draft});
const block=p=>p.messages.find(m=>typeof m.content==='string'&&m.content.includes('[TEMPORAL REFERENCE'));
test('explicit rewind recovers the earlier final source despite a volume archive and future outcome',async()=>{
 let s=structuredClone(memory),refs=rows.map(r=>r._memoryRef),read=async q=>rows.find(r=>r._memoryRef.id===q.id);
 s=await memoryAction(s,{type:'volume-draft',from:1,to:3},refs,read);
 s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'Earlier history. The traveler later changed events.'},refs,read);
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 const before=JSON.stringify({rows,s}),p=compileScene(rows,s);
 assert.equal(p.blocked,false);assert.ok(block(p));assert.match(block(p).content,/source m2/);assert.ok(block(p).content.includes(original));assert.ok(!block(p).content.includes('FUTURE_OUTCOME_ONLY'));
 assert.equal(JSON.stringify({rows,s}),before);
 assert.ok(p.memory.budgetAllocation.mandatory<=24000);
});
test('no anchor for a forward timeskip, ordinary flashback, or remembered rewind with no explicit marker',()=>{
 for(const prose of [
  'The traveler rewound time.\n[TIMESKIP - Sat 12 Oct 19:00 → Sat 12 Oct 19:52]\nA new scene.',
  '[FLASHBACK - a memory]\nThe traveler remembered a rewind.\n[TIMESKIP - Tue 15 Oct 14:15 → Sat 12 Oct 19:52]',
  'The traveler remembered she had rewound time.'
 ])assert.equal(temporalAnchor([...rows.slice(0,-1),ref(4,scene('Sat, 12 | Oct','19:56',prose))],'Continue.',estimate,800),null);
});
test('duplicate, hidden, conflicting swipe and ambiguous equal time cannot establish an anchor',()=>{
 const anchor=rows[1],last=rows.at(-1);
 for(const rs of [
  [rows[0],{...anchor,is_hidden:true},...rows.slice(2)],
  [rows[0],{...anchor,swipes:['Other selected variant'],swipe_id:0},...rows.slice(2)],
  [rows[0],anchor,{...anchor,mes:'Other source'},...rows.slice(2)],
  [rows[0],anchor,ref(10,scene('Sat, 12 | Oct','19:08','Competing scene.')),...rows.slice(2)],
  [...rows.slice(0,-1),{...last,swipes:['Unselected'],swipe_id:0}]
 ]){
  const result=temporalAnchor(rs,'Continue.',estimate,800);assert.ok(!result?.source);
 }
});
test('only a genuinely earlier named timeline source is used, not another named branch',()=>{
 const alt=ref(8,scene('Sat, 12 | Oct','19:40','A different route.',[{op:'BRANCH',id:'other'}]));
 const altState=ref(9,scene('Sat, 12 | Oct','19:45','A competing blue wagon route.'));
 const back=ref(10,scene('Tue, 15 | Oct','14:15','Original timeline resumes.',[{op:'BRANCH',id:'main'}]));
 const rs=[...rows.slice(0,4),alt,altState,back,ref(11,scene('Tue, 15 | Oct','14:16','A traveler considered the picture.')),rows.at(-1)];
 const r=temporalAnchor(rs,'Continue.',estimate,800);assert.equal(r.source.id,rows[1]._memoryRef.id);assert.ok(!r.content.includes('competing blue wagon'));
});
test('unanchored request asks to stop at arrival; explicit draft timestamp can select source on this very request',()=>{
 const a=temporalAnchor(rows.slice(0,-1),'Please rewind.',estimate,800);assert.ok(!a.source);assert.match(a.content,/end the scene at arrival/);
 const b=temporalAnchor(rows.slice(0,-1),'Please rewind to Sat 12 Oct 19:52',estimate,800);assert.equal(b.source.id,rows[1]._memoryRef.id);
 assert.equal(temporalAnchor(rows,'Continue.',estimate,20),null);
 const p=compileScene(rows,{...memory,memoryPaused:true});assert.ok(!block(p));
});

test('a played but unregistered rewind is labelled narrator-only, then travels through the real provider boundary',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createLibrary}=await import('../lib/library-store.js');
 const {createNarrative}=await import('../lib/narrative-store.js');
 const {createIdentity}=await import('../lib/identity-store.js');
 const {createRoleplaySpectrum}=await import('../lib/spectrum-store.js');
 const {createGeneration}=await import('../lib/generation.js');
 const root=await mkdtemp(join(tmpdir(),'temporal-anchor-wire-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createRoleplaySpectrum(root,n,identity);
 await s.saveShared({settings:{context:64000,output:2000}});
 let v=await n.create({title:'Source replay test',text:rows[0].mes});
 const mutate=async body=>{v=await n.mutate(v.id,{revision:v.revision,...body});return v};
 await mutate({op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:24000}});
 await mutate({op:'memory',action:{type:'temporal-travel',enabled:true}});
 await mutate({op:'memory',action:{type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:3}});
 for(const r of rows.slice(1,-1))await mutate({op:'append',text:r.mes});
 await mutate({op:'append',text:rows.at(-1).mes.split('<en>')[0]+'<!--SC_MEMORY\nINTERIOR [PRIVATE'});
 const requests=[];
 const generate=createGeneration(n,s,identity,async(_url,options)=>{requests.push(JSON.parse(options.body).messages);return Response.json({choices:[{message:{content:scene('Sat, 12 | Oct','19:57','Nora looked at the door.')},finish_reason:'stop'}]})});
 await generate({story:v.id,revision:v.revision,draft:'Continue.',connection:{endpoint:'https://example.invalid/v1',key:'',keyless:true,model:'synthetic',stream:false}},new AbortController().signal,()=>{});
 assert.equal(requests.length,1);
 const anchor=requests[0].find(x=>typeof x.content==='string'&&x.content.includes('[TEMPORAL REFERENCE'));
 assert.ok(anchor);assert.match(anchor.content,/not committed in the journal/);assert.ok(anchor.content.includes(original));assert.ok(!anchor.content.includes('FUTURE_OUTCOME_ONLY'));
});

test('generic dramatic prompt still receives a firm arrival boundary before the model chooses a jump',()=>{
 const p=compileScene(rows.slice(0,4),memory,'She could not remain idle.');
 const rule=p.messages.find(m=>typeof m.content==='string'&&m.content.includes('[REWIND BOUNDARY]'));
 assert.ok(rule);assert.match(rule.content,/original scenes beneath compressed volumes and epochs/);
 assert.match(rule.content,/MUST END the narrative on arrival/);
 assert.match(rule.content,/before ANY subsequent dialogue, message, action, or parallel scene/);
 assert.match(rule.content,/close the normal format, recap and applicable branch marker/);
 assert.match(rule.content,/overrides minimum post length/);
 assert.equal(block(p),undefined);
 const off=compileScene(rows.slice(0,4),{...memory,memoryPaused:true},'She could not remain idle.');
 assert.ok(!off.messages.some(m=>typeof m.content==='string'&&m.content.includes('[REWIND BOUNDARY]')));
});

test('weekday-only rewind arrow uses explicit date change and prior scene, with exact dialogue in order',()=>{
 const dialogue='"I will take the blue wagon."\n\nEli set down his cup.\n\n"Come back by nine," Jo said.';
 const originalRow=ref(21,scene('Сб, 12 | Окт','19:08',dialogue));
 const prior=ref(22,scene('Вт, 15 | Окт','13:35','The traveler considered the photograph.'));
 const returned='The traveler rewound time.\n[DATE CHANGE - Сб, 12 | Окт]\n[TIMESKIP - Вт 13:38 ↩ Сб 19:08]\nThe traveler arrived.';
 const r=temporalAnchor([originalRow,prior,ref(23,scene('Сб, 12 | Окт','19:08',returned))],'Continue.',estimate,1000);
 assert.equal(r.source.id,originalRow._memoryRef.id);
 assert.match(r.content,/Recorded destination time matches/);
 assert.ok(r.content.includes(dialogue));assert.ok(!r.content.includes('[…]'));
 assert.match(r.content,/preserve its wording verbatim and actions in source order/);
 const previousDay=ref(26,scene('Пн, 14 | Окт','16:15','A quiet apartment.'));
 const advanced=returned.replace('The traveler rewound time.','[LOCATION CHANGE - Dorm room · Вт, 15 | Окт · 13:35]\nThe traveler rewound time.');
 const afterAdvance=temporalAnchor([originalRow,previousDay,ref(27,scene('Сб, 12 | Окт','19:08',advanced))],'Continue.',estimate,1000);
 assert.equal(afterAdvance.source.id,originalRow._memoryRef.id);
 for(const invalid of [returned.replace('[DATE CHANGE - Сб, 12 | Окт]\n',''),returned.replace('Вт 13:38','Ср 13:38'),returned.replace('Сб 19:08','Вс 19:08')]){
  assert.equal(temporalAnchor([originalRow,prior,ref(24,scene('Сб, 12 | Окт','19:08',invalid))],'Continue.',estimate,1000),null);
 }
 const earlier=temporalAnchor([originalRow,prior,ref(25,scene('Сб, 12 | Окт','19:52',returned.replace('Сб 19:08','Сб 19:52')))],'Continue.',estimate,1000);
 assert.match(earlier.content,/Earlier baseline only: not the exact arrival time/);
});

test('time travel is opt-in per story; disabled requests omit both special instructions and archive excerpts',async()=>{
 const {memoryState}=await import('../lib/memory-core.js');
 const legacy=memoryState({schema:1,mode:'chronicle',recent:1,budget:24000});
 assert.equal(legacy.temporalTravelEnabled,false);
 const disabled={...memory,temporalTravelEnabled:false};
 const off=compileScene(rows,disabled);
 const prompt=off.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n');
 assert.ok(!prompt.includes('[REWIND BOUNDARY]'));assert.ok(!prompt.includes('[TEMPORAL REFERENCE'));assert.ok(!prompt.includes('Stop at arrival if source unknown'));
 const enabled=await memoryAction(disabled,{type:'temporal-travel',enabled:true},[],async()=>{throw Error('unexpected source read')});
 assert.equal(enabled.temporalTravelEnabled,true);assert.equal(disabled.temporalTravelEnabled,false);
 assert.ok(block(compileScene(rows,enabled)));
 await assert.rejects(memoryAction(disabled,{type:'temporal-travel',enabled:'true'},[],async()=>{}));
 assert.equal((await memoryAction(enabled,{type:'temporal-travel',enabled:false},[],async()=>{})).temporalTravelEnabled,false);
});

test('exact clock within an archived original wins over an earlier header; later dialogue is conditional',async()=>{
 const before=ref(31,scene('Sat, 12 | Oct','17:00','Earlier scene.'));
 const send='"I will meet you at the old station," said Jo.';
 const reply='"We will leave only at eight," Eli said.';
 const source=ref(32,scene('Sat, 12 | Oct','19:08','Eli poured tea.\n\n[MEANWHILE - Station office · 18:42]\n'+send+'\n\n[MEANWHILE - END]\n\n[LOCATION CHANGE - Eli’s house]\nAt 18:50 the message arrived.\n\n'+reply));
 const later=ref(33,scene('Sat, 12 | Oct','21:00','LATER_OUTCOME_MUST_NOT_APPEAR.'));
 const old=ref(34,scene('Tue, 15 | Oct','13:35','The traveler looked at the photo.'));
 const played=ref(35,scene('Sat, 12 | Oct','18:42','The traveler rewound time.\n[DATE CHANGE - Sat, 12 | Oct]\n[TIMESKIP - Tue 13:38 ↩ Sat 18:42]\nThe traveler arrived.',[{op:'BRANCH',id:'changed'}]));
 const rs=[before,source,later,old,played],refs=rs.map(x=>x._memoryRef),read=async q=>rs.find(r=>r._memoryRef.id===q.id);
 let s=structuredClone(memory);
 s=await memoryAction(s,{type:'volume-draft',from:1,to:3},refs,read);
 s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'A broad summary of an earlier day.'},refs,read);
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 const saved=JSON.stringify({rs,s}),p=compileScene(rs,s);
 const refBlock=block(p);assert.ok(refBlock);
 assert.match(refBlock.content,/source m2/);assert.match(refBlock.content,/Exact internal destination marker/);
 assert.ok(refBlock.content.includes(send));assert.ok(refBlock.content.includes(reply));
 assert.ok(refBlock.content.includes('At 18:50 the message arrived.'));
 assert.ok(refBlock.content.indexOf(send)<refBlock.content.indexOf(reply));
 assert.match(refBlock.content,/not events already completed in the new timeline/);
 assert.match(refBlock.content,/If intervention occurs first, disregard subsequent old actions and dialogue/);
 assert.doesNotMatch(refBlock.content,/LATER_OUTCOME_MUST_NOT_APPEAR/);
 assert.equal(JSON.stringify({rs,s}),saved);assert.ok(p.memory.budgetAllocation.mandatory<=24000);
});
test('dialogue clocks, conflicting date changes and ambiguous internal anchors do not select later sources',()=>{
 const earlier=ref(41,scene('Sat, 12 | Oct','18:00','Earlier scene.'));
 const prior=ref(42,scene('Tue, 15 | Oct','13:35','The traveler looked at a photo.'));
 const jump=ref(43,scene('Sat, 12 | Oct','18:42','The traveler rewound time.\n[DATE CHANGE - Sat, 12 | Oct]\n[TIMESKIP - Tue 13:38 ↩ Sat 18:42]\nThe traveler arrived.'));
 const m='[MEANWHILE - Station office · 18:42]\nA source.';
 for(const prose of ['"Meet at 18:42."','[DATE CHANGE - Sun, 13 | Oct]\n'+m,'[LOCATION CHANGE - Station · Sun, 13 | Oct · 18:42]\nConflict.',m+'\n[LOCATION CHANGE - Office · 18:42]\nDuplicate.', '\x60\x60\x60\n'+m+'\n\x60\x60\x60']){
  const other=ref(44,scene('Sat, 12 | Oct','19:08',prose));
  const r=temporalAnchor([earlier,other,prior,jump],'Continue.',estimate,1600);
  assert.equal(r.source.id,earlier._memoryRef.id);assert.match(r.content,/Earlier baseline only/);
 }
 const a=ref(45,scene('Sat, 12 | Oct','19:08',m));
 const b=ref(46,scene('Sat, 12 | Oct','19:40',m));
 assert.equal(temporalAnchor([earlier,a,b,prior,jump],'Continue.',estimate,1600).source,null);
});
