import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';
async function setup(t){const root=await mkdtemp(join(tmpdir(),'starlight-story-'));t.after(()=>rm(root,{recursive:true,force:true}));const data=join(root,'data'),lib=createLibrary(data),story=createNarrative(data,lib);return {root,data,lib,story}}
async function exported(story,id,rev){let s='';for await(const line of story.exportRows(id,rev))s+=line;return s}
const rows=s=>s.trim().split('\n').map(l=>JSON.parse(l));
test('create append edit alternate select branch clone and stale writes',async t=>{
 const {story}=await setup(t);let v=await story.create({title:'Original',text:'First',role:'assistant'});const id=v.id;const first=(await story.snapshot(id)).rowIds[0];
 v=await story.mutate(id,{revision:v.revision,op:'append',text:'Second',role:'user'});const second=(await story.snapshot(id)).rowIds[1];
 v=await story.mutate(id,{revision:v.revision,op:'alternate',message:first,text:'Other'});v=await story.mutate(id,{revision:v.revision,op:'select',message:first,variant:0});
 assert.equal(rows(await exported(story,id,v.revision))[0].mes,'First');
 v=await story.mutate(id,{revision:v.revision,op:'edit',message:first,text:'Edited'});
 assert.deepEqual(rows(await exported(story,id,v.revision))[0].swipes,['Edited','Other']);
 assert.deepEqual((await story.snapshot(id)).rowIds,[first,second]);
 const branch=await story.mutate(id,{revision:v.revision,op:'branch',message:first,title:'Branch'});
 assert.notEqual(branch.id,id);assert.equal(branch.messages,1);assert.equal(branch.parent.message,first);
 const clone=await story.mutate(id,{revision:v.revision,op:'clone',title:'Clone'});assert.equal(clone.messages,2);
 await story.mutate(branch.id,{revision:0,op:'edit',message:first,text:'Branch only'});
 assert.equal(rows(await exported(story,id,v.revision))[0].mes,'Edited');
 await assert.rejects(story.mutate(id,{revision:0,op:'delete',message:first}),e=>e.status===409);
 v=await story.mutate(id,{revision:v.revision,op:'delete',message:second});assert.equal(v.messages,1);
 await assert.rejects(story.mutate(id,{revision:v.revision,op:'delete',message:first}));
 assert.equal((await story.snapshot(id)).revision,v.revision);
});
test('multi-step undo redo, new change clears redo, restart and conflict',async t=>{
 const {story,data,lib}=await setup(t);let v=await story.create({title:'A',text:'One'});const id=v.id;
 for(const text of ['Two','Three'])v=await story.mutate(id,{revision:v.revision,op:'append',text});
 for(const n of [2,1]){v=await story.mutate(id,{revision:v.revision,op:'undo'});assert.equal(v.messages,n)}
 for(const n of [2,3]){v=await story.mutate(id,{revision:v.revision,op:'redo'});assert.equal(v.messages,n)}
 v=await story.mutate(id,{revision:v.revision,op:'undo'});v=await story.mutate(id,{revision:v.revision,op:'append',text:'Different'});assert.equal(v.redo,0);
 const restarted=createNarrative(data,lib);assert.equal(rows(await exported(restarted,id,v.revision)).at(-1).mes,'Different');
 const p=await Promise.allSettled([restarted.mutate(id,{revision:v.revision,op:'rename',title:'A'}),restarted.mutate(id,{revision:v.revision,op:'rename',title:'B'})]);assert.equal(p.filter(x=>x.status==='fulfilled').length,1);assert.equal(p.filter(x=>x.status==='rejected')[0].reason.status,409);
});
test('import original preserved, unchanged row JSON preserved, backup restores working versions',async t=>{
 const {root,data,story,lib}=await setup(t);const original=Buffer.from('\uFEFF{"chat_metadata":{"unknown":true}}\r\n{"mes":"A","swipes":["A","B"],"swipe_id":0,"swipe_info":[{"x":1},{"x":2}],"extra":{"x":7}}\r\n{"mes":"untouched","number":9007199254740993123}\r\n');
 const {entry}=await lib.importStream(Readable.from([original]),'Test.jsonl');
 let v=await story.create({source:entry.id});const id=v.id;const msg=(await story.snapshot(id)).rowIds[0];
 v=await story.mutate(id,{revision:v.revision,op:'alternate',message:msg,text:'C'});
 const exp=await exported(story,id,v.revision);assert.match(exp,/9007199254740993123/);assert.deepEqual(rows(exp)[1].swipe_info,[{x:1},{x:2},null]);assert.deepEqual(await readFile((await lib.source(entry.id)).path),original);
 const backup=join(root,'backup'),restored=join(root,'restored');await makeBackup(data,backup);await restoreBackup(backup,restored);
 const l2=createLibrary(restored),s2=createNarrative(restored,l2);assert.equal(await exported(s2,id,v.revision),exp);assert.deepEqual(await readFile((await l2.source(entry.id)).path),original);
 const undone=await s2.mutate(id,{revision:v.revision,op:'undo'});assert.equal(rows(await exported(s2,id,undone.revision))[1].mes,'A');
});
test('incomplete manifest and bad object do not silently become history',async t=>{
 const {story,data}=await setup(t);const v=await story.create({title:'A',text:'One'});await writeFile(join(data,'stories',v.id,'0000000001.json.abandoned.tmp'),'partial');
 assert.equal((await story.snapshot(v.id)).revision,0);const [object]=await readdir(join(data,'objects'));await writeFile(join(data,'objects',object),'corrupt');
 await assert.rejects(exported(story,v.id,0),/Object checksum mismatch/);
});

