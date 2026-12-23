// Transient, one-use dialog tickets. Never save a script or answer to disk.
import {randomUUID} from 'node:crypto';
export function createScriptDialogs(){
 const tickets=new Map();
 function open(dialog,emit,signal){
  if(signal?.aborted)return Promise.reject(Error('Script cancelled'));
  if(tickets.size>=4)return Promise.reject(Error('Dialog limit'));
  const id=randomUUID();
  return new Promise((resolve,reject)=>{
   let timer;
   const finish=(error,value)=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);tickets.delete(id);if(error)reject(error);else resolve(value)};
   const cancel=()=>finish(Error('Script cancelled'));
   tickets.set(id,{finish,dialog});
   timer=setTimeout(()=>finish(Error('Script dialog expired')),120000);
   signal?.addEventListener('abort',cancel,{once:true});
   try{emit({type:'dialog',id,dialog})}catch(e){finish(e)}
  });
 }
 function respond(id,value,cancelled=false){
  const t=tickets.get(id);if(!t)return false;
  if(cancelled){t.finish(null,{cancelled:true,value:''});return true}
  const d=t.dialog;
  if(typeof value!=='string'||value.length>16384)return false;
  if(d.kind==='buttons'&&!d.labels.includes(value))return false;
  t.finish(null,{cancelled:false,value});return true;
 }
 return {open,respond};
}
