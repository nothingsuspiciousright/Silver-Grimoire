import test from 'node:test';
import assert from 'node:assert/strict';
import {composeLivingFacts,balanceLivingMemory,livingFoundation,homeostaticRecords,compactLifecycle,compactVeilRecords} from '../lib/eternal-memory.js';
import {emptyMemory,projectMemory,LIVING_NARRATIVE_DOCTRINE,LIVING_LAYER_IDENTITY} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';

test('living composer preserves protected records, swaps relevant history, and leaves storage unchanged',()=>{
 const rows=Array.from({length:8},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'f'+i,kind:'genesis',category:'event',scope:'current',text,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const facts=[fact(0,'World rule remains unchanged',{category:'world'}),fact(1,'Hidden secret remains restricted',{hidden:true,knows:['A']}),fact(2,'Lantern quartz '+('lantern '.repeat(95))),fact(3,'Garden rose '+('garden '.repeat(95))),fact(4,'Active relationship',{category:'relationship'}),fact(5,'The letter remains unopened',{kind:'anima',slot:'object:letter',category:'object'})];
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:1800,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts};
 const before=structuredClone(s), measure=t=>String(t).length;
 const first=projectMemory(s,rows,'','lantern quartz',null,measure,null,{adaptiveMandatoryBudget:true});
 const second=projectMemory(s,rows,'','garden rose',null,measure,null,{adaptiveMandatoryBudget:true});
 for(const result of [first,second]){
  assert(!result.blocks.some(b=>b.content.includes(LIVING_NARRATIVE_DOCTRINE)||b.content.includes(LIVING_LAYER_IDENTITY)));
  assert.equal(result.tokens,result.blocks.reduce((n,b)=>n+measure(b.content),0));
 }
 for(const result of [first,second]){
  const text=result.blocks.map(b=>b.content).join('\n');
  assert.match(text,/World rule remains unchanged/);assert.match(text,/HIDDEN · KNOWS: A/);assert.match(text,/Active relationship/);assert.match(text,/The letter remains unopened/);
  assert.equal(result.evidence.composer.deferred,1);assert(result.tokens<=s.budget);
 }
 assert(first.blocks.some(b=>b.content.includes('Lantern quartz')));assert(!first.blocks.some(b=>b.content.includes('Garden rose')));
 assert(second.blocks.some(b=>b.content.includes('Garden rose')));assert(!second.blocks.some(b=>b.content.includes('Lantern quartz')));
 assert.deepEqual(s,before);
});
test('composer never removes protected records when their budget is too small',()=>{
 const render=(base,selected)=>[...base,...selected.map(r=>r.line)].join('\n'),measure=s=>s.length;
 const result=composeLivingFacts({protectedLines:['protected'],optionalRecords:[{id:'a',line:'optional',score:10,index:1}],render,measure,target:4,fixed:2});
 assert.equal(result.content,'protected');assert.equal(result.diagnostics.protectedOverflow,7);assert.equal(result.diagnostics.deferred,1);
});

test('living chronicle cools only numbered historical events, recalls by scene and preserves other sections',async()=>{
 const {archiveProjection,livingVolumeProjection}=await import('../lib/stable-memory.js');
 const measure=t=>String(t).length;
 const old={id:'old',title:'Old',from:1,to:5,source:[{id:'a'}],text:'# Entities\nFoundation remains.\n# Narrative Chronicle\n- Arrival [1]\n- Lantern quartz '+('lantern '.repeat(65))+'[2]\n- Garden rose '+('garden '.repeat(65))+'[3]\n- A promise remains [4]\n- Departure [5]\n# Hidden Knowledge\nA secret remains restricted.\n# Unresolved Threads\nA pending matter remains.'};
 const latest={id:'new',title:'New',from:6,to:6,source:[{id:'b'}],text:'Latest scene stays intact.'};
 const accepted=[{v:old,start:0,end:5},{v:latest,start:5,end:6}];
 const s={...emptyMemory(),mode:'chronicle',budget:1600,stableConfig:{enabled:true,living:true,recallBudget:900,maxRecall:1},volumes:[old,latest]};
 const snapshot=structuredClone(s);
 const p=archiveProjection(s,accepted,'lantern quartz',[],null,[],measure),q=archiveProjection(s,accepted,'garden rose',[],null,[],measure);
 const body=p.blocks.map(b=>b.content).join('\n');
 assert.match(body,/Foundation remains/);assert.match(body,/A secret remains restricted/);assert.match(body,/A promise remains/);assert.match(body,/Latest scene stays intact/);
 assert.match(body,/Arrival/);assert.match(body,/Departure/);assert(!body.includes('Lantern quartz'));assert(!body.includes('Garden rose'));
 assert.equal(p.diag.living.coldFullVolumes,1);assert.equal(p.diag.living.deferredEvents,2);
 assert(p.optional.some(b=>b.content.includes('Lantern quartz')));assert(q.optional.some(b=>b.content.includes('Garden rose')));
 assert.deepEqual(s,snapshot);
 assert.equal(livingVolumeProjection({...old,text:'# Narrative Chronicle\n- one [1]\n- two [2]\ncontinuation\n- three [3]'},0,5),null);
 assert.equal(livingVolumeProjection({...old,text:'# Narrative Chronicle\n- one [1]\n- two [99]\n- three [3]'},0,5),null);
});

