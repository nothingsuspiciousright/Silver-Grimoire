// Silver Gateway: bounded transport shared by protocol-specific adapters.
// Extracted from Starlight generation.js blob 520082d37034d876b30a7304379d748ea284e94c. Wire semantics unchanged.
import EventSourceStream from '../../public/silly-streaming.js';
import {LibraryError} from '../library-store.js';
export const fail=(s,status=400)=>{throw new LibraryError(s,status)};
// Persist only fixed, content-free outcome categories, never provider refusal text.
export const providerOutcome=(message,outcome,diagnostic=null)=>{const error=new LibraryError(message,502);error.providerOutcome=outcome;if(diagnostic)error.providerDiagnostic=diagnostic;throw error};
// Fixed identifiers and counts only; never persist provider text or reasoning.
export function emptyResponseDiagnostic(finish,counts={}){
 const known=['stop','STOP','length','MAX_TOKENS','max_tokens','end_turn','stop_sequence','done','SAFETY','RECITATION','BLOCKLIST','PROHIBITED_CONTENT','SPII','content_filter','safety','refusal'];
 return {finish:finish==null?null:known.includes(finish)?finish:'other',...Object.fromEntries(Object.entries(counts).filter(([,v])=>Number.isSafeInteger(v)&&v>=0))};
}
export const validUsageCount=n=>Number.isSafeInteger(n)&&n>=0;
const firstCount=(...values)=>values.find(validUsageCount);
export function usageOf(v){
 if(!v||typeof v!=='object')return null;
 const out={};
 for(const [k,n] of [
 ['prompt_tokens',firstCount(v.prompt_tokens,v.input_tokens)],
 ['completion_tokens',firstCount(v.completion_tokens,v.output_tokens)],
 ['total_tokens',v.total_tokens],
 ['cached_tokens',firstCount(v.prompt_tokens_details?.cached_tokens,v.cached_tokens,v.prompt_cache_hit_tokens,v.cache_read_input_tokens)],
 ['cache_creation_tokens',firstCount(v.prompt_tokens_details?.cache_write_tokens,v.cache_creation_input_tokens)],
 ['reasoning_tokens',firstCount(v.completion_tokens_details?.reasoning_tokens,v.reasoning_tokens)]
 ])if(validUsageCount(n))out[k]=n;
 return Object.keys(out).length?out:null;
}
// Preserve native counts; compatibility aliases are fallback only, not added together.
export function geminiUsageOf(v){
 const a=v?.usageMetadata,b=v?.usage_metadata;
 const out={...(usageOf(v?.usage)??{})};
 for(const [k,camel,snake] of [
 ['prompt_tokens','promptTokenCount','prompt_token_count'],
 ['completion_tokens','candidatesTokenCount','candidates_token_count'],
 ['total_tokens','totalTokenCount','total_token_count'],
 ['cached_tokens','cachedContentTokenCount','cached_content_token_count'],
 ['reasoning_tokens','thoughtsTokenCount','thoughts_token_count'],
 ['tool_input_tokens','toolUsePromptTokenCount','tool_use_prompt_token_count']
 ]){
 const n=firstCount(a?.[camel],a?.[snake],b?.[camel],b?.[snake]);
 if(validUsageCount(n))out[k]=n;
 }
 return Object.keys(out).length?out:null;
}
export function recordCacheCount(a,n){
 a.lastEventHasCache=validUsageCount(n);
 if(!a.lastEventHasCache)return;
 a.cacheEvents++;
 if(a.first===null)a.first=n;
 if(a.last!==null&&a.last!==n)a.changes++;
 a.last=n;
 a.max=a.max==null?n:Math.max(a.max,n);
}

// Original SillyTavern SSE transform, surrounded by Starlight's bounded
// provider-response guard and cleanup. Never buffer the whole response.
export async function* sse(body){
 let size=0,tail=0;
 const guard=new TransformStream({transform(bytes,controller){
  for(const byte of bytes){
   size++;tail=((tail<<8)|byte)>>>0;
   if((tail&0xffff)===0x0a0a||(tail&0xffff)===0x0d0d||tail===0x0d0a0d0a){size=0;tail=0}
   if(size>4*1024*1024)fail('Provider SSE frame too large',502);
  }
  controller.enqueue(bytes);
 }});
 const reader=body.pipeThrough(guard).pipeThrough(new EventSourceStream()).getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;yield value.data}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}

