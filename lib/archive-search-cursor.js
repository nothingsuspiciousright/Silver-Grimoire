// A bounded, process-local seek table for validated JSONL archive rows.
// A saved Bloom shard may skip thousands of rows; a late cursor must not
// decode the same large prefix again on every request. No text is cached.
import {open} from 'node:fs/promises';
import {LibraryError,MAX_RECORD,MAX_ROWS} from './library-store.js';
const stride=64,capacity=256;
const stamp=st=>[st.dev,st.ino,st.size,st.mtimeNs,st.ctimeNs].map(String).join(':');
async function* lines(stream,offset){
 let parts=[],length=0,lineStart=offset,base=offset,afterCR=false;
 function append(part){if(part.length){parts.push(part);length+=part.length}if(length>MAX_RECORD+1)throw new LibraryError('Запись превышает лимит 16 MiB',413)}
 function take(){const line=(parts.length===1?parts[0]:Buffer.concat(parts,length)).toString('utf8');parts=[];length=0;return line}
 for await(const chunk of stream){
  let at=0;
  if(afterCR){afterCR=false;if(chunk[0]===10){at=1;lineStart=base+1}}
  let lf=chunk.indexOf(10,at),cr=chunk.indexOf(13,at);
  while(at<chunk.length){
   const end=lf<0?cr:cr<0?lf:Math.min(lf,cr);
   if(end<0){append(chunk.subarray(at));break}
   append(chunk.subarray(at,end));yield {line:take(),offset:lineStart};
   at=end+1;
   if(chunk[end]===13){if(at===chunk.length)afterCR=true;else if(chunk[at]===10)at++}
   lineStart=base+at;
   if(lf>=0&&lf<at)lf=chunk.indexOf(10,at);if(cr>=0&&cr<at)cr=chunk.indexOf(13,at);
  }
  base+=chunk.length;
 }
 if(length)yield {line:take(),offset:lineStart};
}
export function createArchiveSearchCursor({onSeek=()=>{},openFile=open}={}){
 const cache=new Map();
 return async function* rows(path,st,start=0,signal){
  const key=stamp(st),previous=cache.get(path);let points=previous?.key===key?previous.points:new Map();
  cache.delete(path);cache.set(path,{key,points});while(cache.size>capacity)cache.delete(cache.keys().next().value);
  start=Math.max(0,Number.isSafeInteger(start)?start:0);let index=0,offset=0,header=false;
  for(const [i,position] of points)if(i<=start&&i>=index){index=i;offset=position;header=true}
  signal?.throwIfAborted();const fd=await openFile(path,'r');let stream;
  try{
   if(stamp(await fd.stat({bigint:true}))!==key)throw new LibraryError('Архивный файл изменился',409);
   signal?.throwIfAborted();onSeek({index,offset});signal?.throwIfAborted();stream=fd.createReadStream({start:offset,autoClose:false});
   // Unlike readline, the raw Readable iterator settles on destruction even
   // while waiting for an incomplete line. Cover cancellation during setup.
   const abort=()=>stream.destroy();signal?.addEventListener('abort',abort,{once:true});
   try{
    signal?.throwIfAborted();
    for await(const item of lines(stream,offset)){
     signal?.throwIfAborted();const line=item.line.replace(/^\uFEFF/,'');if(!line.trim())continue;
     const row=JSON.parse(line);if(!index&&!header&&!Object.hasOwn(row,'mes')){header=true;continue}
     if(typeof row.mes!=='string')throw new LibraryError('Некорректная запись архива');
     if(index<MAX_ROWS&&index%stride===0)points.set(index,item.offset);
     if(index>=start)yield {index,row};index++;
    }
    signal?.throwIfAborted();
   }catch(e){signal?.throwIfAborted();throw e}finally{signal?.removeEventListener('abort',abort);stream.destroy()}
  }finally{await fd.close()}
 };
}