test('living balance ranks facts and recalls together and lends unused recall space back to facts',()=>{
 const render=(base,selected)=>[...base,...selected.map(r=>r.line)].join(''),measure=s=>s.length;
 const facts=[{id:'f',line:'123456',score:3,index:1},{id:'g',line:'abcd',score:2,index:2}];
 const recall={id:'r',cost:5,score:9};
 const p=balanceLivingMemory({protectedLines:['core'],optionalRecords:facts,recalls:[recall],render,measure,target:13,fixed:0,recallBudget:9,maxRecall:2});
 assert.deepEqual(p.recallIds,['r']);assert.deepEqual(p.diagnostics.selectedIds,['g']);assert.equal(p.diagnostics.remaining,0);
 const q=balanceLivingMemory({protectedLines:['core'],optionalRecords:facts,recalls:[],render,measure,target:14,fixed:0,recallBudget:9,maxRecall:2});
 assert.deepEqual(q.diagnostics.selectedIds,['f','g']);assert.equal(q.diagnostics.recallReserve,0);
 const tiny=balanceLivingMemory({protectedLines:['core'],optionalRecords:facts,recalls:[recall],render,measure,target:3,fixed:2,recallBudget:9,maxRecall:2});
 assert.equal(tiny.content,'core');assert.equal(tiny.diagnostics.protectedOverflow,3);assert.deepEqual(tiny.recallIds,[]);
});

test('continuity ranks previous topics below current ones and expires with its source window',async()=>{
 const {continuityRank}=await import('../lib/stable-memory.js');
 const volumes=[{id:'old',title:'',text:'Sapphire pendant was given to Raven.'},{id:'new',title:'',text:'Crimson letter was delivered to Morgan.'},{id:'noise',title:'',text:'Sapphire stone.'}];
 const oldCue={text:'Raven examined the sapphire pendant.',age:1,weight:.62};
 const ranked=continuityRank('crimson letter',volumes,[],null,[oldCue]);
 assert.equal(ranked[0].volume,'new');assert(ranked.find(x=>x.volume==='old').carryOnly);
 assert(!ranked.some(x=>x.volume==='noise'));
 assert(!continuityRank('crimson letter',volumes,[],null,[]).some(x=>x.volume==='old'));
 const weaker=continuityRank('crimson letter',volumes,[],null,[{...oldCue,age:3,weight:.23}]);
 assert(weaker.find(x=>x.volume==='old').score<ranked.find(x=>x.volume==='old').score);
});

test('foundation stays bounded and independent of scene, and public overflow remains eligible for contextual recall',()=>{
 const measure=s=>s.length, rows=Array.from({length:75},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'f'+i,kind:'genesis',category:'world',scope:'current',text,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const facts=Array.from({length:65},(_,i)=>fact(i,'Historical law '+i+' '+('ordinary charter '.repeat(22))));
 // The target must genuinely overflow the residual Foundation budget. A
 // shorter record can legitimately backfill after several larger records.
 facts[64]=fact(64,'Crimson sapphire lighthouse '+('harbor '.repeat(70)));
 facts.push(fact(65,'Restricted secret remains exact',{hidden:true,knows:['Raven'],category:'secret'}),fact(66,'The letter remains unopened',{kind:'anima',category:'object',slot:'object:letter'}));
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:20000,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts};
 const before=structuredClone(s),options={adaptiveMandatoryBudget:true};
 const a=projectMemory(s,rows,'','crimson sapphire lighthouse',null,measure,null,options);
 const b=projectMemory(s,rows,'','unrelated garden',null,measure,null,options);
 for(const p of [a,b]){
  const d=p.evidence.foundation;
  assert.equal(d.budget,3000);assert(d.tokens<=3000);assert(d.deferred>0);
  assert(!d.selectedIds.includes('f64'));assert(p.tokens<=20000);
  const txt=p.blocks.map(x=>x.content).join('\n');
  assert.match(txt,/HIDDEN · KNOWS: Raven/);assert.match(txt,/The letter remains unopened/);
 }
 assert.deepEqual(a.evidence.foundation.selectedIds,b.evidence.foundation.selectedIds);
 assert(a.evidence.composer.selectedIds.includes('f64'));
 assert(!b.evidence.composer.selectedIds.includes('f64'));
 assert.match(a.blocks.map(x=>x.content).join('\n'),/Crimson sapphire lighthouse/);
 assert.doesNotMatch(b.blocks.map(x=>x.content).join('\n'),/Crimson sapphire lighthouse/);
 assert.deepEqual(s,before);
 // A shorter later law fits in the same residual space, independent of cue.
 const shortFacts=structuredClone(facts);shortFacts[64]=fact(64,'Crimson sapphire lighthouse '+('harbor '.repeat(45)));
 const short={...s,facts:shortFacts},shortBefore=structuredClone(short);
 const x=projectMemory(short,rows,'','crimson sapphire lighthouse',null,measure,null,options);
 const y=projectMemory(short,rows,'','unrelated garden',null,measure,null,options);
 assert(x.evidence.foundation.selectedIds.includes('f64'));
 assert.deepEqual(x.evidence.foundation.selectedIds,y.evidence.foundation.selectedIds);
 assert(x.evidence.foundation.tokens<=3000);assert(y.evidence.foundation.tokens<=3000);
 assert.deepEqual(short,shortBefore);
});
test('foundation can evolve with independently supported records without mutating the ledger',()=>{
 const mk=(id,index,support=[])=>({id,index,line:id+' '+('x'.repeat(140)),f:{kind:'genesis',scope:'current',category:'world',text:id,support}});
 const records=[mk('old',0),mk('new',1)];
 const measure=s=>s.length;
 const a=livingFoundation(records,measure,2000);
 assert.deepEqual([...a.ids],['old']);
 const b=livingFoundation([records[0],mk('new',1,[{source:{id:'support'}}])],measure,2000);
 assert.deepEqual([...b.ids],['new']);
 assert.equal(b.diagnostics.deferred,1);
 assert.equal(livingFoundation([{...records[0],linked:true}],measure,20000).ids.size,0);
});

