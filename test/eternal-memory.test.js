import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,inspectNavigator,projectMemory,LIVING_NARRATIVE_DOCTRINE,LIVING_LAYER_IDENTITY,AUDIENCE_NARRATIVE_RULES} from '../lib/memory-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {navigatorHierarchy} from '../lib/navigator-hierarchy.js';
const ref=i=>({id:'r'+i,hash:'h'+i}),row=(i,mes)=>({mes,_memoryRef:ref(i)}),rows=[row(0,'Ada promised to return.'),row(1,'Ada returned with the lantern.'),row(2,'Tail')],refs=rows.map(r=>r._memoryRef),read=async r=>rows.find(x=>x._memoryRef.id===r.id);
const item={kind:'genesis',message:2,quote:rows[1].mes,text:'Ada returned as promised with the lantern.',scope:'current',category:'event',support:[{message:1,quote:rows[0].mes}],hidden:true,knows:['Ada']};
test('multi-source review is atomic; stale secondary source blocks projection and search',async()=>{
 const state={...emptyMemory(),mode:'chronicle',recent:1,stableConfig:{enabled:true,recallBudget:0,maxRecall:0}};
 await evidenceAction(state,{type:'evidence-batch',from:1,to:2,items:[item]},refs,read);
 assert.equal(state.candidates.length,1);const id=state.candidates[0].id;
 const stale=[{...ref(0),hash:'changed'},...refs.slice(1)];
 await evidenceAction(state,{type:'evidence-review',items:[{id,decision:'approve'}]},stale,read);assert.equal(state.facts.length,0);assert.equal(state.candidates.length,1);
 await evidenceAction(state,{type:'evidence-review',items:[{id,decision:'approve'}]},refs,read);assert.equal(state.facts.length,1);assert.equal(state.facts[0].support.length,1);
 const good=projectMemory(state,rows);assert(!good.blocked);assert(good.blocks.some(b=>b.content.includes('HIDDEN · KNOWS: Ada')));
 const n=inspectNavigator(state,rows,'lantern');assert.equal(n.hits[0].proof.length,2);assert.equal(n.hits[0].proof[1].number,1);
 const changed=[{...rows[0],_memoryRef:stale[0]},...rows.slice(1)];assert(projectMemory(state,changed).blocked);assert.equal(inspectNavigator(state,changed,'lantern').hits.length,0);
 assert.equal(inheritStableMemory(state,stale).facts.length,0);assert.equal(inheritStableMemory(state,refs).facts.length,1);
});
test('support cannot point outside extraction range, forward, or reuse primary',async()=>{
 for(const bad of [{...item,support:[{message:2,quote:rows[1].mes}]},{...item,support:[{message:1,quote:'invented'}]}]){
  const s=emptyMemory();await evidenceAction(s,{type:'evidence-batch',from:1,to:2,items:[bad]},refs,read);assert.equal(s.candidates.length,0);assert.equal(s.evidenceReport.results[0].status,'rejected');
 }
 const s=emptyMemory();await evidenceAction(s,{type:'evidence-batch',from:2,to:2,items:[item]},refs,read);assert.equal(s.candidates.length,0);
});
test('hierarchy does not duplicate overlapping epoch memberships or pretend gaps are contiguous',()=>{
 const accepted=[{v:{id:'a',title:'First'},start:0,end:2},{v:{id:'b',title:'Second'},start:9,end:11},{v:{id:'c',title:'Third'},start:19,end:20}],epochs=[{id:'e',title:'Winter',volumes:['a','b']},{id:'f',title:'Spring',volumes:['b','c']}];
 const hits=[{id:'1',volume:'a',score:4},{id:'2',volume:'b',score:3},{id:'3',volume:'c',score:2},{id:'4',volume:null,score:1}];
 const h=navigatorHierarchy(accepted,epochs,hits);assert.deepEqual(h.issues,[{volume:'b',reason:'ambiguous-epoch-membership'}]);assert.equal(h.groups.flatMap(g=>g.volumes.flatMap(v=>v.hits)).length,4);assert.equal(h.groups.find(g=>g.id==='unassigned').volumes.find(v=>v.id==='b').from,10);
});

