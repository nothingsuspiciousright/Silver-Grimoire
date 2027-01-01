import {LibraryError} from './library-store.js';

// One owner for the isolated compiler, including preparation and tokenizer
// cleanup. Real generation may cancel a local diagnostic, but never another
// generation or start a second compiler while the first is retiring.
export function createCompilerPriority({retireMs=5000}={}){
 let active=null,waiting=false;
 const busy=()=>!!active||waiting;
 const conflict=()=>new LibraryError('Compilation already running',409);
 function waitForRelease(job,signal){
  return new Promise((resolve,reject)=>{
   let finished=false,timer;
   const finish=error=>{if(finished)return;finished=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(error)reject(error);else resolve()};
   const abort=()=>finish(signal.reason??new Error('Compilation aborted'));
   timer=setTimeout(()=>finish(new LibraryError('Local preview is still stopping; retry generation',409)),retireMs);
   signal?.addEventListener('abort',abort,{once:true});
   job.done.then(()=>finish());
   if(signal?.aborted)abort();
  });
 }
 async function enter({signal,foreground=false}={}){
  signal?.throwIfAborted();
  if(waiting)throw conflict();
  if(active){
   if(!foreground||active.foreground)throw conflict();
   // Reserve the next turn before aborting: a new inspector request cannot
   // overtake the player during the old request's asynchronous cleanup.
   const old=active;waiting=true;
   try{
    old.controller.abort(new LibraryError('Local preview interrupted by foreground generation',409));
    await waitForRelease(old,signal);
    signal?.throwIfAborted();
   }finally{waiting=false}
  }
  if(active)throw conflict();
  const controller=new AbortController();let resolveDone;
  const job={controller,foreground:foreground===true,done:new Promise(resolve=>{resolveDone=resolve})};
  active=job;
  return {signal:signal?AbortSignal.any([signal,controller.signal]):controller.signal,release(){
   if(active===job)active=null;
   resolveDone();
  }};
 }
 return {enter,busy};
}
