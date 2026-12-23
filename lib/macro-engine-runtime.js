// Normal launches prefer the original engine. A neutral, local startup check
// protects existing chats if the optional runtime cannot initialize.
// Never switch engines or retry an actual generation after expansion starts.
export async function selectMacroEngine(mode,load){
 if(mode==='portable')return {engine:null,status:'portable-explicit'};
 try{
  const engine=await load();
  const warnings=new Set(),vars=new Map(),state={chat:new Map(),global:new Map(),allowWrite:true,allowGlobalWrite:true};
  const output=engine.evaluateOriginal('{{user}}|{{reverse::abc}}|{{if::true::yes}}|{{setvar::sample::Blue}}{{getvar::sample}}',{user:'Reader',char:'Guide'},warnings,'startup-fixture',vars,state);
  if(output!=='Reader|cba|yes|Blue'||warnings.size)throw Error('Original macro startup check failed');
  return {engine,status:'original-ready'};
 }catch(e){
  if(mode==='original')throw e;
  return {engine:null,status:e?.code==='ERR_MODULE_NOT_FOUND'?'portable-missing-dependencies':'portable-startup-check-failed'};
 }
}
// Existing regression suites continue testing the portable implementation unless
// the original/auto engine is requested. Normal server and worker startup is auto.
const mode=process.env.STARLIGHT_MACRO_ENGINE??(process.env.NODE_TEST_CONTEXT?'portable':'auto');
const selected=await selectMacroEngine(mode,()=>import('./vendor/silly-macros/index.js'));
export const originalMacroEnabled=()=>selected.engine!==null;
export const macroEngineStatus=()=>selected.status;
export const expandOriginalMacros=(...args)=>selected.engine.evaluateOriginal(...args);
