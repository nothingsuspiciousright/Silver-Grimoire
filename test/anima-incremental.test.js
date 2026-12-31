import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {createAnimaReplayCache} from '../lib/world-pulse/replay-cache.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';

const reply=(text,ops=[])=>'<ru>'+text+'</ru>'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->':'')+'\n<en><details><summary>recap</summary>'+text+'</details></en>';
const row=(i,mes)=>({mes,is_user:false,_memoryRef:{id:'r'+i,hash:'h'+i}});
const add={op:'ADD',id:'secret_letter',kind:'task',text:'Deliver the letter',scope:'HIDDEN',known:['Alice']};
const done={op:'DONE',id:add.id,text:'Letter delivered'};
const memory={mode:'chronicle',recent:14,evidenceConfig:{anima:true},facts:[],volumes:[],candidates:[]};
test('incremental Anima replay is exact across append, restart, swipe, source edit and rollback',async t=>{
 const root=await mkdtemp(join(tmpdir(),'anima-replay-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const storage={root,story:'a'.repeat(32)};
 const rows=Array.from({length:135},(_,i)=>row(i,reply('Ordinary story '+i+'.')));
 rows[0]=row(0,reply('Alice has a private letter.',[add]));
 rows[25]=row(25,reply('Alice read the letter.',[{op:'UPDATE',id:add.id,text:'Deliver the opened letter'}]));
 rows[132]=row(132,reply('The letter was delivered.',[done]));
 function run(list,options={}){
  const cache=createAnimaReplayCache(storage),actual=replayAnima(list,{...options,cache});
  assert.deepEqual(actual,replayAnima(list,options));
  return {actual,stats:cache.stats};
 }
 const first=run(rows);assert.equal(first.stats.status,'miss');assert(first.stats.written);
 const second=run([...rows,row(135,reply('Alice went home.'))]);assert.equal(second.stats.status,'hit');assert.equal(second.stats.reusedRows,128);assert.equal(second.stats.replayedRows,8);
 const swiped=[...rows];swiped[132]=row(132,reply('The letter is still pending.'));
 const swipe=run(swiped);assert.equal(swipe.stats.status,'hit');assert.equal(swipe.actual.active[0].status,'active');
 const excluded=run(rows,{excludeLast:true});assert.equal(excluded.stats.reusedRows,128);
 const changed=[...rows];changed[0]=row(0,reply('Raven has a private letter.',[{...add,known:['Raven']}]));
 const edited=run(changed);assert.equal(edited.stats.status,'invalidated');assert.deepEqual(edited.actual.active[0].known,['Raven']);
 assert.equal(run(rows.slice(0,110)).stats.status,'short');
 const other=projectWorldPulse(rows,memory,{storage:{...storage,story:'b'.repeat(32)}});
 assert.equal(other.diagnostics.incremental.reusedRows,0);
 const before=projectWorldPulse(rows,memory,{storage});
 const after=projectWorldPulse(rows,memory,{storage});
 assert.equal(before.base,after.base);assert.equal(after.diagnostics.incremental.reusedRows,128);
 assert.equal(after.base,projectWorldPulse(rows,memory).base);
 // Corruption is never used as a source of truth.
 const path=join(root,'anima-replay-cache',storage.story+'.json');
 const envelope=JSON.parse(await readFile(path,'utf8'));envelope.data='broken';await writeFile(path,JSON.stringify(envelope));
 const bad=run(rows);assert.equal(bad.stats.status,'invalidated');assert.equal(bad.stats.reusedRows,0);
 assert.equal(createAnimaReplayCache({...storage,story:'../outside'}),null);
});
test('reviewed checkpoints always bypass ordinary replay cache',()=>{
 let called=0;const cache={load(){called++},save(){called++},boundary(){called++}};
 const rows=[row(0,reply('Alice has a private letter.',[add]))],checkpoints=[{at:1,reviewed:false}];
 assert.deepEqual(replayAnima(rows,{checkpoints,cache}),replayAnima(rows,{checkpoints}));
 assert.equal(called,0);
});

test('budget retries reuse one plain journal replay and revalidate disk on a new snapshot',async t=>{
 const {createWorldPulseReplaySession}=await import('../lib/world-pulse/adapter.mjs');
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js'),{emptyMemory}=await import('../lib/memory-core.js');
 const fs=await import('node:fs'),{syncBuiltinESMExports}=await import('node:module');
 const root=await mkdtemp(join(tmpdir(),'anima-budget-session-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const storage={root,story:'c'.repeat(32)},path=join(root,'anima-replay-cache',storage.story+'.json');
 const rows=Array.from({length:135},(_,i)=>row(i,reply('Ordinary story '+i+'.')));rows[0]=row(0,reply('Alice privately holds the letter.',[add]));rows[132]=row(132,reply('The letter was delivered.',[done]));
 const replayFor=createWorldPulseReplaySession(rows),m={...memory,stableConfig:{enabled:true,living:true}};
 const compare=p=>({base:p.base,full:p.full,audience:p.audienceAnchors,outcomes:p.archiveOutcomeAnchors,timeline:p.timeline,lifecycle:p.lifecycleCatalog});
 projectWorldPulse(rows,m,{storage}); // populate a valid on-disk prefix
 const prior=fs.default.readFileSync;let reads=0;fs.default.readFileSync=function(file,...args){if(file===path)reads++;return prior.call(this,file,...args)};syncBuiltinESMExports();
 try{
  const a=projectWorldPulse(rows,m,{storage,replayFor,projectionBudget:24000});
  const b=projectWorldPulse(rows,m,{storage,replayFor,projectionBudget:16000});assert.equal(b.diagnostics.incremental.status,'session');assert.equal(b.diagnostics.incremental.replayedRows,0);assert.equal(reads,1);
  assert.deepEqual(compare(b),compare(projectWorldPulse(rows,m,{storage,projectionBudget:16000})));assert.equal(reads,2);
  const input={rows,memory:{...emptyMemory(),...m,budget:24000},astral:storage,preset:defaultPreset(),settings:{context:100000,output:8000,regex:false},draft:'Alice rests.'};
  reads=0;const first=compile(input);assert.equal(reads,1);assert(!first.blocked);assert.equal(first.budget.memoryBudget.elastic.status,'contracted');
  await writeFile(path,'corrupted');reads=0;const fresh=compile(input);assert.equal(reads,1);assert.deepEqual(first.messages,fresh.messages);assert.deepEqual(first.trace,fresh.trace);
  const changed=rows.slice();changed[132]=row(132,reply('The letter is still pending.'));
  const c=projectWorldPulse(changed,m,{storage,replayFor});assert.notEqual(c.diagnostics.incremental.status,'session');assert.equal(c.diagnostics.active,1);
  const d=projectWorldPulse(rows,m,{storage:{...storage,story:'d'.repeat(32)},replayFor});assert.notEqual(d.diagnostics.incremental.status,'session');assert.deepEqual(compare(d),compare(a));
 }finally{fs.default.readFileSync=prior;syncBuiltinESMExports()}
});
