import test from 'node:test';
import assert from 'node:assert/strict';
import {runSTscript} from '../lib/vendor/silly-stscript/index.js';
test('upstream parser and closure pass values through pipe and macro expansion',async()=>{
 const r=await runSTscript('/pass Hello | /echo {{pipe}}, {{user}}');
 assert.equal(r.pipe,'Hello, User');assert.equal(r.events[0].text,'Hello, User');
});
test('closures and conditional execution',async()=>{
 const r=await runSTscript('/if left=1 right=1 rule=eq else={: /pass no :} {: /pass yes :} | /echo');
 assert.equal(r.pipe,'yes');
});
test('named closure and scope',async()=>{
 const r=await runSTscript('/let f {: /pass blue :} | /:f | /echo');
 assert.equal(r.pipe,'blue');
});
test('local variables and macros share temporary state, without persistence',async()=>{
 const r=await runSTscript('/setvar key=color Blue | /echo {{getvar::color}}');
 assert.equal(r.pipe,'Blue');assert.equal(r.local.color,'Blue');
 const next=await runSTscript('/echo {{getvar::color}}');assert.equal(next.pipe,'');
});
test('unknown commands, reserved arguments, prototype names and loop bounds are rejected',async()=>{
 for(const s of ['/generate hello','/echo _scope=bad test','/setvar key=__proto__ x','/times 101 {: /pass x :}'])await assert.rejects(runSTscript(s));
});
test('abort prevents subsequent commands',async()=>{
 const r=await runSTscript('/abort | /echo not executed');assert.equal(r.aborted,true);assert.equal(r.events.length,0);
});
