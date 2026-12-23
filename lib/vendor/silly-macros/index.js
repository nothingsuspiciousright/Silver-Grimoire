// Wire the original registry and engine to a bounded Starlight snapshot.
import {MacroEngine} from './engine/MacroEngine.js';
import {MacroRegistry} from './engine/MacroRegistry.js';
import {registerCoreMacros} from './definitions/core-macros.js';
import {registerEnvMacros} from './definitions/env-macros.js';
import {registerStateMacros} from './definitions/state-macros.js';
import {registerChatMacros} from './definitions/chat-macros.js';
import {registerTimeMacros} from './definitions/time-macros.js';
import {registerVariableMacros} from './definitions/variable-macros.js';
import {registerInstructMacros} from './definitions/instruct-macros.js';
import {withRuntime,runtime,report} from './bridge.js';
import {referenceHash} from '../../macro-pick.js';
import {validateVariables,variableName} from '../../variable-store.js';
registerCoreMacros();registerEnvMacros();registerStateMacros();registerChatMacros();registerTimeMacros();registerVariableMacros();registerInstructMacros();
// Starlight-specific macros remain extensions of the upstream registry.
for(const [name,fn] of Object.entries({upper:s=>s.toUpperCase(),uppercase:s=>s.toUpperCase(),lower:s=>s.toLowerCase(),lowercase:s=>s.toLowerCase(),length:s=>String(s.length)})){
 MacroRegistry.registerMacro(name,{description:'Starlight extension',category:'utility',unnamedArgs:[{name:'content',type:'string'}],handler:({unnamedArgs:[v]})=>fn(v)});
}
for(const name of ['summary','palimpest','tarot_fate']){
 MacroRegistry.registerMacro(name,{description:'Starlight context',category:'utility',handler:()=>runtime().env[name]??''});
}
for(const name of ['getchatvar','setchatvar','incchatvar','deletechatvar']){
 const get=name==='getchatvar',del=name==='deletechatvar',inc=name==='incchatvar';
 MacroRegistry.registerMacro(name,{description:'Starlight revision-scoped variable',category:'utility',unnamedArgs:[{name:'name',type:'string'},...(!del?[{name:'value',type:'string',optional:get||inc}]:[])],handler:({unnamedArgs:[key,value]})=>{
  const r=runtime(),m=r.persistent.chat;
  if(!variableName(key))throw Error('Invalid variable name');
  if(get)return m.get(key)??value??'';
  if(!r.persistent.allowWrite)throw Error('Explicit preset block required');
  if(del){m.delete(key);return ''}
  let v=value;
  if(inc){const n=Number(m.get(key)??0),d=Number(value??1);if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||!Number.isSafeInteger(n+d))throw Error('Invalid integer variable');v=String(n+d)}
  const next=new Map(m);next.set(key,String(v??''));validateVariables(Object.fromEntries(next));m.set(key,String(v??''));return '';
 }});
}
export function registeredNames(){return MacroRegistry.getAllMacros({excludeHiddenAliases:false}).map(d=>d.name)}
export function evaluateOriginal(source,env,warnings,seed,vars,persistent,options={}){
 if(typeof source!=='string'||!source)return '';
 if(source.length>4_000_000)throw Error('Macro source limit');
 if((source.match(/\{\{/g)?.length??0)>10000)throw Error('Macro count limit');
 const ctx={env,warnings,seed,vars,persistent,systemEnabled:options.systemEnabled===true,preferCharacterPrompt:options.preferCharacterPrompt===true};
 const macroEnv={content:source,contentHash:referenceHash(source),names:{user:env.user??'',char:env.char??'',group:env.group??env.char??'',groupNotMuted:env.groupnotmuted??env.char??'',notChar:env.notchar??env.user??''},character:{charPrompt:env.charprompt, charInstruction:env.charinstruction,description:env.description,personality:env.personality,scenario:env.scenario,persona:env.persona,mesExamplesRaw:env.mesexamplesraw,charDepthPrompt:env.chardepthprompt,creatorNotes:env.charcreatornotes,firstMessage:env.charfirstmessage,alternateGreetings:env.macroGreetings,version:env.charversion},system:{model:env.model??''},dynamicMacros:Object.assign(Object.create(null),options.dynamicMacros??{}),functions:{original:()=>env.original??'',postProcess:v=>{if(String(v).length>4_000_000)throw Error('Macro output limit');return v}}};
 return withRuntime(ctx,()=>{
  const output=MacroEngine.evaluate(source,macroEnv);
  if(output.length>4_000_000)throw Error('Macro output limit');
  return output;
 });
}
