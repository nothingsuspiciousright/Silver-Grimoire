// Private, disposable passage-vector cache. Not a memory ledger or proof.
// Bind to the actual local model file, server build and a fixed probe vector.
// Never cache query text or vectors; source validity is checked by the caller.
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,writeFile,rename,rm,lstat} from 'node:fs/promises';
import {dirname,isAbsolute} from 'node:path';
import {localE5,normalizeEmbedding} from './semantic-resonance.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
const maxBytes=96*1024*1024,maxEntries=20000;
const validVector=v=>Array.isArray(v)&&v.length===384&&v.every(Number.isFinite)&&Math.abs(Math.hypot(...v)-1)<1e-5;
export async function localModelKey({signal,embed=localE5}={}){
 const response=await fetch('http://127.0.0.1:18765/props',{redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});
 if(!response.ok)throw Error('Cannot inspect local embedding server');
 const props=await response.json();
 if(typeof props.model_path!=='string'||!isAbsolute(props.model_path))throw Error('Local model path not verifiable');
 const file=await lstat(props.model_path);if(!file.isFile())throw Error('Model file is not regular');
 const h=createHash('sha256');for await(const chunk of createReadStream(props.model_path,{signal}))h.update(chunk);
 const probe=(await embed(['passage: The observatory records the changing seasons.']))[0];
 return hash(JSON.stringify(['e5-passage-v1',h.digest('hex'),props.build_info??null,probe.map(x=>Math.round(x*1e6))]));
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
 checkBudget(signal,deadline);const entries=new Map(),used=new Map();let hits=0,misses=0,loadState='empty',dirty=false;
 try{
  const st=await lstat(file);checkBudget(signal,deadline);if(!st.isFile()||st.size>byteLimit)throw Error('Cache size or type');
  const data=JSON.parse(await readFile(file,{encoding:'utf8',signal}));checkBudget(signal,deadline);
  if(data.schema!==1||data.modelKey!==modelKey||!Array.isArray(data.entries)||data.entries.length>entryLimit)throw Error('Cache identity changed');
  for(const [i,item] of data.entries.entries()){if(i%64===0)checkBudget(signal,deadline);if(Array.isArray(item)&&/^[a-f0-9]{64}$/.test(item[0])&&validVector(item[1]))entries.set(item[0],item[1]);}
  loadState='ready';
 }catch(e){checkBudget(signal,deadline);if(e.code!=='ENOENT')loadState='discarded';}
 async function cached(inputs){
  if(inputs.some(s=>typeof s!=='string'||!s.startsWith('passage: ')))throw Error('Only passage vectors may be cached');
  const keys=inputs.map(hash),missing=new Map(),out=[];
  for(let i=0;i<keys.length;i++){
   const k=keys[i],v=used.get(k)??entries.get(k);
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
  if(partial&&!dirty)return;
  if(!partial&&!dirty&&loadState==='ready'&&used.size===entries.size)return;
  // A timed-out pass may checkpoint completed vectors without pruning
  // unseen entries. These remain disposable content-addressed vectors;
  // only the next verified index determines which records may be used.
  const selected=[...(partial?new Map([...used,...[...entries].filter(([k])=>!used.has(k))]):used)].slice(0,entryLimit),payload=JSON.stringify({schema:1,modelKey,entries:selected});
  checkBudget(writeSignal,writeDeadline);if(Buffer.byteLength(payload)>byteLimit)return;
  await mkdir(dirname(file),{recursive:true,mode:0o700});checkBudget(writeSignal,writeDeadline);
  const temp=file+'.'+randomUUID()+'.tmp';
  try{await writeFile(temp,payload,{mode:0o600,flag:'wx',signal:writeSignal});checkBudget(writeSignal,writeDeadline);await rename(temp,file);dirty=false;}finally{await rm(temp,{force:true});}
 }
 return {embed:cached,flush,stats:()=>({state:loadState,hits,misses,entries:used.size})};
}
