import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneFinder} from '../lib/scene-finder.js';
test('page and cursor traverse all matches without materialization',async()=>{
 const stories=Array.from({length:3},(_,i)=>({id:String(i),title:'Story '+i,messages:43,revision:null,lazy:true,updatedAt:'2026-01-0'+(i+1),identity:{character:'a',persona:'b'}}));
 const n={list:async()=>({stories:[...stories],warnings:0}),async *searchRows(s){for(let i=0;i<s.messages;i++)yield {index:i,row:{mes:'Лунный⠀свет '+i,is_user:i%2===0}}}};
 const finder=createSceneFinder(n),page=await finder.page({limit:2,persona:'b'});assert.equal(page.total,3);assert.equal(page.next,2);assert.equal(page.stories.length,2);
 let cursor=null;const all=[];do{const v=await finder.search({query:'ЛУННЫЙ свет',cursor});all.push(...v.hits);cursor=v.next}while(cursor);
 assert.equal(all.length,129);assert.equal(new Set(all.map(x=>x.story+':'+x.index)).size,129);
 const a=await finder.search({query:'свет',role:'user',limit:1});assert.equal(a.hits.length,1);assert.ok(a.next);
 await assert.rejects(finder.search({query:'другая фраза',cursor:a.next}),e=>e.status===409);
});

 test('search separates recaps from prose and preserves matched case and literal punctuation',async()=>{
 const story={id:'a',title:'Moon',revision:0,messages:1,updatedAt:'2026-01-01'},n={list:async()=>({stories:[story],warnings:0}),async *searchRows(){yield {index:0,row:{mes:'<ru>Лунный⠀Свет [A+B]</ru><en>Secret Lantern</en>'}}}};
 const finder=createSceneFinder(n);const p=await finder.search({query:'лунный свет',field:'prose'});assert.equal(p.hits.length,1);const h=p.hits[0];assert.equal(h.snippet.slice(h.highlight.start,h.highlight.start+h.highlight.length),'Лунный Свет');assert.equal((await finder.search({query:'[A+B]',field:'prose'})).hits.length,1);assert.equal((await finder.search({query:'secret',field:'prose'})).hits.length,0);assert.equal((await finder.search({query:'secret',field:'recap'})).hits.length,1);
 });
test('chat previews opt in, bounded to visible page and omit technical blocks',async()=>{
 const stories=Array.from({length:5},(_,i)=>({id:String(i),title:'Story '+i,messages:1,revision:0,updatedAt:'2026-01-0'+(i+1)}));let calls=0;
 const f=createSceneFinder({list:async()=>({stories:[...stories],warnings:0}),lastChatRow:async(s)=>{calls++;if(s.id==='3')throw Error('missing');return {mes:'<mobile_header location="HUD" /><ru>**Последняя**⠀сцена.</ru><en>RECAP</en><statblock>STATE</statblock><think>THOUGHT</think>'}}});
 await f.page({limit:2});assert.equal(calls,0);const p=await f.page({limit:2,preview:'1'});assert.equal(calls,2);assert.equal(p.stories[0].preview.text,'Последняя сцена.');assert.equal(p.stories[1].preview,null);assert.equal(p.next,2);
});

test('character title search filters entire collection before pagination and respects trash',async()=>{
 const stories=Array.from({length:70},(_,i)=>({id:String(i),title:i===68?'Moon · Branch #42':'Other '+i,identity:{character:'a'},messages:1,updatedAt:new Date(2026,0,70-i).toISOString()}));
 stories.push({id:'other-char',title:'Moon · Branch #42',identity:{character:'b'},messages:1,updatedAt:'2026-01-01'});
 let reads=0;
 const f=createSceneFinder({list:async({trash}={})=>({stories:trash?[]:stories,warnings:0}),lastChatRow:async()=>{reads++;return {mes:'Scene'}}});
 const p=await f.page({character:'a',query:'BRANCH #42',limit:24,preview:'1'});
 assert.equal(p.total,1);assert.equal(p.stories[0].id,'68');assert.equal(reads,1);assert.equal(p.next,null);
 assert.equal((await f.page({character:'a',query:'moon',trash:'1'})).total,0);
});

