import {buildAstralFocus,createAstralFocusSession} from './astral-focus.js';
import {postProcessMessages,normalizePromptMode} from './prompt-postprocessing.js';
import {compile,compileAssistant,estimate} from './spectrum-core.js';
import {awaken} from './astral-awakening.js';
import {createLocalTokenizer} from './local-tokenizer.js';
// One consistent counter per compilation. Missing packs fall back before allocation;
// encoding failure during compilation is an error, not a mixed-unit budget.
export async function tokenizedCompile(input,{tokenizer=createLocalTokenizer(),awakeningOptions,compilerCounts=null,isolatedSnapshot=false,focusBuilder=buildAstralFocus}={}){
 const model=input.tokenizerModel;
 let engine=null;
 if(model)try{engine=await tokenizer.prepare(model)}catch{}
 if(engine&&compilerCounts!==null)tokenizer.seedCounts?.(model,compilerCounts);
 const counter=engine?{name:engine.name,memoize:true,estimate:s=>engine.count(s)+6,method:engine.name+' · text + 6 per block; context minus output reserve'}:null;
 // Reuse only a worker-owned snapshot, not mutable inputs of in-process callers.
 const focusFor=isolatedSnapshot?createAstralFocusSession(focusBuilder):focusBuilder;
 const awakening=await awaken(input,{...awakeningOptions,focusFor});input=awakening.input;
 const result=input.assistantOnly?compileAssistant(input.rows,input.draft,input.settings,counter):compile(input,counter,{focusFor});
 if(result.memory){const {input:unused,...diagnostics}=awakening;result.memory.awakening=diagnostics;}
 result.budget.tokenizerStatus=engine?'local':model?'fallback':'not-selected';
 const preset=input.assistantOnly?null:input.preset;
 const mode=normalizePromptMode(input.promptPostProcessing,preset?.custom_prompt_post_processing);
 const squashBoundaries=preset?.squash_system_messages===true?result.trace.flatMap((entry,i)=>entry.source==='utility:new-chat'?[i]:[]):null;
 result.transport={mode,squashBoundaries};
 if((input.inheritPresetSettings??(input.promptPostProcessing==='preset'))&&preset){
  result.transport.sampling={};
  for(const key of ['temperature','frequency_penalty','presence_penalty','top_p','seed']){
   if(Number.isFinite(preset[key])&&(key!=='seed'||Number.isSafeInteger(preset.seed)&&preset.seed>=0))result.transport.sampling[key]=preset[key];
  }
 }
 if(mode!=='none'||squashBoundaries){
  const processed=postProcessMessages(result.messages,mode,result.promptNames,squashBoundaries),measure=counter?.estimate??estimate,estimated=processed.reduce((n,m)=>n+measure(m.content),0);
  result.postProcessing={mode,before:result.messages.length,after:processed.length,estimated};
  result.budget.postProcessing=result.postProcessing;
  if(estimated>result.budget.available){result.blocked=true;result.warnings.push('Post-processed prompt exceeds context budget; reduce context usage or choose another mode.')}
  if(input.localTokenizer===true)result.processedMessages=processed;
 }
 if(input.localTokenizer===true)result.tokenization=await tokenizer.measure(model,result.messages,result.trace);
 if(engine&&compilerCounts!==null&&!result.blocked)result.compilerCountCache=tokenizer.snapshotCounts?.(model)??[];
 return result;
}
