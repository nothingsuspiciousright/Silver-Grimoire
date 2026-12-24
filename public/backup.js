import {captureFormat,restoreFormat,checkpointHistory,pushCheckpoint,checkpointKeys,checkpointKey,collectLegacyCheckpoint} from './settings-checkpoints.js';
import {panelPaint} from './loading.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
const headers={'X-Starlight-Import':'1','Content-Type':'application/json'};
async function api(action,body){const r=await fetch('/api/backup/'+action,body?{method:'POST',headers,body:JSON.stringify(body)}:{headers,cache:'no-store'}),v=await r.json();if(!r.ok)throw Error(v.error||'HTTP '+r.status);return v}
export function mountBackups(parent,openLibraries){
 const root=el('section','panel-card backup-manager'),status=el('p','panel-note','Загрузка…'),list=el('div','backup-list'),controls=el('div','backup-controls');let busy=false,refreshing=false,active=null;
 status.setAttribute('role','status');const info=el('details','backup-info');info.append(el('summary','','Что входит в копию'),el('p','panel-note','Истории, карточки, лор, память, пресеты и медиа. Без ключей API и настроек браузера. Копии локальные: для защиты от потери устройства перенеси их на другой носитель. Восстановление создаёт отдельную библиотеку.'));root.append(controls,status,list,info);parent.append(root);
 const create=button('＋ Копия',()=>{if(confirm('Создать копию активной библиотеки? Заверши генерацию и сохрани открытые черновики.'))void run('create',null)}),reload=button('↻',()=>void refresh()),libraries=button('Библиотеки',openLibraries);reload.title='Обновить список';reload.setAttribute('aria-label','Обновить список');controls.append(create,reload,libraries);
 function disabled(on){for(const b of root.querySelectorAll('button'))b.disabled=on;create.disabled=on||active===null}
 function size(n){return n>=1073741824?(n/1073741824).toFixed(2)+' GiB':(n/1048576).toFixed(2)+' MiB'}
 async function refresh(keep=false){if(busy||refreshing)return;refreshing=true;disabled(true);try{const v=await api('list');if(!root.isConnected)return;active=v.active;const finish=panelPaint(list);list.replaceChildren();if(!keep)status.textContent=v.entries.length?'Копий: '+v.entries.length:'Пока нет резервных копий';if(v.warnings)status.textContent+=' · недоступных: '+v.warnings;
 for(const item of v.entries){const row=el('article','backup-entry'),head=el('strong','',new Date(item.createdAt).toLocaleString()),detail=el('small','muted',item.files+' файлов · '+size(item.bytes)),actions=el('div','backup-controls');actions.append(button('SHA-256',()=>void run('verify',item)),button('Восстановить',()=>{if(confirm('Создать отдельную библиотеку из этой копии? Текущая библиотека не изменится.'))void run('restore',item)}));row.append(head,detail,actions);list.append(row)}disabled(false);finish()
 }catch(e){if(root.isConnected)status.textContent=e.message}finally{refreshing=false;if(root.isConnected)disabled(false)}}
 async function run(action,item){if(busy||refreshing||!active)return;busy=true;disabled(true);status.textContent=action==='create'?'Создание и проверка копии…':action==='verify'?'Проверка SHA-256…':'Восстановление в отдельную библиотеку…';try{const result=await api(action,{consent:true,expected:active,id:item?.id});status.textContent=action==='restore'?'Восстановлено '+result.files+' файлов. Открой «Библиотеки», чтобы переключиться.':action==='verify'?'SHA-256 совпадает · '+result.files+' файлов':'Копия создана и проверена · '+result.files+' файлов'}catch(e){status.textContent=e.message}finally{busy=false;if(root.isConnected){if(action!=='verify')await refresh(true);else disabled(false)}}}
 disabled(true);void refresh()
}