// Read only a bounded JSON error from the provider. Never send the raw body,
// headers or request payload to the UI; do not retry an unsuccessful request.
export async function providerFailure(response,config){
 const status=response.status,reader=response.body?.getReader();let detail='';
 if(reader){
  let timer;const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2500)});
  try{
   const decoder=new TextDecoder(),chunks=[];let bytes=0,complete=false;
   for(;;){const part=await Promise.race([reader.read(),timeout]);if(!part)break;if(part.done){complete=true;break}bytes+=part.value.byteLength;if(bytes>32768)break;chunks.push(decoder.decode(part.value,{stream:true}))}
   if(complete){
    const body=JSON.parse(chunks.join('')+decoder.decode()),err=body?.error??body;
    const value=typeof err==='string'?err:typeof err?.message==='string'?err.message:'';
    const code=typeof err?.code==='string'?err.code:typeof err?.status==='string'?err.status:typeof err?.type==='string'?err.type:'';
    let safe=value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
    if(config.key)safe=safe.split(config.key).join('[redacted]');
    safe=safe.replace(/(?:Bearer\s+|(?:api[_ -]?key|authorization|token)\s*[:=]\s*["']?)[^\s"',;]+/gi,'[redacted]').replace(/\b(?:sk-[A-Za-z0-9_-]+|AIza[A-Za-z0-9_-]+)\b/g,'[redacted]').replace(/https?:\/\/[^\s"'<>]+/gi,'[url]').replace(/data:[^\s"']+/gi,'[media]');
    // Error codes are constrained identifiers; provider text is only local
    // display, never interpreted as HTML or added to history/observatory.
    detail=[/^[a-zA-Z0-9_.-]{1,80}$/.test(code)&&code!==config.key?code:'',safe.slice(0,480)].filter(Boolean).join(' · ');
   }
  }catch{}finally{clearTimeout(timer);reader.cancel().catch(()=>{});try{reader.releaseLock()}catch{}}
 }
 fail('Provider HTTP '+status+(detail?' · '+detail:' · Provider did not return a readable JSON error'),502);
}

// OAI-proxy may return HTTP 200 with a structured upstream error.
// Only recognized error envelopes are inspected; ordinary narrative mentions
// of HTTP status codes must not be interpreted as transport failures.
const proxyStatus=n=>/^[45]\d{2}$/.test(String(n??''))?Number(n):null;
const proxyFinishStatus=s=>typeof s==='string'?proxyStatus(/^Proxy error \(HTTP ([45]\d{2})(?: [^)\r\n]*)?\)$/i.exec(s.trim())?.[1]):null;
export function embeddedProxyStatus(v){
 const candidate=v?.candidates?.[0],choice=v?.choices?.[0];
 const finish=[candidate?.finishReason,choice?.finish_reason,v?.stop_reason,v?.delta?.stop_reason].map(proxyFinishStatus).find(n=>n!==null);
 if(finish)return finish;
 const direct=proxyStatus(v?.error?.status)??proxyStatus(v?.error?.code);
 if(direct)return direct;
 const texts=[choice?.message?.content,choice?.delta?.content,choice?.text,...(Array.isArray(candidate?.content?.parts)?candidate.content.parts.map(p=>p?.text):[])];
 for(const text of texts){
  if(typeof text!=='string'||!text.includes('<!-- oai-proxy-error -->'))continue;
  const match=/^\s*(?:#{1,6}\s*)?(?:\*\*)?Proxy error \(HTTP ([45]\d{2})(?: [^)\r\n]*)?\)/i.exec(text);
  if(match)return Number(match[1]);
 }
 return null;
}
export function proxyFailure(status){
 const e=new LibraryError('Proxy HTTP '+(proxyStatus(status)??'error')+' (embedded provider error)',502);
 e.upstreamStatus=proxyStatus(status);e.proxyError=true;throw e;
}
export function rejectEmbeddedProxyError(value){
 const status=embeddedProxyStatus(value);if(status!==null)proxyFailure(status);
}
export async function checkProxyResponse(response,config){
 if(!response.ok)await providerFailure(response,config);
 const header=response.headers.get('x-oai-proxy-error'),status=proxyStatus(response.headers.get('x-oai-proxy-error-status'))??proxyFinishStatus(header);
 if(status!==null||header?.trim()){
  response.body?.cancel().catch(()=>{});
  proxyFailure(status);
 }
}

/** Shared native HTTP boundary; keep native JSON/SSE and provider metadata. */
export async function nativeResponse(config,payload,signal,fetcher,consume,finished){
 signal.throwIfAborted();
 const headers={'Content-Type':'application/json','Accept':config.stream?'text/event-stream':'application/json'};
 if(config.key){headers.Authorization='Bearer '+config.key;headers[config.protocol==='gemini'?'x-goog-api-key':'x-api-key']=config.key}
 if(config.protocol==='anthropic')headers['anthropic-version']='2023-06-01';
 let response;try{response=await fetcher(config.url,{method:'POST',headers,body:JSON.stringify(payload),redirect:'error',signal})}catch(e){if(signal.aborted)throw e;fail('Connection failed (network, TLS or redirect)',502)}
 await checkProxyResponse(response,config);
 if(config.stream){
  if(!response.body||!response.headers.get('content-type')?.includes('text/event-stream')){await response.body?.cancel();fail('Expected SSE response',502)}
  let done=false;
  for await(const frame of sse(response.body)){
   signal.throwIfAborted();if(frame==='[DONE]'){done=true;break}
   let value;try{value=JSON.parse(frame)}catch{fail('Invalid provider SSE JSON',502)}rejectEmbeddedProxyError(value);consume(value);
  }
  if(!done&&!finished())fail('Stream ended before completion',502);
 }else{
  const reader=response.body?.getReader();if(!reader)fail('Empty response',502);
  const chunks=[];let size=0;
  try{for(;;){signal.throwIfAborted();const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8*1024*1024)fail('Provider output limit',502);chunks.push(Buffer.from(value))}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  let value;try{value=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail('Invalid provider JSON',502)}rejectEmbeddedProxyError(value);consume(value);
 }
 signal.throwIfAborted();
}
