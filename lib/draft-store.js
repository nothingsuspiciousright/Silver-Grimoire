import {mkdir,readFile,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {LibraryError} from './library-store.js';
const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const cleanModel=v=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,160):'';
function validatedImpersonate(v){const model=cleanModel(v?.model);return validId(v?.id)&&model?{id:v.id,model,edited:v.edited===true}:null}
function validate(v){if(!v||typeof v.text!=='string'||Buffer.byteLength(v.text)>1024*1024||!['user','assistant'].includes(v.role)||!Number.isSafeInteger(v.updatedAt)||v.updatedAt<1)throw new LibraryError('Invalid or too large draft',422);const origin=v.role==='user'&&v.text.trim()?validatedImpersonate(v.impersonate):null;return {text:v.text,role:v.role,updatedAt:v.updatedAt,...(origin?{impersonate:origin}:{})}}
export function createDraftStore(root){
 const dir=join(root,'drafts'),queues=new Map();
 function path(id){if(!validId(id))throw new LibraryError('Invalid draft ID',404);return join(dir,id+'.json')}
 async function read(id){try{return validate(JSON.parse(await readFile(path(id),'utf8')))}catch(e){if(e.code==='ENOENT')return null;throw e}}
 async function write(id,value,ensureStory=null){
  const dest=path(id),record=validate({...value,impersonate:null});
  const previous=queues.get(id)??Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
   if(ensureStory)await ensureStory();
   const old=await read(id);if(old&&old.updatedAt>=record.updatedAt)return old;
   // Browser input can retain a server-created origin, never manufacture or
   // change the model. Clearing/replacing the draft or switching role drops it.
   if(old?.impersonate&&value.impersonate?.id===old.impersonate.id&&record.role==='user'&&record.text.trim())record.impersonate={...old.impersonate,edited:old.impersonate.edited||old.text!==record.text};
   await mkdir(dir,{recursive:true,mode:0o700});const tmp=dest+'.'+randomUUID()+'.tmp';
   try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(record));await h.sync()}finally{await h.close()}await rename(tmp,dest)}finally{await rm(tmp,{force:true})}
   return record;
  });
  queues.set(id,task);try{return await task}finally{if(queues.get(id)===task)queues.delete(id)}
 }
 // Compare-and-swap for one-off player reply suggestions. Never overwrite
 // a newer draft, including edits from another tab, or a stale history.
 const matches=(old,expected)=>expected&&typeof expected.text==='string'&&['user','assistant'].includes(expected.role)&&Number.isSafeInteger(expected.updatedAt)&&expected.updatedAt>=0&&
  (old?old.updatedAt===expected.updatedAt&&old.text===expected.text&&old.role===expected.role:expected.updatedAt===0&&expected.text==='');
 async function assertCurrent(id,expected){if(!matches(await read(id),expected))throw new LibraryError('Черновик изменился. Имперсонейт не запущен или не сохранён.',409);}
 async function replaceIfCurrent(id,expected,text,ensureStory,sourceModel=null){
  const dest=path(id),previous=queues.get(id)??Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
   await assertCurrent(id,expected);
   if(ensureStory)await ensureStory();
   const model=cleanModel(sourceModel);const record=validate({text,role:'user',updatedAt:Math.max(Date.now(),expected.updatedAt+1),...(model?{impersonate:{id:randomUUID().replaceAll('-',''),model,edited:false}}:{})});
   await mkdir(dir,{recursive:true,mode:0o700});const tmp=dest+'.'+randomUUID()+'.tmp';
   try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(record));await h.sync()}finally{await h.close()}if(ensureStory)await ensureStory();await rename(tmp,dest)}finally{await rm(tmp,{force:true})}
   return record;
  });
  queues.set(id,task);try{return await task}finally{if(queues.get(id)===task)queues.delete(id)}
 }
 async function impersonationProvenance(id,at,text,originId){
  if(!validId(originId)||!Number.isSafeInteger(at)||typeof text!=='string')return null;
  try{const row=await read(id);return row?.role==='user'&&row.updatedAt===at&&row.text===text&&row.impersonate?.id===originId?{model:row.impersonate.model,edited:row.impersonate.edited}:null;}catch{return null;}
 }
 // Serialize the last durable draft check with writes. Failure to read a
 // draft is not permission to delete it or its chat.
 async function discardEmpty(id,work){
  const dest=path(id),previous=queues.get(id)??Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
   const record=await read(id);if(record?.text.trim())return {discarded:false};
   const result=await work();if(result.discarded)await rm(dest,{force:true}).catch(()=>{});
   return result;
  });
  queues.set(id,task);try{return await task}finally{if(queues.get(id)===task)queues.delete(id)}
 }
 return {read,write,discardEmpty,assertCurrent,replaceIfCurrent,impersonationProvenance};
}
