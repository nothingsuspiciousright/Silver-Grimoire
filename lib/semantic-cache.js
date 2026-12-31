import {discardLocalResponse} from './local-model-http.js';
// Private, disposable passage-vector cache. Not a memory ledger or proof.
// Bind to the actual local model file, server build and a fixed probe vector.
// Never cache query text or vectors; source validity is checked by the caller.
import {createHash,randomUUID} from 'node:crypto';
import {verifiedModelDigest} from './model-file-digest.js';
import {mkdir,readFile,open,rename,rm,lstat} from 'node:fs/promises';
import {dirname,isAbsolute} from 'node:path';
import {localE5,normalizeEmbedding} from './semantic-resonance.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
const maxBytes=96*1024*1024,maxEntries=20000;
const validVector=v=>Array.isArray(v)&&v.length===384&&v.every(Number.isFinite)&&Math.abs(Math.hypot(...v)-1)<1e-5;
const VECTOR_BYTES=384*8,ENCODED_BYTES=VECTOR_BYTES/3*4;
const vectorDigest=(key,bytes)=>createHash('sha256').update(key).update(bytes).digest('hex');
// IEEE-754 doubles preserve the exact scores; no Float32 conversion or
// quantization. Keep compact rows off the V8 heap until actually requested.
function storedVector(item,schema){
 if(validVector(item[1]))return item[1];
 if(schema!==2||typeof item[1]!=='string'||item[1].length!==ENCODED_BYTES||typeof item[2]!=='string'||!(/^[a-f0-9]{64}$/).test(item[2]))return null;
 const bytes=Buffer.from(item[1],'base64');
 if(bytes.length!==VECTOR_BYTES)return null;
 return {bytes,checksum:item[2]};
}
function materializeVector(key,value){
 if(Array.isArray(value))return value;
 if(!value||vectorDigest(key,value.bytes)!==value.checksum)return null;
 const v=Array.from({length:384},(_,i)=>value.bytes.readDoubleLE(i*8));
 return validVector(v)?v:null;
}
function encodedEntry(key,value){
 if(!Array.isArray(value))return [key,value.bytes.toString('base64'),value.checksum];
 // Sparse or simple vectors can be smaller as plain JSON; retain them.
 if(JSON.stringify(value).length<=ENCODED_BYTES+68)return [key,value];
 const bytes=Buffer.allocUnsafe(VECTOR_BYTES);for(let i=0;i<384;i++)bytes.writeDoubleLE(value[i],i*8);
 return [key,bytes.toString('base64'),vectorDigest(key,bytes)];
}
export async function localModelKey({signal,embed=localE5,memoFile,fetcher=fetch}={}){
 const response=await fetcher('http://127.0.0.1:18765/props',{redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});
 if(!response.ok){discardLocalResponse(response);throw Error('Cannot inspect local embedding server')}
 const props=await response.json();
 if(typeof props.model_path!=='string'||!isAbsolute(props.model_path))throw Error('Local model path not verifiable');
 const digest=await verifiedModelDigest(props.model_path,{signal,memoFile});
 signal?.throwIfAborted();
 const probe=(await embed(['passage: The observatory records the changing seasons.'],{signal}))[0];
 signal?.throwIfAborted();
 return hash(JSON.stringify(['e5-passage-v1',digest,props.build_info??null,probe.map(x=>Math.round(x*1e6))]));
}
// A timed-out disposable cache must not take the remaining compiler budget.
// Check monotonic time as well as AbortSignal (timeouts cannot fire during JSON work).
function checkBudget(signal,deadline=Infinity){
 signal?.throwIfAborted();
 if(performance.now()>=deadline)throw Object.assign(new Error('Cache deadline exceeded'),{code:'CACHE_DEADLINE'});
}
export async function createPassageCache({file,modelKey,embed=localE5,entryLimit=maxEntries,byteLimit=maxBytes,signal,deadline=Infinity}){
 if(!Number.isInteger(entryLimit)||entryLimit<1||entryLimit>maxEntries||!Number.isInteger(byteLimit)||byteLimit<1024||byteLimit>maxBytes)throw Error('Invalid passage cache limit');
 if(!/^[a-f0-9]{64}$/.test(modelKey))throw Error('Invalid model cache identity');
 checkBudget(signal,deadline);const entries=new Map(),used=new Map();let hits=0,misses=0,loadState='empty',dirty=false,format=2;
 try{
  const st=await lstat(file);checkBudget(signal,deadline);if(!st.isFile()||st.size>byteLimit)throw Error('Cache size or type');
  const data=JSON.parse(await readFile(file,{encoding:'utf8',signal}));checkBudget(signal,deadline);
  if(![1,2].includes(data.schema)||data.modelKey!==modelKey||!Array.isArray(data.entries)||data.entries.length>entryLimit)throw Error('Cache identity changed');
  format=data.schema;
  for(const [i,item] of data.entries.entries()){if(i%64===0)checkBudget(signal,deadline);if(Array.isArray(item)&&/^[a-f0-9]{64}$/.test(item[0])){const value=storedVector(item,format);if(value)entries.set(item[0],value)}}
  loadState='ready';
 }catch(e){checkBudget(signal,deadline);if(e.code!=='ENOENT')loadState='discarded';}
 async function cached(inputs){
  if(inputs.some(s=>typeof s!=='string'||!s.startsWith('passage: ')))throw Error('Only passage vectors may be cached');
  const keys=inputs.map(hash),missing=new Map(),out=[];
  for(let i=0;i<keys.length;i++){
   const k=keys[i],v=used.get(k)??materializeVector(k,entries.get(k));
   if(v){hits++;out[i]=v;used.set(k,v);}else{misses++;if(!missing.has(k))missing.set(k,inputs[i]);}
  }
  if(missing.size){
   const batch=[...missing],vectors=await embed(batch.map(x=>x[1]));
   if(vectors.length!==batch.length)throw Error('Cache embedding count mismatch');
   for(let i=0;i<batch.length;i++){
    // localE5 already normalizes. Preserve its exact values on cache hits,
    // so the later index normalization is identical on cold and warm runs.
    const v=vectors[i];if(!validVector(v))throw Error('Invalid passage embedding');used.set(batch[i][0],v);dirty=true;
   }
  }
  return keys.map((k,i)=>out[i]??used.get(k));
 }
 async function flush({partial=false,signal:writeSignal,deadline:writeDeadline=Infinity}={}){
  checkBudget(writeSignal,writeDeadline);
  if(partial&&!dirty&&(format===2||!used.size))return;
  if(!partial&&!dirty&&loadState==='ready'&&used.size===entries.size&&format===2)return;
  // A timed-out pass may checkpoint completed vectors without pruning
  // unseen entries. Do not materialize unused compact vectors. Write
  // bounded chunks rather than a second complete JSON string in RAM.
  const selected=[...(partial?new Map([...used,...[...entries].filter(([k])=>!used.has(k))]):used)].slice(0,entryLimit);
  checkBudget(writeSignal,writeDeadline);
  await mkdir(dirname(file),{recursive:true,mode:0o700});checkBudget(writeSignal,writeDeadline);
  const temp=file+'.'+randomUUID()+'.tmp';let handle=null,bytes=0,chunk='{"schema":2,"modelKey":"'+modelKey+'","entries":[';
  async function drain(){
   checkBudget(writeSignal,writeDeadline);bytes+=Buffer.byteLength(chunk);
   if(bytes>byteLimit)return false;
   await handle.writeFile(chunk,{signal:writeSignal});chunk='';return true;
  }
  try{
   handle=await open(temp,'wx',0o600);
   for(const [i,[key,value]] of selected.entries()){
    if(i%16===0)checkBudget(writeSignal,writeDeadline);
    chunk+=(i?',':'')+JSON.stringify(encodedEntry(key,value));
    if(chunk.length>=128*1024&&!await drain())return;
   }
   chunk+=']}';if(!await drain())return;
   await handle.close();handle=null;checkBudget(writeSignal,writeDeadline);await rename(temp,file);dirty=false;format=2;
  }finally{if(handle)await handle.close();await rm(temp,{force:true});}
 }
 return {embed:cached,flush,stats:()=>({state:loadState,hits,misses,entries:used.size})};
}
