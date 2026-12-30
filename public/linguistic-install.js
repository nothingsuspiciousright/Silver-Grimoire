import {beginLoading} from './loading.js';
const headers={'X-Starlight-Import':'1'},el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
let active=null,cached=null,inFlight=null,packEpoch=0;
const mounted=new Map();
function pruneMounts(){for(const card of mounted.keys())if(!card.isConnected)mounted.delete(card)}
function invalidatePack(){packEpoch++;cached=null;inFlight=null}
function refreshMounts(){pruneMounts();for(const refresh of mounted.values())void refresh()}
const updates=typeof BroadcastChannel==='function'?new BroadcastChannel('starlight-linguistics'):null;
updates?.addEventListener('message',e=>{if(e.data==='changed'){invalidatePack();refreshMounts()}});
document.addEventListener('starlight:linguistics-installed',()=>{invalidatePack();updates?.postMessage('changed');refreshMounts()});
export function packStatus({refresh=false}={}){
 if(refresh&&!inFlight)invalidatePack();
 if(cached)return Promise.resolve(cached);
 if(inFlight)return inFlight;
 const epoch=packEpoch;
 const task=fetch('/api/linguistic-pack'+(refresh?'?refresh=1':''),{headers}).then(async r=>{if(!r.ok)throw Error('Состояние словаря недоступно');const s=await r.json();if(epoch===packEpoch&&!s.running)cached=s;return s}).finally(()=>{if(inFlight===task)inFlight=null});
 inFlight=task;return task;
}
export function mountLinguisticInstall(host,{compact=false}={}){
 if(compact&&cached?.state==='ready'&&!active)return Promise.resolve();
 const card=el('section','panel-card linguistic-pack-card'),title=el('h3','','✧ Linguistic Intelligence'),status=el('p','panel-note'),actions=el('div','library-bar');
 card.append(title,status,actions);host.append(card);
 const btn=(text,fn)=>{const b=el('button','',text);b.type='button';b.onclick=fn;actions.append(b);return b};
 const download=btn('Скачать словари',()=>start('download')),local=btn('Из локальной Хроники',()=>{path.hidden=!path.hidden;apply.hidden=path.hidden;if(!path.hidden)path.focus()}),path=el('input');path.placeholder='Путь к папке Recap-Chronicle';path.setAttribute('aria-label','Путь к локальной Хронике');path.hidden=true;card.append(path);
 const retry=btn('Повторить проверку',()=>void refresh(true));retry.hidden=true;
 const apply=el('button','','Установить из папки');apply.type='button';apply.hidden=true;apply.onclick=()=>start('local');card.append(apply);
 let refreshSeq=0;
 const refresh=async(force=false)=>{const ticket=++refreshSeq;retry.hidden=true;try{const s=await packStatus({refresh:force});if(!card.isConnected||ticket!==refreshSeq)return;const ready=s.state==='ready';status.textContent=ready?'✧ Словари установлены · '+s.files+' файлов':s.running?'Установка словарей уже выполняется':'Словари '+(s.state==='требуется обновление'?'требуют обновления':'не установлены')+' · '+Math.round(s.bytes/1e6)+' МБ · базовый поиск доступен';actions.hidden=false;download.hidden=local.hidden=ready;retry.hidden=false;download.disabled=local.disabled=!!active||s.running;if(ready){path.hidden=apply.hidden=true;if(compact){mounted.delete(card);card.remove()}}else download.textContent=s.state==='требуется обновление'?'Обновить словари':'Скачать словари'}catch(e){if(card.isConnected&&ticket===refreshSeq){status.textContent=e.message;actions.hidden=false;retry.hidden=false;download.disabled=local.disabled=true}}};
 async function start(mode){
  if(active)return;if(mode==='local'&&!path.value.trim()){status.textContent='Укажи путь к локальной Хронике';return}
  if(!confirm(mode==='download'?'Скачать словари из закрытого репозитория Sola Chronicle через сохранённую Git-авторизацию? Только локальное личное использование.':'Скопировать проверенные словари из выбранной локальной папки?'))return;
  const controller=new AbortController();active=controller;invalidatePack();updates?.postMessage('changed');pruneMounts();for(const c of mounted.keys())for(const b of c.querySelectorAll('button'))b.disabled=true;
  const loader=beginLoading('✧ Linguistic Intelligence',{detail:'Подготовка установки словаря…'});
  // Cancel inside the existing modal loader, not behind it.
  const loading=document.getElementById('starlight-loading'),cancel=el('button','','Отменить загрузку');cancel.type='button';cancel.onclick=()=>controller.abort();loading?.append(cancel);
  try{
   const r=await fetch('/api/linguistic-pack',{method:'POST',headers:{...headers,'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({mode,source:mode==='local'?path.value.trim():'',consent:true})});
   if(!r.ok){const v=await r.json();throw Error(v.error||'Не удалось установить словарь')}
   const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='',done=false;
   for(;;){const x=await reader.read();buffer+=decoder.decode(x.value??new Uint8Array(),{stream:!x.done});const lines=buffer.split('\n');buffer=lines.pop()??'';for(const line of lines){if(!line.trim())continue;const v=JSON.parse(line);if(v.phase==='error')throw Error(v.detail);if(v.phase==='done')done=true;loader.update({detail:v.detail,done:v.done,total:v.phase==='fetch'?null:v.total});status.textContent=v.detail}if(x.done)break}
   if(!done)throw Error('Загрузка прервана; можно безопасно повторить');
  }catch(e){status.textContent=controller.signal.aborted?'Загрузка отменена · можно повторить':e.message}
  finally{cancel.remove();loader.end();active=null;pruneMounts();for(const c of mounted.keys())for(const b of c.querySelectorAll('button'))b.disabled=false;document.dispatchEvent(new CustomEvent('starlight:linguistics-installed'))}
 }
 if(compact){download.hidden=local.hidden=true;status.textContent='Проверяем словари…'}pruneMounts();mounted.set(card,refresh);return refresh();
}
