// OpenAI-compatible protocol adapter (native Starlight extraction).
import {fail,providerOutcome,providerStreamFailure,usageOf,sse,providerFailure,emptyResponseDiagnostic} from './transport.js';
import {cognitiveDefinitions} from '../cognitive-tools.js';
// Opt-in observation of the same bounded JSON body that the parser reads.
 // No cloned stream, additional HTTP request or change to extraction policy.
 const rawObservers=new WeakMap();
 export function observeRawOpenAIResponse(response,observer){
  if(response&&typeof observer==='function')rawObservers.set(response,observer);
 }
export function buildPayload(config,messages,maxTokens){
 const {temperature,presence_penalty,frequency_penalty,top_p,seed,...extra}=config.params;
 const payload={messages,model:config.model,temperature,max_tokens:maxTokens,stream:config.stream,presence_penalty,frequency_penalty,top_p,seed,...extra};if(config.stream&&config.usage)payload.stream_options={include_usage:true};
 if(config.cognitiveOffer){payload.tools=cognitiveDefinitions();payload.tool_choice='auto';payload.parallel_tool_calls=false}
 return payload;
}
export async function complete(config,payload,signal,emit,fetcher=fetch,onUsage=()=>{}){
 signal.throwIfAborted();

 // SillyTavern Custom negotiates streaming via the JSON flag and uses node-fetch's wildcard Accept.
 const headers={'Content-Type':'application/json','Accept':config.customPreset?'*/*':config.stream?'text/event-stream':'application/json'};if(config.key)headers.Authorization='Bearer '+config.key;
 const start=performance.now(),elapsed=()=>Math.max(0,Math.round(performance.now()-start));
 const transport={httpMs:null,receivedBytes:0,events:0,textChunks:0,firstTextMs:null,lastTextMs:null,finishMs:null,endMs:null,endSignal:null,nonStringContent:0,explicitFinish:false,lastByteMs:null,lastEventMs:null,reasoningEvents:0,reasoningChars:0,lastReasoningMs:null,alternateTextEvents:0,alternateTextChars:0,usageEvents:0,emptyEvents:0};
 let response;try{response=await fetcher(config.url,{method:'POST',headers,body:JSON.stringify(payload),redirect:'error',signal})}catch(e){if(signal.aborted)throw e;fail('Connection failed (network, TLS or redirect)',502)}
 transport.httpMs=elapsed();
 if(!response.ok)await providerFailure(response,config);
 let content='',reasoning='',usage=null,model=config.model,reportedModel='missing',finish=null,done=false,explicitRefusal=false,toolCalls=null;
 const cacheAudit={events:0,cacheEvents:0,first:null,last:null,changes:0,lastEventHasCache:false,nested:null,flat:null,gemini:null,conflicts:0};
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 function consume(v){
  if(!v||typeof v!=='object'||Array.isArray(v))fail('Invalid provider response object',502);
  if(typeof v.model==='string'&&v.model){model=v.model.slice(0,200);reportedModel=v.model===config.model?'same':'different'}
  const reported=usageOf(v.usage);
  if(v.usage&&typeof v.usage==='object'){
   cacheAudit.events++;
   const nested=v.usage.prompt_tokens_details?.cached_tokens,flat=v.usage.cached_tokens;
   const n=nested??flat;
   cacheAudit.lastEventHasCache=valid(n);
   if(valid(nested))cacheAudit.nested=nested;
   if(valid(flat))cacheAudit.flat=flat;
   if(valid(nested)&&valid(flat)&&nested!==flat)cacheAudit.conflicts++;
   if(valid(n)){cacheAudit.cacheEvents++;if(cacheAudit.first===null)cacheAudit.first=n;if(cacheAudit.last!==null&&cacheAudit.last!==n)cacheAudit.changes++;cacheAudit.last=n;}
  }
  if(valid(v.usageMetadata?.cachedContentTokenCount))cacheAudit.gemini=v.usageMetadata.cachedContentTokenCount;
  if(reported){transport.usageEvents++;usage={...usage,...reported,cacheAudit:{...cacheAudit}};onUsage(usage)}
  else if(usage)usage={...usage,cacheAudit:{...cacheAudit}};
  if(v.error||v.type==='error')providerStreamFailure(v,{partial:config.stream&&!!content.trim(),refusal:explicitRefusal,finish});
  const c=v.choices?.[0];
  if(c?.finish_reason){finish=c.finish_reason;transport.explicitFinish=true;transport.finishMs??=elapsed()}
  if(c?.message?.tool_calls!==undefined){if(!config.cognitiveOffer||config.stream)fail('Unexpected tool call',502);toolCalls=c.message.tool_calls}
  if(c?.delta?.tool_calls||c?.message?.function_call||c?.delta?.function_call)fail('Unsupported tool response',502);
  if([c?.delta?.refusal,c?.message?.refusal].some(value=>typeof value==='string'&&value.trim()))explicitRefusal=true;
  // Some Custom bridges provide completion-style text or an empty delta with a full message.
  const chunk=c?.delta?.content??c?.message?.content??c?.text;
  if(chunk!=null&&typeof chunk!=='string')transport.nonStringContent++;
  if(!explicitRefusal&&typeof chunk==='string'){if(chunk.length){const ms=elapsed();transport.firstTextMs??=ms;transport.lastTextMs=ms;transport.textChunks++}content+=chunk;emit({type:'delta',text:chunk})}
  const thought=c?.delta?.reasoning_content??c?.message?.reasoning_content;
  // Count known compatibility fields without reading or recording their values in the audit.
  // These observations do not change the primary text, reasoning handling or finish policy.
  const reasoningFields=[thought,c?.delta?.reasoning,c?.message?.reasoning,c?.thinking,c?.delta?.thinking,c?.message?.thinking].filter(s=>typeof s==='string'&&s.length);
  if(reasoningFields.length){transport.reasoningEvents++;transport.reasoningChars+=reasoningFields.reduce((n,s)=>n+s.length,0);transport.lastReasoningMs=elapsed()}
  const alternateText=[c?.delta?.text,c?.message?.text].filter(s=>typeof s==='string'&&s.length);
  if(alternateText.length){transport.alternateTextEvents++;transport.alternateTextChars+=alternateText.reduce((n,s)=>n+s.length,0)}
  if(!(typeof chunk==='string'&&chunk.length)&&!reasoningFields.length&&!alternateText.length&&!reported&&!c?.finish_reason)transport.emptyEvents++;
  if(config.saveReasoning!==false&&typeof thought==='string')reasoning+=thought;
  if(content.length+reasoning.length>2000000)fail('Provider output limit',502);
 }
 if(config.stream){
  if(!response.body||!response.headers.get('content-type')?.includes('text/event-stream')){await response.body?.cancel();fail('Expected SSE response; disable streaming for this provider',502)}
  const measured=response.body.pipeThrough(new TransformStream({transform(bytes,controller){transport.receivedBytes+=bytes.byteLength;transport.lastByteMs=elapsed();controller.enqueue(bytes)}}));
  for await(const data of sse(measured)){transport.events++;transport.lastEventMs=elapsed();if(signal.aborted)throw signal.reason;if(data==='[DONE]'){done=true;break}let v;try{v=JSON.parse(data)}catch{fail('Invalid provider SSE JSON',502)}consume(v)}
  transport.endSignal=done?'done-marker':'eof';
  if(!done&&!finish)fail('Stream ended before completion',502);
 }else{
  const reader=response.body?.getReader();if(!reader)fail('Empty provider response',502);
  let length=0;const chunks=[];try{for(;;){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;transport.receivedBytes=length;transport.lastByteMs=elapsed();if(length>8*1024*1024)fail('Provider response too large',502);chunks.push(Buffer.from(value))}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  const raw=Buffer.concat(chunks).toString('utf8');
  const observer=rawObservers.get(response);rawObservers.delete(response);
  if(observer)try{observer(raw,{status:response.status,bytes:length,contentType:response.headers.get('content-type')})}catch{/* diagnostics never affect generation */}
  let v;try{v=JSON.parse(raw)}catch{fail('Invalid provider JSON',502)}transport.events=1;transport.lastEventMs=elapsed();consume(v);transport.endSignal='json-eof';
 }
 signal.throwIfAborted();
 if(explicitRefusal)providerOutcome('Provider returned a structured refusal','structured_refusal');
 if(['content_filter','safety','refusal'].includes(String(finish).toLowerCase()))providerOutcome('Provider ended with '+finish,'provider_block');
 if(config.cognitiveOffer&&finish==='tool_calls'&&toolCalls)return {text:content,reasoning,model,reportedModel,usage,finish,toolCalls};
 if(toolCalls)fail('Invalid tool call completion',502);
 if(['tool_calls','function_call','error','cancelled','canceled'].includes(String(finish).toLowerCase()))fail('Provider ended with '+finish,502);
 if(!content.trim())providerOutcome('Provider returned no narrative text','empty_response',emptyResponseDiagnostic(finish,{textChars:content.length,reasoningEvents:transport.reasoningEvents,reasoningChars:transport.reasoningChars,alternateTextEvents:transport.alternateTextEvents,alternateTextChars:transport.alternateTextChars,nonStringContent:transport.nonStringContent,events:transport.events,receivedBytes:transport.receivedBytes,httpStatus:response.status}));
 transport.endMs=elapsed();
 return {text:content,reasoning,model,reportedModel,usage,finish:finish??'done',transportMetrics:transport};
}
