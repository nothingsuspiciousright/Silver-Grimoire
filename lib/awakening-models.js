import {discardLocalResponse} from './local-model-http.js';
// Optional local model processes owned only by this launcher.
// No downloads, shell interpolation, remote exposure or killing external servers.
import {spawn} from 'node:child_process';
import {connect} from 'node:net';
import {stat} from 'node:fs/promises';
import {join} from 'node:path';
import {homedir} from 'node:os';
export function awakeningModelSpecs(home=homedir()){
 const dir=join(home,'starlight-models');
 return [
  {name:'E5',port:18765,file:join(dir,'e5-compatible-q8.gguf'),args:['--embeddings','--pooling','mean','-c','2048','-b','2048','-ub','2048']},
  {name:'BGE',port:18766,file:join(dir,'bge-reranker-v2-m3-Q8_0.gguf'),args:['--reranking','-c','1024','-b','1024','-ub','1024','-ngl','0']}
 ];
}
export function portOccupied(port){
 return new Promise(resolve=>{
  const socket=connect({host:'127.0.0.1',port});
  const done=value=>{socket.destroy();resolve(value)};
  socket.setTimeout(500);
  socket.once('connect',()=>done(true));
  socket.once('error',e=>done(e.code!=='ECONNREFUSED'));
  socket.once('timeout',()=>done(true));
 });
}
export async function startAwakeningModels({enabled=process.env.STARLIGHT_AWAKENING==='1',bge=process.env.STARLIGHT_AWAKENING_BGE!=='0',specs=awakeningModelSpecs(),occupied=portOccupied,fileStat=stat,launch=spawn,log=console.log,signal,onManager=()=>{},graceMs=600,killMs=400}={}){
 const children=new Map();let stopping=false,stopFlight=null;
 function send(sig){
  for(const entry of children.values()){
   const key=sig==='SIGKILL'?'forced':'terminated';if(entry[key])continue;entry[key]=true;
   try{if(entry.child.kill(sig)===false)entry[key]=false}catch{entry[key]=false/* still owned until exit is observed */}
  }
 }
 async function wait(ms){
  if(!children.size)return true;
  let timer;try{
   await Promise.race([Promise.all([...children.values()].map(e=>e.exited)),new Promise(resolve=>{timer=setTimeout(resolve,ms)})]);
   return children.size===0;
  }finally{clearTimeout(timer)}
 }
 function stop(){
  stopping=true;signal?.removeEventListener('abort',abort);if(stopFlight)return stopFlight;
  send('SIGTERM');
  if(!children.size)return Promise.resolve(true);
  stopFlight=(async()=>{if(await wait(graceMs))return true;send('SIGKILL');return wait(killMs)})().finally(()=>{stopFlight=null});
  return stopFlight;
 }
 function forceStop(){stopping=true;signal?.removeEventListener('abort',abort);send('SIGKILL')}
 const abort=()=>{void stop()};
 const manager={stop,forceStop};onManager(manager);
 if(!enabled||signal?.aborted)return manager;
 signal?.addEventListener('abort',abort,{once:true});
 for(const spec of specs){
  if(stopping||signal?.aborted)break;
  if(spec.name==='BGE'&&!bge)continue;
  try{
   if(await occupied(spec.port)){log('✧ Awakening · '+spec.name+' · existing local listener');continue}
   if(stopping||signal?.aborted)break;
   if(!(await fileStat(spec.file)).isFile()){log('✧ Awakening · '+spec.name+' · model unavailable');continue}
   if(stopping||signal?.aborted)break;
   const child=launch('llama-server',['-m',spec.file,...spec.args,'--host','127.0.0.1','--port',String(spec.port),'-np','1','-t','4'],{stdio:'ignore',shell:false});
   let finish;const entry={child,exited:new Promise(resolve=>{finish=resolve}),terminated:false,forced:false};
   children.set(child,entry);
   const retire=()=>{if(children.delete(child))finish()};
   child.on('error',()=>{if(!child.pid)retire();log('✧ Awakening · '+spec.name+' · local server unavailable')});
   child.once('exit',retire);
   log('✧ Awakening · '+spec.name+' · local server starting');
  }catch{log('✧ Awakening · '+spec.name+' · optional model unavailable')}
 }
 return manager;
}

