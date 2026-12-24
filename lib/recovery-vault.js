import {randomUUID} from 'node:crypto';
import {mkdir,readFile,readdir,open,rename,rm,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {LibraryError} from './library-store.js';
const idOK=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const modes=['opening','send','reply','regenerate','continue'];
const fail=(m,s=400)=>{throw new LibraryError(m,s)};
const limit=2000000;
export function recoverableInterruption(e,signal){
 return !e?.providerOutcome&&(signal?.aborted||e?.providerStreamInterrupted===true||e?.message==='Stream ended before completion'||e instanceof TypeError&&/terminated|socket|network|fetch failed/i.test(e.message));
}
export function createRecoveryVault(root,narrative,{interval=1000,onWarning=()=>{},reserveRestore=()=>()=>{}}={}){
 const dir=join(root,'recovery-vault'),active=new Map(),mutating=new Set();
 function path(id){if(!idOK(id))fail('Invalid recovery ID',404);return join(dir,id+'.json')}
 async function publish(record){
  await mkdir(dir,{recursive:true,mode:0o700});const dest=path(record.id),tmp=dest+'.'+randomUUID()+'.tmp';
  try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify(record));await h.sync()}finally{await h.close()}await rename(tmp,dest)}finally{await rm(tmp,{force:true})}
 }
 async function read(id){
  const dest=path(id);let r;try{const st=await lstat(dest);if(!st.isFile()||st.size>16*1024*1024)fail('Invalid recovery record',422);r=JSON.parse(await readFile(dest,'utf8'))}catch(e){if(e.code==='ENOENT')fail('Recovery entry not found',404);throw e}
  if(r.schema!==1||r.id!==id||!idOK(r.story)||!Number.isSafeInteger(r.revision)||r.revision<0||!modes.includes(r.mode)||typeof r.text!=='string'||r.text.length>limit||typeof r.draft!=='string'||!['streaming','interrupted','copy-only'].includes(r.status))fail('Invalid recovery record',422);
  return r;
 }
 function begin({story,revision,mode,draft='',model='',title='',message,warning=()=>{}}){
  if(!idOK(story)||!Number.isSafeInteger(revision)||revision<0||!modes.includes(mode)||typeof draft!=='string')fail('Invalid recovery session');
  const record={schema:1,id:randomUUID().replaceAll('-',''),story,revision,mode,...(message!==undefined?{message}:{}),draft:mode==='send'?draft:'',model:String(model).slice(0,200),title:String(title).slice(0,200),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),status:'streaming',text:''};
  let timer=null,pending=null,dirty=false,ended=false,warned=false,started=false;
  active.set(record.id,record);
  const warn=()=>{if(!warned){warned=true;try{onWarning()}catch{}try{warning()}catch{}}};
  function checkpoint(){
   if(!dirty||pending||!record.text.trim())return pending??Promise.resolve();
   dirty=false;const snapshot={...record};
   pending=publish(snapshot).catch(()=>{dirty=true;warn()}).finally(()=>{pending=null;if(dirty&&!ended)schedule()});return pending;
  }
  function schedule(){if(!timer&&!pending&&!ended){timer=setTimeout(()=>{timer=null;void checkpoint()},interval);timer.unref?.()}}
  async function end(status,committed=false,reason){
   ended=true;clearTimeout(timer);timer=null;
   try{if(pending)await pending;if(committed){await rm(path(record.id),{force:true});return}
    if(record.text.trim()){record.status=status;if(status==='copy-only')record.copyOnlyReason=['provider-block','historical-target'].includes(reason)?reason:'nonrecoverable';record.updatedAt=new Date().toISOString();await publish({...record})}
   }catch{warn()}finally{active.delete(record.id)}
  }
  return {id:record.id,append(text){if(ended||typeof text!=='string'||!text)return;record.text+=text.slice(0,Math.max(0,limit-record.text.length));record.updatedAt=new Date().toISOString();dirty=true;if(!started&&record.text.trim()){started=true;void checkpoint()}else schedule()},finish:(status,reason)=>end(status,false,reason),committed:()=>end('interrupted',true)};
 }
 async function view(r){
  const running=active.has(r.id);let snap=null,applied=false;
  try{applied=await narrative.recoveryApplied(r.story,r.revision,r.id);if(!applied)snap=await narrative.snapshot(r.story)}catch(e){if(e.status!==404)throw e}
  if(applied&&!running){await rm(path(r.id),{force:true}).catch(()=>{});return null}
  const matches=!running&&!mutating.has(r.id)&&r.message===undefined&&!!snap&&!snap.trashed&&snap.revision===r.revision&&!!r.text.trim();
  return {id:r.id,story:r.story,title:snap?.title??r.title,revision:r.revision,mode:r.mode,model:r.model,createdAt:r.createdAt,updatedAt:r.updatedAt,chars:r.text.length,status:running?'streaming':r.status==='streaming'?'interrupted':r.status,canRestore:matches&&r.status!=='copy-only',canRestoreLegacy:matches&&r.status==='copy-only'&&r.copyOnlyReason===undefined};
 }
 async function list(story=null){
  if(story!==null&&!idOK(story))fail('Invalid story ID');
  const names=await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e});const entries=[];let warnings=0;
  for(const name of names){if(!/^[a-f0-9]{32}\.json$/.test(name))continue;try{const r=await read(name.slice(0,-5));if(story&&r.story!==story)continue;const v=await view(r);if(v&&v.chars)entries.push(v)}catch(e){if(e.status!==404)warnings++}}
  entries.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));return {entries,warnings};
 }
 async function get(id){const r=await read(id),v=await view(r);if(!v)fail('Already saved in history',409);return {...v,text:r.text,draft:r.draft}}
 async function discard(id){
  path(id);if(active.has(id)||mutating.has(id))fail('Recovery is busy',409);
  mutating.add(id);try{await rm(path(id),{force:true});return {ok:true}}finally{mutating.delete(id)}
 }
 async function restore(id,{text,revision,restoreLegacyCopyOnly=false}={}){
  path(id);if(active.has(id)||mutating.has(id))fail('Recovery is busy',409);
  mutating.add(id);let release;try{
   const r=await read(id);
   release=reserveRestore(r.story);
   if(r.message!==undefined||r.status==='copy-only'&&!(restoreLegacyCopyOnly===true&&r.copyOnlyReason===undefined&&text===undefined))fail('This fragment is available for copying only',409);
   if(await narrative.recoveryApplied(r.story,r.revision,id))fail('Already saved in history',409);
   const snap=await narrative.snapshot(r.story);
   if(snap.trashed||snap.revision!==r.revision||revision!==r.revision)fail('История изменилась; скопируй фрагмент вместо автоматического восстановления',409);
   const value=text===undefined?r.text:text;
   if(typeof value!=='string'||!value.trim()||value.length>limit)fail('Invalid recovery text',422);
   const saved=await narrative.restoreRecovery(r.story,{revision:r.revision,mode:r.mode,draft:r.draft,text:value,recoveryId:id});
   await rm(path(id),{force:true}).catch(()=>{});return saved;
  }finally{release?.();mutating.delete(id)}
 }
 return {begin,list,get,discard,restore,hasActiveStory:id=>[...active.values()].some(x=>x.story===id)};
}