test('editing unrelated candidate fields cannot silently rebind stale supporting source',async()=>{const state=emptyMemory();await evidenceAction(state,{type:'evidence-batch',from:1,to:2,items:[item]},refs,read);const c=state.candidates[0];const stale=[{...ref(0),hash:'changed'},...refs.slice(1)];const {support,...edit}=item;await assert.rejects(evidenceAction(state,{...edit,type:'evidence-edit',id:c.id},stale,read));assert.equal(state.candidates[0].support[0].source.hash,ref(0).hash)});


import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {placeSceneRecall,eternalCore,adaptiveRecall,ledgerSnapshot,persistLedgerIndex} from '../lib/eternal-memory.js';

test('Eternal Core classifies protected verified records and unresolved states',()=>{
 const active=[{id:'s',hidden:true,kind:'genesis',category:'event'},{id:'w',kind:'genesis',scope:'current',category:'world'},{id:'a',kind:'anima',scope:'current'},{id:'u',kind:'genesis',uncertainty:'unknown'},{id:'e',kind:'genesis',category:'event'}];
 const core=eternalCore(active,[{id:'unknown'},{id:'a'}]);
 assert.deepEqual([...core.ids],['s','w','a','u','unknown']);
 assert.deepEqual(core.counts,{restricted:1,world:1,continuity:1,uncertain:1,unknown:1});
});

test('Adaptive Budget maximizes recall relevance within exact slack and count',()=>{
 const c=[{cost:9,score:9},{cost:5,score:7},{cost:4,score:6},{cost:100,score:999}];
 assert.deepEqual(adaptiveRecall(c,{budget:9,max:2}).indices,[1,2]);
 assert.deepEqual(adaptiveRecall(c,{budget:9,max:1}).indices,[0]);
 assert.deepEqual(adaptiveRecall(c,{budget:0,max:3}).indices,[]);
 assert.deepEqual(adaptiveRecall(c,{budget:9,max:0}).indices,[]);
 const r=adaptiveRecall(c,{budget:8,max:2});assert(r.cost<=8);assert.deepEqual(r.indices,[1]);
 assert.deepEqual(adaptiveRecall([{cost:4,score:2},{cost:3,score:2}],{budget:4,max:1}).indices,[1]);
});

