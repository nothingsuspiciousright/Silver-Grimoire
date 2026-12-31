// Immutable, revision-bound memory pages in the existing SHA-256 object store.
// Logical memory schema 1 is unchanged. Disk revision schema 2 is deliberately
// unreadable to older writers, preventing an old binary from silently dropping it.
import {MAX_RECORD,LibraryError} from './library-store.js';
export const LEDGER_COLLECTIONS=Object.freeze(['volumes','epochs','facts','candidates','entities','memoryLinks','capsules','evidenceQuarantine','evidenceAuditLog','evidenceChecks','questions','bookVersions','summaryVersions']);
export const LEDGER_PAGE_ROWS=64,LEDGER_PAGE_BYTES=512*1024;
const allowed=new Set(LEDGER_COLLECTIONS),newestFirst=new Set(['evidenceAuditLog','evidenceChecks','bookVersions','summaryVersions']);
const historyCopies=new Set(['bookVersions','summaryVersions']);
// The isolated compiler needs exactly the audit fields used by the
// disposable Eternal ledger index, not the archived proposals or verdict
// prose. Keep echo receipts too, and never write this view back to storage.
function compilerAudit(x){
 if(x===null||typeof x!=='object')return x;
 return {id:x.id,status:x.status,source:x.source?{id:x.source.id,hash:x.source.hash}:null,at:x.at??null,...(Object.hasOwn(x,'echoReceipt')?{echoReceipt:x.echoReceipt}:{})};
}
export function compilerMemoryView(memory){
 if(!obj(memory)||memory.schema!==1)return memory;
 return {...memory,bookVersions:[],summaryVersions:[],evidenceAuditLog:(memory.evidenceAuditLog??[]).map(compilerAudit)};
}
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const bytes=s=>Buffer.byteLength(s);
const bad=()=>new Error('Invalid Infinite Ledger manifest or page');
const refOK=r=>obj(r)&&typeof r.hash==='string'&&/^[a-f0-9]{64}$/.test(r.hash)&&Number.isSafeInteger(r.bytes)&&r.bytes>=2&&r.bytes<=MAX_RECORD+1;
const sizeError=()=>new LibraryError('Memory record exceeds immutable object size',413);
function stringify(v){const s=JSON.stringify(v);if(typeof s!=='string'||bytes(s)>MAX_RECORD)throw sizeError();return s}
function request(collection,offset,limit){
 if(!allowed.has(collection)||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>LEDGER_PAGE_ROWS)throw new LibraryError('Invalid ledger page request');
}
export function memoryPreview(memory){
 const d=memory.draft;
 return {mode:memory.mode,recent:memory.recent,chronicleConfig:memory.chronicleConfig??null,draft:d?{id:d.id,source:d.source,from:d.from,to:d.to,generationJob:d.generationJob}:null};
}
// Pack from the append end of a collection. Newest-first logs are reversed
// physically so prepending audit events does not shift every historical page.
function* pages(rows,collection){
 let group=[],size=0;
 const reverse=newestFirst.has(collection),prefix='{"format":"starlight-memory-page-v1","collection":'+JSON.stringify(collection)+',"records":[';
 const overhead=bytes(prefix)+2;
 function encode(){return prefix+group.join(',')+']}'}
 for(let i=0;i<rows.length;i++){
  const value=stringify(rows[reverse?rows.length-1-i:i]),n=bytes(value);
  if(group.length&&(group.length>=LEDGER_PAGE_ROWS||size+n+1+overhead>LEDGER_PAGE_BYTES)){yield {body:encode(),count:group.length};group=[];size=0}
  if(n+overhead>MAX_RECORD)throw sizeError();
  size+=n+(group.length?1:0);group.push(value);
 }
 if(group.length)yield {body:encode(),count:group.length};
}
export function createMemoryLedger({put,read}){
 async function manifest(ref,{signal}={}){
  signal?.throwIfAborted();if(!refOK(ref))throw bad();
  const m=JSON.parse(await read(ref,{signal}));signal?.throwIfAborted();
  if(!obj(m)||m.format!=='starlight-memory-ledger-v1'||!refOK(m.header)||!obj(m.collections))throw bad();
  for(const [key,section] of Object.entries(m.collections)){
   if(!allowed.has(key)||!obj(section)||!Number.isSafeInteger(section.count)||section.count<0||!Array.isArray(section.pages))throw bad();
   let total=0;
   for(const p of section.pages){
    if(!refOK(p)||!Number.isInteger(p.count)||p.count<1||p.count>LEDGER_PAGE_ROWS||p.count>1&&p.bytes-1>LEDGER_PAGE_BYTES)throw bad();
    total+=p.count;if(!Number.isSafeInteger(total))throw bad();
   }
   if(total!==section.count)throw bad();
  }
  return m;
 }
 async function readPage(p,collection,{signal}={}){
  signal?.throwIfAborted();const value=JSON.parse(await read(p,{signal}));signal?.throwIfAborted();
  if(!obj(value)||value.format!=='starlight-memory-page-v1'||value.collection!==collection||!Array.isArray(value.records)||value.records.length!==p.count)throw bad();
  return value.records;
 }
 async function save(memory){
  if(!obj(memory)||memory.schema!==1)throw bad();
  const header={...memory},collections={};
  for(const collection of LEDGER_COLLECTIONS){
   if(!Object.hasOwn(memory,collection))continue;
   const rows=memory[collection];if(!Array.isArray(rows))throw bad();
   delete header[collection];const refs=[];
   for(const p of pages(rows,collection))refs.push({...await put(p.body),count:p.count});
   collections[collection]={count:rows.length,pages:refs};
  }
  const headerRef=await put(stringify(header));
  return put(stringify({format:'starlight-memory-ledger-v1',header:headerRef,collections}));
 }
 async function readMemory(ref,view='full',{signal}={}){
  const m=await manifest(ref,{signal}),header=JSON.parse(await read(m.header,{signal}));signal?.throwIfAborted();
  if(!obj(header)||header.schema!==1||LEDGER_COLLECTIONS.some(k=>Object.hasOwn(header,k)))throw bad();
  const memory={...header};
  for(const [collection,section] of Object.entries(m.collections)){
   if(view==='review'&&collection==='evidenceAuditLog'||view==='compiler'&&historyCopies.has(collection))continue;
   const rows=[];for(const p of section.pages)for(const row of await readPage(p,collection,{signal}))rows.push(view==='compiler'&&collection==='evidenceAuditLog'?compilerAudit(row):row);
   if(newestFirst.has(collection))rows.reverse();
   memory[collection]=rows;
  }
  return {memory,auditCount:m.collections.evidenceAuditLog?.count??0};
 }
 async function load(ref){return (await readMemory(ref)).memory}
 async function loadReview(ref){return readMemory(ref,'review')}
 async function loadCompiler(ref,options){const {memory}=await readMemory(ref,'compiler',options);return {...memory,bookVersions:[],summaryVersions:[],evidenceAuditLog:memory.evidenceAuditLog??[]}}
 async function page(ref,collection,{offset=0,limit=LEDGER_PAGE_ROWS}={}){
  request(collection,offset,limit);
  const m=await manifest(ref),section=m.collections[collection]??{count:0,pages:[]};
  const ordered=newestFirst.has(collection)?[...section.pages].reverse():section.pages;
  let skipped=0,used=0;const records=[];
  outer:for(const p of ordered){
   if(skipped+p.count<=offset){skipped+=p.count;continue}
   if(records.length>=limit)break;
   const rows=await readPage(p,collection);if(newestFirst.has(collection))rows.reverse();
   for(let j=Math.max(0,offset-skipped);j<rows.length;j++){
    const n=bytes(JSON.stringify(rows[j]));
    if(records.length&&(records.length>=limit||used+n+1>LEDGER_PAGE_BYTES))break outer;
    records.push(rows[j]);used+=n+1;
   }
   skipped+=p.count;
  }
  return {collection,count:section.count,offset,records,next:offset+records.length<section.count?offset+records.length:null};
 }
 return {save,load,loadReview,loadCompiler,page,manifest};
}
export function legacyMemoryPage(memory,collection,{offset=0,limit=LEDGER_PAGE_ROWS}={}){
 request(collection,offset,limit);const rows=memory?.[collection]??[];
 if(!Array.isArray(rows))throw bad();
 let used=0;const records=[];
 for(let i=offset;i<rows.length&&records.length<limit;i++){const n=bytes(JSON.stringify(rows[i]));if(records.length&&used+n+1>LEDGER_PAGE_BYTES)break;records.push(rows[i]);used+=n+1}
 return {collection,count:rows.length,offset,records,next:offset+records.length<rows.length?offset+records.length:null};
}
