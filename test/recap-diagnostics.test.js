import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {collectEchoCandidates,ECHO_RECAP_RULES} from '../lib/echoes.js';
import {inspectRecaps} from '../lib/recap-diagnostics.js';
import {readPsycheAnnotations} from '../lib/psyche-recap.js';
import {recapEnvelope} from '../lib/recap-envelope.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
import {orbitTokenLayers,isMemoryInstructionSource} from '../public/context-meter-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
const line='Время⠀пришло.';
const marker=(extra={})=>'ECHO⠀'+JSON.stringify({source:'self',quote:line,speaker:'Ada',addressee:'Bea',context:'By the gate',significance:'A promise',scope:'current',hidden:false,knows:['Ada','Bea'],...extra});
const turn=(content=marker(),body=line)=>'<ru>"'+body+'"</ru><en><details closed><summary>recap</summary>\nA promise.\n'+content+'\n</details></en>';
const state=()=>({...emptyMemory(),mode:'chronicle',recent:1,budget:24000});
const row=(mes,i=1)=>({mes,_memoryRef:{id:'id'+i,hash:'hash'+i}});
test('Chronicle authors optional psyche and quotes independently, charging both before history',()=>{
 const run=(extra={},args={})=>compile({preset:defaultPreset(),rows:[row(turn()),{mes:'What next?',is_user:true}],memory:{...state(),...extra},...args});
 const r=run(),sources=r.trace.map(t=>t.source);
 for(const source of ['memory:psyche-instruction','memory:echoes-instruction']){
  assert.equal(sources.filter(s=>s===source).length,1);
  assert(sources.indexOf(source)<sources.indexOf('history:0'));
  assert(r.trace[sources.indexOf(source)].estimatedTokens>0);
 }
 assert.match(ECHO_RECAP_RULES,/"hidden":false ALWAYS requires "knows":\[\]/);
 assert.equal(r.budget.memoryBudget.configured,24000);
 assert.equal(r.budget.memoryInstructionTokens,r.trace.filter(t=>isMemoryInstructionSource(t.source)).reduce((n,t)=>n+t.estimatedTokens,0));
 const blocks=r.trace.filter(t=>t.source==='memory:psyche-instruction').map(t=>({...t,group:'memory',tokens:t.estimatedTokens}));
 const n=blocks[0].tokens;
 assert.deepEqual(orbitTokenLayers({blocks,layers:{instructions:1,memory:n+5}},r.budget),{instructions:1,memory:5,memoryInstructions:n,summary:0});
 assert.equal(r.budget.memoryBudget.delivered,run({psycheEnabled:false}).budget.memoryBudget.delivered);
 const instructions=r=>r.trace.filter(t=>/^memory:(psyche|echoes)-instruction$/.test(t.source)).map(t=>t.source);
 assert.deepEqual(instructions(run({psycheEnabled:false})),['memory:echoes-instruction']);
 assert.deepEqual(instructions(run({evidenceConfig:{genesis:false,anima:true}})),['memory:psyche-instruction']);
 for(const result of [run({memoryPaused:true}),run({},{utilityMode:true}),run({},{rows:[row('No recap')]})])assert.deepEqual(instructions(result),[]);
});
test('Prompt recap depth can shorten a protected reply without releasing its ECHO for recovery',async()=>{
 const first=row(turn()),memory={...state(),recent:14};
 const rows=[first,...Array.from({length:14},(_,i)=>({...row('Next '+i,i+2),is_user:i%2===0}))];
 for(const depth of [3,4]){
  for(const newer of [depth-1,depth,13,14]){
   const history=rows.slice(0,newer+1);
   const compiled=compile({preset:defaultPreset(),rows:history,draft:'Next turn',memory,settings:{recapOnly:true,recapDepth:depth}});
   const reply=compiled.trace.find(t=>t.source==='history:0');
   assert.equal(reply.depth,newer);
   // A submitted draft occupies the final wire position, while the
   // archive protection window remains measured in saved source rows.
   assert.equal(reply.recapChanged,newer+1>=depth);
   const equivalent=compile({preset:defaultPreset(),rows:[...history,{mes:'Next turn',is_user:true}],memory,generationType:'swipe',settings:{recapOnly:true,recapDepth:depth}});
   const swipeReply=equivalent.trace.find(t=>t.source==='history:0');
   assert.equal(swipeReply.recapChanged,reply.recapChanged);
   const noDraft=compile({preset:defaultPreset(),rows:history,memory,settings:{recapOnly:true,recapDepth:depth}});
   assert.equal(noDraft.trace.find(t=>t.source==='history:0').recapChanged,newer>=depth);
   const v=await inspectRecaps(memory,history,history.length);
   assert.equal(v.recent,newer<14?1:0);assert.equal(v.missing,newer<14?0:1);
   assert.equal(first.mes,turn());
  }
 }
});
test('Contradictory audience stays restricted, with exact words and named audience still subject to audit',async()=>{
 const source=row(turn()),refs=[source._memoryRef],warnings=[];
 const [q]=collectEchoCandidates([{message:1,row:source}],w=>warnings.push(w));
 assert.equal(q.hidden,true);assert.equal(q.quote,line);assert.deepEqual(q.knows,['Ada','Bea']);
 assert.deepEqual(warnings,[{message:1,line:2,code:'echo-restricted'}]);
 const action={type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[{...q,hidden:false,knows:[]}]};
 const s=await memoryAction(state(),action,refs,async()=>source);
 assert.deepEqual(s.evidenceChecks[0].echoWarnings,warnings);
 assert.equal(s.candidates.length,1);const c=s.candidates[0];assert(c.hidden);assert.deepEqual(c.knows,q.knows);
 const repaired=await memoryAction(state(),{...action,items:[{...action.items[0],quote:'Время пришло.'}]},refs,async()=>source);
 assert.equal(repaired.candidates.length,1);assert(repaired.candidates[0].hidden);
 const result=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Test'}]},refs,async()=>source);
 assert.equal(result.facts.length,0);assert.equal(result.evidenceQuarantine.length,1);
});
test('ECHO scan, recovery and Genesis agree on restored originals, privacy, protected tail and deduplication',async()=>{
 const plain='Время пришло.';
 for(const [original,quote] of [[line,plain],[plain,line]]){
  const mes=turn(marker({quote}),original),rows=[row(mes),row('Next',2)],refs=rows.map(r=>r._memoryRef);
  const read=async ref=>rows[refs.indexOf(ref)];
  const v=await inspectRecaps(state(),rows,rows.length);
  assert.equal(v.echoes,1);assert.equal(v.missing,1);
  assert.deepEqual(v.issues.map(w=>w.code),['echo-spaces-restored','echo-restricted']);
  assert.ok(!JSON.stringify(v).includes('Время'));
  const protectedScan=await inspectRecaps({...state(),recent:2},rows,rows.length);
  assert.equal(protectedScan.recent,1);assert.equal(protectedScan.missing,0);
  const recovery={type:'evidence-recover-echoes',messages:v.messages};
  const batch={type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[]};
  const parallel={...collectEchoCandidates([{message:1,row:rows[0]}])[0],quote:plain,hidden:false,knows:[]};
  for(const action of [recovery,batch,{...batch,items:[parallel]}]){
   const s=await memoryAction(state(),action,refs,read);
   assert.equal(s.facts.length,0);assert.equal(s.candidates.length,1);
   const [c]=s.candidates;assert.equal(c.quote,original);assert.equal(c.hidden,true);
   assert.deepEqual(c.knows,['Ada','Bea']);
   assert.equal((await inspectRecaps(s,rows,rows.length)).known,1);
   assert.equal((await memoryAction(s,recovery,refs,read)).candidates.length,1);
   assert.equal(rows[0].mes,mes);
  }
 }
});
test('Diagnostics never expose text or alter archived Psyche validation',async()=>{
 const record=row(turn(['HIDDEN (known only to Ada): Secret','INTERIOR [PRIVATE | owner: Ada | known: Ada]: Lasting intent.', 'ECHO {bad}',marker({quote:'Время пришло!'}),marker({source:'previous_user'}),'~~~',marker(),'~~~'].join('\n')));
 const old=readPsycheAnnotations(record,recapEnvelope(record.mes));assert.equal(old.warnings.length,0);
 const v=await inspectRecaps(state(),[record,row(turn()+' trailer',2),{...row(turn(),3),is_user:true},{...row(turn(),4),extra:{excludeFromContext:true}}],4);
 assert.equal(v.psyche,1);assert.equal(v.echoes,0);assert.equal(v.recaps,1);
 assert.deepEqual(v.issues.map(w=>w.code),['psyche-plain','echo-json','echo-mismatch','echo-source','recap-envelope']);
 assert.doesNotMatch(JSON.stringify(v),/Ada|Bea|Secret|Время|Lasting/);
});
test('Scan and recovery verify active swipes, protected tail, previous user, receipts, undo and revision lock',async t=>{
 const root=await mkdtemp(join(tmpdir(),'recap-scan-'));t.after(()=>rm(root,{force:true,recursive:true}));
 const n=createNarrative(root,createLibrary(root));
 let v=await n.create({title:'Scan',text:turn()});const id=v.id;
 const change=async data=>{v=await n.mutate(id,{revision:v.revision,...data})};
 const act=async action=>{await change({op:'memory',action});return (await n.memory(id)).memory};
 const scan=async()=> (await n.memoryPage(id,v.revision,'recapDiagnostics',{offset:0,limit:64})).report;
 await change({op:'append',role:'user',text:line});
 await change({op:'append',text:turn(marker({source:'previous_user'}),'They listened.')});
 await change({op:'append',text:turn()});
 await act({type:'settings',mode:'chronicle',recent:1,budget:24000});
 const snapshot=await n.snapshot(id),a=await scan();assert.equal(a.missing,2);assert.equal(a.recent,1);
 assert.deepEqual(a.messages,[1,3]);assert.equal((await n.snapshot(id)).revision,v.revision);
 const action={type:'evidence-recover-echoes',messages:a.messages};
 await assert.rejects(act({...action,messages:[4]}),e=>e.status===409);
 await change({op:'alternate',message:snapshot.rowIds[0],text:'Other scene'});
 assert.equal((await scan()).missing,1);
 await assert.rejects(n.mutate(id,{op:'memory',action,revision:snapshot.revision}),e=>e.status===409);
 await change({op:'undo'});const s=await act(action);
 assert.deepEqual(s.candidates.map(c=>c.message),[1,2]);
 assert(s.candidates.every(c=>c.recoveryPending&&c.hidden&&c.origin==='model'));
 assert.equal(s.facts.length,0);assert.equal(s.evidenceChecks.length,0);
 assert.equal((await scan()).known,2);
 assert.equal((await act(action)).candidates.length,2);
 await act({type:'evidence-review',items:[{id:s.candidates[0].id,decision:'reject'}]});
 assert.equal((await scan()).missing,0);
 assert.equal((await act(action)).candidates.length,1);
 await act({type:'evidence-config',genesis:false,anima:true});
 await assert.rejects(act(action),e=>e.status===409);
});
test('Recovery is bounded and respects existing facts, quarantine, manual refusals and opt-out',async()=>{
 const rows=Array.from({length:56},(_,i)=>row(turn(),i+1)),refs=rows.map(r=>r._memoryRef);
 const read=async ref=>rows[refs.indexOf(ref)];
 const s=await memoryAction(state(),{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[]},refs,read);
 const reviewed=await memoryAction(s,{type:'evidence-review',items:[{id:s.candidates[0].id,decision:'reject'}]},refs,read);
 reviewed.facts.push({...s.candidates[0],source:refs[1]});
 reviewed.evidenceQuarantine.push({...s.candidates[0],source:refs[2]});
 const scan=await inspectRecaps(reviewed,rows,rows.length);
 assert.equal(scan.known,3);assert.equal(scan.missing,52);assert.equal(scan.messages.length,50);
 assert.equal(scan.issues[0].positions.length,12);
 const a={type:'evidence-recover-echoes',messages:scan.messages};
 const after=await memoryAction(reviewed,a,refs,read);
 assert.equal(after.candidates.length,50);assert.deepEqual(after.facts,reviewed.facts);
 assert.equal((await inspectRecaps(after,rows,rows.length)).missing,2);
 await assert.rejects(memoryAction({...reviewed,memoryPaused:true},a,refs,read));
 await assert.rejects(memoryAction(reviewed,{...a,messages:[...scan.messages,54]},refs,read));
});

