import {primaryProse} from './audit-source-packet.js';
import {createHash} from 'node:crypto';
import {responseShape} from './response-integrity.js';
import {providerBody,requestCompletion} from './gateway/index.js';
import {observeRawOpenAIResponse} from './gateway/openai.js';
import {sillyUpstreamFetch} from './silly-upstream.js';
export {requestCompletion} from './gateway/index.js';
export {sse} from './gateway/transport.js';
import {providerOptions} from '../public/provider-options.js';
import {reasoningLevels,officialGemini4,reasoningOffMode,gemini4} from '../public/reasoning-capabilities.js';
import {utilityDefaults} from '../public/utility-prompts.js';
import {resolveModelEndpoint} from './model-catalog.js';
import {LibraryError} from './library-store.js';
import {requestShape,comparisonContext} from './observatory.js';
import {createConsoleTrace} from './console-trace.js';
import {writeDiagnosticConsole} from './console-output.js';
import {recoverableInterruption} from './recovery-vault.js';
import {normalizePromptMode,postProcessMessages} from './prompt-postprocessing.js';
import {profilePromptMode} from '../public/prompt-transport.js';
import {recordModelHealth} from './model-health.js';
import {cognitiveReserve,cognitiveCompletion} from './cognitive-tools.js';
 // Select the memory actually included by the compiler, not the current
 // Chronicle or rejected candidates. Keep the exact historical block text.
 export function createMemoryDelivery(preview,generationMode){
  if(!preview?.memory)return null;
  const entries=[];
  for(const [i,source] of (preview.trace??[]).entries()){
   const text=preview.messages?.[i]?.content;
   if(typeof source.source!=='string'||!source.source.startsWith('memory:')||typeof text!=='string'||!text)continue;
   entries.push({source:source.source,role:source.role,tokens:source.estimatedTokens??null,text,confirmed:false});
  }
  if(typeof preview.memorySummaryMacro==='string'&&preview.memorySummaryMacro)entries.push({source:'memory:summary:macro',role:null,tokens:preview.savings?.summary?.tokens??null,text:preview.memorySummaryMacro,confirmed:false});
  const relevance=preview.memory.evidence?.relevanceSnapshot,awakening=preview.memory.awakening;
  return {mode:preview.memory.mode,generationMode,wireObserved:false,entries,...(relevance?.version===1?{relevance:structuredClone(relevance)}:{}),...(awakening?.version===1?{awakening:structuredClone(awakening)}:{}),...(preview.memory.narrativeLoops?{narrativeLoops:{version:1,...preview.memory.narrativeLoops}}:{}),...(preview.memory.prevolumeNotes?{noteChest:{version:1,indexedRows:preview.memory.prevolumeNotes.indexedRows,annotatedLines:preview.memory.prevolumeNotes.annotatedLines,parsed:preview.memory.prevolumeNotes.parsed,selected:preview.memory.prevolumeNotes.selected,retained:preview.memory.prevolumeNotes.retained??0,retentionDeferred:preview.memory.prevolumeNotes.retentionDeferred??0,rejected:preview.memory.prevolumeNotes.rejected,tokens:preview.memory.prevolumeNotes.tokens,selectedSources:structuredClone(preview.memory.prevolumeNotes.selectedSources??[])}}:{})};
 }
 // Inspect only provider text fields. Never persist the payload or credentials.
 export function confirmMemoryDelivery(delivery,body){
  if(!delivery||typeof body!=='string')return;
  let p;try{p=JSON.parse(body)}catch{return}
  if(!p||typeof p!=='object')return;
  const texts=[];
  function add(v){if(typeof v==='string')texts.push(v);else if(Array.isArray(v))for(const part of v)add(part);else if(v&&typeof v==='object'&&typeof v.text==='string')texts.push(v.text)}
  for(const m of Array.isArray(p.messages)?p.messages:[])add(m.content);
  add(p.system);add(p.systemInstruction?.parts);
  for(const m of Array.isArray(p.contents)?p.contents:[])add(m.parts);
  if(!texts.length)return;
  delivery.wireObserved=true;
  for(const e of delivery.entries)if(texts.some(t=>t.includes(e.text)))e.confirmed=true;
 }

