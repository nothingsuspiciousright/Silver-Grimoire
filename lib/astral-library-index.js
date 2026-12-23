// Rebuildable exact-phrase prefilter. No original messages stored.
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {cleanCopy} from '../public/manuscript-core.js';
export const LIBRARY_BLOCK=64;
const BYTES=8192,SCHEMA=1;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fold=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').toUpperCase().toLowerCase();
function grams(s,fn){for(let i=0;i+2<s.length;i++){const a=s.charCodeAt(i),b=s.charCodeAt(i+1),c=s.charCodeAt(i+2);const h=(Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791))>>>0;fn(h%(BYTES*8));fn((((h>>>16)^Math.imul(h,2654435761))>>>0)%(BYTES*8));}}
function bits(s,fn){grams(s,k=>fn(k%(BYTES*8)))}
export function libraryBloom(rows){const b=Buffer.alloc(BYTES);for(const row of rows){const raw=String(row.mes??'');for(const text of [raw,cleanCopy(raw),[...raw.matchAll(/<en(?:\s[^>]*)?>([\s\S]*?)<\/en\s*>/gi)].map(m=>m[1]).join('\n')])bits(fold(text),k=>{b[k>>>3]|=1<<(k&7)})}return b.toString('base64')}
export function possiblePhrase(encoded,query){if(typeof query!=='string'||! /^[a-zа-яё0-9 ]{3,}$/u.test(query))return true;const b=Buffer.from(encoded,'base64');if(b.length!==BYTES)return true;let yes=true;bits(fold(query),k=>{if(!(b[k>>>3]&(1<<(k&7))))yes=false});return yes}
export function createLibraryIndex(root,narrative){
 const dir=root&&join(root,'astral-library-index');
 async function* rows(story,signal,start=0,query='',indexOnly=false){
  if(!dir||!narrative.searchIndexKeys||!/^[a-f0-9]{32}$/.test(story.id)){yield* narrative.searchRows(story,signal,start);return}
  const keys=await narrative.searchIndexKeys(story,LIBRARY_BLOCK),path=join(dir,story.id+'.json');let old={blocks:{}},dirty=false;
  try{if((await stat(path)).size<32*1024*1024){const v=JSON.parse(await readFile(path,'utf8'));if(v.schema===SCHEMA&&v.checksum===digest(v.blocks))old=v}}catch{}
  const blocks=Object.create(null);for(const [i,key] of keys.entries()){const b=old.blocks[i];if(b?.key===key&&typeof b.bits==='string'&&Buffer.from(b.bits,'base64').length===BYTES)blocks[i]=b}
  let lazy=null,lazyNext=null;
  async function readBlock(begin,end){
   const out=[];
   if(story.lazy){
    if(!lazy)lazy=narrative.searchRows(story,signal,begin)[Symbol.asyncIterator]();
    while(out.length<end-begin){const x=lazyNext??await lazy.next();lazyNext=null;if(x.done)break;if(x.value.index<begin)continue;if(x.value.index>=end){lazyNext=x;break}out.push(x.value)}
   }else{
    for await(const item of narrative.searchRows(story,signal,begin)){if(item.index>=end)break;out.push(item);if(out.length===end-begin)break}
   }
   if(out.length!==end-begin||out.some((v,i)=>v.index!==begin+i))throw Error('Index source range changed');
   return out;
  }
  try{
   for(let i=Math.floor(start/LIBRARY_BLOCK);i<keys.length;i++){
    signal?.throwIfAborted();const begin=i*LIBRARY_BLOCK,end=Math.min(story.messages,begin+LIBRARY_BLOCK),b=blocks[i];
    if(b&&(indexOnly||!possiblePhrase(b.bits,query))){yield {index:end-1,skipped:end-Math.max(begin,start),indexed:true};continue}
    const items=await readBlock(begin,end);
    if(!b){blocks[i]={key:keys[i],bits:libraryBloom(items.map(x=>x.row))};dirty=true}
    if(indexOnly){yield {index:end-1,skipped:end-Math.max(begin,start),indexed:true};continue}
    for(const item of items)if(item.index>=start)yield item;
   }
  }finally{
   if(lazy)await lazy.return?.().catch(()=>{});
   if(dirty)try{
    const fresh=await narrative.searchIndexKeys(story,LIBRARY_BLOCK);
    if(digest(fresh)!==digest(keys))throw Error('Index source changed');
    await mkdir(dir,{recursive:true,mode:0o700});const tmp=path+'.'+randomUUID()+'.tmp';
    try{const body=JSON.stringify({schema:SCHEMA,blocks,checksum:digest(blocks)});if(Buffer.byteLength(body)<32*1024*1024){await writeFile(tmp,body,{flag:'wx',mode:0o600});await rename(tmp,path)}}finally{await rm(tmp,{force:true})}
   }catch{}
  }
 }
 return {rows};
}
