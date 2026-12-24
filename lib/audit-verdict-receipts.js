// Private bounded server-side receipts for already-paid, proof-resolved verdicts.
// Not provider responses, credentials, prompts or model input. One atomic
// receipt per story; never accept receipt contents from an HTTP caller.
import {mkdir,open,readFile,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {MAX_AUDIT_BATCH} from './astral-auditor.js';
const LIMIT=16*1024*1024;
const digest=s=>createHash('sha256').update(s).digest('hex');
const fail=(why,code=409)=>{throw new LibraryError(why,code)};
const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validId=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
function validate(v,story){
 if(v?.version!==1||v.story!==story||!Number.isInteger(v.revision)||!validHash(v.archive)||!Array.isArray(v.items)||!v.items.length||v.items.length>MAX_AUDIT_BATCH||v.items.some(i=>!validId(i?.id)||!validHash(i.fingerprint)||!['approve','quarantine','reject','covered'].includes(i.decision))||new Set(v.items.map(i=>i.id)).size!==v.items.length)fail('Stored audit receipt invalid; no verdict applied',422);
 return v;
}
export function createAuditVerdictReceipts(root){
 const dir=join(root,'audit-verdict-receipts');
 const path=story=>{if(!validId(story))fail('Invalid story ID',400);return join(dir,story+'.json')};
 async function read(story){
  const file=path(story);
  try{
   const info=await stat(file);if(info.size>LIMIT)fail('Stored audit receipt exceeds limit',422);
   const raw=await readFile(file,'utf8');if(Buffer.byteLength(raw)>LIMIT)fail('Stored audit receipt exceeds limit',422);
   let envelope;try{envelope=JSON.parse(raw)}catch{fail('Stored audit receipt damaged; no verdict applied',422)}
   const {receipt,checksum}=envelope??{};
   if(!validHash(checksum)||digest(JSON.stringify(receipt))!==checksum)fail('Stored audit receipt checksum mismatch; no verdict applied',422);
   return validate(receipt,story);
  }catch(e){if(e.code==='ENOENT')return null;throw e}
 }
 async function save(story,receipt){
  const file=path(story),value=validate(receipt,story),raw=JSON.stringify({receipt:value,checksum:digest(JSON.stringify(value))});
  if(Buffer.byteLength(raw)>LIMIT)fail('Audit receipt exceeds local storage limit; no verdict applied',422);
  await mkdir(dir,{recursive:true,mode:0o700});
  const tmp=file+'.'+randomUUID()+'.tmp';
  try{
   const h=await open(tmp,'wx',0o600);
   try{await h.writeFile(raw);await h.sync()}finally{await h.close()}
   await rename(tmp,file);
   const d=await open(dir,'r');try{await d.sync()}finally{await d.close()}
  }finally{await rm(tmp,{force:true})}
 }
 async function remove(story){await rm(path(story),{force:true})}
 return {read,save,remove,async status(story){
  try{const r=await read(story);return r?{available:true,count:r.items.length,revision:r.revision}:null}
  catch{return {available:false,damaged:true,count:0}}
 }};
}