test('chat content search returns one card per matching story, respects scope and supports resume',async()=>{
 const stories=[{id:'title',title:'Moon',identity:{character:'a'},messages:2,revision:0,updatedAt:'2026-01-03'},{id:'body',title:'Old',identity:{character:'a'},messages:3,revision:0,lazy:true,updatedAt:'2026-01-02'},{id:'other',title:'Moon',identity:{character:'b'},messages:1,updatedAt:'2026-01-01'}];
 let reads=0;
 const finder=createSceneFinder({list:async({trash}={})=>({stories:trash?[]:stories,warnings:0}),lastChatRow:async()=>({mes:'Last'}),async *searchRows(s,signal,start){reads++;for(let i=start;i<s.messages;i++)yield {index:i,row:{mes:i===0?'Other':'The MOON shines'}}}});
 const a=await finder.chatSearch({character:'a',query:'moon',limit:1});assert.equal(a.stories[0].id,'title');assert.equal(a.stories[0].match.kind,'title');assert.ok(a.next);assert.equal(reads,0);
 const b=await finder.chatSearch({character:'a',query:'moon',cursor:a.next});assert.equal(b.stories.length,1);assert.equal(b.stories[0].id,'body');assert.deepEqual(b.stories[0].match,{kind:'content',index:1});assert.equal(b.next,null);
 assert.equal((await finder.chatSearch({character:'a',query:'moon',trash:'1'})).stories.length,0);
 await assert.rejects(finder.chatSearch({character:'a',query:'different',cursor:a.next}),e=>e.status===409);
});

test('Assistant chat scope is isolated from RP for pages, search and trash',async()=>{
 const rows=[{id:'a',title:'Moon',assistant:true,messages:1},{id:'b',title:'Moon RP',assistant:false,identity:{character:'c'},messages:1},{id:'t',title:'Moon trash',assistant:true,messages:1,trashed:true}];
 const f=createSceneFinder({list:async({trash}={})=>({stories:rows.filter(s=>!!s.trashed===!!trash),warnings:0}),lastChatRow:async()=>({mes:'star'}),async *searchRows(){yield {index:0,row:{mes:'star'}}}});
 assert.deepEqual((await f.page({kind:'assistant'})).stories.map(x=>x.id),['a']);
 assert.deepEqual((await f.chatSearch({character:'assistant',query:'star'})).stories.map(x=>x.id),['a']);
 assert.deepEqual((await f.chatSearch({character:'assistant',query:'moon',trash:'1'})).stories.map(x=>x.id),['t']);
 assert.deepEqual((await f.chatSearch({character:'c',query:'star'})).stories.map(x=>x.id),['b']);
});

test('page reuses cleaned previews only for the same working revision',async()=>{
 let reads=0,revision=0;
 const finder=createSceneFinder({list:async()=>({stories:[{id:'a',title:'Chat',revision,messages:1,updatedAt:'2026-01-01'}],warnings:0}),lastChatRow:async()=>({mes:'Message '+(++reads)})});
 const first=await finder.page({preview:'1'});first.stories[0].preview.text='Changed';
 assert.equal((await finder.page({preview:'1'})).stories[0].preview.text,'Message 1');
 revision++;
 assert.equal((await finder.page({preview:'1'})).stories[0].preview.text,'Message 2');
 assert.equal(reads,2);
});

