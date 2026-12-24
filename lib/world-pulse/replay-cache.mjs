// Disposable private cache of the deterministic plain-journal replay.
// Source messages are authoritative. No reviewed checkpoints are cached.
// A cache miss or corruption always falls back to the original full replay.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {serialize,deserialize} from 'node:v8';

const STRIDE=32,MIN_ROWS=128,MAX_BYTES=8*1024*1024;
// Invalidate automatically when the replay implementation or evidence
// validation changes, including after an application update.
const version=(()=>{
 const h=createHash('sha256');
 for(const file of ['anima.mjs','fork-lineage.mjs','aeterna.mjs','core.mjs','replay-cache.mjs','../source-selection.js','../temporal-clock.js','../narrative-calendar.js','../memory-layers.js','../audit-source-packet.js','../../public/recap-notes.js'])h.update(readFileSync(new URL(file,import.meta.url)));
 return h.digest('hex');
})();
const hash=buf=>createHash('sha256').update(buf).digest('hex');
function prefix(chat,at){
 const h=createHash('sha256');
 for(let i=0;i<at;i++){
  const m=chat[i];
  // extract() and verifyEvidence() depend on the selected text, flags and
  // swipe validity. Excluded messages are already normalized by the adapter.
  h.update(JSON.stringify([m?1:0,!!m?.is_user,!!m?.is_system,!!m?.is_hidden,m?.extra?.type??null,m?.extra?.excludeFromContext===true,m?.extra?.exclude_from_context===true,
   m?.mes??null,m?.swipe_id??null,m?.worldPulseSwipeMismatch===true,
   Array.isArray(m?.swipes),Array.isArray(m?.swipes)?m.swipes[m.swipe_id??0]===m.mes:null,
   m?._memoryRef?.id??null,m?._memoryRef?.hash??null])).update('\n');
 }
 return h.digest('hex');
}
const validState=s=>!!s&&typeof s.branch==='string'&&s.branches instanceof Map&&s.forks instanceof Map&&s.branches.has(s.branch)&&Array.isArray(s.history)&&Array.isArray(s.errors)&&Array.isArray(s.acceptedCheckpoints)&&s.acceptedCheckpoints.length===0&&Array.isArray(s.rejectedAcks)&&Array.isArray(s.ignoredBranches)&&Number.isSafeInteger(s.applied)&&Number.isSafeInteger(s.recoveredBlocks)&&[...s.branches.values()].every(b=>b.rows instanceof Map&&b.reviews instanceof Map&&b.inherited instanceof Set);
export function createAnimaReplayCache(storage){
 if(typeof storage?.root!=='string'||!storage.root||typeof storage.story!=='string'||!/^[a-f0-9]{32}$/.test(storage.story))return null;
 const dir=join(storage.root,'anima-replay-cache'),path=join(dir,storage.story+'.json');
 const stats={status:'miss',reusedRows:0,replayedRows:0,written:false};
 const boundary=n=>n>=MIN_ROWS?Math.floor(n/STRIDE)*STRIDE:0;
 function load(chat,limit){
  stats.replayedRows=limit;
  if(limit<MIN_ROWS){stats.status='short';return null}
  try{
   if(statSync(path).size>MAX_BYTES)throw Error('cache size');
   const item=JSON.parse(readFileSync(path,'utf8'));
   if(item.version!==version||!Number.isSafeInteger(item.at)||item.at<MIN_ROWS||item.at>limit||item.at%STRIDE||item.prefix!==prefix(chat,item.at)){stats.status='invalidated';return null}
   if(typeof item.data!=='string'||typeof item.checksum!=='string')throw Error('cache envelope');
   const buf=Buffer.from(item.data,'base64');
   if(hash(buf)!==item.checksum)throw Error('cache checksum');
   const state=deserialize(buf);
   if(!validState(state))throw Error('cache state');
   stats.status='hit';stats.reusedRows=item.at;stats.replayedRows=limit-item.at;
   return {at:item.at,state};
  }catch(e){stats.status=e.code==='ENOENT'?'miss':'invalidated';return null}
 }
 function save(chat,at,state){
  let tmp;
  try{
   if(!validState(state))return;
   const buf=serialize(state);
   if(buf.length>MAX_BYTES*.7)return;
   const body=JSON.stringify({version,at,prefix:prefix(chat,at),checksum:hash(buf),data:buf.toString('base64')});
   if(Buffer.byteLength(body)>MAX_BYTES)return;
   mkdirSync(dir,{recursive:true,mode:0o700});tmp=path+'.'+randomUUID()+'.tmp';
   writeFileSync(tmp,body,{mode:0o600,flag:'wx'});renameSync(tmp,path);stats.written=true;
  }catch{}finally{if(tmp)try{rmSync(tmp,{force:true})}catch{}}
 }
 return {load,save,boundary,stats};
}
