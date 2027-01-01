import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompilerPriority} from '../lib/compiler-priority.js';
test('foreground cancels diagnostic, reserves the next turn, and waits for actual release',async()=>{
 const gate=createCompilerPriority(),old=await gate.enter();
 const next=gate.enter({foreground:true});
 assert(old.signal.aborted);assert.match(old.signal.reason.message,/interrupted by foreground/);
 let acquired=false;next.then(()=>{acquired=true});
 await assert.rejects(gate.enter(),/already running/);
 await assert.rejects(gate.enter({foreground:true}),/already running/);
 assert.equal(acquired,false);assert.equal(gate.busy(),true);
 old.release();const live=await next;assert.equal(acquired,true);assert.equal(live.signal.aborted,false);
 await assert.rejects(gate.enter({foreground:true}),/already running/);
 await assert.rejects(gate.enter(),/already running/);
 assert.equal(live.signal.aborted,false);old.release();assert.equal(gate.busy(),true);
 live.release();assert.equal(gate.busy(),false);
});
test('stalled retirement and a cancelled pending foreground never allow a parallel compiler',async()=>{
 const gate=createCompilerPriority({retireMs:15}),old=await gate.enter();
 await assert.rejects(gate.enter({foreground:true}),/still stopping/);
 assert.equal(gate.busy(),true);
 const stop=new AbortController(),pending=gate.enter({foreground:true,signal:stop.signal});stop.abort(new Error('user cancelled'));
 await assert.rejects(pending,/user cancelled/);
 await assert.rejects(gate.enter(),/already running/);
 old.release();
 const fresh=await gate.enter();assert.equal(fresh.signal.aborted,false);fresh.release();
 assert.equal(gate.busy(),false);
});
test('client disconnect and foreground cancellation share the same signal; no cancellation reaches active real generation',async()=>{
 const gate=createCompilerPriority(),client=new AbortController(),old=await gate.enter({signal:client.signal});
 client.abort(new Error('browser closed'));assert.equal(old.signal.aborted,true);
 const next=gate.enter({foreground:true});assert.equal(gate.busy(),true);old.release();
 const live=await next;await assert.rejects(gate.enter(),/already running/);assert(!live.signal.aborted);live.release();
});
