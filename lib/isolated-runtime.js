import {fork} from 'node:child_process';
import {tokenizerCountKey,validatedCompilerCounts} from './local-tokenizer.js';
import {runtimeFlags,nativeCrash,journalCrash} from './runtime-guard.js';
const entry=new URL('./isolated-runtime-child.js',import.meta.url);
const retirementError=component=>Object.assign(new Error('Isolated '+component+' has not exited; new process was not started'),{code:'ISOLATED_RETIREMENT'});
const timeoutError=component=>Object.assign(new Error('Isolated '+component+' exceeded time limit'),{code:'ISOLATED_TIMEOUT'});
// One request at a time per client, idle shutdown, bounded job duration.
export function createIsolatedClient({timeout=20000,component='tokenizer',idleMs=30000,retirementMs=1000,spawnChild=fork,runtimeEntry=entry,heapMb=256}={}){
 let child=null,pending=null,idle=null,retiring=null,closed=false,sequence=0,queue=Promise.resolve();
 // A disconnect/kill request is not an exit receipt. Do not fork another
 // copy of the same engine while its old process still owns resources.
 function drop(force=false){
  clearTimeout(idle);idle=null;const p=child;child=null;if(!p)return;
  let resolveExit;const item={done:false,promise:new Promise(r=>{resolveExit=r})};retiring=item;
  const ended=()=>{if(item.done)return;item.done=true;clearTimeout(item.escalate);p.removeListener('exit',ended);p.removeListener('close',ended);if(retiring===item)retiring=null;resolveExit(true)};
  p.once('exit',ended);p.once('close',ended);
  if(p.exitCode!=null||p.signalCode){ended();return}
  try{if(force)p.kill('SIGKILL');else if(p.connected)p.disconnect()}catch{}
  if(!force&&!item.done){item.escalate=setTimeout(()=>{if(!item.done)try{p.kill('SIGKILL')}catch{}},Math.min(250,Math.max(1,retirementMs/2)));item.escalate.unref?.()}
 }
 async function waitForExit(){
  const item=retiring;if(!item||item.done)return true;
  let deadline;try{return await Promise.race([item.promise,new Promise(resolve=>{deadline=setTimeout(()=>resolve(false),retirementMs)})])}finally{clearTimeout(deadline)}
 }
 function start(){
  const p=spawnChild(runtimeEntry,[],{execArgv:[...runtimeFlags(),'--max-old-space-size='+heapMb],stdio:['ignore','ignore','ignore','ipc'],serialization:'advanced',windowsHide:true});child=p;
  p.on('message',m=>{if(p!==child||!pending||m?.id!==pending.id)return;const job=pending;pending=null;clearTimeout(job.timer);if(m.error)job.reject(new Error(m.error));else job.resolve(m.result)});
  const lost=(code,signal)=>{if(p!==child)return;child=null;clearTimeout(idle);idle=null;if(nativeCrash({code,signal}))void journalCrash(component,{code,signal});if(pending){const job=pending;pending=null;clearTimeout(job.timer);job.reject(new Error('Isolated '+component+' stopped; server remains available'))}};
  p.once('exit',lost);p.once('error',()=>{
   if(p!==child)return;
   if(p.pid&&p.exitCode==null&&p.signalCode==null){const job=pending;pending=null;clearTimeout(job?.timer);drop(true);job?.reject(new Error('Isolated '+component+' stopped; server remains available'));}
   else lost(null,null);
  });return p;
 }
 function request(op,data,{signal}={}){
  const job=queue.catch(()=>{}).then(async()=>{
   signal?.throwIfAborted();
   if(child&&!child.connected)drop(true);
   if(!(await waitForExit()))throw retirementError(component);
   return new Promise((resolve,reject)=>{
   if(closed){reject(new Error('Isolated runtime closed'));return}
   if(signal?.aborted){reject(signal.reason);return}
   clearTimeout(idle);idle=null;let p;
   try{p=child?.connected?child:start();p.ref?.();p.channel?.ref?.()}catch(e){reject(e);return}
   const id=++sequence;
   const abort=()=>{if(pending?.id!==id)return;const j=pending;pending=null;clearTimeout(j.timer);drop(true);j.reject(signal.reason??new Error('Isolated operation aborted'))};
   const finish=()=>{signal?.removeEventListener('abort',abort);if(child===p){p.unref?.();p.channel?.unref?.();idle=setTimeout(()=>drop(),idleMs);idle.unref?.()}};
   pending={id,resolve:v=>{finish();resolve(v)},reject:e=>{finish();reject(e)},timer:setTimeout(()=>{const j=pending;pending=null;drop(true);j?.reject(timeoutError(component))},timeout)};
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return}
   try{p.send({id,op,data},error=>{if(error&&pending?.id===id){const j=pending;pending=null;clearTimeout(j.timer);drop(true);j.reject(new Error('Isolated runtime IPC failed'))}})}catch{const j=pending;pending=null;clearTimeout(j?.timer);drop(true);j?.reject(new Error('Isolated runtime IPC failed'))}
  })});queue=job;return job;
 }
 return {request,close(){closed=true;if(pending){const j=pending;pending=null;clearTimeout(j.timer);drop(true);j.reject(new Error('Isolated runtime closed'))}else drop();return waitForExit()}};
}
export async function isolatedTask(op,data,options){const client=createIsolatedClient(options);try{return await client.request(op,data,{signal:options?.signal})}finally{await client.close()}}
export function createIsolatedTokenizer(){
 const client=createIsolatedClient();
 return {async measure(model,messages,trace=[],{signal}={}){try{return await client.request('measure',{model,messages,trace},{signal})}catch{signal?.throwIfAborted();return {status:'unavailable',model}}},async budget(model,messages,{signal}={}){try{return await client.request('budget',{model,messages},{signal})}catch{signal?.throwIfAborted();return {status:'unavailable',model}}},close:()=>client.close()};
}

