// Bounded local performance metadata. No story text, URLs, model names,
// identifiers, prompts, credentials or raw request bodies are retained.
import {mkdir,readFile,stat,writeFile,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const browserKinds=new Set(['browser-gap','browser-long-task','browser-model-sync','browser-model-health','browser-catalog-save','browser-catalog-paint','browser-preset-phase']);
const serverKinds=new Set(['server-gap','server-request','server-start','server-preset-phase','server-updater-phase']);
const serverPresetPhases=new Set(['accepted','parsed','queued','reading','validating','writing','committed','finished']);
const updaterPhases=new Set(['check-accepted','apply-accepted','background-drained','local-state','git-fetch','compatibility','candidate-worktree','candidate-syntax','candidate-dependencies','candidate-startup','candidate-cleanup','merge','check-finished','apply-finished','restart','finished-error']);
const browserPresetPhases=new Set(['snapshot-start','snapshot-ready','request-start','request-finish','display-start','display-finish']);
const phaseAllowed=(kind,phase)=>kind==='server-preset-phase'?serverPresetPhases.has(phase):kind==='browser-preset-phase'?browserPresetPhases.has(phase):kind==='server-updater-phase'?updaterPhases.has(phase):false;
const outcomes=new Set(['ok','error','timeout','aborted']);
const count=n=>Number.isFinite(n)?Math.max(0,Math.min(3_600_000,Math.round(n))):null;
const MAX=80,MAX_PRESET_PHASES=40,MAX_UPDATER_PHASES=24,MAX_FILE_BYTES=128*1024;
function storedRows(rows){const parts=rows.map(r=>JSON.stringify(r)),kept=[];let bytes=2;for(let i=parts.length-1;i>=0;i--){const next=Buffer.byteLength(parts[i])+(kept.length?1:0);if(bytes+next>MAX_FILE_BYTES)break;kept.unshift(parts[i]);bytes+=next;}return '['+kept.join(',')+']';}
const operationLabels=new Set(['Генерация ответа','Аудит памяти','Генерация памяти','Хроника','Summary','Миграция библиотеки','Импорт ZIP','Импорт истории','Операция с карточками','Экспорт истории','Автосохранение черновика','Открытие архива','Операция с памятью','Операция с историей','Recovery Vault','Операция с пресетом','Языковой пакет','Операция с подключением','Диагностика или тест модели','Служебная операция','Обновление приложения','Поиск по историям','Синхронизация моделей','Статусы моделей']);
const cleanOperation=s=>operationLabels.has(s)?s:undefined;
function cleanActive(v){return {blocking:(Array.isArray(v?.blocking)?v.blocking:[]).filter(x=>operationLabels.has(x?.label)).slice(0,20).map(x=>({label:x.label,count:count(x.count),seconds:count(x.seconds)})),searches:count(v?.searches)??0,passive:count(v?.passive)??0}}
function cleanMemory(v){return {rssMiB:count(v?.rssMiB),heapMiB:count(v?.heapMiB),externalMiB:count(v?.externalMiB)}}
const defaultMemory=()=>{const m=process.memoryUsage();return {rssMiB:m.rss/1048576,heapMiB:m.heapUsed/1048576,externalMiB:m.external/1048576}};
function sanitized(v){
 if(!v||!(browserKinds.has(v.kind)||serverKinds.has(v.kind))||typeof v.at!=='string'&&!Number.isFinite(v.at))return null;
 const ts=new Date(v.at);if(!Number.isFinite(ts.getTime())||count(v.ms)===null)return null;
 const op=cleanOperation(v.operation),outcome=outcomes.has(v.outcome)?v.outcome:undefined,phase=phaseAllowed(v.kind,v.phase)?v.phase:undefined;
 if((v.kind==='server-preset-phase'||v.kind==='browser-preset-phase'||v.kind==='server-updater-phase')&&!phase)return null;
 const progress=v.kind==='server-updater-phase'&&phase==='candidate-syntax'&&Number.isSafeInteger(v.done)&&Number.isSafeInteger(v.total)&&v.total>=1&&v.total<=1000&&v.done>=0&&v.done<=v.total?{done:v.done,total:v.total}:{};
 // Server-only bounded timing counters; older exported/persisted rows may
 // lack them. CPU is process-wide and can exceed elapsed time across cores.
 const keys=['wallMs','intervalMs','cpuUserMs','cpuSystemMs','loopActiveMs','loopIdleMs'];
 const timing=v.kind==='server-gap'&&v.timing&&keys.every(k=>Number.isFinite(v.timing[k])&&v.timing[k]>=0)?{timing:Object.fromEntries(keys.map(k=>[k,count(v.timing[k])]))}:{};
 return {at:ts.toISOString(),kind:v.kind,ms:count(v.ms),...(op?{operation:op}:{}),...(outcome?{outcome}:{}),...(phase?{phase}:{}),...progress,...timing,memory:cleanMemory(v.memory),active:cleanActive(v.active)};
}
export function createRuntimeWatch({root=null,active=()=>({}),memory=defaultMemory,now=Date.now,mono=()=>performance.now(),cpu=()=>process.cpuUsage(),loop=()=>performance.eventLoopUtilization(),intervalMs=1000}={}){
 const dir=root&&join(root,'diagnostics'),path=dir&&join(dir,'runtime-watch.json');let rows=[],dirty=false,serial=0,timer=null,closed=false,writes=Promise.resolve(true),writing=false,savedSerial=0,last=mono(),lastWall=now(),lastCpu=cpu(),lastLoop=loop(),lastBrowserAt=-Infinity,browserCount=0,browserPresetCount=0,browserWindow=-Infinity;
 const load=path?(async()=>{try{if((await stat(path)).size>MAX_FILE_BYTES)return;const v=JSON.parse(await readFile(path,'utf8'));if(Array.isArray(v)){rows=[...v.map(sanitized).filter(Boolean).slice(-MAX),...rows];trimRows()}}catch{}})():Promise.resolve();
 function trimRows(){let phases=rows.filter(r=>r.kind==='server-preset-phase'||r.kind==='browser-preset-phase').length;for(let i=0;i<rows.length&&phases>MAX_PRESET_PHASES;){if(rows[i].kind==='server-preset-phase'||rows[i].kind==='browser-preset-phase'){rows.splice(i,1);phases--}else i++;}let updater=rows.filter(r=>r.kind==='server-updater-phase').length;for(let i=0;i<rows.length&&updater>MAX_UPDATER_PHASES;){if(rows[i].kind==='server-updater-phase'){rows.splice(i,1);updater--}else i++;}if(rows.length>MAX)rows.splice(0,rows.length-MAX);}
 function persist(){
  if(!path||!dirty)return Promise.resolve(true);if(writing)return writes;
  const version=serial;writing=true;
  writes=(async()=>{try{await load;await mkdir(dir,{recursive:true,mode:0o700});const tmp=path+'.'+randomUUID()+'.tmp';try{await writeFile(tmp,storedRows(rows),{flag:'wx',mode:0o600});await rename(tmp,path);savedSerial=Math.max(savedSerial,version);if(version===serial)dirty=false;return true}finally{await rm(tmp,{force:true}).catch(()=>{})}}catch{return false}finally{writing=false;if(serial!==version&&dirty)schedule()}})();return writes;
 }
 function schedule(){if(!path||timer||closed)return;timer=setTimeout(()=>{timer=null;persist()},500);timer.unref?.()}
 function add(kind,ms,{operation,outcome,phase,done,total,timing}={}){
  const row=sanitized({at:now(),kind,ms,operation,outcome,phase,done,total,timing,memory:memory(),active:active()});if(!row)return false;
  rows.push(row);trimRows();dirty=true;serial++;schedule();return true;
 }
 function browser(value){
  if(!value||!browserKinds.has(value.kind)||!Number.isFinite(value.ms)||value.ms<0||value.kind==='browser-preset-phase'&&!browserPresetPhases.has(value.phase))return false;
  // Only fixed enumerations, no client-supplied text, timestamp or operation.
  const at=now();if(at-browserWindow>=60_000){browserWindow=at;browserCount=0;browserPresetCount=0}
  const preset=value.kind==='browser-preset-phase';if(preset?browserPresetCount>=32:browserCount>=20)return false;
  if((value.kind==='browser-gap'||value.kind==='browser-long-task')&&(value.ms<500||at-lastBrowserAt<1000))return false;
  if(value.kind==='browser-gap'||value.kind==='browser-long-task')lastBrowserAt=at;
  if(preset)browserPresetCount++;else browserCount++;return add(value.kind,value.ms,{outcome:value.outcome,phase:value.phase});
 }
 function request({label,ms}){
  if(ms>=1500||label==='Синхронизация моделей'||label==='Статусы моделей')add('server-request',ms,{operation:label});
 }
 // Keep a start/phase breadcrumb before entering potentially blocking work.
 // The ordinary log is debounced; a killed process never gets to finish its
 // request or tick callback. Persist these few preset phases promptly, but
 // never let diagnostic I/O keep the actual user's save waiting indefinitely.
 async function presetPhase(phase,ms,outcome,waitMs=60){
  if(!serverPresetPhases.has(phase)||closed||!add('server-preset-phase',ms,{operation:'Операция с пресетом',phase,outcome}))return false;
  if(!path)return true;clearTimeout(timer);timer=null;
  const wait=Math.max(0,Math.min(60,Number.isFinite(waitMs)?waitMs:0));if(wait===0){void persist();return true;}
  // One writer at a time; the best-effort checkpoint waits at most 60 ms
  // for the caller's own phase. Continue the save when storage is slow.
  const target=serial;let deadline,expired=false;const flush=async()=>{while(!expired&&savedSerial<target){if(!await persist())break}};
  try{await Promise.race([flush(),new Promise(resolve=>{deadline=setTimeout(()=>{expired=true;resolve()},wait)})])}finally{expired=true;clearTimeout(deadline)}
  return true;
 }
 // The updater deliberately stays out of normal request admission tracking.
 // Record only fixed local milestones; no waiting on telemetry or filenames.
 function updaterPhase(phase,ms,{done,total,outcome}={}){
  if(closed||!updaterPhases.has(phase)||!add('server-updater-phase',ms,{operation:'Обновление приложения',phase,done,total,outcome}))return false;
  // Best effort checkpoint before waiting on child processes, without waiting
  // on the diagnostic disk write itself. The rest uses normal debounce.
  if(path&&['check-accepted','apply-accepted','git-fetch','candidate-syntax','candidate-dependencies','candidate-startup','merge','restart'].includes(phase)){clearTimeout(timer);timer=null;void persist()}
  return true;
 }
 function tick(){
  const t=mono(),wall=now(),usage=cpu(),util=loop(),lag=Math.max(0,t-last-intervalMs);
  // Capture integrated CPU/loop time from the previous tick, not only after
  // recovery. A process suspended by the OS can show little CPU use; high
  // loop activity alone is not proof of computation, and low CPU cannot
  // distinguish suspension from a synchronous I/O stall.
  const timing={wallMs:Math.max(0,wall-lastWall),intervalMs,cpuUserMs:Math.max(0,(usage.user-lastCpu.user)/1000),cpuSystemMs:Math.max(0,(usage.system-lastCpu.system)/1000),loopActiveMs:Math.max(0,util.active-lastLoop.active),loopIdleMs:Math.max(0,util.idle-lastLoop.idle)};
  last=t;lastWall=wall;lastCpu=usage;lastLoop=util;if(lag>=500)add('server-gap',lag,{timing})
 }
 const watch=intervalMs>0?setInterval(tick,intervalMs):null;watch?.unref?.();
 add('server-start',0);
 return {browser,request,presetPhase,updaterPhase,tick,async snapshot(){await load;return {format:'Starlight Runtime Watch v1',at:new Date(now()).toISOString(),memory:cleanMemory(memory()),active:cleanActive(active()),events:rows.map(x=>({...x}))}},async close(){closed=true;clearInterval(watch);clearTimeout(timer);timer=null;await persist();if(dirty)await persist()}};
}
