import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSceneFinder} from '../lib/scene-finder.js';
import {titleChatDate,chatDate,isCustomChatTitle} from '../lib/chat-sorting.js';

async function setup(t){
 const root=await mkdtemp(join(tmpdir(),'starlight-chat-sort-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const library=createLibrary(root),identity=createIdentity(root),card=await identity.save({kind:'character',payload:{name:'Alice',description:'Test'}}),binding={character:card.id};
 const reopen=()=>createNarrative(root,library,identity);
 return {root,library,card,binding,reopen,narrative:reopen()};
}
const iso=n=>`2024-01-${String(n).padStart(2,'0')}T00:00:00.000Z`;
async function original(library,title,date,count){
 const rows=[{character_name:'Alice',user_name:'User',create_date:date,chat_metadata:{}},...Array.from({length:count},(_,i)=>({name:'Alice',mes:'matching phrase '+i,is_user:false}))];
 return (await library.importStream(Readable.from([rows.map(r=>JSON.stringify(r)).join('\n')+'\n']),title+'.jsonl')).entry;
}

test('native and SillyTavern naming templates and creation timestamps',()=>{
 assert.equal(isCustomChatTitle('Alice · история'),false);
 assert.equal(isCustomChatTitle('Assistant'),false);
 assert.equal(isCustomChatTitle('Alice - 2024-1-2 @03h 04m 05s 006ms'),false);
 assert.equal(titleChatDate('Alice - 2024-1-2 @03h 04m 05s 006ms'),'2024-01-02T03:04:05.006Z');
 assert.equal(isCustomChatTitle('Long journey to the stars'),true);
 assert.equal(chatDate('2024-02-31 @03h 04m 05s'),null);
});

test('explicit sort is global before pagination, search and favorites; archives stay lazy',async t=>{
 const {library,binding,card,narrative}=await setup(t);
 const oldest=await narrative.create({source:(await original(library,'Alice - 2024-01-01',iso(1),4)).id,title:'Alice - 2024-01-01',binding});
 await narrative.mutate(oldest.id,{revision:oldest.revision,op:'story-favorite',favorite:true});
 const custom=await narrative.registerArchiveStory(await original(library,'Named journey',iso(2),3),'Named journey',binding);
 const newest=await narrative.registerArchiveStory(await original(library,'Alice - 2024-01-03',iso(3),1),'Alice - 2024-01-03',binding);
 // Last activity changes, while the initial creation timestamp stays frozen.
 const changed=await narrative.mutate(oldest.id,{revision:1,op:'rename',title:'Old adventure'});
 assert.equal(changed.createdAt,iso(1));assert.equal(changed.customTitle,true);
 const finder=createSceneFinder(narrative),opts={character:card.id,kind:'rp',limit:2,favorites:'1'};
 const ids=async sort=>{const a=await finder.page({...opts,sort});assert.equal(a.total,3);assert.equal(a.next,2);const b=await finder.page({...opts,sort,offset:a.next});return [...a.stories,...b.stories].map(s=>s.id)};
 assert.equal((await ids('recent'))[0],oldest.id);
 assert.deepEqual(await ids('created'),[newest.id,custom.id,oldest.id]);
 assert.deepEqual(await ids('messages'),[oldest.id,custom.id,newest.id]);
 assert.equal((await ids('custom')).at(-1),newest.id);
 const q={character:card.id,query:'matching phrase',sort:'created',limit:1};
 const search=await finder.chatSearch(q);assert.equal(search.stories[0].id,newest.id);assert.ok(search.next);
 const second=await finder.chatSearch({...q,cursor:search.next});assert.equal(second.stories[0].id,custom.id);
 await assert.rejects(finder.chatSearch({...q,sort:'messages',cursor:search.next}),/Начни поиск заново/);
 assert.equal((await narrative.snapshot(newest.id)).lazy,true);
 const after=await narrative.materialize(newest.id);assert.equal(after.createdAt,iso(3));
});

test('existing native revisions recover creation date; rename, undo and redo preserve custom naming',async t=>{
 const {root,binding,card,narrative,reopen}=await setup(t);
 const story=await narrative.create({title:'Alice · история',text:'First',binding});
 const renamed=await narrative.mutate(story.id,{revision:0,op:'rename',title:'A custom name'});
 assert.equal(renamed.customTitle,true);
 const undone=await narrative.mutate(story.id,{revision:1,op:'undo'});assert.equal(undone.customTitle,false);
 const redone=await narrative.mutate(story.id,{revision:2,op:'redo'});assert.equal(redone.customTitle,true);
 for(let i=0;i<=3;i++){
  const path=join(root,'stories',story.id,String(i).padStart(10,'0')+'.json'),v=JSON.parse(await readFile(path,'utf8'));
  delete v.createdAt;delete v.customTitle;v.updatedAt=iso(i+1);await writeFile(path,JSON.stringify(v));
 }
 const service=reopen(),res=await createSceneFinder(service).page({character:card.id,sort:'created'});
 assert.equal(res.stories[0].createdAt,iso(1));assert.equal(res.stories[0].updatedAt,iso(4));assert.equal(res.stories[0].customTitle,true);
});

test('legacy lazy archive recovers header date without materializing',async t=>{
 const {root,library,binding,card,narrative,reopen}=await setup(t);
 const s=await narrative.registerArchiveStory(await original(library,'Personal title','2024-1-2 @03h 04m 05s 006ms',1),'Personal title',binding);
 const path=join(root,'archive-stories',s.id+'.json'),row=JSON.parse(await readFile(path,'utf8'));delete row.createdAt;await writeFile(path,JSON.stringify(row));
 const restored=reopen(),r=await createSceneFinder(restored).page({character:card.id,sort:'created'});
 assert.equal(r.stories[0].createdAt,'2024-01-02T03:04:05.006Z');assert.equal(r.stories[0].lazy,true);
 assert.equal((await restored.materialize(s.id)).createdAt,r.stories[0].createdAt);
});
