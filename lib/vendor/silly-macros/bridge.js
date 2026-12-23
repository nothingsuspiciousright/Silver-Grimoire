// Starlight-owned runtime adapter. A synchronous evaluation has one scoped context.
import {validateVariables,variableName} from '../../variable-store.js';
import {indexedVariable} from '../../macro-portable.js';
let current=null;
export function runtime(){if(!current)throw Error('Macro runtime has no active snapshot');return current}
export function withRuntime(value,fn){
 if(current)throw Error('Concurrent macro runtime');
 current=value;try{return fn()}finally{current=null}
}
export const isFalseBoolean=v=>['off','false','0'].includes(String(v??'').trim().toLowerCase());
export const isTrueBoolean=v=>['on','true','1'].includes(String(v??'').trim().toLowerCase());
export function report(code,name=''){
 const clean=String(name).replace(/[^a-zA-Z0-9_/-]/g,'').slice(0,80);
 if(current)current.warnings.add(code+(clean?': '+clean:''));
}
export function boundedWhitespace(ch,count){const n=Number(count??1);if(!Number.isSafeInteger(n)||n<0||n>10000)throw Error('Whitespace limit');return ch.repeat(n)}
export function boundedDice(formula){
 // droll receives only bounded standard dice formulae; do not allocate unbounded arrays.
 const m=/^(\d+)d(\d+)([+-]\d+)?$/i.exec(formula);
 if(!m)return false;const n=Number(m[1]),s=Number(m[2]),k=Number(m[3]??0);
 return n>=1&&n<=1000&&s>=1&&s<=1000000&&Number.isSafeInteger(k)&&Number.isSafeInteger(n*s+k)&&Number.isSafeInteger(n+k);
}
export const power_user={
 get instruct(){return {enabled:false}},
 get sysprompt(){return {enabled:runtime().systemEnabled,content:runtime().env.defaultsystemprompt??''}},
 get prefer_character_prompt(){return runtime().preferCharacterPrompt},
 get context(){return {example_separator:runtime().env.exampleseparator??'',chat_start:runtime().env.chatstart??''}}
};
function read(global,name){const r=runtime();return global?r.persistent.global.get(name):r.vars.has(name)?r.vars.get(name):r.persistent.chat.get(name)}
function write(global,name,value){
 const r=runtime(),v=String(value??'');
 if(!variableName(name))throw Error('Invalid variable name');
 if(global){
  if(!r.persistent.allowWrite||!r.persistent.allowGlobalWrite)throw Error('Global writes require transaction');
  const next=new Map(r.persistent.global);next.set(name,v);validateVariables(Object.fromEntries(next));r.persistent.global.set(name,v);
 }else{
  if(v.length>100000||!r.vars.has(name)&&r.vars.size>=256)throw Error('Local variable limit');
  r.vars.set(name,v);
 }
}
function remove(global,name){
 const r=runtime();if(!variableName(name))throw Error('Invalid variable name');
 if(global){if(!r.persistent.allowWrite||!r.persistent.allowGlobalWrite)throw Error('Global writes require transaction');r.persistent.global.delete(name)}
 else if(r.persistent.chat.has(name)){if(!r.vars.has(name)&&r.vars.size>=256)throw Error('Local variable limit');r.vars.set(name,undefined)}else r.vars.delete(name);
}
function access(global){
 return {
  get(name,opts){const v=read(global,name);if(opts?.index!==undefined){const p=indexedVariable(v,String(opts.index));if(!p.ok)throw Error('Invalid indexed access');return p.value}return v??''},
  has:name=>read(global,name)!==undefined,
  set(name,value,opts){if(opts?.index!==undefined){const p=indexedVariable(read(global,name),String(opts.index),String(value));if(!p.ok)throw Error('Invalid indexed write');write(global,name,p.value)}else write(global,name,value)},
  del:name=>remove(global,name),
  add(name,value){const old=read(global,name)??'',a=Number(old),b=Number(value);write(global,name,Number.isFinite(a)&&Number.isFinite(b)?String(a+b):old+String(value))},
  inc(name){const n=Number(read(global,name)??'')+1;if(!Number.isFinite(n))throw Error('Invalid numeric variable');write(global,name,n);return n},
  dec(name){const n=Number(read(global,name)??'')-1;if(!Number.isFinite(n))throw Error('Invalid numeric variable');write(global,name,n);return n}
 }
}
export const variableContext={variables:{local:access(false),global:access(true)}};
