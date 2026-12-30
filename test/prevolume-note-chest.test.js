import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {prevolumeCatalog,selectPrevolumeNotes,projectPrevolumeNoteBlock} from '../lib/prevolume-note-chest.js';import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';import {emptyMemory} from '../lib/memory-core.js';import {recapEnvelope} from '../lib/recap-envelope.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
const row=(i,mes,extra={})=>({name:'Narrator',is_user:false,mes,_memoryRef:{id:'r'+i,hash:hash(mes)},...extra});
const wrap=(prose,notes=[],recap='The travelers talked.')=>'<ru>'+prose+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+'<en><details><summary>recap</summary>'+recap+'</details></en>';
const profile={source:'self',owner:'Ada North',observer:'Player',basis:'observed',facet:'habit',aspect:'lighthouse-maps',text:'Ada North always draws the lighthouse on the map in blue ink.',quote:'Ada North said she always draws the lighthouse on the map in blue ink.',hidden:true,knows:['Player'],scope:'current'};
const echo={source:'self',quote:'I keep the bronze compass in the locked drawer.',speaker:'Ada North',addressee:'Player',context:'Ada entrusted the compass location to Player.',significance:'A private promise of trust.',scope:'current',hidden:true,knows:['Ada North','Player']};
const rows=Array.from({length:18},(_,i)=>row(i,wrap('A quiet scene at the village square.')));rows[1]=row(1,wrap('Ada North said she always draws the lighthouse on the map in blue ink.',['PROFILE '+JSON.stringify(profile)]),{extra:{generation_identity:{user:'Player'}}});rows[3]=row(3,wrap('Ada North told Player, "I keep the bronze compass in the locked drawer."',['ECHO '+JSON.stringify(echo)]));rows[5]=row(5,wrap('Ada glanced at the old doorway.',['HIDDEN [PRIVATE | owner: Ada North | known: Ada North]: Ada fears the laboratory door because of the old fire.']));rows[7]=row(7,wrap('Bela South was thinking about the harvest.',['INTERIOR [BELIEF | owner: Bela South | known: Bela South]: Bela believes the orchard will bloom late.']));rows[9]=row(9,wrap('A false observation.', ['PROFILE '+JSON.stringify({...profile,text:'Ada North cannot read.',quote:'She cannot read.'})]),{extra:{generation_identity:{user:'Player'}}});
const memory={...emptyMemory(),mode:'chronicle',recent:2,budget:24000,stableConfig:{living:true},sharedAllocatorEnabled:true};
const opts={memory,rows,preset:defaultPreset(),settings:{context:100000,output:15000,recapOnly:true,recapDepth:4},draft:'Ada North asks about the old laboratory door and the fire.',generationType:'send',persona:{name:'Player'},experimentalNoteChest:true};
test('index stores selected source and annotation references separately, without mutating raw notes',()=>{const before=JSON.stringify(rows),c=prevolumeCatalog(rows,{recent:2});assert(c.rows.length>=4);assert(c.entries.some(e=>e.kind==='echo'&&e.data.quote===echo.quote&&e.source.id==='r3'));assert(c.entries.some(e=>e.kind==='profile'&&e.source.id==='r1'));assert(c.entries.some(e=>e.kind==='psyche'&&e.data.hidden&&e.data.declaredAudience.includes('Ada North')));assert(!c.entries.some(e=>JSON.stringify(e.data).includes('cannot read')));assert.equal(JSON.stringify(rows),before);});
test('unknown note contents remain stored but unrelated old indexed notes are not sent as character knowledge',()=>{const c=prevolumeCatalog(rows,{recent:2});const p=selectPrevolumeNotes(c,{primary:'A quiet conversation about fresh tea.',sceneText:'They sit by the window.',measure:estimate,budget:2500});assert(!p.content.includes('locked drawer'));assert(!p.content.includes('laboratory door'));assert(rows[3].mes.includes('ECHO'));const direct=selectPrevolumeNotes(c,{primary:'Ada North asks about the bronze compass and locked drawer.',sceneText:'Ada North and Player speak privately.',measure:estimate,budget:2500});assert(direct.content.includes(echo.quote));assert(direct.content.includes('declaredAudience'));assert(direct.content.includes('never an independently verified disclosure'));});
test('digest-bound outgoing block removal cannot delete the selected source or a changed swipe',()=>{const c=prevolumeCatalog(rows,{recent:2}),ref=c.rows.find(x=>x.id==='r3'),r=rows[3],env=recapEnvelope(r.mes);assert(ref);assert(!projectPrevolumeNoteBlock(r,r.mes,ref).includes('SC_MEMORY'));assert(r.mes.includes(env.noteBlock));assert.equal(projectPrevolumeNoteBlock({...r,_memoryRef:{...r._memoryRef,hash:'changed'}},r.mes,ref),r.mes);const alt={...r,mes:r.mes.replace('bronze compass','silver compass')};assert.equal(projectPrevolumeNoteBlock(alt,alt.mes,ref),alt.mes);});
test('old parsed private note recalls in both send and swipe with no raw history block and memory cap respected',()=>{for(const generationType of ['send','swipe']){const p=compile({...opts,generationType});assert.equal(p.blocked,false,JSON.stringify(p.warnings));const chest=p.messages[p.trace.findIndex(t=>t.source==='memory:prevolume-notes')]?.content??'';assert(chest.includes('laboratory door'),chest);assert(chest.includes('declaredAudience'));assert(p.budget.memoryBudget.delivered<=24000);assert(p.memory.prevolumeNotes.indexedRows>=4);const old=p.messages[p.trace.findIndex(t=>t.source==='history:5')]?.content??'';assert(!old.includes('SC_MEMORY'));}assert(rows[5].mes.includes('SC_MEMORY'));});
test('covered or stale selected rows are never copied into provisional index',()=>{const c=prevolumeCatalog(rows,{covered:new Set(['r3']),recent:2});assert(!c.entries.some(e=>e.source.id==='r3'));const stale=rows.map((r,i)=>i===3?{...r,swipes:['other'],swipe_id:0}:r);const d=prevolumeCatalog(stale,{recent:2});assert(!d.entries.some(e=>e.source.id==='r3'));});