test('explicit user history rename is exact, role and range limited, and undoable',async t=>{
 const {story}=await setup(t);let v=await story.create({title:'Facet rename',text:'Mell spoke.',role:'user',name:'Mell'});const id=v.id;
 for(const [role,name,text] of [['assistant','Mell','Narrator with same name'],['user','Mell','Another Mell line'],['user','Other','Different persona'],['user','Mell','Outside selected range']])v=await story.mutate(id,{revision:v.revision,op:'append',role,name,text});
 const ids=(await story.snapshot(id)).rowIds,prior=await exported(story,id,v.revision);
 v=await story.mutate(id,{revision:v.revision,op:'rename-user-history',from:'Mell',to:'Gretel',first:1,last:4});
 const a=rows(await exported(story,id,v.revision));assert.deepEqual(a.map(x=>x.name),['Gretel','Mell','Gretel','Other','Mell']);assert.deepEqual(a.map(x=>x.mes),rows(prior).map(x=>x.mes));assert.deepEqual((await story.snapshot(id)).rowIds,ids);
 v=await story.mutate(id,{revision:v.revision,op:'undo'});assert.equal(await exported(story,id,v.revision),prior);
});

test('bounded ordered history reads preserve exact original rows and revision isolation',async t=>{
 const {story,lib}=await setup(t);
 const records=Array.from({length:33},(_,i)=>JSON.stringify({mes:'Message '+i,is_user:i%2===0,swipes:['Alternative '+i],extra:{fixture:i}}));
 const header=JSON.stringify({chat_metadata:{fixture:true}});
 const {entry}=await lib.importStream(Readable.from([Buffer.from([header,...records].join('\n')+'\n')]),'Ordered.jsonl');
 let v=await story.create({source:entry.id});const id=v.id,rev=v.revision,ids=(await story.snapshot(id)).rowIds;
 const iterator=story.contextRows(id,rev);const first=await iterator.next();assert.equal(first.value.mes,'Message 0');
 v=await story.mutate(id,{revision:rev,op:'edit',message:ids[10],text:'Edited later revision'});
 const read=[first.value];for await(const row of iterator)read.push(row);
 assert.deepEqual(read.map(r=>r.mes),records.map(r=>JSON.parse(r).mes));assert.deepEqual(read.map(r=>r._memoryRef.id),ids);
 assert.equal(await exported(story,id,rev),[header,...records].join('\n')+'\n');
 const fresh=[];for await(const row of story.contextRows(id,v.revision))fresh.push(row);
 assert.equal(fresh[10].mes,'Edited later revision');assert.notEqual(fresh[10]._memoryRef.hash,read[10]._memoryRef.hash);
});
test('ordered prefetch does not hide corruption or leak rejection when consumer stops early',async t=>{
 const {story,lib,data}=await setup(t);
 const records=Array.from({length:12},(_,i)=>JSON.stringify({mes:'Record '+i}));
 const {entry}=await lib.importStream(Readable.from([Buffer.from(records.join('\n')+'\n')]),'Corruption.jsonl');
 const v=await story.create({source:entry.id}),manifest=JSON.parse(await readFile(join(data,'stories',v.id,'0000000000.json'),'utf8'));
 await writeFile(join(data,'objects',manifest.rows[3].hash+'.json'),'bad checksum');
 const short=story.contextRows(v.id,v.revision);assert.equal((await short.next()).value.mes,'Record 0');await short.return();
 const seen=[];await assert.rejects(async()=>{for await(const row of story.contextRows(v.id,v.revision))seen.push(row.mes)},/Object checksum mismatch/);
 assert.deepEqual(seen,['Record 0','Record 1','Record 2']);
});

