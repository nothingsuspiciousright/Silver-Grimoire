import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryPresetPrefix} from '../lib/memory-preset.js';

const id='a'.repeat(32),enabled={chronicleAux:{includePreset:true}};
const preset={prompts:[
 {identifier:'a',name:'A',role:'system',content:'First',enabled:true},
 {identifier:'b',name:'B',role:'system',content:'Disabled',enabled:true},
 {identifier:'c',name:'C',role:'system',content:'Second',enabled:true}
],prompt_order:[{character_id:100001,order:[{identifier:'c',enabled:true},{identifier:'b',enabled:false},{identifier:'a',enabled:true}]}]};

test('memory preset is off by default and never reads preset store',async()=>{
 assert.equal(await memoryPresetPrefix(null,{},{}),'');
 assert.equal(await memoryPresetPrefix(null,{}, {chronicleAux:{includePreset:false}}),'');
});
test('memory preset respects active shared selection and block order',async()=>{
 const spectrum={shared:async()=>({preset:id}),get:async key=>{assert.equal(key,id);return {preset}}};
 const result=await memoryPresetPrefix(spectrum,{spectrum:{}},enabled);
 assert.ok(result.includes('Second\n\nFirst'));
 assert.ok(!result.includes('Disabled'));
 assert.ok(result.endsWith('take precedence.\n\n'));
});
test('no selected preset adds no guidance',async()=>{
 assert.equal(await memoryPresetPrefix({shared:async()=>({preset:null})},{spectrum:{preset:id}},enabled),'');
});
