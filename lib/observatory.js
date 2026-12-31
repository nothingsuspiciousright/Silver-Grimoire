import {createIsolatedTokenizer} from './isolated-runtime.js';
import {squashSystemMessages} from './prompt-postprocessing.js';
// Local audit of actual outbound requests. No provider calls of its own.
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {mkdir,readdir,readFile,open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {geminiSafetyCategories,geminiSafetyThresholds} from '../public/gemini-safety.js';
const int=v=>Number.isSafeInteger(v)&&v>=0;
const fields=['prompt_tokens','completion_tokens','total_tokens','cached_tokens','cache_creation_tokens','reasoning_tokens','tool_input_tokens'];
export function safeUsage(u){const out={};for(const k of fields)if(int(u?.[k]))out[k]=u[k];return out}
export const cacheState=u=>int(u?.cached_tokens)?u.cached_tokens>0?'HIT':'MISS':'UNKNOWN';
export function auditTotals(rows){
 const schemas=Object.create(null);for(const row of rows){const a=schemas[row.protocol]??={requests:0,saved:0,completed:0,errors:0,unfinished:0,fields:Object.fromEntries(fields.map(k=>[k,{sum:0,known:0}]))};a.requests++;if(row.status==='saved')a.saved++;else if(row.status==='completed')a.completed++;else if(row.status==='error')a.errors++;else a.unfinished++;
 for(const k of fields)if(int(row.usage?.[k])){a.fields[k].sum+=row.usage[k];a.fields[k].known++}}
 return schemas;
}
function units(body,protocol){
 if(protocol==='gemini')return [{systemInstruction:body.systemInstruction??null},...(body.contents??[])];
 if(protocol==='anthropic')return [{system:body.system??null},...(body.messages??[])];
 return body.messages??[];
}
export function comparePrefix(previous,current){
 if(!previous)return {matched:null,bytes:null,previousUnits:null,currentUnits:current.length};
 let n=0,bytes=0;while(n<previous.length&&n<current.length&&previous[n].hash===current[n].hash){bytes+=current[n].bytes;n++}
 return {matched:n,bytes,previousUnits:previous.length,currentUnits:current.length};
}
// Cache diagnostics are based on ordered provider units, not on JSON body order.
// Hash fixed-size chunks only for the first differing unit; no prompt text is persisted.
const cacheChunkSize=256;
function cacheUnit(unit,h){
 const s=JSON.stringify(unit),buf=Buffer.from(s),chunks=[];
 for(let i=0;i<Math.min(buf.length,1024*1024);i+=cacheChunkSize)chunks.push(h(buf.subarray(i,i+cacheChunkSize)));
 const role=Object.hasOwn(unit,'systemInstruction')||Object.hasOwn(unit,'system')?'system':['system','user','assistant','model','tool','developer'].includes(unit.role)?unit.role:'other';
 return {hash:h(s),bytes:buf.length,chunks,role};
}
// Verify origin against actual wire text. Never infer alignment from block indices.
function wireTexts(unit){
 const p=unit.systemInstruction??unit.system??unit.parts??unit.content;
 if(typeof p==='string')return [p];
 const parts=Array.isArray(p)?p:p?.parts;
 return Array.isArray(parts)?parts.flatMap(x=>typeof x?.text==='string'?[x.text]:[]):[];
}
function originLabel(source){
 if(typeof source!=='string')return 'unknown';
 if(/^history:\d+$/.test(source))return source;
 if(/^memory:(summary|verified|world-pulse|recall|scene-recall|archive|archive-hand|epoch|psyche|psyche-marker-hints|profile-hints|echo-writing|prevolume-notes|recap-instruction|profile-instruction|nomina-instruction|echoes-instruction|psyche-instruction|divergence-instruction|narrative-instruction|incidental-loop-instruction|social-loop-instruction|layer-identity-instruction)(:|$)/.test(source))return source.split(':').slice(0,2).join(':');
 if(source.startsWith('memory:'))return 'memory:archive';
 if(source.startsWith('document:'))return 'document';
 if(source==='draft'||source==='authors-note')return source;
 if(/^utility:|^magic:|^preset:|^lore:/.test(source))return source.split(':')[0];
 return 'other';
}
function attachOrigins(current,raw,preview,h){
 const messages=preview.messages,trace=preview.trace;
 if(!Array.isArray(messages)||!Array.isArray(trace)||messages.length!==trace.length)return;
 const texts=raw.map(wireTexts);
 // Skip pathological comparisons rather than delay a generation.
 if(messages.length*raw.length>100000||texts.reduce((n,parts)=>n+parts.reduce((a,t)=>a+t.length,0),0)>2000000)return;
 for(let i=0;i<messages.length;i++){
  const content=messages[i].content,t=trace[i];
  if(typeof content!=='string'||content.length<16||!t||messages[i].role!==t.role)continue;
  const hits=[];
  for(let j=0;j<texts.length;j++)if(texts[j].some(x=>x.includes(content)))hits.push(j);
  if(hits.length!==1)continue;
  const u=current[hits[0]],sources=[t.source,...(Array.isArray(t.sources)?t.sources:[])].map(originLabel);
  (u.origins??=[]).push({sources:[...new Set(sources)],depth:Number.isSafeInteger(t.depth)?t.depth:null,hash:h(content),regexChanged:typeof t.regexChanged==='boolean'?t.regexChanged:null,recapChanged:typeof t.recapChanged==='boolean'?t.recapChanged:null});
 }
}
function originDelta(a,b){
 const clean=x=>({sources:x.sources,depth:x.depth,regexChanged:x.regexChanged,recapChanged:x.recapChanged});
 const before=a?.origins??[],after=b?.origins??[];
 return {previous:before.slice(0,30).map(clean),current:after.slice(0,30).map(clean),
  changed:after.filter(x=>!before.some(y=>y.hash===x.hash&&JSON.stringify(y.sources)===JSON.stringify(x.sources))).slice(0,30).map(clean),
  removed:before.filter(x=>!after.some(y=>y.hash===x.hash&&JSON.stringify(y.sources)===JSON.stringify(x.sources))).slice(0,30).map(clean),
  coverage:before.length||after.length?'partial-verified-text':'unmapped'};
}
export function cachePrefixDetail(previous,current,prefix){
 if(!previous)return null;
 const i=prefix.matched,a=previous[i],b=current[i];
 let shared=0;
 if(a&&b){while(shared<a.chunks.length&&shared<b.chunks.length&&a.chunks[shared]===b.chunks[shared])shared++;}
 const partial=a&&b?Math.min(shared*cacheChunkSize,a.bytes,b.bytes):0;
 const currentBytes=current.reduce((n,u)=>n+u.bytes,0);
 const matchedBytes=prefix.bytes+partial;
 return {matchedBytesLowerBound:matchedBytes,currentBytes,matchedBytePercent:currentBytes?Math.round(1000*matchedBytes/currentBytes)/10:null,
  firstChangedUnit:a&&b?i+1:null,previousRole:a?.role??null,currentRole:b?.role??null,
  change:a&&b?'changed':b?'appended':a?'removed':'identical',partialUnitBytesLowerBound:partial,origin:a&&b?originDelta(a,b):null};
}
// Strictly allowlisted, content-free description of the actual provider payload.
export function requestShape(payload,protocol){
 const source=protocol==='gemini'?payload.generationConfig??{}:payload,parameters={};
 for(const k of ['max_tokens','max_completion_tokens','maxOutputTokens','temperature','top_p','topP','frequency_penalty','frequencyPenalty','presence_penalty','presencePenalty','reasoning_effort','stream','topK','seed','candidateCount','logprobs','top_logprobs']){
  const v=source[k];if(typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'||k==='reasoning_effort'&&['low','medium','high','xhigh'].includes(v))parameters[k]=v;
 }
 if(protocol==='gemini'&&['low','medium','high','xhigh'].includes(source.thinkingConfig?.thinkingLevel))parameters.thinkingLevel=source.thinkingConfig.thinkingLevel;
 if(['low','medium','high'].includes(payload.verbosity))parameters.verbosity=payload.verbosity;
 if(protocol==='gemini'&&Array.isArray(source.stopSequences))parameters.stopSequenceCount=source.stopSequences.length;
 // Record presence and count only, never the actual strings (which may contain private text).
 const stopFields={};for(const [prefix,obj] of [['',payload],['generationConfig.',payload.generationConfig]]){
  if(!obj||typeof obj!=='object')continue;
  for(const key of ['stop','stopSequences','stop_sequences'])if(Object.hasOwn(obj,key)){
   const v=obj[key];stopFields[prefix+key]=v===null?{state:'null',count:0}:typeof v==='string'?{state:v.length?'present':'empty',count:v.length?1:0}:Array.isArray(v)&&v.every(s=>typeof s==='string')?{state:v.some(s=>s.length)?'present':'empty',count:v.length}:{state:'invalid',count:null};
  }
 }
 if(protocol==='gemini'&&source.thinkingConfig?.includeThoughts===true)parameters.includeThoughts=true;
 if(protocol==='gemini'&&['MEDIA_RESOLUTION_LOW','MEDIA_RESOLUTION_MEDIUM','MEDIA_RESOLUTION_HIGH'].includes(source.mediaResolution))parameters.mediaResolution=source.mediaResolution;
 if(protocol==='anthropic'&&Array.isArray(payload.tools)&&payload.tools.some(t=>t.type==='web_search_20250305'))parameters.webSearch=true;
 if(protocol!=='gemini'&&payload.stream_options?.include_usage===true)parameters.include_usage=true;
 const safetySettings=protocol==='gemini'&&Array.isArray(payload.safetySettings)?payload.safetySettings.filter(s=>geminiSafetyCategories.includes(s?.category)&&geminiSafetyThresholds.includes(s?.threshold)).map(s=>({category:s.category,threshold:s.threshold})):null;
 const turns=protocol==='gemini'?payload.contents:payload.messages,roles={system:0,user:0,assistant:0,model:0,other:0};let first=null,last=null,empty=0,adjacentSameRole=0;
 for(const m of Array.isArray(turns)?turns:[]){
  const r=Object.hasOwn(roles,m.role)&&m.role!=='other'?m.role:'other';roles[r]++;if(first===null)first=r;if(last===r)adjacentSameRole++;last=r;
  const c=protocol==='gemini'?m.parts:m.content;if(c==null||typeof c==='string'&&!c.trim()||Array.isArray(c)&&!c.length)empty++;
 }
 return {parameters,stopFields,roles,first,last,empty,adjacentSameRole,...(safetySettings?{safetySettings}:{}),systemInstruction:!!(payload.systemInstruction||payload.system)};
}
// Keep the stage before Custom post-processing in memory only. It may include
// text absent from the final request. Never copy it into a persisted audit row.
function requestRoute(config){
 const path=config.url.pathname;
 if(config.protocol==='gemini')return config.stream?'streamGenerateContent':'generateContent';
 if(config.protocol==='anthropic')return 'messages';
 if(path==='/v1/chat/completions')return '/v1/chat/completions';
 if(path==='/chat/completions')return '/chat/completions';
 return 'custom-prefix';
}
export function comparisonContext(config,preview,swipe){
 const src=preview.messages;
 const compiled=Array.isArray(src)&&src.every(m=>typeof m.content==='string')
  ?(config.squashBoundaries?squashSystemMessages(src,config.squashBoundaries):src):undefined;
 const sources=new Set((preview.trace??[]).flatMap(t=>[t.source,...(t.sources??[])]));
 if(preview.utilityMode==='openingSwipe'&&sources.has('draft'))sources.add('utility:openingSwipe');
 const injections=['magic:origin','magic:fate','magic:corvus','authors-note','utility:openingSwipe'].filter(x=>sources.has(x));
 return {protocol:config.protocol??'openai',route:requestRoute(config),swipe,post:config.promptPostProcessing??'none',injections,compiled};
}
export function createObservatory(root,{tokenizer=null,tokenizerFactory=createIsolatedTokenizer}={}){
 const dir=join(root,'observatory'),secret=randomBytes(32),prefixes=new Map(),successful=new Map(),pending=new WeakMap();
 let lastPayload=null,rawCapture=null,rawArm=null,rawPending=null,rawTicket=0;
 let precisionController=null;
 const h=s=>createHmac('sha256',secret).update(s).digest('hex');
 const path=id=>join(dir,id+'.json');
 async function write(row){
  await mkdir(dir,{recursive:true,mode:0o700});const dest=path(row.id),tmp=dest+'.'+randomUUID()+'.tmp';
  try{const fd=await open(tmp,'wx',0o600);try{await fd.writeFile(JSON.stringify(row));await fd.sync()}finally{await fd.close()}await rename(tmp,dest)}finally{await rm(tmp,{force:true})}
 }
 async function rows(signal){
  signal?.throwIfAborted();
  const files=(await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e})).filter(n=>/^[0-9]{13}-[a-f0-9-]{36}\.json$/.test(n)).sort().reverse().slice(0,500);
  // Bounded parallel reads: retain chronological order and exact totals, without
  // serial round-trips through hundreds of files or an unbounded I/O fan-out.
  const out=[];for(let i=0;i<files.length;i+=16){
   signal?.throwIfAborted();
   const batch=await Promise.all(files.slice(i,i+16).map(async name=>{try{return JSON.parse(await readFile(join(dir,name),{encoding:'utf8',signal}))}catch(error){signal?.throwIfAborted();return null}}));
   for(const row of batch)if(row)out.push(row);
  }
  signal?.throwIfAborted();return out;
 }
 async function begin({config,story,revision,mode,preview,mediaCount,swipe=false,transport='native'},body){
  const payload=JSON.parse(body),protocol=config.protocol||'openai';
  // Credential identity is ephemeral HMAC, never persisted or returned.
  const family=['send','reply','regenerate','continue','opening'].includes(mode)?'narrative':mode;
  cancelPrecision();
  const scope=h(JSON.stringify([story,config.url.href,config.model,config.key,protocol,family]));
  const raw=units(payload,protocol),current=raw.map(u=>cacheUnit(u,h));
  attachOrigins(current,raw,preview,h);
  const previous=prefixes.get(scope),prefix=comparePrefix(previous,current),cacheDetail=cachePrefixDetail(previous,current,prefix);
  const extras=new Map(Object.entries(payload).filter(([k])=>!['systemInstruction','contents','system','messages'].includes(k)).map(([k,v])=>[k,h(JSON.stringify(v))]));
  const accepted=successful.get(scope);
  const successPrefix=comparePrefix(accepted?.units,current);
  const knownFields=['generationConfig','safetySettings','tools','toolConfig','cachedContent','model','stream','stream_options','temperature','top_p','max_tokens','max_completion_tokens','reasoning_effort','stop','stop_sequences','frequency_penalty','presence_penalty','seed','response_format','logprobs','top_logprobs','verbosity'];
  const changed=accepted?[...new Set([...accepted.extras.keys(),...extras.keys()])].filter(k=>accepted.extras.get(k)!==extras.get(k)):null;
  const successComparison={baselineId:accepted?.id??null,prefix:successPrefix,detail:cachePrefixDetail(accepted?.units,current,successPrefix),changedFields:changed?.filter(k=>knownFields.includes(k))??null,otherChangedCount:changed?.filter(k=>!knownFields.includes(k)).length??null};
  const row={id:Date.now()+'-'+randomUUID(),startedAt:new Date().toISOString(),story,revision,mode,cacheFamily:family,model:config.model,protocol,promptPostProcessing:config.promptPostProcessing??'none',status:'attempted',budget:preview.budget,savings:preview.savings??null,payloadBytes:Buffer.byteLength(body),units:current.length,mediaCount,prefix,cacheDetail,shape:requestShape(payload,protocol),explicitCache:protocol==='gemini'?typeof payload.cachedContent==='string'&&payload.cachedContent.length>0:null,usage:{},cache:'UNKNOWN'};
  // Bind metadata to the compiler snapshot, never the currently selected UI preset.
  const preset=preview.generationPreset;
  if(preset&&typeof preset.name==='string')row.preset={name:preset.name.slice(0,256),id:typeof preset.id==='string'?preset.id:null,revision:int(preset.revision)?preset.revision:null,sha256:typeof preview.generationPresetHash==='string'&&/^[a-f0-9]{64}$/.test(preview.generationPresetHash)?preview.generationPresetHash:null};
  const context=comparisonContext(config,preview,swipe);
  if(mediaCount||!context.compiled||Buffer.byteLength(body)+Buffer.byteLength(JSON.stringify(context.compiled))>8*1024*1024)delete context.compiled;
  Object.assign(row,{route:context.route,swipe,injections:context.injections,transport:transport==='silly-custom-wire'?'silly-custom-wire':'native'});
  row.successComparison=successComparison;
  pending.set(row,{scope,units:current,extras,id:row.id});
  await write(row);
  prefixes.delete(scope);prefixes.set(scope,current);while(prefixes.size>12)prefixes.delete(prefixes.keys().next().value);
  lastPayload=Buffer.byteLength(body)<=8*1024*1024?{id:row.id,story,...context,transport:row.transport,body}:null;
  const files=(await readdir(dir)).filter(n=>/^[0-9]{13}-[a-f0-9-]{36}\.json$/.test(n)).sort().reverse();
  for(const name of files.slice(500))await rm(join(dir,name),{force:true}).catch(()=>{});
  return row;
 }
 async function finish(row,status,usage,details={}){
  if(!row)return;if(rawPending?.id===row.id)rawPending=null;const candidate=pending.get(row);pending.delete(row);
  if(candidate&&['saved','completed'].includes(status)&&row.httpStatus>=200&&row.httpStatus<300){
   successful.delete(candidate.scope);successful.set(candidate.scope,candidate);
   while(successful.size>12)successful.delete(successful.keys().next().value);
  }
  const a=usage?.cacheAudit;const cacheUsageAudit=a&&['gemini','openai'].includes(row.protocol)?{events:int(a.events)?a.events:null,cacheEvents:int(a.cacheEvents)?a.cacheEvents:null,first:int(a.first)?a.first:null,last:int(a.last)?a.last:null,changes:int(a.changes)?a.changes:null,lastEventHasCache:a.lastEventHasCache===true,...(row.protocol==='openai'?{nested:int(a.nested)?a.nested:null,flat:int(a.flat)?a.flat:null,gemini:int(a.gemini)?a.gemini:null,conflicts:int(a.conflicts)?a.conflicts:null}:{})}:null;row={...row,...(cacheUsageAudit?{cacheUsageAudit}:{}),status,usage:safeUsage(usage),cache:cacheState(usage),finishedAt:new Date().toISOString(),durationMs:Math.max(0,Date.now()-Date.parse(row.startedAt)),...details};await write(row);
  return row;
 }
 function cancelPrecision(){precisionController?.abort(new Error('Prefix calculation cancelled by foreground request'))}
 async function calculatePrecision(story,id,{signal,canRun=()=>true}={}){
  if(precisionController||!canRun())return {status:'busy'};
  const snapshot=lastPayload;
  if(!snapshot||snapshot.id!==id||snapshot.story!==story)return {status:'unavailable'};
  const controller=new AbortController();precisionController=controller;
  const combined=AbortSignal.any([controller.signal,AbortSignal.timeout(20000),...(signal?[signal]:[])]);
  let worker=null;
  try{
   combined.throwIfAborted();const row=await record(id);
   if(!row||row.story!==story||!row.cacheDetail||row.cacheFamily!=='narrative'||row.mediaCount||!Number.isSafeInteger(row.prefix?.matched)||row.prefix.matched<=0)return {status:'unavailable'};
   if(row.cachePrecision?.status==='local-text')return row.cachePrecision;
   if(lastPayload!==snapshot||!canRun())return {status:'busy'};
   const raw=units(JSON.parse(snapshot.body),row.protocol);
   if(row.prefix.matched>raw.length)return {status:'unavailable'};
   const matched=raw.slice(0,row.prefix.matched).flatMap(u=>wireTexts(u).map(content=>({content})));
   const system=raw.filter(u=>Object.hasOwn(u,'systemInstruction')||Object.hasOwn(u,'system')||u.role==='system').flatMap(u=>wireTexts(u).map(content=>({content})));
   if(!matched.length||matched.concat(system).reduce((n,m)=>n+Buffer.byteLength(m.content),0)>4*1024*1024)return {status:'unavailable'};
   combined.throwIfAborted();worker=tokenizer??tokenizerFactory();
   const v=await worker.measure(row.model,matched,[],{signal:combined});combined.throwIfAborted();
   if(v?.status!=='local-text'||!int(v.textTokens))return {status:'unavailable'};
   const precision={status:'local-text',tokens:v.textTokens,engine:v.engine,approximate:true,coverage:'complete-matched-units'};
   if(system.length){const value=await worker.measure(row.model,system,[],{signal:combined});combined.throwIfAborted();precision.systemTokens=value?.status==='local-text'&&int(value.textTokens)?value.textTokens:null;}
   if(lastPayload!==snapshot||!canRun())return {status:'busy'};
   combined.throwIfAborted();
   const saved=await record(id);combined.throwIfAborted();
   if(lastPayload!==snapshot||!saved||saved.finishedAt!==row.finishedAt||!canRun())return {status:'unavailable'};
   await write({...saved,cachePrecision:precision});return precision;
  }catch(error){if(combined.aborted)return {status:'cancelled'};return {status:'unavailable'}}
  finally{worker?.close?.();if(precisionController===controller)precisionController=null;}
 }
 async function list(story,{signal}={}){
  const all=await rows(signal),selected=story?all.filter(x=>x.story===story):all;
  // Recovery/repair can follow every ordinary audit, hiding the diagnostic
  // needed by a shadow-key experiment. Keep a bounded view of relevant receipts
  // from the existing ledger, even beyond the ordinary 60-row display.
  const shadowAuditRows=selected.filter(r=>r.mode==='memory-auditor'&&r.budget?.shadowKeysOfferStatus&&r.budget.shadowKeysOfferStatus!=='excluded-audit-type').slice(0,12);
  return {rows:selected.slice(0,60),shadowAuditRows,latest:selected[0]??null,totals:auditTotals(selected),retained:selected.length,limit:500,payloadAvailable:!!lastPayload&&(!story||lastPayload.story===story),payloadId:lastPayload&&(!story||lastPayload.story===story)?lastPayload.id:null};
 }
 async function search(story,{model='',structure='all',offset=0}={}){
  const all=(await rows()).filter(r=>(!story||r.story===story)&&['send','reply','regenerate','continue','opening'].includes(r.mode));
  const needle=model.trim().toLowerCase();
  const observed=r=>r.integrity?.stored?.structure?.status??(!r.integrity?.fragment?r.integrity?.provider?.structure?.status:null)??'unknown';
  const matched=all.filter(r=>(!needle||String(r.model??'').toLowerCase().includes(needle))&&(structure==='all'||(structure==='incomplete'?['incomplete','malformed'].includes(observed(r)):structure==='unknown'? !['complete','incomplete','malformed'].includes(observed(r)):observed(r)===structure)));
  return {rows:matched.slice(offset,offset+30),total:matched.length,retained:all.length,offset,next:offset+30<matched.length?offset+30:null};
 }
 // Explicit, one-shot, in-memory capture for this story only. Never written to
 // the audit ledger or included in regular diagnostic exports.
 function armRawResponse(story){rawTicket++;rawCapture=null;rawPending=null;rawArm={story,ticket:rawTicket};return rawResponseStatus(story)}
 function clearRawResponse(story){if(rawArm?.story===story||rawCapture?.story===story||rawPending?.story===story){rawTicket++;rawArm=null;rawCapture=null;rawPending=null}return rawResponseStatus(story)}
 function rawResponseStatus(story){return {armed:rawArm?.story===story,pending:rawPending?.story===story,available:rawCapture?.story===story,id:rawCapture?.story===story?rawCapture.id:null}}
 function rawResponse(story){return rawCapture?.story===story?rawCapture:null}
 function rawResponseObserver(row,config){
  if(!row||rawArm?.story!==row.story||row.protocol!=='openai'||config.stream||config.originalCustom)return null;
  const ticket=rawArm.ticket;rawArm=null;rawPending={story:row.story,id:row.id};
  return (body,meta)=>{
   if(ticket!==rawTicket||typeof body!=='string'||meta.bytes>8*1024*1024)return;
   let text=body;
   // Do not include outgoing credentials even if a broken proxy echoes them.
   const key=config.key;if(typeof key==='string'&&key.length){for(const form of new Set([key,JSON.stringify(key).slice(1,-1)]))if(form)text=text.split(form).join('[REDACTED_CREDENTIAL]')}
   rawPending=null;rawCapture={format:'Starlight Raw HTTP Response v1',id:row.id,story:row.story,model:row.model,protocol:row.protocol,transport:'native',capturedAt:new Date().toISOString(),httpStatus:meta.status,contentType:meta.contentType,receivedBytes:meta.bytes,credentialRedacted:text!==body,body:text};
  };
 }
 function payload(story){return lastPayload&&lastPayload.story===story?lastPayload:null}
 async function record(id){
  if(typeof id!=='string'||!/^[0-9]{13}-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))return null;
  try{const row=JSON.parse(await readFile(path(id),'utf8'));return row.id===id&&row.status==='saved'?row:null}catch(e){if(e.code==='ENOENT')return null;throw e}
 }
 return {begin,finish,list,search,payload,record,calculatePrecision,cancelPrecision,armRawResponse,clearRawResponse,rawResponseStatus,rawResponse,rawResponseObserver};
}