test('homeostasis removes exact public duplicates only, preserving links, audiences and temporal scopes',()=>{
 const make=(id,index,extra={})=>({id,index,line:'GENESIS · world · The charter is binding.',f:{kind:'genesis',scope:'current',category:'world',text:'The charter is binding.',source:{id:'r'+index,hash:'h'+index},hidden:false,knows:[],...extra}});
 const records=[make('a',0),make('b',1,{support:[{source:{id:'w'}}]}),make('secret',2,{hidden:true,knows:['Raven']}),make('past',3,{scope:'flashback'}),{...make('linked',4),linked:true},make('belief',5,{sourceMode:'belief'}),{...make('paraphrase',6),line:'GENESIS · world · The charter still applies.'}];
 const before=structuredClone(records),p=homeostaticRecords(records);
 assert.deepEqual(p.duplicates,['a']);
 assert.deepEqual(p.records.map(x=>x.id),['b','secret','past','linked','belief','paraphrase']);
 assert.deepEqual(records,before);
});
test('homeostasis shares lifecycle guidance without losing a closure, slot or private audience',()=>{
 const closed=Array.from({length:12},(_,i)=>({slot:'obligation:'+i,text:'Exact outcome '+i,lifecycle:i%2?'cancelled':'fulfilled',hidden:i%2===0,knows:['Raven']}));
 const unresolved=[{slot:'condition:lantern',uncertainty:'Not established',hidden:true,knows:[]}];
 const a=compactLifecycle({closed,unresolved,measure:s=>s.length}),body=a.lines.join('\n');
 assert(a.saved>0);
 for(const f of closed)assert(body.includes(f.slot+' · '+f.text));
 assert.match(body,/HIDDEN · KNOWS: Raven/);assert.match(body,/HIDDEN · KNOWS: NONE CONFIRMED/);
 assert.match(body,/UNKNOWN STATE/);assert.match(body,/supersedes older open states/);assert.match(body,/do not infer disclosure/);
});
test('living layers share a bounded projection as repeated history grows, while sources remain unchanged',()=>{
 const measure=s=>s.length,rows=Array.from({length:180},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'f'+i,kind:'genesis',category:'world',scope:'current',text,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const common=Array.from({length:120},(_,i)=>fact(i,'Ancient charter is binding. '+('fixed principle '.repeat(20))));
 const facts=[...common,fact(120,'A secret remains known only to Raven.',{category:'secret',hidden:true,knows:['Raven']}),fact(121,'The sealed letter remains unopened.',{kind:'anima',category:'object',slot:'object:letter'}),...Array.from({length:30},(_,i)=>fact(122+i,'A historic scene '+i+' '+('past events '.repeat(30)),{category:'event'}))];
 // Keep a 6000-character synthetic budget for the verified-memory projection.
 // World Pulse's mandatory instruction block is independently checked below.
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:6000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts};
 const before=structuredClone(s),p=projectMemory(s,rows,'','sealed letter',null,measure,null,{adaptiveMandatoryBudget:true});
 assert.equal(p.evidence.homeostasis.exactDuplicates,119);
 assert(p.evidence.foundation.tokens<=900);assert(p.tokens<=6000);assert.equal(p.evidence.homeostasis.overflow,0);
 const content=p.blocks.map(x=>x.content).join('\n');
 assert.equal(content.split('Ancient charter is binding.').length-1,1);
 assert.match(content,/HIDDEN · KNOWS: Raven/);assert.match(content,/The sealed letter remains unopened/);
 assert(p.evidence.composer.deferred>0);assert.deepEqual(s,before);
 // The default-enabled World Pulse now has real mandatory guidance. At the
 // same character-unit budget the genuine overflow must be reported and
 // generation blocked, with original facts unchanged and no auto-expansion.
 const integrated={...s,worldPulseEnabled:true},integratedBefore=structuredClone(integrated);
 const options={adaptiveMandatoryBudget:true};
 const pressure=projectMemory(integrated,rows,'','sealed letter',null,measure,null,options);
 assert.equal(pressure.evidence.homeostasis.exactDuplicates,119);
 assert(pressure.blocks.some(b=>b.source==='memory:world-pulse'));
 assert(pressure.blocked);assert(pressure.tokens>integrated.budget);
 assert.equal(pressure.tokens,pressure.blocks.reduce((n,b)=>n+measure(b.content),0));
 assert.equal(pressure.budgetAllocation.expanded,false);
 assert.equal(pressure.budgetAllocation.effective,integrated.budget);
 assert.equal(pressure.evidence.homeostasis.overflow,pressure.tokens-integrated.budget);
 assert(pressure.notes.some(n=>n.includes('Лимит не расширен')));
 assert.deepEqual(integrated,integratedBefore);
 // All layers at the same configured 6000 in approximate token units. No
 // test or production budget inflation; each emitted block is still counted.
 const tokenMeasure=t=>Math.ceil(String(t).length/4);
 const combined=projectMemory(integrated,rows,'','sealed letter',null,tokenMeasure,null,options);
 assert.equal(combined.blocked,false);assert(combined.tokens<=integrated.budget);
 assert.equal(combined.tokens,combined.blocks.reduce((n,b)=>n+tokenMeasure(b.content),0));
 assert.equal(combined.evidence.homeostasis.exactDuplicates,119);
 assert.equal(combined.evidence.homeostasis.overflow,0);
 assert(combined.evidence.foundation.tokens<=900);
 assert(combined.blocks.some(b=>b.source==='memory:world-pulse'));
 const combinedText=combined.blocks.map(b=>b.content).join('\n');
 assert.equal(combinedText.split('Ancient charter is binding.').length-1,1);
 assert.match(combinedText,/HIDDEN · KNOWS: Raven/);assert.match(combinedText,/The sealed letter remains unopened/);
 assert(combined.evidence.composer.deferred>0);assert.deepEqual(integrated,integratedBefore);
 // Verify the full production compiler's delivery and blocking decisions,
 // not only the stand-alone projected memory.
 const compileInput={rows,memory:integrated,preset:defaultPreset(),draft:'sealed letter',settings:{context:100000,output:8000,regex:false}};
 const compiled=compile(compileInput,{estimate:tokenMeasure,method:'fixture'});
 const rejected=compile(compileInput,{estimate:measure,method:'fixture'});
 assert.equal(compiled.blocked,false);
 assert(compiled.budget.memoryBudget.delivered<=integrated.budget);
 assert.equal(compiled.budget.memoryBudget.configured,integrated.budget);
 const wire=compiled.messages.map(b=>b.content).join('\n');
 assert.equal(wire.split('Ancient charter is binding.').length-1,1);
 assert.match(wire,/HIDDEN · KNOWS: Raven/);assert.match(wire,/The sealed letter remains unopened/);
 assert.equal(rejected.blocked,true);
 assert.equal(rejected.budget.memoryBudget.effective,integrated.budget);
 assert.equal(rejected.budget.memoryBudget.expansion,0);
 assert(rejected.warnings.some(n=>n.includes('no automatic expansion')));
 assert.deepEqual(integrated,integratedBefore);
});

