import {readerRow} from './reader-core.js';
import {composerFrostScene} from './composer-frost.js';
let file=null, offsets=[], generation=0, latest=null, busy=false, desired=0,patches=new Map();
const decoder=new TextDecoder(), CHUNK=1024*1024, MAX_ROWS=20000, MAX_RECORD=16*1024*1024;
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const send=(m,data)=>postMessage({epoch:m.epoch,...data});
async function open(m){
 generation=m.epoch;file=null;offsets=[];desired=0;latest=null;patches.clear();
 const f=m.file,pairs=[],hashes=[];let start=0,nonblank=false;
 try{
 for(let base=0;base<f.size;base+=CHUNK){
  const bytes=new Uint8Array(await f.slice(base,base+CHUNK).arrayBuffer());
  hashes.push(hex(await crypto.subtle.digest('SHA-256',bytes)));
  if(m.epoch!==generation)return;
  const first=base===0&&bytes[0]===239&&bytes[1]===187&&bytes[2]===191?3:0;if(first)start=3;
  for(let i=first;i<bytes.length;i++){const b=bytes[i];if(b===10){if(nonblank)pairs.push([start,base+i]);start=base+i+1;nonblank=false}else if(b!==13&&b!==32&&b!==9)nonblank=true}
  if(pairs.length>MAX_ROWS+1)throw Error('Limit: 20,000 messages.');
  send(m,{type:'progress',percent:Math.round(Math.min(f.size,base+bytes.length)/Math.max(1,f.size)*100)});
 }
 if(nonblank)pairs.push([start,f.size]);if(!pairs.length&&!m.allowEmpty)throw Error('Empty JSONL.');
 if(pairs.length&&pairs[0][1]-pairs[0][0]<=MAX_RECORD){try{const first=JSON.parse(decoder.decode(await f.slice(...pairs[0]).arrayBuffer()));if(first&&typeof first==='object'&&!Array.isArray(first)&&!Object.hasOwn(first,'mes')&&(Object.hasOwn(first,'chat_metadata')||Object.hasOwn(first,'user_name')||Object.hasOwn(first,'character_name')))pairs.shift()}catch{/* retain malformed row */}}
 if((!pairs.length&&!m.allowEmpty)||pairs.length>MAX_ROWS)throw Error('No messages or row limit exceeded.');
 const identity=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('starlight-v1:'+f.size+':'+hashes.join(''))));
 if(m.epoch!==generation)return;file=f;offsets=pairs;send(m,{type:'opened',count:pairs.length,name:f.name,identity});
 }catch(e){if(m.epoch===generation)send(m,{type:'error',text:String(e.message||e)})}
}
async function pump(){
 if(busy)return;busy=true;
 try{while(latest){
  const m=latest;latest=null;const source=file,table=offsets;if(!source||m.epoch!==generation)continue;
  for(const item of m.items){
   if(m.epoch!==generation||m.request!==desired)break;
   const id=item.id;if(!Number.isInteger(id)||(!table[id]&&!patches.has(id)))continue;let row;
   try{let raw=patches.get(id);if(raw===undefined){const [a,b]=table[id];if(b-a>MAX_RECORD)throw Error('Record exceeds 16 MiB preview limit.');raw=decoder.decode(await source.slice(a,b).arrayBuffer())}row=readerRow(raw,id,item.variant);
   }catch(e){row={id,name:'Unreadable record',role:'system',text:String(e.message||e),date:'',valid:[],swipeCount:0,chosen:0,error:true}}
   if(m.epoch!==generation||m.request!==desired)break;send(m,{type:'row',request:m.request,row});
  }
  if(m.epoch===generation&&m.request===desired)send(m,{type:'done',request:m.request});
 }}finally{busy=false;if(latest)void pump()}
}
// Small independent tail query: scrolling the reader never changes the
// current scene. Only return a boolean, not a second copy of message text.
let sceneTicket=0;
async function scene(m){
 const ticket=++sceneTicket,source=file,table=offsets,variants=new Map(m.variants??[]);
 if(!source)return;
 const count=Math.min(MAX_ROWS,Math.max(0,Number.isSafeInteger(m.count)?m.count:0));
 let cold=false;
 for(let id=count-1;id>=Math.max(0,count-32);id--){
  if(m.epoch!==generation||ticket!==sceneTicket)return;
  try{
   let raw=patches.get(id);
   if(raw===undefined){const pair=table[id];if(!pair||pair[1]-pair[0]>MAX_RECORD)continue;raw=decoder.decode(await source.slice(...pair).arrayBuffer())}
   const row=readerRow(raw,id,variants.get(id));
   if(row.role!=='assistant')continue;
   const value=composerFrostScene(row.text);
   if(value!==null){cold=value;break}
  }catch{/* ignore malformed imported record */}
 }
 if(m.epoch===generation&&ticket===sceneTicket)send(m,{type:'composer-scene',ticket:m.ticket,cold});
}
self.onmessage=({data:m})=>{if(m.type==='composer-scene'&&m.epoch===generation&&file){void scene(m);return}if(m.type==='open'){void open(m);return}if(m.type==='patch'&&m.epoch===generation&&file){desired=m.request;latest=null;if(Number.isInteger(m.count)&&m.count>=0){if(offsets.length>m.count)offsets.length=m.count;for(const i of patches.keys())if(i>=m.count)patches.delete(i)}for(const x of m.rows)patches.set(x.index,x.raw);return}if(m.type!=='window'||m.epoch!==generation||!file||m.request<=desired)return;desired=m.request;latest=m;void pump()};
