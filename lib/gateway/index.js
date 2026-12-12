// Silver Gateway — explicit protocol dispatch. Architecture follows the provider
// separation in SillyTavern src/endpoints/backends/chat-completions.js
// (upstream blob 22b0f92ecdfc8a72efc04f5cec5c87b78ee70e99).
// Preserve Starlight's established wire, error and safety semantics.
import * as openai from './openai.js';
import * as gemini from './gemini.js';
import * as anthropic from './anthropic.js';
import {postProcessMessages} from '../prompt-postprocessing.js';
import {fail} from './transport.js';
const adapters=Object.freeze({openai,gemini,anthropic});
export function providerAdapter(protocol){
 const key=protocol||'openai';
 if(!Object.hasOwn(adapters,key))fail('Unsupported provider protocol',422);
 return adapters[key];
}
export function providerBody(config,messages,maxTokens){
 const wire=config.toolWireMessages?messages:postProcessMessages(messages,config.promptPostProcessing,config.promptNames,config.squashBoundaries,config.protocol==='gemini'&&config.geminiPartsMode==='separate');
 return providerAdapter(config.protocol).buildPayload(config,wire,maxTokens);
}
export async function requestCompletion(config,messages,maxTokens,signal,emit,fetcher=fetch,onUsage=()=>{}){
 signal.throwIfAborted();
 const payload=providerBody(config,messages,maxTokens);
 return providerAdapter(config.protocol).complete(config,payload,signal,emit,fetcher,onUsage);
}

 // Local A/B comparison of the same compiled input. No provider calls.
 export function compareGeminiParts(config,messages,maxTokens){
  if(config.protocol!=='gemini')return null;
  const a=providerBody({...config,geminiPartsMode:'joined'},messages,maxTokens);
  const b=providerBody({...config,geminiPartsMode:'separate'},messages,maxTokens);
  const summarize=p=>({bytes:Buffer.byteLength(JSON.stringify(p)),systemParts:p.systemInstruction?.parts?.length??0,turns:p.contents.length,dialogueParts:p.contents.reduce((n,t)=>n+t.parts.length,0)});
  const changed=[];
  for(let i=0;i<Math.max(a.contents.length,b.contents.length);i++){
   const x=a.contents[i],y=b.contents[i];
   if(JSON.stringify(x)!==JSON.stringify(y))changed.push({index:i,role:x?.role??y?.role,joinedParts:x?.parts.length??null,separateParts:y?.parts.length??null});
  }
  return {joined:summarize(a),separate:summarize(b),sameSystem:JSON.stringify(a.systemInstruction)===JSON.stringify(b.systemInstruction),sameParameters:JSON.stringify(a.generationConfig)===JSON.stringify(b.generationConfig),sameRoles:JSON.stringify(a.contents.map(t=>t.role))===JSON.stringify(b.contents.map(t=>t.role)),changedTurns:changed.length,firstChangedTurn:changed[0]?.index??null,changes:changed.slice(0,100)};
 }
