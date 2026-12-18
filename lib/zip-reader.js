// Read ZIP/ZIP64 by central directory, never extract archive paths to disk.
// Only stored and DEFLATE files are supported; integrity is checked before import.
import {open} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import * as zlib from 'node:zlib';
const {createInflateRaw,crc32:nativeCRC}=zlib;
import {Readable} from 'node:stream';
import {LibraryError} from './library-store.js';
const fail=s=>{throw new LibraryError(s)};
const uint64=(b,p)=>{const n=Number(b.readBigUInt64LE(p));if(!Number.isSafeInteger(n))fail('ZIP64: слишком большой размер');return n};
const decoder=new TextDecoder('utf-8',{fatal:true});
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc=(b,prior)=>{if(nativeCRC)return nativeCRC(b,prior);let c=prior^(-1);for(const x of b)c=table[(c^x)&255]^(c>>>8);return (c^(-1))>>>0};
function safePath(v){return v.length<=2048&&!v.startsWith('/')&&!v.includes('\\')&&v.split('/').filter((_,i,a)=>i<a.length-1||a[i]).every(x=>x&&x!=='.'&&x!=='..'&&!/[:\x00-\x1f\x7f]/.test(x))}
function extras(b){const out=new Map();for(let i=0;i<b.length;){if(i+4>b.length)fail('Некорректное поле ZIP');const n=b.readUInt16LE(i+2),k=b.readUInt16LE(i);i+=4;if(i+n>b.length)fail('Некорректное поле ZIP');out.set(k,b.subarray(i,i+n));i+=n}return out}
function filename(b,fields){const utf=fields.get(0x7075);if(utf?.length>=5&&utf[0]===1&&utf.readUInt32LE(1)===crc(b,0))return decoder.decode(utf.subarray(5));return decoder.decode(b)}
export async function openZip(path){
 const handle=await open(path,'r');
 try{
  const {size}=await handle.stat();
  async function read(pos,n){if(!Number.isSafeInteger(pos)||pos<0||!Number.isSafeInteger(n)||n<0||pos+n>size)fail('Повреждён ZIP: выход за границы');const b=Buffer.alloc(n);let i=0;while(i<n){const part=await handle.read(b,i,n-i,pos+i);if(!part.bytesRead)fail('ZIP усечён');i+=part.bytesRead}return b}
  const tail=await read(Math.max(0,size-65557),Math.min(size,65557));let e=-1;
  for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50&&i+22+tail.readUInt16LE(i+20)===tail.length){e=i;break}
  if(e<0)fail('Не найден конец ZIP');
  const end=size-tail.length+e;if(tail.readUInt16LE(e+4)||tail.readUInt16LE(e+6))fail('Многотомные ZIP не поддерживаются');
  let count=tail.readUInt16LE(e+10),length=tail.readUInt32LE(e+12),offset=tail.readUInt32LE(e+16);
  if(count===65535||length===0xffffffff||offset===0xffffffff){
   const loc=await read(end-20,20);if(loc.readUInt32LE(0)!==0x07064b50||loc.readUInt32LE(4)!==0||loc.readUInt32LE(16)!==1)fail('Некорректный ZIP64');
   const z=await read(uint64(loc,8),56);if(z.readUInt32LE(0)!==0x06064b50||z.readUInt32LE(16)||z.readUInt32LE(20)||uint64(z,24)!==uint64(z,32))fail('Некорректный ZIP64');count=uint64(z,32);length=uint64(z,40);offset=uint64(z,48);
  }else if(tail.readUInt16LE(e+8)!==count)fail('Многотомный ZIP');
  if(count>20000||length>64*1024*1024||offset+length>end)fail('Слишком большой или повреждённый каталог ZIP');
  const central=await read(offset,length),entries=[],seen=new Set();let p=0;
  for(let i=0;i<count;i++){
   if(p+46>central.length||central.readUInt32LE(p)!==0x02014b50)fail('Повреждён каталог ZIP');
   const flags=central.readUInt16LE(p+8),method=central.readUInt16LE(p+10),checksum=central.readUInt32LE(p+16),n=central.readUInt16LE(p+28),x=central.readUInt16LE(p+30),c=central.readUInt16LE(p+32),disk=central.readUInt16LE(p+34),attr=central.readUInt32LE(p+38),next=p+46+n+x+c;
   if(next>central.length||disk!==0)fail('Повреждён или многотомный ZIP');
   const rawName=central.subarray(p+46,p+46+n),fields=extras(central.subarray(p+46+n,p+46+n+x));
   let compressed=central.readUInt32LE(p+20),bytes=central.readUInt32LE(p+24),local=central.readUInt32LE(p+42),z=0;
   const ext=fields.get(1),value=()=>{if(!ext||z+8>ext.length)fail('Повреждён ZIP64');const v=uint64(ext,z);z+=8;return v};
   if(bytes===0xffffffff)bytes=value();if(compressed===0xffffffff)compressed=value();if(local===0xffffffff)local=value();p=next;
   let name;try{name=filename(rawName,fields)}catch{fail('ZIP содержит имя не в UTF-8; перепакуй архив с UTF-8')}
   if(!safePath(name)||seen.has(name))fail('Небезопасный или повторяющийся путь в ZIP');seen.add(name);
   if(name.endsWith('/')||((attr>>>16)&0xf000)===0xa000)continue;
   if(local>=offset||compressed>offset-local)fail('Повреждённая позиция файла ZIP');
   entries.push({name,rawName,flags,method,checksum,bytes,compressed,local});
  }
  async function* stream(entry,max){
   if(entry.bytes>max)fail('Файл превышает лимит '+Math.floor(max/1024/1024)+' MiB');
   if(entry.flags&1||![0,8].includes(entry.method))fail('Зашифрованный файл или неподдерживаемый метод ZIP');
   const local=await read(entry.local,30);
   if(local.readUInt32LE(0)!==0x04034b50||local.readUInt16LE(8)!==entry.method||local.readUInt16LE(6)!==entry.flags)fail('Повреждён локальный заголовок ZIP');
   const name=await read(entry.local+30,local.readUInt16LE(26));
   if(!name.equals(entry.rawName))fail('Имя в заголовке ZIP не совпадает');
   const pos=entry.local+30+name.length+local.readUInt16LE(28);
   if(pos+entry.compressed>offset)fail('Файл ZIP пересекает каталог');
   const src=entry.compressed?createReadStream(path,{start:pos,end:pos+entry.compressed-1}):Readable.from([]);
   const out=entry.method===8?createInflateRaw():src;
   if(out!==src){src.on('error',e=>out.destroy(e));src.pipe(out)}
   let size=0,sum=0;
   try{for await(const chunk of out){size+=chunk.length;if(size>entry.bytes||size>max)fail('Неверный размер файла ZIP');sum=crc(chunk,sum);yield chunk}
    if(size!==entry.bytes||sum!==entry.checksum)fail('CRC или размер файла ZIP не совпадает');
   }finally{src.destroy();if(out!==src)out.destroy()}
  }
  async function buffer(entry,max){const chunks=[];for await(const b of stream(entry,max))chunks.push(b);return Buffer.concat(chunks)}
  return {entries,stream,buffer,close:()=>handle.close()};
 }catch(e){await handle.close();throw e}
}
