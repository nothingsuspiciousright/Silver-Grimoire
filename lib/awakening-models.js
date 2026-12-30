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
export async function startAwakeningModels({enabled=process.env.STARLIGHT_AWAKENING==='1',bge=process.env.STARLIGHT_AWAKENING_BGE!=='0',specs=awakeningModelSpecs(),occupied=portOccupied,fileStat=stat,launch=spawn,log=console.log,signal}={}){
 const children=new Set();
 const stop=()=>{for(const child of children)try{child.kill('SIGTERM')}catch{}};
 if(!enabled||signal?.aborted)return {stop};
 signal?.addEventListener('abort',stop,{once:true});
 for(const spec of specs){
  if(signal?.aborted)break;
  if(spec.name==='BGE'&&!bge)continue;
  try{
   if(await occupied(spec.port)){log('✧ Awakening · '+spec.name+' · existing local listener');continue}
   if(!(await fileStat(spec.file)).isFile()){log('✧ Awakening · '+spec.name+' · model unavailable');continue}
   if(signal?.aborted)break;
   const child=launch('llama-server',['-m',spec.file,...spec.args,'--host','127.0.0.1','--port',String(spec.port),'-np','1','-t','4'],{stdio:'ignore',shell:false});
   children.add(child);
   child.once('error',()=>{children.delete(child);log('✧ Awakening · '+spec.name+' · local server unavailable')});
   child.once('exit',()=>children.delete(child));
   log('✧ Awakening · '+spec.name+' · local server starting');
  }catch{log('✧ Awakening · '+spec.name+' · optional model unavailable')}
 }
 return {stop:()=>{signal?.removeEventListener('abort',stop);stop()}};
}

// Readiness is an actual loopback inference contract, not merely an open
// port. The fixed probes contain no story content or credentials. Coalesce
// panel polls and cache results so a running roleplay is not constantly probed.
export function createAwakeningStatus({fetcher=fetch,clock=Date.now,bgeEnabled=()=>process.env.STARLIGHT_AWAKENING_BGE!=='0',timeout=2200}={}){
 let generation=0,cache=null,inFlight=null;
 const probe=async(name,port)=>{
  if(name==='BGE'&&!bgeEnabled())return 'disabled';
  const base='http://127.0.0.1:'+port,signal=AbortSignal.timeout(timeout),init={signal,redirect:'error'};
  try{
   const health=await fetcher(base+'/health',init);
   // llama.cpp returns 503 while loading. Some compatible loopback services
   // do not implement /health; check the actual inference contract instead.
   if(health.status===503)return 'loading';
   if(!health.ok&&health.status!==404&&health.status!==405)return 'unavailable';
   const e5=name==='E5';
   const response=await fetcher(base+(e5?'/v1/embeddings':'/reranking'),{...init,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(e5?{model:'multilingual-e5-small',input:['query: readiness probe']}:{query:'readiness probe',documents:['readiness probe'],top_n:1})});
   if(response.status===503)return 'loading';
   if(!response.ok)return 'incompatible';
   const body=await response.json();
   if(e5){const v=body?.data?.[0];return body?.data?.length===1&&v?.index===0&&Array.isArray(v.embedding)&&v.embedding.length===384&&v.embedding.every(Number.isFinite)&&Math.hypot(...v.embedding)>0?'ready':'incompatible';}
   const r=body?.results?.[0];return body?.results?.length===1&&r?.index===0&&Number.isFinite(r.relevance_score)?'ready':'incompatible';
  }catch{return signal.aborted?'timeout':'unavailable';}
 };
 return {
  invalidate(){generation++;cache=null;inFlight=null;},
  read({refresh=false}={}){
   if(inFlight)return inFlight;
   const now=clock();if(!refresh&&cache&&now<cache.expires)return Promise.resolve(cache.value);
   const epoch=generation;
   const task=Promise.all([probe('E5',18765),probe('BGE',18766)]).then(([e5,bge])=>{
    const value={e5,bge,checkedAt:clock()};
    if(epoch===generation){cache={value,expires:clock()+(e5==='ready'&&['ready','disabled'].includes(bge)?30000:6000)};inFlight=null;}
    return value;
   });
   inFlight=task;return task;
  }
 };
}