// Warm only the isolated computation engine. No compiled result or story
// snapshot is memoized. Every job receives its full current input.
export function createScopedCompiler({createClient=createIsolatedClient,maxJobs=8,idleMs=30000}={}){
 let active=null,unconfirmed=null,countCache=null;
 const closeProcess=()=>{
  const old=active;active=null;const client=old?.client??unconfirmed;if(!client)return true;
  unconfirmed=client;
  const confirmed=ok=>{if(ok!==false&&unconfirmed===client)unconfirmed=null;return ok};
  try{const value=client.close();return value&&typeof value.then==='function'?value.then(confirmed,()=>false):confirmed(value)}catch{return false}
 };
 const retireAfterClose=async signal=>{const exited=await closeProcess();signal?.throwIfAborted();if(exited===false)throw retirementError('compiler')};
 const retire=async(client,signal,completed=false)=>{const exited=await client?.close();if(exited===false)unconfirmed=client;signal?.throwIfAborted();if(exited===false&&!completed)throw retirementError('compiler')};
 async function compileOnce(data,{scope=null,timeout=20000,signal}={}){
  signal?.throwIfAborted();
  if(unconfirmed){const old=unconfirmed;if(await old.close()===false)throw retirementError('compiler');if(unconfirmed===old)unconfirmed=null;signal?.throwIfAborted();}
  // Historical and utility calls may opt out, as may semantic deadline runs.
  if(typeof scope!=='string'||!scope){
   const exited=await closeProcess();signal?.throwIfAborted();if(exited===false)throw retirementError('compiler');
   const client=createClient({component:'compiler',timeout,idleMs});
   let completed=false;try{const result=await client.request('compile',data,{signal});completed=true;return result}finally{await retire(client,signal,completed)}
  }
  const key=JSON.stringify([scope,data.tokenizerModel??null,timeout]);
  if(active?.key!==key||active.jobs>=maxJobs){
   const exited=await closeProcess();signal?.throwIfAborted();if(exited===false)throw retirementError('compiler');active={key,jobs:0,client:createClient({component:'compiler',timeout,idleMs})};
  }
  const current=active;current.jobs++;
  try{
   const result=await current.client.request('compile',data,{signal});
   // Never retain a partially failed tokenizer/runtime for the next turn.
   if(result?.blocked||result?.budget?.tokenizerStatus==='fallback'){if(active===current)await retireAfterClose(signal)}
   return result;
  }catch(e){if(active===current)await retireAfterClose(signal);throw e}
 }
 // One recovery, only for a deadline in a semantic-enabled compilation.
 // The provider has not been called and the identical input (including all
 // ordinary memory and restrictions) is reused; optional enrichment alone
 // is skipped. Never retry a user stop, other error or the fallback itself.
 async function compile(data,{scope=null,countScope=null,timeout=20000,signal,semanticFallback=false,fallbackTimeout=20000}={}){
  signal?.throwIfAborted();
  const family=tokenizerCountKey(data.tokenizerModel),key=typeof countScope==='string'&&countScope&&family?JSON.stringify([countScope,family]):null;
  if(countCache?.key!==key)countCache=null;
  // No story text or compiled result is cached. Bounded exact counts move
  // with the next foreground job; semantic child processes still exit.
  const seeded=key?{...data,compilerCountSeed:countCache?.entries??[]}:data;
  const first=semanticFallback?{...seeded,awakeningBudgetMs:Math.max(1,timeout-5000)}:seeded;
  let result;
  try{result=await compileOnce(first,{scope,timeout,signal})}
  catch(e){
   signal?.throwIfAborted();
   if(!semanticFallback||e?.code!=='ISOLATED_TIMEOUT')throw e;
   result=await compileOnce({...seeded,skipOptionalAwakening:true},{scope:null,timeout:fallbackTimeout,signal});
  }
  signal?.throwIfAborted();
  if(Object.hasOwn(result??{},'compilerCountCache')){
   const {compilerCountCache,...response}=result;
   if(key&&response.budget?.tokenizerStatus==='local'&&!response.blocked){
    const entries=validatedCompilerCounts(compilerCountCache);
    if(entries.length)countCache={key,entries};else countCache=null;
   }
   return response;
  }
  return result;
 }
 // The mobile provider wait can release the engine without discarding the
 // bounded, story-scoped numeric count seed for the next turn.
 return {compile,release:closeProcess,close(){countCache=null;return closeProcess()}};
}
