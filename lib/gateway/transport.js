// Silver Gateway: bounded transport shared by protocol-specific adapters.
// Extracted from Starlight generation.js blob 520082d37034d876b30a7304379d748ea284e94c. Wire semantics unchanged.
import EventSourceStream from '../../public/silly-streaming.js';
import {LibraryError} from '../library-store.js';
export const fail=(s,status=400)=>{throw new LibraryError(s,status)};
// Persist only fixed, content-free outcome categories, never provider refusal text.
export const providerOutcome=(message,outcome,diagnostic=null)=>{const error=new LibraryError(message,502);error.providerOutcome=outcome;if(diagnostic)error.providerDiagnostic=diagnostic;throw error};
// An error frame after actual narrative bytes is an interruption, not an
// answer. Explicit refusals and safety outcomes still take precedence.
// Inspect bounded provider metadata locally; never persist its raw contents.
export function providerStreamFailure(frame,{partial=false,refusal=false,finish=null}={}){
 const e=frame?.error,choice=frame?.choices?.[0];
 const fields=[typeof e==='string'?e:null,e?.code,e?.type,e?.status,e?.message,e?.reason,frame?.code,frame?.message,frame?.promptFeedback?.blockReason,finish,choice?.finish_reason,frame?.candidates?.[0]?.finishReason,frame?.delta?.stop_reason];
 const marker=fields.filter(x=>typeof x==='string').map(x=>x.slice(0,1000)).join(' ').toLowerCase();
 if(refusal||choice?.delta?.refusal||choice?.message?.refusal||/structured[_ -]?refusal|(?:^|[\s_:-])refus(?:al|ed)(?:$|[\s_:-])/.test(marker))providerOutcome('Provider returned a structured refusal','structured_refusal');
 if(/content[_ -]?(?:filter|policy|moderation)|safety|blocklist|prohibited[_ -]?content|\bspii\b|\brecitation\b|policy[_ -]?violation|violat(?:es|ion).*policy|moderation[_ -]?(?:block|filter)|unsafe[_ -]?content/.test(marker))providerOutcome('Provider blocked request','provider_block');
 const error=new LibraryError('Provider returned an error',502);
 if(partial)error.providerStreamInterrupted=true;
 throw error;
}

// Fixed identifiers and counts only; never persist provider text or reasoning.
export function emptyResponseDiagnostic(finish,counts={}){
 const known=['stop','STOP','length','MAX_TOKENS','max_tokens','end_turn','stop_sequence','done','SAFETY','RECITATION','BLOCKLIST','PROHIBITED_CONTENT','SPII','content_filter','safety','refusal'];
 return {finish:finish==null?null:known.includes(finish)?finish:'other',...Object.fromEntries(Object.entries(counts).filter(([,v])=>Number.isSafeInteger(v)&&v>=0))};
}
export function usageOf(v){if(!v||typeof v!=='object')return null;const out={};for(const k of ['prompt_tokens','completion_tokens','total_tokens'])if(Number.isSafeInteger(v[k])&&v[k]>=0)out[k]=v[k];const cached=v.prompt_tokens_details?.cached_tokens??v.cached_tokens;if(Number.isSafeInteger(cached)&&cached>=0)out.cached_tokens=cached;const reasoning=v.completion_tokens_details?.reasoning_tokens??v.reasoning_tokens;if(Number.isSafeInteger(reasoning)&&reasoning>=0)out.reasoning_tokens=reasoning;return Object.keys(out).length?out:null}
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

/** Shared native HTTP boundary; keep native JSON/SSE and provider metadata. */
export async function nativeResponse(config,payload,signal,fetcher,consume,finished){
 signal.throwIfAborted();
 const headers={'Content-Type':'application/json','Accept':config.stream?'text/event-stream':'application/json'};
 if(config.key){headers.Authorization='Bearer '+config.key;headers[config.protocol==='gemini'?'x-goog-api-key':'x-api-key']=config.key}
 if(config.protocol==='anthropic')headers['anthropic-version']='2023-06-01';
 let response;try{response=await fetcher(config.url,{method:'POST',headers,body:JSON.stringify(payload),redirect:'error',signal})}catch(e){if(signal.aborted)throw e;fail('Connection failed (network, TLS or redirect)',502)}
 if(!response.ok)await providerFailure(response,config);
 if(config.stream){
  if(!response.body||!response.headers.get('content-type')?.includes('text/event-stream')){await response.body?.cancel();fail('Expected SSE response',502)}
  let done=false;
  for await(const frame of sse(response.body)){
   signal.throwIfAborted();if(frame==='[DONE]'){done=true;break}
   let value;try{value=JSON.parse(frame)}catch{fail('Invalid provider SSE JSON',502)}consume(value);
  }
  if(!done&&!finished())fail('Stream ended before completion',502);
 }else{
  const reader=response.body?.getReader();if(!reader)fail('Empty response',502);
  const chunks=[];let size=0;
  try{for(;;){signal.throwIfAborted();const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8*1024*1024)fail('Provider output limit',502);chunks.push(Buffer.from(value))}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  let value;try{value=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail('Invalid provider JSON',502)}consume(value);
 }
 signal.throwIfAborted();
}
