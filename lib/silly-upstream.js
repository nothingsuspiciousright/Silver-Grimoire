// Starlight-owned boundary. The original SillyTavern router lives in the pinned submodule.
import {Worker} from 'node:worker_threads';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {LibraryError} from './library-store.js';
import {waitForProvider} from './gateway/provider-wait.js';

const routerFile=new URL('../vendor/sillytavern/src/endpoints/backends/chat-completions.js',import.meta.url);
const depsFile=new URL('../vendor/sillytavern/node_modules/express/package.json',import.meta.url);
export const upstreamInstallMessage='SillyTavern source/dependencies missing. Run git submodule update --init --recursive vendor/sillytavern and npm ci --prefix vendor/sillytavern --omit=dev --ignore-scripts.';

export function upstreamRequest(url,options){
 const endpoint=new URL(url);
 if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!(endpoint.protocol==='https:'||endpoint.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname))||!endpoint.pathname.endsWith('/chat/completions'))throw new LibraryError('Unsupported SillyTavern Custom endpoint',422);
 endpoint.pathname=endpoint.pathname.slice(0,-'/chat/completions'.length)||'/';
 const source=JSON.parse(options.body);
 const headers=new Headers(options.headers);
 const authorization=headers.get('authorization')??'';
 if(authorization&&!authorization.startsWith('Bearer '))throw new LibraryError('Unsupported credential type',422);
 const key=authorization.slice(7);
 const body={chat_completion_source:'custom',custom_url:endpoint.href.replace(/\/+$/,''),messages:source.messages,model:source.model,stream:source.stream===true};
 // Only known generation settings. No unrestricted include/exclude/header passthrough.
 const allowed=new Set(['messages','model','stream','temperature','max_tokens','max_completion_tokens','presence_penalty','frequency_penalty','top_p','top_k','stop','seed','n','logit_bias','reasoning_effort','verbosity','logprobs','top_logprobs','stream_options']);
 for(const name of Object.keys(source))if(!allowed.has(name))throw new LibraryError('Original Custom transport cannot preserve request field: '+name,422);
 for(const name of ['temperature','max_tokens','max_completion_tokens','presence_penalty','frequency_penalty','top_p','top_k','stop','seed','n','logit_bias','reasoning_effort','verbosity'])if(source[name]!==undefined)body[name]=source[name];
 if(source.logprobs===true&&Number.isInteger(source.top_logprobs))body.logprobs=source.top_logprobs;
 else if(source.logprobs!==undefined||source.top_logprobs!==undefined)throw new LibraryError('Unsupported logprobs configuration for original Custom transport',422);
 if(source.stream_options?.include_usage===true&&body.stream)body.custom_include_body=JSON.stringify({stream_options:{include_usage:true}});
 return {body,key};
}

export async function sillyUpstreamFetch(url,options,{onWire}={}){
 const signal=options.signal??new AbortController().signal;
 signal.throwIfAborted();
 try{await Promise.all([access(routerFile),access(depsFile)])}catch{throw new LibraryError(upstreamInstallMessage,503)}
 const request=upstreamRequest(url,options);
 const directory=await mkdtemp(join(tmpdir(),'starlight-silly-'));
 const token=randomBytes(32).toString('hex');
 let worker,closing=false,wireTask=null,resolveWire,wireClosed=false;
 const wireReady=new Promise(resolve=>{resolveWire=resolve});
 let cleanupPromise;
 const cleanup=()=>{
  if(cleanupPromise)return cleanupPromise;
  closing=true;
  signal.removeEventListener('abort',abort);
  cleanupPromise=(async()=>{try{await worker?.terminate()}finally{await rm(directory,{recursive:true,force:true})}})();
  return cleanupPromise;
 };
 const abort=()=>{void cleanup().catch(()=>{})};
 try{
  signal.throwIfAborted();
  worker=new Worker(new URL('./silly-upstream-worker.js',import.meta.url),{workerData:{...request,directory,token,capture:typeof onWire==='function'},execArgv:[]});
  signal.addEventListener('abort',abort,{once:true});
  if(signal.aborted)throw signal.reason;
  const port=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Upstream initialization timed out')),60000);
   const done=(error,value)=>{clearTimeout(timer);error?reject(error):resolve(value)};
   worker.once('message',message=>message?.port?done(null,message.port):done(new Error('Upstream initialization failed')));
   worker.once('error',()=>done(new Error('Upstream worker failed')));
   worker.once('exit',()=>done(new Error('Upstream worker exited')));
  });
  worker.on('message',message=>{
   if(message?.type!=='wire'||wireTask||wireClosed)return;
   wireTask=Promise.resolve().then(()=>onWire?.(typeof message.body==='string'?message.body:null)).catch(()=>{});
   resolveWire();
  });
  signal.throwIfAborted();
  const response=await waitForProvider('http://127.0.0.1:'+port+'/api/backends/chat-completions/generate',{method:'POST',headers:{'x-starlight-worker-token':token},redirect:'error',signal});
  const status=response.headers.get('x-starlight-wire-status');
  if(status==='captured'||status==='unavailable'){
   let timer;try{await Promise.race([wireReady,new Promise(resolve=>{timer=setTimeout(resolve,2000)})]);if(wireTask)await wireTask;else {wireClosed=true;await onWire?.(null)}}finally{clearTimeout(timer)}
  }else if(wireTask)await wireTask;else if(typeof onWire==='function'){wireClosed=true;await onWire(null)}
  const headers=new Headers(response.headers);headers.delete('x-starlight-wire-status');
  if(!response.body){await cleanup();return new Response(null,{status:response.status,statusText:response.statusText,headers})}
  const reader=response.body.getReader();
  const stream=new ReadableStream({
   async pull(controller){
    try{const {done,value}=await reader.read();if(done){controller.close();await cleanup()}else controller.enqueue(value)}
    catch(error){if(!closing)await cleanup().catch(()=>{});controller.error(error)}
   },
   async cancel(reason){try{await reader.cancel(reason)}finally{await cleanup()}}
  });
  return new Response(stream,{status:response.status,statusText:response.statusText,headers});
 }catch(error){await cleanup().catch(()=>{});wireClosed=true;if(wireTask)await wireTask;throw error}
}
