import test from 'node:test';
import assert from 'node:assert/strict';
import {compile} from '../lib/spectrum-core.js';
import {referenceMacroFixtures} from './macro-reference-fixtures.js';
import {originalMacroEnabled,expandOriginalMacros} from '../lib/macro-engine-runtime.js';
const enabled=originalMacroEnabled();
const env={user:'User',char:'Character',group:'Character',macroNow:Date.UTC(2026,0,2,12)};
for(const [name,input,expected] of referenceMacroFixtures)test('Original engine · '+name,{skip:!enabled},()=>{
 const warnings=new Set(),p={chat:new Map(),global:new Map(),allowWrite:true,allowGlobalWrite:true};
 const actual=expandOriginalMacros(input,env,warnings,'fixture',new Map(),p);
 assert.equal(actual,expected);assert.deepEqual([...warnings],[]);
});
test('actual compiler uses the original walker, stages globals and preserves history',{skip:!enabled},()=>{
 const input={rows:[{mes:'A literal {{unknown}} in the chat.'}],globalVariables:{counter:'4'},preset:{prompts:[{identifier:'x',role:'system',content:'{{incglobalvar::counter}}|{{if::true::{{reverse::abc}}}}'},{identifier:'chatHistory',marker:true,role:'system'}]}};
 const r=compile(input);
 assert.equal(r.macroEngine,'silly-original');assert.equal(r.blocked,false,r.warnings.join(';'));assert.equal(r.messages[0].content,'5|cba');assert.deepEqual(r.globalVariableChanges,{counter:'5'});assert.equal(input.globalVariables.counter,'4');assert.equal(r.messages.at(-1).content,input.rows[0].mes);
});
test('unknown macros remain diagnosable',{skip:!enabled},()=>{
 const w=new Set(),p={chat:new Map(),global:new Map(),allowWrite:false};
 assert.equal(expandOriginalMacros('{{unknown::{{char}}}}',env,w,'fixture',new Map(),p),'{{unknown::Character}}');
 assert(w.has('Unsupported macro: unknown'));
});

test('original registry contains all pinned official builtins and aliases',{skip:!enabled},async()=>{
 const {registeredNames}=await import('../lib/vendor/silly-macros/index.js');
 const {readFileSync}=await import('node:fs');
 const reference=JSON.parse(readFileSync(new URL('./macro-registry-reference.json',import.meta.url),'utf8'));
 const names=new Set(registeredNames().map(x=>x.toLowerCase()));
 for(const group of Object.values(reference.groups))for(const name of [...group.names,...group.aliases])assert(names.has(name.toLowerCase()),name);
});
