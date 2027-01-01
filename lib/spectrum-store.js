import {selectedEvidenceRow} from './source-selection.js';
import {openRecapContinuation} from './recap-continuation.js';
import {inheritStableMemory,hasSearchableArchiveEpisodes} from './stable-memory.js';
import {createVariableStore} from './variable-store.js';
import {createCelestialLibrary} from './celestial-library.js';
import {scriptList,activeRegexScripts} from '../public/regex-core.js';
import {createRevisionCache} from './revision-cache.js';
import {fateDirective,originDirective,corvusDirective,eligibleOrigin} from '../public/narrative-magic-core.js';
import {formatDefaults,formatKeys,formatPlacementKeys,formatLimit,formatScope,hasFormatText} from '../public/roleplay-format.js';
import {utilityPrompts,utilityKey} from '../public/utility-prompts.js';
import {generationKey,normalizeGenerationOptions} from '../public/preset-generation.js';
import {randomUUID,createHash} from 'node:crypto';
import {mkdir,readdir,readFile,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {Worker} from 'node:worker_threads';
import {isolatedTask,createIsolatedTokenizer,createScopedCompiler} from './isolated-runtime.js';
import {createRegexStore} from './regex-store.js';
import {LibraryError} from './library-store.js';
import {presetBlocks,normalizePresetMarkerRoles,normalizeSettings,defaultPreset,compileAssistant,memoryLinguisticQuery,selectPresetOrder} from './spectrum-core.js';
import {createLinguisticService,createProcessLinguisticService} from './linguistic-service.js';
import {createCompilerPriority} from './compiler-priority.js';
import {isTermuxRuntime} from './runtime-guard.js';
const valid=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const ver=n=>String(n).padStart(10,'0')+'.json';
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const uid=()=>randomUUID().replaceAll('-','');
async function publish(path,data){const tmp=path+'.'+uid()+'.tmp';try{const h=await open(tmp,'wx',0o600);try{await h.writeFile(data);await h.sync()}finally{await h.close()}await rename(tmp,path)}finally{await rm(tmp,{force:true})}}
// Compiler-only projection. Preserve active text verbatim, source hashes,
 // role/name and every flag consumed by compiler, memory and scene-opening logic.
 // Never use this representation to write story revisions or export backups.
export function compilerRow(row){
 return {mes:row.mes,name:row.name,is_user:row.is_user,is_system:row.is_system,is_hidden:row.is_hidden,force_avatar:!!row.force_avatar,
  send_date:typeof row.send_date==='string'?row.send_date:undefined,swipe_id:Number.isInteger(row.swipe_id)?row.swipe_id:undefined,swipe_count:Array.isArray(row.swipes)?row.swipes.length:undefined,worldPulseSwipeMismatch:!selectedEvidenceRow(row),
  extra:{excludeFromContext:row.extra?.excludeFromContext,exclude_from_context:row.extra?.exclude_from_context,assistant_welcome:row.extra?.assistant_welcome,type:row.extra?.type==='narrator'?'narrator':undefined,...(typeof row.extra?.generation_identity?.user==='string'?{generation_identity:{user:row.extra.generation_identity.user}}:{})},
  ...(row._memoryRef?{_memoryRef:{id:row._memoryRef.id,hash:row._memoryRef.hash}}:{})};
}
// The server owns this choice. Bodies, saved profiles, imports and macros
// cannot change it. The generic compiler is also used for neutral wire audits.
export function createRoleplaySpectrum(root,narrative,identity){
 return spectrumStore(root,narrative,identity,true);
}
export function createSpectrum(root,narrative,identity){
 return spectrumStore(root,narrative,identity,false);
}
function spectrumStore(root,narrative,identity,storyFormat){
 const documents=createCelestialLibrary(root),mobileRuntime=isTermuxRuntime();
 const dir=join(root,'presets'),queues=new Map(),regexStore=createRegexStore(root),variableStore=createVariableStore(root);const compilerPriority=createCompilerPriority();const linguistics=mobileRuntime?createProcessLinguisticService():createLinguisticService(),revisions=createRevisionCache({maxWeight:4*1024*1024,maxEntries:3});
 async function get(id){
  if(!valid(id))fail('Preset not found',404);
  let files;try{files=(await readdir(join(dir,id))).filter(n=>/^\d{10}\.json$/.test(n)).sort()}catch(e){if(e.code==='ENOENT')fail('Preset not found',404);throw e}
  if(!files.length)fail('Preset not found',404);
  const v=await revisions.get(join(dir,id,files.at(-1)));if(v.id!==id||v.revision!==Number(files.at(-1).slice(0,10)))throw Error('Invalid preset revision');const preset=normalizePresetMarkerRoles(v.preset);return preset===v.preset?v:{...v,preset};
 }
 // Trash is an atomic catalog flag, not removal of revision files. Legacy chat
 // references and diagnostic history can still resolve an archived preset by ID.
 const trashPath=join(dir,'trash.json');let catalogQueue=Promise.resolve();
 function catalogWrite(fn){const task=catalogQueue.catch(()=>{}).then(fn);catalogQueue=task;return task}
 async function trashIds(){try{const v=JSON.parse(await readFile(trashPath,'utf8'));if(v.schema!==1||!Array.isArray(v.ids)||v.ids.some(id=>!valid(id)))throw Error('Invalid preset trash');return new Set(v.ids)}catch(e){if(e.code==='ENOENT')return new Set();throw e}}
 async function list({trash=false}={}){await mkdir(dir,{recursive:true});const archived=await trashIds(),items=[];for(const id of await readdir(dir)){if(!valid(id)||archived.has(id)!==trash)continue;const v=await get(id);items.push({id,name:v.name,revision:v.revision})}items.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));return {items}}
 async function bulk(body){return catalogWrite(async()=>{
  if(!['trash','restore'].includes(body.op)||!Array.isArray(body.ids)||!body.ids.length||body.ids.length>1000||body.ids.some(id=>!valid(id)))fail('Invalid preset selection');
  const ids=[...new Set(body.ids)],archived=await trashIds(),active=(await shared())?.preset;
  if(body.op==='trash'&&ids.includes(active))fail('Активный пресет нельзя удалить. Сначала выбери другой.',409);
  for(const id of ids){await get(id);if(archived.has(id)!==(body.op==='restore'))fail('Список пресетов изменился. Обнови его.',409)}
  for(const id of ids)if(body.op==='trash')archived.add(id);else archived.delete(id);
  await mkdir(dir,{recursive:true});await publish(trashPath,JSON.stringify({schema:1,ids:[...archived].sort()}));return {count:ids.length}
 })}

 async function save(body,id=null){
  await mkdir(dir,{recursive:true});const key=id||uid();if(!valid(key))fail('Invalid preset ID');
  const previous=queues.get(key)||Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
   const old=id?await get(id):null;if(id&&(await trashIds()).has(id))fail('Пресет в корзине. Сначала восстанови его.',409);if(old&&body.revision!==old.revision)fail('Preset changed, reload',409);
   const name=typeof body.name==='string'?body.name.trim().slice(0,200):'';if(!name)fail('Preset name required');
   const preset=normalizePresetMarkerRoles(body.preset);try{utilityPrompts(preset);if(preset.extensions?.[generationKey]!==undefined)normalizeGenerationOptions(preset.extensions[generationKey]);presetBlocks(preset);if(!preset||Array.isArray(preset)||typeof preset!=='object')throw Error('Invalid preset')}catch(e){fail(e.message)}
   const v={schema:1,id:key,revision:old?old.revision+1:0,name,preset};
   const data=JSON.stringify(v);if(Buffer.byteLength(data)>8*1024*1024)fail('Preset limit 8 MiB',413);
   if(!old)await mkdir(join(dir,key));await publish(join(dir,key,ver(v.revision)),data);return v;
  });queues.set(key,task);try{return await task}finally{if(queues.get(key)===task)queues.delete(key)}
 }
 // The two built-in instructions live outside imported presets and shared
 // generation settings. Reading a legacy installation creates no files.
 const formatPath=join(dir,'story-format.json');
 async function readFormat(){
  try{
   const value=JSON.parse(await readFile(formatPath,'utf8'));
   if(value.schema!==1||!Number.isSafeInteger(value.revision))throw Error('Invalid story format');
   return {states:{},...value};
  }catch(e){if(e.code==='ENOENT')return {schema:1,revision:0,texts:{},positions:{},states:{}};throw e}
 }
 async function saveFormat(body){return catalogWrite(async()=>{
  const current=await readFormat();
  if(body.revision!==current.revision)fail('Встроенные инструкции изменились. Открой раздел заново.',409);
  const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(!object(body.texts)||!object(body.positions))fail('Invalid story format');
  // Older clients may edit text without knowing about switches.
  const inputStates=body.states===undefined?current.states:body.states;
  if(!object(inputStates))fail('Invalid format switches');
  const texts={},positions={},states={};
  for(const [key,value] of Object.entries(body.texts)){
   if(!formatKeys.includes(key)||!hasFormatText(value)||value.length>formatLimit)fail('Проверь текст встроенной инструкции.');
   const text=value.replaceAll('\r\n','\n');
   if(text!==formatDefaults[key])texts[key]=text;
  }
  for(const scope of new Set([...Object.keys(body.positions),...Object.keys(inputStates)])){
   let pair;
   try{pair=JSON.parse(scope)}catch{fail('Invalid format scope')}
   if(!Array.isArray(pair)||pair.length!==2||pair[0]!==null&&!valid(pair[0])||typeof pair[1]!=='string'||pair[1].length>100||formatScope(...pair)!==scope)fail('Invalid format scope');
   const slots=Object.hasOwn(body.positions,scope)?body.positions[scope]:{};
   const switches=Object.hasOwn(inputStates,scope)?inputStates[scope]:{};
   if(!object(slots)||!object(switches))fail('Invalid format scope');
   for(const [key,state] of Object.entries(switches)){
    if(!formatKeys.includes(key)||state!==null&&typeof state!=='boolean')fail('Invalid format switch');
    if(state!==true)(states[scope]??={})[key]=state;
   }
   for(const [key,slot] of Object.entries(slots)){
    if(key==='order'){
     if(!Array.isArray(slot)||slot.length!==formatPlacementKeys.length||new Set(slot).size!==slot.length||slot.some(key=>!formatPlacementKeys.includes(key)))fail('Invalid format order');
    }else if(key==='reminderFirst'?typeof slot!=='boolean':!formatPlacementKeys.includes(key)||!Number.isInteger(slot)||slot<0||slot>300)fail('Invalid format position');
   }
   if(Object.keys(slots).length)positions[scope]=slots;
  }
  const value={schema:1,revision:current.revision+1,texts,positions,states};
  await mkdir(dir,{recursive:true});await publish(formatPath,JSON.stringify(value));
  return {revision:value.revision};
 })}
 // Duplicate the latest acknowledged preset and its preset-specific native
 // layout/switches, without activating it or changing shared prompt text.
 async function duplicate(body){return catalogWrite(async()=>{
  const {id,revision,formatRevision}=body;
  const source=await get(id);
  if((await trashIds()).has(id))fail('Пресет в корзине. Сначала восстанови его.',409);
  if(revision!==source.revision)fail('Пресет изменился. Открой его заново.',409);
  const format=await readFormat();
  if(formatRevision!==format.revision)fail('Встроенные инструкции изменились. Открой раздел заново.',409);
  const names=new Set([...(await list()).items,...(await list({trash:true})).items].map(x=>x.name.toLocaleLowerCase()));
  let name;
  for(let i=1;;i++){
   const suffix=' — копия'+(i===1?'':' '+i);
   name=source.name.slice(0,200-suffix.length).trimEnd()+suffix;
   if(!names.has(name.toLocaleLowerCase()))break;
  }
  const key=uid(),copy={schema:1,id:key,revision:0,name,preset:structuredClone(source.preset)},data=JSON.stringify(copy);
  if(Buffer.byteLength(data)>8*1024*1024)fail('Preset limit 8 MiB',413);
  const next={...format,positions:{...format.positions},states:{...format.states}};
  let changed=false;
  for(const field of ['positions','states'])for(const [scope,value] of Object.entries(format[field])){
   const [owner,order]=JSON.parse(scope);if(owner!==id)continue;
   next[field][formatScope(key,order)]=structuredClone(value);changed=true;
  }
  if(changed)next.revision++;
  // Format writes use the same catalog queue. Publish scoped settings before
  // making the new record visible; if record publication fails restore the
  // previous settings while the queue still owns the format revision.
  if(changed)await publish(formatPath,JSON.stringify(next));
  let created=false;
  try{await mkdir(join(dir,key));created=true;await publish(join(dir,key,ver(0)),data)}catch(error){
   if(created)await rm(join(dir,key),{recursive:true,force:true});
   if(changed)await publish(formatPath,JSON.stringify(format));
   throw error;
  }
  return {id:key,name,revision:0,format:next};
 })}
 const sharedPath=join(dir,'shared-rp.json');
 const sharedKeys=['preset','orderKey','context','output','scanDepth','loreBudget','loreCase','loreWhole','loreNames','loreRecursive','loreGroupScoring','loreRecursionSteps','loreMinActivations','loreMinDepthMax','loreStrategy','loreNoteScan','regex','recapOnly','recapDepth'];
 async function shared(){try{const v=JSON.parse(await readFile(sharedPath,'utf8'));if(v.schema!==1)throw Error('Invalid shared settings');const normalized=normalizeSettings(v.settings);const settings=Object.fromEntries(sharedKeys.map(k=>[k,normalized[k]]));if(v.settings.generationOptions!==undefined)settings.generationOptions=normalizeGenerationOptions(v.settings.generationOptions);if(Object.hasOwn(v.settings,'note')){const {localOverride,...note}=normalized.note;settings.note=note}return settings}catch(e){if(e.code==='ENOENT')return null;throw e}}
 async function saveShared(body){return catalogWrite(async()=>{
 const checkpoint=body.checkpointRestore===true;
 if(checkpoint){
  if(!Object.hasOwn(body,'settings')||!Object.hasOwn(body,'expected')||JSON.stringify(await shared())!==JSON.stringify(body.expected))fail('Общие настройки изменились; открой контрольную точку заново.',409);
  if(body.settings===null){await rm(sharedPath,{force:true});return null}
  if(typeof body.settings!=='object'||Array.isArray(body.settings)||body.loreSettings!==undefined||body.runtimeSettings!==undefined||Object.hasOwn(body,'selectPreset'))fail('Invalid checkpoint settings');
 }
 const patch=body.loreSettings;let input=body.settings;if(patch!==undefined){if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!["scanDepth","loreBudget","loreCase","loreWhole","loreNames","loreRecursive","loreGroupScoring","loreRecursionSteps","loreMinActivations","loreMinDepthMax","loreStrategy","loreNoteScan"].includes(k)))fail('Invalid lore settings patch');input={...(await shared()??input??{}),...patch}}const runtime=body.runtimeSettings;if(runtime!==undefined){if(!runtime||typeof runtime!=='object'||Array.isArray(runtime)||Object.keys(runtime).some(k=>!['regex','recapOnly','recapDepth'].includes(k))||['regex','recapOnly'].some(k=>Object.hasOwn(runtime,k)&&typeof runtime[k]!=='boolean')||Object.hasOwn(runtime,'recapDepth')&&(!Number.isSafeInteger(runtime.recapDepth)||runtime.recapDepth<0))fail('Invalid runtime settings patch');input={...(await shared()??input??{}),...runtime}}
 const selecting=Object.hasOwn(body,'selectPreset');
 if(selecting){
  if(body.selectPreset!==null&&!valid(body.selectPreset))fail('Invalid preset ID');
  // Merge against the latest committed RP settings, not an old panel snapshot.
  input={...(await shared()??input??{}),preset:body.selectPreset};
 }
 const normalized=normalizeSettings(input);
 if(normalized.preset){
  if((await trashIds()).has(normalized.preset))fail('Пресет в корзине. Сначала восстанови его.',409);
  const record=await get(normalized.preset);
  if(selecting)normalized.orderKey=String(selectPresetOrder(record.preset,normalized.orderKey)?.character_id??'100001');
 }else if(selecting)normalized.orderKey='100001';
 const settings=Object.fromEntries(sharedKeys.map(k=>[k,normalized[k]]));
 if(input?.generationOptions!==undefined)settings.generationOptions=normalizeGenerationOptions(input.generationOptions);else if(!checkpoint){const prior=await shared();if(prior?.generationOptions)settings.generationOptions=prior.generationOptions}
 // An absent note is a legacy/shared-settings-only write, not a reset. Never
 // promote a chat's imported note until the user explicitly saves a shared one.
 if(Object.hasOwn(input??{},'note')){const {localOverride,...note}=normalized.note;settings.note=note}else if(!checkpoint){const prior=await shared();if(prior&&Object.hasOwn(prior,'note'))settings.note=prior.note}
 await mkdir(dir,{recursive:true});await publish(sharedPath,JSON.stringify({schema:1,settings}));return settings})}
 const localTokenizer=createIsolatedTokenizer(),warmCompiler=createScopedCompiler();
 async function prepareLinguistic(query,signal){
  try{return await linguistics.prepare(query,{signal})}
  catch(e){signal?.throwIfAborted();if(e?.code==='ISOLATED_RETIREMENT')throw new LibraryError('Словарный процесс ещё завершает работу. Повтори запрос.',409);throw e}
 }
 async function withTokenizer(result,body,preset=null,signal){if(body.localTokenizer!==true)return result;const tokenization=result.tokenization??await localTokenizer.measure(body.tokenizerModel,result.messages,result.trace,{signal});if(tokenization.blocks){const names=new Map((Array.isArray(preset?.prompts)?preset.prompts:[]).map(p=>['preset:'+p.identifier,String(p.name??p.identifier).slice(0,200)]));for(const l of result.lore??[])names.set(l.source,String(l.label??l.source).slice(0,200));for(const b of tokenization.blocks)b.label=names.get(b.source)??b.source}return {...result,tokenization}}
 async function preview(body,{signal,foreground=false}={}){
  const lease=await compilerPriority.enter({signal,foreground});signal=lease.signal;
  try{
   signal.throwIfAborted();
   const snap=await narrative.snapshot(body.story);if(body.revision!==snap.revision)fail('Story changed, reopen inspector',409);
   if(body.generationMode==='impersonate'&&(snap.assistant||snap.lastRole!=='assistant'||body.draft?.trim()))fail('Impersonate requires the last narrator reply in a roleplay story',409);
   if(body.generationMode==='reply'&&(snap.lastRole!=='user'||body.draft?.trim()))fail('Reply requires an existing final user message and no new draft',409);
   const target=body.message===undefined?-1:snap.rowIds.indexOf(body.message),historical=body.message!==undefined;
   if(historical&&(body.generationMode!=='continue'||target<0))fail('Invalid continuation target',409);
   // The Assistant keeps its own context and definitions, but the response
   // ceiling is shared with RP. Ignore legacy local output when shared exists,
   // including explicit inspector previews from an older client.
   const common=body.settings!==undefined&&!snap.assistant?null:await shared();
   const inputSettings=body.settings??(snap.assistant?snap.spectrum??{}:{...(snap.spectrum??{}),...(common??{})});
   const settings=normalizeSettings(snap.assistant?{...inputSettings,output:common?.output??inputSettings.output}:inputSettings);
   if(historical){settings.summary='';settings.recapDepth=Math.max(1,settings.recapDepth)}
   if(snap.assistant){
    warmCompiler.close();
    const rows=[];let bytes=0;for await(const row of narrative.contextRows(snap.id,snap.revision,{signal})){signal?.throwIfAborted();bytes+=Buffer.byteLength(JSON.stringify(row));if(bytes>64*1024*1024)fail('History exceeds compiler limit',413);if(typeof row.mes==='string'&&!row.extra?.assistant_welcome)rows.push(compilerRow(row));if(historical&&row._memoryRef.id===body.message){if(row.is_user||row.is_system||row.extra?.assistant_welcome||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true)fail('Invalid continuation target',409);break}}
    if(['regenerate','continue'].includes(body.generationMode)){const last=rows.at(-1);if(!last||last.is_user||last.is_system)fail('Last message must be an assistant reply',409);if(body.generationMode==='regenerate')rows.pop()}
    const draft=typeof body.draft==='string'?body.draft:'';if(Buffer.byteLength(draft)>1024*1024)fail('Draft too large',413);
    const profile=await identity.assistant();
    const plain={...settings,preset:null,note:{enabled:false},recapOnly:false,regex:false,assistantDefinitions:profile.definitions};
    return await withTokenizer({...await isolatedTask('compile',{assistantOnly:true,rows,draft,settings:plain,promptPostProcessing:body.promptPostProcessing,tokenizerModel:body.tokenizerModel,localTokenizer:body.localTokenizer},{component:'compiler',timeout:20000,signal}).catch(e=>{signal?.throwIfAborted();throw new LibraryError(e.message,422)}),settings:plain,versions:{story:snap.id,revision:snap.revision,preset:null,identity:[]},providerSent:false},body,null,signal);
   }
   const rows=[];let bytes=0;
   for await(const row of narrative.contextRows(snap.id,snap.revision,{signal})){signal?.throwIfAborted();if(typeof row.mes!=='string')continue;const projected=compilerRow(row);bytes+=Buffer.byteLength(JSON.stringify(projected));if(bytes>68*1024*1024)fail('History exceeds compiler limit',413);rows.push(projected);if(historical&&row._memoryRef.id===body.message){if(row.is_user||row.is_system||row.extra?.assistant_welcome||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||row.extra?.type==='narrator')fail('Invalid continuation target',409);break}}
   if(historical&&rows.at(-1)?._memoryRef?.id!==body.message)fail('Continuation target unavailable',409);
   const memoryRecord=await narrative.memory(snap.id,snap.revision,{compilerOnly:true,signal}),memory=historical?inheritStableMemory(memoryRecord.memory,rows.map(r=>r._memoryRef)):memoryRecord.memory,astral=historical?null:{root,story:snap.id};
   if(body.navigatorQuery!==undefined){
    warmCompiler.close();
    const query=body.navigatorQuery,scope=body.navigatorScope??'all',category=body.navigatorCategory??'all';if(!['all','event','relationship','obligation','object','secret','world','location','time','weather','atmosphere','scene','condition','quote','divergence','other'].includes(category))fail('Invalid Navigator category');if(typeof query!=='string'||!query.trim()||query.length>4000||!['all','current','flashback','dream','meanwhile','interlude','alternate','unknown'].includes(scope))fail('Invalid Navigator query or scope');
    const linguistic=await prepareLinguistic(query,signal);
    const navigator=await new Promise((resolve,reject)=>{
     const w=new Worker(new URL('./spectrum-worker.js',import.meta.url),{workerData:{navigatorOnly:true,memory,rows,query,scope,linguistic,astral,category},resourceLimits:{maxOldGenerationSizeMb:256}});
     const timer=setTimeout(()=>{w.terminate();reject(new LibraryError('Navigator exceeded 15s',422))},15000);
     w.once('message',m=>{clearTimeout(timer);w.terminate();m.error?reject(new LibraryError(m.error,422)):resolve(m.result)});w.once('error',e=>{clearTimeout(timer);reject(new LibraryError('Navigator worker failed: '+e.message,422))});w.once('exit',code=>{clearTimeout(timer);if(code!==0)reject(new LibraryError('Navigator worker stopped',422))});
    });return {navigator,providerSent:false,revision:snap.revision};
   }
   const selected=settings.preset?await get(settings.preset):null,b=snap.identity??{};const {character,persona,books}=await identity.worldInfo(b);
   // Shared RP context/output are authoritative for both preview and generation.
   // Preset inheritance still controls sampling/transport, never these limits.
   const magic=body.magic&&typeof body.magic==='object'?body.magic:{};
   const fate=['send','reply','opening','regenerate'].includes(body.generationMode)?fateDirective(magic.fate):'';
   const origin=eligibleOrigin(rows,body.generationMode)?originDirective(magic.origin):'';
   const corvus=body.generationMode?corvusDirective(magic.corvus):'';
   const macroSwipeRow=rows.length?{swipe_id:rows.at(-1).swipe_id,swipe_count:rows.at(-1).swipe_count}:null;
   let replacementPending=false;
   if(['regenerate','continue'].includes(body.generationMode)){const last=rows.at(-1);if(!last||last.is_user||last.is_system)fail('Last message must be an assistant reply',409);if(body.generationMode==='regenerate'){rows.pop();replacementPending=true}}
   // Saving another variant still uses regenerate. Only a reader swipe has ST's swipe trigger.
   const generationType=body.generationMode==='regenerate'?(body.swipe===true?'swipe':'regenerate'):body.generationMode==='continue'?'continue':body.generationMode==='impersonate'?'impersonate':'normal';
   // For an ST swipe the greeting is simply absent. Keep explicit user instructions,
   // native routes and the independent Starlight opening action intact.
   const stSwipe=generationType==='swipe'&&body.protocol==='openai'&&Array.isArray(selectPresetOrder(selected?.preset,settings.orderKey)?.order)
    &&!Object.hasOwn(selected.preset.extensions?.[utilityKey]??{},'openingSwipe');
   const openingSwipe=!stSwipe&&body.generationMode==='regenerate'&&!rows.some(r=>!r.is_system&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true);
   const utilities=utilityPrompts(selected?.preset),utilityMode=openingSwipe?'openingSwipe':body.generationMode==='opening'?'opening':body.generationMode==='continue'?'continue':body.generationMode==='impersonate'?'impersonate':null;
   const recapContinue=utilityMode==='continue'&&openRecapContinuation(rows.at(-1)?.mes);
   const draft=utilityMode==='impersonate'?'':utilityMode?utilities[utilityMode]+(recapContinue?'\n[Continue the already open English recap only. Output only the missing suffix from its last character, finish the recap and close any open details and en tags. Do not restart the scene, repeat prior prose, or emit a new mobile_header, ru, or en opening tag.]':''):typeof body.draft==='string'?body.draft:'';
   if(Buffer.byteLength(draft)>1024*1024)fail('Draft too large',413);
   const globalRegex=await regexStore.get(),globalVariables=await variableStore.get();
   const documentQuery=[...rows.slice(-3).filter(r=>!r.is_system).map(r=>r.mes.slice(-4000)),utilityMode?'':draft.slice(-4000)].join('\n').slice(-16000);
   const documentSelection=historical?{hits:[],revision:null}:await documents.search(snap.id,documentQuery);
   const versions={story:snap.id,revision:snap.revision,documentRevision:documentSelection.revision,regexRevision:globalRegex.revision,variableRevision:globalVariables.revision,chronicleSettings:memoryRecord.chronicleSettings?.scope==='shared'?memoryRecord.chronicleSettings.revision:null,preset:selected?{id:selected.id,revision:selected.revision}:null,identity:[character,persona,...books].filter(Boolean).map(x=>({id:x.id,revision:x.revision}))};
   let storyInstructions;
   if(storyFormat){
    const config=await readFormat();
    const orderKey=selectPresetOrder(selected?.preset,settings.orderKey)?.character_id??'100001';
    const scope=formatScope(selected?.id,orderKey);
    const positions=config.positions[scope]??{},states=config.states[scope];
    storyInstructions={texts:config.texts,positions,...(states?{states}:{})};
    if(Object.keys(config.texts).length||Object.keys(positions).length||states){
     versions.storyFormat=createHash('sha256').update(JSON.stringify(storyInstructions)).digest('hex');
    }
   }
   const seed=createHash('sha256').update(JSON.stringify({versions,settings,draft})).digest('hex');
   const stable=memory?.stableConfig;
   // Living archives can supply source-cited episodes before the first
   // capsule or distilled epoch. Reuse the same bounded local lookup.
   const searchable=memory?.mode==='chronicle'&&stable?.recallBudget&&stable.maxRecall&&(
    stable.enabled&&memory.capsules?.length||memory.epochConfig?.enabled&&memory.epochs?.some(e=>e.distillation)
    ||stable.living&&!utilityMode&&hasSearchableArchiveEpisodes(memory.volumes)
   );
   const linguistic=searchable?await prepareLinguistic(memoryLinguisticQuery(rows,utilityMode?'':draft,memory),signal):null;
   const semanticActive=(memory?.stableConfig?.awakening??(process.env.STARLIGHT_AWAKENING==='1'))&&memory?.stableConfig?.living===true&&!utilityMode;
   signal?.throwIfAborted();
   const result=await warmCompiler.compile({storyFormat,storyInstructions,semanticStory:snap.id,elasticPrevious:historical||utilityMode||replacementPending?null:snap.elasticState??null,settings,utilityMode,promptPostProcessing:body.promptPostProcessing,inheritPresetSettings:body.inheritPresetSettings,tokenizerModel:body.tokenizerModel,localTokenizer:body.localTokenizer===true,magic:{fate,origin,corvus},webSearchGuidance:body.webSearch===true?utilities.webSearch:null,preset:selected?.preset??defaultPreset(),character,persona,facet:b.facet,books,documentHits:documentSelection.hits,rows,draft,seed,memory,linguistic,astral,replacementPending,macroSwipeRow,macroRuntime:{isMobile:body.macroRuntime?.isMobile===true,firstDisplayed:Number.isInteger(body.macroRuntime?.firstDisplayed)&&body.macroRuntime.firstDisplayed>=0&&body.macroRuntime.firstDisplayed<snap.messages?body.macroRuntime.firstDisplayed:null,firstIncluded:historical?null:snap.firstIncludedMessageId??null},macroPickSeed:snap.id,macroChatHash:snap.macroChatHash,macroPickReroll:snap.macroPickReroll,macroRandomSeed:body.generationMode?randomUUID():seed,globalRegex,macroVariables:historical?{}:snap.macroVariables??{},globalVariables:historical?{}:globalVariables.values,loreEffects:historical?[]:snap.loreEffects??[],loreClock:Math.max(0,(historical?target+1:snap.messages)+(body.generationMode==='regenerate'?-1:body.generationMode==='send'||!body.generationMode&&draft.trim()?1:0)),generationType},{scope:historical||utilityMode||semanticActive?null:snap.id,countScope:historical||utilityMode?null:snap.id,timeout:(body.tokenizerModel?20000:memory?.volumes?.length?15000:5000)+(semanticActive?(memory?.sharedAllocatorEnabled===true&&memory?.volumes?.length?14000:8000):0),semanticFallback:semanticActive&&memory?.mode==='chronicle'&&memory?.memoryPaused!==true,fallbackTimeout:body.tokenizerModel?20000:memory?.volumes?.length?15000:5000,signal}).catch(e=>{signal?.throwIfAborted();throw new LibraryError(e.message,422)});
   signal?.throwIfAborted();
   // The existing original-vector files remain readable during foreground
   // recall. Never enqueue an idle model/child-process warmup after generation.
   return await withTokenizer({...result,versions,seed,settings,utilityMode,providerSent:false,generationIdentity:{persona:persona?.name??null,facet:persona?.facets?.find(f=>f.id===b.facet)?.name??(b.facet?'Unavailable':null),user:result.promptNames?.user??null},generationPreset:selected?{id:selected.id,name:selected.name,revision:selected.revision}:{id:null,name:'Starlight default',revision:null},generationPresetHash:createHash('sha256').update(JSON.stringify(selected?.preset??defaultPreset())).digest('hex')},body,selected?.preset??defaultPreset(),signal);
  }finally{
   // Android foreground generation no longer needs a warm compiler while
   // the remote provider streams. Keep the exact numerical count seed, but
   // retire the owning process before handing the result back to generation.
   // Desktop and local-only previews retain the existing warm-reuse policy.
   try{if(foreground&&mobileRuntime)await warmCompiler.release()}finally{lease.release()}
  }
 }
 // Run ordinary scripts in a bounded worker, once per newly saved body.
 async function processStored(story,revision,items){
  const snap=await narrative.snapshot(story,revision);if(snap.assistant)return items.map(x=>x.value);
  const settings=normalizeSettings({...(snap.spectrum??{}),...(await shared()??{})});if(!settings.regex)return items.map(x=>x.value);
  const selected=settings.preset?await get(settings.preset):null,preset=selected?.preset??defaultPreset(),global=await regexStore.get();
  const b=snap.identity??{}, {character,persona}=await identity.worldInfo(b),char=character?.payload?.data??character?.payload??{},facet=persona?.facets?.find(f=>f.id===b.facet);
  const rules=activeRegexScripts(global,preset,character).filter(r=>!r.disabled&&!r.markdownOnly&&!r.promptOnly);
  if(!rules.length)return items.map(x=>x.value);
  const user=String(facet?.name??persona?.name??'You'),characterName=String(char.name??'Narrator');
  const env={char:characterName,user,group:characterName,groupnotmuted:characterName,charifnotgroup:characterName,notchar:user,persona:String(facet?.description??persona?.description??''),original:String(persona?.description??''),description:String(char.description??''),personality:String(char.personality??''),scenario:String(settings.scenario||char.scenario||''),summary:settings.summary,mesexamples:String(char.mes_example??''),mesexamplesraw:String(char.mes_example??''),charprompt:String(char.system_prompt??''),charinstruction:String(char.post_history_instructions??''),charversion:String(char.character_version??''),charfirstmessage:String(char.first_mes??''),charcreatornotes:String(char.creator_notes??''),chardepthprompt:String(char.extensions?.depth_prompt?.prompt??''),lastmessageid:String(snap.messages-1),allchatrange:snap.messages?'0-'+(snap.messages-1):''};
  return new Promise((resolve,reject)=>{
   const worker=new Worker(new URL('./spectrum-worker.js',import.meta.url),{workerData:{storedRegex:{items,rules,env}},resourceLimits:{maxOldGenerationSizeMb:128}});
   const timer=setTimeout(()=>{worker.terminate();reject(new LibraryError('Ordinary regex exceeded time limit; no message was saved',422))},5000);
   worker.once('message',m=>{clearTimeout(timer);worker.terminate();m.error?reject(new LibraryError(m.error,422)):resolve(m.result)});
   worker.once('error',e=>{clearTimeout(timer);reject(new LibraryError('Ordinary regex worker failed: '+e.message,422))});
   worker.once('exit',code=>{clearTimeout(timer);if(code!==0)reject(new LibraryError('Ordinary regex worker stopped',422))});
  });
 }
 narrative.setRegexProcessor?.(processStored);
 return {compilerBusy:compilerPriority.busy,get,list,save,bulk,duplicate,preview,shared,saveShared,readFormat,saveFormat,regexStore,variableStore,documents,revisionCacheStats:()=>revisions.stats(),resetLinguistics:()=>{warmCompiler.close();return linguistics.close()}};
}