test('local semantic results are source-bound, scope-narrowed, and optional when no lexical cues match',async()=>{
 const {rankPrevolumeNotes}=await import('../lib/prevolume-note-chest.js');const c=prevolumeCatalog(rows,{recent:2});const unit=()=>Array.from({length:384},(_,i)=>i===0?1:0);
 const q='A sombre reverie.';
 const rank=await rankPrevolumeNotes(q,c,{embed:async xs=>xs.map(unit),rerank:async(q,ds)=>ds.map(x=>x.includes('laboratory door')?4:-4)});
 assert.equal(rank.hits.length,1);const h=rank.hits[0];assert(h.source.id==='r5');assert(!JSON.stringify(rank).includes('laboratory door'));
 const args={primary:q,sceneText:'A quiet unrelated scene.',measure:estimate,budget:2000};
 const good=selectPrevolumeNotes(c,{...args,semantic:rank});assert(good.content.includes('laboratory door'));assert(good.content.includes('declaredAudience'));
 const bad=selectPrevolumeNotes(c,{...args,semantic:{...rank,hits:[{...h,source:{...h.source,hash:'changed'}}]}});assert(!bad.content.includes('laboratory door'));
 const wrong=selectPrevolumeNotes(c,{...args,semantic:{...rank,query:'different'}});assert(!wrong.content.includes('laboratory door'));
});
test('experimental toggle does not strip notes when disabled or on a utility compile',()=>{
 const disabled=compile({...opts,experimentalNoteChest:false});assert(disabled.messages.some(x=>x.content.includes('<!--SC_MEMORY')));assert(!disabled.trace.some(x=>x.source==='memory:prevolume-notes'));
 const enabled=compile({...opts,experimentalNoteChest:false,memory:{...memory,prevolumeNotesEnabled:true}});assert(enabled.trace.some(x=>x.source==='memory:prevolume-notes'));assert(!enabled.messages[enabled.trace.findIndex(x=>x.source==='history:5')].content.includes('<!--SC_MEMORY'));
 const utility=compile({...opts,utilityMode:'summary'});assert(!utility.trace.some(x=>x.source==='memory:prevolume-notes'));
});
test('semantic lane can run with no volumes or reviewed facts and a model failure preserves lexical retrieval',async()=>{
 const {awaken}=await import('../lib/astral-awakening.js');const unit=()=>Array.from({length:384},(_,i)=>i===0?1:0),input={...opts,memory:{...memory,prevolumeNotesEnabled:true},draft:'Ada North recalls the old laboratory door and its secret fear.'};
 const r=await awaken(input,{enabled:true,bge:true,timeout:5000,embed:async xs=>xs.map(unit),rerank:async(q,ds)=>ds.map(x=>x.includes('laboratory door')?4:-4)});
 assert.equal(r.noteChestState,'complete');assert(r.input.linguistic.prevolumeNotes.hits.length===1);
 const fallback=await awaken(input,{enabled:true,bge:true,timeout:5000,embed:async()=>{throw Error('offline')}});const p=compile(fallback.input);assert(p.trace.some(t=>t.source==='memory:prevolume-notes'));assert(!p.blocked);
});
test('source note offers compete with other optional layers in the shared allocator rather than a leftover quota',async()=>{
 const {prevolumeNoteOffer}=await import('../lib/prevolume-note-chest.js'),{composeSharedMemory}=await import('../lib/shared-memory-compose.js');
 const catalog=prevolumeCatalog(rows,{recent:2}),primary='Ada North asks about the bronze compass in the locked drawer.',scene='Ada North and Player speak privately.';
 const noteChestOffer=prevolumeNoteOffer(catalog,{primary,sceneText:scene,measure:estimate,budget:3000});
 const plan=composeSharedMemory({lines:[],records:[],render:()=>'',recalls:[],recallBlocks:[],episodeLinks:new Map(),experienceLinks:new Map(),recallBudget:4000,maxRecall:3,measure:estimate,target:1000,fixedBlocks:['Protected history. '.repeat(40)],fixedPulse:'',pulseOffer:{layer:'world-pulse',items:[{id:'wp:unrelated',score:100,tier:2,text:'The annual village harvest celebration.'}],render:ids=>ids.size?'The annual village harvest celebration. '.repeat(500):''},noteChestOffer,writing:{content:''},profile:{content:''},speech:()=>({content:'',tokens:0}),primary,scene,entities:[]});
 assert.equal(plan.status,'selected');assert(plan.noteChestIds.size>0);assert(noteChestOffer.select(plan.noteChestIds).content.includes(echo.quote));assert(!plan.wpIds.size);assert(plan.diagnostics.tokens<=1000);
});
test('bounded pre-archive continuity shelf preserves source-bound durable profile without pretending it is topical',()=>{
 const c=prevolumeCatalog(rows,{recent:2}),args={primary:'A quiet conversation about fresh tea.',sceneText:'They sit by the window.',measure:estimate,budget:2500};
 const ordinary=selectPrevolumeNotes(c,args),safe=selectPrevolumeNotes(c,{...args,preserveContinuity:true});
 assert(!ordinary.content.includes('lighthouse'));assert(safe.content.includes('lighthouse'));assert(safe.content.includes('declaredAudience'));assert(!safe.content.includes('locked drawer'));assert(!safe.content.includes('laboratory door'));assert(!safe.content.includes('cannot read'));assert(safe.retained>=1);assert(safe.tokens<=2500);
 const tight=selectPrevolumeNotes(c,{...args,budget:5,preserveContinuity:true});assert.equal(tight.retained,0);assert(tight.retentionDeferred>=1);assert.equal(tight.content,'');
});
test('actor-contrast semantic hint requires a distinct source-bound actor and substantive current cue',()=>{
 const c=prevolumeCatalog(rows,{recent:2}),e=c.entries.find(x=>x.kind==='psyche'&&x.data.text.includes('laboratory door'));assert(e);
 const primary='Ada considers the neglected expedition plans.';
 const h={key:e.key,source:e.source,similarity:.83,crossScore:-2,gap:3,denseGap:.01,denseRank:2,admission:'actor-contrast'};
 const args={primary,measure:estimate,budget:2500,semantic:{query:primary,hits:[h]}};
 assert(selectPrevolumeNotes(c,args).content.includes('laboratory door'));
 const positiveCross={...h,similarity:.805,crossScore:1.5};assert(selectPrevolumeNotes(c,{...args,semantic:{query:primary,hits:[positiveCross]}}).content.includes('laboratory door'));
 assert(!selectPrevolumeNotes(c,{...args,semantic:{query:primary,hits:[{...positiveCross,crossScore:-2}]}}).content.includes('laboratory door'));
 for(const q of ['Ada.','Bela considers the neglected expedition plans.','They consider the neglected expedition plans.'])assert(!selectPrevolumeNotes(c,{...args,primary:q,semantic:{query:q,hits:[h]}}).content.includes('laboratory door'));
 const ambiguous={...c,entries:[...c.entries,{...c.entries[0],key:'another',data:{...c.entries[0].data,owner:'Ada South'}}]};
 assert(!selectPrevolumeNotes(ambiguous,args).content.includes('laboratory door'));
 assert(!selectPrevolumeNotes(c,{...args,semantic:{query:primary,hits:[{...h,source:{...h.source,hash:'changed'}}]}}).content.includes('laboratory door'));
});
test('shared real compiler carries the bounded durable shelf on a quiet scene before a volume; never elevates private events or alters raw evidence',()=>{
 const p=compile({...opts,draft:'A quiet conversation about fresh tea.',memory:{...memory,sharedAllocatorEnabled:true}});
 assert(!p.blocked);assert(p.budget.memoryBudget.delivered<=24000);assert(p.memory.prevolumeNotes.retained>=1);const text=p.messages[p.trace.findIndex(t=>t.source==='memory:prevolume-notes')]?.content??'';
 assert(text.includes('lighthouse'));assert(text.includes('declaredAudience'));assert(!text.includes('locked drawer'));assert(!text.includes('laboratory door'));assert(rows[1].mes.includes('PROFILE'));
});
test('source-context fallback requires an exact single actor and two independently agreeing views; only the validated note is delivered',async()=>{
 const {rankPrevolumeNotes}=await import('../lib/prevolume-note-chest.js'),c=prevolumeCatalog(rows,{recent:2,searchContext:true}),target=c.entries.find(x=>x.kind==='psyche'&&x.data.text.includes('laboratory door')),profileEntry=c.entries.find(x=>x.kind==='profile');assert(target&&profileEntry);
 c.searchContexts.set(target.annotation.id,{hash:target.annotation.hash,text:'Ada North fears the laboratory door after the old fire. This is the scene marker, never delivered.'});
 c.searchContexts.set(profileEntry.annotation.id,{hash:profileEntry.annotation.hash,text:'Ada North draws the lighthouse on the map in blue ink.'});
 const query='Ada considers the neglected expedition plans.',unit=()=>Array.from({length:384},(_,i)=>i===0?1:0),
  embed=async xs=>xs.map(unit),rerank=async(q,ds)=>ds.map(x=>x.includes('laboratory door')?(x.includes('Source scene:')?-2:-4):-8);
 const r=await rankPrevolumeNotes(query,c,{embed,rerank});assert.equal(r.hits[0]?.admission,'source-actor');assert.equal(r.hits[0]?.key,target.key);
 const p=selectPrevolumeNotes(c,{primary:query,measure:estimate,budget:2000,semantic:r});assert(p.content.includes('laboratory door'));assert(!p.content.includes('scene marker'));assert(!p.content.includes('Source scene:'));assert(p.content.includes('declaredAudience'));
 const weaker={...r,hits:r.hits.map(x=>({...x,similarity:.779,denseRank:4,crossScore:-4.6,contextScore:-2.5,gap:1.8,rawGap:1.8,contextGap:1.2}))};
 assert(selectPrevolumeNotes(c,{primary:query,measure:estimate,budget:2000,semantic:weaker}).content.includes('laboratory door'));
 const weakAgreement={...weaker,hits:weaker.hits.map(x=>({...x,contextGap:.4}))};assert(!selectPrevolumeNotes(c,{primary:query,measure:estimate,budget:2000,semantic:weakAgreement}).content.includes('laboratory door'));
 const stale={...r,hits:r.hits.map(x=>({...x,annotation:{...x.annotation,hash:'changed'}}))};assert(!selectPrevolumeNotes(c,{primary:query,measure:estimate,budget:2000,semantic:stale}).content.includes('laboratory door'));
 const conflict=await rankPrevolumeNotes(query,c,{embed,rerank:async(q,ds)=>ds.map(x=>x.includes('Source scene:')?(x.includes('lighthouse')?3:-8):x.includes('laboratory door')?-4:-8)});assert.equal(conflict.hits.length,0);
 const name=await rankPrevolumeNotes('Ada.',c,{embed,rerank});assert.equal(name.hits.length,0);
 const altered={...c,searchContexts:new Map(c.searchContexts)};altered.searchContexts.set(target.annotation.id,{hash:'stale',text:'Ada North fears the laboratory door.'});const invalid=await rankPrevolumeNotes(query,altered,{embed,rerank});assert.equal(invalid.hits.length,0);
});

