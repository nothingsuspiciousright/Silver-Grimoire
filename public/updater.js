import {localReadSignal,localReadError} from './local-read.js';
import {beginLoading} from './loading.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const headers={'Content-Type':'application/json','X-Starlight-Import':'1'};
async function api(path,body,signal){
 const r=await fetch('/api/update/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:signal??(body===undefined?localReadSignal(10000):undefined)});
 const v=await r.json();if(!r.ok)throw Error(v.error||'Проверка обновлений недоступна');return v;
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function operationHint(value){
 const groups=Array.isArray(value?.blocking)?value.blocking:[];
 const names=groups.slice(0,6).map(x=>String(x.label??'')+(x.count>1?' ×'+x.count:'')+(x.seconds>=3?' ('+x.seconds+' с)':'')).filter(Boolean);
 return names.length?'Сейчас выполняется: '+names.join(', ')+(groups.length>6?' и ещё '+(groups.length-6):'')+'.':
  value?.searches?'Поиск будет остановлен перед обновлением.':'';
}

const handoffKey='starlight-updater-handoff-v1';
// The marker is per browser tab, one-shot, and scoped to the exact new server.
// Drain it on startup even though the home widgets now load in the background.
export function rememberUpdaterHandoff(instance,storage){try{if(typeof instance==='string'&&instance)(storage??globalThis.sessionStorage)?.setItem(handoffKey,instance)}catch{}}
export function consumeUpdaterHandoff(instance,storage){
 try{const store=storage??globalThis.sessionStorage,pending=store?.getItem(handoffKey);store?.removeItem(handoffKey);return typeof instance==='string'&&!!instance&&pending===instance}catch{return false}
}
const shortSha=value=>typeof value==='string'&&/^[a-f0-9]{40,64}$/.test(value)?value.slice(0,7):null;
export function updaterVersionText(v){
 const running=shortSha(v.runningCommit),head=shortSha(v.head);
 return 'Версия '+v.version+(v.branch?' · '+v.branch:'')+' · '+(running??'коммит неизвестен')+(head&&v.head!==v.runningCommit?' · на диске '+head:'');
}
export function mountUpdater(host){
 const card=el('section','panel-card updater-card'),title=el('h3','panel-section','✧ Starlight Updater'),version=el('p','panel-note','Версия…'),status=el('p','panel-note','Проверка по твоей команде. Никаких фоновых загрузок.'),check=el('button','','Проверить обновления'),apply=el('button','','Обновить и перезапустить'),bar=el('div','library-bar');
 check.type=apply.type='button';apply.disabled=true;bar.append(check,apply);status.setAttribute('role','status');card.append(title,version,bar,status);host.append(card);
 let info=null,busy=false;
 api('status').then(v=>{if(busy||info)return;version.textContent=updaterVersionText(v)+(v.supervised?'':' · требуется запуск через npm start / новый BAT');const hint=operationHint(v.operations);if(hint)status.textContent=hint;}).catch(e=>{if(!busy&&!info)version.textContent=localReadError(e).message});
 check.onclick=async()=>{
  if(busy)return;busy=true;info=null;apply.disabled=check.disabled=true;status.textContent='Проверяю текущую ветку…';
  const loader=beginLoading('✧ Starlight Updater',{sky:'updater',detail:'Проверка обновлений в Git…'});
  const controller=new AbortController(),deadline=AbortSignal.timeout(45000),signal=AbortSignal.any([controller.signal,deadline]);
  const cancel=el('button','','Отменить проверку');cancel.type='button';cancel.onclick=()=>controller.abort();document.getElementById('starlight-loading')?.append(cancel);
  try{
   const v=await api('check',{},signal);info=v;
   version.textContent=updaterVersionText(v);
   status.textContent=v.blocked?v.blocked:v.available?('Доступно обновление · '+v.behind+' коммит(ов) · '+v.target.slice(0,7)):'Ты на актуальной версии';
   if(!v.supervised)status.textContent+=' · Запусти новый launcher для автообновления.';const hint=operationHint(v.operations);if(hint)status.textContent+=' · '+hint;
  }catch(e){status.textContent=controller.signal.aborted?'Проверка отменена. Код не изменён.':deadline.aborted?'Локальный сервер или Git не ответил за 45 секунд. Код не изменён, можно повторить.':e.message}
  finally{cancel.remove();loader.end();busy=false;check.disabled=false;apply.disabled=!(info?.available&&!info.blocked&&info.supervised)}
 };
 apply.onclick=async()=>{
  if(busy||!info?.available||info.blocked||!info.supervised)return;
  if(!confirm('Обновить '+info.branch+' до '+info.target.slice(0,7)+' и перезапустить сервер? Сохрани открытые редакторы и черновики, заверши генерацию и закрой другие экземпляры Starlight. Текущая история может закрыться после обновления страницы.'))return;
  busy=true;check.disabled=apply.disabled=true;status.textContent='Загружаю обновление и проверяю зависимости…';
  const loader=beginLoading('✧ Starlight Updater',{sky:'updater',detail:'Проверка новой версии · установка зависимостей при необходимости…'});
  let navigating=false;
  try{
   const v=await api('apply',{consent:true,expected:info.head,target:info.target});
   if(!v.restarting)throw Error('Перезапуск не подтверждён');
   loader.update({detail:'Перезапуск локального сервера…'});status.textContent='Перезапуск локального сервера…';
   for(let i=0;i<45;i++){
    await pause(1000);
    let next;try{next=await api('status',undefined,AbortSignal.timeout(1800))}catch{continue}
    if(next.instance&&next.instance!==v.instance&&!next.updating){
     status.textContent='Обновлено. Перезагружаю страницу…';loader.update({detail:'Обновлено · открываю новую версию…'});
     rememberUpdaterHandoff(next.instance);navigating=true;info=null;
     // reload() starts an asynchronous navigation. Removing the cover in
     // finally would reveal the old updater dialog until the response commits.
     try{window.location.reload()}catch(e){navigating=false;throw e}
     // Only recover the controls if the navigation really stalls (e.g. an
     // unsaved-draft beforeunload prompt is cancelled). Never apply twice.
     setTimeout(()=>{if(!navigating)return;navigating=false;loader.end();busy=false;status.textContent='Обновление завершено. Перезагрузи страницу.';apply.textContent='Перезагрузить страницу';apply.disabled=false;apply.onclick=()=>{rememberUpdaterHandoff(next.instance);window.location.reload()}},20000);
     return;
    }
   }
   throw Error('Код обновлён, но новый сервер не ответил. Проверь терминал и запусти Starlight обычным способом.');
  }catch(e){status.textContent=e.message;info=null}
  finally{if(!navigating){loader.end();busy=false;check.disabled=false;apply.disabled=true}}
 };
}