test('revision cache never aliases caller state or masks changed files',async t=>{
 const {story,data}=await setup(t);let v=await story.create({title:'Cache',text:'First'});const id=v.id;
 const first=await story.snapshot(id);first.rowIds[0]='changed by caller';
 const again=await story.snapshot(id);assert.notEqual(again.rowIds[0],first.rowIds[0]);assert(story.revisionCacheStats().hits>0);
 v=await story.mutate(id,{revision:v.revision,op:'append',text:'Second'});assert.equal((await story.snapshot(id)).messages,2);assert.equal((await story.snapshot(id,0)).messages,1);
 const path=join(data,'stories',id,'0000000000.json');await writeFile(path,'invalid JSON after cache warm');
 await assert.rejects(story.snapshot(id,0),SyntaxError);
 assert.equal((await story.snapshot(id)).messages,2);
});

test('last chat preview uses selected final revision and not earlier rows',async t=>{
 const {story}=await setup(t);let v=await story.create({title:'Preview',text:'First'});v=await story.mutate(v.id,{revision:v.revision,op:'append',text:'Second'});
 const final=(await story.snapshot(v.id)).rowIds.at(-1);assert.equal((await story.lastChatRow(v)).mes,'Second');
 v=await story.mutate(v.id,{revision:v.revision,op:'alternate',message:final,text:'Selected alternative'});assert.equal((await story.lastChatRow(v)).mes,'Selected alternative');
 v=await story.mutate(v.id,{revision:v.revision,op:'undo'});assert.equal((await story.lastChatRow(v)).mes,'Second');
});

test('chat card favorite and recoverable trash preserve history and export',async t=>{
 const {story,data,lib}=await setup(t);let v=await story.create({title:'Chat',text:'First',role:'assistant'});
 const before=await exported(story,v.id,v.revision),id=v.id,updated=v.updatedAt;
 v=await story.mutate(id,{revision:v.revision,op:'story-favorite',favorite:true});assert.equal(v.favorite,true);assert.equal(v.updatedAt,updated);
 v=await story.mutate(id,{revision:v.revision,op:'story-trash'});assert.equal(v.trashed,true);assert.equal((await story.list()).stories.length,0);assert.equal((await story.list({trash:true})).stories[0].id,id);
 await assert.rejects(story.mutate(id,{revision:v.revision,op:'append',text:'No'}),e=>e.status===409);
 const restarted=createNarrative(data,lib);v=await restarted.mutate(id,{revision:v.revision,op:'story-restore'});assert.equal(v.trashed,false);assert.equal(v.favorite,true);assert.equal(await exported(restarted,id,v.revision),before);
 let plain='';for await(const chunk of restarted.exportText(id,v.revision))plain+=chunk;assert.equal(plain,'Narrator: First\n\n');
});

 test('manual interrupted response recovery is atomic, preserves text and rejects stale duplicate saves',async t=>{
 const {story}=await setup(t);let v=await story.create({title:'Recovery',text:'Opening',role:'assistant'});const id=v.id;
 const first=(await story.snapshot(id)).rowIds[0];
 const draft='User message',partial='<ru>Unfinished prose';const before=v.revision;
 v=await story.mutate(id,{revision:before,op:'recover-partial',mode:'send',draft,text:partial});
 assert.equal(v.messages,3);let saved=rows(await exported(story,id,v.revision));assert.equal(saved[1].mes,draft);assert.equal(saved[2].mes,partial);assert.equal(saved[2].extra.recovered_partial,true);assert.equal(saved[2].extra.usage,null);
 await assert.rejects(story.mutate(id,{revision:before,op:'recover-partial',mode:'send',draft,text:partial}),e=>e.status===409);
 const tail=(await story.snapshot(id)).rowIds[2];
 v=await story.mutate(id,{revision:v.revision,op:'recover-partial',mode:'continue',text:' completed.</ru>'});
 saved=rows(await exported(story,id,v.revision));assert.equal(saved[2].mes,partial+' completed.</ru>');assert.deepEqual(saved[2].swipes,[partial,partial+' completed.</ru>']);assert.equal(v.messages,3);assert.equal((await story.snapshot(id)).rowIds[2],tail);assert.equal((await story.snapshot(id)).rowIds[0],first);
 });