test('Unmarked private diary is recoverable through the existing local scan without duplicate candidates or public knowledge',async()=>{
 const quote='Среди⠀морозных окон этот маленький свет оказался надеждой.';
 const source=row('<ru>Ада достала дневник.\n[DIARY]\n{diary|2 марта|'+quote+'|Дом|А.}\nАда закрыла дневник.</ru><en>Ada wrote privately.</en>');
 const rows=[source,row('Next',2)],refs=rows.map(r=>r._memoryRef),read=async ref=>rows[refs.indexOf(ref)];
 const scan=await inspectRecaps(state(),rows,rows.length);assert.equal(scan.missing,1);assert.deepEqual(scan.messages,[1]);assert.doesNotMatch(JSON.stringify(scan),/надеждой/);
 const recovery={type:'evidence-recover-echoes',messages:scan.messages};
 const batch={type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[]};
 for(const action of [recovery,batch,{...batch,items:[{kind:'genesis',category:'quote',scope:'current',message:1,quote:quote.replaceAll('⠀',' '),text:'Ada wrote a reflection.',hidden:false,knows:[]}]}]){
  const pending=await memoryAction(state(),action,refs,read);assert.equal(pending.facts.length,0);assert.equal(pending.candidates.length,1);
  const c=pending.candidates[0];assert.equal(c.quote,quote);assert.equal(c.hidden,true);assert.deepEqual(c.knows,['Ада']);
  assert.equal((await inspectRecaps(pending,rows,rows.length)).missing,0);assert.equal((await memoryAction(pending,recovery,refs,read)).candidates.length,1);
  const approved=await memoryAction(pending,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'Original shows author writing her diary',confirmedKnows:['Ада'],permissionProof:[{name:'Ада',message:1,quote:'Ада достала дневник.'}]}]},refs,read);
  assert.equal(approved.facts.length,1);assert.equal(approved.facts[0].quote,quote);assert.deepEqual(approved.facts[0].knows,['Ада']);assert.equal(approved.facts[0].hidden,true);
 }
});


