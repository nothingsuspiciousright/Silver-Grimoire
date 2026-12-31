import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {createLibraryIndex,LIBRARY_BLOCK,possiblePhrase} from '../lib/astral-library-index.js';
import {createSceneIndexBackground} from '../lib/scene-index-background.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
const id='a'.repeat(32),id2='b'.repeat(32);
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'scene-auto-index-'));
 t.after(()=>rm(root,{recursive:true,force:true}));return root;
}
async function until(ok,ms=3000){const expiry=Date.now()+ms;do{if(await ok())return;await delay(15)}while(Date.now()<expiry);assert.fail('background condition did not arrive')}
const disk=root=>join(root,'astral-library-index');
async function stored(root,story=id){try{return JSON.parse(await readFile(join(disk(root),story+'.json'),'utf8'))}catch{return {blocks:{}}}}
function mock(stories){
 const reads=[];
 const n={reads,searchIndexStory:async id=>stories.get(id),list(){throw Error('Full library scan forbidden')},searchIndexKeys:async s=>Array.from({length:Math.ceil(s.messages/LIBRARY_BLOCK)},(_,i)=>'key'+i+':'+(s.changed===i?s.revision:0)),async searchSnapshot(s){return {keys:await n.searchIndexKeys(s),async *rows(start,end,signal){for(let i=start;i<end;i++){signal.throwIfAborted();reads.push([s.id,s.revision,i]);yield {index:i,row:{mes:'A private fictional sentence '+i}}}}}}};return n
}
test('automatic index stays cold until an observed target, coalesces revisions and touches only the changed block',async t=>{
 const root=await fixture(t),stories=new Map([[id,{id,revision:0,messages:200}],[id2,{id:id2,revision:0,messages:150}]]),n=mock(stories),index=createLibraryIndex(root,n);
 let allowed=false;const bg=createSceneIndexBackground(root,n,index,{canRun:()=>allowed,idleMs:15,tickMs:15});t.after(async()=>{bg.close();await bg.waitForIdle()});
 await delay(45);assert.deepEqual(n.reads,[]);
 bg.enqueue(stories.get(id),[2]);stories.set(id,{id,revision:1,messages:201,changed:2});bg.enqueue(stories.get(id),[2]);
 await delay(45);assert.deepEqual(n.reads,[]);allowed=true;bg.resume();
 await until(async()=>Object.hasOwn((await stored(root)).blocks,'2'));
 assert.equal(n.reads.length,64);assert.ok(n.reads.every(([story,rev,i])=>story===id&&rev===1&&i>=128&&i<192));
 assert.deepEqual(Object.keys((await stored(root)).blocks),['2']);
 assert.equal(possiblePhrase((await stored(root)).blocks[2].bits,'private fictional sentence'),true);
 bg.enqueue(stories.get(id),[2]);await delay(100);assert.equal(n.reads.length,64,'warm block should be reused');
 assert.equal((await readdir(disk(root))).includes(id2+'.json'),false);
});
test('foreground cancellation does not publish a partial block, retry resumes pending targets after reopening',async t=>{
 const root=await fixture(t),stories=new Map([[id,{id,revision:0,messages:130}]]),n=mock(stories);
 let entered=false,release=false;
 const snapshot=n.searchSnapshot;n.searchSnapshot=async s=>{const x=await snapshot(s),rows=x.rows;x.rows=async function*(start,end,signal){entered=true;while(!release){signal.throwIfAborted();await delay(5)}yield* rows(start,end,signal)};return x};
 const first=createSceneIndexBackground(root,n,createLibraryIndex(root,n),{idleMs:10,tickMs:10});t.after(async()=>{first.close();await first.waitForIdle()});
 first.enqueue(stories.get(id),[1,2]);await until(()=>entered);first.pause();await first.waitForIdle();first.close();
 assert.deepEqual((await stored(root)).blocks,{});
 const pending=JSON.parse(await readFile(join(disk(root),'pending.json'),'utf8'));assert.deepEqual(pending.jobs[0].blocks,[1,2]);assert.ok(!JSON.stringify(pending).includes('private fictional'));
 release=true;const second=createSceneIndexBackground(root,n,createLibraryIndex(root,n),{idleMs:10,tickMs:10});t.after(async()=>{second.close();await second.waitForIdle()});
 await until(async()=>Object.keys((await stored(root)).blocks).length===2);
 assert.deepEqual(Object.keys((await stored(root)).blocks),['1','2']);assert.equal(n.reads.length,66);
});
test('native publication observer reports changed blocks only and not settings, metadata or old stories',async t=>{
 const root=await fixture(t),n=createNarrative(root,createLibrary(root));let story=await n.create({title:'Old test fixture',text:'first'});
 for(let i=1;i<66;i++)story=await n.mutate(story.id,{revision:story.revision,op:'append',text:'fixture '+i});
 const events=[];n.setSearchIndexObserver((story,blocks)=>events.push({story,blocks}));
 assert.equal(events.length,0);
 story=await n.mutate(story.id,{revision:story.revision,op:'rename',title:'Renamed'});assert.deepEqual(events.at(-1).blocks,[]);
 story=await n.mutate(story.id,{revision:story.revision,op:'append',text:'newest'});assert.deepEqual(events.at(-1).blocks,[1]);
 const rows=(await n.snapshot(story.id)).rowIds;
 story=await n.mutate(story.id,{revision:story.revision,op:'edit',message:rows[1],text:'changed'});assert.deepEqual(events.at(-1).blocks,[0]);
 story=await n.mutate(story.id,{revision:story.revision,op:'delete',message:rows[1]});assert.deepEqual(events.at(-1).blocks,[0,1]);
 const newStory=await n.create({title:'New fixture',text:'new'});assert.equal(events.at(-1).story.id,newStory.id);assert.deepEqual(events.at(-1).blocks,[0]);
});
test('graceful shutdown before any idle tick persists the pending target without reading original rows',async t=>{
 const root=await fixture(t),stories=new Map([[id,{id,revision:2,messages:200}]]),n=mock(stories);
 const first=createSceneIndexBackground(root,n,createLibraryIndex(root,n),{idleMs:10000});t.after(async()=>{first.close();await first.waitForIdle()});
 first.enqueue(stories.get(id),[2]);await first.flushPending();first.close();
 assert.deepEqual(n.reads,[]);assert.equal((await stored(root)).blocks[2],undefined);
 const second=createSceneIndexBackground(root,n,createLibraryIndex(root,n),{idleMs:10,tickMs:10});t.after(async()=>{second.close();await second.waitForIdle()});
 await until(async()=>Object.hasOwn((await stored(root)).blocks,'2'));assert.equal(n.reads.length,64);
});
test('Scene Finder automatically warms newly saved native chats and retains exact current hits',async t=>{
 const {createSceneFinder}=await import('../lib/scene-finder.js');
 const root=await fixture(t),n=createNarrative(root,createLibrary(root));
 const old=await n.create({title:'Pre-existing native fixture',text:'Cold exact needle'});
 const finder=createSceneFinder(n,root);t.after(async()=>{finder.closeBackground();await finder.waitForBackground()});
 finder.pauseBackground();
 let s=await n.create({title:'New native fixture',text:'Warm fictional needle'});
 s=await n.mutate(s.id,{revision:s.revision,op:'append',text:'Second needle'});
 assert.equal(Object.keys((await stored(root,s.id)).blocks).length,0);
 assert.equal((await finder.search({query:'needle'})).hits.length,3,'cold exact search still works immediately');
 finder.resumeBackground();
 await until(async()=>Object.hasOwn((await stored(root,s.id)).blocks,'0'),5000);
 assert.equal(Object.keys((await stored(root,old.id)).blocks).length,0);
 finder.pauseBackground();
 const ids=(await n.snapshot(s.id)).rowIds;
 s=await n.mutate(s.id,{revision:s.revision,op:'edit',message:ids[1],text:'New current target'});
 assert.equal((await finder.search({query:'current target'})).hits.length,1,'a stale index never hides newly edited text');
 finder.resumeBackground();
 await until(async()=>possiblePhrase((await stored(root,s.id)).blocks[0]?.bits,'current target'),5000);
});

