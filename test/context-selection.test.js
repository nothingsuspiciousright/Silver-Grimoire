import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {createNarrative} from '../lib/narrative-store.js';import {createLibrary} from '../lib/library-store.js';
import {contextSelection} from '../lib/context-selection.js';import {buildAuxiliaryInput} from '../lib/memory-auxiliary.js';import {buildEvidenceInput,buildAuditInput} from '../lib/evidence-service.js';
const collect=async iter=>{const out=[];for await(const x of iter)out.push(x);return out};
test('real pinned context selection reads exact positions, validates their checksums, and aborts independently',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-range-'));t.after(()=>rm(root,{recursive:true,force:true}));const n=createNarrative(root,createLibrary(root));
 let s=await n.create({title:'Range',text:'Row zero.'});const id=s.id;for(let i=1;i<8;i++)s=await n.mutate(id,{revision:s.revision,op:'append',text:'Row '+i+'.'});
 const rev=s.revision,all=await collect(n.contextRows(id,rev));
 assert.deepEqual(await collect(contextSelection(n,id,rev,{from:4,to:7})),all.slice(4,7).map((row,i)=>({index:4+i,row})));
 assert.deepEqual(await collect(contextSelection(n,id,rev,{indices:[0,3,7]})),[0,3,7].map(index=>({index,row:all[index]})));
 assert.deepEqual(await collect(contextSelection(n,id,rev,{indices:[]})),[]);
 for(const indices of [[3,3],[8],[-1],[3,2]])await assert.rejects(collect(contextSelection(n,id,rev,{indices})));
 await assert.rejects(collect(contextSelection(n,id,rev,{from:6,to:5})));
 s=await n.mutate(id,{revision:rev,op:'edit',message:all[4]._memoryRef.id,text:'Changed row.'});
 assert.equal((await collect(contextSelection(n,id,rev,{indices:[4]})))[0].row.mes,all[4].mes);
 assert.notEqual((await collect(contextSelection(n,id,s.revision,{indices:[4]})))[0].row.mes,all[4].mes);
 const abort=new AbortController();abort.abort();await assert.rejects(collect(contextSelection(n,id,rev,{indices:[4],signal:abort.signal})),e=>e.name==='AbortError');
 // An unrelated object is never read, while corruption of any selected
 // object still rejects the entire source with the existing checksum guard.
 await writeFile(join(root,'objects',all[0]._memoryRef.hash+'.json'),'corrupt');
 assert.equal((await collect(contextSelection(n,id,rev,{indices:[4]})))[0].row.mes,all[4].mes);
 await assert.rejects(collect(contextSelection(n,id,rev,{indices:[0,4]})),/Object checksum mismatch/);
});

function fixture(size=500){
 const rows=Array.from({length:size},(_,i)=>({mes:'<ru>Ada inspected exhibit '+i+'.</ru><en>Ada inspected exhibit '+i+'.</en>',_memoryRef:{id:'r'+i,hash:'h'+i}}));
 const snap={id:'s',revision:4,messages:rows.length,rowIds:rows.map(r=>r._memoryRef.id)};
 const from=size-80,to=from+19,draft={id:'d',source:rows.slice(from-1,to).map(r=>r._memoryRef)};
 const c={id:'c',origin:'model',kind:'genesis',message:10,quote:'Ada inspected exhibit 9.',text:'Ada inspected exhibit 9.',category:'event',scope:'current',hidden:false,knows:[],source:rows[9]._memoryRef};
 const memory={mode:'chronicle',recent:14,draft,volumes:[],entities:[],facts:[],candidates:[c],questions:[],stableConfig:{enabled:false,living:false},epochConfig:{enabled:false},evidenceConfig:{genesis:true,anima:true}};
 const record={story:'s',revision:4,messages:rows.length,memory};
 let full=0,selected=0;
 const legacy={snapshot:async()=>snap,memory:async()=>record,async *contextRows(){for(const row of rows){full++;yield row}}};
 const fast={...legacy,async *contextSelection(id,revision,{from=0,to=rows.length,indices}={}){assert.equal(revision,4);for(const index of indices??Array.from({length:to-from},(_,i)=>from+i)){selected++;yield {index,row:rows[index]}}}};
 const counter={method:'fixture',measure:async messages=>messages.reduce((n,m)=>n+m.content.length/3,0)};
 return {rows,snap,from,to,record,c,memory,legacy,fast,counter,counts:()=>({full,selected}),reset:()=>{full=0;selected=0}};
}
test('late Chronicle and evidence preparation preserve exact packets while reading only the bounded source range',async()=>{
 const x=fixture(),body={story:'s',revision:4,context:100000,maxOutput:4000};
 for(const fn of [n=>buildAuxiliaryInput(n,{...body,kind:'chronicle',draftId:'d',includeEvidence:true}),n=>buildEvidenceInput(n,{...body,kind:'genesis',from:x.from,to:x.to},x.counter)]){
  x.reset();const a=await fn(x.legacy);assert(x.counts().full>=x.to);
  x.reset();const b=await fn(x.fast);assert.deepEqual(a.messages,b.messages);assert.deepEqual(x.counts(),{full:0,selected:20});
 }
});
test('ordinary audit reads exact citations and unchanged recent window; branch-aware audit still replays the entire history',async()=>{
 const x=fixture(),body={story:'s',revision:4,context:100000,maxOutput:4000};
 const compare=async record=>{
  x.reset();const a=await buildAuditInput(x.legacy,body,x.counter,record);assert.equal(x.counts().full,500);
  x.reset();const b=await buildAuditInput(x.fast,body,x.counter,record);
  assert.deepEqual(a.messages,b.messages);assert.deepEqual(a.proofPacket,b.proofPacket);assert.deepEqual(a.proofOriginals,b.proofOriginals);return x.counts();
 };
 assert.deepEqual(await compare(x.record),{full:0,selected:201});
 assert.deepEqual(await compare({...x.record,memory:{...x.memory,stableConfig:{enabled:true,living:true}}}),{full:500,selected:0});
 // Stale citation still fails closed, never inferred from neighboring rows.
 const stale={...x.record,memory:{...x.memory,candidates:[{...x.c,source:{...x.c.source,hash:'changed'}}]}};
 await assert.rejects(buildAuditInput(x.fast,body,x.counter,stale),/No current exact audit sources/);
});

