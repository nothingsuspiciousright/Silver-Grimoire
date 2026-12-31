import {randomUUID,createHash} from 'node:crypto';
import {LibraryError} from './library-store.js';

const validId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const fail=(message,status=400)=>{throw new LibraryError(message,status)};
const terminalLimit=32;
const digest=text=>createHash('sha256').update(text).digest('hex');

// Ordinary generation binds this controller to its response socket; impersonate retains its recoverable draft.
// Retain only small, non-secret receipts; the narrative store / Vault own text.
export function createGenerationJobs(){
 let active=null;
 const latest=new Map(),recent=new Map(),cancelledBeforeStart=new Map(),restoring=new Set();
 const trim=map=>{while(map.size>terminalLimit)map.delete(map.keys().next().value)};
 const view=job=>job?{...job.receipt}:null;
 function start(body){
  const id=body.jobId??randomUUID().replaceAll('-','');
  if(!validId(id)||!validId(body.story)||!Number.isSafeInteger(body.revision)||body.revision<0||!['opening','send','reply','regenerate','continue','impersonate'].includes(body.mode))fail('Invalid generation job');
  if(cancelledBeforeStart.has(body.story+':'+id))fail('Generation stopped',409);
  if(active)fail('A generation is already running',409);
  if(restoring.has(body.story))fail('Recovery is restoring this story',409);
  if(recent.has(id))fail('Generation job already used',409);
  const controller=new AbortController();
  const receipt={id,story:body.story,revision:body.revision,mode:body.mode,state:'running',...(body.mode!=='impersonate'?{direct:true}:{}),
   ...(body.mode==='send'&&typeof body.draft==='string'&&Number.isSafeInteger(body.draftAt)?{draftAt:body.draftAt,draftHash:digest(body.draft)}:{})};
  const job={receipt,controller};
  active=job;latest.set(body.story,id);recent.set(id,job);
  while(recent.size>terminalLimit){const old=recent.keys().next().value,story=recent.get(old).receipt.story;recent.delete(old);if(latest.get(story)===old)latest.delete(story)}
  return job;
 }
 function finish(job,state,details={}){
  if(active!==job)return;
  Object.assign(job.receipt,details,{state});
  active=null;recent.set(job.receipt.id,{receipt:job.receipt});
 }
 function status(story,id=null){
  if(!validId(story)||id!==null&&!validId(id))fail('Invalid generation job');
  const job=recent.get(id??latest.get(story));
  return job?.receipt.story===story?view(job):null;
 }
 function stop(story,id){
  if(!validId(story)||!validId(id))fail('Invalid generation job');
  const job=recent.get(id);
  if(job?.receipt.story===story){
   if(job===active&&job.receipt.state==='running'){
    job.receipt.state='stopping';job.controller.abort(new Error('Generation stopped'));
   }
   return view(job);
  }
  // Stop can race the request body upload. A unique client ID must never
  // start a paid generation after its explicit Stop was acknowledged.
  cancelledBeforeStart.set(story+':'+id,true);trim(cancelledBeforeStart);
  return {id,story,state:'stopped-before-start'};
 }
 // Synchronous reservation: restore and generation cannot both pass an
 // asynchronous check before acquiring ownership of the same story.
 function reserveRestore(story){
  if(!validId(story))fail('Invalid story ID');
  if(active?.receipt.story===story||restoring.has(story))fail('Генерация или восстановление уже выполняется для этой истории.',409);
  restoring.add(story);return ()=>restoring.delete(story);
 }
 return {start,finish,status,stop,reserveRestore,hasActive:()=>!!active,hasActiveStory:story=>active?.receipt.story===story||restoring.has(story)};
}