// Serialize shared-switch changes and server shutdown. An occupied but
// unconfirmed old owned process is not mistaken for an external listener.
// Never admit a replacement until the old process has actually exited.
export function createAwakeningLifecycle({start=startAwakeningModels,invalidate=()=>{},log=console.log}={}){
 let manager=null,active=false,closed=false,queue=Promise.resolve(),startup=null;
 function serial(fn){const task=queue.catch(()=>{}).then(fn);queue=task;return task}
 async function retire(){
  if(!manager)return true;
  const previous=manager;
  if(await previous.stop()===false){log('✧ Awakening · local server retirement pending');return false}
  if(manager===previous)manager=null;return true;
 }
 function sync(enabled){
  const desired=!!enabled;if(closed)return Promise.resolve(false);
  if(!desired)startup?.abort();
  return serial(async()=>{
   if(closed)return false;
   if(desired&&active||!desired&&!active&&!manager)return true;
   invalidate();active=false;
   if(!await retire())return false;
   if(!desired||closed)return !desired;
   const controller=new AbortController();startup=controller;
   try{
    manager=await start({enabled:true,signal:controller.signal,log,onManager:value=>{manager=value}});
    if(controller.signal.aborted||closed){await retire();return false}
    active=true;return true;
   }catch{await retire();return false}
   finally{if(startup===controller)startup=null}
  });
 }
 function close(){closed=true;active=false;startup?.abort();invalidate();return serial(retire)}
 function forceStop(){closed=true;active=false;startup?.abort();manager?.forceStop?.()}
 return {sync,close,forceStop};
}

// Readiness is an actual loopback inference contract, not merely an open
// port. The fixed probes contain no story content or credentials. Coalesce
// panel polls and cache results so a running roleplay is not constantly probed.
export function createAwakeningStatus({fetcher=fetch,clock=Date.now,bgeEnabled=()=>process.env.STARLIGHT_AWAKENING_BGE!=='0',timeout=2200}={}){
 let generation=0,cache=null,inFlight=null,controller=null;
 const probe=async(name,port,cancel)=>{
  if(name==='BGE'&&!bgeEnabled())return 'disabled';
  const base='http://127.0.0.1:'+port,signal=AbortSignal.any([cancel,AbortSignal.timeout(timeout)]),init={signal,redirect:'error'};
  try{
   const health=await fetcher(base+'/health',init);discardLocalResponse(health);signal.throwIfAborted();
   // llama.cpp returns 503 while loading. Some compatible loopback services
   // do not implement /health; check the actual inference contract instead.
   if(health.status===503)return 'loading';
   if(!health.ok&&health.status!==404&&health.status!==405)return 'unavailable';
   const e5=name==='E5';
   const response=await fetcher(base+(e5?'/v1/embeddings':'/reranking'),{...init,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(e5?{model:'multilingual-e5-small',input:['query: readiness probe']}:{query:'readiness probe',documents:['readiness probe'],top_n:1})});
   if(!response.ok){discardLocalResponse(response);return response.status===503?'loading':'incompatible'}
   const body=await response.json();signal.throwIfAborted();
   if(e5){const v=body?.data?.[0];return body?.data?.length===1&&v?.index===0&&Array.isArray(v.embedding)&&v.embedding.length===384&&v.embedding.every(Number.isFinite)&&Math.hypot(...v.embedding)>0?'ready':'incompatible';}
   const r=body?.results?.[0];return body?.results?.length===1&&r?.index===0&&Number.isFinite(r.relevance_score)?'ready':'incompatible';
  }catch{return signal.aborted?'timeout':'unavailable';}
 };
 return {
  invalidate(){generation++;cache=null;controller?.abort();controller=null;inFlight=null;},
  read({refresh=false}={}){
   if(inFlight)return inFlight;
   const now=clock();if(!refresh&&cache&&now<cache.expires)return Promise.resolve(cache.value);
   const epoch=generation,cancel=new AbortController();controller=cancel;
   const task=Promise.all([probe('E5',18765,cancel.signal),probe('BGE',18766,cancel.signal)]).then(([e5,bge])=>{
    const value={e5,bge,checkedAt:clock()};
    if(epoch===generation){cache={value,expires:clock()+(e5==='ready'&&['ready','disabled'].includes(bge)?30000:6000)};inFlight=null;controller=null;}
    return value;
   });
   inFlight=task;return task;
  }
 };
}
