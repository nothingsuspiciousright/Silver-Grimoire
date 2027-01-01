import {panelPaint} from './loading.js';
import {currentStory,saveMemory,adoptMemoryRevision,saveSpectrum} from './narrative.js';
import {auxiliaryProfiles,auxiliaryConnection,selectedConnection,globalPromptPostProcessing} from './connections.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const headers={'Content-Type':'application/json','X-Starlight-Import':'1'},KEY='starlight-summary-settings-v1';
function readPrefs(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{return {}}}
function field(host,label,value='',type='text'){const l=el('label',type==='checkbox'?'setting-toggle':'library-field',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='checkbox')i.checked=!!value;else i.value=value;i.setAttribute('aria-label',label);if(type==='textarea')i.rows=6;l.append(i);host.append(l);return i}
function select(host,label,options,value){const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o)}s.value=value;l.append(s);host.append(l);return s}
function button(host,t,fn){const b=el('button','',t);b.type='button';b.onclick=fn;host.append(b);return b}
function note(host,t){const p=el('p','panel-note',t);host.append(p);return p}
function actions(host){const a=el('div','summary-actions');host.append(a);return a}
function stats(t){return (t.trim()?t.trim().split(/\s+/u).length:0)+' слов · '+t.length+' символов · ≈ '+Math.ceil(new TextEncoder().encode(t).length/3)+' токенов'}
function download(name,text,type='text/plain'){const u=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
async function json(url,body){const r=await fetch(url,body===undefined?{headers:{'X-Starlight-Import':'1'}}:{method:'POST',headers,body:JSON.stringify(body)});const v=await r.json();if(!r.ok)throw Error(v.error||'HTTP '+r.status);return v}
function section(host,t){const a=el('section','panel-card');a.append(el('h3','',t));host.append(a);return a}
export function mountSummary(parent,openProfiles,openLegacy){
 const root=el('div','summary-native memory-view'),status=el('p','library-status'),body=el('div','memory-body');root.append(status,body);parent.append(root);
 let story=currentStory(),busy=false,controller=null,prefs=readPrefs(),seq=0,disposed=false;
 if(!story||story.assistant){note(body,'Открой рабочую RP-историю.');return}
 if(!Array.isArray(prefs.micro))prefs.micro=[];
 const same=()=>!disposed&&root.isConnected&&currentStory()?.id===story.id;
 const dialog=parent.closest('dialog');
 const observer=new MutationObserver(()=>{if(!root.isConnected||dialog&&!dialog.open){disposed=true;seq++;controller?.abort();observer.disconnect()}});
 observer.observe(parent,{childList:true});if(dialog)observer.observe(dialog,{attributes:true,attributeFilter:['open']});
 function persist(){localStorage.setItem(KEY,JSON.stringify(prefs))}
 function report(t){if(same())status.textContent=t}
 const run=fn=>async()=>{if(busy||!same())return;busy=true;try{await fn()}catch(e){report(e.name==='AbortError'?'✧ Остановлено · сохранённая контрольная точка доступна после открытия':e.message)}finally{busy=false}};
 async function load(){const n=++seq;const [m,s,shared]=await Promise.all([json('/api/stories/'+story.id+'/memory'),json('/api/summary?story='+story.id),json('/api/spectrum/shared')]);if(!same()||n!==seq)return;if(m.revision!==s.revision||m.revision!==story.revision)throw Error('История изменилась; открой Summary заново');const finish=panelPaint(body);paint(m.memory,s,shared.settings);finish()}
 const memoryAction=a=>run(async()=>{story=await saveMemory(story,a);if(same()){await load();report('✧ Сохранено')}});
 function paint(m,jobState,sharedSettings){
  body.replaceChildren();let job=jobState.job;const active=m.summary,config=m.summaryConfig??{};
  const profileOptions=[['','Текущее сохранённое подключение'],...auxiliaryProfiles().map(p=>[p.id,p.name+' · '+p.model]),...prefs.micro.map(p=>['micro:'+p.id,p.name+' · '+p.model])];
  if(prefs.profile&&!profileOptions.some(([id])=>id===prefs.profile))profileOptions.push([prefs.profile,'Профиль отсутствует']);
  const profile=select(body,'Модель для Summary',profileOptions,prefs.profile??'');
  profile.onchange=()=>{prefs.profile=profile.value;persist()};
  note(body,'Готово · изолированный контекст · без RP-пресета');
  const profiles=el('details','panel-card');profiles.append(el('summary','','API-пресеты'));body.append(profiles);
  const micro=select(profiles,'Микропресет',[['','Новый пресет'],...prefs.micro.map(p=>[p.id,p.name])],'');
  const nm=field(profiles,'Название пресета',''),url=field(profiles,'Базовый URL API',''),model=field(profiles,'ID модели',''),apiKey=field(profiles,'Ключ API','','password'),limit=field(profiles,'Максимум токенов ответа',25000,'number'),keyless=field(profiles,'Подключение без ключа',false,'checkbox');
  apiKey.autocomplete='new-password';apiKey.placeholder='Оставь пустым, чтобы сохранить текущий ключ';
  function fillMicro(){const p=prefs.micro.find(p=>p.id===micro.value);nm.value=p?.name??'';url.value=p?.endpoint??'';model.value=p?.model??'';apiKey.value='';limit.value=p?.maxOutput??25000;keyless.checked=p?.keyless===true}
  micro.onchange=fillMicro;
  button(profiles,'Сохранить API-пресет',run(async()=>{const endpoint=new URL(url.value.trim());if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!(endpoint.protocol==='https:'||endpoint.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname)))throw Error('Используй HTTPS или локальный HTTP');if(!nm.value.trim()||!model.value.trim()||!Number.isInteger(Number(limit.value))||Number(limit.value)<1||Number(limit.value)>128000)throw Error('Проверь название, модель и лимит ответа');const old=prefs.micro.find(p=>p.id===micro.value),id=old?.id??crypto.randomUUID();if(!apiKey.value&&!keyless.checked&&(!old||new URL(old.endpoint).origin!==endpoint.origin))throw Error('Введи ключ API');if(apiKey.value)await json('/api/credentials',{op:'set',id,endpoint:endpoint.href,key:apiKey.value});const p={id,name:nm.value.trim().slice(0,160),endpoint:endpoint.href,model:model.value.trim().slice(0,200),maxOutput:Number(limit.value),keyless:keyless.checked,stream:true};prefs.micro=[...prefs.micro.filter(x=>x.id!==id),p];prefs.profile='micro:'+id;persist();await load();report('✧ API-пресет Summary сохранён')}));
  button(profiles,'Удалить API-пресет',run(async()=>{const p=prefs.micro.find(p=>p.id===micro.value);if(!p||!confirm('Удалить профиль, предназначенный только для Summary?'))return;await json('/api/credentials',{op:'clear',id:p.id});prefs.micro=prefs.micro.filter(x=>x.id!==p.id);if(prefs.profile==='micro:'+p.id)prefs.profile='';persist();await load()}));
  button(profiles,'Управление сохранёнными подключениями',()=>{if(!busy)openProfiles?.()});
  note(profiles,'Профили Summary не изменяют RP-подключение. Ключи хранятся отдельно на локальном сервере и не попадают в экспорт браузера.');
  function chosen(){if(profile.value.startsWith('micro:')){const p=prefs.micro.find(p=>p.id===profile.value.slice(6));return p?{...p,promptPostProcessing:globalPromptPostProcessing(),profileId:p.id,key:'',media:false}:null}return profile.value?auxiliaryConnection(profile.value):selectedConnection(story.id)}
  button(profiles,'Проверить подключение',run(async()=>{const connection=chosen();if(!connection)throw Error('Выбери сохранённое подключение');if(!confirm('Отправить небольшой тестовый запрос без данных истории?'))return;const r=await json('/api/summary',{op:'test',connection});report('✧ Подключение работает · '+r.model)}));
  const book=section(body,'Текущая книга памяти');
  const current=field(book,'Текущая книга памяти',active?.text??'','textarea');current.placeholder='Здесь появится сгенерированный Summary…';
  const cs=el('p','summary-stats',stats(current.value));current.oninput=()=>{cs.textContent=stats(current.value)};book.append(cs);
  const ca=actions(book);
  button(ca,'Сохранить изменения',()=>{if(current.value!==active?.text&&current.value.trim())memoryAction({type:'summary-current-edit',text:current.value})()});
  button(ca,'Создать резервную копию',memoryAction({type:'summary-backup'})).disabled=!active;
  button(ca,'TXT',()=>download('memory-book.txt',current.value));
  if(active?.coverage)note(book,'Проверено до сообщения '+active.coverage.end+' · '+(active.coverage.reviewed?'граница подтверждена':'не проверено'));
  const history=el('details','panel-card');history.append(el('summary','','История версий · '+m.summaryVersions.length));book.append(history);
  for(const v of m.summaryVersions){const h=el('details','panel-card');h.append(el('summary','',v.approvedAt+' · '+stats(v.text)),el('p','panel-note',v.text));button(h,'Восстановить выбранную версию',()=>{if(confirm('Сделать эту версию текущей книгой памяти?'))memoryAction({type:'summary-restore',id:v.id})()});button(h,'TXT',()=>download('memory-'+v.id+'.txt',v.text));history.append(h)}
  for(const v of jobState.draftHistory??[]){const h=el('details','panel-card');h.append(el('summary','','Отложенный черновик · '+v.updatedAt),el('p','panel-note',v.text));button(h,'TXT',()=>download('draft-'+v.id+'.txt',v.text));history.append(h)}
  button(history,'Все версии · JSON',()=>download('memory-history.json',JSON.stringify({active,versions:m.summaryVersions,drafts:jobState.draftHistory??[]},null,2),'application/json'));
  const manual=el('details','panel-card manual-summary');manual.append(el('summary','','Ручной Summary'));body.append(manual);
  const original=story.spectrum?.summary??'',manualText=field(manual,'Summary · память истории',original,'textarea');manual.open=!!original;
  note(manual,'Отдельная ручная память этой истории. Не заменяет текущую книгу памяти и не изменяет её границы.');
  const saveManual=button(manual,'Сохранить ручной Summary',run(async()=>{const current=currentStory();if(current?.id!==story.id||current.revision!==story.revision)throw Error('История изменилась; открой Summary заново');story=await saveSpectrum(current,{...(current.spectrum??{}),summary:manualText.value});if(same()){await load();report('✧ Ручной Summary сохранён')}}));saveManual.disabled=true;manualText.oninput=()=>{saveManual.disabled=manualText.value===original};
  const recapSettings=el('details','panel-card');recapSettings.append(el('summary','','Сжатие истории до рекапов'));body.append(recapSettings);
  const effective=sharedSettings??story.spectrum??{},recap=field(recapSettings,'Сжимать старые ответы до рекапа',effective.recapOnly??false,'checkbox'),recapDepth=field(recapSettings,'Глубина сохранения полного ответа',effective.recapDepth??4,'number');
  note(recapSettings,'Общие настройки RP-историй. Не изменяют оригинальные сообщения.');
  button(recapSettings,'Сохранить настройки рекапов',run(async()=>{const depth=Number(recapDepth.value);if(!Number.isSafeInteger(depth)||depth<0)throw Error('Некорректная глубина');const {note:localNote,summary:localSummary,scenario:localScenario,...fallback}=story.spectrum??{};await json('/api/spectrum/shared',{settings:fallback,runtimeSettings:{recapOnly:recap.checked,recapDepth:depth}});report('✧ Настройки рекапов сохранены')}));
  const generation=actions(body),draftBox=section(body,'✧ Черновик · проверь перед применением'),draftText=field(draftBox,'Черновик книги памяти',job?.text??'','textarea');
  const ds=el('p','summary-stats',stats(draftText.value));draftBox.append(ds);draftText.oninput=()=>{ds.textContent=stats(draftText.value)};
  const coverage=note(draftBox,''),da=actions(draftBox);
  const settings=el('details','panel-card');settings.append(el('summary','','⚙ Настройки Summary'));body.append(settings);
  const context=field(settings,'Лимит контекста Summary',prefs.context??100000,'number'),maxOutput=field(settings,'Максимум токенов ответа профиля',prefs.maxOutput??25000,'number'),prompt=field(settings,'Промпт Summary',prefs.prompt??'','textarea');
  prompt.placeholder='Вставь сюда свои инструкции для составления Summary.';
  function savePrefs(){prefs.profile=profile.value;prefs.context=Number(context.value);prefs.maxOutput=Number(maxOutput.value);prefs.prompt=prompt.value;persist()}
  context.onchange=maxOutput.onchange=savePrefs;prompt.oninput=savePrefs;
  button(settings,'Очистить промпт Summary',()=>{if(confirm('Очистить сохранённые инструкции? Зафиксированные черновики не изменятся.')){prompt.value='';savePrefs()}});
  const template=field(settings,'Шаблон вставки',config.template??'[Summary: {{summary}}]','textarea');
  const position=select(settings,'Позиция вставки',[['none','Не вставлять автоматически'],['before-main','Перед основным промптом'],['after-main','После основного промпта'],['before-history','Перед историей переписки'],['depth','В переписке на заданной глубине']],config.position??'before-history');
  const depth=field(settings,'Глубина',config.depth??2,'number'),role=select(settings,'Роль',[['system','Система'],['user','Пользователь'],['assistant','Ассистент']],config.role??'system'),scan=field(settings,'Учитывать при поиске по лорбукам',config.scan===true,'checkbox'),enabled=field(settings,'Включить Summary',m.summaryEnabled,'checkbox'),budget=field(settings,'Бюджет вставки Summary',config.budget??32000,'number');
  const sa=actions(settings);
  button(sa,'Сохранить настройки',()=>{savePrefs();memoryAction({type:'summary-config',enabled:enabled.checked,config:{position:position.value,template:template.value,depth:Number(depth.value),role:role.value,scan:scan.checked,budget:Number(budget.value)}})()});
  button(sa,'Использовать только Summary',()=>{if(confirm('Отключить подстановку Chronicle, Genesis, Anima и старого архива, не удаляя их данные?'))memoryAction({type:'summary-only'})()});
  note(settings,'Summary можно использовать отдельно или вместе с Хроникой. Если вставляешь {{summary}} или {{palimpest}} вручную, выбери «Не вставлять автоматически». Автоматических запросов нет. Если оба источника содержат одинаковый текст, очисти отдельный ручной Summary перед включением этой книги. Перед сдвигом границы источника проверь готовые пакеты.');
  if(m.book||m.bookDraft)button(settings,'Ручная книга памяти · старый формат',()=>{if(!busy)openLegacy?.()});
  if(m.summaryDraft){const old=section(body,'Предыдущий локальный черновик (P09.2)');const t=field(old,'Текст предыдущего черновика',m.summaryDraft.text,'textarea');button(old,'Сохранить старый черновик',()=>memoryAction({type:'summary-edit',id:m.summaryDraft.id,text:t.value})());button(old,'Применить старый черновик',()=>{if(t.value===m.summaryDraft.text&&confirm('Применить предыдущий локальный черновик?'))memoryAction({type:'summary-apply',id:m.summaryDraft.id})()});button(old,'TXT',()=>download('previous-draft.txt',t.value))}
  function updateJob(v){job=v;draftBox.hidden=!job;if(!job)return;draftText.value=job.text??'';ds.textContent=stats(draftText.value);const c=job.coverage;coverage.textContent='Источник #'+(c.start+1)+'–'+c.end+' · '+c.remaining+' осталось · '+(job.finish??job.status)+' · '+job.method;draftText.readOnly=!!controller}
  async function jobAction(op,extra={}){if(!job)throw Error('Нет черновика');return json('/api/summary',{op,story:story.id,revision:story.revision,jobId:job.id,...extra})}
  const generate=op=>run(async()=>{
   if(current.value!==(active?.text??''))throw Error('Сначала сохрани правки текущей книги');
   const connection=chosen();if(!connection)throw Error('Выбери сохранённое подключение');
   savePrefs();if(op==='start'&&job)throw Error('Сначала примени, продолжи или удали текущий черновик');
   if(op==='resume'&&!job)throw Error('Нет черновика');
   if(op==='resume'&&draftText.value!==job.text){const r=await jobAction('edit',{text:draftText.value});job=r.job}
   const rebuild=op==='rebuild'||op==='continue-active'&&!jobState.appliedSnapshot;
   if(!confirm(rebuild?'Пересобрать исходный снимок и отправить запрос Summary?':'Отправить отдельный запрос Summary выбранной модели?'))return;
   const output=profile.value.startsWith('micro:')?connection.maxOutput:Number(maxOutput.value);
   const expected={...story};controller=new AbortController();draftBox.hidden=false;draftText.readOnly=true;stop.hidden=false;report('✧ Генерация · изолированный контекст');
   let error=null,saved=false;
   try{
    const r=await fetch('/api/summary',{method:'POST',headers,signal:controller.signal,body:JSON.stringify({op:op==='rebuild'?'start':op,story:expected.id,revision:expected.revision,jobId:job?.id,connection,prompt:prompt.value,context:Number(context.value),maxOutput:output,rebuild})});
    if(!r.ok){const v=await r.json();throw Error(v.error||'HTTP '+r.status)}
    const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='';
    try{for(;;){const {value,done}=await reader.read();buffer+=done?decoder.decode():decoder.decode(value,{stream:true});let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);if(!line)continue;const e=JSON.parse(line);if(!same()||currentStory()?.revision!==expected.revision){controller.abort();return}
     if(e.type==='job'||e.type==='saved'){updateJob(e.job);if(e.type==='saved')saved=true}
     else if(e.type==='text'){draftText.value=e.text;ds.textContent=stats(e.text)+' · получаю ответ…'}
     else if(e.type==='error')error=e.message;
    }if(done)break}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
    if(error)throw Error(error);report(saved?'✧ Черновик сохранён · проверь, продолжи или примени его':'Поток закрыт; открой панель снова для восстановления сохранённого результата');
   }finally{controller=null;draftText.readOnly=false;stop.hidden=true;if(same()&&currentStory()?.revision===expected.revision){try{await load()}catch{}}}
  });
  const start=button(generation,'✧ Сгенерировать Summary',generate('start')),rebuild=button(generation,'Пересобрать с начала',generate('rebuild')),stop=button(generation,'Остановить и сохранить черновик',()=>controller?.abort());stop.hidden=true;
  const cont=button(generation,'Продолжить текущую книгу памяти',generate('continue-active'));cont.disabled=!active||!!job;
  start.disabled=!!job||jobState.busy;rebuild.disabled=!!job||jobState.busy;
  button(da,'Продолжить с места остановки',generate('resume'));
  button(da,'Сохранить правки черновика',run(async()=>{const r=await jobAction('edit',{text:draftText.value});updateJob(r.job);report('✧ Черновик сохранён')}));
  button(da,'Применить',run(async()=>{
   if(!job||!draftText.value.trim())throw Error('Черновик пуст');if(current.value!==(active?.text??''))throw Error('Сначала сохрани правки текущей книги');
   if(draftText.value!==job.text){const r=await jobAction('edit',{text:draftText.value});job=r.job}
   if(!['stop','end_turn','STOP','stop_sequence','done'].includes(job.finish)&&!confirm('Черновик может быть неполным. Всё равно применить?'))return;
   const reviewed=confirm('Подтверди, что книга памяти сохранила существенные события вплоть до сообщения '+job.coverage.end+'. Отмена применит текст без сдвига проверенной границы.');
   const expected={...story};const r=await jobAction('apply',{reviewed});story=await adoptMemoryRevision(expected,r.revision);if(same()){await load();report('✧ Книга памяти применена')}
  }));
  button(da,'TXT',()=>download('memory-draft.txt',draftText.value));
  button(da,'Закрыть',run(async()=>{if(!confirm('Закрыть текущую генерацию? Сохранённый черновик останется в истории версий.'))return;if(draftText.value.trim()&&draftText.value!==job.text){const r=await jobAction('edit',{text:draftText.value});job=r.job}await jobAction('discard');await load();report('✧ Черновик закрыт')}));
  updateJob(job);if(jobState.busy)note(body,'Запрос Summary ещё выполняется. Открой панель снова после завершения.');
 }
 run(load)();
}
