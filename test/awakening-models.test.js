import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {startAwakeningModels,awakeningModelSpecs} from '../lib/awakening-models.js';
test('Awakening launches only missing local listeners and owns only its own processes',async()=>{
 const specs=awakeningModelSpecs('/tmp/models-test'),calls=[],killed=[];
 const launch=(cmd,args,options)=>{calls.push({cmd,args,options});const child=new EventEmitter();child.kill=sig=>{killed.push(sig);queueMicrotask(()=>child.emit('exit',null,sig));return true};return child};
 const opts={specs,enabled:true,bge:true,occupied:async port=>port===18765,fileStat:async()=>({isFile:()=>true}),launch,log:()=>{}};
 const manager=await startAwakeningModels(opts);
 assert.equal(calls.length,1);assert.equal(calls[0].cmd,'llama-server');assert(calls[0].args.includes('--reranking'));assert(calls[0].args.includes('127.0.0.1'));assert.equal(calls[0].options.shell,false);
 assert.equal(await manager.stop(),true);assert.deepEqual(killed,['SIGTERM']);
 const disabled=await startAwakeningModels({...opts,enabled:false});disabled.stop();assert.equal(calls.length,1);
 const noBge=await startAwakeningModels({...opts,bge:false});noBge.stop();assert.equal(calls.length,1);
});

test('Awakening readiness verifies the two actual loopback inference contracts and coalesces checks',async()=>{
 const {createAwakeningStatus}=await import('../lib/awakening-models.js');
 let now=1000,phase='mixed',calls=[];
 const fetcher=async(url,opts)=>{
  calls.push({url,method:opts.method??'GET',body:opts.body});
  if(url.endsWith('/health'))return new Response('{}',{status:phase==='loading'&&url.includes('18766')?503:200});
  if(url.endsWith('/v1/embeddings'))return Response.json({data:[{index:0,embedding:phase==='bad-e5'?[1]:[1,...Array(383).fill(0)]}]});
  return Response.json({results:[{index:0,relevance_score:phase==='mixed'?'invalid':4.5}]});
 };
 const service=createAwakeningStatus({fetcher,clock:()=>now,bgeEnabled:()=>true});
 const [a,b]=await Promise.all([service.read(),service.read()]);assert.deepEqual(a,b);assert.equal(a.e5,'ready');assert.equal(a.bge,'incompatible');assert.equal(calls.length,4);
 assert(calls.every(x=>x.url.startsWith('http://127.0.0.1:')));
 assert(calls.filter(x=>x.body).every(x=>x.body.includes('readiness probe')));
 phase='ready';await service.read();assert.equal(calls.length,4);
 service.invalidate();const ready=await service.read();assert.equal(ready.bge,'ready');assert.equal(calls.length,8);
 now+=31000;phase='loading';const loading=await service.read();assert.equal(loading.bge,'loading');assert.equal(calls.length,11);
 now+=7000;phase='bad-e5';const bad=await service.read();assert.equal(bad.e5,'incompatible');assert.equal(bad.bge,'ready');
 const disabled=createAwakeningStatus({fetcher,bgeEnabled:()=>false});const d=await disabled.read();assert.equal(d.bge,'disabled');
 const offline=createAwakeningStatus({fetcher:async()=>{throw Error('offline')}});assert.equal((await offline.read()).e5,'unavailable');
});

test('explicit readiness recheck bypasses the settled cache while parallel requests coalesce',async()=>{
 const {createAwakeningStatus}=await import('../lib/awakening-models.js');let calls=0;
 const svc=createAwakeningStatus({bgeEnabled:()=>false,fetcher:async(url)=>{calls++;return url.endsWith('/health')?new Response('{}'):Response.json({data:[{index:0,embedding:[1,...Array(383).fill(0)]}]})}});
 assert.equal((await svc.read()).e5,'ready');assert.equal(calls,2);
 await svc.read();assert.equal(calls,2);
 await Promise.all([svc.read({refresh:true}),svc.read({refresh:true})]);assert.equal(calls,4);
});

