import test from 'node:test';
import assert from 'node:assert/strict';
import {macro} from '../lib/spectrum-core.js';
import {referenceHash,referencePickIndex,requestRandom} from '../lib/macro-pick.js';
import {referenceMacroFixtures} from './macro-reference-fixtures.js';
for(const [name,input,expected] of referenceMacroFixtures)test('ST reference · '+name,()=>{
 const warnings=new Set(),persistent={chat:new Map(),global:new Map(),allowWrite:true,allowGlobalWrite:true};
 const actual=macro(input,{user:'User',char:'Character',group:'Character'},warnings,'fixture',new Map(),0,persistent);
 assert.equal(actual,expected);assert.deepEqual([...warnings],[]);
});
test('seedrandom upstream 3.0.5 known vector',()=>{
 assert.equal(requestRandom('hello.'),0.9282578795792454);
 const h=referenceHash('chat'),c=referenceHash('{{pick::A::B}}');
 assert.equal(referencePickIndex(2,h,c,0),referencePickIndex(2,h,c,0));
 assert(referencePickIndex(2,h,c,0)>=0&&referencePickIndex(2,h,c,0)<2);
});