test('ECHO keeps the whole reviewed writing separately, backfills old archives, and only recalls it within budget on a specific cue',async()=>{
 const quote='Среди⠀морозных окон этот маленький свет оказался надеждой.';
 const opening='Первый абзац: '+('Над домом вечерняя тишина. '.repeat(35)).trimEnd();
 const full=opening+'\n\n'+quote;
 const source=row('<ru>Ада достала дневник.\n[DIARY]\n{diary|2 марта|'+full+'|Дом|А.}\nАда закрыла дневник.</ru><en>Ada wrote privately.</en>');
 const rows=[source,row('Next',2)],refs=rows.map(r=>r._memoryRef),read=async ref=>rows[refs.indexOf(ref)];
 const action={type:'evidence-recover-echoes',messages:[1]};
 const pending=await memoryAction(state(),action,refs,read),c=pending.candidates[0];
 assert.equal(c.quote,quote);assert.equal(c.echoDocument,undefined);
 const approved=await memoryAction(pending,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'She privately wrote the diary.',confirmedKnows:['Ада'],permissionProof:[{name:'Ада',message:1,quote:'Ада достала дневник.'}]}]},refs,read);
 const f=approved.facts[0];assert.equal(f.quote,quote);assert.deepEqual(f.echoDocument,{kind:'diary',body:full,date:'2 марта',place:'Дом',signature:'А.',author:'Ада'});
 assert.equal((await inspectRecaps(approved,rows,rows.length)).documentsMissing,0);
 const normal=projectMemory(approved,rows,'','Ада пошла домой.');
 assert.equal(normal.blocks.some(b=>b.source==='memory:echo-writing'),false);
 assert.match(normal.blocks.map(b=>b.content).join('\n'),/маленький свет оказался надеждой/);
 assert(!normal.blocks.some(b=>b.content.includes(opening)));
 const recalled=projectMemory(approved,rows,'','Ада перечитала свой дневник.');
 const block=recalled.blocks.find(b=>b.source==='memory:echo-writing');assert(block);assert.match(block.content,/HIDDEN · KNOWS: Ада/);
 const data=JSON.parse(block.content.split('\n')[2]);assert.equal(data.body,full);assert.equal(data.signature,'А.');assert(recalled.tokens<=approved.budget);
 assert(!projectMemory(approved,rows,'','Борис перечитал дневник.').blocks.some(b=>b.source==='memory:echo-writing'));
 assert(!projectMemory({...approved,budget:1000},rows,'','Ада перечитала дневник.').blocks.some(b=>b.source==='memory:echo-writing'));
 const {echoDocument,...old}=f,legacy={...approved,facts:[old]};
 const report=await inspectRecaps(legacy,rows,rows.length);assert.equal(report.documentsMissing,1);assert.equal(report.missing,0);assert.deepEqual(report.messages,[1]);
 const backfilled=await memoryAction(legacy,action,refs,read);assert.equal(backfilled.candidates.length,0);assert.equal(backfilled.facts.length,1);assert.equal(backfilled.facts[0].id,f.id);assert.deepEqual(backfilled.facts[0].echoDocument,echoDocument);
 assert.equal(backfilled.evidenceReport.results[0].status,'document-archived');
 const repeated=await memoryAction(backfilled,action,refs,read);assert.equal(repeated.evidenceReport.results.length,0);
 const altered=[{...source,_memoryRef:{...source._memoryRef,hash:'changed'}},rows[1]];assert(!projectMemory(backfilled,altered,'','Ада перечитала дневник.').blocks.some(b=>b.source==='memory:echo-writing'));
});


