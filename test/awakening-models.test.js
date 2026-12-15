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