export function proxyCacheHeaders(headers){
 const out={};
 for(const [header,key] of [['x-proxy-cache-read-tokens','readTokens'],['x-proxy-cache-write-tokens','writeTokens'],['x-proxy-cost-usd','costUsd']]){
  const raw=headers.get(header);if(raw===null||!/^\d+(?:\.\d+)?$/.test(raw))continue;
  const n=Number(raw);if(Number.isFinite(n)&&n>=0&&(key==='costUsd'||Number.isSafeInteger(n)))out[key]=n;
 }
 return out;
}
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function connection(body){
 if(!body||typeof body!=='object')fail('Connection required');
 let url;try{url=new URL(body.endpoint)}catch{fail('Invalid endpoint')}
 if(url.username||url.password||url.search||url.hash||!(url.protocol==='https:'||url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))fail('Use HTTPS or local HTTP; no credentials in URL');
 const selected=resolveModelEndpoint(body);url=selected.url;const protocol=selected.protocol;
 const path=url.pathname.replace(/\/+$/,'');if(protocol==='openai')url.pathname=path.endsWith('/chat/completions')?path:path+'/chat/completions';else if(protocol==='anthropic')url.pathname=path+'/messages';else {if(!/^[a-zA-Z0-9._-]+$/.test(body.model||''))fail('Invalid Gemini model ID');url.pathname=path+'/models/'+body.model+':'+(body.stream!==false?'streamGenerateContent':'generateContent');if(body.stream!==false)url.searchParams.set('alt','sse')}
 if(typeof body.model!=='string'||!body.model.trim()||body.model.length>200)fail('Model required');
 if(typeof body.key!=='string'||body.key.length>8192||/[\r\n]/.test(body.key))fail('Invalid API key');
 if(!body.key&&!body.keyless)fail('API key required or explicitly select keyless server');
 const params={};for(const [k,min,max] of [['temperature',0,2],['top_p',0,1],['frequency_penalty',-2,2],['presence_penalty',-2,2]])if(body[k]!==undefined&&body[k]!==''){if(!finite(body[k],min,max))fail('Invalid '+k);params[k]=body[k]}
 // SillyTavern Custom requests token probabilities independently of the preset.
 if(protocol==='openai'&&body.requestTokenProbabilities===true){
  params.logprobs=true;
  params.top_logprobs=5;
 }
 const effort=body.reasoning??'',thinkingOff=effort==='off'?reasoningOffMode(body.model,protocol,url):'';
 if(effort==='off'&&!thinkingOff)fail('Reasoning Off is unsupported for this model or route; choose Auto',422);
 if(effort!==''&&effort!=='auto'&&effort!=='off'){
  if(!reasoningLevels(body.model,protocol).includes(effort))fail('Reasoning effort '+effort+' is unsupported for this model or route; choose Auto',422);
  params.reasoning_effort=effort;
 }
 if(officialGemini4(body.model,url)){delete params.temperature;delete params.top_p}
 const noSampling=officialGemini4(body.model,url)||/gemini-3\.[678]-flash|gemini-3\.5-flash-lite/i.test(body.model);
 const geminiOptions={};if(protocol==='gemini'){
  if(!noSampling&&body.top_k!==undefined&&body.top_k!==''){if(!Number.isSafeInteger(body.top_k)||body.top_k<1||body.top_k>2147483647)fail('Invalid Top K');geminiOptions.topK=body.top_k}
  if(body.seed!==undefined&&body.seed!==''){if(!Number.isSafeInteger(body.seed)||body.seed<0||body.seed>2147483647)fail('Invalid Seed');geminiOptions.seed=body.seed}
  if(body.stopSequences!==undefined){if(!Array.isArray(body.stopSequences)||body.stopSequences.length>5||body.stopSequences.some(s=>typeof s!=='string'||!s.length||s.length>256))fail('Invalid Stop Sequences');if(body.stopSequences.length)geminiOptions.stopSequences=[...body.stopSequences]}
  if(noSampling){delete params.temperature;delete params.top_p}
 }
 const options=providerOptions(body.model,protocol),imageQuality=options.imageQuality.includes(body.imageQuality)?body.imageQuality:'',requestReasoning=body.requestReasoning===true&&options.thoughtSummary&&!thinkingOff,webSearch=body.webSearch===true&&options.webSearch;
 if(options.verbosity&&['low','medium','high'].includes(body.verbosity))params.verbosity=body.verbosity;
 return {url,protocol,promptPostProcessing:body.profileId?profilePromptMode(body.promptPostProcessing,LibraryError):body.promptPostProcessing==='preset'?'preset':normalizePromptMode(body.promptPostProcessing),inheritPresetSettings:typeof body.inheritPresetSettings==='boolean'?body.inheritPresetSettings:undefined,adaptSystem:body.adaptSystem===true,model:body.model.trim(),key:body.key,params,imageQuality,requestReasoning,saveReasoning:body.saveReasoning!==false,thinkingOff,webSearch,geminiOptions,geminiSafety:body.geminiSafety,stream:body.stream!==false,media:body.media===true,usage:body.usage===true};
}
// Memory jobs must never inherit optional research or presentation tools from RP profiles.
// Enforce this at the server boundary, including callers that bypass the browser.
export function auxiliaryConnection(body,overrides={}){
 const config=connection({...body,...overrides,requestTokenProbabilities:false,media:false,webSearch:false,requestReasoning:false,saveReasoning:false,verbosity:'',imageQuality:''});
 if(config.promptPostProcessing==='preset')config.promptPostProcessing='none';
 return config;
}
// Auxiliary memory effort is independent from the interactive RP profile.
export const MEMORY_REASONING_DEFAULTS=Object.freeze({chronicle:'medium',epoch:'medium',extraction:'low',audit:'low'});
export function memoryConnection(body,stage,policy={},overrides={}){
 const desired=policy?.[stage]??MEMORY_REASONING_DEFAULTS[stage]??'auto';
 if(!['auto','inherit','low','medium','high','xhigh'].includes(desired))fail('Invalid memory reasoning setting');
 if(desired==='inherit')return auxiliaryConnection(body,overrides);
 const {protocol}=resolveModelEndpoint(body);
 const known=!!gemini4(body.model)||protocol==='openai'&&(/^(?:gpt-5(?:[.:-]|$)|o[134](?:-|$))/i.test(body.model??'')||reasoningLevels(body.model,protocol).includes(body.reasoning));
 const reasoning=known&&reasoningLevels(body.model,protocol).includes(desired)?desired:'auto';
 return auxiliaryConnection(body,{...overrides,reasoning});
}
export function createGeneration(narrative,spectrum,identity,fetcher=fetch,observatory=null,consoleWriter=writeDiagnosticConsole,vault=null){
 let running=false;
 // Pure request preparation is shared with local swipe inspection. No provider,
 // credentials, ledger writes, recovery jobs or story commits in this phase.
 async function prepare(body,signal,trace,stage,foreground=false){
   const config=connection(body.connection),mode=body.mode??'send';
   if(!['send','reply','regenerate','continue','opening','impersonate'].includes(mode))fail('Invalid generation mode');
   const snap=await narrative.snapshot(body.story);if(snap.revision!==body.revision)fail('Story changed; reopen',409);if(snap.assistant||body.message!==undefined)config.webSearch=false;
   if(body.message!==undefined&&(mode!=='continue'||typeof body.message!=='string'||!snap.rowIds?.includes(body.message)))fail('Invalid continuation target',409);
   const draft=typeof body.draft==='string'?body.draft:'';
   if(mode==='impersonate'){if(snap.assistant||snap.lastRole!=='assistant'||draft.trim())fail('Impersonate requires a narrator reply and no sent draft',409);config.webSearch=false;config.media=false;}
   if(mode==='opening'&&(snap.messages!==0||snap.assistant||!snap.identity?.character))fail('Opening requires an empty character story',409);
   if(mode==='send'&&!draft.trim())fail('Write a message first');
   if(mode==='reply'&&snap.lastRole!=='user')fail('Last message must be a user message',409);
   stage('compiler');const preview=await spectrum.preview({story:snap.id,revision:snap.revision,draft:mode==='send'?draft:mode==='continue'&&snap.assistant?utilityDefaults.continue:'',generationMode:mode,...(body.message!==undefined?{message:body.message}:{}),swipe:mode==='regenerate'&&body.swipe===true,protocol:config.protocol,magic:body.magic,macroRuntime:body.macroRuntime,webSearch:config.webSearch,tokenizerModel:config.model,promptPostProcessing:config.promptPostProcessing,inheritPresetSettings:config.inheritPresetSettings},{signal,foreground});
   if(signal.aborted)throw signal.reason;
   const expectedPreset=body.connection.presetGenerationRevision;if(expectedPreset&&(preview.versions?.preset?.id!==expectedPreset.id||preview.versions?.preset?.revision!==expectedPreset.revision))fail('Настройки пресета изменились. Повтори генерацию.',409);
   if(preview.blocked){
    trace?.log('COMPILER BLOCKED',{warnings:preview.warnings,budget:preview.budget});
    const warnings=(Array.isArray(preview.warnings)?preview.warnings:[]).map(w=>String(w).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,300)).map(w=>config.key?w.split(config.key).join('[redacted]'):w);
    const reasons=warnings.slice(0,10);if(warnings.length>10)reasons.push('+'+(warnings.length-10)+' more in Prompt Inspector');
    const budget=preview.budget??{};
    if(!reasons.length&&Number.isFinite(budget.mandatory)&&Number.isFinite(budget.available)&&budget.mandatory>budget.available)reasons.push('Mandatory layers exceed context budget ('+budget.mandatory+' / '+budget.available+' tokens)');
    if(!reasons.length)reasons.push('No safe prompt could be assembled; inspect the context budget and history markers');
    fail('Prompt Inspector · '+reasons.join(' · '),422)
   }
   stage('prepare request');
   if(config.protocol==='openai'&&preview.transport?.sampling){
    const {seed,...sampling}=preview.transport.sampling;
    const options={...body.connection};
    for(const [key,value] of Object.entries(sampling))if(options[key]==null||options[key]==='')options[key]=value;
    config.params=connection(options).params;
    if(seed!==undefined)config.params.seed=seed;
   }
   // Preset format and the message post-processing choice are independent.
    config.customPreset=config.protocol==='openai'&&!!preview.versions?.preset&&(preview.stPreset===true||config.inheritPresetSettings===true||config.inheritPresetSettings===undefined&&preview.transport?.sampling!=null);
   const requestedPromptMode=config.promptPostProcessing;
    // Resolve only inherited mode via the compiler. Explicit profile mode wins.
    if(requestedPromptMode==='preset'&&preview.transport?.mode==null)fail('Compiler did not resolve preset Prompt Post-Processing',422);
    config.promptPostProcessing=requestedPromptMode==='preset'?normalizePromptMode(preview.transport.mode):requestedPromptMode;
    trace?.log('PROMPT POST-PROCESSING',{requested:requestedPromptMode,resolved:config.promptPostProcessing,compiledMessages:preview.messages.length});
   config.squashBoundaries=preview.transport?.squashBoundaries;
   config.promptNames=preview.promptNames;
   const messages=preview.messages.map(m=>({...m}));
   const cognitive=mode!=='impersonate'&&body.message===undefined&&body.cognitiveTools===true&&!snap.assistant;
   if(cognitive&&(config.protocol!=='openai'||config.stream||config.media||config.webSearch))fail('Cognitive Tools: requires non-streaming OpenAI-compatible route, without media or web search',422);
   if(cognitive&&(!Number.isFinite(preview.budget.available)||preview.budget.available-preview.budget.estimated<cognitiveReserve))fail('Cognitive Tools: insufficient spare context (8192 tokens reserved)',422);
   config.cognitiveOffer=cognitive;
   // Explicit transport selection; existing profiles and native protocols retain their wire contract.
   config.originalCustom=process.env.STARLIGHT_GATEWAY==='silly-custom'&&config.protocol==='openai'&&!snap.assistant;
   if(config.originalCustom&&cognitive)fail('Original Custom transport does not support Cognitive Tools',422);
   let mediaCount=0;
   if(config.media&&body.allowMedia===true){
    const hashes=snap.identity?.media??[];if(hashes.length>4)fail('Select up to four images for a request');
    const parts=[];let bytes=0;
    for(const h of hashes){const a=await identity.asset(h);bytes+=a.bytes.length;if(bytes>8*1024*1024)fail('Inline media exceeds 8 MiB');parts.push({type:'image_url',image_url:{url:'data:'+a.type+';base64,'+a.bytes.toString('base64'),...(config.protocol==='openai'&&config.imageQuality?{detail:config.imageQuality}:{})}})}
    if(parts.length){const target=messages.findLast(m=>m.role==='user');if(!target)fail('Inline media requires a user message');target.content=[{type:'text',text:target.content},...parts];mediaCount=parts.length}
   }
   if((await narrative.snapshot(snap.id)).revision!==snap.revision)fail('Story changed before sending',409);
   if(signal.aborted)throw signal.reason;
   return {config,snap,draft,mode,preview,messages,mediaCount};
 }
 async function previewSwipe(input,{signal=new AbortController().signal}={}){
  const body={story:input.story,revision:input.revision,mode:'regenerate',swipe:true,magic:input.magic,macroRuntime:input.macroRuntime,
   connection:{...input.connection,key:'',keyless:true,consoleTrace:false}};
  const {config,snap,preview,messages}=await prepare(body,signal,null,()=>{});
  if(config.media&&snap.identity?.media?.length)fail('Для чата с вложениями используй отправленный payload.',422);
  return {body:JSON.stringify(providerBody(config,messages,preview.settings.output)),transport:config.originalCustom?'silly-custom-pre-router':'native',
   ...comparisonContext(config,preview,true),providerSent:false};
 }
 async function generate(body,signal,emit,{beforeProvider=async()=>{},commitDraft=null,draftProvenance=null,phase=()=>{}}={}){
  if(running)fail('A generation is already running',409);running=true;let audit=null,observedUsage=null,result=null,stage='connection',diagnostic=null,healthConfig=null,recovery=null;
  // The selected profile is captured with the request, not looked up when
  // copying a historical variant. Never retain the connection object.
  const generationConnectionProfile=typeof body?.connection?.profileId==='string'&&body.connection.profileId&&typeof body.connection.name==='string'?body.connection.name.replace(/[\r\n\x00-\x1f\x7f]/g,' ').trim().slice(0,160)||null:null;
  const trace=createConsoleTrace({enabled:body?.connection?.consoleTrace===true,key:typeof body?.connection?.key==='string'?body.connection.key:'',write:consoleWriter,requestedReasoning:body?.connection?.reasoning});
  try{
   phase('snapshot');const {config,snap,draft,mode,preview,messages,mediaCount}=await prepare(body,signal,trace,value=>{stage=value;phase(value==='prepare request'?'prepare-request':value)},true);
   healthConfig=config;
   const memoryDelivery=createMemoryDelivery(preview,mode);
   emit({type:'request',model:config.model,estimated:preview.budget.estimated,mediaCount});
   let providerStart=null,genStarted=null;
   if(vault&&mode!=='impersonate'){recovery=vault.begin({story:snap.id,revision:snap.revision,mode,draft,...(body.message!==undefined?{message:body.message}:{}),title:snap.title,model:config.model,warning:()=>emit({type:'vault-warning'})});emit({type:'vault',id:recovery.id})}
   diagnostic={promptPostProcessing:config.promptPostProcessing,model:config.model===config.key?'[redacted]':config.model.replace(/[^a-zA-Z0-9._:/-]/g,'?').slice(0,200),protocol:config.protocol,mode,stream:config.stream,usage:config.usage,maxOutput:preview.settings.output,estimatedInput:preview.budget.estimated,tokenizer:preview.budget.tokenizerStatus??'estimate',mediaCount,httpStatus:null};
   const auditedFetch=async(url,options)=>{
    phase('audit');
    if(!config.originalCustom)confirmMemoryDelivery(memoryDelivery,options.body);
    if(observatory&&!config.originalCustom){
     if(audit){await observatory.finish(audit,'completed',observedUsage,{finish:'tool_calls'}).catch(()=>{});audit=null;observedUsage=null}
     audit=await observatory.begin({config,story:snap.id,revision:snap.revision,mode,preview,mediaCount,swipe:mode==='regenerate'&&body.swipe===true},options.body);
     if(signal.aborted)throw signal.reason;
     emit({type:'audit',id:audit.id});
    }
    stage='provider';
    // Use the serialized request, since post-processing and native conversion can change roles.
    const shape=audit?.shape??requestShape(JSON.parse(options.body),config.protocol);
    diagnostic.roles=shape.roles;diagnostic.params=shape.parameters;diagnostic.transport=config.originalCustom?'silly-custom-pre-router':'native';
    if(config.originalCustom)trace?.log('TRANSPORT',{route:'SillyTavern original Custom router',payload:'waiting for wire capture'});else trace?.request(options.body);
    if(providerStart===null){phase('provider-receipt');signal.throwIfAborted();await beforeProvider();signal.throwIfAborted()}
    providerStart??=performance.now();genStarted??=new Date().toISOString();
    const onWire=async actual=>{
     if(typeof actual!=='string'){diagnostic.transport='silly-custom-wire-unavailable';trace?.log('TRANSPORT',{payload:'Actual provider body unavailable'});return}
     confirmMemoryDelivery(memoryDelivery,actual);
     diagnostic.transport='silly-custom-wire';const shape=requestShape(JSON.parse(actual),config.protocol);
     diagnostic.roles=shape.roles;diagnostic.params=shape.parameters;trace?.request(actual);
     if(observatory){
      try{audit=await observatory.begin({config,story:snap.id,revision:snap.revision,mode,preview,mediaCount,swipe:mode==='regenerate'&&body.swipe===true,transport:'silly-custom-wire'},actual);emit({type:'audit',id:audit.id})}
      catch{trace?.log('OBSERVATORY',{note:'Wire audit could not be saved'})}
     }
    };
    const rawObserver=observatory?.rawResponseObserver?.(audit,config);
    phase('provider-wait');const response=await (config.originalCustom?sillyUpstreamFetch(url,options,{onWire}):fetcher(url,options));
    phase('provider-headers');if(rawObserver)observeRawOpenAIResponse(response,rawObserver);
    diagnostic.httpStatus=response.status;
    if(audit){
      audit.httpStatus=response.status;
      audit.proxyCache=proxyCacheHeaders(response.headers);
     }
    trace?.log('HTTP',{status:response.status});
    return response;
   };
   const emittedHash=createHash('sha256');let emittedChars=0,emittedChunks=0,firstDeltaMs=null,lastDeltaMs=null;
   const output=e=>{trace?.delta(e);if(e.type==='delta'){recovery?.append(e.text);if(typeof e.text==='string'&&e.text.length){const ms=providerStart===null?null:Math.max(0,Math.round(performance.now()-providerStart));if(firstDeltaMs===null){phase('first-delta');firstDeltaMs=ms}lastDeltaMs=ms;emittedChars+=e.text.length;emittedChunks++;emittedHash.update(e.text,'utf16le')}}emit(e)};
   if(config.cognitiveOffer){
    const wire=postProcessMessages(messages,config.promptPostProcessing,config.promptNames,config.squashBoundaries);
    result=await cognitiveCompletion({config,messages:wire,max:preview.settings.output,signal,emit:output,context:{story:snap,documents:spectrum.documents},
     complete:(c,m,max,s,send)=>requestCompletion(c,m,max,s,send,auditedFetch,u=>{observedUsage=u;trace?.usage(u)}),
     onRound:first=>{observedUsage=first.usage}
    });
   }else result=await requestCompletion(config,messages,preview.settings.output,signal,output,auditedFetch,u=>{observedUsage=u;trace?.usage(u)});
   recordModelHealth(config,{success:true,httpStatus:diagnostic?.httpStatus});trace?.response(result);stage='save';phase('save');
   if(signal.aborted)throw signal.reason;
   if(mode==='impersonate'){
    // Do not commit generation, update lore/macros, or write a memory delivery.
    // Accept only visible prose; reject empty/incomplete or technical output.
    const prose=primaryProse({mes:result.text}).replaceAll('\u2800',' ').trim();
    if(!prose||/^\s*\//u.test(prose)||Buffer.byteLength(prose)>1024*1024||['length','MAX_TOKENS','max_tokens'].includes(result.finish)||/<!--|<\/?(?:en|ru|mobile_header|details|summary)\b|\[CURRENT POSES|SC_(?:MEMORY|WORLD_DELTA)/iu.test(prose))fail('Имперсонейт вернул не обычный текст реплики. Черновик не изменён.',422);
    if(!commitDraft)fail('Draft-only commit unavailable',500);
    const record=await commitDraft(snap,prose,signal,result.model||config.model);
    if(audit)await observatory.finish(audit,'completed',result.usage,{finish:result.finish}).catch(()=>{});
    emit({type:'draft-ready',story:snap.id,revision:snap.revision,draft:record});
    return {id:snap.id,revision:snap.revision,draftReady:true};
   }
   const generationMs=providerStart===null?null:Math.max(0,Math.round(performance.now()-providerStart));
   const genFinished=genStarted===null?null:new Date().toISOString();
   const integrity={fragment:mode==='continue',provider:responseShape(result.text),emittedChars,emittedChunks,firstDeltaMs,lastDeltaMs,emittedMatchesResult:config.cognitiveOffer?null:emittedHash.digest('hex')===createHash('sha256').update(result.text,'utf16le').digest('hex'),transport:result.transportMetrics??null,stored:null,regexChanged:null,saveMs:null};
   const saveStarted=performance.now();
   let memoryTraceRef=null;
   if(memoryDelivery&&typeof narrative.saveMemoryDelivery==='function')try{memoryTraceRef=await narrative.saveMemoryDelivery(memoryDelivery)}catch{trace?.log('MEMORY DELIVERY',{note:'Historical snapshot unavailable; generation preserved'})}
   if(signal.aborted)throw signal.reason;
   const saved=await narrative.commitGeneration(snap.id,{observeStored:(value,changed)=>{integrity.stored=responseShape(value);integrity.regexChanged=changed},revision:snap.revision,mode,...(body.message!==undefined?{message:body.message}:{}),recoveryId:recovery?.id,draft:preview.storedDraft??draft,draftProvenance:mode==='send'?draftProvenance:null,draftPrepared:typeof preview.storedDraft==='string',loreEffects:preview.loreEffects,macroVariables:preview.macroVariables,firstIncludedMessageId:preview.firstIncludedMessageId,elasticState:preview.budget?.memoryBudget?.elastic?.state??null,result:{...result,generationMs,genStarted,genFinished,auditId:audit?.id??null,generationMode:mode,generationPreset:preview.generationPreset??null,generationIdentity:preview.generationIdentity??null,generationConnectionProfile,memoryTraceRef}});
   integrity.saveMs=Math.max(0,Math.round(performance.now()-saveStarted));
   let globalVariableWarning=false;
   if(body.message===undefined&&preview.globalVariableChanges!==null&&preview.globalVariableChanges!==undefined){
    try{await spectrum.variableStore.save({revision:preview.versions.variableRevision,values:preview.globalVariableChanges})}catch{globalVariableWarning=true;trace?.log('GLOBAL VARIABLES NOT SAVED',{reason:'revision conflict or storage error'})}
   }
   await recovery?.committed();recovery=null;
   if(audit)audit.reportedModel=result.reportedModel;
   if(audit)await observatory.finish(audit,'saved',result.usage,{savedRevision:saved.revision,finish:result.finish,integrity}).catch(()=>{});
   phase('saved');trace?.log('INTEGRITY',integrity);
   trace?.log('SAVED',{revision:saved.revision,generationMs});emit({type:'saved',story:saved.id,revision:saved.revision,model:result.model,usage:result.usage,finish:result.finish,...(globalVariableWarning?{globalVariableWarning:true}:{})});
   return saved;
  }catch(e){phase('error');if(recovery){const recoverable=stage==='save'||recoverableInterruption(e,signal);if(recoverable&&e&&typeof e==='object')e.vaultRecoverable=true;await recovery.finish(recoverable&&body.message===undefined?'interrupted':'copy-only',e?.providerOutcome?'provider-block':body.message!==undefined?'historical-target':'nonrecoverable');recovery=null}if(stage==='provider'&&healthConfig&&!signal.aborted)recordModelHealth(healthConfig,{success:false,httpStatus:diagnostic?.httpStatus});trace?.error(e,stage,signal.aborted);if(!trace&&!signal.aborted){try{consoleWriter('[Starlight · GENERATION ERROR] '+JSON.stringify({stage,...diagnostic,detail:diagnostic?.httpStatus>=400?'Provider rejected request; enable Console Trace for full details':'Generation failed; enable Console Trace for full details'}))}catch{}}if(audit)await observatory.finish(audit,signal.aborted?'stopped':'error',result?.usage??observedUsage,!signal.aborted&&['structured_refusal','provider_block','empty_response'].includes(e?.providerOutcome)?{providerOutcome:e.providerOutcome}:{}).catch(()=>{});throw e}finally{running=false}
 }
 return Object.assign(generate,{previewSwipe});
}

