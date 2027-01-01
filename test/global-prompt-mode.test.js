import test from 'node:test';import assert from 'node:assert/strict';
import {readGlobalPromptMode,writeGlobalPromptMode,GLOBAL_PROMPT_MODE_KEY} from '../public/prompt-transport.js';
const memory=()=>{const kv=new Map();return {getItem:key=>kv.get(key)??null,setItem:(key,value)=>kv.set(key,String(value))}};
test('global transport mode migrates the active legacy profile once, not the next selected profile',()=>{
 const s=memory();assert.equal(readGlobalPromptMode(s), 'preset');assert.equal(s.getItem(GLOBAL_PROMPT_MODE_KEY),null);
 assert.equal(readGlobalPromptMode(s,'strict'),'strict');assert.equal(s.getItem(GLOBAL_PROMPT_MODE_KEY),'strict');assert.equal(readGlobalPromptMode(s,'none'),'strict');
 writeGlobalPromptMode(s,'semi');assert.equal(readGlobalPromptMode(s,'merge'),'semi');assert.throws(()=>writeGlobalPromptMode(s,'invalid'),/Invalid Prompt/);assert.equal(readGlobalPromptMode(s,'none'),'semi');
});
test('every selected or auxiliary profile and preset-derived narrative request uses the global mode',async t=>{
 const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),oldFetch=globalThis.fetch,oldDocument=globalThis.document;globalThis.document={getElementById:()=>null,documentElement:{dataset:{}},addEventListener() {}};const s=memory();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:s});t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;globalThis.fetch=oldFetch;if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument});
 s.setItem('starlight-connections-v1',JSON.stringify({selected:'one',profiles:[{id:'one',name:'One',endpoint:'https://example.test',model:'a',promptPostProcessing:'merge',inheritPresetSettings:true},{id:'two',name:'Two',endpoint:'https://example.test',model:'b',promptPostProcessing:'none'}]}));
 const c=await import('../public/connections.js?global-prompt-mode-regression');assert.equal(c.selectedConnection().promptPostProcessing,'merge');assert.equal(c.auxiliaryConnection('two').promptPostProcessing,'merge');
 writeGlobalPromptMode(s,'single');assert.equal(c.selectedConnection().promptPostProcessing,'single');assert.equal(c.auxiliaryConnection('two').promptPostProcessing,'single');assert.equal(c.chronicleConnection('@current').promptPostProcessing,'single');assert.equal(c.chronicleConnection('two').promptPostProcessing,'single');assert.equal(c.selectedConnection().inheritPresetSettings,true);
 globalThis.fetch=async path=>({ok:true,json:async()=>path.endsWith('/shared')?{settings:{preset:'p'}}:{id:'p',revision:4,preset:{extensions:{starlight_generation_options:{temperature:0.5}}}}});
 const narrative=await c.narrativeConnection({id:'s'});assert.equal(narrative.promptPostProcessing,'single');assert.equal(narrative.temperature,0.5);assert.equal(narrative.presetGenerationRevision.revision,4);
 // A stale autosave of legacy connection data cannot overwrite the separate choice.
 s.setItem('starlight-connections-v1',JSON.stringify({selected:'two',profiles:[{id:'two',endpoint:'https://example.test',model:'b',promptPostProcessing:'none'}]}));
 const reloaded=await import('../public/connections.js?global-prompt-mode-reload');assert.equal(reloaded.selectedConnection().promptPostProcessing,'single');
});