test('language metadata for an already archived ECHO is backfilled locally with no invented default',async()=>{
 const quote='Однажды⠀этот свет поможет мне вспомнить дорогу домой.';
 const source=row('<ru>Ада достала блокнот.\n[DIARY]\n{diary|2 марта|'+quote+'|Дом|А.}\nАда закрыла блокнот.</ru><en>In⠀Japanese,⠀she⠀wrote⠀a⠀short⠀entry.</en>');
 const rows=[source,row('Next',2)],refs=rows.map(r=>r._memoryRef),read=async ref=>rows[refs.indexOf(ref)];
 const action={type:'evidence-recover-echoes',messages:[1]};
 const pending=await memoryAction(state(),action,refs,read),c=pending.candidates[0];
 const approved=await memoryAction(pending,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'The writer is confirmed.',confirmedKnows:['Ада'],permissionProof:[{name:'Ада',message:1,quote:'Ада закрыла блокнот.'}]}]},refs,read);
 const f=approved.facts[0];assert.equal(f.echoDocument.inWorldLanguage,'Japanese');assert.equal(f.echoDocument.languageEvidence.basis,'recap');
 const {inWorldLanguage,languageEvidence,...prior}=f.echoDocument;
 const old={...approved,facts:[{...f,echoDocument:prior}]};
 const report=await inspectRecaps(old,rows,rows.length);assert.equal(report.documentsMissing,1);
 const after=await memoryAction(old,action,refs,read);assert.equal(after.candidates.length,0);assert.equal(after.facts[0].id,f.id);assert.deepEqual(after.facts[0].echoDocument,f.echoDocument);
 const normal=projectMemory(after,rows,'','Ада пошла домой.');assert(normal.blocks.some(b=>b.content.includes('IN-WORLD WRITING LANGUAGE: Japanese (declared in recap; not independently verified)')));assert(!normal.blocks.some(b=>b.source==='memory:echo-writing'));
});

