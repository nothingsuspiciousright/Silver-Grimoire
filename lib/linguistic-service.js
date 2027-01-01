import {Worker} from 'node:worker_threads';
// Shared language resources only; queries and outputs are not retained by this service.
// One request at a time; stop a slow worker instead of leaving queued work behind.
export function createLinguisticService({timeoutMs=3500,idleMs=60000,workerFactory=()=>new Worker(new URL('./linguistic-worker.js',import.meta.url),{resourceLimits:{maxOldGenerationSizeMb:128}})}={}){
 let worker=null,idle=null,seq=0,pending=null,retiring=null,waiting=false,closeEpoch=0;
 const fallback=state=>({anchors:[],status:{state}});
 function dispose(){
  clearTimeout(idle);idle=null;const w=worker;worker=null;if(!w)return;
  // terminate() requests shutdown but the old worker can still own its heap
  // and dictionary buffers. Only a completion or exit releases its slot.
  let resolveExit;const item={done:false,promise:new Promise(r=>{resolveExit=r})};retiring=item;
  const ended=()=>{if(item.done)return;item.done=true;w.removeListener('exit',ended);if(retiring===item)retiring=null;resolveExit(true)};
  w.once('exit',ended);
  try{Promise.resolve(w.terminate()).then(ended,()=>{})}catch{/* wait for actual exit */}
 }
 function waitForExit(ms,signal){
  const item=retiring;if(!item||item.done)return Promise.resolve(true);
  if(signal?.aborted||ms<=0)return Promise.resolve(false);
  return new Promise(resolve=>{
   let done=false,timer;
   const finish=ok=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);resolve(ok)};
   const abort=()=>finish(false);
   timer=setTimeout(()=>finish(false),ms);
   signal?.addEventListener('abort',abort,{once:true});item.promise.then(()=>finish(true));
   if(signal?.aborted)abort();
  });
 }
 function finish(result,discard=false){if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);if(discard)dispose();else{worker?.unref?.();idle=setTimeout(dispose,idleMs);idle.unref?.()}p.resolve(result);}
 function ensure(){if(worker)return worker;const w=workerFactory();worker=w;w.on('message',m=>{if(worker===w&&pending?.id===m.id)finish(m.result)});w.on('error',()=>{if(worker!==w)return;if(pending)finish(fallback('worker fallback'),true);else dispose()});w.on('exit',()=>{if(worker!==w)return;worker=null;clearTimeout(idle);idle=null;if(pending)finish(fallback('worker exited'),true)});return w;}
 async function prepare(query,{signal}={}){
  if(signal?.aborted)return fallback('aborted');
  if(pending||waiting)return fallback('busy fallback');
  clearTimeout(idle);idle=null;const start=Date.now(),epoch=closeEpoch;
  if(retiring){
   waiting=true;let exited;
   try{exited=await waitForExit(timeoutMs,signal)}finally{waiting=false}
   if(signal?.aborted)return fallback('aborted');
   if(epoch!==closeEpoch)return fallback('closed');
   if(!exited)return fallback('worker retirement fallback');
  }
  const remaining=timeoutMs-(Date.now()-start);
  if(remaining<=0)return fallback('time budget fallback');
  return new Promise(resolve=>{try{const w=ensure();w.ref?.();const id=++seq,timer=setTimeout(()=>finish(fallback('time budget fallback'),true),remaining);const abort=()=>{if(pending?.id===id)finish(fallback('aborted'),true)};pending={id,timer,resolve,signal,abort};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return}w.postMessage({id,query:String(query).slice(-24000)})}catch{if(pending)finish(fallback('worker fallback'),true);else{dispose();resolve(fallback('worker fallback'))}}});
 }
 return {prepare,close(){closeEpoch++;if(pending)finish(fallback('closed'),true);else dispose();return waitForExit(timeoutMs);}};
}