test('Chronos later-observation audit resolves the missing old source by exact position without a second history scan',async()=>{
 const {awarenessVersion}=await import('../lib/chronos.js');
 const x=fixture(),oldText='Imelda recommended an ash broom to Anne.',newText='Anne told Sebastian about the ash broom.';
 const old=x.rows[249],last=x.rows.at(-1);old.mes=oldText;
 const target={id:'old-ash',kind:'genesis',category:'world',scope:'current',hidden:false,knows:[],text:oldText,quote:oldText,source:old._memoryRef};
 const version=awarenessVersion(target),observation={op:'AWARENESS',version,subject:'Sebastian',state:'known',basis:'told',quote:newText};
 last.mes='<ru>'+newText+'</ru><!--SC_WORLD_DELTA '+JSON.stringify([observation])+'-->\n<en><details><summary>recap</summary>'+newText+'</details></en>';
 const c={...x.c,source:last._memoryRef,message:500,quote:newText,text:newText};
 const memory={...x.memory,facts:[target],candidates:[c],stableConfig:{enabled:false,living:true},epochConfig:{enabled:true},worldPulseEnabled:true};
 const record={...x.record,memory},body={story:'s',revision:4,context:100000,maxOutput:4000};
 x.reset();const a=await buildAuditInput(x.legacy,body,x.counter,record);assert.equal(x.counts().full,750);
 x.reset();const b=await buildAuditInput(x.fast,body,x.counter,record);assert.deepEqual(x.counts(),{full:500,selected:1});
 assert.deepEqual(b.messages,a.messages);assert.deepEqual(b.proofOriginals,a.proofOriginals);
 const option=JSON.parse(b.messages[1].content).candidates[0].chronosOptions[0];assert.equal(option.target,target.id);assert.equal(option.version,version);
});

test('ordinary audit reuses its pinned snapshot for optional preset guidance and source positions',async()=>{
 const x=fixture(),body={story:'s',revision:4,context:100000,maxOutput:4000};
 const record={...x.record,memory:{...x.memory,chronicleAux:{includePreset:true}}};let snapshots=0;
 const instrument={...x.fast,async snapshot(...args){snapshots++;assert.deepEqual(args,['s',4]);return x.snap}};
 const spectrum={shared:async()=>({})};
 const baseline=await buildAuditInput(x.legacy,body,x.counter,record,null,'none',spectrum);
 x.reset();const optimized=await buildAuditInput(instrument,body,x.counter,record,null,'none',spectrum);
 assert.equal(snapshots,1);assert.deepEqual(x.counts(),{full:0,selected:201});assert.deepEqual(optimized.messages,baseline.messages);assert.deepEqual(optimized.proofOriginals,baseline.proofOriginals);
});
