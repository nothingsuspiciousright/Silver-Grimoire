// Gemini protocol-specific request and response adapter.
import {fail,providerOutcome,providerStreamFailure,nativeResponse,emptyResponseDiagnostic} from './transport.js';
import {safeReferences} from '../../public/provider-options.js';
import {convertNative} from './native.js';
import {geminiSafetySettings} from '../../public/gemini-safety.js';
import {gemini4} from '../../public/reasoning-capabilities.js';
export function buildPayload(c,messages,max){
 const {system,turns}=convertNative(c,messages);
 const generationConfig={maxOutputTokens:max,...c.geminiOptions};for(const [a,b] of [['temperature','temperature'],['top_p','topP'],['frequency_penalty','frequencyPenalty'],['presence_penalty','presencePenalty']])if(c.params[a]!==undefined)generationConfig[b]=c.params[a];
  if(c.params.reasoning_effort){if(!gemini4(c.model)?.levels.includes(c.params.reasoning_effort))fail('Unsupported Gemini thinking level; choose Auto',422);generationConfig.thinkingConfig={thinkingLevel:c.params.reasoning_effort}}
  if(c.thinkingOff==='gemini-budget-zero')generationConfig.thinkingConfig={thinkingBudget:0};
  if(c.requestReasoning&&!c.thinkingOff)generationConfig.thinkingConfig={...generationConfig.thinkingConfig,includeThoughts:true};
  if(c.imageQuality&&turns.some(t=>t.parts.some(p=>p.inlineData)))generationConfig.mediaResolution='MEDIA_RESOLUTION_'+c.imageQuality.toUpperCase();
  const safetySettings=geminiSafetySettings(c.geminiSafety);
  return {contents:turns,generationConfig,safetySettings,...(system.length?{systemInstruction:{parts:system.map(text=>({text}))}}:{})};
}
export async function complete(c,payload,signal,emit,fetcher=fetch,onUsage=()=>{}){
 let text='',reasoning='',finish=null,usage={},model=c.model,reportedModel='missing',done=false,references=[],reasoningEvents=0,reasoningChars=0;
 const cacheAudit={events:0,cacheEvents:0,first:null,last:null,changes:0,lastEventHasCache:false};
 function cite(citation){if(c.webSearch&&citation?.type==='web_search_result_location')references=safeReferences([...references,{url:citation.url,title:citation.title}])}
 function put(s,thought=false){if(typeof s!=='string')return;if(thought){if(s.length){reasoningEvents++;reasoningChars+=s.length}if(c.saveReasoning!==false)reasoning+=s}else{text+=s;emit({type:'delta',text:s})}if(text.length+reasoning.length>2000000)fail('Provider output limit',502)}

 function consume(v){
  if(!v||typeof v!=='object'||Array.isArray(v))fail('Invalid provider response object',502);
   const u=v.usageMetadata??{};
   if(v.usageMetadata&&typeof v.usageMetadata==='object'){cacheAudit.events++;const n=u.cachedContentTokenCount;cacheAudit.lastEventHasCache=Number.isSafeInteger(n)&&n>=0;if(cacheAudit.lastEventHasCache){cacheAudit.cacheEvents++;if(cacheAudit.first===null)cacheAudit.first=n;if(cacheAudit.last!==null&&cacheAudit.last!==n)cacheAudit.changes++;cacheAudit.last=n;}}
   for(const [k,n] of [['prompt_tokens',u.promptTokenCount],['completion_tokens',u.candidatesTokenCount],['total_tokens',u.totalTokenCount],['cached_tokens',u.cachedContentTokenCount],['reasoning_tokens',u.thoughtsTokenCount],['tool_input_tokens',u.toolUsePromptTokenCount]])if(Number.isSafeInteger(n)&&n>=0)usage[k]=n;
   if(Object.keys(usage).length)onUsage({...usage,cacheAudit:{...cacheAudit}});
   if(v.error||v.type==='error')providerStreamFailure(v,{partial:c.stream&&!!text.trim(),finish});
   if(v.promptFeedback?.blockReason)providerOutcome('Provider blocked request','provider_block');
   const candidate=v.candidates?.[0];for(const part of candidate?.content?.parts??[]){if(part.functionCall)fail('Tool calls unsupported',502);put(part.text,part.thought===true)}
   if(candidate?.finishReason)finish=candidate.finishReason;if(v.modelVersion){model=String(v.modelVersion).slice(0,200);reportedModel=v.modelVersion===c.model?'same':'different'}

 }
 await nativeResponse(c,payload,signal,fetcher,consume,()=>done||!!finish);
 signal.throwIfAborted();
 if(['SAFETY','RECITATION','BLOCKLIST','PROHIBITED_CONTENT','SPII','refusal'].includes(finish))providerOutcome('Provider did not finish normally: '+finish,'provider_block');
 if(finish&&!['STOP','MAX_TOKENS','end_turn','max_tokens','stop_sequence','stop'].includes(finish))fail('Provider did not finish normally: '+finish,502);
 if(!text.trim())providerOutcome('Provider did not finish normally: '+(finish??'empty'),'empty_response',emptyResponseDiagnostic(finish,{textChars:text.length,reasoningEvents,reasoningChars}));
 return {text,reasoning,model,reportedModel,usage:Object.keys(usage).length?{...usage,cacheAudit:{...cacheAudit}}:null,finish:finish??'done',references};
}