// Settings checkpoints are shared across the active library, not tied to
// a story. Never snapshot chat messages, generated memory or credentials.
const profileFields=['id','name','endpoint','model','stream','consoleTrace','usage','requestTokenProbabilities','keyless','media','reasoning','imageQuality','requestReasoning','saveReasoning','verbosity','webSearch','discoveryMode','adaptSystem','promptPostProcessing','inheritPresetSettings','top_k','seed','stopSequences','temperature','top_p','frequency_penalty','presence_penalty'];
const connectionKey='starlight-connections-v1';
const sameValue=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function readCheckpointJSON(key){const raw=localStorage.getItem(key);return raw===null?{}:JSON.parse(raw)}
function captureBrowser(scope){
 const c=readCheckpointJSON(connectionKey),p=(c.profiles??[]).find(x=>x.id===c.selected);
 if(c.selected&&!p)throw Error('Активный профиль не найден');
 const profile=p?Object.fromEntries(profileFields.filter(k=>Object.hasOwn(p,k)).map(k=>[k,p[k]])):null;
 if(profile&&p.selection)profile.selection=Object.fromEntries(['id','name','route','label','protocol','base','key'].filter(k=>Object.hasOwn(p.selection,k)).map(k=>[k,p.selection[k]]));
 const magic=readCheckpointJSON('starlight-magic-v1:'+scope);
 return {profile,showReasoning:c.showReasoning!==false,values:Object.fromEntries(checkpointKeys.map(k=>[k,localStorage.getItem(k)])),magicPrefs:magic.prefs??null};
}
function checkBrowser(v){
 const c=readCheckpointJSON(connectionKey),profiles=Array.isArray(c.profiles)?c.profiles:[];
 if(v.profile&&!profiles.some(p=>p.id===v.profile.id)&&profiles.length>=30)throw Error('Нет свободного места для сохранённого профиля');
}
function restoreBrowser(v,scope){
 checkBrowser(v);
 const c=readCheckpointJSON(connectionKey),profiles=Array.isArray(c.profiles)?c.profiles:[];
 if(v.profile){
  const profile=Object.fromEntries(profileFields.filter(k=>Object.hasOwn(v.profile,k)).map(k=>[k,v.profile[k]]));
  if(v.profile.selection)profile.selection=Object.fromEntries(['id','name','route','label','protocol','base','key'].filter(k=>Object.hasOwn(v.profile.selection,k)).map(k=>[k,v.profile.selection[k]]));
  const i=profiles.findIndex(p=>p.id===profile.id);if(i<0)profiles.push(profile);else profiles[i]=profile;
 }
 // Preserve the credential store, provider safety policy and other profiles.
 localStorage.setItem(connectionKey,JSON.stringify({...c,profiles,selected:v.profile?.id??null,lastEdited:v.profile?.id??c.lastEdited??null,showReasoning:v.showReasoning}));
 for(const [key,value] of Object.entries(v.values??{})){if(!checkpointKeys.includes(key))continue;if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)}
 if(Object.hasOwn(v,'magicPrefs')){
  const mk='starlight-magic-v1:'+scope,m=readCheckpointJSON(mk);
  if(v.magicPrefs===null)delete m.prefs;else m.prefs=v.magicPrefs;
  localStorage.setItem(mk,JSON.stringify(m));
 }
}
async function checkpointDB(scope,update){
 const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('starlight-settings-checkpoints',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('checkpoints'))q.result.createObjectStore('checkpoints')};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('Хранилище контрольных точек занято'))});
 // A single read/write transaction serializes migration and rotation across
 // tabs. Original per-story records are never altered or deleted.
 try{return await new Promise((resolve,reject)=>{
  const t=db.transaction('checkpoints','readwrite'),store=t.objectStore('checkpoints'),key=checkpointKey(scope),q=store.get(key);
  let result;
  const finish=(record,initial=false)=>{
   try{result=update?update(record):record;if(update||initial)store.put(result,key)}
   catch(error){t.abort();reject(error)}
  };
  q.onsuccess=()=>{
   if(q.result!==undefined){finish(q.result);return}
   let migrated={saved:null,older:[],previous:null};
   const prefix=scope+':',cursor=store.openCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'));
   cursor.onsuccess=()=>{try{
    const entry=cursor.result;
    if(!entry){finish(migrated,true);return}
    if(/^[a-f0-9]{32}$/.test(String(entry.key).slice(prefix.length)))migrated=collectLegacyCheckpoint(migrated,entry.value,scope);
    entry.continue();
   }catch(error){t.abort();reject(error)}};
  };
  t.oncomplete=()=>resolve(result);
  t.onabort=()=>reject(t.error??Error('Запись отменена'));
  t.onerror=()=>reject(t.error??q.error);
 })}finally{db.close()}
}
async function checkpointApi(path,body){
 const r=await fetch(path,{method:body===undefined?'GET':'POST',headers,cache:'no-store',...(body===undefined?{}:{body:JSON.stringify(body)})});
 const v=await r.json();if(!r.ok)throw Error(v.error??('HTTP '+r.status));return v;
}
async function assertIdle(actions){
 if(actions.currentStory()&&document.getElementById('narrative-send')?.disabled)throw Error('Заверши текущую операцию или генерацию');
 const status=await checkpointApi('/api/update/status');
 if(status.updating||status.operations?.blocking?.some(x=>['Генерация ответа','Генерация памяти','Аудит памяти','Миграция библиотеки','Импорт ZIP','Импорт истории'].includes(x.label)))throw Error('Заверши активные операции или генерацию в других вкладках');
}
async function captureCheckpoint(scope){
 const browser=captureBrowser(scope);
 const [g,r,c,config]=await Promise.all(['/api/spectrum/shared','/api/regex/global','/api/chronicle/settings','/api/spectrum/format'].map(p=>checkpointApi(p)));
 const presets=g.settings?.preset?[await checkpointApi('/api/spectrum/'+g.settings.preset)]:[];
 // Refuse a configuration that changed between the selected preset and its capture.
 const latest=await checkpointApi('/api/spectrum/shared');
 if(!sameValue(g.settings,latest.settings))throw Error('Общий пресет изменился во время сохранения. Повтори.');
 const record={schema:2,createdAt:new Date().toISOString(),scope,shared:g.settings,regex:r,chronicle:c.settings,presets,browser};
 record.format=captureFormat(record,config);return record;
}
async function applyCheckpoint(saved,before,scope,progress){
 if(saved.schema!==2||saved.scope!==scope)throw Error('Контрольная точка относится к другой библиотеке');
 checkBrowser(saved.browser);
 const catalog=await checkpointApi('/api/spectrum'),mapping=new Map();
 progress('Пресет');
 for(const p of saved.presets){
  let current=null;if(catalog.items.some(x=>x.id===p.id))current=await checkpointApi('/api/spectrum/'+p.id);
  // Never overwrite a subsequently edited preset.
  if(current&&sameValue(current.preset,p.preset)&&current.name===p.name)mapping.set(p.id,p.id);
  else{const copy=await checkpointApi('/api/spectrum',{name:p.name.slice(0,175)+' · checkpoint',preset:p.preset});mapping.set(p.id,copy.id)}
 }
 progress('Prompt Engine');
 const config=await checkpointApi('/api/spectrum/format'),restored=restoreFormat(saved,config,mapping);
 if(!sameValue(restored.texts,config.texts)||!sameValue(restored.positions,config.positions)||!sameValue(restored.states,config.states))await checkpointApi('/api/spectrum/format',restored);
 const shared=saved.shared?{...saved.shared,preset:mapping.get(saved.shared.preset)??saved.shared.preset}:null;
 if(!sameValue(shared,before.shared))await checkpointApi('/api/spectrum/shared',{checkpointRestore:true,expected:before.shared,settings:shared});
 progress('Regex');
 const r=await checkpointApi('/api/regex/global');
 if(!sameValue({enabled:r.enabled,rules:r.rules,native:r.native},{enabled:saved.regex.enabled,rules:saved.regex.rules,native:saved.regex.native}))await checkpointApi('/api/regex/global',{revision:r.revision,enabled:saved.regex.enabled,rules:saved.regex.rules,native:saved.regex.native});
 progress('Chronicle и Summary');
 const c=await checkpointApi('/api/chronicle/settings');
 if(!sameValue(c.settings,before.chronicle))throw Error('Общие настройки Chronicle изменились во время восстановления.');
 if(!sameValue(c.settings,saved.chronicle))await checkpointApi('/api/chronicle/settings',{checkpointRestore:true,revision:c.revision,settings:saved.chronicle});
 progress('Настройки браузера и модель');restoreBrowser(saved.browser,scope);
}
export function mountSettingsCheckpoint(parent,actions){
 const root=el('details','panel-card settings-checkpoint'),summary=el('summary','checkpoint-summary','✧ Контрольная точка настроек'),body=el('div','checkpoint-body'),status=el('p','panel-note'),bar=el('div','backup-controls'),list=el('div','checkpoint-history');
 body.append(el('p','panel-note','Три последних снимка общих настроек библиотеки, доступны из любого чата и с главной. Четвёртый заменит самый старый. Сохраняются общий пресет, встроенные промпты, Regex, модель, оформление и общие настройки памяти. Индивидуальные настройки историй, сообщения, факты и ключи API не меняются.'),bar,status,list);
 root.append(summary,body);root.open=false;parent.append(root);status.setAttribute('role','status');
 const scope=document.querySelector('meta[name="starlight-draft-scope"]')?.content;
 let busy=false,reading=0;
 const save=button('✧ Сохранить сейчас',()=>void run());bar.append(save);
 function sync(){save.disabled=busy||!scope;for(const b of list.querySelectorAll('button'))b.disabled=save.disabled}
 const stamp=value=>new Date(value.createdAt).toLocaleString('ru-RU');
 function show(record){
  list.replaceChildren();
  const row=(snapshot,index)=>{
   const item=el('div','checkpoint-entry'),label=el('div');
   label.append(el('strong','',index<0?'До восстановления':stamp(snapshot)),el('small','muted',index<0?stamp(snapshot):snapshot.browser?.profile?.name??'Ручной режим'));
   const restore=button('Восстановить',()=>void run(snapshot,index));restore.title='Восстановить · '+stamp(snapshot);item.append(label,restore);list.append(item);
  };
  checkpointHistory(record).forEach(row);if(record?.previous)row(record.previous,-1);sync();
 }
 async function refresh(){
  const ticket=++reading;
  try{if(!scope)throw Error('Библиотека недоступна');const stored=await checkpointDB(scope);if(ticket!==reading||!root.isConnected)return;show(stored);status.textContent=stored?.saved?'':'Снимков пока нет.'}
  catch(e){status.textContent='Хранилище недоступно. '+e.message}finally{sync()}
 }
 async function run(target=null,index=0){
  if(busy||!scope)return;busy=true;reading++;sync();let applying=false;
  try{
   if(target&&(target.scope!==scope||target.schema!==2))throw Error('Снимок недоступен для этой библиотеки.');
   const legacy=target&&!target.format?' В снимке нет встроенных промптов. Они не будут добавлены.':'';
   if(target&&!confirm('Восстановить общие настройки библиотеки от '+stamp(target)+'?'+legacy+' Индивидуальные настройки, сообщения и факты сохранятся. Страница перезагрузится.'))return;
   await actions.flushIdentityEdits();await assertIdle(actions);
   if(!target){status.textContent='Сохраняю общую конфигурацию…';const value=await captureCheckpoint(scope);show(await checkpointDB(scope,record=>pushCheckpoint(record,value)));status.textContent='✧ Сохранено · '+stamp(value);return}
   status.textContent='Сохраняю настройки до восстановления…';checkBrowser(target.browser);const before=await captureCheckpoint(scope);
   show(await checkpointDB(scope,record=>{const current=index<0?record?.previous:checkpointHistory(record)[index];if(!sameValue(target,current))throw Error('Список изменился в другой вкладке. Открой настройки заново.');return {...record,previous:before}}));
   applying=true;await applyCheckpoint(target,before,scope,step=>{status.textContent='Восстановление · '+step});status.textContent='✧ Настройки восстановлены. Перезагрузка…';location.reload();
  }catch(e){status.textContent=(applying?'Восстановление не завершено. Часть настроек могла измениться. Снимок «До восстановления» сохранён. ':'')+e.message}
  finally{busy=false;sync()}
 }
 sync();root.addEventListener('toggle',()=>{if(root.open&&!busy)void refresh()});
}
