// Anthropic protocol-specific request and response adapter.
import {fail,providerOutcome,providerStreamFailure,nativeResponse,emptyResponseDiagnostic} from './transport.js';
import {safeReferences} from '../../public/provider-options.js';
import {convertNative} from './native.js';
import {omitNativeClaudeThoughts} from '../../public/reasoning-capabilities.js';
export function buildPayload(c,messages,max){
 const {system,turns}=convertNative(c,messages);
  if(c.params.reasoning_effort)fail('Reasoning effort not mapped on native routes; use provider default',422);
 if(c.params.frequency_penalty!==undefined||c.params.presence_penalty!==undefined)fail('Anthropic does not support these penalties',422);
 return {model:c.model,max_tokens:max,stream:c.stream,messages:turns,...(c.thinkingOff==='anthropic-disabled'?{thinking:{type:'disabled'}}:c.saveReasoning===false&&omitNativeClaudeThoughts(c.model,c.protocol,c.url)?{thinking:{type:'adaptive',display:'omitted'}}:{}),...(c.webSearch?{tools:[{type:'web_search_20250305',name:'web_search',max_uses:3}]}:{}),...(system.length?{system:system.join('\n\n')} :{}),...('temperature'in c.params?{temperature:c.params.temperature}:{}),...('top_p'in c.params?{top_p:c.params.top_p}:{})};
}

export async function complete(c,payload,signal,emit,fetcher=fetch,onUsage=()=>{}){
 let text='',reasoning='',finish=null,usage={},model=c.model,reportedModel='missing',done=false,references=[],reasoningEvents=0,reasoningChars=0;
 function cite(citation){if(c.webSearch&&citation?.type==='web_search_result_location')references=safeReferences([...references,{url:citation.url,title:citation.title}])}
 function put(s,thought=false){if(typeof s!=='string')return;if(thought){if(s.length){reasoningEvents++;reasoningChars+=s.length}if(c.saveReasoning!==false)reasoning+=s}else{text+=s;emit({type:'delta',text:s})}if(text.length+reasoning.length>2000000)fail('Provider output limit',502)}

 function consume(v){
  if(!v||typeof v!=='object'||Array.isArray(v))fail('Invalid provider response object',502);
   const msg=v.message??v;if(msg.model){model=String(msg.model).slice(0,200);reportedModel=msg.model===c.model?'same':'different'}
   for(const u of [msg.usage,v.usage])if(u){for(const [k,n] of [['prompt_tokens',u.input_tokens],['completion_tokens',u.output_tokens],['cached_tokens',u.cache_read_input_tokens],['cache_creation_tokens',u.cache_creation_input_tokens]])if(Number.isSafeInteger(n)&&n>=0)usage[k]=n}
   if(Object.keys(usage).length)onUsage({...usage});
   if(v.error||v.type==='error')providerStreamFailure(v,{partial:c.stream&&!!text.trim(),finish});
   for(const b of (Array.isArray(msg.content)?msg.content:[])){if(b.type==='tool_use'||b.type==='server_tool_use'&&(!c.webSearch||b.name!=='web_search'))fail('Tool calls unsupported',502);for(const q of Array.isArray(b.citations)?b.citations:[])cite(q);put(b.type==='thinking'?b.thinking:b.text,b.type==='thinking')}
   if(v.type==='content_block_start'){const b=v.content_block;if(b?.type==='tool_use'||b?.type==='server_tool_use'&&(!c.webSearch||b.name!=='web_search'))fail('Tool calls unsupported',502);for(const q of Array.isArray(b?.citations)?b.citations:[])cite(q);put(b?.type==='thinking'?b.thinking:b?.text,b?.type==='thinking')}
   if(v.type==='content_block_delta'){const d=v.delta;if(d?.type==='citations_delta')cite(d.citation);put(d?.type==='thinking_delta'?d.thinking:d?.text,d?.type==='thinking_delta')}
   if(v.delta?.stop_reason||msg.stop_reason)finish=v.delta?.stop_reason||msg.stop_reason;if(v.type==='message_stop')done=true;
 }
 await nativeResponse(c,payload,signal,fetcher,consume,()=>done||!!finish);
 signal.throwIfAborted();
 if(['SAFETY','RECITATION','BLOCKLIST','PROHIBITED_CONTENT','SPII','refusal'].includes(finish))providerOutcome('Provider did not finish normally: '+finish,'provider_block');
 if(finish&&!['STOP','MAX_TOKENS','end_turn','max_tokens','stop_sequence','stop'].includes(finish))fail('Provider did not finish normally: '+finish,502);
 if(!text.trim())providerOutcome('Provider did not finish normally: '+(finish??'empty'),'empty_response',emptyResponseDiagnostic(finish,{textChars:text.length,reasoningEvents,reasoningChars}));
 return {text,reasoning,model,reportedModel,usage:Object.keys(usage).length?usage:null,finish:finish??'done',references};
}