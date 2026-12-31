import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createScopedCompiler,createIsolatedClient} from '../lib/isolated-runtime.js';
import {tokenizedCompile} from '../lib/tokenized-compile.js';
import {awaken} from '../lib/astral-awakening.js';
import {defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

function fakeChild(handler,log){
 const child=new EventEmitter();child.connected=true;
 child.ref=child.unref=()=>{};child.channel={ref(){},unref(){}};
 child.kill=()=>{log.push('kill');child.connected=false;queueMicrotask(()=>child.emit('exit',null,'SIGKILL'));};
 child.disconnect=()=>{child.connected=false;queueMicrotask(()=>child.emit('exit',0,null));};
 child.send=(message,callback)=>{log.push(message);callback?.(null);handler(message,m=>child.emit('message',m));};
 return child;
}
const fixture={rows:[{mes:'The visitor enters the harbor.',is_user:true,_memoryRef:{id:'r',hash:'h'}}],draft:'Where is the lantern?',memory:{...emptyMemory(),mode:'chronicle',stableConfig:{living:true,awakening:true},worldPulseEnabled:true,sharedAllocatorEnabled:true},preset:defaultPreset(),settings:{context:64000,output:1500},seed:'fixed',macroRandomSeed:'fixed'};
test('real isolated deadline kills the stalled child and retries once with the exact ordinary memory',async()=>{
 const log=[];let launches=0;
 const compiler=createScopedCompiler({createClient:opts=>createIsolatedClient({...opts,spawnChild:()=>{
  const n=++launches;return fakeChild((m,reply)=>{if(n===1)return;tokenizedCompile(m.data).then(result=>reply({id:m.id,result}),e=>reply({id:m.id,error:e.message}));},log)
 }})});
 const before=JSON.stringify(fixture);
 try{
  const result=await compiler.compile(fixture,{timeout:30,semanticFallback:true,fallbackTimeout:2000});
  assert.equal(launches,2);assert(log.includes('kill'));
  const jobs=log.filter(x=>typeof x==='object');assert.equal(jobs.length,2);
  assert.equal(jobs[0].data.awakeningBudgetMs,1);
  assert.deepEqual(jobs[1].data,{...fixture,skipOptionalAwakening:true});
  assert.equal(result.memory.awakening.reason,'compiler-deadline');
  const expected=await tokenizedCompile({...fixture,memory:{...fixture.memory,stableConfig:{...fixture.memory.stableConfig,awakening:false}}});
  assert.deepEqual(result.messages,expected.messages);
  assert.deepEqual(result.trace,expected.trace);
  assert.equal(result.blocked,false);assert.equal(JSON.stringify(fixture),before);
 }finally{compiler.close()}
});
test('Stop and non-timeout errors never start a second compiler; ordinary timeouts stay bounded',async()=>{
 for(const mode of ['stop','error','ordinary','double-timeout']){
  let launches=0;const log=[];
  const compiler=createScopedCompiler({createClient:opts=>createIsolatedClient({...opts,spawnChild:()=>{
   launches++;return fakeChild((m,reply)=>{if(mode==='error')queueMicrotask(()=>reply({id:m.id,error:'fixture invalid prompt'}));},log)
  }})});
  const stop=new AbortController();let timer;
  if(mode==='stop')timer=setTimeout(()=>stop.abort(Error('user stopped')),5);
  try{
   await assert.rejects(compiler.compile(fixture,{timeout:30,semanticFallback:mode!=='ordinary',fallbackTimeout:30,signal:stop.signal}),mode==='stop'?/user stopped/:mode==='error'?/invalid prompt/:/exceeded time limit/);
   assert.equal(launches,mode==='double-timeout'?2:1,mode);
  }finally{clearTimeout(timer);compiler.close()}
 }
});
test('source refinement passes its own shorter deadline to the local embedding request',async()=>{
 const quote='The groundskeeper handed the brass latch key to the visitor by the oak door.';
 const text='The visitor obtained authorized access.';
 const row={mes:'<ru>'+quote+'</ru>',_memoryRef:{id:'r',hash:'h'}};
 const fact={id:'a',kind:'genesis',scope:'current',category:'event',text,quote,source:row._memoryRef};
 const input={memory:{mode:'chronicle',stableConfig:{living:true},facts:[fact]},rows:[row],draft:'Who received the brass latch key?'};
 let sourceAborted=false;const vector=[1,...Array(383).fill(0)],started=performance.now();
 const keepAlive=setInterval(()=>{},100);
 try{
  const result=await awaken(input,{enabled:true,bge:false,timeout:6500,embed:async (xs,{signal}={})=>{
   if(xs.includes('passage: '+quote))return await new Promise((resolve,reject)=>{
    assert(signal);const abort=()=>{sourceAborted=true;reject(signal.reason)};signal.aborted?abort():signal.addEventListener('abort',abort,{once:true});
   });
   return xs.map(()=>vector);
  }});
  assert(sourceAborted);assert.equal(result.sourceState,'deadline');assert.equal(result.status,'local-e5');
  assert(result.input.linguistic.dense.hits.some(h=>h.id==='a'));assert(performance.now()-started<5000);
 }finally{clearInterval(keepAlive)}
});

test('deadline fallback waits for actual exit and never forks over an unconfirmed retirement',async()=>{
 for(const exitDelay of [45,null]){
  let launches=0,exited=false,retiredChild=null;
  const compiler=createScopedCompiler({createClient:opts=>createIsolatedClient({...opts,retirementMs:100,spawnChild:()=>{
   const n=++launches;if(n===2)assert(exited,'new fork raced prior exit');
   const child=fakeChild((m,reply)=>{if(n===2)queueMicrotask(()=>reply({id:m.id,result:{ok:true}}));},[]);
   if(n===1){retiredChild=child;child.kill=()=>{child.connected=false;if(exitDelay!==null)setTimeout(()=>{exited=true;child.emit('exit',null,'SIGKILL')},exitDelay)}}
   return child;
  }})});
  try{
   if(exitDelay!==null){
    const t=performance.now();assert.equal((await compiler.compile(fixture,{timeout:10,semanticFallback:true,fallbackTimeout:500})).ok,true);
    assert(performance.now()-t>=exitDelay);assert.equal(launches,2);
   }else{
    await assert.rejects(compiler.compile(fixture,{timeout:10,semanticFallback:true,fallbackTimeout:500}),/has not exited/);
    await assert.rejects(compiler.compile(fixture,{timeout:10,semanticFallback:true,fallbackTimeout:500}),/has not exited/);
    assert.equal(launches,1);exited=true;retiredChild.emit('exit',null,'SIGKILL');
    assert.equal((await compiler.compile(fixture,{timeout:500,semanticFallback:false})).ok,true);assert.equal(launches,2);
   }
  }finally{await compiler.close()}
 }
});