test('Metabolism is charged inside the same living memory budget and never edits the journal',()=>{
 const ops=Array.from({length:12},(_,i)=>({op:'ADD',id:'item_'+i,kind:'item',text:'The item '+i+' is retained.',scope:'UNSPECIFIED',known:[]}));
 const rows=[{mes:'<ru>Items are kept.</ru><!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n<en><details><summary>recap</summary>Items are kept.</details></en>',_memoryRef:{id:'r0',hash:'h0'}}];
 const s={...emptyMemory(),mode:'chronicle',budget:20000,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0}};
 const snapshot=structuredClone({s,rows}),p=projectMemory(s,rows,'','items',null,t=>t.length,null,{adaptiveMandatoryBudget:true});
 assert.equal(p.worldPulse.metabolism.format,'columnar');
 assert.equal(p.worldPulse.metabolism.activeRetained,12);
 assert(p.worldPulse.metabolism.saved>0);
 assert.equal(p.budgetAllocation.balance.worldPulse,p.blocks.find(b=>b.source==='memory:world-pulse').content.length);
 assert.equal(p.evidence.homeostasis.worldPulse.saved,p.worldPulse.metabolism.saved);
 assert.deepEqual({s,rows},snapshot);
});

test('Reconciliation keeps the newest verified public state despite obsolete support, without changing storage',()=>{
 const rows=Array.from({length:4},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const f=(id,i,text,extra={})=>({id,kind:'anima',scope:'current',category:'object',slot:'object:letter',text,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const old=f('old',1,'The letter is sealed.',{support:[{source:{id:'r0',hash:'old-hash'},quote:'Source 0',message:1}]});
 const next=f('new',2,'The letter is opened.');
 const s={...emptyMemory(),mode:'chronicle',budget:20000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[old,next]};
 const before=structuredClone(s),p=projectMemory(s,rows);
 assert.equal(p.blocked,false);assert.equal(p.evidence.reconciliation.retired,1);
 assert.deepEqual(p.evidence.reconciliation.retiredRecords,[{id:'old',supersededBy:'new'}]);
 assert.deepEqual(p.staleFacts,['old']);assert.match(p.blocks.map(b=>b.content).join('\n'),/The letter is opened/);
 assert.doesNotMatch(p.blocks.map(b=>b.content).join('\n'),/The letter is sealed/);
 assert.deepEqual(s,before);
 assert.equal(projectMemory(s,rows.slice(0,2)).blocked,true);
 for(const variant of [
  {...s,facts:[{...old,hidden:true,knows:['Raven']},next]},
  {...s,facts:[{...old,source:{id:'r1',hash:'bad'}},next]},
  {...s,facts:[old,next,{...next,id:'conflict',text:'The letter is burned.'}]},
  {...s,memoryLinks:[{from:'old',to:'new',evidence:'new',kind:'related'}]},
  {...s,stableConfig:{...s.stableConfig,living:false}}
 ])assert.equal(projectMemory(variant,rows).blocked,true);
});

test('Veil dictionary preserves exact audiences, order, links, text and unknown permissions',()=>{
 const names=['Alexandra the First','Benedict of the Western Isles','Catherine of the Northern Court','Dorian of the Eastern Tower'];
 const make=(id,knows,linked=false)=>{const f={id,kind:'genesis',hidden:true,knows};return {id,f,linked,line:(linked?'RECORD '+id+' · ':'')+'GENESIS · HIDDEN · KNOWS: '+(knows.join(', ')||'NONE CONFIRMED')+' · secret · Exact fact '+id}};
 const rows=[...Array.from({length:12},(_,i)=>make('s'+i,names,i===2)),make('other',[...names].reverse()),make('unknown',[])];
 const before=structuredClone(rows),p=compactVeilRecords(rows,s=>s.length);
 assert(p.saved>0);assert.equal(p.groups,1);assert.equal(p.records,12);
 const dict=JSON.parse(p.lines.find(l=>l.startsWith('{"V1"')));
 assert.deepEqual(dict.V1,names);
 const actual=p.lines.filter(l=>l.includes('Exact fact')).map(l=>l.replace('KNOWS GROUP: V1','KNOWS: '+dict.V1.join(', ')));
 assert.deepEqual(actual,rows.map(r=>r.line));
 assert.deepEqual(rows,before);
 assert.equal(compactVeilRecords(rows.slice(0,2),s=>s.length).saved,0);
});
test('Veil compact projection is accounted in Living Composer and preserves facts',()=>{
 const names=['Alexandra the First','Benedict of the Western Isles','Catherine of the Northern Court','Dorian of the Eastern Tower'];
 const rows=Array.from({length:15},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const facts=Array.from({length:12},(_,i)=>({id:'f'+i,kind:'genesis',category:'secret',scope:'current',text:'Exact hidden fact '+i,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:true,knows:names}));
 const s={...emptyMemory(),mode:'chronicle',budget:20000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts};
 const before=structuredClone(s),p=projectMemory(s,rows,'','',null,t=>t.length);
 assert(p.evidence.homeostasis.veil.saved>0);assert.equal(p.evidence.homeostasis.veil.records,12);
 const body=p.blocks.map(b=>b.content).join('\n');
 assert.match(body,/KNOWS GROUP: V1/);
 for(const f of facts)assert(body.includes(f.text));
 assert.equal(p.tokens,p.blocks.reduce((n,b)=>n+b.content.length,0));assert.deepEqual(s,before);
});

test('deep cold range keeps protected and ambiguous volumes and retrieves exact old boundary events',async()=>{
 const {archiveProjection}=await import('../lib/stable-memory.js');
 const measure=s=>s.length;
 const volumes=Array.from({length:24},(_,i)=>{
  const from=i*4+1,to=from+3;
  const text='# Narrative Chronicle\n- '+(i===0?'Unique amber compass received at dawn':'Arrival at courtyard '+i)+' ['+from+']\n- '+('Ordinary travel observation '.repeat(25))+'['+(from+1)+']\n- '+('Ordinary garden observation '.repeat(25))+'['+(from+2)+']\n- Departure ['+to+']'+(i===1?'\n# Hidden Knowledge\nOnly Iris knows the secret.':i===2?'\n# Entities\nUnknown identity remains unclassified.':'');
  return {id:'v'+i,title:'Volume '+i,from,to,text,source:[{id:'r'+i}]};
 });
 const accepted=volumes.map(v=>({v,start:v.from-1,end:v.to}));
 const s={...emptyMemory(),mode:'chronicle',budget:2500,volumes,stableConfig:{enabled:true,living:true,recallBudget:900,maxRecall:6}};
 const snapshot=structuredClone(s),p=archiveProjection(s,accepted,'unique amber compass',[],null,[],measure,null,{balance:true});
 const body=p.blocks.map(b=>b.content).join('\n');
 assert(p.diag.living.deepColdVolumes>0);assert(p.diag.living.deepColdRanges>0);
 assert.match(body,/Only Iris knows the secret/);assert.match(body,/Unknown identity remains unclassified/);
 assert.match(body,/Volume 23/);assert(!body.includes('Unique amber compass'));
 assert(p.optional.some(b=>b.content.includes('Unique amber compass received at dawn [1]')));
 assert.deepEqual(s,snapshot);
});

test('chronological insertion preserves exact old Composer output and budget under non-additive measurement',()=>{
 const facts=Array.from({length:40},(_,i)=>({id:'f'+i,index:(i*7)%19,score:(i*13)%11,line:'fact '+i+' '+('x'.repeat(i%9))}));
 const recalls=Array.from({length:5},(_,i)=>({id:'r'+i,index:i,score:i*3,cost:10+i}));
 const render=(base,selected)=>[...base,...selected.map(x=>x.line)].join('|');
 const measure=s=>s.length-(s.match(/x\|fact/g)?.length??0)*3;
 for(const target of [0,20,50,100,300,1000]){
  const input={protectedLines:['core'],optionalRecords:facts,recalls,render,measure,target,fixed:5,recallBudget:40,maxRecall:3};
  const base=measure(render(input.protectedLines,[])),cap=Math.max(0,target-5-base);
  const order=xs=>[...xs].sort((a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id)));
  const ranked=[...facts.map(r=>({...r,layer:'fact'})),...recalls.map(r=>({...r,layer:'recall'}))].sort((a,b)=>(b.score??0)-(a.score??0)||(b.index??-1)-(a.index??-1)||String(a.id).localeCompare(String(b.id)));
  const chosen=[],picked=[];let rc=0,fc=0;
  for(const item of ranked){if(item.layer==='recall'){if(picked.length<3&&rc+item.cost<=40&&fc+rc+item.cost<=cap){picked.push(item);rc+=item.cost}}else{const next=measure(render(input.protectedLines,order([...chosen,item])))-base;if(next+rc<=cap){chosen.push(item);fc=next}}}
  const result=balanceLivingMemory(input);assert.equal(result.content,render(input.protectedLines,order(chosen)));assert.deepEqual(result.recallIds,picked.map(x=>x.id));assert.equal(result.diagnostics.contextualFactTokens,fc);
 }
});

test('Foundation yields to protected memory and impossible core never expands the configured target',()=>{
 const measure=s=>s.length,rows=Array.from({length:4},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'f'+i,kind:'genesis',category:'world',scope:'current',text,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const secret=fact(0,'Private oath '+('exact secret '.repeat(120)),{category:'secret',hidden:true,knows:['Raven']});
 const world=fact(1,'Durable charter '+('public law '.repeat(8)));
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:20000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[secret]};
 // Measure the protected core itself; fixed generation guidance is compiled separately.
 const options={adaptiveMandatoryBudget:true},base=projectMemory(s,rows,'','charter',null,measure,null,options);
 s.budget=base.tokens+20;s.facts.push(world);
 const before=structuredClone(s),p=projectMemory(s,rows,'','charter',null,measure,null,options);
 assert(p.tokens<=s.budget);assert.equal(p.budgetAllocation.expanded,false);
 assert.equal(p.evidence.foundation.pressureDeferred,1);assert.equal(p.evidence.foundation.selected,0);
 assert(!p.blocks.some(b=>b.content.includes(LIVING_NARRATIVE_DOCTRINE)||b.content.includes(LIVING_LAYER_IDENTITY)));
 assert.equal(p.tokens,p.blocks.reduce((n,b)=>n+measure(b.content),0));
 assert(p.evidence.composer.deferredIds.includes(world.id));
 const text=p.blocks.map(b=>b.content).join('\n');assert(text.includes(secret.text));assert(!text.includes(world.text));assert.deepEqual(s,before);
 const ample=projectMemory({...s,budget:20000},rows,'','charter',null,measure,null,options);
 assert(ample.evidence.foundation.selectedIds.includes(world.id));assert.equal(ample.evidence.foundation.pressureDeferred,0);
 const impossible=projectMemory({...s,budget:256},rows,'','charter',null,measure,null,options);
 assert.equal(impossible.budgetAllocation.expanded,false);assert.equal(impossible.budgetAllocation.effective,256);
 assert(impossible.blocked);assert(impossible.notes.some(n=>n.includes('Лимит не расширен')));
 assert.equal(impossible.evidence.foundation.selected,0);assert.deepEqual(s,before);
});

test('large stale state histories reconcile once per slot without changing the latest-state safety rules',async()=>{
 const {reconcileHistoricalSupport,evidenceRowMap}=await import('../lib/evidence-sources.js');
 const count=1500,rows=Array.from({length:count+2},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const facts=Array.from({length:count},(_,i)=>({id:'f'+i,kind:'anima',scope:'current',category:'object',slot:'object:letter',text:'State '+i,quote:'Source '+(i+1),source:rows[i+1]._memoryRef,hidden:false,knows:[],support:[{source:{id:'r0',hash:'stale'},quote:'Source 0'}]}));
 const current={...facts.at(-1),id:'current',source:rows[count+1]._memoryRef,quote:'Source '+(count+1),support:[]};
 const all=[...facts,current],map=evidenceRowMap(rows);
 let reads=0;const get=map.get.bind(map);map.get=id=>{reads++;return get(id)};
 const retired=reconcileHistoricalSupport(all,[current],map);
 assert.equal(retired.length,count);assert(retired.every((x,i)=>x.id===facts[i].id&&x.supersededBy==='current'));
 assert(reads<10*count,'slot peers must not be rescanned for every stale record');
 const privatePeer={...current,id:'private',hidden:true,knows:['Raven']};
 assert.deepEqual(reconcileHistoricalSupport([...all,privatePeer],[current,privatePeer],map),[]);
 assert.deepEqual(reconcileHistoricalSupport([...all,{...current,id:'tie'}],[current],map),[]);
 assert.deepEqual(reconcileHistoricalSupport(all,[current],map,[{from:facts[0].id,to:current.id,evidence:current.id}]),[]);
});


test('Astral Relevance leaves unrelated optional history on disk even with ample room',()=>{
 const rows=Array.from({length:10},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'f'+i,kind:'genesis',category:'event',scope:'current',text,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const facts=[fact(0,'Kogawa inspected a copper-wired ash broom.'),fact(1,'A distant orchard grew apricots.'),fact(2,'A sealed secret remains restricted.',{category:'secret',hidden:true,knows:['Anne']}),fact(3,'The silver-rue pot remains on its shelf.',{kind:'anima',category:'object',slot:'object:silver_rue'}),fact(4,'An outstanding promise remains.',{kind:'anima',category:'obligation',slot:'obligation:promise'})];
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts};
 const before=structuredClone(s),p=projectMemory(s,rows,'','Kogawa ash broom',null,t=>String(t).length);
 const text=p.blocks.map(b=>b.content).join('\n');
 assert.match(text,/Kogawa inspected/);assert.doesNotMatch(text,/distant orchard/);
 assert.match(text,/sealed secret/);assert.match(text,/silver-rue pot/);assert.match(text,/outstanding promise/);
 assert(p.evidence.relevance.filteredIds.includes('f1'));assert(p.evidence.composer.deferredIds.includes('f1'));
 assert.deepEqual(s,before);
});
test('scene relevance limits name-only matches and keeps direct cues',async()=>{
 const {sceneRankHistory}=await import('../lib/astral-relevance.js');
 const rs=Array.from({length:8},(_,i)=>({id:'r'+i,index:i,f:{text:i===0?'Anne chose a copper broom.':'Anne attended a different lesson '+i}}));
 const hits=new Map(rs.map((r,i)=>[r.id,{score:i===0?10:5,direct:i===0?['anne','copper','broom']:['anne'],concept:[],entities:['anne']} ]));
 const p=sceneRankHistory(rs,hits,new Map(),[{id:'anne',en:'Anne Alwater',ru:'Энн Альватер'}],{query:'Anne copper broom',latestIndex:9});
 assert.equal(p.diagnostics.direct,1);assert.equal(p.diagnostics.eligible,3);assert.equal(p.diagnostics.filtered,5);
 assert(p.records.find(r=>r.id==='r0').sceneEligible);
 assert(p.records.find(r=>r.id==='r0').score>p.records.find(r=>r.id==='r7').score);
 const fallback=sceneRankHistory(rs,new Map(),new Map(),[],{query:''});assert.equal(fallback.diagnostics.eligible,8);
});

test('Anima priorities keep all protected states and isolate foreground from background without changing storage',()=>{
 const rows=Array.from({length:9},(_,i)=>({mes:'Source '+i,_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const fact=(i,text,extra={})=>({id:'f'+i,kind:'anima',category:'object',scope:'current',slot:'object:item'+i,text,quote:'Source '+i,source:rows[i]._memoryRef,message:i+1,hidden:false,knows:[],...extra});
 const facts=[fact(0,'The silver-rue pot rests on the greenhouse shelf.'),fact(1,'The copper ash broom remains in the flying shed.'),fact(2,'The sealed letter rests in the trunk.',{hidden:true,knows:['Anne']}),fact(3,'The old promise was fulfilled.',{category:'obligation',slot:'obligation:old',historyOnly:true,lifecycle:'fulfilled'}),fact(4,'The current promise remains open.',{category:'obligation',slot:'obligation:current'})];
 const s={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts};
 const before=structuredClone(s),measure=t=>String(t).length;
 const a=projectMemory(s,rows,'','copper ash broom',null,measure),b=projectMemory(s,rows,'','silver-rue greenhouse',null,measure);
 const content=p=>p.blocks.map(x=>x.content).join('\n');
 for(const p of [a,b]){
  const t=content(p);assert.match(t,/\[ANIMA · SCENE PRIORITIES/);assert.match(t,/\[ANIMA · BACKGROUND STATES/);
  for(const f of facts)assert(t.includes(f.text));
  assert.match(t,/HIDDEN · KNOWS: Anne/);assert.match(t,/ANIMA · FULFILLED/);
  assert.equal(p.evidence.animaPriorities.omitted,0);
  assert.equal(p.evidence.animaPriorities.grouped,true);
  assert(!p.evidence.animaPriorities.foregroundIds.includes('f2'));assert(!p.evidence.animaPriorities.backgroundIds.includes('f2'));
 }
 assert(a.evidence.animaPriorities.foregroundIds.includes('f1'));assert(a.evidence.animaPriorities.backgroundIds.includes('f0'));
 assert(b.evidence.animaPriorities.foregroundIds.includes('f0'));assert(b.evidence.animaPriorities.backgroundIds.includes('f1'));
 assert.deepEqual(s,before);
 const no=projectMemory(s,rows,'','',null,measure);assert.equal(no.evidence.animaPriorities.grouped,false);assert(!content(no).includes('[ANIMA · SCENE PRIORITIES'));
});
test('Anima priorities never move linked, ambiguous, restricted, or uncertain slots',async()=>{
 const {animaPriorityPool,prioritizeAnima}=await import('../lib/astral-relevance.js');
 const mk=(id,extra={},rec={})=>({id,index:1,line:'ANIMA · object · STATE KEY: object:'+id+' · The '+id+' remains.',f:{kind:'anima',scope:'current',category:'object',slot:'object:'+id,text:'The '+id+' remains.',hidden:false,knows:[],...extra},...rec});
 const records=[mk('broom'),mk('pot'),mk('linked',{}, {linked:true}),mk('secret',{hidden:true,knows:['Anne']}),mk('uncertain',{uncertainty:'Later state unknown'}),mk('pinned'),mk('ambiguous'),mk('peer',{slot:'object:ambiguous'})];
 const pool=animaPriorityPool(records,{pinnedSlots:new Set(['object:pinned'])});assert.deepEqual(pool.map(r=>r.id),['broom','pot']);
 const p=prioritizeAnima(records,pool,new Map([['broom',{score:5,direct:['broom']}]]),[],{query:'broom',latestIndex:5});
 assert(p.diagnostics.grouped);assert.deepEqual(p.ordinary.map(r=>r.id),records.slice(2).map(r=>r.id));
 for(const r of pool)assert(p.lines.includes(r.line));assert.equal(p.diagnostics.omitted,0);
});

test('Temporal Anticipation promotes dated public commitments for scene participants without changing their status',async()=>{
 const {storyDay}=await import('../lib/narrative-calendar.js');
 const {animaPriorityPool,prioritizeAnima}=await import('../lib/astral-relevance.js');
 const mk=(id,text,due,extra={})=>({id,index:1,line:'ANIMA · obligation · STATE KEY: obligation:'+id+' · '+text,f:{kind:'anima',scope:'current',category:'obligation',slot:'obligation:'+id,text,due,hidden:false,knows:[],...extra}});
 const records=[mk('today','Raven promised to bring a letter.','Thursday, September 11, 1890 (lunch)'),mk('soon','Raven promised to visit the garden.','1890-09-13'),mk('past','Raven promised to repair the key.','1890-09-10'),mk('far','Raven promised to visit the coast.','1890-09-20'),mk('relative','Raven promised to attend a lesson.','Thursday after Herbology'),mk('other','Morgan promised to deliver a parcel.','1890-09-11'),mk('secret','Raven promised to keep a secret.','1890-09-11',{hidden:true,knows:['Raven']}),mk('closed','Raven fulfilled the promise.','1890-09-11',{historyOnly:true,lifecycle:'fulfilled'})];
 const entities=[{id:'r',en:'Raven',ru:'Рейвен'},{id:'m',en:'Morgan',ru:'Морган'}],pool=animaPriorityPool(records),before=structuredClone(records);
 const p=prioritizeAnima(records,pool,new Map(),entities,{query:'Raven',calendar:{day:storyDay('1890-09-11'),anchor:'Raven waited.'}});
 assert.deepEqual(p.diagnostics.temporal.dueTodayIds,['today']);assert.deepEqual(p.diagnostics.temporal.upcomingIds,['soon']);assert.deepEqual(p.diagnostics.temporal.pastDateIds,['past']);assert.deepEqual(p.diagnostics.temporal.unparsedIds,['relative']);
 assert(p.lines.some(l=>l.startsWith('[ANIMA · DUE TODAY')));assert(p.lines.some(l=>l.startsWith('[ANIMA · UPCOMING')));
 for(const r of records)assert.equal([...p.lines,...p.ordinary.map(x=>x.line)].filter(l=>l===r.line).length,1,r.id);
 assert.deepEqual(p.ordinary.map(r=>r.id),['secret','closed']);assert.equal(p.diagnostics.omitted,0);assert.deepEqual(records,before);
 const later=prioritizeAnima(records,pool,new Map(),entities,{query:'Raven',calendar:{day:storyDay('1890-09-12'),anchor:'Raven waited.'}});
 assert.deepEqual(later.diagnostics.temporal.dueTodayIds,[]);assert.deepEqual(later.diagnostics.temporal.upcomingIds,['soon']);assert(later.diagnostics.temporal.pastDateIds.includes('today'));
 const absent=prioritizeAnima(records,pool,new Map(),entities,{query:'Raven',calendar:{day:storyDay('1890-09-11'),anchor:'Morgan waited.'}});
 assert.deepEqual(absent.diagnostics.temporal.dueTodayIds,['other']);
 const no=prioritizeAnima(records,pool,new Map(),entities,{query:'Raven',calendar:{day:null,anchor:'Raven waited.'}});assert.equal(no.diagnostics.temporal.dueToday,0);assert(!no.diagnostics.grouped);
});

test('relevance snapshot preserves actual decisions, limits previews and never duplicates restricted content',async()=>{
 const {relevanceSnapshot}=await import('../lib/astral-relevance.js');
 const rec=(id,extra={})=>({id,index:1,f:{id,kind:'genesis',category:'event',text:'A public event '+id,...extra}});
 const selected={...rec('a'),sceneTier:'direct',sceneEligible:true,score:5},deferred={...rec('b'),sceneTier:'unmatched',sceneEligible:false,score:0};
 const secret=rec('s',{hidden:true,knows:['Anne'],text:'SECRET CONTENT DO NOT COPY'});
 const d=relevanceSnapshot({records:[selected,deferred],selectedIds:['a'],protectedRecords:[secret]});
 assert.equal(d.counts['direct-history'],1);assert.equal(d.counts['not-relevant'],1);assert.equal(d.counts.protected,1);
 assert.equal(d.items.find(x=>x.id==='b').chosen,false);assert(!JSON.stringify(d).includes('SECRET CONTENT DO NOT COPY'));
 const large=relevanceSnapshot({protectedRecords:Array.from({length:300},(_,i)=>rec('r'+i))});assert.equal(large.total,300);assert.equal(large.items.length,240);assert(large.truncated);
});

test('relevant archive foreground receives a bounded chance, without consuming the room for a due fact or forcing unrelated recall',()=>{
 const render=(base,selected)=>[...base,...selected.map(r=>r.line)].join(''),measure=s=>s.length;
 const archive={id:'arc',line:'a'.repeat(15),index:1,score:8,archiveCard:true,archiveForeground:true};
 const due={id:'due',line:'d'.repeat(30),index:2,score:100,temporalPriority:2};
 const records=[due,...Array.from({length:10},(_,i)=>({id:'f'+i,line:'n'.repeat(8),index:3+i,score:20})),archive];
 const opts={protectedLines:['m'.repeat(20)],optionalRecords:records,render,measure,target:200,archiveOpportunity:true};
 const p=balanceLivingMemory(opts);assert.equal(p.diagnostics.archiveFirst.id,'arc');assert(p.diagnostics.selectedIds.includes('due'));assert(p.content.length<=200);
 const q=balanceLivingMemory({...opts,optionalRecords:records.map(r=>r.id==='arc'?{...r,archiveForeground:false,score:0,sceneEligible:false}:r)});assert.equal(q.diagnostics.archiveFirst,null);assert(!q.diagnostics.selectedIds.includes('arc'));
 const tight=balanceLivingMemory({...opts,target:50});assert.equal(tight.diagnostics.archiveFirst,null);assert(tight.diagnostics.selectedIds.includes('due'));
});
