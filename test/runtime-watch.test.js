import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRuntimeWatch} from '../lib/runtime-watch.js';
import {createRequestActivity} from '../lib/request-activity.js';
test('bounded local monitor retains late browser and server events without private metadata, across server reload',async()=>{
 const root=await mkdtemp(join(tmpdir(),'runtime-watch-'));let wall=1700000000000,t=0;const memory=()=>({rssMiB:128,heapMiB:48,externalMiB:8,secret:'private'}),active=()=>({blocking:[{label:'Синхронизация моделей',count:1,seconds:5,secret:'private'},{label:'https://private.test/',count:1,seconds:5}],searches:0,passive:1});
 let w=createRuntimeWatch({root,now:()=>wall,mono:()=>t,memory,active,intervalMs:1000});
 try{
  assert(w.browser({kind:'browser-model-sync',ms:1200,outcome:'ok',key:'secret',endpoint:'private',at:'fake'}));
  assert(!w.browser({kind:'private prompt',ms:900}));
  assert(!w.browser({kind:'browser-gap',ms:10}));
  t=3500;wall+=3500;w.tick();w.request({label:'Синхронизация моделей',ms:4000});
  assert(w.browser({kind:'browser-gap',ms:2500}));
  assert(!w.browser({kind:'browser-long-task',ms:2000}));
  let r=await w.snapshot();assert(r.events.some(e=>e.kind==='server-gap'&&e.ms===2500));assert(r.events.some(e=>e.kind==='browser-model-sync'));assert(r.events.some(e=>e.operation==='Синхронизация моделей'));
  assert(!JSON.stringify(r).includes('private'));assert(!JSON.stringify(r).includes('secret'));assert(!JSON.stringify(r).includes('fake'));
  await w.close();const stored=await readFile(join(root,'diagnostics','runtime-watch.json'),'utf8');assert(!stored.includes('secret'));
  w=createRuntimeWatch({root,now:()=>wall,mono:()=>t,memory,active,intervalMs:1000});
  r=await w.snapshot();assert(r.events.some(e=>e.kind==='browser-gap'));
  for(let i=0;i<250;i++){wall+=2000;w.request({label:'Синхронизация моделей',ms:i})}
  assert.equal((await w.snapshot()).events.length,80);
 }finally{await w.close();await rm(root,{recursive:true,force:true})}
});
test('request tracking labels slow work without request path or story ID',()=>{
 let t=0,finished=[];const a=createRequestActivity({now:()=>t,onFinish:x=>finished.push(x)});
 const r=a.begin('POST','/api/stories/SECRET/memory');t=3000;r.finish();r.finish();
 const p=a.begin('POST','/api/models/sync');t=4000;p.finish();
 a.begin('GET','/api/runtime-watch').finish();
 assert.deepEqual(finished.map(x=>x.label),['Операция с памятью','Синхронизация моделей']);assert(!JSON.stringify(finished).includes('SECRET'));
});