test('last five swipes export pairs each saved answer with its own immutable memory',async t=>{
 const {story,lib}=await setup(t);
 const swipes=Array.from({length:7},(_,i)=>'Answer '+i+'\n<en>recap '+i+'</en>'),info=[];
 for(let i=0;i<7;i++){
  const ref=i===4?null:await story.saveMemoryDelivery({mode:'chronicle',generationMode:'regenerate',wireObserved:i!==5,entries:[{source:'memory:verified',role:'system',tokens:i+1,text:'Memory '+i,confirmed:i!==5}],relevance:{version:1,items:[],fixture:i}});
  info.push({send_date:'2026-01-0'+(i+1),extra:{memory_trace_ref:ref,model:'model-'+i,generation_mode:'regenerate',finish_reason:'stop',usage:{prompt_tokens:100+i},api_key:'must-not-export',reasoning:'must-not-export'}});
 }
 const row={name:'Narrator',is_user:false,mes:swipes[1],swipes,swipe_id:1,swipe_info:info,extra:info[1].extra};
 const {entry}=await lib.importStream(Readable.from([Buffer.from(JSON.stringify(row)+'\n')]),'Comparison.jsonl');
 const v=await story.create({source:entry.id}),message=(await story.snapshot(v.id)).rowIds[0],before=await exported(story,v.id,v.revision);
 const result=await story.readMemorySwipeComparison(v.id,message,v.revision);
 assert.equal(result.totalVariants,7);assert.equal(result.chosen,1);
 assert.deepEqual(result.variants.map(x=>x.variant),[2,3,4,5,6]);
 for(const item of result.variants){
  assert.equal(item.text,swipes[item.variant]);assert.equal(item.model,'model-'+item.variant);assert.equal(item.usage.prompt_tokens,100+item.variant);
  if(item.variant===4){assert.equal(item.delivery,null);assert.equal(item.memoryStatus,'unavailable');continue}
  assert.equal(item.delivery.entries[0].text,'Memory '+item.variant);
  assert.equal(item.delivery.relevance.fixture,item.variant);
  assert.equal(item.memoryStatus,item.variant===5?'compiler-only':'wire-observed');
 }
 const old=await story.readMemorySwipeComparison(v.id,message,v.revision,[1]);
 assert.equal(old.variants.length,1);assert.equal(old.variants[0].variant,1);assert.equal(old.variants[0].text,swipes[1]);
 assert.equal(old.variants[0].delivery.entries[0].text,'Memory 1');
 const pair=await story.readMemorySwipeComparison(v.id,message,v.revision,[6,0]);
 assert.deepEqual(pair.variants.map(x=>x.variant),[0,6]);
 for(const invalid of [[],[1,1],[7],[-1],[0,1,2,3,4,5]])await assert.rejects(story.readMemorySwipeComparison(v.id,message,v.revision,invalid),/Choose 1–5 available variants/);
 assert(!JSON.stringify(result).includes('must-not-export'));
 assert.equal(await exported(story,v.id,v.revision),before);
 assert.equal((await story.snapshot(v.id)).revision,v.revision);
 const single=await story.create({title:'No snapshot',text:'Single response',role:'assistant'});
 const singleResult=await story.readMemorySwipeComparison(single.id,(await story.snapshot(single.id)).rowIds[0],single.revision);
 assert.equal(singleResult.variants.length,1);assert.equal(singleResult.variants[0].delivery,null);
});

