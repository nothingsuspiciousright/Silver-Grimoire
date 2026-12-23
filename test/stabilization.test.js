import test from 'node:test';import assert from 'node:assert/strict';import {prefixHeights,captureAnchor,anchorTop,trimCache,parseMessage} from '../public/reader-core.js';
test('anchor survives height changes',()=>{assert.equal(anchorTop(prefixHeights([200,80,100]),captureAnchor(prefixHeights([100,100,100]),140)),240)});
test('cache byte and row budget protects visible row',()=>{const m=new Map(Array.from({length:100},(_,i)=>[i,{text:'x'.repeat(100),name:'n',date:''}]));const b=trimCache(m,new Set([0]),10,3000);assert(m.has(0));assert(m.size<=10&&b<=3000)});
test('BOM and sparse swipe indices',()=>{const row=parseMessage('\uFEFF{"mes":"b","swipes":["a",null,"b"],"swipe_id":2}',0);assert.equal(row.swipes[2],'b');assert.equal(row.chosen,2)});
test('invalid records rejected',()=>assert.throws(()=>parseMessage('{"foo":1}',0)));
