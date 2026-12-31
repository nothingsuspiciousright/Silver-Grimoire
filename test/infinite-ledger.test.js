import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createMemoryLedger,legacyMemoryPage,LEDGER_PAGE_ROWS} from '../lib/infinite-ledger.js';
import {emptyMemory} from '../lib/memory-core.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {makeBackup,restoreBackup} from '../lib/library-backup.js';

function mockObjects(){
 const objects=new Map();let reads=0;
 const hash=s=>createHash('sha256').update(s).digest('hex');
 const put=async s=>{const key=hash(s);objects.set(key,s);return {hash:key,bytes:Buffer.byteLength(s)+1}};
 const read=async ref=>{reads++;const s=objects.get(ref.hash);if(typeof s!=='string'||hash(s)!==ref.hash||Buffer.byteLength(s)+1!==ref.bytes)throw Error('Object checksum mismatch');return s};
 return {objects,put,read,reset(){reads=0},reads:()=>reads};
}
const fixture=(n=601)=>({...emptyMemory(),mode:'chronicle',facts:Array.from({length:n},(_,i)=>({id:'f'+i,text:'Memory '+i+' '+('✧'.repeat(1600)),kind:'genesis',hidden:i%2===0,knows:i%2===0?['Alice']:[],source:{id:'source',hash:'hash'},support:[{source:{id:'source',hash:'hash'},quote:'The letter'}]})),candidates:Array.from({length:203},(_,i)=>({id:'candidate'+i})),memoryLinks:Array.from({length:1001},(_,i)=>({id:'link'+i})),evidenceAuditLog:Array.from({length:257},(_,i)=>({id:'audit'+i,status:'approved'})),questions:[{id:'q',text:'Question'}]});
test('Infinite Ledger preserves order, IDs, unknown metadata and large collections; page reads are bounded',async()=>{
 const o=mockObjects(),ledger=createMemoryLedger(o),state={...fixture(),futureMetadata:{a:[1,2,3]}};
 assert(JSON.stringify(state).length>900_000);assert(Buffer.byteLength(JSON.stringify(state))>2_000_000);
 const ref=await ledger.save(state);assert.deepEqual(await ledger.load(ref),state);
 const manifest=await ledger.manifest(ref);assert.equal(manifest.collections.facts.count,601);
 assert(manifest.collections.facts.pages.every(x=>x.count<=LEDGER_PAGE_ROWS));
 o.reset();const p=await ledger.page(ref,'facts',{offset:507,limit:23});assert.deepEqual(p.records,state.facts.slice(507,530));assert.equal(p.next,530);assert(o.reads()<=4);
 const audit=[];let next=0;do{const p=await ledger.page(ref,'evidenceAuditLog',{offset:next,limit:17});audit.push(...p.records);next=p.next}while(next!==null);
 assert.deepEqual(audit,state.evidenceAuditLog);
 assert.deepEqual(await ledger.page(ref,'facts',{offset:601,limit:3}),{collection:'facts',count:601,offset:601,records:[],next:null});
 await assert.rejects(ledger.page(ref,'__proto__'));await assert.rejects(ledger.page(ref,'facts',{limit:65}));
 assert.deepEqual(legacyMemoryPage(state,'facts',{offset:507,limit:23}),p);
 // Byte cap as well as row cap: oversized individual records occupy one page.
 const big={schema:1,facts:[{id:'large',text:'x'.repeat(600000)},{id:'small',text:'y'}]};
 const br=await ledger.save(big),b=await ledger.page(br,'facts');assert.equal(b.records.length,1);assert.equal(b.next,1);assert.deepEqual(await ledger.load(br),big);
});
test('append and audit prepend reuse immutable pages; interrupted publication leaves old manifest intact',async()=>{
 const o=mockObjects(),ledger=createMemoryLedger(o),state=fixture(),ref=await ledger.save(state),before=await ledger.manifest(ref);
 const changed={...state,facts:[...state.facts,{id:'new',text:'new'}],evidenceAuditLog:[{id:'new-review'},...state.evidenceAuditLog]};
 const next=await ledger.save(changed),after=await ledger.manifest(next);
 for(const key of ['facts','evidenceAuditLog']){
  const a=before.collections[key].pages,b=after.collections[key].pages;assert.deepEqual(a.slice(0,-1),b.slice(0,a.length-1));
 }
 assert.deepEqual(before.collections.candidates,after.collections.candidates);
 let writes=0;const failing=createMemoryLedger({...o,put:async value=>{if(++writes===2)throw Error('interrupted');return o.put(value)}});
 await assert.rejects(failing.save(changed),/interrupted/);assert.deepEqual(await ledger.load(ref),state);assert.deepEqual(await ledger.load(next),changed);
 const missing=after.collections.facts.pages[0];o.objects.delete(missing.hash);
 await assert.rejects(ledger.load(next),/checksum/);
 await assert.rejects(ledger.page(next,'facts',{offset:0}),/checksum/);
});
test('native legacy revision migrates on write, paged reads pin revision, concurrency/undo/restart/backup preserve evidence',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-infinite-ledger-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const data=join(root,'data'),backup=join(root,'backup'),restored=join(root,'restored');
 let n=createNarrative(data,createLibrary(data)),v=await n.create({title:'Ledger',text:'The letter'});
 const id=v.id,path0=join(data,'stories',id,'0000000000.json'),old=JSON.parse(await readFile(path0,'utf8'));
 const state=fixture();state.facts=state.facts.map(f=>({...f,source:{id:old.rows[0].id,hash:old.rows[0].hash},quote:'The letter',support:[]}));
 await writeFile(path0,JSON.stringify({...old,memory:state}));const legacy=await readFile(path0);
 n=createNarrative(data,createLibrary(data));assert.deepEqual((await n.memoryPage(id,0,'facts',{offset:600})).records,state.facts.slice(600));
 const action={type:'candidate',message:1,kind:'genesis',text:'A new exact assertion',quote:'The letter',hidden:true,knows:['Alice']};
 const concurrent=await Promise.allSettled([n.mutate(id,{revision:0,op:'memory',action}),n.mutate(id,{revision:0,op:'memory',action})]);
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);assert.equal(concurrent.find(x=>x.status==='rejected').reason.status,409);
 v=concurrent.find(x=>x.status==='fulfilled').value;assert.equal(v.revision,1);
 assert.deepEqual(await readFile(path0),legacy);
 const disk=JSON.parse(await readFile(join(data,'stories',id,'0000000001.json'),'utf8'));assert.equal(disk.schema,2);assert(!Object.hasOwn(disk,'memory'));assert(disk.memoryLedger.hash);
 assert.equal((await n.memoryPage(id,1,'candidates',{offset:203})).records[0].text,action.text);
 assert.equal((await n.memoryPage(id,0,'candidates',{offset:203})).records.length,0);
 n=createNarrative(data,createLibrary(data));assert.deepEqual((await n.memory(id)).memory.facts,state.facts);
 assert.equal((await n.memory(id)).memory.candidates.length,204);
 const review=await n.memory(id,1,{review:true});assert.equal(review.pagedCollections.evidenceAuditLog,state.evidenceAuditLog.length);assert(!Object.hasOwn(review.memory,'evidenceAuditLog'));assert.deepEqual(review.memory.facts,state.facts);assert.deepEqual((await n.memory(id,1)).memory.evidenceAuditLog,state.evidenceAuditLog);
 v=await n.mutate(id,{revision:1,op:'undo'});assert.equal((await n.memory(id)).memory.candidates.length,203);
 v=await n.mutate(id,{revision:v.revision,op:'redo'});assert.equal((await n.memory(id)).memory.candidates.length,204);
 await makeBackup(data,backup);await restoreBackup(backup,restored);const r=createNarrative(restored,createLibrary(restored));
 assert.deepEqual((await r.memory(id)).memory.facts,state.facts);
 assert.deepEqual((await r.memoryPage(id,1,'candidates',{offset:203})).records,(await n.memoryPage(id,1,'candidates',{offset:203})).records);
 const mr=JSON.parse(await readFile(join(data,'objects',disk.memoryLedger.hash+'.json'),'utf8')),pg=mr.collections.facts.pages[0];
 await rm(join(data,'objects',pg.hash+'.json'));
 assert.equal((await n.snapshot(id)).id,id);
 await assert.rejects(n.memory(id,1));
 await assert.rejects(n.mutate(id,{revision:v.revision,op:'rename',title:'Must not commit'}));
 assert.equal((await n.snapshot(id)).revision,v.revision);
 await assert.rejects(makeBackup(data,join(root,'broken-backup')),/Ledger|ledger|object|Object/);
});

