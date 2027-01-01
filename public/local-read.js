// Bound read-only local requests, not writes or provider generations.
export function localReadSignal(timeout=15000,upstream){
 const deadline=AbortSignal.timeout(timeout);
 return upstream?AbortSignal.any([upstream,deadline]):deadline;
}
export function localReadError(error){
 return error?.name==='TimeoutError'?new Error('Локальный сервер не отвечает. Проверь Termux и повтори действие.'):error;
}
// An earlier write may still be resolving. Abort only the wait for it;
// never cancel/replay the write or proceed with an uncertain result.
export async function readBarrier(promise,signal){
 signal.throwIfAborted();let rejectAbort;
 const abort=()=>rejectAbort(signal.reason);
 try{
  return await Promise.race([promise,new Promise((_,reject)=>{rejectAbort=reject;signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort()})]);
 }finally{signal.removeEventListener('abort',abort)}
}
export function createReadSlot(){
 let current=null;
 return {replace(){current?.abort();return current=new AbortController()},cancel(){current?.abort();current=null},finish(controller){if(current===controller)current=null}};
}
