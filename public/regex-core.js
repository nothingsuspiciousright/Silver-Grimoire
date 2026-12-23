import {createRegexExecutor} from './silly-regex-engine.js';
// ST-style storage, display and prompt phases. Execute untrusted patterns only inside bounded workers.
// Preset exporters may carry both canonical and legacy arrays. Preserve order and
// suppress duplicate IDs (canonical wins); do not silently hide a distinct legacy list.
function scriptSources(p){return [[p?.extensions,'regex_scripts'],[p,'regex_scripts'],[p?.extensions,'regex']].filter(([o,k])=>Array.isArray(o?.[k]))}
export function scriptList(p){const out=[],ids=new Set(),anonymous=new Set();for(const [o,k] of scriptSources(p)){for(const r of o[k]){if(r?.id!=null){if(ids.has(r.id))continue;ids.add(r.id)}else{const key=JSON.stringify(r);if(anonymous.has(key))continue;anonymous.add(key)}out.push(r)}}return out}
export function setScriptList(p,rules){const sources=scriptSources(p);if(sources.length===1){const [o,k]=sources[0];o[k]=rules;return p}p.extensions={...p.extensions,regex_scripts:rules};delete p.regex_scripts;if(Array.isArray(p.extensions.regex))delete p.extensions.regex;return p}
// Same scope order as upstream SCRIPT_TYPES: global, preset, scoped character.
export function characterScripts(character){const card=character?.payload?.data??character?.payload;return scriptList(card)}
export function characterScriptsAllowed(character){return character?.regexAllowed===true}
export function setCharacterScripts(payload,rules){const out=structuredClone(payload);const card=out.data&&typeof out.data==='object'?out.data:out;setScriptList(card,rules);return out}
export function activeRegexScripts(global,preset,character){return [...(global?.enabled!==false?(global?.rules??[]):[]),...(preset?.extensions?.starlight_regex_enabled!==false?scriptList(preset):[]),...(characterScriptsAllowed(character)?characterScripts(character):[])]}
export function effectivePresetId(story,shared){return story?.assistant?null:shared?shared.preset??null:story?.spectrum?.preset??null}
let inspectedPreset=null;
export function rememberInspectedPreset(id){inspectedPreset=id||null}
export function lastInspectedPreset(){return inspectedPreset}