test('review snapshot skips immutable audit history reads; full load and pinned pages remain exact',async()=>{
 const o=mockObjects(),ledger=createMemoryLedger(o),state=fixture(2),ref=await ledger.save(state);
 o.reset();const review=await ledger.loadReview(ref),reads=o.reads();
 assert.equal(review.auditCount,state.evidenceAuditLog.length);assert(!Object.hasOwn(review.memory,'evidenceAuditLog'));
 const {evidenceAuditLog,...rest}=state;assert.deepEqual(review.memory,rest);
 o.reset();assert.deepEqual(await ledger.load(ref),state);assert(o.reads()>reads);
 const page=await ledger.page(ref,'evidenceAuditLog',{offset:40,limit:40});assert.deepEqual(page.records,evidenceAuditLog.slice(40,80));
});

test('compiler ledger skips old book copies, slims audit without changing the audit index or any active facts',async()=>{
 const {compilerMemoryView}=await import('../lib/infinite-ledger.js'),{ledgerSnapshot}=await import('../lib/eternal-memory.js'),{serialize}=await import('node:v8');
 const o=mockObjects(),seen=[];const ledger=createMemoryLedger({...o,read:async(ref,opts)=>{seen.push(ref.hash);return o.read(ref,opts)}});
 const state={...fixture(3),book:{id:'current-book',text:'Current book'},summary:{id:'current-summary',text:'Current summary'},
  bookVersions:Array.from({length:15},(_,i)=>({id:'b'+i,text:'Old book '+i+' '+('x'.repeat(10000))})),summaryVersions:[{id:'s',text:'Original saved summary '+('z'.repeat(10000))}],
  evidenceAuditLog:Array.from({length:257},(_,i)=>({id:'audit'+i,status:'approved',at:'time'+i,source:{id:'source',hash:'hash',unused:'private extra'},echoReceipt:'receipt'+i,reason:'Verbose review '+('r'.repeat(4000)),archivedCandidate:{text:'Old candidate '+i+' '+('c'.repeat(2000))}}))};
 const ref=await ledger.save(state),manifest=await ledger.manifest(ref),skipped=new Set(['bookVersions','summaryVersions'].flatMap(k=>manifest.collections[k].pages.map(p=>p.hash)));
 seen.length=0;const slim=await ledger.loadCompiler(ref);assert.deepEqual(slim,compilerMemoryView(state));assert(!seen.some(hash=>skipped.has(hash)));
 assert.deepEqual(slim.facts,state.facts);assert.deepEqual(slim.book,state.book);assert.deepEqual(slim.summary,state.summary);assert.equal(slim.evidenceAuditLog[0].echoReceipt,'receipt0');
 const projection={active:state.facts,historical:[],conflicts:[]};
 assert.deepEqual(ledgerSnapshot(slim,state.facts,projection),ledgerSnapshot(state,state.facts,projection));
 assert.ok(serialize(slim).length<serialize(state).length*.15);
 assert.deepEqual(await ledger.load(ref),state);
 // Missing unneeded backup must not make generation unavailable; the
 // full recovery/backup still detects that corruption.
 o.objects.delete(manifest.collections.bookVersions.pages[0].hash);
 assert.deepEqual(await ledger.loadCompiler(ref),slim);await assert.rejects(ledger.load(ref),/checksum/);
 const ctrl=new AbortController();let reads=0;
 const cancelled=createMemoryLedger({...o,read:async(ref,opts)=>{const s=await o.read(ref,opts);if(++reads===3)ctrl.abort();return s}});
 await assert.rejects(cancelled.loadCompiler(ref,{signal:ctrl.signal}),{name:'AbortError'});assert.equal(reads,3);
});
