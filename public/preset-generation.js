// Narrative generation options belong to a revisioned preset. Unmigrated
// presets retain the exact legacy connection behavior; auxiliary calls are separate.
export const generationKey='starlight_generation_options';
const booleans={inheritPresetSettings:true,stream:true,usage:false,media:false,requestTokenProbabilities:false,requestReasoning:false,saveReasoning:true,webSearch:false};
const enums={reasoning:['','auto','off','low','medium','high','xhigh'],imageQuality:['','low','medium','high'],verbosity:['','low','medium','high']};
const numbers={temperature:[0,2],top_p:[0,1],frequency_penalty:[-2,2],presence_penalty:[-2,2],top_k:[1,2147483647],seed:[0,2147483647]};
export const generationFields=[...Object.keys(booleans),...Object.keys(enums),...Object.keys(numbers),'stopSequences'];
export function normalizeGenerationOptions(value={}){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid preset generation options');
 const out={};
 for(const [key,fallback] of Object.entries(booleans)){const v=value[key];if(v!==undefined&&typeof v!=='boolean')throw Error('Invalid '+key);out[key]=v??fallback}
 for(const [key,allowed] of Object.entries(enums)){const v=value[key]??'';if(!allowed.includes(v))throw Error('Invalid '+key);out[key]=v}
 for(const [key,[min,max]] of Object.entries(numbers)){const v=value[key];if(v===undefined||v===null||v===''){out[key]=null;continue}if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||['top_k','seed'].includes(key)&&!Number.isSafeInteger(v))throw Error('Invalid '+key);out[key]=v}
 const stops=value.stopSequences??[];if(!Array.isArray(stops)||stops.length>5||stops.some(s=>typeof s!=='string'||!s.length||s.length>256))throw Error('Invalid Stop Sequences');out.stopSequences=[...stops];return out;
}
export function generationOptions(preset,profile){return normalizeGenerationOptions(preset?.extensions?.[generationKey]??Object.fromEntries(generationFields.filter(k=>profile?.[k]!==undefined).map(k=>[k,profile[k]])))}
export function withGenerationOptions(profile,options){
 if(!profile||options==null)return profile;
 const v=normalizeGenerationOptions(options),out={...profile};
 for(const k of generationFields){delete out[k];if(v[k]!==null)out[k]=v[k]}
 return out;
}