test('Astral Ledger index is local, source-bound, checksummed and contains no raw secret text',t=>{
 const root=mkdtempSync(join(tmpdir(),'astral-ledger-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const storage={root,story:'a'.repeat(32)};
 const f={id:'secret',kind:'genesis',scope:'current',hidden:true,text:'Private assertion here',quote:'Private original here',source:{id:'row',hash:'hash'},permissionProof:[{name:'Private name here',quote:'Private permission here',source:{id:'row',hash:'hash'}}]};
 const state={facts:[f],candidates:[],evidenceQuarantine:[],evidenceAuditLog:[{id:f.id,status:'approved',reason:'Private reason here'}]};
 const projection={active:[f],historical:[],conflicts:[]};
 const snapshot=ledgerSnapshot(state,[f],projection);
 assert.equal(snapshot.facts[0].status,'active');
 assert.equal(persistLedgerIndex(snapshot,storage).state,'updated');
 assert.equal(persistLedgerIndex(snapshot,storage).state,'current');
 const path=join(root,'astral-index',storage.story,'ledger.json'),raw=readFileSync(path,'utf8');
 assert.doesNotMatch(raw,/Private (assertion|original|name|permission|reason) here/);
 assert.equal(JSON.parse(raw).snapshot.facts[0].source.source.id,'row');
 writeFileSync(path,'{}');
 assert.equal(persistLedgerIndex(snapshot,storage).state,'updated');
 const next=ledgerSnapshot({...state,facts:[]},[],{active:[],historical:[],conflicts:[]});
 assert.equal(persistLedgerIndex(next,storage).state,'updated');
 assert.equal(JSON.parse(readFileSync(path,'utf8')).snapshot.facts.length,0);
 assert.equal(persistLedgerIndex(snapshot,{root,story:'../bad'}).state,'not-configured');
});

test('branch memory never delivers unverified future audit commentary in either composer mode',()=>{
 const history=[row(0,'Ada plans to visit the library.'),row(1,'Current scene.')];
 const fact={id:'plan',kind:'anima',scope:'current',category:'obligation',slot:'obligation:ada_library',text:history[0].mes,quote:history[0].mes,message:1,source:ref(0),hidden:true,knows:['Ada'],historyOnly:true,lifecycle:'unknown',uncertainty:'Message 272 says the library burned down.',auditRevision:{reason:'Future review commentary'}};
 const genesis={id:'gift',kind:'genesis',scope:'current',category:'event',text:'Ada plans to visit the library.',quote:history[0].mes,message:1,source:ref(0),hidden:false,knows:[],uncertainty:'Message 264 says the library vanished.'};
 for(const living of [false,true]){
  const state={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living,recallBudget:0,maxRecall:0},facts:[fact,genesis]};
  const before=JSON.stringify(state),branch=inheritStableMemory(state,history.map(r=>r._memoryRef)),branchBefore=JSON.stringify(branch);
  const projection=projectMemory(branch,history,'','library');
  const text=projection.blocks.map(b=>b.content).join('\n');
  assert.match(text,/UNKNOWN STATE/);assert.match(text,/obligation:ada_library/);
  assert.match(text,/Subsequent state is not established by verified evidence/i);
  assert.match(text,/UNKNOWN AS OF REVIEW/);
  assert.doesNotMatch(text,/Message 27[2]|Message 264|burned down|vanished|Future review commentary/);
  assert.equal(JSON.stringify(state),before);assert.equal(JSON.stringify(branch),branchBefore);
  assert.equal(branch.facts.length,2);
 }
});

test('Foundation emphasis reorders exact selected lines without extra tokens or changes to membership',async()=>{
 const {livingFoundation,focusFoundation}=await import('../lib/eternal-memory.js');
 const make=(id,index,text,hidden=false)=>({id,index,line:'GENESIS · world · '+text,f:{id,kind:'genesis',category:'world',scope:'current',text,hidden,knows:hidden?['Ada']:[]}});
 const records=[make('flying',0,'Ada won a flying trophy.'),make('garden',1,'Ada tends a garden.'),make('private',2,'Secret archive.',true),make('music',3,'Ada plays piano.')];
 const before=JSON.stringify(records),measure=s=>s.length;
 const base=livingFoundation(records,measure,24000);
 const focused=focusFoundation(base,records,new Map([['flying',5],['private',9]]),measure);
 assert.deepEqual([...focused.ids],[...base.ids]);
 assert.deepEqual(focused.diagnostics.sceneFocusedIds,['flying']);
 assert(focused.content.indexOf(records[0].line)>focused.content.indexOf(records[3].line));
 assert.equal(focused.content.split(records[0].line).length-1,1);
 assert(!focused.content.includes('Secret archive.'));
 assert(focused.diagnostics.tokens<=base.diagnostics.tokens);
 assert.equal(JSON.stringify(records),before);
 assert.equal(focusFoundation(base,records,new Map([['flying',5]]),measure,{fits:()=>false}),base);
 assert.equal(focusFoundation(base,records,new Map(),measure),base);
});

test('Living Memory delivers Chronos with its fact, charges exact tokens, and rolls back abandoned awareness sources',async()=>{
 const {awarenessVersion}=await import('../lib/chronos.js');
 const first=row(0,'<ru>Imelda recommended the ash broom to Anne.</ru><en>Imelda gave Anne advice.</en>');
 const fact={id:'ash',kind:'genesis',category:'world',scope:'current',hidden:false,knows:[],text:'Imelda recommended the ash broom to Anne.',source:first._memoryRef,quote:'Imelda recommended the ash broom to Anne.'};
 const version=awarenessVersion(fact),learned='Anne told Sebastian about the ash broom.',forgot='Sebastian explicitly forgot the conversation.';
 const second=row(1,'<ru>'+learned+'</ru><en>Anne spoke to Sebastian.</en>');
 fact.individualAwareness=[{version,subject:'Sebastian',state:'known',basis:'told',source:second._memoryRef,quote:learned}];
 const third=row(2,'<ru>'+forgot+'</ru><!--SC_WORLD_DELTA '+JSON.stringify([{op:'AWARENESS',version,subject:'Sebastian',state:'unavailable',basis:'explicit-forgetting',quote:forgot}])+'-->\n<en><details><summary>recap</summary>Sebastian forgot.</details></en>');
 const state={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[fact]};
 const before=JSON.stringify(state),measure=s=>Math.ceil(s.length/4);
 const project=history=>projectMemory(state,history,'','ash broom recommendation',null,measure);
 const p=project([first,second,third]),block=p.blocks.find(b=>b.source==='memory:verified');
 assert(!p.blocked);assert(block);assert(block.content.includes(fact.text+' · CHRONOS '));
 assert(block.content.includes('"Sebastian","known","m2"'));
 assert(block.content.includes('"Sebastian","unavailable","m3"'));
 assert.equal(p.evidence.chronos.reviewed,1);assert.equal(p.evidence.chronos.provisional,1);
 assert(p.evidence.chronos.tokens>0&&p.evidence.chronos.tokens<=800);
 assert(p.tokens<=state.budget);assert.equal(p.tokens,p.blocks.reduce((n,b)=>n+measure(b.content),0));
 const reverted=project([first,second]);
 assert(reverted.blocks.some(b=>b.content.includes('"Sebastian","known","m2"')));
 assert(!reverted.blocks.some(b=>b.content.includes('"Sebastian","unavailable"')));
 const earlier=project([first]);
 assert(!earlier.blocks.some(b=>b.content.includes('"Sebastian","known"')));
 assert(!earlier.blocked);assert.equal(JSON.stringify(state),before);
 const paused=projectMemory({...state,worldPulseEnabled:false},[first,second,third],'','ash broom recommendation',null,measure);
 assert(!paused.blocks.some(b=>b.content.includes('[CHRONOS · individual awareness]')));
});

test('Eternal Doctrine is fixed generation guidance, outside the memory hand and charged exactly once',()=>{
 const history=[row(0,'Ada gave Rowan the blue scarf.'),row(1,'Current scene.')];
 const fact={id:'gift',kind:'genesis',category:'event',scope:'current',hidden:true,knows:['Ada','Rowan'],text:history[0].mes,quote:history[0].mes,message:1,source:ref(0)};
 const state={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[fact]};
 const measure=s=>Math.ceil(s.length/4),counter={estimate:measure,method:'fixture'},before=JSON.stringify(state);
 const project=m=>projectMemory(m,history,'','blue scarf',null,measure);
 const compileScene=(memory,extra={})=>compile({rows:history,memory,preset:defaultPreset(),draft:'blue scarf',settings:{context:100000,output:8000},...extra},counter);
 const bare=project(state);
 assert(!bare.blocked);assert(bare.blocks.some(b=>b.content.includes(fact.text)));
 assert(!bare.blocks.some(b=>b.content.includes(LIVING_NARRATIVE_DOCTRINE)||b.content.includes(LIVING_LAYER_IDENTITY)));
 assert.equal(bare.tokens,bare.blocks.reduce((n,b)=>n+measure(b.content),0));
 for(const memory of [state,{...state,budget:Math.max(256,bare.tokens+128)}]){
  const p=compileScene(memory),wire=p.messages.map(b=>b.content).join('\n');
  assert(!p.blocked,p.warnings.join('; '));
  for(const [source,rule] of [['memory:narrative-instruction',LIVING_NARRATIVE_DOCTRINE],['memory:layer-identity-instruction',LIVING_LAYER_IDENTITY]]){
   assert.equal(wire.split(rule).length-1,1);assert.equal(p.trace.filter(t=>t.source===source).length,1);
   assert.equal(p.trace.find(t=>t.source===source).estimatedTokens,measure(rule));
  }
  assert(wire.includes('HIDDEN · KNOWS: Ada, Rowan'));
  // Character-specific evidence is now enforced by the dedicated audience
  // doctrine: narrator access and unsupported guesses do not establish knowledge.
  const audience=p.messages[p.trace.findIndex(t=>t.source==='memory:divergence-instruction')]?.content;
  assert.ok(audience.includes(AUDIENCE_NARRATIVE_RULES));
  assert.match(audience,/Audience restrictions override duplicates, recaps and links until actual disclosure or acquisition/);
  assert.match(audience,/At the exact beat an NPC speaks, acts, thinks or suspects/);
  assert.match(audience,/Scene\/POV cuts \(MEANWHILE\) transfer no knowledge/);
  assert.match(audience,/Later reveals never justify earlier awareness; never invent offscreen acquisition/);
  assert.equal(p.trace.filter(t=>t.source==='memory:divergence-instruction').length,1);
  assert(wire.includes('NARRATIVE PROGRESSION: When returning to an established activity, use its completed stages and unresolved challenges as the starting point.'));
  assert(wire.includes('not merely the props or wording of an earlier scene.'));
  assert(wire.includes('Review, routine, setbacks and deliberate repetition remain natural when justified by the situation;'));
  assert(wire.includes('Past possession does not prove current possession or exclude another instance.'));
  assert(wire.includes('Do not invent prior milestones, force advancement, assume success or choose the player character’s actions.'));
  assert(wire.includes('CHRONOS / CHRONOS HISTORICAL = individual awareness, not world truth'));
  assert(wire.includes('Historical context is not present state; narrator access is not character access; relevance is not proof.'));
  assert.equal(p.memory.evidence.narrativeDoctrine.reason,'mandatory-context');
  assert.equal(p.memory.evidence.layerIdentity.reason,'mandatory-context');
  assert(p.budget.layers.other>=measure(LIVING_NARRATIVE_DOCTRINE)+measure(LIVING_LAYER_IDENTITY));
  assert.equal(p.budget.memoryBudget.delivered,p.budget.layers.archive+p.budget.layers.verified+p.budget.layers.worldPulse+p.budget.layers.psyche+p.budget.layers.recall);
  assert(p.budget.memoryBudget.delivered<=memory.budget);
  assert.equal(p.budget.estimated,p.messages.reduce((n,b)=>n+measure(b.content),0));
 }
 for(const p of [compileScene({...state,stableConfig:{...state.stableConfig,living:false}}),compileScene({...state,memoryPaused:true}),compileScene(state,{utilityMode:true})]){
  assert(!p.messages.some(b=>b.content.includes(LIVING_NARRATIVE_DOCTRINE)||b.content.includes(LIVING_LAYER_IDENTITY)));
 }
 assert.equal(JSON.stringify(state),before);
});

test('scene recall moves only already selected exact historical excerpts after other memory, without duplication or budget expansion',()=>{
 const line='[ARCHIVED EXCERPT · volume · m9 · exact selected original prose · historical narrator context, not current state or disclosure]\nAlice placed her brass compass in her satchel.\n[/ARCHIVED EXCERPT]';
 const verified={role:'system',source:'memory:verified',content:'[VERIFIED MEMORY]\nHIDDEN: narrator only.\n'+line+'\nPRIVATE VERIFIED FACT\n[/VERIFIED MEMORY]'},pulse={role:'system',source:'memory:world-pulse',content:'World state unchanged.'},psyche={role:'system',source:'memory:psyche',content:'Attributed feelings.'};
 const blocks=[verified,pulse,psyche],r={id:'source',index:9,archiveFragment:true,archiveForeground:true,originalExcerpt:true,line,score:12};
 const measure=s=>s.length+6,original=blocks.reduce((n,b)=>n+measure(b.content),0);
 const result=placeSceneRecall(blocks,[r],{measure,budget:original+10});
 assert.equal(result.blocks.at(-1).source,'memory:scene-recall');assert.equal(result.blocks.at(-1).content,line);
 assert.equal(result.blocks[0].content,verified.content.replace('\n'+line+'\n','\n'));
 assert.deepEqual(result.blocks.slice(1,3),[pulse,psyche]);
 assert.equal(result.blocks.map(b=>b.content).join('\n').split(line).length-1,1);
 assert.equal(result.total,result.blocks.reduce((n,b)=>n+measure(b.content),0));assert(result.total<=original+10);
 assert.equal(result.diagnostics.selected,1);
 for(const test of [
  {records:[r],budget:original},
  {records:[r],budget:original+10,reserve:10},
  {records:[{...r,archiveForeground:false}],budget:original+10},
  {records:[{...r,line:line+'\n[LATER JOURNAL OUTCOME]'}],budget:original+10},
  {records:[r],blocks:[verified,{...pulse,content:line}],budget:original+500}
 ]){
  const b=test.blocks??blocks,c=placeSceneRecall(b,test.records,{measure,budget:test.budget,reserve:test.reserve??0});
  assert.deepEqual(c.blocks,b);assert.equal(c.diagnostics.selected,0);
 }
 assert.equal(verified.content.includes(line),true);
});
