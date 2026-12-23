// Starlight-owned headless adapter. Every script receives its own temporary state.
import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {evaluateOriginal} from '../silly-macros/index.js';
import {isFalseBoolean,isTrueBoolean,variableContext,withRuntime} from '../silly-macros/bridge.js';
import {SlashCommandEnumValue} from './SlashCommandEnumValue.js';
export {isFalseBoolean,isTrueBoolean};
export const uuidv4=randomUUID;
export const power_user={experimental_macro_engine:true,stscript:{parser:{flags:{}}}};
const scope=new AsyncLocalStorage();
export function runContext(context,fn){return scope.run(context,fn)}
export function state(){const s=scope.getStore();if(!s)throw Error('No active script');return s}
export function chargeStep(executor){const s=state();if(++s.steps>1000||Date.now()>s.deadline)throw Error('Script execution limit');if(s.trace&&executor&&s.trace.length<1000)s.trace.push({step:s.steps,command:String(executor.name??'').slice(0,80),start:Number.isInteger(executor.start)?executor.start:null,end:Number.isInteger(executor.end)?executor.end:null,depth:s.depth})}
export function checkName(name){if(typeof name!=='string'||!/^[\w.-]{1,128}$/.test(name)||['__proto__','prototype','constructor'].includes(name))throw Error('Invalid script name')}
export function checkIndex(index){const i=String(index);checkName(i);const n=Number(i);if(Number.isFinite(n)&&(!Number.isInteger(n)||n<0||n>1023))throw Error('Index limit')}
export function escapeRegex(s){return String(s).replace(/[.*+?^$()|[\]\\]/g,'\\$&')}
export function delay(ms){return new Promise(r=>setTimeout(r,Math.max(0,Math.min(1000,Number(ms)||0))))}
export function convertValueType(value,type){if(type==='number')return Number(value);if(type==='boolean')return isTrueBoolean(value);if(type==='object'||type==='array')return JSON.parse(value);return value}
export const commonEnumProviders={boolean:()=>()=>['true','false'].map(x=>new SlashCommandEnumValue(x))};
export function substituteParams(text,options={}){
 if(typeof text!=='string'||!text)return text??'';
 const s=state(),warnings=new Set();
 const result=evaluateOriginal(text,s.env,warnings,s.seed,s.vars,s.persistent,{dynamicMacros:options.dynamicMacros??{}});
 if(warnings.size)throw Error('Macro expansion failed: '+[...warnings].join('; '));
 return result;
}
export function withVariables(global,fn){const s=state();return withRuntime({env:s.env,warnings:s.warnings,seed:s.seed,vars:s.vars,persistent:s.persistent,systemEnabled:false,preferCharacterPrompt:false},()=>fn(global?variableContext.variables.global:variableContext.variables.local))}