export function parsePattern(value){
 if(typeof value!=='string'||!value)throw Error('Invalid regex pattern');
 // Match SillyTavern's regexFromString convention for imported raw and /pattern/flags strings.
 const m=value.match(/(\/?)(.+)\1([a-z]*)/i);
 if(!m)return [value,''];
 if(m[3]&&!/^(?!.*?(.).*?\1)[gmixXsuUAJ]+$/.test(m[3]))return [value,''];
 return [m[2],m[3]];
}
export function validateRules(rules){if(!Array.isArray(rules))throw Error('Invalid regex scripts list');const ids=new Set();for(const r of rules){if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.findRegex!=='string'||typeof r.replaceString!=='string'||r.replaceString.length>100000||!Array.isArray(r.placement)||!r.placement.every(Number.isInteger))throw Error('Invalid regex script');if(r.id!=null){if(typeof r.id!=='string'||ids.has(r.id))throw Error('Duplicate or invalid script ID');ids.add(r.id)}}return rules}
// Editor only. Imported rules retain their native parsing and execution semantics.
// Compile for syntax, never run a user expression against text on the UI thread.
export function validateScriptEdit(rule){
 validateRules([rule]);
 if(!rule.findRegex)throw Error('Заполни поле Find Regex');
 const value=rule.substituteRegex?rule.findRegex.replace(/\{\{[^{}]+\}\}/g,'x'):rule.findRegex;
 const literal=/^\/([\s\S]*)\/([a-z]*)$/i.exec(value);
 const [source,flags]=literal?[literal[1],literal[2]]:parsePattern(value);
 new RegExp(source,flags);
 for(const k of ['minDepth','maxDepth'])if(rule[k]!=null&&!Number.isInteger(rule[k]))throw Error('Глубина должна быть целым числом');
 return rule;
}
export function importedRules(value){const a=Array.isArray(value)?value:scriptSources(value).length?scriptList(value):Array.isArray(value?.extension_settings?.regex)?value.extension_settings.regex:Array.isArray(value?.regex)?value.regex:value?.findRegex!==undefined?[value]:null;return validateRules(a)}
export const escapePattern=s=>String(s).replace(/[.*+?^${}()|[\]\\/]/g,'\\$&').replace(/\n/g,'\\n').replace(/\r/g,'\\r');
function substitute(s,env,escaped=false){return s.replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(m,k)=>{k=k.toLowerCase();if(!Object.hasOwn(env,k))return m;return escaped?escapePattern(env[k]):String(env[k])})}
// Built-in render features are separate from imported scripts.
export const nativeFeatures=[['header','Scene Header'],['stat','Statblocks · Easel & Contact'],['recap','Recap'],['transition','Scene Transitions'],['paper','Letters · Notes · Documents'],['dialogue','Celestial Whisper · Dialogue'],['recapAccents','Recap highlights · Core Items'],['reasoning','Oracle’s Reverie']];
export function nativeSettings(value){return Object.fromEntries(nativeFeatures.map(([k])=>[k,value?.[k]!==false]))}
const nativeTags=new Set(['ru','en','mobile_header','statblock','sola_easel','letter','diary','note','reasoning','think']);
function foreignTags(s){const counts=new Map();for(const m of s.matchAll(/<!--[^]*?-->|<\/?([a-z][\w:-]*)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'">])*?>/gi)){if(m[1]&&nativeTags.has(m[1].toLowerCase()))continue;counts.set(m[0],(counts.get(m[0])??0)+1)}return counts}
export function addsForeignMarkup(before,after){if(before===after||!after.includes('<'))return false;const prior=foreignTags(before);for(const [tag,n] of foreignTags(after))if(n>(prior.get(tag)??0))return true;return false}
export function runScripts(input,rules,{placement=2,depth,mode='prompt',edit=false,env={},trace=false,protectMarkup=mode==='display',onRuleStart=null}={}){
 let text=input;if(typeof text!=='string'||text.length>512000)throw Error('Regex input exceeds limit');const steps=[],guarded=[],guardedRefs=[];
 for(const r of rules){
  const name=String(r.scriptName??'Unnamed script'),record={name,id:r.id??null,status:'skipped',count:0};
  let reason=r.disabled?'disabled':!r.findRegex?'empty pattern':!r.placement?.includes(placement)?'placement':edit&&!r.runOnEdit?'runOnEdit':typeof depth==='number'&&(r.minDepth!=null&&Number(r.minDepth)>=-1&&depth<Number(r.minDepth)||r.maxDepth!=null&&Number(r.maxDepth)>=0&&depth>Number(r.maxDepth))?'depth':!(mode==='ordinary'&&!r.markdownOnly&&!r.promptOnly||mode==='display'&&r.markdownOnly||mode==='prompt'&&r.promptOnly)?'mode':null;
  if(reason){if(trace)steps.push({...record,reason});continue}
  onRuleStart?.(r);
  try{
   let replacementSize=0,invalid=false;
   const before=text,captures=[];
   // Macro expansion is supplied by Starlight's current worker-local environment.
   // The original executor controls ordering, capture replacement, trim and escaping.
   const substituteParams=(value,options={})=>substitute(value,options.name2Override?{...env,char:options.name2Override}:env);
   const substituteParamsExtended=(value,_options={},transform=null)=>value.replace(/\{\{\s*([^{}]+?)\s*\}\}/g,(m,k)=>{
    k=k.toLowerCase();if(!Object.hasOwn(env,k))return m;
    const v=String(env[k]);return transform?transform(v):v;
   });
   const executor=createRegexExecutor({substituteParams,substituteParamsExtended,
    onInvalid:()=>{invalid=true},
    onMatch:args=>{
     const groups=typeof args.at(-1)==='object'?args.at(-1):null,offset=args[args.length-(groups?3:2)],parts=args.slice(0,args.length-(groups?3:2));record.count++;
     if(trace&&captures.length<20)captures.push({match:parts[0]?.slice(0,2000),groups:parts.slice(1,21).map(v=>v?.slice(0,2000)),named:groups?Object.fromEntries(Object.entries(groups).slice(0,20).map(([k,v])=>[k,v?.slice(0,2000)])):null,offset});
    },
    onReplacement:value=>{replacementSize+=value.length;if(replacementSize>1000000)throw Error('Replacement output limit')}
   });
   text=executor({...r,substituteRegex:r.substituteRegex??0,trimStrings:Array.isArray(r.trimStrings)?r.trimStrings.filter(x=>typeof x==='string'):[]},text);
   if(invalid){if(trace)steps.push({...record,status:'invalid',reason:'Invalid regex pattern or flags'});continue}
   if(text.length>1000000)throw Error('Output limit');
   if(protectMarkup&&addsForeignMarkup(before,text)){text=before;guarded.push(name);if(r._displayDiagnostic)guardedRefs.push({...r._displayDiagnostic,name});if(trace)steps.push({...record,reason:'native HTML compatibility guard',captures});continue}
   if(trace)steps.push({...record,status:'applied',captures,changed:before!==text});
  }catch(e){throw Error(name+': '+e.message)}
 }
 return {text,steps,guarded,guardedRefs};
}
export function projectScripts(input,rules,options={}){return runScripts(input,rules,options)}
