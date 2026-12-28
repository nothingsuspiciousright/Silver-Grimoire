import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {sceneResidency} from '../lib/world-pulse/scene-residency.mjs';
import {animaPrompt,replayAnima} from '../lib/world-pulse/anima.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {journalDenseDocuments,journalDenseHit} from '../lib/world-pulse/journal-resonance.mjs';
import {awaken} from '../lib/astral-awakening.js';
import {emptyMemory} from '../lib/memory-core.js';
import {estimate,compile,defaultPreset} from '../lib/spectrum-core.js';
const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,worldPulseEnabled:true,stableConfig:{enabled:true,living:true,awakening:true}};
const row=(i,prose,ops=[])=>{const mes='<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+prose+'</details></en>';return {mes,_memoryRef:{id:'r'+i,hash:createHash('sha256').update(mes).digest('hex')}}};
const add=(id,kind,text,known,extra={})=>({op:'ADD',id,kind,text,known,scope:'HIDDEN',...extra});
const decode=(text)=>{let fields=[],active=[],refs={};for(const l of text.split('\n')){if(l.startsWith('Historical /')||l.startsWith('WORLD PULSE:'))break;const marker='AUDIENCE REFS (exact [scope, known holders] for each individual active row whose FIELDS includes audienceRef; lookup only that reference, never combine groups or grant knowledge): ';if(l.startsWith(marker))refs=JSON.parse(l.slice(marker.length));else if(l.startsWith('FIELDS '))fields=JSON.parse(l.slice(7));else if(l.startsWith('{"id"'))active.push(JSON.parse(l));else if(l.startsWith('["')&&fields.length){const r=Object.fromEntries(JSON.parse(l).map((v,i)=>[fields[i],v]));if(r.audienceRef){[r.scope,r.known]=refs[r.audienceRef];delete r.audienceRef}active.push(r)}}return active};
test('contextual residency preserves all real obligations, current scene health, global constraints, carried props and source gaps',()=>{
 const rows=[];
 const put=(o)=>rows.push(row(rows.length,o.text,[o]));
 put(add('remote_item','item','Ciro Lane bought a bronze vase and stores it in his workshop.',['Ciro Lane']));
 put(add('remote_wrist','health','Ciro Lane has a healing wrist sprain receiving routine care.',['Ciro Lane']));
 put(add('urgent_health','health','Ciro Lane is in critical condition after an acute illness.',['Ciro Lane']));
 put(add('ada_allergy','health','Ada North has an enduring cedar pollen allergy.',['Ada North'],{lifetime:'persistent'}));
 put(add('world_duty','task','Ciro Lane must return the sealed box.',['Ciro Lane'],{due:{date:'2007-04-01',time:'10:00'}}));
 put(add('global_rule','state','Ciro Lane read that the citywide court order restricts visitors.',['Ciro Lane']));
 put(add('ada_item','item','Ada North currently carries her green satchel.',['Ada North']));
 put(add('ada_preference','preference','Ada North prefers the vintage porcelain motif for letters.',['Ada North']));
 put(add('slot_state','state','Ciro Lane is staying at the station.',['Ciro Lane'],{slot:'location:ciro'}));
 put(add('not_covered','item','Ciro Lane bought a new copper lamp.',['Ciro Lane']));
 for(let i=0;i<100;i++)put(add('filler_'+i,'knowledge','Other clue '+i+' was recorded by the distant archivist.',['Archivist West']));
 const state=replayAnima(rows),coveredAt=n=>n!==9,opts={sceneText:'Ada North spoke to Bela South in the garden.',playerName:'Ada North',primary:'A quiet garden.',coveredAt,measure:estimate,budget:24000};
 const r=sceneResidency(state,opts);
 assert(r.remote.has('remote_item'));assert(r.remote.has('remote_wrist'));assert(r.contextual.has('ada_preference'));
 for(const id of ['urgent_health','ada_allergy','world_duty','global_rule','ada_item','slot_state','not_covered'])assert(!r.remote.has(id)&&!r.contextual.has(id),id);
 const returnToActor=sceneResidency(state,{...opts,sceneText:'Ciro Lane spoke to Ada North in the garden.'});
 assert(!returnToActor.remote.has('remote_wrist')&&!returnToActor.contextual.has('remote_wrist'));
 const absentNames=sceneResidency(state,{...opts,sceneText:'The wind blew.'});assert.equal(absentNames.remote.size,0);
 const direct=sceneResidency(state,{...opts,primary:'Ada writes a letter with the vintage porcelain motif.'});
 assert(direct.direct.has('ada_preference'));assert(!direct.contextual.has('ada_preference'));
});
test('audience dictionary is lossless on exact active fields, does not share permissions with other groups or history',()=>{
 const rows=[];
 for(let i=0;i<12;i++)rows.push(row(i,'A named clue was learned.',[add('clue_'+i,'knowledge','Clue '+i+'.',i%3===0?['A','B']:['C','D'],{scope:i%3===0?'KNOWN':'HIDDEN'})]));
 rows.push(row(12,'Unknown witness.',[add('unknown','knowledge','Unknown witness.',[],{scope:'UNSPECIFIED'})]));
 const state=replayAnima(rows),base=animaPrompt(state,{compactActive:true}),packed=animaPrompt(state,{compactActive:true,compactAudience:true});
 assert.match(packed,/AUDIENCE REFS/);assert.deepEqual(decode(packed),decode(base));assert.deepEqual(decode(packed).find(r=>r.id==='unknown').known,[]);
});
test('journal dense documents and hits bind exact selected source, version and audience without adding reviewed facts',()=>{
 const first=row(0,'Ada North read the sealed letter.',[add('secret','knowledge','The sealed letter names the observatory ledger.',['Ada North'])]);
 const docs=journalDenseDocuments([first]);assert.equal(docs.length,1);
 const state=replayAnima([first]),rec=state.active[0],query='Ада рассматривает книгу в обсерватории.';
 const hit={id:docs[0].id,digest:docs[0].digest,score:3,similarity:.84,rank:2,foreground:true,weak:true};
 const dense={query,hits:[],weakHits:[hit]},linguistic={anchors:[{word:'обсерватории',variants:[{term:'observatory',weight:.75}]}]};
 assert(journalDenseHit(dense,query,rec,first,'main',linguistic));
 assert.equal(journalDenseHit(dense,query,rec,first,'main',{}),null);
 assert.equal(journalDenseHit(dense,'Changed query',rec,first,'main',linguistic),null);
 assert.equal(journalDenseHit(dense,query,{...rec,known:['Bela South']},first,'main',linguistic),null);
 assert.equal(journalDenseHit(dense,query,rec,{...first,_memoryRef:{id:'r0',hash:'different'}},'main',linguistic),null);
 const alt=row(0,'The letter was untouched.'),sibling={...alt,swipes:[first.mes,alt.mes],swipe_id:1};assert.equal(journalDenseDocuments([sibling]).length,0);
 assert.equal(journalDenseDocuments([first,row(1,'Another timeline starts.',[{op:'BRANCH',id:'alternate'}])]).length,0);
});
test('Awakening optional journal lane uses its own cached vectors and does not create audited records',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');const dir=await mkdtemp(join(tmpdir(),'journal-resonance-'));
 try{
  const rows=[row(0,'Ada North found a copper compass.',[add('compass','knowledge','Ada North alone knows where the copper compass is.',['Ada North'])])];
  const input={memory:{...memory,facts:[]},rows,draft:'Ada studies navigation.',semanticStory:'c'.repeat(32)},before=JSON.stringify(input);
  const opts={enabled:true,bge:false,cacheDir:dir,identifyE5:async()=>'a'.repeat(64),embed:async xs=>xs.map(()=>[1,...Array(383).fill(0)])};
  const first=await awaken(input,opts);
  assert.equal(first.journalState,'complete');assert.equal(first.journalIndexed,1);assert.equal(first.journalHits,1);assert(first.input.linguistic.journalDense.hits.length);assert.equal(first.input.memory.facts.length,0);assert.equal(first.journalPassages.misses,1);
  const second=await awaken(input,opts);assert.equal(second.journalPassages.hits,1);assert.equal(second.journalPassages.misses,0);assert.equal(JSON.stringify(input),before);
  const bad=await awaken(input,{...opts,embed:async xs=>{if(xs.some(s=>s.startsWith('passage: ')))throw Error('offline journal');return xs.map(()=>[1,...Array(383).fill(0)])},cacheDir:join(dir,'empty')});
  assert.equal(bad.journalState,'fallback');assert(!bad.input.linguistic.journalDense);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('grouped active field layouts preserve every row, exact audience and source while removing repeated headers',()=>{
 const rows=[];
 for(let i=0;i<90;i++){
  const scope=i%5===0?'KNOWN':'HIDDEN',known=i%5===0?['Bela South','Ada North']:['Ada North'];
  const o=add('record_'+i,i%3?'knowledge':'item','Original detail '+i+'.',known,{scope,...(i%3?{}:{lifetime:'persistent'})});
  rows.push(row(i,o.text,[o]));
 }
 const state=replayAnima(rows),before=JSON.stringify(state),base=animaPrompt(state,{compactActive:true,compactAudience:true}),packed=animaPrompt(state,{compactActive:true,compactAudience:true,groupActiveSchemas:true});
 const byId=xs=>xs.sort((a,b)=>a.id.localeCompare(b.id));
 assert.deepEqual(byId(decode(packed)),byId(decode(base)));assert.match(packed,/Compare source indexes for chronology/);
 assert(estimate(packed)+256<estimate(base));assert.equal(JSON.stringify(state),before);
});

test('lossless journal packing also applies before a first accepted volume without rotating knowledge',()=>{
 const rows=[];
 for(let i=0;i<60;i++){
  const scope=i%3?'KNOWN':'HIDDEN',known=i%3?['Ada North','Bela South']:['Ciro Lane'];
  const o=add('early_'+i,i%3?'knowledge':'item','Distinct source observation '+i+'.',known,{scope,...(i%3?{}:{lifetime:'persistent'})});
  rows.push(row(i,o.text,[o]));
 }
 const before=JSON.stringify(rows),old=projectWorldPulse(rows,memory,{measure:estimate}),next=projectWorldPulse(rows,memory,{measure:estimate,projectionBudget:24000,coveredSources:new Set()});
 const sort=xs=>xs.sort((a,b)=>a.id.localeCompare(b.id));
 assert.deepEqual(sort(decode(next.base)),sort(decode(old.base)));
 assert.equal(next.diagnostics.coldHand,null);
 assert(next.diagnostics.metabolism.groupActiveSchemas||next.diagnostics.metabolism.audienceRefs);
 assert(estimate(next.base)<estimate(old.base));
 assert.equal(JSON.stringify(rows),before);
});