test('elastic runtime hint is revision-local, survives restart, and is not inherited by edited or forked history',async t=>{
 const {story,data,lib}=await setup(t);let v=await story.create({title:'Elastic',text:'Opening',role:'assistant'});
 const state={version:1,configured:24000,ceiling:24000,effective:24000,quietTurns:1};
 v=await story.commitGeneration(v.id,{revision:v.revision,mode:'send',draft:'A walk',result:{text:'Quiet reply'},elasticState:state});
 assert.deepEqual((await story.snapshot(v.id)).elasticState,state);
 assert.deepEqual((await createNarrative(data,lib).snapshot(v.id)).elasticState,state);
 const snap=await story.snapshot(v.id);
 const fork=await story.mutate(v.id,{revision:v.revision,op:'branch',message:snap.rowIds.at(-1)});
 assert.equal((await story.snapshot(fork.id)).elasticState,null);
 const clone=await story.mutate(v.id,{revision:v.revision,op:'clone'});
 assert.equal((await story.snapshot(clone.id)).elasticState,null);
 v=await story.mutate(v.id,{revision:v.revision,op:'append',role:'user',text:'Next'});
 assert.deepEqual((await story.snapshot(v.id)).elasticState,state);
 v=await story.mutate(v.id,{revision:v.revision,op:'edit',message:snap.rowIds[0],text:'Changed opening'});
 assert.equal((await story.snapshot(v.id)).elasticState,null);
 v=await story.mutate(v.id,{revision:v.revision,op:'undo'});
 assert.equal((await story.snapshot(v.id)).elasticState,null);
});

test('tail deletion preserves the selected swipe and allows local navigation and a fresh generation',async t=>{
 const {story}=await setup(t);
 let v=await story.create({title:'Tail',text:'First',role:'assistant'});
 const {id}=v,first=(await story.snapshot(id)).rowIds[0];
 const act=async body=>v=await story.mutate(id,{revision:v.revision,...body});
 await act({op:'alternate',message:first,text:'Second'});
 await act({op:'append',role:'user',text:'remove'});
 const before=await story.snapshot(id);
 await act({op:'delete',message:before.rowIds.at(-1)});
 const patch=await story.delta(id,before.revision,v.revision);
 assert.deepEqual(patch.rows,[]);assert.equal(patch.story.lastRole,'assistant');assert.deepEqual(patch.story.rowIds,[first]);
 assert.equal(rows(await exported(story,id,v.revision)).at(-1).swipe_id,1);
 await act({op:'select',message:first,variant:0});
 await act({op:'alternate',message:first,text:'Third'});
 assert.deepEqual(rows(await exported(story,id,v.revision)).at(-1).swipes,['First','Second','Third']);
 await act({op:'append',role:'user',text:'keep'});const mid=v.revision;
 await act({op:'delete',message:first});assert.equal((await story.delta(id,mid,v.revision)).reload,true);
});

test('list metadata stays detached and follows new revisions and removed directories',async t=>{
 const {story,data,lib}=await setup(t);
 let v=await story.create({title:'Original',text:'One'});
 const first=await story.list();
 first.stories[0].title='Client mutation';
 assert.equal((await story.list()).stories[0].title,'Original');
 v=await story.mutate(v.id,{revision:v.revision,op:'append',text:'Two'});
 assert.equal((await story.list()).stories[0].messages,2);
 assert.deepEqual(await story.list(),await createNarrative(data,lib).list());
 await rm(join(data,'stories',v.id),{recursive:true});
 assert.equal((await story.list()).stories.length,0);
});