test('owned model retirement waits for exit, escalates only its own child, and coalesces stop calls',async()=>{
 const children=[],signals=[];
 const opts={enabled:true,specs:awakeningModelSpecs('/tmp/models-test'),occupied:async p=>p===18765,fileStat:async()=>({isFile:()=>true}),graceMs:15,killMs:50,log:()=>{},
  launch(){const c=new EventEmitter();c.pid=12345;c.kill=sig=>{signals.push(sig);if(sig==='SIGKILL')queueMicrotask(()=>c.emit('exit',null,sig));return true};children.push(c);return c}};
 const m=await startAwakeningModels(opts);assert.equal(children.length,1);
 const first=m.stop(),second=m.stop();assert.equal(first,second);assert.deepEqual(signals,['SIGTERM']);
 assert.equal(await first,true);assert.deepEqual(signals,['SIGTERM','SIGKILL']);
 assert.equal(await m.stop(),true);m.forceStop();assert.equal(signals.length,2);
});
test('failed kill is retried, not mistaken for exit; lifecycle waits before launching replacement',async()=>{
 const {createAwakeningLifecycle}=await import('../lib/awakening-models.js');
 const children=[],signals=[],events=[];
 const launch=()=>{const c=new EventEmitter();c.pid=23456+children.length;c.kill=sig=>{signals.push([c.pid,sig]);if(sig==='SIGTERM')queueMicrotask(()=>c.emit('error',Error('simulated kill failure')));return false};children.push(c);return c};
 const start=opts=>startAwakeningModels({...opts,bge:false,specs:awakeningModelSpecs('/tmp/models-test'),occupied:async()=>false,fileStat:async()=>({isFile:()=>true}),launch,graceMs:5,killMs:5,log:()=>{}});
 const life=createAwakeningLifecycle({start,log:()=>{},invalidate:()=>events.push('invalidate')});
 assert.equal(await life.sync(true),true);assert.equal(children.length,1);
 assert.equal(await life.sync(false),false);
 assert.deepEqual(signals,[[23456,'SIGTERM'],[23456,'SIGKILL']]);
 assert.equal(await life.sync(true),false);assert.equal(children.length,1);assert.deepEqual(signals,[[23456,'SIGTERM'],[23456,'SIGKILL'],[23456,'SIGTERM'],[23456,'SIGKILL']]);
 children[0].emit('exit',null,'SIGKILL');
 assert.equal(await life.sync(true),true);assert.equal(children.length,2);
 const close=life.close();children[1].emit('exit',null,'SIGTERM');
 assert.equal(await close,true);assert.equal(await life.sync(true),false);assert.equal(children.length,2);
});
test('shutdown cancels model startup while a port check is pending',async()=>{
 const {createAwakeningLifecycle}=await import('../lib/awakening-models.js');
 let release,entered,launches=0;const waiting=new Promise(resolve=>{entered=resolve});
 const life=createAwakeningLifecycle({log:()=>{},start:opts=>startAwakeningModels({...opts,specs:awakeningModelSpecs('/tmp/models-test'),occupied:()=>{entered();return new Promise(resolve=>{release=resolve})},fileStat:async()=>({isFile:()=>true}),launch:()=>{launches++;throw Error('must not launch')}})});
 const starting=life.sync(true);await waiting;
 const closing=life.close();release(false);
 assert.equal(await starting,false);assert.equal(await closing,true);assert.equal(launches,0);
});
test('readiness invalidation aborts old request and cannot start its stale inference probe',async()=>{
 const {createAwakeningStatus}=await import('../lib/awakening-models.js');
 let release,oldSignal,calls=[];
 const svc=createAwakeningStatus({bgeEnabled:()=>false,fetcher:async(url,opts)=>{
  calls.push(url);if(calls.length===1){oldSignal=opts.signal;return new Promise(resolve=>{release=resolve})}
  return url.endsWith('/health')?new Response('{}'):Response.json({data:[{index:0,embedding:[1,...Array(383).fill(0)]}]});
 }});
 const first=svc.read();svc.invalidate();assert.equal(oldSignal.aborted,true);
 const next=await svc.read();assert.equal(next.e5,'ready');release(new Response('{}'));await first;
 assert.equal(calls.length,3,'old health completion must not start another inference');
 assert.equal((await svc.read()).e5,'ready');assert.equal(calls.length,3);
});
test('real owned subprocess ignoring SIGTERM is reaped after bounded escalation',{skip:process.platform==='win32'},async t=>{
 const {spawn}=await import('node:child_process'),{once}=await import('node:events');
 let child,ready;const m=await startAwakeningModels({enabled:true,bge:false,specs:awakeningModelSpecs('/tmp/models-test'),occupied:async()=>false,fileStat:async()=>({isFile:()=>true}),graceMs:40,killMs:1000,log:()=>{},
  launch(){child=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});process.stdout.write('ready');setInterval(()=>{},1000)"],{stdio:['ignore','pipe','ignore']});ready=once(child.stdout,'data');return child}});
 t.after(()=>{if(child?.exitCode===null&&child?.signalCode===null)child.kill('SIGKILL')});
 await ready;assert.equal(await m.stop(),true);assert.equal(child.signalCode,'SIGKILL');assert.equal(await m.stop(),true);
});

test('actual server switch and shutdown wait for owned model exit before replying or replacing',{skip:process.platform==='win32',timeout:20000},async t=>{
 const {mkdtemp,mkdir,readFile,writeFile,symlink,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os'),{fileURLToPath}=await import('node:url'),{spawn}=await import('node:child_process'),{once}=await import('node:events'),{createServer}=await import('node:net'),{setTimeout:delay}=await import('node:timers/promises');
 const project=fileURLToPath(new URL('../',import.meta.url)),root=await mkdtemp(join(tmpdir(),'awakening-server-')),app=join(root,'app'),data=join(root,'data'),log=join(root,'events');await mkdir(app);await mkdir(data);
 let child,closed,output='';
 t.after(async()=>{if(child?.exitCode===null&&child?.signalCode===null){child.kill('SIGTERM');await closed}await rm(root,{recursive:true,force:true})});
 for(const dir of ['lib','public','node_modules','vendor','tokenizer-local','linguistic-bundled','scripts'])await symlink(join(project,dir),join(app,dir),'junction');
 await writeFile(join(app,'package.json'),await readFile(join(project,'package.json')));
 await writeFile(join(app,'server.js'),(await readFile(join(project,'server.js'),'utf8')).replace("from './lib/awakening-models.js'","from './fixture-models.mjs'"));
 await writeFile(join(app,'fixture-models.mjs'),`
 import {createAwakeningLifecycle as original,startAwakeningModels} from './lib/awakening-models.js';
 import {spawn} from 'node:child_process';
 import {appendFileSync} from 'node:fs';
 export {createAwakeningStatus} from './lib/awakening-models.js';
 export function createAwakeningLifecycle(opts){
  return original({...opts,start:o=>startAwakeningModels({...o,occupied:async()=>false,fileStat:async()=>({isFile:()=>true}),graceMs:40,killMs:400,
   launch(){
    const c=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});process.stdout.write('ready');setInterval(()=>{},1000)"],{stdio:['ignore','pipe','ignore']});
    c.stdout.once('data',()=>appendFileSync(process.env.TEST_EVENTS,'ready:'+c.pid+'\\n'));
    c.once('exit',()=>appendFileSync(process.env.TEST_EVENTS,'exit:'+c.pid+'\\n'));return c;
   }})});
 }
 `);
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const origin='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.js','--no-open'],{cwd:app,env:{...process.env,PORT:String(port),STARLIGHT_DATA:data,STARLIGHT_TEST_FIXTURES:'1',STARLIGHT_AWAKENING:'1',STARLIGHT_AWAKENING_BGE:'1',TEST_EVENTS:log},stdio:['ignore','pipe','pipe']});closed=once(child,'exit');
 for(const p of [child.stdout,child.stderr])p.on('data',b=>output=(output+b.toString()).slice(-3000));
 async function until(fn){const start=Date.now();while(Date.now()-start<8000){const v=await fn();if(v)return v;if(child.exitCode!==null)break;await delay(20)}throw Error('Expected model state: '+output)}
 async function events(){try{return (await readFile(log,'utf8')).trim().split('\n').filter(Boolean)}catch{return []}}
 const {instance}=await until(async()=>{try{const r=await fetch(origin+'/api/update/status',{headers:{'X-Starlight-Import':'1'}});return r.ok?await r.json():null}catch{return null}});
 await until(async()=>(await events()).filter(x=>x.startsWith('ready:')).length===2);
 let revision=0;const headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json','X-Starlight-Instance':instance};
 async function toggle(awakeningEnabled){const r=await fetch(origin+'/api/chronicle/settings',{method:'POST',headers,body:JSON.stringify({revision,settings:{awakeningEnabled,context:100000,maxOutput:16000,recent:60,budget:20000,recapsPerVolume:30,volumesPerEpoch:12,reservePercent:10}})});const v=await r.json();assert.equal(r.status,200,JSON.stringify(v));revision=v.revision}
 await toggle(false);const stopped=await events();assert.equal(stopped.filter(x=>x.startsWith('exit:')).length,2);
 await toggle(true);await until(async()=>(await events()).filter(x=>x.startsWith('ready:')).length===4);
 const beforeShutdown=await events();assert.ok(beforeShutdown.slice(2,4).every(x=>x.startsWith('exit:')));
 child.kill('SIGTERM');await closed;const ended=await events();assert.equal(ended.filter(x=>x.startsWith('exit:')).length,4);
});
