// Rebuildable exact-phrase prefilter. No original messages stored.
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {setImmediate as yieldLoop} from 'node:timers/promises';
import {cleanCopy} from '../public/manuscript-core.js';
export const LIBRARY_BLOCK=64;
const BYTES=8192,SCHEMA=1;
// Pathological large rows remain exact-searchable, not silently truncated.
const MAX_BLOCK_CHARS=512*1024,MAX_ROW_CHARS=64*1024;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fold=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').toUpperCase().toLowerCase();
function grams(s,fn){for(let i=0;i+2<s.length;i++){const a=s.charCodeAt(i),b=s.charCodeAt(i+1),c=s.charCodeAt(i+2);const h=(Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791))>>>0;fn(h%(BYTES*8));fn((((h>>>16)^Math.imul(h,2654435761))>>>0)%(BYTES*8));}}
function bits(s,fn){grams(s,k=>fn(k%(BYTES*8)))}
function addBloomRow(b,row){const raw=String(row.mes??'');for(const text of new Set([raw,cleanCopy(raw),[...raw.matchAll(/<en(?:\s[^>]*)?>([\s\S]*?)<\/en\s*>/gi)].map(m=>m[1]).join('\n')]))bits(fold(text),k=>{b[k>>>3]|=1<<(k&7)})}
export function libraryBloom(rows){const b=Buffer.alloc(BYTES);for(const row of rows)addBloomRow(b,row);return b.toString('base64')}
export function possiblePhrase(encoded,query){if(typeof query!=='string'||! /^[a-zа-яё0-9 ]{3,}$/u.test(query))return true;const b=Buffer.from(encoded,'base64');if(b.length!==BYTES)return true;let yes=true;bits(fold(query),k=>{if(!(b[k>>>3]&(1<<(k&7))))yes=false});return yes}
export function createLibraryIndex(root,narrative){
 const dir=root&&join(root,'astral-library-index');
 async function* rows(story,signal,start=0,query='',indexOnly=false,{endBlock=Infinity}={}){
  if(!dir||!narrative.searchIndexKeys||!/^[a-f0-9]{32}$/.test(story.id)){yield* narrative.searchRows(story,signal,start);return}
  const snapshot=await narrative.searchSnapshot?.(story,LIBRARY_BLOCK),keys=snapshot?.keys??await narrative.searchIndexKeys(story,LIBRARY_BLOCK),path=join(dir,story.id+'.json');let old={blocks:{}},dirty=false;
  try{if((await stat(path)).size<32*1024*1024){const v=JSON.parse(await readFile(path,'utf8'));if(v.schema===SCHEMA&&v.checksum===digest(v.blocks))old=v}}catch{}
  const blocks=Object.create(null);for(const [i,key] of keys.entries()){const b=old.blocks[i];if(b?.key===key&&typeof b.bits==='string'&&Buffer.from(b.bits,'base64').length===BYTES)blocks[i]=b}
  let lazy=null,lazyNext=null;
  async function* readBlock(begin,end){
   let position=begin;
   if(story.lazy){
    if(!lazy)lazy=narrative.searchRows(story,signal,begin)[Symbol.asyncIterator]();
    while(position<end){signal?.throwIfAborted();const x=lazyNext??await lazy.next();lazyNext=null;if(x.done)break;if(x.value.index<position)continue;if(x.value.index>=end){lazyNext=x;break}if(x.value.index!==position)throw Error('Index source range changed');position++;yield x.value}
   }else{
    const items=snapshot?snapshot.rows(begin,end,signal):narrative.searchRows(story,signal,begin);
    for await(const item of items){if(item.index>=end)break;if(item.index!==position)throw Error('Index source range changed');position++;yield item;if(position===end)break}
   }
   if(position!==end)throw Error('Index source range changed');
  }
  try{
   for(let i=Math.floor(start/LIBRARY_BLOCK);i<Math.min(keys.length,endBlock);i++){
    signal?.throwIfAborted();const begin=i*LIBRARY_BLOCK,end=Math.min(story.messages,begin+LIBRARY_BLOCK),b=blocks[i];
    if(b&&(indexOnly||!possiblePhrase(b.bits,query))){yield {index:end-1,skipped:end-Math.max(begin,start),indexed:true,reused:true};continue}
    // A normal query is a search, not an implicit full-library build. Use
    // any verified warm shards; cold or stale shards are scanned exactly.
    // The explicit index action alone pays the formatting/gram cost.
    if(!indexOnly){for await(const item of readBlock(Math.max(begin,start),end))yield item;continue}
    let bloom=Buffer.alloc(BYTES),chars=0,slice=performance.now(),readFrom=begin;
    // The active tail grows on nearly every send/swipe. A previous partial
    // shard can be extended only when its entire immutable prefix (IDs and
    // hashes in order) still matches. Legacy shards, changed swipes, edits,
    // deletions, and lazy imports use the existing complete rebuild path.
    const prior=old.blocks[i];
    if(!story.lazy&&snapshot?.prefixKey&&Number.isSafeInteger(prior?.count)&&prior.count>0&&prior.count<end-begin&&Number.isSafeInteger(prior.chars)&&prior.chars>=0&&prior.chars<=MAX_BLOCK_CHARS&&typeof prior.bits==='string'&&snapshot.prefixKey(begin,prior.count)===prior.key){
     const previous=Buffer.from(prior.bits,'base64');
     if(previous.length===BYTES){bloom=previous;chars=prior.chars;readFrom=begin+prior.count}
    }
    for await(const item of readBlock(readFrom,end)){
     signal?.throwIfAborted();const n=String(item.row?.mes??'').length;chars+=n;
     if(n>MAX_ROW_CHARS||chars>MAX_BLOCK_CHARS)bloom=null;
     if(bloom)addBloomRow(bloom,item.row);
     if(performance.now()-slice>=8){await yieldLoop();signal?.throwIfAborted();slice=performance.now()}
    }
    if(bloom){blocks[i]={key:keys[i],bits:bloom.toString('base64'),count:end-begin,chars};dirty=true}
    yield {index:end-1,skipped:end-Math.max(begin,start),indexed:!!bloom,unindexed:!bloom,built:true};
   }
  }finally{
   if(lazy)await lazy.return?.().catch(()=>{});
   if(dirty&&!signal?.aborted)try{
    await yieldLoop();signal?.throwIfAborted();
    const fresh=await narrative.searchIndexKeys(story,LIBRARY_BLOCK);
    if(digest(fresh)!==digest(keys))throw Error('Index source changed');
    signal?.throwIfAborted();await mkdir(dir,{recursive:true,mode:0o700});const tmp=path+'.'+randomUUID()+'.tmp';
    try{const body=JSON.stringify({schema:SCHEMA,blocks,checksum:digest(blocks)});if(Buffer.byteLength(body)<32*1024*1024){signal?.throwIfAborted();await writeFile(tmp,body,{flag:'wx',mode:0o600});signal?.throwIfAborted();await rename(tmp,path)}}finally{await rm(tmp,{force:true})}
   }catch{}
  }
 }
 async function buildBlock(story,block,signal){
  signal?.throwIfAborted();
  if(!Number.isSafeInteger(block)||block<0||block*LIBRARY_BLOCK>=story.messages)return;
  for await(const item of rows(story,signal,block*LIBRARY_BLOCK,'',true,{endBlock:block+1})){signal?.throwIfAborted()}
  signal?.throwIfAborted();
 }
 return {rows,buildBlock};
}
