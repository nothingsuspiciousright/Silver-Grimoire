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
