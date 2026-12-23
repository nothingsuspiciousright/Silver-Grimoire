import {Worker} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
const reference=JSON.parse(readFileSync(new URL('./stscript-command-reference.json',import.meta.url),'utf8'));
let running=false;
export async function runScriptPreview(body,context=null,options={}){
 if(running)throw Error('A script preview is already running');
 if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.source!=='string'&&!body.catalog)throw Error('Invalid script preview');
 if(body.source?.length>32768)throw Error('Script source limit');
 running=true;
 try{return await new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./stscript-worker.js',import.meta.url),{workerData:body.catalog?{catalog:true}:{source:body.source,context,trace:body.trace===true,interactive:typeof options.ask==='function'&&!context?.automation},resourceLimits:{maxOldGenerationSizeMb:96,maxYoungGenerationSizeMb:24,stackSizeMb:4}});
  let settled=false,timer,pending=false;
  const cancel=()=>finish('Script cancelled');
  const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(total);options.signal?.removeEventListener('abort',cancel);void worker.terminate();if(error)reject(Error(error));else resolve(body.catalog?{...result,reference}:result)};
  const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>finish('Script preview time limit'),8000)};
  const total=setTimeout(()=>finish('Script session time limit'),150000);
  options.signal?.addEventListener('abort',cancel,{once:true});arm();
  if(options.signal?.aborted){cancel();return}
  worker.on('message',async m=>{
   if(settled)return;
   if(m.dialog){
    if(pending||typeof options.ask!=='function'||context?.automation){finish('Unexpected dialog');return}
    pending=true;clearTimeout(timer);
    try{const reply=await options.ask(m.dialog);if(!settled){pending=false;arm();worker.postMessage({type:'dialog-response',reply})}}catch{finish('Script dialog cancelled or expired')}
    return;
   }
   finish(m.error,m.result);
  });
  worker.once('error',()=>finish('Script runtime unavailable'));
  worker.once('exit',()=>finish('Script runtime exited'));
 })}finally{running=false}
}
