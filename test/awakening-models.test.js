import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {startAwakeningModels,awakeningModelSpecs} from '../lib/awakening-models.js';
test('Awakening launches only missing local listeners and owns only its own processes',async()=>{
 const specs=awakeningModelSpecs('/tmp/models-test'),calls=[],killed=[];
 const launch=(cmd,args,options)=>{calls.push({cmd,args,options});const child=new EventEmitter();child.kill=sig=>killed.push(sig);return child};
 const opts={specs,enabled:true,bge:true,occupied:async port=>port===18765,fileStat:async()=>({isFile:()=>true}),launch,log:()=>{}};
 const manager=await startAwakeningModels(opts);
 assert.equal(calls.length,1);assert.equal(calls[0].cmd,'llama-server');assert(calls[0].args.includes('--reranking'));assert(calls[0].args.includes('127.0.0.1'));assert.equal(calls[0].options.shell,false);
 manager.stop();assert.deepEqual(killed,['SIGTERM']);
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
