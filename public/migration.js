import {beginLoading,settleContent} from './loading.js';
import {mountLibrary} from './library.js';
import qrcode from './starbridge-qr.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const labels={chats:'Чаты',characters:'Карточки персонажей',personaPortraits:'Аватарки персон',attachments:'Изображения в чатах',files:'Прочие вложения · инвентарь',backgrounds:'Фоны',lorebooks:'Лорбуки',presets:'Пресеты',systemPrompts:'Системные промпты',instruct:'Instruct',contextTemplates:'Шаблоны контекста',reasoning:'Reasoning templates',chronicleExports:'Экспорты Sola Chronicle',unsupportedGroupChats:'Групповые чаты · не импортируются',personas:'Персоны',personaDescriptions:'Описания персон',globalRegex:'Глобальные регексы',connectionProfiles:'Профили подключения',proxyProfiles:'Прокси-профили'};
// This invitation is intended for the separate SillyTavern sender extension.
function mountTavernTransfer(host,refreshLibraries){
 const card=el('section','panel-card tavern-transfer'),status=el('p','panel-note'),qr=el('div',''),details=el('details',''),address=el('input'),controls=el('div','backup-controls'),inventory=el('div','navigator-results');let busy=false,timer=null,code=null,lastState='',generation=0;
 status.setAttribute('role','status');details.append(el('summary','','Адрес Wi-Fi вручную'));address.placeholder='192.168.1.10';address.setAttribute('aria-label','IPv4 для переноса из Tavern');details.append(address);
 const button=(label,fn)=>{const b=el('button','',label);b.type='button';b.onclick=fn;return b};
 async function api(action,body){const r=await fetch('/api/migration/tavern/'+action,body?{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({...body,consent:true})}:{headers:{'X-Starlight-Import':'1'},cache:'no-store'});const v=await r.json();if(!r.ok)throw Error(v.error||'Перенос недоступен');return v}
 function render(v){
  if(!card.isConnected)return;const state=v.state;start.disabled=busy||state!=='idle';cancel.disabled=busy||['idle','importing','cancelling'].includes(state);accept.disabled=busy||state!=='ready'||v.scan?.validation?.capacity?.spaceAllowed===false;
  if(state!=='waiting'){code=null;qr.replaceChildren()}
  if(state==='idle')status.textContent='Приёмник закрыт.';
  else if(state==='waiting')status.textContent='Ожидаю отправителя · код действует 30 минут. '+(code?'':'Чтобы получить новый QR, закрой доступ и создай приглашение снова.');
  else if(state==='receiving')status.textContent='Принимаю зашифрованные данные · '+(v.bytes/1048576).toFixed(1)+' МБ'+(v.total?' / '+(v.total/1048576).toFixed(1)+' МБ':'');
  else if(state==='validating')status.textContent='Проверяю шифрование, содержимое и хеши…'+(v.progress?.phase==='validate'?' '+v.progress.files+' файлов · '+(v.progress.bytesRead/1e6).toFixed(1)+' МБ':v.progress?.done!==undefined?' '+v.progress.done+' / '+v.progress.total:'');
  else if(state==='ready')status.textContent='Архив проверен. Проверь состав и подтверди создание отдельной библиотеки.';
  else if(state==='importing')status.textContent='Создаю отдельную библиотеку…'+(v.progress?.done!==undefined?' '+v.progress.done+' / '+v.progress.total:'');
  else if(state==='complete')status.textContent=v.result?.reused?'Библиотека уже существует. Выбери её в списке выше.':'Библиотека создана! Выбери её в списке выше.';
  else if(state==='failed')status.textContent=v.error||'Перенос не завершён.';
  else status.textContent='Закрываю доступ…';
  if(state!==lastState){inventory.replaceChildren();if(state==='ready'){
   const scan=v.scan,m=scan.validation;for(const [k,c] of Object.entries(scan.counts)){if(!c.count)continue;const row=el('div','migration-count');row.append(el('span','',labels[k]??k),el('small','',c.count+' · '+(c.bytes/1e6).toFixed(2)+' МБ'));inventory.append(row)}
   if(scan.settings)for(const [k,n] of Object.entries(scan.settings)){if(typeof n!=='number'||!n)continue;const row=el('div','migration-count');row.append(el('span','',labels[k]??k),el('small','',String(n)));inventory.append(row)}
   const invalid=Object.values(m.counts).reduce((n,c)=>n+c.invalid,0),deferred=Object.values(m.counts).reduce((n,c)=>n+c.deferred,0);inventory.append(el('p','panel-note','Проверено '+m.files+' файлов · '+invalid+' ошибок · '+deferred+' отложено. Неподдерживаемые файлы не импортируются.'));if(m.capacity?.spaceAllowed===false)inventory.append(el('p','panel-note','Недостаточно места для копии. Закрой перенос и освободи место.'));accept.dataset.fingerprint=m.fingerprint;
  }else if(state==='complete'){for(const [k,n] of Object.entries(v.result?.stats??{})){const row=el('div','migration-count');row.append(el('span','',labels[k]??k),el('small','',String(n)));inventory.append(row)}void refreshLibraries()}}
  lastState=state;
 }
 async function run(fn){if(busy)return;generation++;busy=true;for(const b of controls.querySelectorAll('button'))b.disabled=true;try{const v=await fn();busy=false;render(v)}catch(e){busy=false;status.textContent=e.message;start.disabled=lastState!=='idle';cancel.disabled=['idle','importing','cancelling'].includes(lastState);accept.disabled=lastState!=='ready'}finally{schedule()}}
 const start=button('Создать QR для Tavern',()=>run(async()=>{const v=await api('start',{address:address.value});code=v.code;const q=qrcode(0,'M');q.addData(code);q.make();const image=el('img','starbridge-qr');image.src=q.createDataURL(5,20);image.alt='QR приглашение для Tavern (секретный код)';image.style.cssText='display:block;width:min(100%,260px);height:auto;margin:10px auto;image-rendering:pixelated';const field=el('textarea','');field.readOnly=true;field.rows=2;field.value=code;field.setAttribute('aria-label','Код приглашения Tavern');qr.replaceChildren(image,field,button('Копировать код',async()=>{try{await navigator.clipboard.writeText(code)}catch{field.focus();field.select()}}));return v})),cancel=button('Закрыть доступ',()=>run(()=>api('cancel',{}))),accept=button('Создать библиотеку из архива',()=>{if(confirm('Создать отдельную библиотеку из полученных данных Tavern? Текущая библиотека не изменится.'))void run(()=>api('commit',{fingerprint:accept.dataset.fingerprint}))});
 const note=el('p','panel-note','Оба устройства должны быть в одной локальной сети. Установи на стороне Tavern серверный плагин '),link=el('a','','Silver Tavern Bridge · инструкция установки');
 link.href='https://github.com/nothingsuspiciousright/Silver-Tavern-Bridge#readme';link.target='_blank';link.rel='noopener noreferrer';link.style.color='var(--ink)';link.style.textDecoration='underline';
 note.append(link,'. Создай QR-код и отсканируй его в плагине или скопируй код приглашения. Ключи API не переносятся; архив шифруется, библиотека создаётся только после твоего подтверждения.');
 controls.append(start,cancel,accept);cancel.disabled=accept.disabled=start.disabled=true;card.append(el('h3','','✧ Из SillyTavern по Wi-Fi'),note,controls,details,qr,status,inventory);host.append(card);
 function schedule(){clearTimeout(timer);if(card.isConnected&&(busy||lastState!=='idle'))timer=setTimeout(poll,1200)}
 async function poll(){if(!card.isConnected)return;if(!busy){const g=generation;try{const v=await api('status');if(g===generation&&!busy)render(v)}catch(e){if(g===generation&&!busy)status.textContent=e.message}}else if(['ready','importing'].includes(lastState)){try{const v=await api('status');if(busy&&v.state==='importing')render(v)}catch{}}schedule()}
 void poll();
}
export function mountMigration(host){
 const card=el('section','panel-card migration-card'),note=el('p','panel-note','Выбери папку SillyTavern, data или отдельного пользователя. Проверка только читает исходник. Перенос создаёт отдельную библиотеку, не меняя ни SillyTavern, ни текущую Starlight.'),path=el('input'),browse=el('button','','⌕ Выбрать папку'),picker=el('section','migration-picker'),profile=el('select'),button=el('button','','Проверить библиотеку'),validate=el('button','','Проверить содержимое и хеши'),snapshot=el('button','','Создать отдельную библиотеку'),bridge=el('button','','Подключить перенесённые фоны и профили'),results=el('div','navigator-results');
 path.placeholder='Путь к папке SillyTavern';path.setAttribute('aria-label','Путь к SillyTavern');profile.hidden=true;profile.setAttribute('aria-label','Профиль SillyTavern');button.type=validate.type=snapshot.type=bridge.type='button';snapshot.disabled=true;browse.type='button';picker.hidden=true;card.append(note,browse,path,picker,profile,button,validate,snapshot,bridge,results);host.append(card);
 const libraries=el('section','panel-card migration-libraries'),libraryStatus=el('p','panel-note','Загрузка библиотек…'),libraryList=el('div','identity-options');
 libraryStatus.setAttribute('role','status');libraries.append(el('h3','panel-section','✧ Активная библиотека'),libraryStatus,libraryList);host.insertBefore(libraries,card);
 // The old global catalogue is no longer a navigation panel. Keep its
 // original-file and unbound-story tools reachable on demand for old data.
 const legacy=el('details','panel-card migration-legacy-archive'),legacyHost=el('div','migration-legacy-content');
 legacy.append(el('summary','','Старые истории и исходники JSONL'),legacyHost);host.append(legacy);
 legacy.addEventListener('toggle',()=>{
  if(!legacy.open){legacyHost.replaceChildren();return}
  if(!legacyHost.childElementCount&&legacy.isConnected)mountLibrary(legacyHost,()=>host.closest('dialog')?.close());
 });
 let busy=false,approved=null;
 const headers={'Content-Type':'application/json','X-Starlight-Import':'1'};
 async function libraryState(){const r=await fetch('/api/migration/libraries',{headers,cache:'no-store',signal:AbortSignal.timeout(2500)}),v=await r.json();if(!r.ok)throw Error(v.error||'Библиотеки недоступны');return v}
 async function refreshLibraries(){try{const v=await libraryState();if(!libraries.isConnected)return;libraryList.replaceChildren();delete libraryStatus.dataset.audit;libraryStatus.textContent=v.supervised?'Переключение сохраняется после перезапуска.':'Для переключения нужен npm start / новый BAT.';
  for(const entry of v.entries){const row=el('div','migration-count migration-library-row'),actions=el('div','migration-library-actions'),name=el('span','',entry.label+(entry.stats?' · '+(entry.stats.stories??0)+' историй':'')),b=el('button','',entry.id===v.active?'Активна':'Открыть');b.type='button';b.disabled=!v.supervised||entry.id===v.active;b.onclick=()=>switchLibrary(v,entry);actions.append(b);row.append(name,actions);if(entry.id!=='original'){const audit=el('button','','SHA-256');audit.type='button';audit.title='Проверить оригиналы переноса';audit.onclick=()=>auditLibrary(entry);actions.append(audit)}libraryList.append(row)}
  if(v.warnings)libraryStatus.textContent+=' · недоступных снимков: '+v.warnings;
 }catch(e){libraryStatus.textContent=e.message}}
 async function auditLibrary(entry){
  if(busy)return;busy=true;libraryStatus.dataset.audit='pending';libraryStatus.textContent='Проверяю целостность · '+entry.label;libraries.querySelector('.migration-audit-failures')?.remove();const c=new AbortController(),loader=beginLoading('✧ Archive Integrity',{detail:'SHA-256…'}),cancel=el('button','','Отменить проверку');cancel.onclick=()=>c.abort();document.getElementById('starlight-loading')?.append(cancel);
  try{const r=await fetch('/api/migration/audit',{method:'POST',headers,body:JSON.stringify({id:entry.id,consent:true}),signal:c.signal});if(!r.ok)throw Error('Проверка недоступна');const reader=r.body.getReader(),decoder=new TextDecoder();let tail='',result=null;
   const event=x=>{if(x.phase==='error')throw Error(x.detail);if(x.phase==='ready')result=x.value;else if(x.phase==='verify')loader.update({done:x.done,total:x.total,detail:x.done+' / '+x.total+' · '+(x.bytes/1e6).toFixed(1)+' МБ'})};
   while(true){const {value,done}=await reader.read();if(done)break;tail+=decoder.decode(value,{stream:true});let i;while((i=tail.indexOf('\n'))>=0){const line=tail.slice(0,i);tail=tail.slice(i+1);if(line.trim())event(JSON.parse(line))}}tail+=decoder.decode();if(tail.trim())event(JSON.parse(tail));
   if(!result)throw Error('Проверка не завершена');libraryStatus.dataset.audit=result.state==='verified'?'success':result.state==='unavailable'?'unavailable':'error';libraryStatus.textContent=result.state==='verified'?'SHA-256 совпадает · '+result.verified+' файлов':result.state==='unavailable'?'Снимок старого формата: исходный манифест отсутствует.':'Повреждено '+result.failures.length+' файлов · проверено '+result.verified;
   if(result.failures?.length){const d=el('details','migration-audit-failures');d.append(el('summary','','Повреждённые файлы'));for(const f of result.failures.slice(0,200))d.append(el('p','panel-note',f.path));libraries.append(d)}
  }catch(e){libraryStatus.dataset.audit=c.signal.aborted?'cancelled':'error';libraryStatus.textContent=c.signal.aborted?'Проверка отменена':e.message}finally{cancel.remove();loader.end();busy=false}
 }
 async function switchLibrary(v,entry){
  if(busy)return;if(!confirm('Переключиться на '+entry.label+'? Сохрани редакторы и черновики, заверши генерацию и закрой другие экземпляры. Библиотеки останутся отдельными; ключи API не копируются. Настройки оформления и профили браузера общие.'))return;
  busy=true;for(const b of libraryList.querySelectorAll('button'))b.disabled=true;const loader=beginLoading('✧ Migration Studio',{detail:'Переключение локальной библиотеки…'});
  try{const r=await fetch('/api/migration/select',{method:'POST',headers,body:JSON.stringify({consent:true,instance:v.instance,expected:v.active,target:entry.id})}),next=await r.json();if(!r.ok)throw Error(next.error||'Не удалось переключить библиотеку');
   if(!next.restarting)throw Error('Перезапуск не подтверждён');
   for(let i=0;i<45;i++){await new Promise(r=>setTimeout(r,1000));let current;try{current=await libraryState()}catch{continue}if(current.instance!==v.instance&&current.active===entry.id){location.reload();return}}
   throw Error('Выбор сохранён, но новый сервер не подтвердил запуск. Проверь терминал.')
  }catch(e){libraryStatus.dataset.audit='error';libraryStatus.textContent=e.message;for(const b of libraryList.querySelectorAll('button'))b.disabled=false}
  finally{loader.end();busy=false}
 }
 const initialLoad=refreshLibraries();
 mountTavernTransfer(host,refreshLibraries);
 const invalidate=()=>{approved=null;snapshot.disabled=true};
 path.addEventListener('input',()=>{invalidate();profile.hidden=true;profile.replaceChildren();results.replaceChildren()});profile.onchange=invalidate;
 let navigation=0;
 const pickButton=(label,fn)=>{const b=el('button','migration-folder-button',label);b.type='button';b.onclick=fn;return b};
 const closePicker=()=>{navigation++;picker.hidden=true;picker.removeAttribute('aria-busy');picker.replaceChildren();browse.setAttribute('aria-expanded','false')};
 function selectFolder(value){if(busy)return;path.value=value;path.dispatchEvent(new Event('input'));closePicker()}
 async function navigate(value=''){
  if(busy)return;const ticket=++navigation;picker.hidden=false;browse.setAttribute('aria-expanded','true');
  if(picker.childElementCount){for(const b of picker.querySelectorAll('button'))if(b.textContent!=='Закрыть')b.disabled=true;picker.setAttribute('aria-busy','true')}else picker.replaceChildren(el('p','panel-note','Открываю папку…'),pickButton('Закрыть',closePicker));
  try{
   const r=await fetch('/api/migration/folders',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({path:value,consent:true})}),v=await r.json();
   if(ticket!==navigation||!card.isConnected)return;if(!r.ok)throw Error(v.error||'Папка недоступна');
   const toolbar=el('div','migration-folder-toolbar');toolbar.append(pickButton('↑ Назад',()=>navigate(v.parent)),pickButton('Закрыть',closePicker));toolbar.firstChild.disabled=!v.parent;
   picker.removeAttribute('aria-busy');picker.replaceChildren(toolbar);
   const roots=el('div','migration-folder-roots');for(const root of v.roots)roots.append(pickButton(root.label,()=>navigate(root.path)));picker.append(roots);
   if(v.shortcuts.length){picker.append(el('p','panel-note','Найдена SillyTavern'));for(const s of v.shortcuts)picker.append(pickButton('✧ '+s.name+' · '+s.kind,()=>navigate(s.path)))}
   picker.append(el('p','migration-current-path',v.current));
   picker.append(pickButton('✓ Выбрать эту папку'+(v.kind?' · '+v.kind:''),()=>selectFolder(v.current)));
   const list=el('div','migration-folder-list');for(const e of v.entries)list.append(pickButton('▱ '+e.name,()=>navigate(e.path)));picker.append(list);
   if(!v.entries.length)picker.append(el('p','panel-note','Нет доступных вложенных папок'));
   if(v.limited)picker.append(el('p','panel-note','Список ограничен. При необходимости введи точный путь вручную.'));settleContent(picker);
  }catch(e){if(ticket===navigation&&card.isConnected){picker.removeAttribute('aria-busy');picker.replaceChildren(el('p','panel-note',e.message),pickButton('Домой',()=>navigate()),pickButton('Закрыть',closePicker))}}
 }
 browse.setAttribute('aria-expanded','false');browse.onclick=()=>picker.hidden?navigate():closePicker();
 const run=async(deep)=>{
  if(busy||!path.value.trim())return;invalidate();closePicker();busy=true;browse.disabled=true;button.disabled=validate.disabled=path.disabled=profile.disabled=true;results.replaceChildren();
  const loader=beginLoading('✧ Migration Studio',{detail:deep?'Проверка форматов и SHA-256…':'Сканирование исходных папок…'});
  const controller=new AbortController(),cancel=el('button','','Отменить проверку');cancel.type='button';cancel.onclick=()=>controller.abort();document.getElementById('starlight-loading')?.append(cancel);
  try{
   const r=await fetch('/api/migration/scan',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},signal:controller.signal,body:JSON.stringify({source:path.value.trim(),profileName:profile.hidden?'':profile.value,consent:true,validate:deep,stream:deep})});
   let v;
   if(!r.ok){const e=await r.json();throw Error(e.error||'Не удалось просканировать')}
   if(deep&&r.headers.get('content-type')?.includes('application/x-ndjson')){
    const reader=r.body.getReader(),decoder=new TextDecoder();let tail='';
    const event=x=>{if(x.phase==='error')throw Error(x.detail);if(x.phase==='ready')v=x.value;else if(x.phase==='validate')loader.update({detail:'Проверено '+x.files+' файлов · '+(x.bytesRead/1e6).toFixed(1)+' МБ прочитано'})};
    while(true){const {value,done}=await reader.read();if(done)break;tail+=decoder.decode(value,{stream:true});let i;while((i=tail.indexOf('\n'))>=0){const line=tail.slice(0,i);tail=tail.slice(i+1);if(line.trim())event(JSON.parse(line))}}
    tail+=decoder.decode();if(tail.trim())event(JSON.parse(tail));if(!v)throw Error('Сервер не подтвердил завершение проверки');
   }else v=await r.json();
   if(!card.isConnected)return;
   if(v.state==='choose-profile'){profile.replaceChildren();for(const name of v.profiles){const o=el('option','',name);o.value=name;profile.append(o)}profile.hidden=false;results.append(el('p','panel-note','Выбери профиль и повтори проверку'));return}
   results.append(el('p','panel-note','✧ Предварительная инвентаризация · '+v.visited+' элементов'+(v.partial?' · неполная проверка':'')));
   for(const [k,c] of Object.entries(v.counts)){const row=el('div','migration-count');row.append(el('span','',labels[k]??k),el('small','',c.count+' · '+(c.bytes/1e6).toFixed(2)+' МБ'));results.append(row)}
   if(v.settings){results.append(el('h3','','Из settings.json · только количество'));for(const [k,c] of Object.entries(v.settings)){if(typeof c!=='number')continue;const row=el('div','migration-count');row.append(el('span','',labels[k]??k),el('small','',String(c)));results.append(row)}}
   else results.append(el('p','panel-note','settings.json: '+(v.settingsPresent?'найден, но не обработан':'не найден')));
   if(v.validation){
    const m=v.validation;if(!v.partial&&!m.limited&&m.capacity?.spaceAllowed!==false){approved={source:path.value.trim(),profileName:profile.hidden?'':profile.value,fingerprint:m.fingerprint,lazy:true};snapshot.disabled=false}results.append(el('h3','','✧ Манифест · проверка содержимого'));
    for(const [k,c] of Object.entries(m.counts)){const row=el('div','migration-count');row.append(el('span','',labels[k]??k),el('small','',c.candidate+' допустимо · '+c.invalid+' ошибки · '+c.deferred+' отложено'));results.append(row)}
    results.append(el('p','panel-note','Проверено '+m.files+' файлов · '+(m.bytesRead/1e6).toFixed(2)+' МБ прочитано · одинаковое содержимое: '+m.duplicateContent+(m.limited?' · достигнут лимит проверки':'')));
    if(m.snapshotSizeAllowed===false)results.append(el('p','panel-note','Большой архив: будет перенесён в ленивом режиме. Сообщения преобразуются только при открытии истории.'));
    if(m.capacity){const gb=n=>(n/1e9).toFixed(2)+' ГБ';results.append(el('p','panel-note','Оценка места для копии: '+gb(m.capacity.estimatedRequiredBytes)+' · свободно '+(m.capacity.availableBytes===null?'не определено':gb(m.capacity.availableBytes))+(m.capacity.spaceAllowed===false?' · недостаточно места':'')+'. Оценка предварительная.'))}
    const details=el('details');details.append(el('summary','','Примеры файлов и диагностика'));for(const row of m.sample){if(row.status!=='candidate'||row.duplicateContent)details.append(el('p','panel-note',row.path+' · '+(row.reason??'одинаковое содержимое; не объединено')))}if(m.sampleTruncated)details.append(el('p','panel-note','Показана только часть файлов; итоговые количества учитывают весь проверенный набор.'));results.append(details);
    results.append(el('p','panel-note','SHA-256 манифеста: '+m.fingerprint));
    results.append(el('p','panel-note','Допустимый формат не означает готовность привязок или полного импорта. Одинаковые файлы не объединяются автоматически.'));
   }
   results.append(el('p','panel-note','Ещё не подсчитаны: '+v.notYetCounted.join('; ')));
   for(const i of v.issues)results.append(el('p','panel-note',i.path+' · '+i.reason));
   results.append(el('p','panel-note','Темы, CSS, настройки оформления и прочие расширения исключены. Фоны включены. Импорт ещё не выполнен.'));
  }catch(e){if(card.isConnected)results.append(el('p','panel-note',controller.signal.aborted?'Проверка отменена':e.message))}finally{cancel.remove();loader.end();busy=false;browse.disabled=false;button.disabled=validate.disabled=path.disabled=profile.disabled=false}
 };
 button.onclick=()=>run(false);validate.onclick=()=>run(true);
 snapshot.onclick=async()=>{
  if(busy||!approved)return;if(!confirm('Создать отдельную библиотеку в ленивом режиме? Чаты будут преобразованы при первом открытии. Нынешняя библиотека и SillyTavern не изменятся. Повреждённые или неподдерживаемые файлы будут перечислены в отчёте.'))return;
  closePicker();busy=true;browse.disabled=true;button.disabled=validate.disabled=snapshot.disabled=bridge.disabled=path.disabled=profile.disabled=true;
  const controller=new AbortController(),loader=beginLoading('✧ Migration Studio',{detail:'Подготовка проверенного снимка…'}),cancel=el('button','','Отменить перенос');cancel.type='button';cancel.onclick=()=>controller.abort();document.getElementById('starlight-loading')?.append(cancel);
  const status=el('p','panel-note','Повторная проверка источников…');results.append(status);
  try{
   const r=await fetch('/api/migration/snapshot',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},signal:controller.signal,body:JSON.stringify({...approved,consent:true})});
   if(!r.ok)throw Error((await r.json()).error||'Не удалось выполнить перенос');
   const reader=r.body.getReader(),decoder=new TextDecoder();let tail='',done=false;
   const event=x=>{if(x.phase==='error')throw Error(x.detail);if(x.phase==='ready'){done=true;const v=x.value;status.textContent=v.reused?'Снимок уже существует; без повторного импорта.':'Отдельная библиотека создана.';
    results.append(el('p','panel-note','Путь новой библиотеки:'),el('code','',v.root));
    for(const [k,n] of Object.entries(v.stats??{})){const row=el('div','migration-count');row.append(el('span','',labels[k]??k),el('small','',String(n)));results.append(row)}
    results.append(el('p','panel-note','Замечаний: '+v.issueCount+' · отчёт migration-report.json (до 200 показанных записей). Выбери готовую библиотеку в верхнем блоке Migration Studio. После перезапуска подключи фоны и профили отдельной кнопкой.'));for(const i of v.issues??[])results.append(el('p','panel-note',(i.path??i.kind)+' · '+i.reason));
   }else if(x.phase==='validate'){status.textContent='Повторная проверка · '+x.files+' файлов · '+(x.bytesRead/1e6).toFixed(1)+' МБ'}else{status.textContent=(x.phase==='copy'?'Копирование':x.phase==='verify'?'Проверка готового архива':'Конвертация')+' '+x.done+' / '+x.total+(x.phase==='copy'&&x.reused?' · восстановлено '+x.reused:'')}};
   while(true){const {value,done:eof}=await reader.read();if(eof)break;tail+=decoder.decode(value,{stream:true});let i;while((i=tail.indexOf('\n'))>=0){const line=tail.slice(0,i);tail=tail.slice(i+1);if(line.trim())event(JSON.parse(line))}}
   tail+=decoder.decode();if(tail.trim())event(JSON.parse(tail));if(!done)throw Error('Сервер не подтвердил публикацию снимка');
  }catch(e){status.textContent=controller.signal.aborted?'Перенос отменён. Завершённые копии сохранены. Повтори проверку неизменённого источника и запусти перенос снова.':e.message}
  finally{cancel.remove();loader.end();busy=false;browse.disabled=false;button.disabled=validate.disabled=bridge.disabled=path.disabled=profile.disabled=false;snapshot.disabled=!approved;refreshLibraries()}
 };
 bridge.onclick=async()=>{
  if(busy)return;try{
   const r=await fetch('/api/migration/browser',{headers:{'X-Starlight-Import':'1'}}),v=await r.json();if(!r.ok)throw Error(v.error||'Нет импортированных данных браузера');
   if(!confirm('Добавить перенесённые фоны и профили в браузер? Существующие записи и выбранное подключение останутся без изменений. Ключи нужно ввести самостоятельно.'))return;
   const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}};
   const bKey='starlight-backgrounds-v1',cKey='starlight-connections-v1',sKey='starlight-story-appearance-v1';
   const oldBg=read(bKey,[]),oldCon=read(cKey,{}),oldStories=read(sKey,{});
   if(!Array.isArray(oldBg)||!oldCon||typeof oldCon!=='object'||Array.isArray(oldCon)||!oldStories||typeof oldStories!=='object'||Array.isArray(oldStories))throw Error('Перед импортом нужно проверить настройки браузера');
   const backgrounds=[...oldBg],profiles=Array.isArray(oldCon.profiles)?[...oldCon.profiles]:[],stories={...oldStories};let storyCount=Object.keys(stories).length;
   let skipped=0;for(const x of v.backgrounds??[]){if(backgrounds.some(y=>y.hash===x.hash))continue;if(backgrounds.length>=512){skipped++;continue}backgrounds.push(x)}
   for(const x of v.profiles??[]){if(profiles.some(y=>y.id===x.id||y.endpoint===x.endpoint&&y.model===x.model&&y.name===x.name))continue;if(profiles.length>=30){skipped++;continue}profiles.push(x)}
   for(const [id,hash] of Object.entries(v.storyBackgrounds??{})){if(Object.hasOwn(stories,id))continue;if(storyCount>=20000){skipped++;continue}stories[id]={background:hash};storyCount++}
   const previous=[bKey,cKey,sKey].map(k=>[k,localStorage.getItem(k)]);
   try{localStorage.setItem(bKey,JSON.stringify(backgrounds));localStorage.setItem(cKey,JSON.stringify({...oldCon,profiles}));localStorage.setItem(sKey,JSON.stringify(stories))}
   catch(e){for(const [k,value] of previous){try{if(value===null)localStorage.removeItem(k);else localStorage.setItem(k,value)}catch{}}throw Error('Не удалось сохранить данные браузера; проверь свободное место')}
   alert('Данные добавлены. Пропущено из-за лимитов: '+skipped+'. Не разрешённых профилей: '+(v.unresolvedProfiles?.length??0)+'. Страница будет обновлена.');location.reload();
  }catch(e){results.append(el('p','panel-note',e.message))}
 };
 return initialLoad;
}
