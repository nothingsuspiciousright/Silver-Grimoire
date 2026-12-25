import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,lstat,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArchiveSearchCursor} from '../lib/archive-search-cursor.js';
import {createSceneFinder} from '../lib/scene-finder.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createLibrary} from '../lib/library-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {Readable} from 'node:stream';

test('archive seeks resume validated row boundaries without rereading a prefix, and invalidate after same-size changes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'archive-seek-'));t.after(()=>rm(root,{recursive:true,force:true}));const path=join(root,'source.jsonl');
 const messages=Array.from({length:150},(_,i)=>({name:'Narrator',mes:'雪 🌙 '+i+' '+('Пример '.repeat(2000))}));
 const lines=['\ufeff'+JSON.stringify({chat_metadata:{}}),'',...messages.map(x=>JSON.stringify(x))];
 const body=lines.map((l,i)=>l+(i%3===0?'\r\n':i%3===1?'\n':'\r')).join('');
 await writeFile(path,body);const seeks=[],read=createArchiveSearchCursor({onSeek:p=>seeks.push(p)}),stat=()=>lstat(path,{bigint:true});
 async function collect(start){const out=[];for await(const r of read(path,await stat(),start))out.push(r);return out}
 assert.deepEqual((await collect(0)).map(r=>r.row),messages);
 const later=await collect(131);assert.equal(seeks[1].index,128);assert.ok(seeks[1].offset>0);assert.deepEqual(later.map(r=>r.index),Array.from({length:19},(_,i)=>131+i));assert.deepEqual(later.map(r=>r.row),messages.slice(131));
 const edit=body.replace('雪 🌙 131 ','雪 🌙 999 ');assert.equal(Buffer.byteLength(edit),Buffer.byteLength(body));await writeFile(path,edit);const now=new Date(Date.now()+2000);await utimes(path,now,now);
 const changed=await collect(131);assert.deepEqual(seeks[2],{index:0,offset:0});assert.match(changed[0].row.mes,/999/);
});

test('real saved lazy archive returns exact cursor results and persistent bloom shards across service restart',async t=>{
 const root=await mkdtemp(join(tmpdir(),'archive-seek-real-'));t.after(()=>rm(root,{recursive:true,force:true}));const lib=createLibrary(root),identity=createIdentity(root),card=await identity.save({kind:'character',payload:{name:'Fixture'}}),n=createNarrative(root,lib,identity);
 const rows=Array.from({length:256},(_,i)=>({name:'Narrator',mes:i%19===0?'редкая метка '+i:'обычный рассказ '+i}));
 const {entry}=await lib.importStream(Readable.from([rows.map(x=>JSON.stringify(x)).join('\r\n')+'\r\n']),'branch.jsonl');
 const story=await n.registerArchiveStory(entry,'Fixture',{character:card.id}),f=createSceneFinder(n,root);
 let cursor=null;do{const page=await f.search({mode:'index',cursor});cursor=page.next}while(cursor);
 f.closeBackground();const reopenedNarrative=createNarrative(root,lib,identity);let actualRows=0;const reopened=createSceneFinder({...reopenedNarrative,async *searchRows(...args){for await(const r of reopenedNarrative.searchRows(...args)){actualRows++;yield r}}},root);t.after(()=>reopened.closeBackground());
 let reused=0;cursor=null;do{const page=await reopened.search({mode:'index',cursor});reused+=page.indexed;cursor=page.next}while(cursor);assert.equal(reused,256);assert.equal(actualRows,0);
 const hits=[];cursor=null;do{const page=await reopened.search({query:'редкая метка',limit:1,cursor});hits.push(...page.hits);cursor=page.next}while(cursor);
 assert.deepEqual(hits.map(x=>x.index),rows.map((r,i)=>r.mes.startsWith('редкая')?i:-1).filter(i=>i>=0));assert.equal((await n.snapshot(story.id)).lazy,true);
});

test('updater cancellation settles a lazy archive reader stalled on an incomplete JSONL line',async()=>{
 const {PassThrough}=await import('node:stream');
 const {createRequestActivity}=await import('../lib/request-activity.js');
 const {setTimeout:delay}=await import('node:timers/promises');
 const st={dev:1n,ino:2n,size:100n,mtimeNs:3n,ctimeNs:4n};
 const stream=new PassThrough();let closed=false,opened;
 const ready=new Promise(r=>opened=r);
 const reader=createArchiveSearchCursor({openFile:async()=>({stat:async()=>st,createReadStream(){opened();return stream},async close(){closed=true}})});
 const activity=createRequestActivity(),job=activity.begin('POST','/api/stories/search');
 const task=(async()=>{try{for await(const row of reader('synthetic.jsonl',st,0,job.controller.signal))assert.fail('Partial row must not be emitted')}finally{job.finish()}})();
 const rejected=assert.rejects(task,/Search stopped for update/);
 try{
  await ready;stream.write('{"mes":"incomplete');await delay(5);
  assert.equal(activity.summary().searches,1);
  assert.equal(await activity.cancelSearches(1000),true);
  await rejected;assert.equal(activity.summary().searches,0);assert.equal(stream.destroyed,true);assert.equal(closed,true);
 }finally{stream.destroy()}
});

test('abort during archive reader setup closes the file without waiting for any stream data',async()=>{
 const {PassThrough}=await import('node:stream');
 const ac=new AbortController(),st={dev:1n,ino:2n,size:100n,mtimeNs:3n,ctimeNs:4n},stream=new PassThrough();
 let closed=false;
 const reader=createArchiveSearchCursor({openFile:async()=>({stat:async()=>st,createReadStream(){ac.abort(new Error('cancel during setup'));return stream},async close(){closed=true}})});
 await assert.rejects(async()=>{for await(const row of reader('synthetic.jsonl',st,0,ac.signal))assert.fail('Unexpected row')},/cancel during setup/);
 assert.equal(closed,true);assert.equal(stream.destroyed,true);
});
