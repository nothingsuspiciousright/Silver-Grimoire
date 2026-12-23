// First headless STscript package. No chat, filesystem, network, extension or model actions.
import {randomUUID} from 'node:crypto';
import {registerAlchemist} from './alchemist.js';
import {registerStoryCommands} from './story-commands.js';
import {registerOracle} from './oracle.js';
import {SlashCommandParser} from './SlashCommandParser.js';
import {SlashCommand} from './SlashCommand.js';
import {SlashCommandArgument,ARGUMENT_TYPE} from './SlashCommandArgument.js';
import {SlashCommandClosure} from './SlashCommandClosure.js';
import {SlashCommandAbortController} from './SlashCommandAbortController.js';
import {SlashCommandBreakController} from './SlashCommandBreakController.js';
import {SlashCommandNamedArgumentAssignment} from './SlashCommandNamedArgumentAssignment.js';
import {runContext,state,chargeStep,checkName,checkIndex,withVariables,isFalseBoolean} from './bridge.js';
const arg=()=>SlashCommandArgument.fromProps({description:'Value',typeList:Object.values(ARGUMENT_TYPE)});
const add=(name,callback,opts={})=>SlashCommandParser.addCommandObject(SlashCommand.fromProps({name,callback,unnamedArgumentList:[arg()],...opts}));
const text=x=>{if(x instanceof SlashCommandClosure)throw Error('Text expected, not closure');return Array.isArray(x)?JSON.stringify(x):String(x??'')};
const list=x=>Array.isArray(x)?x:[x];
function bounded(v){if(typeof v==='string'&&v.length>100000)throw Error('Script value limit');return v}
add('pass',(_,v)=>bounded(Array.isArray(v)?text(v):v),{aliases:['return']});
add('echo',(a,v)=>{const s=state(),value=bounded(text(v));if(s.events.length>=100)throw Error('Script output limit');s.events.push({type:'echo',severity:['info','success','warning','error'].includes(a.severity)?a.severity:'info',text:value});return value});
add('let',(a,v)=>{const x=[...list(v)],key=a.key??x.shift(),value=a.key!==undefined?x.length===1?x[0]:x.join(' '):x.length===1?x[0]:x.join(' ');checkName(key);if(Object.keys(a._scope.variables).length>=256)throw Error('Scoped variable limit');a._scope.letVariable(key,bounded(value));return value??''},{splitUnnamedArgument:true,splitUnnamedArgumentCount:1});
add('var',(a,v)=>{const x=[...list(v)],key=a.key??x.shift();checkName(key);if(a.index!==undefined)checkIndex(a.index);if(a.key!==undefined&&a._hasUnnamedArgument||a.key===undefined&&x.length){const value=x.length===1?x[0]:x.join(' ');return a._scope.setVariable(key,bounded(value),a.index,a.as??a.type)}return a._scope.getVariable(key,a.index)},{splitUnnamedArgument:true,splitUnnamedArgumentCount:1});
async function executeClosure(a,v){
 let c=v;
 if(typeof c==='string'){
  if(a._scope.existsVariable(c))c=a._scope.getVariable(c);
  else{
   const source=state().scripts?.[c];
   if(typeof source!=='string'||!Object.hasOwn(state().scripts,c))throw Error('Unknown closure or script reply');
   if(source.length>32768||(source.match(/\{:/g)?.length??0)>64)throw Error('Script source limit');
   c=new SlashCommandParser().parse(source,true,a._parserFlags,a._abortController);
  }
 }
 if(!(c instanceof SlashCommandClosure))throw Error('Closure expected');
 const s=state();if(++s.depth>32)throw Error('Script execution depth limit');
 try{
  const copy=c.getCopy();copy.scope.parent=a._scope;copy.abortController=a._abortController;copy.breakController=new SlashCommandBreakController();copy.providedArgumentList=[];
  for(const def of copy.argumentList){if(Object.hasOwn(a,def.name)&&!def.name.startsWith('_')){const x=new SlashCommandNamedArgumentAssignment();x.name=def.name;x.value=a[def.name];copy.providedArgumentList.push(x)}}
  return await copy.execute();
 }finally{s.depth--}
}
add('run',async(a,v)=>(await executeClosure(a,v)).pipe,{aliases:['call','exec']});
add('times',async(a,v)=>{const [count,c]=list(v),n=Number(count);if(!Number.isSafeInteger(n)||n<0||n>100)throw Error('Loop limit');let out='';for(let i=0;i<n;i++){chargeStep();const r=await executeClosure(a,c);out=r.pipe;if(r.isBreak||r.isAborted)break}return out},{splitUnnamedArgument:true,splitUnnamedArgumentCount:1});
function operand(v){
 const s=text(v);if(s!==''&&Number.isFinite(Number(s)))return Number(s);
 return withVariables(false,l=>l.has(s)?l.get(s):withVariablesFallback(s));
}
function withVariablesFallback(s){const r=state();return r.persistent.global.has(s)?r.persistent.global.get(s):s}
add('if',async(a,v)=>{
 const x=operand(a.left),y=operand(a.right),rule=a.rule??'eq',numeric=Number.isFinite(Number(x))&&Number.isFinite(Number(y)),l=numeric?Number(x):String(x),r=numeric?Number(y):String(y);
 const tests={eq:()=>l===r,neq:()=>l!==r,lt:()=>l<r,gt:()=>l>r,lte:()=>l<=r,gte:()=>l>=r,not:()=>!x||isFalseBoolean(x),in:()=>String(x).toLowerCase().includes(String(y).toLowerCase()),nin:()=>!String(x).toLowerCase().includes(String(y).toLowerCase())};
 if(!Object.hasOwn(tests,rule))throw Error('Unknown comparison');
 const chosen=tests[rule]()?v:a.else;if(chosen===undefined||chosen==='')return '';
 // Initially accept explicit closure syntax only, not an implicitly evaluated command string.
 return (await executeClosure(a,chosen)).pipe;
});
add('abort',(a,v)=>{a._abortController.abort(text(v)||'Script aborted',!isFalseBoolean(a.quiet??'true'));return ''});
registerAlchemist(add);
registerStoryCommands(add);
registerOracle(add);
add('closure-serialize',(_,v)=>{if(!(v instanceof SlashCommandClosure))throw Error('Closure expected');return v.rawText??''});
add('closure-deserialize',(a,v)=>{const source=String(v);if(source.length>32768||(source.match(/\{:/g)?.length??0)>64)throw Error('Closure source limit');const c=new SlashCommandParser().parse(source,true,a._parserFlags,a._abortController);c.scope.parent=a._scope;return c});
for(const global of [false,true]){
 const suffix=global?'globalvar':'var';
 for(const op of ['get','set','add','inc','dec','flush']){
  add(op+suffix,(a,v)=>withVariables(global,store=>{
   const key=(op==='set'||op==='add')?a.key:text(v);checkName(key);if(a.index!==undefined)checkIndex(a.index);
   const opts=a.index!==undefined?{index:a.index}:undefined;
   if(op==='get')return store.get(key,opts);
   if(op==='set'){store.set(key,text(v),opts);return store.get(key,opts)}
   if(op==='add'){store.add(key,text(v));return store.get(key)}
   if(op==='inc'||op==='dec')return String(store[op](key));
   store.del(key);return '';
  }));
 }
}
export function supportedCommands(){return Object.keys(SlashCommandParser.commands).filter(k=>!['/','#','breakpoint','parser-flag'].includes(k)).sort()}
export async function runSTscript(source,{env={user:'User',char:'Character'},local={},global={},scripts={},story=null,automation=false,requestDialog=null,trace=false}={}){
 if(typeof source!=='string'||source.length>32768)throw Error('Script source limit');
 if((source.match(/\{:/g)?.length??0)>64)throw Error('Script closure limit');
 for(const values of [local,global]){if(Object.keys(values).length>128)throw Error('Variable limit');for(const [k,v] of Object.entries(values)){checkName(k);if(typeof v!=='string'||v.length>16384)throw Error('Invalid initial variable')}}
 const s={env,story,automation,requestDialog,dialogCount:0,trace:trace===true?[]:null,actions:[],scripts:Object.assign(Object.create(null),scripts),vars:new Map(Object.entries(local)),persistent:{chat:new Map(),global:new Map(Object.entries(global)),allowWrite:true,allowGlobalWrite:true},seed:randomUUID(),warnings:new Set(),events:[],steps:0,depth:0,deadline:Date.now()+5000};
 return runContext(s,async()=>{
  const abort=new SlashCommandAbortController(),parser=new SlashCommandParser(),root=parser.parse(source,true,null,abort);
  root.breakController=new SlashCommandBreakController();
  const result=await root.execute();
  return {pipe:text(result.pipe),aborted:result.isAborted||abort.signal.aborted,events:s.events,actions:s.actions,steps:s.steps,...(s.trace?{trace:s.trace}:{}),local:Object.fromEntries(s.vars),global:Object.fromEntries(s.persistent.global)};
 });
}