test('branch lineage groups shared selected messages but preserves changed swipes and independent clones',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {createLibrary}=await import('../lib/library-store.js'),{createNarrative}=await import('../lib/narrative-store.js');
 const root=await mkdtemp(join(tmpdir(),'scene-branch-group-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const n=createNarrative(root,createLibrary(root));let base=await n.create({title:'Original',text:'A silver lantern.'});
 base=await n.mutate(base.id,{revision:base.revision,op:'append',text:'A second lantern.'});
 const ids=(await n.snapshot(base.id)).rowIds;
 let branch=await n.mutate(base.id,{revision:base.revision,op:'branch',message:ids[1],title:'Variant'});
 branch=await n.mutate(branch.id,{revision:branch.revision,op:'alternate',message:ids[1],text:'A changed lantern.'});
 const clone=await n.mutate(base.id,{revision:base.revision,op:'clone',title:'Independent copy'});
 const child=await n.mutate(branch.id,{revision:branch.revision,op:'branch',message:ids[1],title:'Nested branch'});
 const f=createSceneFinder(n,root),all=[];let cursor=null;
 do{const page=await f.search({query:'lantern',limit:1,cursor});all.push(...page.hits);cursor=page.next}while(cursor);
 assert.equal(all.length,8);
 const hits=id=>all.filter(h=>h.story===id).sort((a,b)=>a.index-b.index),original=hits(base.id),edited=hits(branch.id),nested=hits(child.id),copied=hits(clone.id);
 assert.equal(original[0].lineageId,base.id);assert.equal(edited[0].lineageId,base.id);assert.equal(nested[0].lineageId,base.id);assert.equal(copied[0].lineageId,clone.id);
 assert.equal(edited[0].lineageTitle,'Original');assert.equal(nested[0].lineageTitle,'Original');
 assert.equal(original[0].sharedKey,edited[0].sharedKey);assert.equal(edited[0].sharedKey,nested[0].sharedKey);
 assert.notEqual(original[1].sharedKey,edited[1].sharedKey);assert.equal(edited[1].sharedKey,nested[1].sharedKey);
 assert.ok(edited[1].snippet.includes('changed'));assert.ok(original[1].snippet.includes('second'));
 // Filtered searches still identify original lineage even when it is not
 // amongst returned matching stories.
 const filtered=await f.search({query:'lantern',story:child.id});
 assert.equal(filtered.hits[0].lineageId,base.id);
});

test('15000 cold negative messages are scanned exactly without a hidden full index build',async t=>{
 const {mkdtemp,rm,readdir}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const root=await mkdtemp(join(tmpdir(),'scene-cold-scan-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const stories=Array.from({length:30},(_,i)=>({id:i.toString(16).padStart(32,'0'),title:'Fixture '+i,revision:1,messages:500,updatedAt:'2026-01-01'}));
 let snapshots=0,reads=0;
 const n={list:async()=>({stories,warnings:0}),searchIndexKeys:async()=>{throw Error('Cold scan must not reload revision for keys')},searchSnapshot:async(story,block)=>{
  snapshots++;return {keys:Array.from({length:Math.ceil(story.messages/block)},(_,i)=>String(i)),async *rows(start,end,signal){for(let i=start;i<end;i++){signal?.throwIfAborted();reads++;yield {index:i,refId:String(i),row:{mes:'<ru>Fixture moon and stars '+i+'</ru><en>Fictional recap</en>'}}}}}
  },async *searchRows(){throw Error('Native rows should come from one snapshot')}};
 const f=createSceneFinder(n,root);let cursor=null,visited=0;
 do{const page=await f.search({query:'absent sentinel',cursor});assert.equal(page.hits.length,0);assert.equal(page.errors.length,0);visited+=page.visited;cursor=page.next}while(cursor);
 assert.equal(visited,15000);assert.equal(reads,15000);assert.ok(snapshots>=30&&snapshots<100);
 assert.deepEqual(await readdir(root),[]);
});

test('imported numbered branches share a verified opening, not merely a title; both search modes group',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {createLibrary}=await import('../lib/library-store.js'),{createNarrative}=await import('../lib/narrative-store.js'),{createIdentity}=await import('../lib/identity-store.js');
 const root=await mkdtemp(join(tmpdir(),'scene-imported-family-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity);
 const a=await identity.save({kind:'character',payload:{name:'Fixture A'}}),b=await identity.save({kind:'character',payload:{name:'Fixture B'}});
 const title='Fixture - 2020-02-01@00h00m00s000ms',common='A fictional traveler saw a lantern by the window.';
 const make=async(title,character,opening=common,ending='A second lantern.')=>{
  let s=await n.create({title,text:opening,binding:{character}});return n.mutate(s.id,{revision:s.revision,op:'append',text:ending});
 };
 const parent=await make(title,a.id),p3=await make(title+' - Branch #3',a.id),p4=await make(title+' - Branch #4',a.id,common,'A changed lantern.');
 const other=await make(title+' - Branch #7',a.id,'An unrelated lantern appeared at some other place.');
 const otherCharacter=await make(title+' - Branch #8',b.id),nativeClone=await n.mutate(parent.id,{revision:parent.revision,op:'clone',title:title+' - Branch #99'});
 const f=createSceneFinder(n,root);const all=[];let cursor=null;do{const page=await f.search({query:'lantern',limit:1,cursor});assert.equal(page.totalMessages,12);assert.equal(page.totalChats,6);all.push(...page.hits);cursor=page.next}while(cursor);
 const per=id=>all.filter(x=>x.story===id).sort((a,b)=>a.index-b.index);
 assert.equal(per(parent.id)[0].lineageId,parent.id);assert.equal(per(p3.id)[0].lineageId,parent.id);assert.equal(per(p4.id)[0].lineageId,parent.id);
 assert.equal(per(p3.id)[0].lineageTitle,title);assert.equal(per(parent.id)[0].sharedKey,per(p3.id)[0].sharedKey);assert.equal(per(p3.id)[0].sharedKey,per(p4.id)[0].sharedKey);
 assert.equal(per(parent.id)[1].sharedKey,per(p3.id)[1].sharedKey);assert.notEqual(per(p3.id)[1].sharedKey,per(p4.id)[1].sharedKey);
 for(const s of [other,otherCharacter,nativeClone])assert.equal(per(s.id)[0].lineageId,s.id);
 const found=[];cursor=null;do{const page=await f.chatSearch({character:a.id,query:'lantern',limit:1,cursor});found.push(...page.stories);cursor=page.next}while(cursor);
 assert.equal(found.length,5);assert.equal(found.find(x=>x.id===p4.id).lineageId,parent.id);
 assert.equal(found.find(x=>x.id===other.id).lineageId,other.id);assert.equal(found.find(x=>x.id===nativeClone.id).lineageId,nativeClone.id);
});

test('missing imported original gets a stable virtual lineage only when explicit branches share the opening',async()=>{
 const rows=['a','b','c'].map((id,i)=>({id,title:'Fixture - Branch #'+(i+1),revision:0,messages:1,identity:{character:'fixture'},updatedAt:'2026-01-01'}));
 const finder=createSceneFinder({list:async()=>({stories:rows,warnings:0}),async *searchRows(s){yield {index:0,row:{name:'Narrator',mes:s.id==='c'?'Another independent lantern opening.':'A matching fictional lantern opening.'}}}});
 const result=await finder.search({query:'lantern'});
 assert.equal(result.hits.find(x=>x.story==='a').lineageId,result.hits.find(x=>x.story==='b').lineageId);
 assert.match(result.hits[0].lineageId,/^imported:/);assert.equal(result.hits.find(x=>x.story==='c').lineageId,'c');
});

test('search reports localized bounded read failure reasons without exposing raw exceptions',async()=>{
 const stories=[{id:'a',title:'First fixture',messages:3,revision:0,updatedAt:'2026-01-03'},{id:'b',title:'Second fixture',messages:2,revision:0,updatedAt:'2026-01-02'},{id:'c',title:'Third fixture',messages:1,revision:0,updatedAt:'2026-01-01'}];
 const finder=createSceneFinder({list:async()=>({stories,warnings:0}),async *searchRows(s){
  if(s.id==='a'){yield {index:0,row:{mes:'ordinary text'}};throw new SyntaxError('secret raw fragment must not appear')}
  if(s.id==='b')throw Object.assign(Error('private/path'),{code:'ENOENT'});
  throw Error('Object checksum mismatch')
 }});
 const result=await finder.search({query:'absent'});assert.equal(result.totalMessages,6);assert.equal(result.totalChats,3);assert.equal(result.visited,1);
 assert.deepEqual(result.errors.map(x=>[x.reason,x.fromMessage]),[['Некорректная JSON-запись истории',2],['Не найден файл или ревизия истории',1],['Контрольная сумма исходных данных не совпала',1]]);
 assert.doesNotMatch(JSON.stringify(result),/secret raw fragment|private\/path/);
});

test('anonymous imported timestamp branches group exact content hits without claiming lineage or conflating equal excerpts',async()=>{
 const title=i=>`Branch #${i} - 2025-10-02@21h33m23s`;
 const base={revision:0,source:'imported',identity:{character:'fixture'},messages:2,updatedAt:'2026-01-01'};
 const stories=[1,2,3,4,5,6,7,8].map(i=>({...base,id:String(i),title:title(i)}));
 stories[4].parent={id:'1',message:null}; // native clone is independent
 stories[5].identity={character:'another'};
 stories[6].title='An unrelated named chat';
 stories[7].source=null; // native unimported story
 const matched='The fictional lantern shines. '+('A long passage beyond the preview. '.repeat(20));
 const finder=createSceneFinder({list:async()=>({stories,warnings:0}),async *searchRows(s,signal,start){
  for(let i=start;i<2;i++)yield {index:i,row:{name:'Narrator',mes:i===0?'An opening scene.':matched+(s.id==='3'?'Different ending.':'Same ending.')}};
 }});
 const found=[];let cursor=null;do{const page=await finder.chatSearch({character:'fixture',query:'lantern',limit:1,cursor});found.push(...page.stories);cursor=page.next}while(cursor);
 const hit=i=>found.find(s=>s.id===String(i));
 assert.equal(found.length,7);assert.equal(hit(1).lineageId,'1');assert.equal(hit(2).lineageId,'2');
 assert.match(hit(1).identicalMatchKey,/^[a-f0-9]{64}$/);assert.equal(hit(1).identicalMatchKey,hit(2).identicalMatchKey);assert.equal(hit(1).identicalMatchKey,hit(4).identicalMatchKey);
 assert.equal(hit(1).preview.text,hit(3).preview.text);assert.notEqual(hit(1).identicalMatchKey,hit(3).identicalMatchKey);
 for(const i of [5,7,8])assert.equal(hit(i).identicalMatchKey,undefined);
});

test('foreground search and creation sort receive the updater cancellation signal before reading archives',async()=>{
 const {createRequestActivity}=await import('../lib/request-activity.js');
 const {setTimeout:delay}=await import('node:timers/promises');
 const story={id:'a',title:'Fixture',revision:0,messages:1,identity:{character:'card'},updatedAt:'2026-01-01'};
 for(const mode of ['global','chats']){
  const activity=createRequestActivity(),job=activity.begin('POST','/api/stories/search');
  let entered=false;
  async function wait(signal){assert.equal(signal,job.controller.signal);entered=true;while(!signal.aborted)await delay(2);signal.throwIfAborted()}
  const f=createSceneFinder({list:async({signal})=>{assert.equal(signal,job.controller.signal);if(mode==='global')await wait(signal);return {stories:[story],warnings:0}},creationDates:async(_rows,signal)=>wait(signal),async *searchRows(){assert.fail('No reads after cancellation')}});
  const task=(async()=>{try{await (mode==='global'?f.search({query:'needle'},job.controller.signal):f.chatSearch({query:'needle',character:'card',sort:'created'},job.controller.signal))}finally{job.finish()}})();
  const rejected=assert.rejects(task,/Search stopped for update/);
  while(!entered)await delay(2);
  assert.equal(await activity.cancelSearches(1000),true);await rejected;
  assert.equal(activity.summary().searches,0);
 }
});