test('normal production Chronicle migration projects the annotation chest on send and swipe; master pause and utilities exclude it',async()=>{
 const {effectiveChronicle}=await import('../lib/chronicle-settings.js');
 const legacy={...memory,sharedAllocatorEnabled:false,prevolumeNotesEnabled:false};const before=JSON.stringify(legacy),original=JSON.stringify(rows),standard=effectiveChronicle(legacy,null);
 for(const mode of ['send','swipe']){
  const p=compile({...opts,experimentalNoteChest:false,memory:standard,generationType:mode});
  assert(!p.blocked);const chest=p.messages[p.trace.findIndex(t=>t.source==='memory:prevolume-notes')]?.content??'';assert(chest.includes('laboratory door'));assert(chest.includes('declaredAudience'));assert(p.budget.memoryBudget.delivered<=24000);assert(!p.messages[p.trace.findIndex(t=>t.source==='history:5')].content.includes('<!--SC_MEMORY'));
 }
 for(const p of [compile({...opts,experimentalNoteChest:false,memory:standard,utilityMode:'summary'}),compile({...opts,experimentalNoteChest:false,memory:{...standard,mode:'off',memoryPaused:true}})])assert(!p.trace.some(t=>t.source==='memory:prevolume-notes'));
 assert.equal(JSON.stringify(legacy),before);assert.equal(JSON.stringify(rows),original);
});