test('quick erase undo is per-message, exact, sequential and durable without entering exported prose',async t=>{
 const {root,data,lib,story}=await setup(t);let v=await story.create({title:'Erase',text:'A\u2800red\u00a0blue green Z'});const id=v.id,first=(await story.snapshot(id)).rowIds[0];
 const mutate=async body=>{v=await story.mutate(id,{revision:v.revision,...body});return v};
 await mutate({op:'append',text:'Other row'});const second=(await story.snapshot(id)).rowIds[1];
 const original='A\u2800red\u00a0blue green Z',one='A\u2800blue green Z',two='A\u2800green Z';
 await mutate({op:'edit',message:first,text:one,erase:{start:2,end:6,replacement:''}});
 await mutate({op:'edit',message:first,text:two,erase:{start:2,end:7,replacement:''}});
 assert.deepEqual((await story.snapshot(id)).eraseUndo,{[first]:2});
 assert.deepEqual((await story.delta(id,v.revision-1,v.revision)).story.eraseUndo,{[first]:2});
 await mutate({op:'edit',message:second,text:'New other row'});
 const restarted=createNarrative(data,lib);assert.deepEqual((await restarted.snapshot(id)).eraseUndo,{[first]:2});
 const current=await exported(restarted,id,v.revision);assert.equal(rows(current)[0].mes,two);assert.doesNotMatch(current,/eraseUndo|red|blue/);
 const backup=join(root,'erase-backup'),restored=join(root,'erase-restored');await makeBackup(data,backup);await restoreBackup(backup,restored);const copy=createNarrative(restored,createLibrary(restored));assert.deepEqual((await copy.snapshot(id)).eraseUndo,{[first]:2});const copyUndo=await copy.mutate(id,{revision:v.revision,op:'edit',message:first,restoreErase:true});assert.equal(rows(await exported(copy,id,copyUndo.revision))[0].mes,one);
 v=await restarted.mutate(id,{revision:v.revision,op:'edit',message:first,restoreErase:true});assert.deepEqual((await restarted.snapshot(id)).eraseUndo,{[first]:1});assert.deepEqual(rows(await exported(restarted,id,v.revision)).map(r=>r.mes),[one,'New other row']);
 v=await restarted.mutate(id,{revision:v.revision,op:'edit',message:first,restoreErase:true});assert.deepEqual((await restarted.snapshot(id)).eraseUndo,{});assert.deepEqual(rows(await exported(restarted,id,v.revision)).map(r=>r.mes),[original,'New other row']);
 await assert.rejects(restarted.mutate(id,{revision:v.revision,op:'edit',message:first,restoreErase:true}),e=>e.status===409);
 v=await restarted.mutate(id,{revision:v.revision,op:'undo'});assert.deepEqual((await restarted.snapshot(id)).eraseUndo,{[first]:1});
 v=await restarted.mutate(id,{revision:v.revision,op:'redo'});assert.deepEqual((await restarted.snapshot(id)).eraseUndo,{});
});

test('quick erase undo is scoped to swipe and refuses changed text or fabricated deletions',async t=>{
 const {story}=await setup(t);let v=await story.create({title:'Swipe erase',text:'First red blue'});const id=v.id,message=(await story.snapshot(id)).rowIds[0];
 const mutate=async body=>{v=await story.mutate(id,{revision:v.revision,message,...body});return v};
 await assert.rejects(mutate({op:'edit',text:'First BAD blue',erase:{start:6,end:9,replacement:'BAD'}}),e=>e.status===409);
 let regexCalls=0;story.setRegexProcessor(async(_id,_revision,items)=>{regexCalls++;return items.map(x=>x.value+'!')});
 await mutate({op:'edit',text:'First blue',erase:{start:6,end:10,replacement:''}});assert.equal(regexCalls,0);
 await mutate({op:'alternate',text:'Other variant'});assert.deepEqual((await story.snapshot(id)).eraseUndo,{});
 await mutate({op:'select',variant:0});assert.deepEqual((await story.snapshot(id)).eraseUndo,{[message]:1});
 const priorCalls=regexCalls;await mutate({op:'edit',restoreErase:true});assert.equal(regexCalls,priorCalls);assert.deepEqual(rows(await exported(story,id,v.revision))[0].swipes,['First red blue','Other variant!']);
 await mutate({op:'edit',text:'First blue',erase:{start:6,end:10,replacement:''}});await mutate({op:'edit',text:'A deliberate replacement'});
 assert.deepEqual((await story.snapshot(id)).eraseUndo,{});await assert.rejects(mutate({op:'edit',restoreErase:true}),e=>e.status===409);
});
