// Mirrors only the plain-text Gemini Custom path of ST c96a1d0.
// The browser export precedes server-side post-processing. Never execute its
// YAML, use its URL/headers or present the result as an observed HTTP body.
import {normalizePromptMode,postProcessMessages} from './prompt-transport.js';

export function projectSillyCustom(v){
 const unsupported=()=>{throw Error('Силли · для этого формата нужен фактический JSON провайдера. Поддерживается текстовый Gemini Custom без YAML, инструментов и групп.')};
 if(v?.chat_completion_source!=='custom'||typeof v.model!=='string'||!/^gemini-/i.test(v.model)||
    !Array.isArray(v.messages)||!v.messages.length||v.group_names?.length||v.tools?.length||v.json_schema||
    v.custom_include_body||v.custom_exclude_body||v.custom_include_headers||
    v.messages.some(m=>!['user','assistant','system'].includes(m?.role)||typeof m.content!=='string'||
       (m.name!=null&&typeof m.name!=='string')||Object.keys(m).some(k=>!['name','content','role'].includes(k))))unsupported();
 if([v.user_name,v.char_name].some(n=>n!=null&&typeof n!=='string'))unsupported();
 let mode;
 try{mode=normalizePromptMode(v.custom_prompt_post_processing)}catch{unsupported()}
 const messages=postProcessMessages(v.messages,mode,{user:v.user_name,char:v.char_name});
 const body={messages};
 for(const key of ['model','temperature','max_tokens','max_completion_tokens','stream','presence_penalty','frequency_penalty','top_p','top_k','stop','logit_bias','seed','n']){
  if(Object.hasOwn(v,key))body[key]=v[key];
 }
 if(Object.hasOwn(v,'logprobs')){
  if(v.logprobs>0){body.logprobs=true;body.top_logprobs=v.logprobs}
  else body.logprobs=v.logprobs;
 }
 return {body,mode};
}
