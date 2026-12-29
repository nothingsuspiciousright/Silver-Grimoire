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

test('preset phases use fixed enumerations; persisted history stays within reload limit',async()=>{const root=await mkdtemp(join(tmpdir(),'runtime-watch-size-'));let w;try{const labels=['Генерация ответа','Аудит памяти','Генерация памяти','Хроника','Summary','Миграция библиотеки','Импорт ZIP','Импорт истории','Операция с карточками','Экспорт истории','Автосохранение черновика','Открытие архива','Операция с памятью','Операция с историей','Recovery Vault','Операция с пресетом','Языковой пакет','Операция с подключением','Диагностика или тест модели','Служебная операция'];w=createRuntimeWatch({root,intervalMs:0,active:()=>({blocking:labels.map(label=>({label,count:100,seconds:3600000}))})});assert(!w.browser({kind:'browser-preset-phase',phase:'private secret path',ms:0}));assert(w.browser({kind:'browser-preset-phase',phase:'snapshot-start',ms:0,key:'secret'}));assert(!await w.presetPhase('private secret path',0));for(let i=0;i<100;i++)w.request({label:'Синхронизация моделей',ms:2000});await w.presetPhase('accepted',0);await w.close();const raw=await readFile(join(root,'diagnostics','runtime-watch.json'),'utf8');assert(Buffer.byteLength(raw)<=128*1024);assert(!raw.includes('private secret path'));assert(!raw.includes('secret'));w=createRuntimeWatch({root,intervalMs:0});assert((await w.snapshot()).events.some(e=>e.kind==='server-preset-phase'&&e.phase==='accepted'));}finally{await w?.close();await rm(root,{recursive:true,force:true})}});

test('preset phase telemetry cannot consume the existing stall/model quota or whole history',async()=>{const w=createRuntimeWatch({intervalMs:0,now:()=>1700000000000});try{for(let i=0;i<32;i++)assert(w.browser({kind:'browser-preset-phase',phase:'snapshot-start',ms:0}));assert(!w.browser({kind:'browser-preset-phase',phase:'snapshot-start',ms:0}));assert(w.browser({kind:'browser-model-sync',ms:100,outcome:'ok'}));assert(w.browser({kind:'browser-gap',ms:3500}));for(let i=0;i<100;i++)await w.presetPhase('accepted',0);const r=await w.snapshot();assert.equal(r.events.filter(e=>e.kind.endsWith('preset-phase')).length,40);assert(r.events.some(e=>e.kind==='browser-model-sync'));assert(r.events.some(e=>e.kind==='browser-gap'));}finally{await w.close()}});
