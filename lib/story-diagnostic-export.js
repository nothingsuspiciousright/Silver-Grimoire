// Revision-bound diagnostic JSON, streamed a row at a time. This export is
// deliberately not the model's prompt or the plaintext transcript.
import {Readable} from 'node:stream';
import * as zlib from 'node:zlib';

export async function prepareStoryDiagnostic(narrative,id,revision,withMemory=false){
 const story=await narrative.snapshot(id,revision);
 if(story.id!==id||story.revision!==revision)throw Error('Story revision mismatch');
 const snapshot=withMemory?await narrative.memory(id,revision):null;
 if(snapshot&&(snapshot.story!==id||snapshot.revision!==revision||snapshot.messages!==story.rowIds.length))throw Error('Memory revision mismatch');
 const {story:ignoredStory,revision:ignoredRevision,messages:ignoredMessages,...memoryFields}=snapshot??{};
 const metadata={format:'Starlight Story Diagnostic v1',story:id,revision,title:story.title,messages:story.rowIds.length};
 return async function*(){
  yield JSON.stringify(metadata).slice(0,-1)+',"rows":[';
  let count=0;
  for await(const row of narrative.contextRows(id,revision)){
   if(row._memoryRef?.id!==story.rowIds[count])throw Error('Story source changed during export');
   yield (count++?',':'')+JSON.stringify(row);
  }
  if(count!==story.rowIds.length)throw Error('Incomplete story export');
  yield ']';
  // Keep the full memory API shape, including source proofs, candidates,
  // volumes, epochs, settings and audit records; no connection credentials.
  if(snapshot)yield ','+JSON.stringify(memoryFields).slice(1,-1);
  yield '}\n';
 };
}

// Exactly the same schema as the historical comparison JSON endpoint.
// Serialize one variant at a time rather than building one huge JSON string.
export async function* swipeComparisonChunks(comparison){
 const {variants,...metadata}=comparison;
 if(!Array.isArray(variants)||variants.length<1||variants.length>5)throw Error('Invalid swipe comparison');
 yield JSON.stringify(metadata).slice(0,-1)+',"variants":[';
 for(const [i,variant] of variants.entries())yield (i?',':'')+JSON.stringify(variant);
 yield ']}\n';
}

// A single streaming, interoperable ZIP32 entry with DEFLATE and CRC-32.
// ZIP's data descriptor records sizes after compression; no entire archive
// is buffered in the browser or server. Native crc32 is optional on Node 22.
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc=(b,prior)=>{if(zlib.crc32)return zlib.crc32(b,prior);let c=prior^(-1);for(const x of b)c=table[(c^x)&255]^(c>>>8);return(c^(-1))>>>0};
const limit=0xfffffffe;
export async function* zipStoryDiagnostic(chunks,name){
 if(!/^[a-z0-9-]+\.json$/.test(name))throw Error('Invalid ZIP entry name');
 const filename=Buffer.from(name),flags=0x0808,method=8,date=0x21,header=Buffer.alloc(30);
 header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(flags,6);header.writeUInt16LE(method,8);header.writeUInt16LE(date,12);header.writeUInt16LE(filename.length,26);
 yield header;yield filename;
 let checksum=0,bytes=0,compressed=0;
 async function* counted(){for await(const chunk of chunks){const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);bytes+=b.length;if(bytes>limit)throw Error('ZIP entry too large');checksum=crc(b,checksum);yield b}}
 const input=Readable.from(counted()),deflated=zlib.createDeflateRaw({level:6});
 input.once('error',e=>deflated.destroy(e));input.pipe(deflated);
 try{for await(const b of deflated){compressed+=b.length;if(compressed>limit)throw Error('ZIP entry too large');yield b}}
 finally{input.destroy();deflated.destroy()}
 const descriptor=Buffer.alloc(16);descriptor.writeUInt32LE(0x08074b50,0);descriptor.writeUInt32LE(checksum,4);descriptor.writeUInt32LE(compressed,8);descriptor.writeUInt32LE(bytes,12);yield descriptor;
 const offset=header.length+filename.length+compressed+descriptor.length,central=Buffer.alloc(46);
 if(offset>limit-central.length-filename.length)throw Error('ZIP too large');
 central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(flags,8);central.writeUInt16LE(method,10);central.writeUInt16LE(date,14);central.writeUInt32LE(checksum,16);central.writeUInt32LE(compressed,20);central.writeUInt32LE(bytes,24);central.writeUInt16LE(filename.length,28);
 yield central;yield filename;
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+filename.length,12);end.writeUInt32LE(offset,16);yield end;
}
