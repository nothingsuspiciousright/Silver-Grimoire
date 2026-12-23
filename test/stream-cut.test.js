import test from 'node:test';
import assert from 'node:assert/strict';
import {streamCut} from '../public/reader-core.js';
test('stream reveal preserves all text and surrogate pairs',()=>{
 const raw='Ночь опустилась над морем. ✨ Привет 🥹 '.repeat(20);let n=0,steps=0;
 while(n<raw.length){const next=streamCut(raw,n);assert(next>n);assert(!/[\uD800-\uDBFF]$/.test(raw.slice(0,next)));n=next;steps++}
 assert(steps>1);assert.equal(streamCut(raw,0,true),raw.length);
});