test('Living hand reserves a fitting original ECHO only for a genuine writing cue under pressure',async()=>{
 const quote='Среди морозных окон этот маленький свет оказался надеждой.';
 const body='Над домом вечерняя тишина.\n\n'+quote;
 const source=row('<ru>Ада достала дневник.\n[DIARY]\n{diary|2 марта|'+body+'|Дом|А.}\nАда закрыла дневник.</ru><en>Ada wrote privately.</en>');
 const rows=[source,...Array.from({length:320},(_,i)=>row('Ада сохранила воспоминание номер '+i+'.',i+2)),row('Next',322)];
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows[refs.indexOf(ref)];
 const pending=await memoryAction(state(),{type:'evidence-recover-echoes',messages:[1]},refs,read),c=pending.candidates[0];
 const approved=await memoryAction(pending,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'Private diary',confirmedKnows:['Ада'],permissionProof:[{name:'Ада',message:1,quote:'Ада достала дневник.'}]}]},refs,read);
 const facts=rows.slice(1,-1).map((r,i)=>({id:'extra_'+i,kind:'genesis',scope:'current',category:'event',hidden:false,knows:[],message:i+2,source:r._memoryRef,quote:r.mes,text:'Ада перечитала дневник, вспоминая отдельное событие '+i+'. '+('Давнее воспоминание о зимнем вечере. '.repeat(8))}));
 const memory={...approved,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},worldPulseEnabled:false,facts:[...approved.facts,...facts]};
 const before=JSON.stringify(memory),measure=s=>Math.ceil(Buffer.byteLength(s,'utf8')/3)+6;
 const opts={adaptiveMandatoryBudget:true,deckPressure:true,sceneText:'Ада перечитала дневник.'};
 const p=projectMemory(memory,rows,'','Ада перечитала дневник.',null,measure,null,opts);
 assert(p.evidence.composer.echoWritingReserve>0);assert(p.evidence.composer.deferred>0);
 const block=p.blocks.find(b=>b.source==='memory:echo-writing');assert(block);assert.equal(JSON.parse(block.content.split('\n')[2]).body,body);assert(p.tokens<=memory.budget);
 const q=projectMemory(memory,rows,'','Борис перечитал дневник.',null,measure,null,{...opts,sceneText:'Борис перечитал дневник.'});
 assert.equal(q.evidence.composer.echoWritingReserve,0);assert(!q.blocks.some(b=>b.source==='memory:echo-writing'));assert.equal(JSON.stringify(memory),before);
});
