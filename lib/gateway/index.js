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
