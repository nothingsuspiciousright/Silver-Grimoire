// Bounded local performance metadata. No story text, URLs, model names,
// identifiers, prompts, credentials or raw request bodies are retained.
import {mkdir,readFile,stat,writeFile,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const browserKinds=new Set(['browser-gap','browser-long-task','browser-model-sync','browser-model-health','browser-catalog-save','browser-catalog-paint']);
const serverKinds=new Set(['server-gap','server-request','server-start']);
const outcomes=new Set(['ok','error','timeout','aborted']);
const count=n=>Number.isFinite(n)?Math.max(0,Math.min(3_600_000,Math.round(n))):null;
const MAX=80;
const operationLabels=new Set(['Генерация ответа','Аудит памяти','Генерация памяти','Хроника','Summary','Миграция библиотеки','Импорт ZIP','Импорт истории','Операция с карточками','Экспорт истории','Автосохранение черновика','Открытие архива','Операция с памятью','Операция с историей','Recovery Vault','Операция с пресетом','Языковой пакет','Операция с подключением','Диагностика или тест модели','Служебная операция','Поиск по историям','Синхронизация моделей','Статусы моделей']);
const cleanOperation=s=>operationLabels.has(s)?s:undefined;
function cleanActive(v){return {blocking:(Array.isArray(v?.blocking)?v.blocking:[]).filter(x=>operationLabels.has(x?.label)).slice(0,20).map(x=>({label:x.label,count:count(x.count),seconds:count(x.seconds)})),searches:count(v?.searches)??0,passive:count(v?.passive)??0}}
function cleanMemory(v){return {rssMiB:count(v?.rssMiB),heapMiB:count(v?.heapMiB),externalMiB:count(v?.externalMiB)}}
const defaultMemory=()=>{const m=process.memoryUsage();return {rssMiB:m.rss/1048576,heapMiB:m.heapUsed/1048576,externalMiB:m.external/1048576}};
function sanitized(v){
 if(!v||!(browserKinds.has(v.kind)||serverKinds.has(v.kind))||typeof v.at!=='string'&&!Number.isFinite(v.at))return null;
 const ts=new Date(v.at);if(!Number.isFinite(ts.getTime())||count(v.ms)===null)return null;
 const op=cleanOperation(v.operation),outcome=outcomes.has(v.outcome)?v.outcome:undefined;
 return {at:ts.toISOString(),kind:v.kind,ms:count(v.ms),...(op?{operation:op}:{}),...(outcome?{outcome}:{}),memory:cleanMemory(v.memory),active:cleanActive(v.active)};
}
export function createRuntimeWatch({root=null,active=()=>({}),memory=defaultMemory,now=Date.now,mono=()=>performance.now(),intervalMs=1000}={}){
 const dir=root&&join(root,'diagnostics'),path=dir&&join(dir,'runtime-watch.json');let rows=[],dirty=false,serial=0,timer=null,closed=false,writes=Promise.resolve(),last=mono(),lastBrowserAt=-Infinity,browserCount=0,browserWindow=-Infinity;
 const load=path?(async()=>{try{if((await stat(path)).size>128*1024)return;const v=JSON.parse(await readFile(path,'utf8'));if(Array.isArray(v))rows=[...v.map(sanitized).filter(Boolean).slice(-MAX),...rows].slice(-MAX)}catch{}})():Promise.resolve();
 function persist(){if(!path||!dirty)return;const version=serial;writes=writes.catch(()=>{}).then(async()=>{await load;await mkdir(dir,{recursive:true,mode:0o700});const tmp=path+'.'+randomUUID()+'.tmp';try{await writeFile(tmp,JSON.stringify(rows),{flag:'wx',mode:0o600});await rename(tmp,path);if(version===serial)dirty=false}finally{await rm(tmp,{force:true}).catch(()=>{})}}).catch(()=>{})}
 function schedule(){if(!path||timer||closed)return;timer=setTimeout(()=>{timer=null;persist()},500);timer.unref?.()}
 function add(kind,ms,{operation,outcome}={}){
  const row=sanitized({at:now(),kind,ms,operation,outcome,memory:memory(),active:active()});if(!row)return false;
  rows.push(row);if(rows.length>MAX)rows.splice(0,rows.length-MAX);dirty=true;serial++;schedule();return true;
 }
 function browser(value){
  if(!value||!browserKinds.has(value.kind)||!Number.isFinite(value.ms)||value.ms<0)return false;
  // Only fixed enumerations, no client-supplied text, timestamp or operation.
  const at=now();if(at-browserWindow>=60_000){browserWindow=at;browserCount=0}
  if(browserCount>=20)return false;
  if((value.kind==='browser-gap'||value.kind==='browser-long-task')&&(value.ms<500||at-lastBrowserAt<1000))return false;
  if(value.kind==='browser-gap'||value.kind==='browser-long-task')lastBrowserAt=at;
  browserCount++;return add(value.kind,value.ms,{outcome:value.outcome});
 }
 function request({label,ms}){
  if(ms>=1500||label==='Синхронизация моделей'||label==='Статусы моделей')add('server-request',ms,{operation:label});
 }
 function tick(){const t=mono(),lag=Math.max(0,t-last-intervalMs);last=t;if(lag>=500)add('server-gap',lag)}
 const watch=intervalMs>0?setInterval(tick,intervalMs):null;watch?.unref?.();
 add('server-start',0);
 return {browser,request,tick,async snapshot(){await load;return {format:'Starlight Runtime Watch v1',at:new Date(now()).toISOString(),memory:cleanMemory(memory()),active:cleanActive(active()),events:rows.map(x=>({...x}))}},async close(){closed=true;clearInterval(watch);clearTimeout(timer);timer=null;persist();await writes}};
}
