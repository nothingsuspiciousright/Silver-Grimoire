import test from 'node:test';
import assert from 'node:assert/strict';
import {runtimeFlags,nativeCrash,createRestartBudget} from '../lib/runtime-guard.js';
import {isolatedTask,createIsolatedClient} from '../lib/isolated-runtime.js';
test('Node 24 guard is scoped and can be disabled',()=>{
 assert.deepEqual(runtimeFlags('24.17.0',{}),['--no-wasm-code-gc']);
 assert.deepEqual(runtimeFlags('24.17.0',{STARLIGHT_WASM_GUARD:'off'}),[]);
 assert.deepEqual(runtimeFlags('22.18.0',{}),[]);
 assert.equal(nativeCrash({signal:'SIGABRT'}),true);
 assert.equal(nativeCrash({code:75}),false);assert.equal(nativeCrash({signal:'SIGTERM'}),false);
 const allow=createRestartBudget();assert.equal(allow(0),true);assert.equal(allow(1000),true);assert.equal(allow(2000),false);assert.equal(allow(301000),true);
});
test('isolated tokenizer returns unsupported without touching server state',async()=>{
 const result=await isolatedTask('measure',{model:'unknown',messages:[],trace:[]});
 assert.equal(result.status,'unsupported');
});
test('isolated runtime rejects a failed task and remains usable',async()=>{
 const client=createIsolatedClient();
 try{await assert.rejects(client.request('unknown',{}),/Unknown isolated runtime task/);assert.equal((await client.request('measure',{model:'unknown',messages:[]})).status,'unsupported')}finally{client.close()}
});

test('child failure is contained and next request can start a fresh process',async()=>{
 const {fork}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const {spawn}=await import('node:child_process');
 let launches=0;
 const client=createIsolatedClient({spawnChild(entry,args,options){
  if(++launches===1)return spawn(process.execPath,['-e','process.on("message",()=>process.exit(1))'],{stdio:['ignore','ignore','ignore','ipc']});
  return fork(fileURLToPath(entry),args,options);
 }});
 try{
  await assert.rejects(client.request('measure',{model:'unknown',messages:[]}),/stopped/);
  assert.equal((await client.request('measure',{model:'unknown',messages:[]})).status,'unsupported');
  assert.equal(launches,2);
 }finally{client.close()}
});

test('explicit abort kills only the active isolated computation and allows the next request immediately',async()=>{
 const {fork,spawn}=await import('node:child_process');
 let launches=0,child,started;const ready=new Promise(r=>{started=r});
 const client=createIsolatedClient({timeout:20000,spawnChild(entry,args,options){
  if(++launches===1){child=spawn(process.execPath,['-e','process.on("message",()=>process.send({started:true}))'],{stdio:['ignore','ignore','ignore','ipc']});child.on('message',m=>{if(m.started)started()});return child}
  return fork(entry,args,options);
 }});
 const controller=new AbortController();
 try{
  const pending=client.request('compile',{}, {signal:controller.signal});
  await ready;
  controller.abort(new Error('explicit stop'));
  await assert.rejects(pending,/explicit stop/);
  assert.equal(child.killed,true);
  assert.equal((await client.request('measure',{model:'unknown',messages:[]})).status,'unsupported');
  assert.equal(launches,2);
  const ignored=new AbortController();ignored.abort(new Error('cancelled before start'));
  await assert.rejects(client.request('measure',{}, {signal:ignored.signal}),/cancelled before start/);
  assert.equal(launches,2);
 }finally{client.close()}
});

test('mobile compiler retirement selects the native Termux environment, not desktop Linux',async()=>{
 const {isTermuxRuntime}=await import('../lib/runtime-guard.js');
 assert.equal(isTermuxRuntime('android',{}),true);
 assert.equal(isTermuxRuntime('linux',{PREFIX:'/data/data/com.termux/files/usr'}),true);
 assert.equal(isTermuxRuntime('linux',{TERMUX_VERSION:'0.118'}),true);
 assert.equal(isTermuxRuntime('linux',{PREFIX:'/usr/local'}),false);
 assert.equal(isTermuxRuntime('win32',{TERMUX_VERSION:'fixture'}),false);
});

test('Termux launcher requests the shared wake lock once, bounded and never releases it',async()=>{
 const {requestTermuxWakeLock,termuxWakeLockStatus}=await import('../lib/runtime-guard.js');
 const env={TERMUX_VERSION:'fixture'},calls=[];
 const run=(file,args,options,done)=>{calls.push({file,args,timeout:options.timeout});done(null)};
 assert.equal(await requestTermuxWakeLock({platform:'linux',env,run}),'requested');
 assert.deepEqual(calls,[{file:'termux-wake-lock',args:[],timeout:4000}]);
 assert.equal(await requestTermuxWakeLock({platform:'win32',env,run}),'not-termux');
 assert.equal(await requestTermuxWakeLock({platform:'linux',env:{...env,STARLIGHT_TERMUX_WAKE_LOCK:'off'},run}),'disabled');
 assert.equal(calls.length,1);
 assert.equal(await requestTermuxWakeLock({platform:'android',env,run:(_f,_a,_o,done)=>done(Object.assign(Error('no command'),{code:'ENOENT'}))}),'unavailable');
 assert.equal(await requestTermuxWakeLock({platform:'android',env,run:()=>{throw Error('failed')}}),'failed');
 assert.equal(await requestTermuxWakeLock({platform:'android',env,run:()=>{},timeoutMs:1}),'failed');
 assert.equal(termuxWakeLockStatus({...env,STARLIGHT_WAKE_LOCK_RESULT:'requested'},'linux'),'requested');
 assert.equal(termuxWakeLockStatus({...env,STARLIGHT_WAKE_LOCK_RESULT:'private arbitrary data'},'linux'),'unknown');
 assert.equal(termuxWakeLockStatus(env,'linux'),'unknown');
});
