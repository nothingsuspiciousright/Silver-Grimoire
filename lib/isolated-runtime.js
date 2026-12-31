import {fork} from 'node:child_process';
import {runtimeFlags,nativeCrash,journalCrash} from './runtime-guard.js';
const entry=new URL('./isolated-runtime-child.js',import.meta.url);
const timeoutError=component=>Object.assign(new Error('Isolated '+component+' exceeded time limit'),{code:'ISOLATED_TIMEOUT'});
// One request at a time per client, idle shutdown, bounded job duration.
export function createIsolatedClient({timeout=20000,component='tokenizer',idleMs=30000,spawnChild=fork}={}){
 let child=null,pending=null,idle=null,closed=false,sequence=0,queue=Promise.resolve();
 function drop(force=false){
  clearTimeout(idle);idle=null;const p=child;child=null;
  if(p){try{if(force)p.kill('SIGKILL');else if(p.connected)p.disconnect()}catch{}}
 }
 function start(){
  const p=spawnChild(entry,[],{execArgv:[...runtimeFlags(),'--max-old-space-size=256'],stdio:['ignore','ignore','ignore','ipc'],serialization:'advanced',windowsHide:true});child=p;
  p.on('message',m=>{if(p!==child||!pending||m?.id!==pending.id)return;const job=pending;pending=null;clearTimeout(job.timer);if(m.error)job.reject(new Error(m.error));else job.resolve(m.result)});
  const lost=(code,signal)=>{if(p!==child)return;child=null;clearTimeout(idle);idle=null;if(nativeCrash({code,signal}))void journalCrash(component,{code,signal});if(pending){const job=pending;pending=null;clearTimeout(job.timer);job.reject(new Error('Isolated '+component+' stopped; server remains available'))}};
  p.once('exit',lost);p.once('error',()=>lost(null,null));return p;
 }
 function request(op,data,{signal}={}){
  const job=queue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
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
  }));queue=job;return job;
 }
 return {request,close(){closed=true;if(pending){const j=pending;pending=null;clearTimeout(j.timer);drop(true);j.reject(new Error('Isolated runtime closed'))}else drop()}};
}
export async function isolatedTask(op,data,options){const client=createIsolatedClient(options);try{return await client.request(op,data,{signal:options?.signal})}finally{client.close()}}
export function createIsolatedTokenizer(){
 const client=createIsolatedClient();
 return {async measure(model,messages,trace=[],{signal}={}){try{return await client.request('measure',{model,messages,trace},{signal})}catch{signal?.throwIfAborted();return {status:'unavailable',model}}},async budget(model,messages,{signal}={}){try{return await client.request('budget',{model,messages},{signal})}catch{signal?.throwIfAborted();return {status:'unavailable',model}}},close:()=>client.close()};
}

// Warm only the isolated computation engine. No compiled result or story
// snapshot is memoized. Every job receives its full current input.
export function createScopedCompiler({createClient=createIsolatedClient,maxJobs=8,idleMs=30000}={}){
 let active=null;
 const close=()=>{const old=active;active=null;old?.client.close()};
 async function compileOnce(data,{scope=null,timeout=20000,signal}={}){
  signal?.throwIfAborted();
  // Historical and utility calls may opt out, as may semantic deadline runs.
  if(typeof scope!=='string'||!scope){
   close();
   const client=createClient({component:'compiler',timeout,idleMs});
   try{return await client.request('compile',data,{signal})}finally{client.close()}
  }
  const key=JSON.stringify([scope,data.tokenizerModel??null,timeout]);
  if(active?.key!==key||active.jobs>=maxJobs){
   close();active={key,jobs:0,client:createClient({component:'compiler',timeout,idleMs})};
  }
  const current=active;current.jobs++;
  try{
   const result=await current.client.request('compile',data,{signal});
   // Never retain a partially failed tokenizer/runtime for the next turn.
   if(result?.blocked||result?.budget?.tokenizerStatus==='fallback'){if(active===current)close()}
   return result;
  }catch(e){if(active===current)close();throw e}
 }
 // One recovery, only for a deadline in a semantic-enabled compilation.
 // The provider has not been called and the identical input (including all
 // ordinary memory and restrictions) is reused; optional enrichment alone
 // is skipped. Never retry a user stop, other error or the fallback itself.
 async function compile(data,{scope=null,timeout=20000,signal,semanticFallback=false,fallbackTimeout=20000}={}){
  const first=semanticFallback?{...data,awakeningBudgetMs:Math.max(1,timeout-5000)}:data;
  try{return await compileOnce(first,{scope,timeout,signal})}
  catch(e){
   signal?.throwIfAborted();
   if(!semanticFallback||e?.code!=='ISOLATED_TIMEOUT')throw e;
   return await compileOnce({...data,skipOptionalAwakening:true},{scope:null,timeout:fallbackTimeout,signal});
  }
 }
 return {compile,close};
}
