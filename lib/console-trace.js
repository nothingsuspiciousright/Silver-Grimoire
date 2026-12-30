// Opt-in local terminal diagnostics. Never print headers, credentials or image bytes.
import {randomUUID} from 'node:crypto';
import {writeDiagnosticConsole} from './console-output.js';
// Prism Console: presentation only; never changes the serialized payload or its redaction.
const RESET='\x1b[0m';
const tint=(code,text)=>'\x1b[38;5;'+code+'m'+text+RESET;
export function consoleColors(env=process.env,stdout=process.stdout){
 return stdout?.isTTY===true&&env.TERM!=='dumb'&&!Object.hasOwn(env,'NO_COLOR')&&env.FORCE_COLOR!=='0';
}
export function prismJson(json){
 // Input is already serialized JSON. Scan strings once, including escaped quotes,
 // instead of parsing/re-serializing or using a recursive expression on long prose.
 const parts=[];let i=0,plain=0;
 while(i<json.length){
  const c=json[i];let end=i,code;
  if(c==='"'){
   end=i+1;while(end<json.length){if(json[end]==='\\'){end+=2;continue}if(json[end++]==='"')break}
   let next=end;while(next<json.length&&/\s/.test(json[next]))next++;
   code=json[next]===':'?110:151;
  }else if(c==='-'||c>='0'&&c<='9'){
   end=i+1;while(end<json.length&&/[0-9.eE+-]/.test(json[end]))end++;code=222;
  }else if(json.startsWith('true',i)||json.startsWith('null',i)||json.startsWith('false',i)){
   end=i+(c==='f'?5:4);code=183;
  }else{i++;continue}
  parts.push(json.slice(plain,i),tint(code,json.slice(i,end)));i=end;plain=end;
 }
 parts.push(json.slice(plain));return parts.join('');
}
function stageColor(label,value){
 if(label==='ERROR'||label==='COMPILER BLOCKED')return 174;
 if(label==='STOPPED'||label.includes('NOT SAVED')||label==='OBSERVATORY')return 222;
 if(label==='HTTP')return Number(value?.status)>=400?174:114;
 if(label==='SAVED')return 114;
 if(label==='RESPONSE')return 109;
 if(label.startsWith('PROMPT'))return 110;
 if(label==='TRANSPORT')return 222;
 return 183;
}
export function prismTrace(id,label,json,value,colors){
 const head='[Starlight · '+id+' · '+label+']';
 if(!colors)return head+'\n'+json;
 return tint(183,'[Starlight · '+id+' · ')+tint(stageColor(label,value),label)+tint(183,']')+'\n'+prismJson(json);
}
const levels=new Set(['auto','off','none','minimal','low','medium','high','xhigh','max']);
const level=v=>levels.has(v)?v:null;
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
// Inspect only actual serialized wire settings. No text or credential access.
export function reasoningWire(payload){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return null;
 const gem=payload.generationConfig?.thinkingConfig,claude=payload.thinking;
 const effort=level(payload.reasoning_effort),thinkingLevel=level(gem?.thinkingLevel),thinkingBudget=Number.isSafeInteger(gem?.thinkingBudget)&&gem.thinkingBudget>=-1?gem.thinkingBudget:null;
 const anthropicThinking=['disabled','enabled','adaptive'].includes(claude?.type)?claude.type:null;
 const anthropicBudget=count(claude?.budget_tokens),anthropicEffort=level(payload.output_config?.effort);
 return {reasoning_effort:effort,thinkingLevel,thinkingBudget,anthropicThinking,anthropicBudget,anthropicEffort,includeThoughts:typeof gem?.includeThoughts==='boolean'?gem.includeThoughts:null,mode:thinkingBudget===0||anthropicThinking==='disabled'||effort==='none'||effort==='off'?'off':thinkingLevel??effort??anthropicEffort??(thinkingBudget!==null?'budget':anthropicThinking??'provider_default')};
}
export function reasoningDiagnostic(requested,wire,usage){
 const tokens=count(usage?.reasoning_tokens);
 return {requested:level(requested)||'auto',wire:wire??null,wire_mode:wire?.mode??'unavailable',reasoning_tokens:tokens,reasoning_status:tokens===null?'not_reported':tokens===0?'reported_zero':'reported',completion_tokens:count(usage?.completion_tokens)};
}
export function createConsoleTrace({enabled=false,key='',write=writeDiagnosticConsole,colors=consoleColors(),requestedReasoning='auto'}={}){
 if(!enabled)return null;
 const id=randomUUID().slice(0,8);let partial='',truncated=false,wire=null,lastUsage=null,reported=false;
 const clean=s=>{
  let out=String(s);
  if(key)out=out.split(key).join('[redacted]');
  return out.replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/gi,'[inline image omitted]').replace(/(?:Bearer\s+|(?:api[_ -]?key|authorization)\s*[:=]\s*["']?)[^\s"',;]+/gi,'[redacted]').replace(/\b(?:sk-[A-Za-z0-9_-]+|AIza[A-Za-z0-9_-]+)\b/g,'[redacted]').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'');
 };
 function log(label,value){
  try{const text=JSON.stringify(value,(k,v)=>{
   if(/^(?:authorization|api[_-]?key|x-api-key|x-goog-api-key|key|access_token)$/i.test(k))return '[redacted]';
   if(k==='data'&&typeof v==='string')return '[inline data omitted]';
   return typeof v==='string'?clean(v):v;
  },2);write(prismTrace(id,label,text,value,colors))}catch{/* Diagnostics must never affect a request. */}
 }
 return {log,request(body){wire=null;lastUsage=null;reported=false;try{const payload=JSON.parse(body);wire=reasoningWire(payload);log('PROMPT · provider payload',payload)}catch{log('PROMPT',{note:'Payload could not be inspected'})}},usage(value){if(value&&typeof value==='object')lastUsage={...lastUsage,...value}},delta(e){if(e.type==='delta'&&typeof e.text==='string'){const remaining=2000000-partial.length;if(e.text.length>remaining)truncated=true;if(remaining>0)partial+=e.text.slice(0,remaining)}},response(result){log('RESPONSE',{model:result.model,text:result.text,reasoning:result.reasoning||undefined,finish:result.finish,usage:result.usage});log('REASONING',reasoningDiagnostic(requestedReasoning,wire,result.usage??lastUsage));reported=true;partial='';},error(e,stage,stopped){if(!reported&&(stage==='provider'||wire||lastUsage))log('REASONING',reasoningDiagnostic(requestedReasoning,wire,lastUsage));log(stopped?'STOPPED':'ERROR',{stage,message:e?.message??String(e),partial:partial||undefined,truncated:truncated||undefined});partial='';}};
}
