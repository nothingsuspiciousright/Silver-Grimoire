import {Worker} from 'node:worker_threads';
// Shared language resources only; queries and outputs are not retained by this service.
// One request at a time; stop a slow worker instead of leaving queued work behind.
export function createLinguisticService({timeoutMs=3500,idleMs=60000,workerFactory=()=>new Worker(new URL('./linguistic-worker.js',import.meta.url),{resourceLimits:{maxOldGenerationSizeMb:128}})}={}){
 let worker=null,idle=null,seq=0,pending=null;
 const fallback=state=>({anchors:[],status:{state}});
 function dispose(){clearTimeout(idle);idle=null;const w=worker;worker=null;if(w)void w.terminate().catch(()=>{});}
 function finish(result,discard=false){if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);if(discard)dispose();else{worker?.unref?.();idle=setTimeout(dispose,idleMs);idle.unref?.()}p.resolve(result);}
 function ensure(){if(worker)return worker;const w=workerFactory();worker=w;w.on('message',m=>{if(worker===w&&pending?.id===m.id)finish(m.result)});w.on('error',()=>{if(worker!==w)return;if(pending)finish(fallback('worker fallback'),true);else dispose()});w.on('exit',()=>{if(worker!==w)return;if(pending)finish(fallback('worker exited'),true);else dispose()});return w;}
 return {prepare(query,{signal}={}){if(signal?.aborted)return Promise.resolve(fallback('aborted'));if(pending)return Promise.resolve(fallback('busy fallback'));clearTimeout(idle);return new Promise(resolve=>{try{const w=ensure();w.ref?.();const id=++seq,timer=setTimeout(()=>finish(fallback('time budget fallback'),true),timeoutMs);const abort=()=>{if(pending?.id===id)finish(fallback('aborted'),true)};pending={id,timer,resolve,signal,abort};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return}w.postMessage({id,query:String(query).slice(-24000)})}catch{if(pending)finish(fallback('worker fallback'),true);else{dispose();resolve(fallback('worker fallback'))}}})},close(){if(pending)finish(fallback('closed'),true);else dispose()}};
}
