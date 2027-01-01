import {carryEraseHistory,currentEraseStack,setEraseStack,eraseStep,eraseCounts,validatedErase} from './quick-erase-history.js';
import {createArchiveSearchCursor} from './archive-search-cursor.js';
import {createCatalogSummaryCache} from './catalog-summary-cache.js';
import {inspectRecaps} from './recap-diagnostics.js';
import {normalizeElasticState} from './elastic-memory.js';
import {observedStructure} from './response-integrity.js';
import {restartedRecapContinuation} from './recap-continuation.js';
import {validateVariables} from './variable-store.js';
import {createRevisionCache} from './revision-cache.js';
import {createMemoryLedger,memoryPreview,legacyMemoryPage,compilerMemoryView} from './infinite-ledger.js';
import {safeReferences} from '../public/provider-options.js';
import {restoreLegacyMemoryState} from './migration-memory.js';
import {projectLacunaQuestions,backfillLacunaQuestions} from './lacuna.js';
import {inspectNpcProfiles} from './npc-profiles.js';
import {namedTemporalSegments} from './psyche-marker-hints.js';
import {selectedEvidenceRow} from './source-selection.js';
import {repairArchivePsyche} from './psyche-ledger.js';
import {recapEnvelope} from './recap-envelope.js';
import {quarantineSources,planEvidenceExtractions,planNominaBackfill,newestEvidenceForReview,reconcileEvidenceReviews} from './evidence-core.js';
import {inheritStableMemory,volumeSignature,inheritedEvidenceChecks} from './stable-memory.js';
import {createChronicleSettings,effectiveChronicle,validateChronicleSettings} from './chronicle-settings.js';
import {importedAuthorNote,normalizeSettings} from './spectrum-core.js';
import {memoryState,memoryAction,memoryRowKind,inspectPsycheCatalog,tickChronicle,draftStatus,needsVolumeResize,planChronicle} from './memory-core.js';
import {readLiveState} from './memory-layers.js';
import {createHash,randomUUID} from 'node:crypto';
import {chatDate,headerChatDate,titleChatDate,isCustomChatTitle} from './chat-sorting.js';
import {createReadStream} from 'node:fs';
import {mkdir,open,readFile,readdir,rename,rm,stat} from 'node:fs/promises';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {realpath,lstat} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {LibraryError,MAX_BYTES,MAX_RECORD,MAX_ROWS} from './library-store.js';
const uuid=()=>randomUUID().replaceAll('-','');
const idOK=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const hashOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const text=(s,max=MAX_RECORD)=>{if(typeof s!=='string'||!s.trim()||Buffer.byteLength(s)>max)fail('Некорректный или слишком длинный текст');return s};
const versionName=n=>String(n).padStart(10,'0')+'.json';
async function publish(path,data){
 const temp=path+'.'+uuid()+'.tmp';
 try{const h=await open(temp,'wx',0o600);try{await h.writeFile(data);await h.sync()}finally{await h.close()}await rename(temp,path)}finally{await rm(temp,{force:true})}
}
// Generation provenance belongs to a variant, not to the message slot.
const variantExtraKeys=['model','reasoning','references','usage','finish_reason','audit_id','generation_mode','impersonate_edited','generation_identity','generation_preset','generation_connection_profile','memory_trace_ref','generation_ms','recovered_partial','api','time_to_first_token','reasoning_duration','reasoning_signature'];
export function swipeProvenance(current,incoming){
 const next={...current};
 for(const key of variantExtraKeys)delete next[key];
 if(incoming&&typeof incoming==='object')for(const key of variantExtraKeys)if(Object.hasOwn(incoming,key))next[key]=key==='references'?safeReferences(incoming[key]):incoming[key];
 return next;
}
export function createNarrative(root,library,identity=null){
 const dir=join(root,'stories'),objects=join(root,'objects'),queue=new Map(),materializing=new Map(),chronicleSettings=createChronicleSettings(root);
 const unstartedThisRun=new Map();
 let recentIndex=null,recentEpoch=0,recentLoaded=false,recentQueue=Promise.resolve();
 const recentPath=join(root,'recent-stories-cache.json');
 function recentSerial(fn){const job=recentQueue.then(fn);recentQueue=job.catch(()=>{});return job}
 async function clearRecentDisk(){await rm(recentPath,{force:true});}
 async function saveRecentDisk(){if(!recentIndex)return;try{const payload=JSON.stringify(recentIndex);await publish(recentPath,JSON.stringify({schema:1,payload,checksum:createHash('sha256').update(payload).digest('hex')}))}catch{await clearRecentDisk().catch(()=>{})}}
 async function loadRecentDisk(){if(recentLoaded)return;recentLoaded=true;try{const b=await readFile(recentPath,'utf8');if(b.length>65536)return;const d=JSON.parse(b);if(d.schema!==1||typeof d.payload!=='string'||createHash('sha256').update(d.payload).digest('hex')!==d.checksum)return;const v=JSON.parse(d.payload);if(v.warnings!==0||!Array.isArray(v.stories)||v.stories.length>20||new Set(v.stories.map(s=>s.id)).size!==v.stories.length||!v.stories.every(s=>idOK(s.id)&&typeof s.title==='string'&&typeof s.updatedAt==='string'))return;recentIndex=v}catch{}}
 async function recentMutation(write,after){return recentSerial(async()=>{await loadRecentDisk();await clearRecentDisk();try{const result=await write();after();await saveRecentDisk();return result}catch(e){invalidateRecent();throw e}})}
 async function invalidateRecentCache(){return recentSerial(async()=>{recentLoaded=true;invalidateRecent();await clearRecentDisk()})}
 function invalidateRecent(){recentEpoch++;recentIndex=null}
 function updateRecent(s){
  recentEpoch++;
  if(!recentIndex)return;
  const previous=recentIndex.stories,had=previous.some(x=>x.id===s.id);
  if(s.trashed){if(had)recentIndex=null;return}
  const item={id:s.id,title:s.title,updatedAt:s.updatedAt};
  const compare=(a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id);
  if(had&&previous.length===20&&compare(item,previous.at(-1))>0){recentIndex=null;return}
  recentIndex={...recentIndex,stories:[...previous.filter(x=>x.id!==s.id),item].sort(compare).slice(0,20)};
 }
 async function recentStories(){return recentSerial(async()=>{
  await loadRecentDisk();
  if(recentIndex)return structuredClone(recentIndex);
  const epoch=recentEpoch,data=await list(),value={stories:data.stories.slice(0,20).map(s=>({id:s.id,title:s.title,updatedAt:s.updatedAt})),warnings:data.warnings};
  if(epoch===recentEpoch&&!data.warnings){recentIndex=value;await saveRecentDisk()}
  return structuredClone(value);
 })}
 const revisions=createRevisionCache({maxWeight:8*1024*1024,maxEntries:4}),ledger=createMemoryLedger({put:object,read:raw});
 const catalogPath=join(root,'migration-lazy.json');let catalog=null;
 async function legacyLazyCatalog(){if(catalog)return catalog;try{const v=JSON.parse(await readFile(catalogPath,'utf8'));if(v.schema!==1||!Array.isArray(v.stories)||v.stories.length>20000)throw Error('Invalid lazy catalog');const map=new Map();for(const x of v.stories){if(!idOK(x.id)||!hashOK(x.sha256)||map.has(x.id)||!Number.isSafeInteger(x.messages)||x.messages<1||x.messages>MAX_ROWS||typeof x.path!=='string'||!x.path.startsWith('chats/')||x.path.split('/').some(s=>!s||s==='.'||s==='..'||/[\\:\x00-\x1f]/.test(s)))throw Error('Invalid lazy story');map.set(x.id,x)}catalog=map;return map}catch(e){if(e.code==='ENOENT')return new Map();throw e}}
 // Bulk ZIP imports publish one small descriptor per verified original. Opening
 // a chat uses the existing lazy materializer; no million-row expansion at import.
 const archiveDir=join(root,'archive-stories');let archiveCatalog=null;
 async function importedCatalog(){
  if(!archiveCatalog)archiveCatalog=(async()=>{const map=new Map();let names;try{names=await readdir(archiveDir)}catch(e){if(e.code==='ENOENT')return map;throw e}
   for(const name of names.filter(n=>/^[a-f0-9]{32}\.json$/.test(n))){const x=JSON.parse(await readFile(join(archiveDir,name),'utf8'));if(x.id+'.json'!==name||!hashOK(x.sha256)||!Number.isSafeInteger(x.bytes)||x.bytes<1||x.bytes>MAX_BYTES||!Number.isSafeInteger(x.messages)||x.messages<1||x.messages>MAX_ROWS||typeof x.title!=='string'||!x.archiveSource)throw Error('Invalid imported archive descriptor');map.set(x.id,x)}return map
  })().catch(e=>{archiveCatalog=null;throw e});
  return archiveCatalog;
 }
 async function lazyCatalog(){return new Map([...(await legacyLazyCatalog()),...(await importedCatalog())])}
 async function archiveSourceHashes(){const out=new Set();for(const x of (await lazyCatalog()).values())out.add(x.sha256);for(const trash of [false,true])for(const x of (await list({trash})).stories)if(x.source)out.add(x.source);return out}
 async function registerArchiveStory(meta,title,binding){
  const map=await importedCatalog(),id=createHash('sha256').update('archive-story:'+meta.id).digest('hex').slice(0,32);
  if(map.has(id))return lazySummary(map.get(id));
  const x={id,archiveSource:true,sha256:meta.id,bytes:meta.bytes,messages:meta.messages,title:text(title,800).slice(0,200),updatedAt:meta.importedAt,createdAt:meta.createdAt??null,binding:await identity.binding(binding)};
  await mkdir(archiveDir,{recursive:true});await recentMutation(()=>publish(join(archiveDir,id+'.json'),JSON.stringify(x)),()=>{map.set(id,x);updateRecent(lazySummary(x))});return lazySummary(x);
 }
 async function lazyPath(x){
  if(x.archiveSource)return (await library.source(x.sha256)).path;
  const archive=await realpath(join(root,'migration-sources')),p=resolve(archive,...x.path.split('/')),r=relative(archive,p);
  if(!r||isAbsolute(r)||r==='..'||r.startsWith('../')||r.startsWith('..\\')||relative(p,await realpath(p)))fail('Архивный путь изменился',409);
  return p;
 }
 const lazySummary=x=>({id:x.id,title:x.title,revision:null,messages:x.messages,bytes:x.bytes,updatedAt:x.updatedAt,createdAt:x.createdAt??null,customTitle:x.customTitle??isCustomChatTitle(x.title),source:x.archiveSource?x.sha256:null,parent:null,identity:x.binding,spectrum:x.spectrum??null,assistant:false,lazy:true,undo:0,redo:0});
 async function init(){await mkdir(dir,{recursive:true});await mkdir(objects,{recursive:true})}
 async function object(raw){
  const b=Buffer.from(raw);if(b.length>MAX_RECORD)fail('Запись превышает лимит 16 MiB',413);
  const hash=createHash('sha256').update(b).digest('hex'),path=join(objects,hash+'.json');
  try{const old=await readFile(path);if(!old.equals(b))throw Error('Object checksum mismatch')}catch(e){if(e.code!=='ENOENT')throw e;await publish(path,b)}
  return {hash,bytes:b.length+1};
 }
 async function raw(ref,{signal}={}){
  signal?.throwIfAborted();
  if(!ref||!hashOK(ref.hash))throw Error('Invalid object reference');
  const b=await readFile(join(objects,ref.hash+'.json'),signal?{signal}:undefined);signal?.throwIfAborted();
  if(b.length+1!==ref.bytes||createHash('sha256').update(b).digest('hex')!==ref.hash)throw Error('Object checksum mismatch');
  return b.toString('utf8');
 }
 // Bounded ordered prefetch: no persistent row cache, no skipped checksum verification.
 // A large record occupies its own batch. Settled results preserve failure order,
 // and a consumer that stops early never leaves rejected reads unhandled.
 async function* orderedRaw(refs,{signal}={}){
  const maxRows=8,maxBytes=1024*1024;
  for(let at=0;at<refs.length;){
   signal?.throwIfAborted();
   let end=at,bytes=0;
   while(end<refs.length&&end-at<maxRows){
    const n=refs[end]?.bytes;
    if(!Number.isSafeInteger(n)||n<1||n>MAX_RECORD+1)throw Error('Invalid object reference size');
    if(end>at&&bytes+n>maxBytes)break;
    bytes+=n;end++;
   }
   const batch=await Promise.allSettled(refs.slice(at,end).map(ref=>raw(ref,{signal})));
   for(let i=0;i<batch.length;i++){
    signal?.throwIfAborted();
    const item=batch[i];if(item.status==='rejected')throw item.reason;
    yield {ref:refs[at+i],raw:item.value};
   }
   at=end;
  }
 }
 function assertId(id){if(!idOK(id))fail('История не найдена',404)}
 async function revisionFile(id,revision){
  assertId(id);
  // A pinned revision already names the immutable file. Do not list and
  // sort thousands of neighboring revisions on every memory/history read.
  if(revision!==undefined){const name=versionName(revision);if(!/^\d{10}\.json$/.test(name))fail('Версия не найдена',404);return name}
  let names;try{names=await readdir(join(dir,id))}catch(e){if(e.code==='ENOENT')fail('История не найдена',404);throw e}
  let newest=null;for(const name of names)if(/^\d{10}\.json$/.test(name)&&(!newest||name>newest))newest=name;
  if(!newest)fail('История не найдена',404);return newest;
 }
 async function head(id,revision,{hydrate=false}={}){
  const name=await revisionFile(id,revision);
  let v;try{v=await revisions.get(join(dir,id,name))}catch(e){if(e.code==='ENOENT')fail(revision===undefined?'История не найдена':'Версия не найдена',404);throw e}
  if(![1,2].includes(v.schema)||v.id!==id||v.revision!==Number(name.slice(0,10))||!Array.isArray(v.rows))throw Error('Invalid revision');
  if(v.schema===2){if(!v.memoryLedger||!v.memoryPreview||Object.hasOwn(v,'memory'))throw Error('Invalid ledger revision');v.memory=hydrate?await ledger.load(v.memoryLedger):v.memoryPreview;}
  return v;
 }
 // Repair only the legacy fork receipt omission, using the immutable parent
 // revision and matching current evidence. Never infer extraction from facts.
 // No paid work and no changes to the parent. Persist on the next mutation.
 async function recoverForkReceipts(v,memory){
  if(!v.parent?.id||v.parent.id===v.id||!Number.isInteger(v.parent.revision)||!memory?.volumes?.length||memory.evidenceChecks?.length)return memory;
  try{
   const original=await head(v.parent.id,v.parent.revision,{hydrate:true});
   if(!original.memory)return memory;
   const checks=inheritedEvidenceChecks(original.memory,memory,v.rows);
   return checks.length?{...memory,evidenceChecks:checks}:memory;
  }catch{return memory}
 }
 // A revision is the atomic publication point: all referenced pages are durable first.
 let searchIndexObserver=null;
 function setSearchIndexObserver(fn){searchIndexObserver=typeof fn==='function'?fn:null}
 function notifySearchIndex(v,prior,skip=false){
  if(skip||!searchIndexObserver)return;
  // Use immutable row refs only; no raw reads or full-library walks.
  try{
   const blocks=[];
   for(let i=0;i<v.rows.length;i++){const a=v.rows[i],b=prior?.rows[i];if(a.id!==b?.id||a.hash!==b?.hash){const block=Math.floor(i/64);if(blocks.at(-1)!==block)blocks.push(block)}}
   if(prior&&prior.rows.length!==v.rows.length&&v.rows.length%64){const block=Math.floor((v.rows.length-1)/64);if(!blocks.includes(block))blocks.push(block)}
   searchIndexObserver({id:v.id,revision:v.revision,messages:v.rows.length,trashed:v.trashed===true},blocks);
  }catch{/* derived index must never invalidate a published revision */}
 }
 async function searchIndexStory(id){const v=await head(id);return {id:v.id,revision:v.revision,messages:v.rows.length,trashed:v.trashed===true}}
 async function publishRevision(v,prior=null,{skipIndex=false}={}){
  const disk={...v};delete disk.memoryLedger;delete disk.memoryPreview;
  if(v.memory){disk.schema=2;disk.memoryLedger=await ledger.save(v.memory);disk.memoryPreview=memoryPreview(v.memory);delete disk.memory;}else disk.schema=1;
  await recentMutation(()=>publish(join(dir,v.id,versionName(v.revision)),JSON.stringify(disk)),()=>updateRecent(v));
  notifySearchIndex(v,prior,skipIndex);
 }
 const summary=v=>({id:v.id,title:v.title,revision:v.revision,messages:v.rows.length,bytes:v.rows.reduce((n,r)=>n+r.bytes,v.header?.bytes||0),favorite:v.favorite===true,trashed:v.trashed===true,updatedAt:v.updatedAt,createdAt:v.createdAt??null,customTitle:v.customTitle??isCustomChatTitle(v.title),source:v.source,parent:v.parent,identity:v.identity??null,spectrum:v.spectrum??null,demoKey:v.demoKey??null,assistant:v.assistant===true,unstarted:v.unstarted===true,chronicleNotice:v.memory?.mode==='chronicle'&&v.memory?.draft&&!v.memory.draft.generationJob&&draftStatus(v.memory,v.rows)?.state==='draft'&&v.memory?.chronicleConfig?.autoPrepare?'draft-ready':null,chronicleDraftId:v.memory?.draft?.id??null,undo:v.undo.length,redo:v.redo.length});
 // Cache only detached list metadata, never message rows or hydrated memory.
 // Revision files are immutable; the latest filename is the cache key.
 const listSummaries=new Map(),diskSummaries=createCatalogSummaryCache(join(root,'story-list-cache.json'));
 async function listSummary(id){
  const name=await revisionFile(id);
  const cached=listSummaries.get(id);
  if(cached?.name===name){listSummaries.delete(id);listSummaries.set(id,cached);return structuredClone(cached.value)}
  const value=await diskSummaries.get(id,name,join(dir,id,name),async()=>summary(await head(id,Number(name.slice(0,10)))));
  listSummaries.delete(id);listSummaries.set(id,{name,value:structuredClone(value)});
  if(listSummaries.size>20000)listSummaries.delete(listSummaries.keys().next().value);
  return value;
 }
 async function list({trash=false,signal}={}){
  signal?.throwIfAborted();await init();const out=[];let warnings=0;const deferred=await lazyCatalog(),done=new Set();signal?.throwIfAborted();
  const ids=(await readdir(dir)).filter(idOK),present=new Set(ids);signal?.throwIfAborted();
  for(const id of listSummaries.keys())if(!present.has(id))listSummaries.delete(id);
  for(let i=0;i<ids.length;i+=8){
   signal?.throwIfAborted();const batch=ids.slice(i,i+8),results=await Promise.allSettled(batch.map(listSummary));signal?.throwIfAborted();
   for(let j=0;j<batch.length;j++){
    const id=batch[j],r=results[j];
    if(r.status==='fulfilled'){out.push(r.value);done.add(id)}
    else if(!deferred.has(id)||r.reason.status!==404){warnings++;done.add(id)}
   }
  }
  signal?.throwIfAborted();await diskSummaries.flush(present);signal?.throwIfAborted();
  for(const [id,x] of deferred)if(!done.has(id))out.push(lazySummary(x));
  return {stories:out.filter(s=>trash===null||!!s.trashed===trash).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id)),warnings};
 }
 // Revision zero is immutable. Resolve missing dates only for the requested
 // character's creation sort; cache successful legacy lookups, not chat bodies.
 const legacyDates=new Map();
 async function originalDate(path){
  const h=await open(path,'r');try{
   const b=Buffer.alloc(256*1024),{bytesRead}=await h.read(b,0,b.length,0);
   const lines=b.subarray(0,bytesRead).toString('utf8').replace(/^\uFEFF/,'').split(/\r?\n/);if(bytesRead===b.length)lines.pop();
   for(const line of lines.filter(x=>x.trim()).slice(0,2)){const row=JSON.parse(line);const date=Object.hasOwn(row,'mes')?chatDate(row.send_date):headerChatDate(row);if(date)return date;}
  }finally{await h.close()}
  return null;
 }
 async function creationDates(stories,signal){
  signal?.throwIfAborted();const deferred=stories.some(s=>s.lazy&&!s.createdAt)?await lazyCatalog():null;
  for(const s of stories){
   signal?.throwIfAborted();if(s.createdAt)continue;
   if(legacyDates.has(s.id)){s.createdAt=legacyDates.get(s.id);continue}
   let date=null,fallback=s.updatedAt,resolved=false;
   try{
    if(s.lazy){
     const x=deferred.get(s.id);if(x){fallback=x.updatedAt;resolved=true;try{date=await originalDate(await lazyPath(x))}catch{}date??=titleChatDate(x.title)}
    }else{
     const v=await head(s.id,0);fallback=v.updatedAt;resolved=true;date=chatDate(v.createdAt);
     // A clone/branch is a new chat, even when it shares an imported header.
     if(!date&&v.source&&!v.parent){if(v.header)try{date=headerChatDate(JSON.parse(await raw(v.header)))}catch{}if(!date&&v.rows[0])try{date=chatDate(JSON.parse(await raw(v.rows[0])).send_date)}catch{}date??=titleChatDate(v.title)}
    }
   }catch{/* damaged/missing initial revision: use the stored date as fallback */}
   signal?.throwIfAborted();s.createdAt=date??fallback;
   if(resolved){if(legacyDates.size>=20000)legacyDates.delete(legacyDates.keys().next().value);legacyDates.set(s.id,s.createdAt)}
  }
  return stories;
 }
 function check(v){
  if((!v.rows.length&&!v.allowEmpty)||v.rows.length>MAX_ROWS)fail('История должна содержать от 1 до 20 000 сообщений');
  if(v.rows.reduce((n,r)=>n+r.bytes,v.header?.bytes||0)>MAX_BYTES)fail('История превышает 64 MiB',413);
 }
 async function rowRef(row,rawLine,old){
  const ref=await object(rawLine??JSON.stringify(row));
  const variants=Array.isArray(row.swipes)?row.swipes:[];
  return carryEraseHistory({...ref,id:old?.id||uuid(),memoryKind:memoryRowKind(row),swipes:variants.map((s,i)=>typeof s==='string'?(old?.swipes[i]||uuid()):null)},old,row);
 }
 async function start({title,source=null,parent=null,header=null,rows,identityBinding=null,spectrumSettings=null,demoKey=null,assistant=false,memory=null,allowEmpty=false,unstarted=false,loreEffects=[],macroVariables={},migrationId=null,updatedAt=null,createdAt=null,migrationMemory=null}){
  const id=migrationId??uuid(),now=new Date().toISOString(),v={schema:1,id,title:text(title,800).trim().slice(0,200),source,parent,header,rows,identity:identityBinding,spectrum:spectrumSettings,demoKey,assistant,allowEmpty,unstarted:unstarted===true,loreEffects,macroVariables:validateVariables(macroVariables),...(memory?{memory}:{}),...(migrationMemory?{migrationMemory}:{}),revision:0,undo:[],redo:[],updatedAt:updatedAt??now,createdAt:createdAt??updatedAt??now,customTitle:isCustomChatTitle(title)};
  check(v);await mkdir(join(dir,id),{recursive:!!migrationId});await publishRevision(v,null,{skipIndex:!!migrationId});if(v.unstarted){if(unstartedThisRun.size>=5000)unstartedThisRun.delete(unstartedThisRun.keys().next().value);unstartedThisRun.set(id,false)}return summary(v);
 }
 function newRow(body){const role=body.role==='user'?'user':'assistant';return {name:typeof body.name==='string'&&body.name.trim()?body.name.trim().slice(0,200):role==='user'?'You':'Narrator',is_user:role==='user',is_system:false,send_date:new Date().toISOString(),mes:text(body.text)}}
 // The user-facing New Story / import / fork actions select this default.
 async function freshChronicle(){
  const initial=memoryState(null);
  return effectiveChronicle({...initial,mode:'chronicle',budget:20000,chronicleConfig:{...initial.chronicleConfig,autoPrepare:true},stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},chronicleAux:{profile:'@current',context:100000,maxOutput:8192,prompt:''}},await chronicleSettings.get());
 }
 async function create(body,demoKey=null,lazy=null){
  await init();
  if(body.source){
   await library.verify(body.source);const {meta,path}=await library.source(body.source);let header=null,headerNote=null,importedDate=meta.createdAt??null,legacySummary='';const rows=[];
   const lines=createInterface({input:createReadStream(path),crlfDelay:Infinity});
   for await(let line of lines){line=line.replace(/^\uFEFF/,'');if(!line.trim())continue;const row=JSON.parse(line);
    if(!rows.length&&!header&&!Object.hasOwn(row,'mes')){header=await object(line);importedDate=headerChatDate(row)??importedDate;headerNote=importedAuthorNote(row.chat_metadata??{});continue}
    if(!rows.length)importedDate??=chatDate(row.send_date);rows.push(await rowRef(row,line));if(lazy&&typeof row.extra?.memory==='string'&&row.extra.memory.trim())legacySummary=row.extra.memory;
   }
   let memory=null,migrationMemory=null;const read=async ref=>JSON.parse(await raw(ref));
   if(lazy&&legacySummary){try{memory=await memoryAction(null,{type:'summary-current-edit',text:legacySummary},rows,read)}catch{/* original JSONL retains unsupported summary */}}
   if(lazy?.memoryExport){
    try{
     const payload=await readLegacyExport(lazy);
     const restored=await restoreLegacyMemoryState({id:lazy.id,refs:rows,read,payload,initial:memory});
     memory=restored.memory;migrationMemory={...restored.report,state:'review',source:lazy.memoryExport.path};
    }catch{migrationMemory={state:'deferred',reason:'Legacy memory could not be verified or converted; original export retained',source:lazy.memoryExport.path}}
   }
   let spectrumSettings=lazy?.spectrum??null;
   if(headerNote&&!spectrumSettings?.note?.text&&!spectrumSettings?.note?.localOverride)spectrumSettings={...spectrumSettings,note:headerNote};
   return start({title:body.title||meta.displayTitle+' · рабочая копия',source:meta.id,header,rows,demoKey,createdAt:lazy?.createdAt??importedDate??titleChatDate(body.title??meta.title)??lazy?.updatedAt??meta.importedAt,spectrumSettings:body.assistant===true?null:spectrumSettings,assistant:body.assistant===true,identityBinding:body.assistant===true?null:body.binding&&identity?await identity.binding(body.binding):null,...(lazy?{migrationId:lazy.id,memory,migrationMemory,updatedAt:lazy.updatedAt}:body.roleplay===true&&!body.assistant&&!demoKey?{memory:await freshChronicle()}:{})});
  }
  if(body.assistant===true)return start({title:body.title||'Assistant',assistant:true,unstarted:!isCustomChatTitle(body.title||'Assistant'),rows:[await rowRef({...newRow({role:'assistant',name:'Assistant',text:'Assistant · Начни разговор.'}),extra:{assistant_welcome:true,excludeFromContext:true}})]});
  const identityBinding=body.binding&&identity?await identity.binding(body.binding):null;
  // Both card-bound and explicit free-form RP creation use the same memory profile.
  const memory=(identityBinding?.character||body.roleplay===true)&&!demoKey?await freshChronicle():null;
  if(body.empty===true){if(!identityBinding?.character)fail('Choose a character for an empty RP story');return start({title:body.title,identityBinding,rows:[],allowEmpty:true,unstarted:!demoKey&&!isCustomChatTitle(body.title),memory})}
  return start({title:body.title,identityBinding,rows:[await rowRef(newRow(body))],memory});
 }
 // A legacy memory descriptor must match the exact chat-relative path, not its title.
 async function readLegacyExport(entry){
  const x=entry.memoryExport,expected='Starlight Memory/'+entry.path.slice('chats/'.length,-'.jsonl'.length)+'.json';
  if(x.path!==expected||!hashOK(x.sha256)||!Number.isSafeInteger(x.bytes)||x.bytes<=0||x.bytes>16*1024*1024)fail('Invalid legacy memory descriptor');
  const archive=await realpath(join(root,'migration-sources')),p=resolve(archive,...expected.split('/')),r=relative(archive,p);
  if(!r||isAbsolute(r)||r==='..'||r.startsWith('../')||r.startsWith('..\\')||relative(p,await realpath(p)))fail('Legacy memory path changed',409);
  const st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.size!==x.bytes)fail('Legacy memory file changed',409);
  const data=await readFile(p);if(data.length!==x.bytes||createHash('sha256').update(data).digest('hex')!==x.sha256)fail('Legacy memory checksum mismatch',409);
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
 }
 // Catalog entries are produced only by a published migration, not from HTTP body.
 const searchHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
 const archiveSearchRows=createArchiveSearchCursor();
 const nativeSearchKey=refs=>searchHash(refs.map(r=>[r.id,r.hash]));
 function nativeSearchKeys(refs,block){const out=[];for(let i=0;i<refs.length;i+=block)out.push(nativeSearchKey(refs.slice(i,i+block)));return out}
 // One detached immutable revision per story scan, rather than cloning or
 // reparsing the entire revision for each 64-message shard on mobile.
 async function searchSnapshot(story,block=64){
  if(!Number.isSafeInteger(block)||block<1||block>256)fail('Invalid index block');
  if(story.lazy)return null;
  const {rows}=await head(story.id,story.revision),keys=nativeSearchKeys(rows,block);
  return {keys,prefixKey(begin,count){
   if(!Number.isSafeInteger(begin)||begin<0||begin%block||!Number.isSafeInteger(count)||count<1||count>block||begin+count>rows.length)return null;
   return nativeSearchKey(rows.slice(begin,begin+count));
  },async *rows(start=0,end=rows.length,signal){
   let index=Math.max(0,start);
   for await(const item of orderedRaw(rows.slice(index,Math.min(end,rows.length)),{signal})){
    yield {index:index++,row:JSON.parse(item.raw),refId:item.ref.id};
   }
  }};
 }
 async function searchIndexKeys(story,block=64){
  if(!Number.isSafeInteger(block)||block<1||block>256)fail('Invalid index block');
  const hash=searchHash;
  if(!story.lazy)return nativeSearchKeys((await head(story.id,story.revision)).rows,block);
  const x=(await lazyCatalog()).get(story.id);if(!x)fail('Архив не найден',404);
  const p=await lazyPath(x);
  const st=await lstat(p,{bigint:true});if(!st.isFile()||st.isSymbolicLink()||st.size!==BigInt(x.bytes))fail('Архивный файл изменился',409);
  const stamp=hash([x.path??x.sha256,...[st.dev,st.ino,st.size,st.mtimeNs,st.ctimeNs].map(String)]);
  return Array.from({length:Math.ceil(story.messages/block)},(_,i)=>hash([stamp,i,story.messages]));
 }
 async function* searchRows(story,signal,start=0){
  if(!story.lazy){const v=await head(story.id,story.revision);for(let i=Math.max(0,start);i<v.rows.length;i++){signal?.throwIfAborted();yield {index:i,row:JSON.parse(await raw(v.rows[i])),refId:v.rows[i].id}}return}
  const x=(await lazyCatalog()).get(story.id);if(!x)fail('Архив не найден',404);
  const p=await lazyPath(x);
  const st=await lstat(p,{bigint:true});if(!st.isFile()||st.isSymbolicLink()||st.size!==BigInt(x.bytes)||st.size>BigInt(MAX_BYTES))fail('Архивный файл изменился',409);
  yield* archiveSearchRows(p,st,start,signal);
 }
 // Preview only: materialized histories read their final verified object;
 // lazy archives read a bounded suffix, without importing or scanning the archive.
 async function lastChatRow(story){
  if(!story.messages)return null;
  if(!story.lazy){const v=await head(story.id,story.revision);return v.rows.length?JSON.parse(await raw(v.rows.at(-1))):null}
  const x=(await lazyCatalog()).get(story.id);if(!x)fail('Архив не найден',404);
  const p=await lazyPath(x);
  const st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.size!==x.bytes||st.size>MAX_BYTES)fail('Архивный файл изменился',409);
  const fd=await open(p,'r');
  try{
   const check=await fd.stat();if(check.size!==st.size||check.ino!==st.ino||check.dev!==st.dev)fail('Архивный файл изменился',409);
   const length=Math.min(st.size,1024*1024),start=st.size-length,buf=Buffer.alloc(length);let read=0;
   while(read<length){const part=await fd.read(buf,read,length-read,start+read);if(!part.bytesRead)fail('Архивный файл изменился',409);read+=part.bytesRead}
   const after=await fd.stat();if(after.size!==check.size||after.mtimeMs!==check.mtimeMs)fail('Архивный файл изменился',409);
   let end=length;while(end&&[9,10,13,32].includes(buf[end-1]))end--;
   if(!end)return null;
   const newline=buf.lastIndexOf(10,end-1);if(newline<0&&start>0)return null;
   const line=new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(newline+1,end));const row=JSON.parse(line);return typeof row.mes==='string'?row:null;
  }finally{await fd.close()}
 }
 // Diagnostic export is read-only and never parses or materializes an archive.
 async function openArchivedSource(id){
  assertId(id);const x=(await lazyCatalog()).get(id);if(!x)fail('Исходный архив не найден',404);
  const p=await lazyPath(x),st=await lstat(p);
  if(!st.isFile()||st.isSymbolicLink()||st.size!==x.bytes||st.size>MAX_BYTES)fail('Архивный файл изменился',409);
  const fd=await open(p,'r');
  try{const actual=await fd.stat();if(!actual.isFile()||actual.size!==st.size||actual.ino!==st.ino||actual.dev!==st.dev||actual.mtimeMs!==st.mtimeMs)fail('Архивный файл изменился',409);
   return {fd,bytes:actual.size};
  }catch(e){await fd.close();throw e}
 }
 // Scan only the selected archive, without returning any source text or
 // assuming later physical rows can safely be assigned original message IDs.
 async function inspectArchivedSource(id){
  const {fd}=await openArchivedSource(id),stream=fd.createReadStream(),lines=createInterface({input:stream,crlfDelay:Infinity});
  const issues=[];let physicalLine=0,valid=0,invalid=0,after=0,header=false,seen=false;
  try{for await(let line of lines){physicalLine++;line=line.replace(/^\uFEFF/,'');if(!line.trim())continue;
    let row,reason;try{row=JSON.parse(line)}catch{reason='Нарушен синтаксис JSON'}
    if(!reason){if(!seen&&!header&&row&&typeof row==='object'&&!Array.isArray(row)&&!Object.hasOwn(row,'mes')){header=true;seen=true;continue}
     if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.mes!=='string')reason='Отсутствует текст сообщения (mes)';}
    seen=true;if(reason){invalid++;if(issues.length<50)issues.push({line:physicalLine,reason});continue}
    valid++;if(invalid)after++;
   }return {physicalLines:physicalLine,validRows:valid,invalidRows:invalid,validAfterFirstError:after,issues};
  }finally{lines.close();stream.destroy();await fd.close()}
 }
 async function materialize(id){
  assertId(id);const existing=materializing.get(id);if(existing)return existing;
  const task=(async()=>{
   try{const s=await snapshot(id);if(!s.lazy)return s}catch(e){if(e.status!==404)throw e}
   const x=(await lazyCatalog()).get(id);if(!x)fail('История не найдена',404);
   const p=await lazyPath(x);
   const st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.size!==x.bytes)fail('Архивный файл изменился',409);
   const hash=createHash('sha256');for await(const b of createReadStream(p))hash.update(b);
   if(hash.digest('hex')!==x.sha256)fail('SHA-256 архивного файла не совпадает',409);
   const imported=x.archiveSource?{entry:await library.get(x.sha256)}:await library.importStream(createReadStream(p),x.title+'.jsonl');
   if(imported.entry.id!==x.sha256)fail('Архивный файл изменился при открытии',409);
   await create({source:imported.entry.id,title:x.title,binding:x.binding},null,x);
   return snapshot(id);
  })();
  materializing.set(id,task);try{return await task}finally{if(materializing.get(id)===task)materializing.delete(id)}
 }
 const impersonatedMeta=origin=>typeof origin?.model==='string'&&origin.model.trim()?{model:origin.model.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,160),generation_mode:'impersonate',impersonate_edited:origin.edited===true}:{};
 const generationPermission=Symbol('generation'),recoveryPermission=Symbol('recovery'),mergePermission=Symbol('merge'),draftPermission=Symbol('impersonate-draft');
 let regexProcessor=null;
 const ordinaryBatch=(cur,items)=>regexProcessor&&!cur.assistant?regexProcessor(cur.id,cur.revision,items):items.map(x=>x.value);
 const ordinary=async(cur,value,options)=>(await ordinaryBatch(cur,[{value,...options}]))[0];
 const regexMark='starlight_ordinary_regex_v1';
 // Protect every referenced memory row, including inactive volumes and evidence, and prefix digests.
 function regexProtected(cur){
  const ids=new Set(cur.rows.map(r=>r.id)),protectedIds=new Set();let prefix=0;
  const visit=(v,k)=>{if(!v||typeof v!=='object')return;if(typeof v.id==='string'&&ids.has(v.id))protectedIds.add(v.id);
   if((k==='coverage'||k==='sourceCoverage')&&Number.isInteger(v.end)&&v.end>=0)prefix=Math.max(prefix,v.end);
   for(const [key,value] of Object.entries(v)){if(typeof value==='string'&&ids.has(value))protectedIds.add(value);else if(value&&typeof value==='object')visit(value,key)}};
  visit(cur.memory,null);for(const r of cur.rows.slice(0,prefix))protectedIds.add(r.id);return protectedIds;
 }
 // A saved provider reply is a separate file. Never detach it on an automatic tick.
 async function frozenVolume(id,state){
  if(!needsVolumeResize(state))return false;
  try{
   const job=JSON.parse(await readFile(join(root,'chronicle-jobs',id+'.json'),'utf8'));
   return job.kind!=='epoch'&&job.draftId===state.draft.id;
  }catch(e){return e.code!=='ENOENT'}
 }
 async function mutate(id,body,permission){
  assertId(id);const prior=queue.get(id)||Promise.resolve();
  const task=prior.catch(()=>{}).then(async()=>{
   const cur=await head(id,undefined,{hydrate:true});
   if(cur.memory)cur.memory=await recoverForkReceipts(cur,cur.memory);
   if(body.revision!==cur.revision)fail('Версия изменилась. Откройте историю заново.',409);
   if(cur.trashed&&body.op!=='story-restore'&&permission!==mergePermission)fail('Чат находится в корзине. Сначала восстановите его.',409);
   const v={...cur,rows:[...cur.rows],revision:cur.revision+1,updatedAt:new Date().toISOString(),undo:[...cur.undo,cur.revision],redo:[]};delete v.recoveryId;
   // Only pristine, never-started chats can be discarded on navigation. A saved
   // edit or message (even if subsequently undone) makes the history durable.
   v.unstarted=false;
   // Runtime hint is valid only on the current linear history. Edits, swipes,
   // rewinds, settings changes and forks cannot advance its quiet streak.
   if(!(body.op==='memory'||body.op==='append'&&body.role==='user'))delete v.elasticState;
   const index=cur.rows.findIndex(r=>r.id===body.message);
   if(['story-favorite','story-trash','story-restore'].includes(body.op)){
    if(body.op==='story-favorite'){if(typeof body.favorite!=='boolean')fail('Invalid favorite flag');v.favorite=body.favorite}else v.trashed=body.op==='story-trash';
    v.updatedAt=cur.updatedAt;v.undo=cur.undo;v.redo=cur.redo;
    await publishRevision(v,cur);return summary(v);
   }
   if(body.op==='clone'||body.op==='branch'){
    if(body.op==='branch'&&index<0)fail('Сообщение не найдено',404);
    const rows=body.op==='branch'?cur.rows.slice(0,index+1):cur.rows;
    let memory=cur.assistant||!cur.memory?null:inheritStableMemory(effectiveChronicle(memoryState(cur.memory),await chronicleSettings.get()),rows,{clone:body.op==='clone'});
    // A user-created fork or copy is a fresh RP chat. Keep only the inherited,
    // source-verified records, but don't let a parent's disabled switch turn it off.
    // Leave the parent (and explicit alternative Palimpest mode) untouched.
    if(!cur.assistant&&body.roleplay===true){
     if(!memory)memory=await freshChronicle();
     else if(memory.mode==='off'||memory.memoryPaused===true)memory={...memory,mode:'chronicle',memoryPaused:false,evidencePausedForSummary:false,chronicleStatus:null};
    }
    const spectrumSettings=body.op==='branch'&&rows.length<cur.rows.length&&cur.spectrum?{...cur.spectrum,summary:''}:cur.spectrum??null;
    const copy=await start({title:body.title||cur.title+' · '+(body.op==='branch'?'ветка':'копия'),source:cur.source,header:cur.header,identityBinding:cur.identity??null,spectrumSettings,assistant:cur.assistant===true,rows,memory,allowEmpty:cur.allowEmpty===true,loreEffects:rows.length===cur.rows.length?cur.loreEffects??[]:[],macroVariables:rows.length===cur.rows.length?cur.macroVariables??{}:{},parent:{id,revision:cur.revision,message:body.op==='branch'?body.message:null}});
    if(unstartedThisRun.has(id))unstartedThisRun.set(id,true);return copy;
   }
   if(body.op==='undo'||body.op==='redo'){
    const target=cur[body.op].at(-1);if(target===undefined)fail('Нет версии для восстановления',409);
    const old=await head(id,target,{hydrate:true});v.rows=old.rows;v.header=old.header;v.title=old.title;v.customTitle=old.customTitle??isCustomChatTitle(old.title);v.identity=old.identity??null;v.spectrum=old.spectrum??null;v.memory=old.memory??null;v.loreEffects=old.loreEffects??[];v.macroVariables=old.macroVariables??{};v.firstIncludedMessageId=old.firstIncludedMessageId??null;
    v.undo=body.op==='undo'?cur.undo.slice(0,-1):[...cur.undo,cur.revision];v.redo=body.op==='undo'?[...cur.redo,cur.revision]:cur.redo.slice(0,-1);
   }else if(body.op==='memory'){if(cur.assistant)fail('Assistant has no RP memory',409);
    const shared=await chronicleSettings.get(),effective=backfillLacunaQuestions(await repairArchivePsyche(effectiveChronicle(memoryState(cur.memory),shared),cur.rows,async ref=>JSON.parse(await raw(ref)),recapEnvelope),cur.rows),a=body.action;
    if(a?.type==='evidence-import-offline-review'&&a.package?.story!==id)fail('Пакет относится к другой истории',409);
    if(a?.type==='chronicle-resize'){
     if(shared.revision!==a.settingsRevision||effective.mode!=='chronicle'||effective.chronicleHold)fail('Настройки Хроники изменились',409);
     v.memory=await tickChronicle(effective,cur.rows,async ref=>JSON.parse(await raw(ref)),{frozen:await frozenVolume(id,effective)});
    }else if(a?.type==='chronicle-scope'){
     if(!['local','shared'].includes(a.scope))fail('Invalid Chronicle settings scope');
     if(a.scope==='shared'&&!shared.settings)fail('Save shared settings first');
     if(a.scope==='local'){
      if(shared.settings)fail('Chronicle settings are shared; save the global profile instead',409);
      const c=validateChronicleSettings(a.settings);v.memory=await memoryAction({...effective,psycheEnabled:c.psycheEnabled,psycheMotifsEnabled:c.psycheMotifsEnabled,psycheResonanceEnabled:c.psycheResonanceEnabled,chronicleScope:'local',stableConfig:{...effective.stableConfig,living:c.livingEnabled===true,recallBudget:c.recallBudget,maxRecall:c.maxRecall},chronicleAux:{profile:c.profile,context:c.context,maxOutput:c.maxOutput,prompt:c.prompt,brailleVolumes:c.brailleVolumes===true,originalVolumes:c.originalVolumes===true}},{...c,type:'chronicle-dashboard',enabled:a.enabled},cur.rows,async ref=>JSON.parse(await raw(ref)));
     }else{v.memory=effectiveChronicle({...effective,chronicleScope:'shared',mode:a.enabled===true?'chronicle':'off',memoryPaused:a.enabled!==true,...(a.enabled===true?{evidencePausedForSummary:false}:{}),chronicleStatus:null},shared);}
    }else if(['shared-allocator','prevolume-notes'].includes(a?.type)&&effective.mode==='chronicle'){
     // Accept a stale client’s old boolean setting without disabling core memory.
     if(typeof a.enabled!=='boolean')fail('Некорректный переключатель памяти');
     v.memory=effective;
    }else v.memory=await memoryAction(effective,a,cur.rows,async ref=>JSON.parse(await raw(ref)));
   }
   else if(body.op==='variables'){if(cur.assistant)fail('Assistant has no RP variables',409);v.macroVariables=validateVariables(body.values);}
   else if(body.op==='spectrum'){
    v.spectrum=normalizeSettings(body.settings);
    if(body.settings?.note)v.spectrum.note.localOverride=true;
   }
   else if(body.op==='identity'){if(cur.assistant)fail('Assistant has no RP identity',409);if(!identity)fail('Identity unavailable');v.identity=await identity.binding(body.binding,cur.identity??{});}
   else if(body.op==='generated'&&permission===generationPermission||body.op==='recover-partial'){
    const {mode}=body,manual=body.op==='recover-partial',historical=body.message!==undefined;let {result,draft}=body;
    if(historical&&(manual||mode!=='continue'||index<0))fail('Invalid continuation target',409);
    const rawGenerated=result?.text;
    const observe=value=>{if(!manual&&permission===generationPermission&&typeof body.observeStored==='function'){try{body.observeStored(value,rawGenerated!==result.text)}catch{/* Diagnostic only. */}}};
    if((permission===generationPermission||permission===recoveryPermission)&&idOK(body.recoveryId))v.recoveryId=body.recoveryId;
    if(manual){
     if(!['opening','send','reply','regenerate','continue'].includes(mode))fail('Invalid recovery mode');
     result={text:text(body.text),model:null,reasoning:'',usage:null,finish:'interrupted'};
     if(mode==='send')draft=text(draft);
     v.loreEffects=[];
    }else result={...result,text:await ordinary(cur,result.text,{placement:2})};
     if(typeof result.reasoning==='string'&&result.reasoning)result.reasoning=await ordinary(cur,result.reasoning,{placement:6});
     if(mode==='send'&&!body.draftPrepared)draft=await ordinary(cur,draft,{placement:1});
    if(!manual&&!cur.assistant&&['send','opening','reply'].includes(mode)&&body.macroVariables!=null)v.macroVariables=validateVariables(body.macroVariables);
    if(!historical&&!manual&&!cur.assistant&&(body.firstIncludedMessageId===null||Number.isSafeInteger(body.firstIncludedMessageId)&&body.firstIncludedMessageId>=0&&body.firstIncludedMessageId<cur.rows.length))v.firstIncludedMessageId=body.firstIncludedMessageId;
    if(!historical&&!manual&&!cur.assistant&&['send','reply','opening'].includes(mode)){const elastic=normalizeElasticState(body.elasticState);if(elastic)v.elasticState=elastic;}
    if(!historical&&!manual&&!cur.assistant&&Array.isArray(body.loreEffects)){if(body.loreEffects.length>10000||JSON.stringify(body.loreEffects).length>3000000)fail('World Info timer limit',413);v.loreEffects=body.loreEffects;}
    const metadata={...(cur.assistant?{}:{[regexMark]:true}),model:result.model,reasoning:result.reasoning,references:safeReferences(result.references),usage:result.usage,finish_reason:result.finish,audit_id:result.auditId??null,generation_mode:manual?'manual-recovery':result.generationMode??mode,generation_preset:manual?null:result.generationPreset??null,generation_identity:manual?null:result.generationIdentity??null,...(!manual&&typeof result.generationConnectionProfile==='string'&&result.generationConnectionProfile?{generation_connection_profile:result.generationConnectionProfile}:{}),memory_trace_ref:manual?null:result.memoryTraceRef??null,recovered_partial:manual,generation_ms:Number.isFinite(result.generationMs)&&result.generationMs>=0?result.generationMs:null};
    const assistantName=cur.assistant?'Assistant':cur.identity?.character&&identity?(await identity.get(cur.identity.character)).name:'Narrator';
    const timing=!manual&&typeof result.genStarted==='string'&&typeof result.genFinished==='string'?{gen_started:result.genStarted,gen_finished:result.genFinished}:{};
    const generated={...newRow({role:'assistant',name:assistantName,text:result.text}),extra:metadata,...timing};
    if(['opening','reply','send'].includes(mode))observe(result.text);
    if(mode==='opening'){if(cur.assistant||cur.rows.length||!cur.identity?.character)fail('Opening requires an empty character story',409);v.rows.push(await rowRef(generated));}
    else if(mode==='reply'){if(await lastRole(cur)!=='user')fail('Last message must be a user message',409);v.rows.push(await rowRef(generated));}
    else if(mode==='send'){
     const persona=cur.identity?.persona&&identity?await identity.get(cur.identity.persona):null;
     const personaName=persona?.facets?.find(f=>f.id===cur.identity.facet)?.name||persona?.name||'You';
     v.rows.push(await rowRef({...newRow({role:'user',name:personaName,text:draft}),...(cur.assistant?{}:{extra:{[regexMark]:true,...(permission===generationPermission?impersonatedMeta(body.draftProvenance):{})}})}),await rowRef(generated));
    }else{
     const at=historical?index:cur.rows.length-1,old=cur.rows[at];if(!old)fail('No assistant reply to recover or continue',409);const row=JSON.parse(await raw(old));if(row.is_user||row.is_system||historical&&(row.extra?.assistant_welcome||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||row.extra?.type==='narrator'))fail('Target must be an assistant reply',409);
     const swipes=Array.isArray(row.swipes)?[...row.swipes]:[],info=Array.isArray(row.swipe_info)?[...row.swipe_info]:[];
     let selected=Number.isInteger(row.swipe_id)&&swipes[row.swipe_id]===row.mes?row.swipe_id:-1;
     while(info.length<swipes.length)info.push(null);if(info.length>swipes.length)info.length=swipes.length;
     if(selected<0){swipes.push(row.mes);info.push({send_date:row.send_date,extra:row.extra??{},gen_started:row.gen_started,gen_finished:row.gen_finished})}
     else if(!info[selected])info[selected]={send_date:row.send_date,extra:row.extra??{},gen_started:row.gen_started,gen_finished:row.gen_finished};
     if(mode==='continue')metadata.references=safeReferences([...(Array.isArray(row.extra?.references)?row.extra.references:[]),...metadata.references]);
     if(mode==='continue'&&!cur.assistant&&restartedRecapContinuation(row.mes,result.text))fail('Continue restarted the message inside an open recap; original unchanged. The generated fragment is available in Recovery Vault if enabled.',422);
     const next=mode==='continue'?text(row.mes+result.text):result.text;observe(next);
     swipes.push(next);info.push({send_date:generated.send_date,extra:metadata,...timing});
     row.mes=next;row.swipes=swipes;row.swipe_id=swipes.length-1;row.swipe_info=info;row.extra={...swipeProvenance(row.extra,metadata),...metadata};delete row.gen_started;delete row.gen_finished;Object.assign(row,timing);row.send_date=generated.send_date;
     v.rows[at]=await rowRef(row,undefined,old);
     if(historical)v.loreEffects=[];
    }
   }
   else if(body.op==='append'){const linked=body.role==='user'?cur.identity?.persona:cur.identity?.character;const item=linked&&identity?await identity.get(linked):null;const name=(body.role==='user'?item?.facets?.find(f=>f.id===cur.identity?.facet)?.name:null)||item?.name||body.name;v.rows.push(await rowRef({...newRow({...body,name,text:await ordinary(cur,text(body.text),{placement:body.role==='user'?1:2})}),...(cur.assistant?{}:{extra:{[regexMark]:true,...(body.role==='user'&&permission===draftPermission?impersonatedMeta(body.draftProvenance):{})}})}));}
   else if(body.op==='regex-reapply-recent'){
     if(cur.assistant||!regexProcessor)fail('Ordinary regex unavailable',409);
     const protectedIds=regexProtected(cur),pending=[];
     for(let i=Math.max(0,cur.rows.length-40);i<cur.rows.length;i++){
      const old=cur.rows[i];if(protectedIds.has(old.id))continue;
      const row=JSON.parse(await raw(old));if(row.is_system||row.extra?.[regexMark])continue;
      pending.push({i,old,row});
     }
     if(!pending.length)return {...summary(cur),regexReapply:{changed:0,processed:0}};
     const values=await ordinaryBatch(cur,pending.map(({row})=>({value:row.mes,placement:row.is_user?1:row.extra?.type==='narrator'?3:2})));
     let changed=0;
     for(let j=0;j<pending.length;j++){
      const {i,old,row}=pending[j],next=text(values[j]),previous=row.mes;row.mes=next;
      if(next!==previous)changed++;
      if(Array.isArray(row.swipes)&&Number.isInteger(row.swipe_id)&&row.swipes[row.swipe_id]===previous)row.swipes[row.swipe_id]=next;
      row.extra={...row.extra,[regexMark]:true};v.rows[i]=await rowRef(row,undefined,old);
     }
     v.loreEffects=[];check(v);
     await publishRevision(v,cur);
     return {...summary(v),regexReapply:{changed,processed:pending.length}};
    }
    else if(body.op==='rename-user-history'){
    if(cur.assistant)fail('Assistant has no RP persona',409);
    const from=typeof body.from==='string'?body.from.trim():'',to=typeof body.to==='string'?body.to.trim():'';
    if(!from||!to||from.length>200||to.length>200||from===to)fail('Укажите два разных имени (до 200 символов)');
    const first=body.first??1,last=body.last??cur.rows.length;
    if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>cur.rows.length)fail('Неверный диапазон сообщений');
    let changed=0;
    for(let i=first-1;i<last;i++){const old=cur.rows[i],row=JSON.parse(await raw(old));if(row.is_user===true&&!row.is_system&&row.name===from){v.rows[i]=await rowRef({...row,name:to},undefined,old);changed++}}
    if(!changed)fail('В выбранном диапазоне нет сообщений пользователя с таким именем',422);
   }
   else if(body.op==='rename'){v.title=text(body.title,800).trim().slice(0,200);if(v.title!==cur.title)v.customTitle=true;}
   else{
    if(index<0)fail('Сообщение не найдено',404);
    const old=cur.rows[index],row=JSON.parse(await raw(old));
    if(body.op==='delete')v.rows.splice(index,1);
    else{
     const swipes=Array.isArray(row.swipes)?[...row.swipes]:[];
     let active=Number.isInteger(row.swipe_id)&&typeof swipes[row.swipe_id]==='string'?row.swipe_id:-1,eraseStack=null;
     // Preserve all existing variants and their metadata. If the imported active body
     // disagrees with swipe_id, keep the body as a separate variant when adding one.
     if(body.op==='edit'){
      const previousBody=row.mes;
      if(body.restoreErase===true){if(body.erase!==undefined)fail('Некорректная отмена удаления');const stack=currentEraseStack(row,old);if(!stack.length)fail('Нет удаления для отмены или текст уже изменён.',409);const prior=JSON.parse(await raw(stack.at(-1).before));row.mes=text(prior.mes);eraseStack=stack.slice(0,-1);}
      else if(body.erase!==undefined){const next=text(body.text);if(!validatedErase(previousBody,body.erase,next))fail('Выделенный фрагмент изменился. Удаление не сохранено.',409);eraseStack=[...currentEraseStack(row,old),eraseStep(old,next)];row.mes=next;}
      else row.mes=text(await ordinary(cur,text(body.text),{placement:row.is_user?1:row.extra?.type==='narrator'?3:2,edit:true,name:row.name}));
      if(!cur.assistant&&eraseStack===null)row.extra={...row.extra,[regexMark]:true};
      if(row.is_user&&row.extra?.generation_mode==='impersonate'&&row.mes!==previousBody){
       row.extra={...row.extra,impersonate_edited:true};
       if(active>=0&&row.swipe_info?.[active]?.extra?.generation_mode==='impersonate'){row.swipe_info=[...row.swipe_info];row.swipe_info[active]={...row.swipe_info[active],extra:{...row.swipe_info[active].extra,impersonate_edited:true}};}
      }
      if(active>=0&&swipes[active]===previousBody)swipes[active]=row.mes;
      else if(swipes.length){swipes.push(row.mes);row.swipe_id=swipes.length-1;if(Array.isArray(row.swipe_info)){row.swipe_info=[...row.swipe_info];while(row.swipe_info.length<swipes.length)row.swipe_info.push(null)}}
      if(swipes.length)row.swipes=swipes;
     }else if(body.op==='select'){
      if(!Number.isInteger(body.variant)||typeof swipes[body.variant]!=='string')fail('Вариант не найден');
      if(active>=0&&active!==body.variant){row.swipe_info=Array.isArray(row.swipe_info)?[...row.swipe_info]:[];while(row.swipe_info.length<swipes.length)row.swipe_info.push(null);if(!row.swipe_info[active])row.swipe_info[active]={send_date:row.send_date,extra:row.extra??{},gen_started:row.gen_started,gen_finished:row.gen_finished}}
      row.swipe_id=body.variant;row.mes=swipes[body.variant];const info=row.swipe_info?.[body.variant];if(active!==body.variant){row.extra=swipeProvenance(row.extra,info?.extra);if(info?.extra){const shared={...info.extra};for(const k of variantExtraKeys)delete shared[k];row.extra={...row.extra,...shared}}}if(info?.send_date)row.send_date=info.send_date;if(active!==body.variant){row.extra={...row.extra};delete row.extra.generation_identity;if(info?.extra?.generation_identity)row.extra.generation_identity=info.extra.generation_identity;delete row.extra.generation_preset;if(info?.extra?.generation_preset)row.extra.generation_preset=info.extra.generation_preset;delete row.extra.generation_ms;delete row.gen_started;delete row.gen_finished;if(Number.isFinite(info?.extra?.generation_ms))row.extra.generation_ms=info.extra.generation_ms;if(info?.gen_started!=null)row.gen_started=info.gen_started;if(info?.gen_finished!=null)row.gen_finished=info.gen_finished;}
     }else if(body.op==='alternate'){
      row.swipe_info=Array.isArray(row.swipe_info)?[...row.swipe_info]:[];
      if(active<0||swipes[active]!==row.mes){swipes.push(row.mes);active=swipes.length-1}while(row.swipe_info.length<swipes.length)row.swipe_info.push(null);if(!row.swipe_info[active])row.swipe_info[active]={send_date:row.send_date,extra:row.extra??{},gen_started:row.gen_started,gen_finished:row.gen_finished};
      row.extra=swipeProvenance(row.extra,null);delete row.gen_started;delete row.gen_finished;
      swipes.push(text(await ordinary(cur,text(body.text),{placement:row.is_user?1:2})));if(!cur.assistant)row.extra={...row.extra,[regexMark]:true};row.swipes=swipes;row.swipe_id=swipes.length-1;row.mes=swipes.at(-1);
      if(Array.isArray(row.swipe_info)){row.swipe_info=[...row.swipe_info];while(row.swipe_info.length<swipes.length)row.swipe_info.push(null)}
     }else fail('Unknown operation');
     const nextRef=await rowRef(row,undefined,old);v.rows[index]=eraseStack!==null?setEraseStack(nextRef,row,eraseStack):nextRef;
    }
   }
   if(['edit','select','alternate','delete','rename-user-history'].includes(body.op))v.loreEffects=[];
   if(body.op==='identity'&&v.identity?.character!==cur.identity?.character)v.loreEffects=[];
   check(v);
   const automatic=['append','generated','recover-partial','edit','select','alternate','delete'].includes(body.op)||body.op==='memory'&&['settings','chronicle-config','chronicle-dashboard','chronicle-scope','chronicle-enable','volume-apply','volume-generated-apply','volume-remove'].includes(body.action?.type);
   if(automatic&&!v.assistant&&v.memory?.mode==='chronicle'){
    const effective=effectiveChronicle(memoryState(v.memory),await chronicleSettings.get());
    if(effective.chronicleConfig?.autoPrepare||needsVolumeResize(effective))v.memory=await tickChronicle(effective,v.rows,async ref=>JSON.parse(await raw(ref)),{frozen:await frozenVolume(id,effective)});
   }
   if(!v.assistant&&v.memory?.mode==='chronicle'&&!['undo','redo'].includes(body.op))v.memory=backfillLacunaQuestions(await repairArchivePsyche(v.memory,v.rows,async ref=>JSON.parse(await raw(ref)),recapEnvelope),v.rows);
   await publishRevision(v,cur);return summary(v);
  });
  queue.set(id,task);try{return await task}finally{if(queue.get(id)===task)queue.delete(id)}
 }
 // Conditional deletion runs in the same per-story queue as message commits.
 // Never delete imported, branched, bookmarked, edited, or previously started chats.
 async function assertDraftStory(id){
  assertId(id);try{const st=await stat(join(dir,id,versionName(0)));if(!st.isFile())fail('История не найдена',404)}catch(e){if(e.code==='ENOENT')fail('История не найдена',404);throw e}
 }
 async function discardUnstarted(id,revision,canDiscard=async()=>true){
  assertId(id);if(!Number.isSafeInteger(revision)||revision<0)fail('Invalid revision');
  const prior=queue.get(id)||Promise.resolve();
  const task=prior.catch(()=>{}).then(async()=>{
   let v;try{v=await head(id)}catch(e){if(e.status===404)return {discarded:false};throw e}
   if(v.revision!==revision||v.unstarted!==true||v.source||v.parent||v.demoKey||v.favorite||v.trashed||v.customTitle||v.revision!==0)return {discarded:false};
   if(v.assistant){if(v.rows.length!==1)return {discarded:false};const row=JSON.parse(await raw(v.rows[0]));if(row.extra?.assistant_welcome!==true||row.extra?.excludeFromContext!==true)return {discarded:false}}
   else if(!v.allowEmpty||v.rows.length!==0)return {discarded:false};
   // Preserve the immutable revision if a working copy/branch refers to it.
   if(unstartedThisRun.get(id)===true)return {discarded:false};
   if(!unstartedThisRun.has(id)){const all=await list({trash:null});if(all.warnings||all.stories.some(s=>s.parent?.id===id))return {discarded:false}}
   if(!await canDiscard())return {discarded:false};
   // Move the tiny unpublished chat out of the live catalog atomically first.
   const removed=join(root,'.discarded-empty-'+id);
   await recentMutation(()=>rename(join(dir,id),removed),invalidateRecent);await rm(removed,{recursive:true,force:true}).catch(()=>{});
   legacyDates.delete(id);unstartedThisRun.delete(id);return {discarded:true};
  });
  queue.set(id,task);try{return await task}finally{if(queue.get(id)===task)queue.delete(id)}
 }
 async function mergeCharacter(sourceId,targetId){
  if(sourceId===targetId)fail('Выбери другую карточку');
  const source=await identity.get(sourceId),target=await identity.get(targetId);
  if(source.kind!=='character'||target.kind!=='character'||source.deleted||target.deleted)fail('Требуются две активные карточки');
  const active=await list(),trash=await list({trash:true});
  if(active.warnings||trash.warnings)fail('Не все истории доступны; объединение отменено',409);
  let moved=0;const failures=[];
  for(const story of [...active.stories,...trash.stories].filter(x=>x.identity?.character===sourceId)){
   try{
    if(story.lazy&&!materializing.has(story.id)){
     const map=await importedCatalog(),old=map.get(story.id);
     if(old){const x={...old,binding:await identity.binding({...old.binding,character:targetId},old.binding)};await publish(join(archiveDir,x.id+'.json'),JSON.stringify(x));map.set(x.id,x);moved++;continue}
    }
    const current=story.lazy?await materialize(story.id):await snapshot(story.id);
    if(current.identity?.character!==sourceId)fail('Привязка истории изменилась',409);
    await mutate(current.id,{revision:current.revision,op:'identity',binding:{...current.identity,character:targetId}},mergePermission);moved++;
   }catch(e){failures.push({title:story.title,error:e instanceof LibraryError?e.message:'Не удалось перенести историю'})}
  }
  let archived=false;
  if(!failures.length){const a=await list(),t=await list({trash:true});if(a.warnings||t.warnings||[...a.stories,...t.stories].some(x=>x.identity?.character===sourceId))failures.push({title:source.name,error:'Остались связанные истории'});
   else{const result=await identity.bulk({op:'delete',items:[{id:sourceId,revision:source.revision}]});archived=result.results[0]?.ok===true;if(!archived)failures.push({title:source.name,error:'Карточка осталась активной'})}
  }
  return {moved,archived,failures};
 }
 // A question's status depends on the active temporal prefix, not just
 // its two reference hashes. Cache unchanged prefixes across new turns.
 const lacunaCatalogCache=new Map();
 async function lacunaCatalogSegments(questions,refs,{signal}={}){
  signal?.throwIfAborted();
  const closing=new Set((questions??[]).filter(q=>['resolved','obsolete'].includes(q.status)&&q.resolution?.source?.id).map(q=>q.resolution.source.id));
  if(!closing.size)return null;
  let end=0;for(let i=0;i<refs.length;i++)if(closing.has(refs[i].id))end=i+1;
  if(!end)return null;
  const prefix=refs.slice(0,end),cacheKey=createHash('sha256').update(JSON.stringify(prefix.map(r=>[r.id,r.hash]))).digest('hex');
  if(lacunaCatalogCache.has(cacheKey))return lacunaCatalogCache.get(cacheKey);
  const rows=[];for await(const item of orderedRaw(prefix,{signal}))rows.push(JSON.parse(item.raw));
  const segments=namedTemporalSegments(rows);
  lacunaCatalogCache.set(cacheKey,segments);if(lacunaCatalogCache.size>8)lacunaCatalogCache.delete(lacunaCatalogCache.keys().next().value);
  return segments;
 }
 async function memory(id,revision,{review=false,compilerOnly=false,signal}={}){signal?.throwIfAborted();const v=await head(id,revision,{hydrate:!review&&!compilerOnly}),shared=await chronicleSettings.get();let auditCount=0,source=v.memory;if(compilerOnly&&!review)source=v.schema===2?await ledger.loadCompiler(v.memoryLedger,{signal}):compilerMemoryView(source);if(review){if(v.schema===2){const page=await ledger.loadReview(v.memoryLedger);source=page.memory;auditCount=page.auditCount}else{auditCount=source?.evidenceAuditLog?.length??0;source={...source};delete source.evidenceAuditLog}}signal?.throwIfAborted();const state=backfillLacunaQuestions(await repairArchivePsyche(memoryState(await recoverForkReceipts(v,source)),v.rows,async ref=>JSON.parse(await raw(ref,{signal})),recapEnvelope),v.rows);signal?.throwIfAborted();const memory={...effectiveChronicle(state,shared),questions:projectLacunaQuestions(state.questions,v.rows,await lacunaCatalogSegments(state.questions,v.rows,{signal}))};
  // Compilation needs the same source-validated memory and settings, not the
  // panel's proposed auxiliary jobs, archive signatures or live-state display.
  // Keep the full read path for the UI, audits, recovery and all mutations.
  if(compilerOnly&&!review){reconcileEvidenceReviews(memory,{recordTime:false});return {story:id,revision:v.revision,chronicleSettings:{revision:shared.revision,settings:shared.settings,scope:shared.settings?'shared':'legacy'},memory}}
  if(memory.draft)memory.chronicleStatus=draftStatus(memory,v.rows);
  else if(memory.mode==='chronicle'&&!memory.chronicleStatus){
   if(memory.chronicleHold)memory.chronicleStatus={state:'paused',target:memory.chronicleConfig.recapsPerVolume};
   else if(memory.chronicleConfig.autoPrepare)memory.chronicleStatus=await planChronicle(memory,v.rows,async ref=>JSON.parse(await raw(ref)));
  }
  const resizePending=memory.chronicleStatus?.state==='ready'||needsVolumeResize(memory)&&memory.chronicleStatus?.state==='draft';
  const tail=[];for await(const item of orderedRaw(v.rows.slice(-14))){const row=JSON.parse(item.raw);tail.push({...row,_memoryRef:{id:item.ref.id,hash:item.ref.hash}})}const liveState=readLiveState(tail,{offset:Math.max(0,v.rows.length-tail.length)});reconcileEvidenceReviews(memory,{recordTime:false});const evidencePlans=planEvidenceExtractions(memory,v.rows);return {story:id,revision:v.revision,resizePending,messages:v.rows.length,liveState,migrationMemory:v.migrationMemory??null,volumeSignatures:Object.fromEntries(state.volumes.map(v=>[v.id,volumeSignature(v)])),chronicleSettings:{revision:shared.revision,settings:shared.settings,scope:shared.settings?'shared':'legacy'},evidenceAutoPlan:evidencePlans[0]??null,evidencePlans,nominaPlan:planNominaBackfill(memory,v.rows),...(review?{pagedCollections:{evidenceAuditLog:auditCount}}:{}),memory:review?Object.fromEntries(Object.entries(newestEvidenceForReview(memory,v.rows)).filter(([k])=>k!=='evidenceAuditLog')):memory}}
 async function originalCitations(id,revision,candidate){
  const v=await head(id,undefined,{hydrate:true});
  if(v.revision!==revision)fail('История изменилась. Открой память заново.',409);
  const quarantined=v.memory?.evidenceQuarantine?.find(x=>x.id===candidate);
  const c=quarantined??v.memory?.candidates?.find(x=>x.id===candidate);
  const {missing}=await quarantineSources(c,v.rows,async r=>JSON.parse(await raw(r)),{pending:!quarantined});
  return {story:id,revision,candidate,missing};
 }
 const psycheCatalogCache=new Map(),npcCatalogCache=new Map();
 async function memoryPage(id,revision,collection,options){
  if(collection==='npcProfiles'){
   const v=await head(id,revision,{hydrate:true});if(v.assistant)fail('Assistant has no RP memory',409);
   const cacheKey=id+':'+v.revision;let catalog=npcCatalogCache.get(cacheKey);
   if(!catalog){
    const state=memoryState(v.memory),rows=[];let bytes=0;
    for await(const {ref,raw:stored} of orderedRaw(v.rows)){const r=JSON.parse(stored);bytes+=Buffer.byteLength(r.mes??'');if(bytes>64*1024*1024)fail('Profile catalog source exceeds local safety budget',413);rows.push({mes:r.mes,name:r.name,is_user:r.is_user,is_system:r.is_system,is_hidden:r.is_hidden,worldPulseSwipeMismatch:!selectedEvidenceRow(r),extra:{type:r.extra?.type,excludeFromContext:r.extra?.excludeFromContext,exclude_from_context:r.extra?.exclude_from_context,generation_identity:r.extra?.generation_identity?.user?{user:r.extra.generation_identity.user}:undefined},_memoryRef:{id:ref.id,hash:ref.hash}});}
    catalog=inspectNpcProfiles(state,rows);npcCatalogCache.clear();npcCatalogCache.set(cacheKey,catalog);
   }
   const offset=options?.offset??0,limit=Math.min(40,options?.limit??40);
   if(!Number.isInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1)fail('Invalid memory page request');
   const records=[];let bytes=0;
   for(const r of catalog.records.slice(offset,offset+limit)){const record={...r,facets:r.facets.slice(0,200),deferred:Math.max(0,r.facets.length-200)};const size=Buffer.byteLength(JSON.stringify(record));if(records.length&&bytes+size>512*1024)break;records.push(record);bytes+=size;}
   return {story:id,revision:v.revision,collection,count:catalog.records.length,offset,records,next:offset+records.length<catalog.records.length?offset+records.length:null};
  }
  if(collection==='psycheObservations'){
   const v=await head(id,revision,{hydrate:true});if(v.assistant)fail('Assistant has no RP memory',409);
   const shared=await chronicleSettings.get(),cacheKey=id+':'+v.revision+':'+shared.revision;
   let catalog=psycheCatalogCache.get(cacheKey);
   if(!catalog){
    const state=effectiveChronicle(memoryState(v.memory),shared),wanted=new Set(state.volumes.flatMap(volume=>(volume.source??[]).map(ref=>ref.id)));
    // Preserve exact story positions, but don't load recent/unarchived prose or
    // attachment metadata merely to inspect an archived observation.
    const rows=v.rows.map(ref=>({_memoryRef:{id:ref.id,hash:ref.hash},is_system:true}));
    const selected=v.rows.map((ref,index)=>({ref,index})).filter(x=>wanted.has(x.ref.id));let at=0;
    for await(const {ref,raw:stored} of orderedRaw(selected.map(x=>x.ref))){const row=JSON.parse(stored);rows[selected[at++].index]={mes:row.mes,name:row.name,is_user:row.is_user,is_system:row.is_system,is_hidden:row.is_hidden,worldPulseSwipeMismatch:!selectedEvidenceRow(row),extra:{type:row.extra?.type,excludeFromContext:row.extra?.excludeFromContext,exclude_from_context:row.extra?.exclude_from_context,generation_identity:row.extra?.generation_identity?.user?{user:row.extra.generation_identity.user}:undefined},_memoryRef:{id:ref.id,hash:ref.hash}};}
    catalog=inspectPsycheCatalog(state,rows);psycheCatalogCache.clear();psycheCatalogCache.set(cacheKey,catalog);
   }
   const offset=options?.offset??0,limit=Math.min(40,options?.limit??40);
   if(!Number.isInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1)fail('Invalid memory page request');
   const records=[];let bytes=0;for(const r of catalog.records.slice(offset,offset+limit)){const size=Buffer.byteLength(JSON.stringify(r));if(records.length&&bytes+size>512*1024)break;records.push(r);bytes+=size;}
   return {story:id,revision:v.revision,collection,count:catalog.records.length,offset,records,next:offset+records.length<catalog.records.length?offset+records.length:null,invalidVolumes:catalog.invalidVolumes.length,archiveIssues:catalog.archiveIssues.length};
  }
  if(collection==='recapDiagnostics'){
   const v=await head(id,revision,{hydrate:true});
   if(v.assistant)fail('Assistant has no RP memory',409);
   const state=effectiveChronicle(memoryState(v.memory),await chronicleSettings.get());
   const report=await inspectRecaps(state,contextRows(id,v.revision),v.rows.length);
   return {story:id,revision:v.revision,report};
  }
  const v=await head(id,revision);const page=v.schema===2?await ledger.page(v.memoryLedger,collection,options):legacyMemoryPage(v.memory,collection,options);return {story:id,revision:v.revision,...page};}
 // Bounded immutable suffix for script queries. Never scan an entire long chat.
 async function scriptRows(id,revision){
  const v=await head(id,revision),rows=[];let bytes=0,start=v.rows.length;
  for(let i=v.rows.length-1;i>=Math.max(0,v.rows.length-128);i--){
   const ref=v.rows[i];const rawRow=await raw(ref);
   if(bytes+Buffer.byteLength(rawRow)>512*1024)break;
   bytes+=Buffer.byteLength(rawRow);const row=JSON.parse(rawRow);
   rows.unshift({id:ref.id,name:String(row.name??(row.is_user?'You':'Narrator')).slice(0,512),text:String(row.mes??''),role:row.is_system?'system':row.is_user?'user':'assistant',hidden:row.is_system===true});start=i;
  }
  return {start,count:v.rows.length,rows};
 }
 async function* contextRows(id,revision,{signal}={}){signal?.throwIfAborted();const v=await head(id,revision);for await(const item of orderedRaw(v.rows,{signal})){const {ref}=item,row=JSON.parse(item.raw);yield {...row,_memoryRef:{id:ref.id,hash:ref.hash}}}}
 // Read only explicitly selected positions of the immutable revision.
 // orderedRaw still checks every selected object's byte length and SHA-256.
 async function* contextSelection(id,revision,{from=0,to,indices,signal}={}){
  signal?.throwIfAborted();const v=await head(id,revision),length=v.rows.length;
  let positions,refs;
  if(indices!==undefined){
   if(!Array.isArray(indices)||indices.some((n,i)=>!Number.isSafeInteger(n)||n<0||n>=length||i>0&&n<=indices[i-1]))fail('Invalid source positions');
   positions=indices;refs=indices.map(i=>v.rows[i]);
  }else{
   to??=length;if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<from||to>length)fail('Invalid source range');
   refs=v.rows.slice(from,to);
  }
  let at=0;for await(const {ref,raw:stored} of orderedRaw(refs,{signal})){
   const row=JSON.parse(stored),index=positions?positions[at]:from+at;at++;
   yield {index,row:{...row,_memoryRef:{id:ref.id,hash:ref.hash}}};
  }
 }
 // Row identity is independent of memory-only revisions. No source text or
 // provider configuration is exposed by this internal manifest fingerprint.
 async function auditArchiveSignature(id,revision){const v=await head(id,revision);return createHash('sha256').update(JSON.stringify(v.rows.map(r=>[r.id,r.hash,r.bytes]))).digest('hex')}
 // Older imported revisions kept the original ST header even when its note wasn't mapped.
 const headerNotes=new WeakMap();
 async function storySpectrum(v){
  const note=v.spectrum?.note;
  if(!v.header||note?.localOverride||note?.enabled||note?.text)return v.spectrum??null;
  if(!headerNotes.has(v))headerNotes.set(v,importedAuthorNote(JSON.parse(await raw(v.header)).chat_metadata??{}));
  const imported=headerNotes.get(v);
  return imported?{...v.spectrum,note:imported}:v.spectrum??null;
 }
 async function recoveryApplied(id,revision,recoveryId){if(!idOK(recoveryId)||!Number.isSafeInteger(revision))return false;try{return (await head(id,revision+1)).recoveryId===recoveryId}catch(e){if(e.status===404)return false;throw e}}
 async function lastRole(v){if(!v.rows.length)return null;const row=JSON.parse(await raw(v.rows.at(-1)));return row.is_system?'system':row.is_user?'user':'assistant'}
 async function macroIdentity(v){
  if(!v.header)return {};
  const m=JSON.parse(await raw(v.header)).chat_metadata??{};
  return {macroChatHash:Number.isSafeInteger(m.chat_id_hash)?m.chat_id_hash:null,macroPickReroll:typeof m.pick_reroll_seed==='string'&&m.pick_reroll_seed.length<=128||Number.isSafeInteger(m.pick_reroll_seed)?m.pick_reroll_seed:null};
 }
 async function snapshot(id,revision){let v;try{v=await head(id,revision)}catch(e){if(e.status===404&&revision===undefined){const x=(await lazyCatalog()).get(id);if(x)return lazySummary(x)}throw e}return {...summary(v),lastRole:await lastRole(v),spectrum:await storySpectrum(v),rowIds:v.rows.map(r=>r.id),eraseUndo:eraseCounts(v.rows),loreEffects:v.loreEffects??[],macroVariables:v.macroVariables??{},firstIncludedMessageId:v.firstIncludedMessageId??null,elasticState:normalizeElasticState(v.elasticState),...await macroIdentity(v)}}
 async function* exportRows(id,revision){const v=await head(id,revision);if(v.header)yield (await raw(v.header))+'\n';for await(const item of orderedRaw(v.rows))yield item.raw+'\n'}
 async function* exportText(id,revision){const v=await head(id,revision);for await(const item of orderedRaw(v.rows)){const row=JSON.parse(item.raw);if(row.is_system||!row.mes)continue;const message=typeof row.extra?.display_text==='string'&&row.extra.display_text?row.extra.display_text:row.mes;yield String(row.name??(row.is_user?'You':'Narrator'))+': '+String(message).replace(/\r\n/g,'\n')+'\n\n'}}
 async function delta(id,base,revision){
  const a=await head(id,base),b=await head(id,revision),story={...summary(b),lastRole:await lastRole(b),spectrum:await storySpectrum(b),rowIds:b.rows.map(r=>r.id),eraseUndo:eraseCounts(b.rows)};
  // A one-row tail deletion preserves every surviving index. Middle deletions
  // still fail the ID check below and must reopen the renumbered history.
  if(b.revision!==a.revision+1||b.rows.length<a.rows.length-1||!b.rows.length&&a.rows.length||b.rows.length>a.rows.length+2)return {story,reload:true};
  const changed=[];for(let i=0;i<b.rows.length;i++){if(a.rows[i]&&a.rows[i].id!==b.rows[i].id)return {story,reload:true};if(a.rows[i]?.hash!==b.rows[i].hash)changed.push(i);if(changed.length>4)return {story,reload:true}}
  return {story,rows:await Promise.all(changed.map(async index=>({index,raw:await raw(b.rows[index])})))};
 }
 async function annotationSource(id,message,revision,requested,variantId){
  const v=await head(id);if(revision!==undefined&&revision!==v.revision)fail('История изменилась. Обнови чат.',409);
  const index=v.rows.findIndex(r=>r.id===message);if(index<0)fail('Исходное сообщение недоступно; сохранённая запись остаётся в коллекции',404);
  const ref=v.rows[index],row=JSON.parse(await raw(ref)),swipes=Array.isArray(row.swipes)?row.swipes:[];
  const chosen=Number.isInteger(row.swipe_id)&&typeof swipes[row.swipe_id]==='string'?row.swipe_id:0;
  let variant=chosen,source=row.mes;const ambiguous=swipes.length>0&&swipes[chosen]!==row.mes;
  if(requested!==undefined){variant=variantId?ref.swipes.indexOf(variantId):requested;if(variant<0||swipes.length&&typeof swipes[variant]!=='string'||!swipes.length&&variant!==0)fail('Сохранённый вариант недоступен',404);source=swipes.length?swipes[variant]:row.mes}
  return {title:v.title,index,revision:v.revision,variant,chosen,variantId:ref.swipes?.[variant]??null,text:source,ambiguous,role:row.is_system?'system':row.is_user?'user':'assistant'};
 }
 // Private, content-addressed memory delivery snapshots. Text is not copied
 // into chat rows or the Observatory metadata ledger. Existing object checksums
 // protect immutable historical blocks, shared across variants and branches.
 async function saveMemoryDelivery(delivery){
  if(!delivery||!Array.isArray(delivery.entries))return null;
  await init();
  const entries=[];
  for(const item of delivery.entries){
   const {text,...meta}=item;
   if(typeof text!=='string'||!text)continue;
   const ref=await object(JSON.stringify({kind:'memory-delivery-text-v1',text}));
   entries.push({...meta,ref});
  }
  return object(JSON.stringify({kind:'memory-delivery-v1',mode:delivery.mode,generationMode:delivery.generationMode,wireObserved:delivery.wireObserved,entries,...(delivery.relevance?.version===1?{relevance:delivery.relevance}:{}),...(delivery.awakening?.version===1?{awakening:delivery.awakening}:{}),...(delivery.narrativeLoops?.version===1?{narrativeLoops:delivery.narrativeLoops}:{}),...(delivery.noteChest?.version===1?{noteChest:delivery.noteChest}:{})}));
 }
 async function readMemoryDelivery(id,message,revision,variant){
  const v=await head(id,revision),record=v.rows.find(r=>r.id===message);
  if(!record)fail('Message unavailable',404);
  const row=JSON.parse(await raw(record));
  if(row.is_user||row.is_system)fail('Not an assistant message',404);
  const swipes=Array.isArray(row.swipes)?row.swipes:[],chosen=Number.isInteger(row.swipe_id)&&typeof swipes[row.swipe_id]==='string'?row.swipe_id:0;
  if(!Number.isSafeInteger(variant)||variant<0||(swipes.length?typeof swipes[variant]!=='string':variant!==0))fail('Variant unavailable',404);
  const extra=swipes.length?(row.swipe_info?.[variant]?.extra??(variant===chosen&&swipes[chosen]===row.mes?row.extra:null)):row.extra;
  return readDeliveryFromExtra(extra);
 }
 async function readDeliveryFromExtra(extra){
  const ref=extra?.memory_trace_ref;
  if(!ref||!hashOK(ref.hash)||!Number.isSafeInteger(ref.bytes)||ref.bytes<1||ref.bytes>MAX_RECORD+1)return null;
  let manifest;try{manifest=JSON.parse(await raw(ref))}catch(e){if(e.code==='ENOENT')return null;throw e}
  if(manifest.kind!=='memory-delivery-v1'||!Array.isArray(manifest.entries))return null;
  const entries=[];
  for(const item of manifest.entries){
   const {ref,...meta}=item;
   const block=JSON.parse(await raw(ref));
   if(block.kind!=='memory-delivery-text-v1'||typeof block.text!=='string')throw Error('Invalid memory delivery block');
   entries.push({...meta,text:block.text});
  }
  return {mode:manifest.mode,generationMode:manifest.generationMode,wireObserved:manifest.wireObserved,entries,...(manifest.relevance?.version===1?{relevance:manifest.relevance}:{}),...(manifest.awakening?.version===1?{awakening:manifest.awakening}:{}),...(manifest.narrativeLoops?.version===1?{narrativeLoops:manifest.narrativeLoops}:{}),...(manifest.noteChest?.version===1?{noteChest:manifest.noteChest}:{})};
 }
 // Resolve provenance against the exact saved revision, not the currently selected swipe.
 async function findAuditSwipe(id,revision,savedRevision,auditId){
  if(!Number.isSafeInteger(revision)||!Number.isSafeInteger(savedRevision)||savedRevision<=revision)return null;
  const before=await head(id,revision),after=await head(id,savedRevision);
  const previous=new Map(before.rows.map(r=>[r.id,r.hash]));
  const changed=after.rows.map((r,i)=>({r,i})).filter(({r})=>previous.get(r.id)!==r.hash);
  const hits=[];
  for(const {r,i} of changed){
   const row=JSON.parse(await raw(r));if(row.is_user||row.is_system)continue;
   const swipes=Array.isArray(row.swipes)?row.swipes:[],indices=swipes.length?swipes.flatMap((v,j)=>typeof v==='string'?[j]:[]):[0];
   for(const [number,variant] of indices.entries()){
    const extra=swipes.length?(row.swipe_info?.[variant]?.extra??(variant===row.swipe_id&&swipes[variant]===row.mes?row.extra:null)):row.extra;
    if(extra?.audit_id===auditId)hits.push({message:r.id,messageNumber:i+1,variant,swipeNumber:number+1,revision:savedRevision});
   }
  }
  return hits.length===1?hits[0]:null;
 }
 // Local read-only comparison: exact stored response and memory from one variant.
 async function readMemorySwipeComparison(id,message,revision,requested=null,{catalog=false}={}){
  const v=await head(id,revision),record=v.rows.find(r=>r.id===message);
  if(!record)fail('Message unavailable',404);
  const row=JSON.parse(await raw(record));
  if(row.is_user||row.is_system)fail('Not an assistant message',404);
  const swipes=Array.isArray(row.swipes)?row.swipes:[],chosen=Number.isInteger(row.swipe_id)&&typeof swipes[row.swipe_id]==='string'?row.swipe_id:0;
  const indices=swipes.length?swipes.map((body,i)=>typeof body==='string'?i:null).filter(i=>i!==null):[0];
  const variants=[];
  if(requested!==null&&(!Array.isArray(requested)||requested.length<1||requested.length>5||new Set(requested).size!==requested.length||requested.some(i=>!Number.isSafeInteger(i)||!indices.includes(i))))fail('Choose 1–5 available variants',400);
  const selected=catalog?indices:requested===null?indices.slice(-5):[...requested].sort((a,b)=>a-b);
  for(const variant of selected){
   const info=swipes.length?row.swipe_info?.[variant]:null;
   const extra=swipes.length?(info?.extra??(variant===chosen&&swipes[chosen]===row.mes?row.extra:null)):row.extra;
   const usage=extra?.usage&&typeof extra.usage==='object'?Object.fromEntries(Object.entries(extra.usage).filter(([k,n])=>/^[a-zA-Z0-9_]+$/.test(k)&&Number.isFinite(n))):null;
   if(catalog){
    const text=swipes.length?swipes[variant]:row.mes;
    variants.push({variant,number:indices.indexOf(variant)+1,selected:variant===chosen,date:info?.send_date??(variant===chosen?row.send_date:null)??null,model:typeof extra?.model==='string'?extra.model:null,finishReason:typeof extra?.finish_reason==='string'?extra.finish_reason:null,usage,chars:text.length,structure:observedStructure(text),hasMemory:!!extra?.memory_trace_ref});continue;
   }
   let delivery=null,memoryStatus='unavailable';
   try{delivery=await readDeliveryFromExtra(extra);if(delivery)memoryStatus=delivery.wireObserved?'wire-observed':'compiler-only'}catch{memoryStatus='read-error'}
   variants.push({variant,variantId:record.swipes?.[variant]??null,selected:variant===chosen,text:swipes.length?swipes[variant]:row.mes,date:info?.send_date??(variant===chosen?row.send_date:null)??null,model:typeof extra?.model==='string'?extra.model:null,auditId:typeof extra?.audit_id==='string'&&/^[0-9]{13}-[a-f0-9-]{36}$/.test(extra.audit_id)?extra.audit_id:null,generationMode:typeof extra?.generation_mode==='string'?extra.generation_mode:null,finishReason:typeof extra?.finish_reason==='string'?extra.finish_reason:null,generationMs:Number.isFinite(extra?.generation_ms)?extra.generation_ms:null,usage,memoryStatus,delivery});
  }
  return {format:catalog?'Starlight Swipe Catalog v1':'Starlight Swipe Memory Comparison v1',story:id,revision:v.revision,message,chosen,totalVariants:indices.length,variants};
 }
 return {setSearchIndexObserver,searchIndexStory,saveMemoryDelivery,readMemoryDelivery,readMemorySwipeComparison,findAuditSwipe,recoveryApplied,restoreRecovery:(id,body)=>mutate(id,{...body,op:'recover-partial'},recoveryPermission),setRegexProcessor:fn=>{regexProcessor=fn},create,list,recentStories,invalidateRecentCache,creationDates,registerArchiveStory,archiveSourceHashes,mergeCharacter,searchRows,searchIndexKeys,searchSnapshot,lastChatRow,openArchivedSource,inspectArchivedSource,materialize,mutate,discardUnstarted,assertDraftStory,snapshot,scriptRows,exportRows,exportText,contextRows,contextSelection,auditArchiveSignature,memory,originalCitations,memoryPage,delta,annotationSource,chronicleSettings,revisionCacheStats:()=>revisions.stats(),commitGeneration:(id,body)=>mutate(id,{...body,op:'generated'},generationPermission),appendImpersonated:(id,body,origin)=>mutate(id,{...body,op:'append',role:'user',draftProvenance:origin},draftPermission)};
}