test('native revisions really reuse the indexed prefix, but an edited swipe plus append rebuilds',async t=>{
 const root=await fixture(t),n=createNarrative(root,createLibrary(root)),idx=createLibraryIndex(root,n);
 let story=await n.create({title:'Append-only index',text:'Fictional first scene'}),reads=0;
 const snapshot=n.searchSnapshot;n.searchSnapshot=async s=>{const x=await snapshot(s),rows=x.rows;x.rows=async function*(...args){for await(const item of rows(...args)){reads++;yield item}};return x};
 const target=s=>({id:s.id,revision:s.revision,messages:s.messages});
 const build=s=>idx.buildBlock(target(s),0,new AbortController().signal);
 await build(story);assert.equal(reads,1);
 story=await n.mutate(story.id,{revision:story.revision,op:'append',text:'Fictional next scene'});
 reads=0;await build(story);assert.equal(reads,1);
 const ids=(await n.snapshot(story.id)).rowIds;
 story=await n.mutate(story.id,{revision:story.revision,op:'edit',message:ids[0],text:'A unique revised opening'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',text:'Fictional third scene'});
 reads=0;await build(story);assert.equal(reads,3);
 const block=(await stored(root,story.id)).blocks[0];
 assert.ok(possiblePhrase(block.bits,'unique revised opening'));assert.equal(block.count,3);
});
