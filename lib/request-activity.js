// Local server request tracking for the updater. Never include URLs, query
// strings, story IDs, request bodies, credentials or prompt text in diagnostics.
import {setTimeout as delay} from 'node:timers/promises';
const passiveCatalogs=new Set(['/api/identity','/api/identity/assistant','/api/identity/archive-status','/api/stories','/api/stories/recent','/api/stories/page','/api/generation-job','/api/library','/api/runtime-watch']);
function label(path){
 if(path==='/api/models/sync')return 'Синхронизация моделей';
 if(path==='/api/models/health')return 'Статусы моделей';
 if(path==='/api/generate')return 'Генерация ответа';
 if(path==='/api/evidence/extract')return 'Аудит памяти';
 if(path==='/api/memory/generate')return 'Генерация памяти';
 if(path.startsWith('/api/chronicle'))return 'Хроника';
 if(path.startsWith('/api/summary'))return 'Summary';
 if(path.startsWith('/api/migration'))return 'Миграция библиотеки';
 if(path==='/api/identity/archive')return 'Импорт ZIP';
 if(path==='/api/library/import')return 'Импорт истории';
 if(path.startsWith('/api/identity'))return 'Операция с карточками';
 if(path.startsWith('/api/stories'))return /\/(?:jsonl|txt)$/.test(path)?'Экспорт истории':path.endsWith('/draft')?'Автосохранение черновика':path.endsWith('/materialize')?'Открытие архива':path.endsWith('/memory')?'Операция с памятью':'Операция с историей';
 if(path.startsWith('/api/recovery'))return 'Recovery Vault';
 if(path.startsWith('/api/spectrum')||path.startsWith('/api/regex'))return 'Операция с пресетом';
 if(path.startsWith('/api/linguistic'))return 'Языковой пакет';
 if(path.startsWith('/api/credentials'))return 'Операция с подключением';
 if(path.startsWith('/api/observatory'))return 'Диагностика или тест модели';
 return 'Служебная операция';
}
function classify(method,path,staticAsset){
 if(path==='/api/runtime-watch'&&(method==='GET'||method==='POST'))return 'passive';
 if(method==='POST'&&path==='/api/stories/search')return 'search';
 // Explicitly known passive catalog/static reads cannot change user data.
 // Unrecognized API operations remain blocking by default, including exports,
 // long-running diagnostics and requests that may create durable state.
 if(method==='GET'&&(staticAsset||passiveCatalogs.has(path)||/^\/api\/identity\/asset\/[a-f0-9]{64}$/.test(path)))return 'passive';
 return 'blocking';
}
export function createRequestActivity({now=Date.now,onFinish=()=>{}}={}){
 const entries=new Set();
 function begin(method,path,{staticAsset=false}={}){
  const kind=classify(method,path,staticAsset),controller=kind==='search'?new AbortController():null;
  let resolve;const done=new Promise(r=>{resolve=r}),entry={kind,label:kind==='search'?'Поиск по историям':label(path),started:now(),controller,done};
  entries.add(entry);let finished=false;
  return {controller,finish(){if(finished)return;finished=true;entries.delete(entry);resolve();if(path!=='/api/runtime-watch')try{onFinish({label:entry.label,ms:Math.max(0,now()-entry.started),kind:entry.kind})}catch{}}};
 }
 function summary(){
  const groups=new Map();let searches=0,passive=0;
  for(const e of entries){if(e.kind==='search'){searches++;continue}if(e.kind==='passive'){passive++;continue}
   const l=groups.get(e.label)??{label:e.label,count:0,seconds:0};l.count++;l.seconds=Math.max(l.seconds,Math.max(0,Math.floor((now()-e.started)/1000)));groups.set(e.label,l)}
  return {blocking:[...groups.values()],searches,passive};
 }
 async function cancelSearches(timeout=3000){
  const active=[...entries].filter(e=>e.kind==='search');if(!active.length)return true;
  for(const e of active)e.controller.abort(new Error('Search stopped for update'));
  const timer=new AbortController();
  try{return await Promise.race([Promise.all(active.map(e=>e.done)).then(()=>true),delay(timeout,false,{signal:timer.signal})])}
  finally{timer.abort()}
 }
 return {begin,summary,cancelSearches};
}
export function activeOperationMessage(blocking){
 const names=blocking.slice(0,6).map(x=>x.label+(x.count>1?' ×'+x.count:'')+(x.seconds>=3?' ('+x.seconds+' с)':''));
 if(blocking.length>6)names.push('и ещё '+(blocking.length-6));
 return 'Обновление пока невозможно: '+names.join(', ')+'. Заверши операции и повтори.';
}
