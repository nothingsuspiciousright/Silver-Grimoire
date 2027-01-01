import test from 'node:test';
import assert from 'node:assert/strict';
import {createStabilityTrace} from '../lib/stability-trace.js';
import {stabilityMark,browserStabilityReport,collectStabilityReport,createLocalPulse} from '../public/stability-trace.js';
function fixture(){
 let time=0,wall=100000,used=0,callback=null;
 const trace=createStabilityTrace({wall:()=>wall,mono:()=>time,cpu:()=>({user:used,system:0}),rss:()=>128*1048576,schedule:fn=>{assert.equal(callback,null);callback=fn;return {unref(){}}},cancel:()=>{callback=null}});
 return {trace,advance(ms,cpu=0,wallMs=ms){time+=ms;wall+=wallMs;used+=cpu},tick(){callback?.()},get scheduled(){return !!callback}};
}
test('records previous phase and CPU on event loop gap, never restarts idle sampling',()=>{
 const f=fixture();assert.equal(f.scheduled,false);
 const g=f.trace.begin('/api/generate');g.phase('compiler');f.advance(4300,800000);g.phase('prepare-request');
 const gap=f.trace.report().gaps[0];assert.equal(gap.monotonicMs,4300);assert.equal(gap.cpuMs,800);assert.equal(gap.active[0].phase,'compiler');
 g.finish();f.advance(1000);f.tick();assert.equal(f.scheduled,true);
 for(let i=0;i<5;i++){f.advance(1000);f.tick()}assert.equal(f.scheduled,false);
 f.advance(300000);const h=f.trace.begin('/api/credentials');h.finish();
 assert.equal(f.trace.report().gaps.length,1);f.trace.close();
});
test('bounded report excludes input path, arbitrary labels, and records overlapping operations',()=>{
 const f=fixture(),g=f.trace.begin('/api/stories/private-story-name'),h=f.trace.begin('/api/models/health');
 h.phase('credentials');g.phase('untrusted-private-data');f.advance(4000,0,4100);f.tick();
 assert.deepEqual(f.trace.report().gaps[0].active.map(x=>[x.operation,x.phase]),[['story','request'],['model-health','credentials']]);
 h.finish();g.finish();for(let i=0;i<150;i++){const a=f.trace.begin('/api/credentials');a.finish()}
 const r=f.trace.report();assert.equal(r.events.length,96);assert.equal(r.active.length,0);assert.doesNotMatch(JSON.stringify(r),/private-story-name|untrusted-private-data/);f.trace.close();
});
test('wall-clock-only jump is distinct from monotonic elapsed and bounded active entries',()=>{
 const f=fixture(),g=f.trace.begin('/api/generate');f.advance(1000,0,42000);f.tick();
 assert.equal(f.trace.report().gaps[0].monotonicMs,1000);assert.equal(f.trace.report().gaps[0].wallMs,42000);
 const a=Array.from({length:35},()=>f.trace.begin('/api/other'));assert.equal(f.trace.report().active.length,32);assert.equal(f.trace.report().omitted,4);a.forEach(x=>x.finish());g.finish();f.trace.close();
});
test('browser report remains available without a server and only includes fixed phases',async()=>{
 stabilityMark('connection:flush');stabilityMark('SECRET-KEY');stabilityMark('connection:done');
 const report=await collectStabilityReport(async()=>{throw Error('SECRET-ERROR')});
 assert.equal(report.status,'unavailable');assert.deepEqual(report.browser.events.map(x=>x.phase),['connection:flush','connection:done']);
 assert.doesNotMatch(JSON.stringify(report),/SECRET/);assert.equal(browserStabilityReport().events.length,2);
});

test('pulse counts without starting server timer or filling trace',()=>{
 const f=fixture();f.trace.pulse();f.advance(10000);f.trace.pulse();const report=f.trace.report();
 assert.deepEqual(report.pulse,{received:2,lastAt:110000});assert.equal(f.scheduled,false);assert.deepEqual(report.events,[]);assert.deepEqual(report.active,[]);
});
function pulseFixture(){
 let visible=true,time=100000,id=0;const queue=new Map(),calls=[];
 const pulse=createLocalPulse({visible:()=>visible,now:()=>time,schedule:(fn,delay)=>{const key=++id;queue.set(key,{fn,delay});return key},cancel:key=>queue.delete(key),fetcher:(path,opt)=>new Promise((resolve,reject)=>{
  const call={path,opt,resolve,reject};calls.push(call);opt.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});
 })});
 return {pulse,calls,queue,visibility(v){visible=v;pulse.visibilityChanged()},advance(ms){time+=ms},tick(){assert.equal(queue.size,1);const [key,{fn,delay}]=[...queue][0];queue.delete(key);fn();return delay}};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('opt-in pulse is visible-only, single-flight, never catches up or touches story APIs',async()=>{
 const f=pulseFixture();assert.equal(f.queue.size,0);assert.equal(f.calls.length,0);
 f.pulse.setEnabled(true);assert.equal(f.tick(),0);assert.equal(f.calls.length,1);assert.equal(f.queue.size,0);assert.equal(f.calls[0].path,'/api/diagnostics/pulse');assert.equal(f.calls[0].opt.body,undefined);
 f.visibility(false);assert.equal(f.calls[0].opt.signal.aborted,true);await settle();assert.equal(f.queue.size,0);assert.equal(f.pulse.report().cancelled,1);
 f.advance(300000);f.visibility(true);assert.equal(f.tick(),0);assert.equal(f.calls.length,2);
 f.calls[1].resolve({status:204});await settle();assert.equal(f.pulse.report().ok,1);assert.equal(f.tick(),10000);
 f.pulse.setEnabled(false);await settle();assert.equal(f.queue.size,0);assert.equal(f.calls[2].opt.signal.aborted,true);
});
test('pulse failures are bounded; stale instance stops until explicit restart',async()=>{
 const f=pulseFixture();f.pulse.setEnabled(true);
 for(let i=0;i<15;i++){f.tick();f.calls.at(-1).reject(Error('private'));await settle();f.advance(10000)}
 assert.equal(f.pulse.report().failures.length,12);assert.equal(f.pulse.report().failed,15);assert.doesNotMatch(JSON.stringify(f.pulse.report()),/private/);
 f.tick();f.calls.at(-1).resolve({status:409});await settle();assert.equal(f.pulse.report().stale,true);assert.equal(f.queue.size,0);
 f.visibility(false);f.visibility(true);assert.equal(f.queue.size,0);
});
