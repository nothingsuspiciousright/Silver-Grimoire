import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibraryIndex,libraryBloom,possiblePhrase} from '../lib/astral-library-index.js';
import {buildFactIndex,astralFactIndex} from '../lib/astral-fact-index.js';
import {planEvidenceExtraction} from '../lib/evidence-core.js';
test('library index preserves literal phrase and recap matching, skips warm negative blocks',async t=>{
 const root=await mkdtemp(join(tmpdir(),'astral-library-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const rows=Array.from({length:70},(_,i)=>({mes:i===65?'The LUNAR lantern <en>Синий⠀цвет</en>':'ordinary scene'}));
 assert(possiblePhrase(libraryBloom(rows.slice(64)),'синий цвет'));
 const story={id:'a'.repeat(32),messages:70,revision:1};let reads=0,keys=['a','b'];
 const n={searchIndexKeys:async()=>keys,async *searchRows(s,signal,start){for(let i=start;i<rows.length;i++){reads++;yield {index:i,row:rows[i]}}}};
 const idx=createLibraryIndex(root,n),collect=async(q,only=false)=>{const x=[];for await(const row of idx.rows(story,null,0,q,only))x.push(row);return x};
 await collect('',true);reads=0;const hits=await collect('lunar lantern');assert(hits.some(x=>x.index===65&&x.row));assert.equal(reads,6);
 keys=['a','changed'];rows[65].mes='Golden key';reads=0;assert((await collect('golden key')).some(x=>x.index===65&&x.row));assert.equal(reads,6);
});
test('fact index preserves direction and refuses ambiguous alias merge',()=>{
 const facts=[{id:'f',category:'relationship',scope:'current',text:'Ada → Noah: trust'},{id:'e',category:'event',scope:'dream',text:'A dream'}],entities=[{id:'a',en:'Ada'},{id:'n',en:'Noah'}];
 const a=buildFactIndex(facts,entities,[]);assert.deepEqual(a.directions['a→n'],['f']);assert.deepEqual(a.categories.event,['e']);
 const b=buildFactIndex(facts,[...entities,{id:'other',en:'Ada'}],[]);assert.equal(Object.keys(b.directions).length,0);
});
test('automatic evidence plan only schedules source-valid latest approved volume, no repeated checkpoint',()=>{
 const refs=Array.from({length:202},(_,i)=>({id:'r'+i,hash:'h'+i})),s={mode:'chronicle',evidenceConfig:{genesis:true,anima:true},volumes:[{id:'v',source:refs.slice(0,201)}],candidates:[],facts:[],evidenceChecks:[]};
 const p=planEvidenceExtraction(s,refs);assert.deepEqual([p.from,p.to,p.kind],[1,200,'both']);s.evidenceChecks.push(p);assert.equal(planEvidenceExtraction(s,refs).from,201);
 const changed=refs.slice();changed[0]={...changed[0],hash:'changed'};assert.equal(planEvidenceExtraction(s,changed),null);
});

test('incremental fact index matches full rebuild on append, edit, rollback, alias collision and corruption',async t=>{
 const root=await mkdtemp(join(tmpdir(),'astral-facts-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const storage={root,story:'a'.repeat(32)};
 const entities=[{id:'a',en:'Ada'},{id:'n',en:'Noah'}];
 const facts=[{id:'f',category:'relationship',scope:'current',text:'Ada → Noah: trust'},{id:'e',category:'event',scope:'dream',text:'Ada dreamed.'}];
 const links=[{kind:'related',from:'f',to:'e',evidence:'f'}];
 function run(fs,es=entities,ls=links,st=storage){
  const {reused,incremental,...index}=astralFactIndex(fs,es,ls,st);
  assert.equal(JSON.stringify(index),JSON.stringify(buildFactIndex(fs,es,ls)));
  return {reused,incremental,index};
 }
 assert.deepEqual(run(facts).incremental,{reusedRows:0,builtRows:2});
 assert.deepEqual(run(facts).incremental,{reusedRows:2,builtRows:0});
 const more=[...facts,{id:'new',category:'event',scope:'current',text:'Noah wrote a letter.'}];
 assert.deepEqual(run(more).incremental,{reusedRows:2,builtRows:1});
 const edited=[{...more[0],text:'Noah → Ada: trust'},more[1],more[2]];
 const edit=run(edited);assert.deepEqual(edit.incremental,{reusedRows:2,builtRows:1});
 assert.deepEqual(edit.index.directions['n→a'],['f']);
 const scoped=run([{...edited[0],scope:'flashback'},edited[1],edited[2]],entities,[]);
 assert.deepEqual(scoped.incremental,{reusedRows:3,builtRows:0});
 assert.deepEqual(scoped.index.scopes.flashback,['f']);assert.deepEqual(scoped.index.links,[]);
 assert.deepEqual(run(edited.slice(0,1)).incremental,{reusedRows:1,builtRows:0});
 const ambiguous=run(edited,[...entities,{id:'other',en:'Ada'}]);
 assert.deepEqual(ambiguous.incremental,{reusedRows:0,builtRows:3});assert.equal(Object.keys(ambiguous.index.directions).length,0);
 assert.deepEqual(run(facts).incremental,{reusedRows:0,builtRows:2});
 await writeFile(join(root,'astral-index',storage.story,'facts.json'),'broken');
 assert.deepEqual(run(facts).incremental,{reusedRows:0,builtRows:2});
 assert.deepEqual(run(facts,entities,links,{...storage,story:'b'.repeat(32)}).incremental,{reusedRows:0,builtRows:2});
});

test('cold search never constructs a persistent index; oversized explicit shards stay searchable',async t=>{
 const {readdir}=await import('node:fs/promises');const root=await mkdtemp(join(tmpdir(),'astral-library-cold-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const story={id:'b'.repeat(32),messages:65,revision:1};
 const data=Array.from({length:65},(_,i)=>({mes:i===0?'x'.repeat(66000)+' silver lantern':i===64?'Golden key':'ordinary text'}));
 let reads=0,loads=0;
 const n={searchIndexKeys:async()=>['a','b'],searchSnapshot:async()=>{loads++;return {keys:['a','b'],async *rows(start,end,signal){for(let i=start;i<end;i++){signal?.throwIfAborted();reads++;yield {index:i,row:data[i],refId:String(i)}}}}}};
 const idx=createLibraryIndex(root,n),collect=async(q,indexOnly=false,signal)=>{const out=[];for await(const row of idx.rows(story,signal,0,q,indexOnly))out.push(row);return out};
 assert.equal((await collect('silver lantern')).length,65);assert.equal(loads,1);assert.equal(reads,65);assert.deepEqual(await readdir(root),[]);
 const explicit=await collect('',true);assert.deepEqual(explicit.map(x=>[x.skipped,x.indexed,x.unindexed]),[[64,false,true],[1,true,false]]);
 reads=0;const warm=await collect('silver lantern');assert.equal(reads,64);assert.ok(warm.some(x=>x.row?.mes.includes('silver lantern')));
 reads=0;const gold=await collect('golden key');assert.equal(reads,65);assert.ok(gold.some(x=>x.row?.mes==='Golden key'));
});

test('cancelled explicit indexing does not publish a background partial index',async t=>{
 const {readdir}=await import('node:fs/promises');const root=await mkdtemp(join(tmpdir(),'astral-library-cancel-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const story={id:'c'.repeat(32),messages:128,revision:1},controller=new AbortController();
 const n={searchIndexKeys:async()=>['a','b'],async *searchRows(s,signal,start){for(let i=start;i<s.messages;i++)yield {index:i,row:{mes:'Ordinary text '+i}}}};
 const it=createLibraryIndex(root,n).rows(story,controller.signal,0,'',true);assert.equal((await it.next()).value.indexed,true);
 controller.abort();await it.return();assert.deepEqual(await readdir(root),[]);
});

test('native tail index extends verified append-only rows, rebuilds edits and preserves exact Bloom bits',async t=>{
 const {readFile}=await import('node:fs/promises'),{createHash}=await import('node:crypto');
 const root=await mkdtemp(join(tmpdir(),'astral-library-append-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const story={id:'d'.repeat(32),messages:0,revision:0},data=[];let reads=0;
 const hash=(start,count)=>createHash('sha256').update(JSON.stringify(data.slice(start,start+count).map(x=>[x.id,x.mes]))).digest('hex');
 const n={searchIndexKeys:async s=>Array.from({length:Math.ceil(s.messages/64)},(_,i)=>hash(i*64,64)),async searchSnapshot(s){return {keys:await n.searchIndexKeys(s),prefixKey:hash,async *rows(start,end,signal){for(let i=start;i<end;i++){signal?.throwIfAborted();reads++;yield {index:i,row:data[i]}}}}}};
 const idx=createLibraryIndex(root,n),load=async()=>JSON.parse(await readFile(join(root,'astral-library-index',story.id+'.json'),'utf8')).blocks;
 for(let i=0;i<64;i++){
  data.push({id:String(i),mes:'<ru>История '+i+' о синей рубашке</ru><en>Original recap '+i+'</en>'});
  story.messages++;story.revision++;
  await idx.buildBlock(story,0,new AbortController().signal);
  const b=(await load())[0];assert.equal(b.bits,libraryBloom(data));assert.equal(b.count,i+1);
 }
 assert.equal(reads,64,'only the new row is read per append (old implementation: 2080 reads)');
 data[0].mes='Revised golden ribbon';story.revision++;
 reads=0;await idx.buildBlock(story,0,new AbortController().signal);assert.equal(reads,64);assert.equal((await load())[0].bits,libraryBloom(data));
 data.push({id:'64',mes:'New partial tail'});story.messages++;story.revision++;
 reads=0;await idx.buildBlock(story,1,new AbortController().signal);assert.equal(reads,1);
 data[64].mes='Edited partial tail';data.push({id:'65',mes:'Another row'});story.messages++;story.revision++;
 reads=0;await idx.buildBlock(story,1,new AbortController().signal);assert.equal(reads,2,'edit plus append must not extend old bits');assert.equal((await load())[1].bits,libraryBloom(data.slice(64)));
 data.push({id:'66',mes:'x'.repeat(66000)+' rare ending'});story.messages++;story.revision++;
 reads=0;await idx.buildBlock(story,1,new AbortController().signal);assert.equal(reads,1);
 const results=[];for await(const item of idx.rows(story,null,64,'rare ending'))results.push(item);
 assert.ok(results.some(x=>x.row?.mes.includes('rare ending')),'unindexed oversized tail remains exact-searchable');
});
