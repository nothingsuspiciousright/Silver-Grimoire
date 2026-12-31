import {discardLocalResponse} from './local-model-http.js';
// Disposable local cache of exact query/document raw logits. No story text is
// written to disk. Model identity is bound to actual file bytes and probe.
import {createHash,randomUUID} from 'node:crypto';
import {verifiedModelDigest} from './model-file-digest.js';
import {mkdir,readFile,writeFile,rename,rm,lstat} from 'node:fs/promises';
import {dirname,isAbsolute} from 'node:path';
import {localRerank} from './semantic-reranker.js';
const sha=s=>createHash('sha256').update(s).digest('hex');
const key=(q,d)=>sha(JSON.stringify([q,d]));
const MAX=30000,MAX_BYTES=5*1024*1024;
export async function localRerankerKey({signal,rerank=localRerank,memoFile,fetcher=fetch}={}){
 const res=await fetcher('http://127.0.0.1:18766/props',{redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});
 if(!res.ok){discardLocalResponse(res);throw Error('Cannot inspect local reranker')}
 const p=await res.json();
 if(typeof p.model_path!=='string'||!isAbsolute(p.model_path))throw Error('Reranker model path not verifiable');
 const digest=await verifiedModelDigest(p.model_path,{signal,memoFile});
 signal?.throwIfAborted();
 const probe=await rerank('A brass instrument measures the wind.',['An anemometer records wind speed.','The library closes at noon.'],{signal});
 signal?.throwIfAborted();
 return sha(JSON.stringify(['bge-pair-v1',digest,p.build_info??null,p.default_generation_settings?.n_ctx??null,probe]));
}
// A timed-out disposable cache must not take the remaining compiler budget.
// Check monotonic time as well as AbortSignal (timeouts cannot fire during JSON work).
function checkBudget(signal,deadline=Infinity){
 signal?.throwIfAborted();
 if(performance.now()>=deadline)throw Object.assign(new Error('Cache deadline exceeded'),{code:'CACHE_DEADLINE'});
}
export async function createRerankerCache({file,modelKey,rerank=localRerank,signal,deadline=Infinity}){
 if(!/^[a-f0-9]{64}$/.test(modelKey))throw Error('Invalid reranker model identity');
 checkBudget(signal,deadline);const entries=new Map();let hits=0,misses=0,evaluated=0,dirty=false,state='empty';
 try{
  const st=await lstat(file);checkBudget(signal,deadline);if(!st.isFile()||st.size>MAX_BYTES)throw Error('Cache size or type');
  const v=JSON.parse(await readFile(file,{encoding:'utf8',signal}));checkBudget(signal,deadline);
  if(v.schema!==1||v.modelKey!==modelKey||!Array.isArray(v.entries)||v.entries.length>MAX||v.checksum!==sha(JSON.stringify(v.entries)))throw Error('Invalid cache');
  for(const [i,item] of v.entries.entries()){if(i%64===0)checkBudget(signal,deadline);if(Array.isArray(item)&&/^[a-f0-9]{64}$/.test(item[0])&&Number.isFinite(item[1]))entries.set(item[0],item[1]);}
  state='ready';
 }catch(e){checkBudget(signal,deadline);if(e.code!=='ENOENT')state='discarded';}
 async function cached(q,docs,{rerank:evaluate=rerank,signal:requestSignal}={}){
  requestSignal?.throwIfAborted();
  const missing=new Map(),keys=docs.map(d=>key(q,d)),out=new Map();
  for(let i=0;i<keys.length;i++){
   const k=keys[i];if(entries.has(k)){const v=entries.get(k);entries.delete(k);entries.set(k,v);out.set(k,v);hits++;}
   else{misses++;missing.set(k,docs[i]);}
  }
  if(missing.size){
   const batch=[...missing],values=await evaluate(q,batch.map(x=>x[1]));requestSignal?.throwIfAborted();
   if(!Array.isArray(values)||values.length!==batch.length||values.some(x=>!Number.isFinite(x)))throw Error('Invalid reranker cache scores');
   evaluated+=values.length;
   batch.forEach(([k],i)=>{entries.set(k,values[i]);out.set(k,values[i]);});
   while(entries.size>MAX)entries.delete(entries.keys().next().value);
   dirty=true;
  }
  requestSignal?.throwIfAborted();return keys.map(k=>out.get(k));
 }
 async function flush({signal:writeSignal,deadline:writeDeadline=Infinity}={}){
  checkBudget(writeSignal,writeDeadline);
  if(!dirty)return;
  const rows=[...entries],body=JSON.stringify({schema:1,modelKey,entries:rows,checksum:sha(JSON.stringify(rows))});
  checkBudget(writeSignal,writeDeadline);if(Buffer.byteLength(body)>MAX_BYTES)return;
  await mkdir(dirname(file),{recursive:true,mode:0o700});checkBudget(writeSignal,writeDeadline);const tmp=file+'.'+randomUUID()+'.tmp';
  try{await writeFile(tmp,body,{mode:0o600,flag:'wx',signal:writeSignal});checkBudget(writeSignal,writeDeadline);await rename(tmp,file);dirty=false;}finally{await rm(tmp,{force:true});}
 }
 return {rerank:cached,flush,stats:()=>({state,hits,misses,evaluated,entries:entries.size})};
}
