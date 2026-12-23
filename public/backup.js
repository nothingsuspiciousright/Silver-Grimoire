import {captureFormat,restoreFormat,checkpointHistory,pushCheckpoint} from './settings-checkpoints.js';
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



// Settings checkpoints are local to this browser, library and story.
// Do not snapshot chat messages, generated memory, API credentials or provider safety policy.
const checkpointKeys=['starlight-workspace-v1','starlight-appearance-v1','starlight-story-appearance-v1','starlight-theme-profiles-v1','starlight-quick-replies-enabled','starlight-recent-message-limit','starlight-poetic-streaming-v1','starlight-reading-mode','starlight-atmosphere-v1','starlight-soundscape-v1','starlight-summary-settings-v1'];
const profileFields=['id','name','endpoint','model','stream','consoleTrace','usage','requestTokenProbabilities','keyless','media','reasoning','imageQuality','requestReasoning','saveReasoning','verbosity','webSearch','discoveryMode','adaptSystem','promptPostProcessing','top_k','seed','stopSequences','temperature','top_p','frequency_penalty','presence_penalty'];
const connectionKey='starlight-connections-v1';
const sameValue=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function readCheckpointJSON(key){const raw=localStorage.getItem(key);return raw===null?{}:JSON.parse(raw)}
function captureBrowser(story,scope){
 const c=readCheckpointJSON(connectionKey),p=(c.profiles??[]).find(x=>x.id===c.selected);
 if(c.selected&&!p)throw Error('Активный профиль не найден');
 const profile=p?Object.fromEntries(profileFields.filter(k=>Object.hasOwn(p,k)).map(k=>[k,p[k]])):null;
 if(profile&&p.selection)profile.selection=Object.fromEntries(['id','name','route','label','protocol','base','key'].filter(k=>Object.hasOwn(p.selection,k)).map(k=>[k,p.selection[k]]));
 const keys=[...checkpointKeys,'starlight-memory-aux:'+story+':chronicle','starlight-memory-aux:'+story+':palimpest','starlight-evidence-profile:'+story];
 const magicKey='starlight-magic-v1:'+scope,magic=readCheckpointJSON(magicKey);
 return {profile,showReasoning:c.showReasoning!==false,values:Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),magicPrefs:magic.prefs??null};
}
function restoreBrowser(v,scope){
 const c=readCheckpointJSON(connectionKey),profiles=Array.isArray(c.profiles)?c.profiles:[];
 if(v.profile){const i=profiles.findIndex(p=>p.id===v.profile.id);if(i<0&&profiles.length>=30)throw Error('Нет свободного места для сохранённого профиля');if(i<0)profiles.push(v.profile);else profiles[i]=v.profile;}
 // Preserve the current credential store and safety policy. Never export or set either.
 localStorage.setItem(connectionKey,JSON.stringify({...c,profiles,selected:v.profile?.id??null,lastEdited:v.profile?.id??c.lastEdited??null,showReasoning:v.showReasoning}));
 for(const [key,value] of Object.entries(v.values)){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)}
 const mk='starlight-magic-v1:'+scope,m=readCheckpointJSON(mk);
 if(v.magicPrefs===null)delete m.prefs;else m.prefs=v.magicPrefs;
 localStorage.setItem(mk,JSON.stringify(m));
}
async function checkpointDB(key,update){
 const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('starlight-settings-checkpoints',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('checkpoints'))q.result.createObjectStore('checkpoints')};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('Хранилище контрольных точек занято'))});
 // Serialize read-modify-write across tabs. A quota error aborts the entire
 // transaction and leaves all existing snapshots untouched.
 try{return await new Promise((resolve,reject)=>{
  const t=db.transaction('checkpoints',update?'readwrite':'readonly'),store=t.objectStore('checkpoints'),q=store.get(key);
  let result;
  q.onsuccess=()=>{
   try{result=update?update(q.result):q.result;if(update)store.put(result,key)}
   catch(error){t.abort();reject(error)}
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
function memorySettings(v){
 const m=v.memory;
 return {scope:v.chronicleSettings.scope,mode:m.mode,recent:m.recent,budget:m.budget,chronicleConfig:m.chronicleConfig,chronicleAux:m.chronicleAux??null,stableConfig:m.stableConfig,summaryEnabled:m.summaryEnabled,summaryConfig:m.summaryConfig,evidenceConfig:m.evidenceConfig??null};
}
async function captureCheckpoint(story,scope,currentStory){
 const browser=captureBrowser(story.id,scope);
 const [s,g,r,c,m,config]=await Promise.all(['/api/stories/'+story.id,'/api/spectrum/shared','/api/regex/global','/api/chronicle/settings','/api/stories/'+story.id+'/memory?view=review','/api/spectrum/format'].map(p=>checkpointApi(p)));
 if(s.revision!==story.revision||m.revision!==story.revision||currentStory()?.id!==story.id||currentStory()?.revision!==story.revision)throw Error('Чат изменился во время сохранения. Повтори после завершения генерации.');
 const presetIds=[...new Set([g.settings?.preset,s.spectrum?.preset].filter(Boolean))];
 const presets=await Promise.all(presetIds.map(id=>checkpointApi('/api/spectrum/'+id)));
 if(currentStory()?.revision!==story.revision||currentStory()?.id!==story.id)throw Error('Чат изменился во время сохранения');
 // Do not roll the evolving synopsis back when restoring settings.
 const local=s.spectrum?{...s.spectrum}:null;if(local)delete local.summary;
 const record={schema:1,createdAt:new Date().toISOString(),scope,story:story.id,title:story.title,local,shared:g.settings,regex:r,chronicle:c.settings,memory:memorySettings(m),presets,browser};
 record.format=captureFormat(record,config);
 return record;
}
async function applyCheckpoint(saved,before,actions,scope,progress){
 if(saved.schema!==1||saved.scope!==scope||saved.story!==before.story)throw Error('Контрольная точка относится к другой истории');
 const live=()=>{const s=actions.currentStory();if(!s||s.id!==saved.story)throw Error('Открыт другой чат');return s};
 const catalog=await checkpointApi('/api/spectrum'),mapping=new Map();
 progress('Пресет');
 for(const p of saved.presets){
  let current=null;if(catalog.items.some(x=>x.id===p.id))current=await checkpointApi('/api/spectrum/'+p.id);
  // Never overwrite an edited preset: restore an independent copy if necessary.
  if(current&&sameValue(current.preset,p.preset)&&current.name===p.name)mapping.set(p.id,p.id);
  else{const copy=await checkpointApi('/api/spectrum',{name:p.name.slice(0,175)+' · checkpoint',preset:p.preset});mapping.set(p.id,copy.id)}
 }
 const remap=x=>x?{...x,preset:mapping.get(x.preset)??x.preset}:x;
 progress('Prompt Engine');
 // Restore an old local preset into today's shared selector without clearing
 // unrelated presets, and attach its virtual rows to the restored copy if any.
 const config=await checkpointApi('/api/spectrum/format');
 const restored=restoreFormat(saved,config,mapping);
 if(!sameValue(restored.texts,config.texts)||!sameValue(restored.positions,config.positions)||!sameValue(restored.states,config.states)){
  await checkpointApi('/api/spectrum/format',restored);
 }
 // Do not turn a story-specific author's note into a global note.
 const legacySelection={preset:saved.local?.preset??null,orderKey:saved.local?.orderKey??'100001'};
 const shared=remap(saved.shared??(before.shared?{...before.shared,...legacySelection}:null));
 if(shared&&!sameValue(shared,before.shared))await checkpointApi('/api/spectrum/shared',{settings:shared});
 const local=remap(saved.local),story=live(),currentLocal=story.spectrum?{...story.spectrum}:null;if(currentLocal)delete currentLocal.summary;
 if(!sameValue(local,currentLocal))await actions.saveSpectrum(story,{...(local??{}),summary:story.spectrum?.summary??''});
 progress('Regex');
 const r=await checkpointApi('/api/regex/global');
 if(!sameValue({enabled:r.enabled,rules:r.rules,native:r.native},{enabled:saved.regex.enabled,rules:saved.regex.rules,native:saved.regex.native}))await checkpointApi('/api/regex/global',{revision:r.revision,enabled:saved.regex.enabled,rules:saved.regex.rules,native:saved.regex.native});
 progress('Chronicle и Summary');
 const c=await checkpointApi('/api/chronicle/settings');
 const a=saved.memory,b=before.memory,mutate=action=>actions.saveMemory(live(),action);
 // Before shared Chronicle existed only a subset was saved. Retain the
 // current provider, consent and automation preferences that were absent.
 const chronicle=saved.chronicle??(c.settings?{...c.settings,recent:a.recent,budget:a.budget,
  recapsPerVolume:a.chronicleConfig?.recapsPerVolume??c.settings.recapsPerVolume,
  volumesPerEpoch:a.chronicleConfig?.volumesPerEpoch??c.settings.volumesPerEpoch,
  stableEnabled:a.stableConfig.enabled,livingEnabled:a.stableConfig.living,awakeningEnabled:a.stableConfig.awakening,
  recallBudget:a.stableConfig.recallBudget,maxRecall:a.stableConfig.maxRecall,
  genesisEnabled:a.evidenceConfig?.genesis??c.settings.genesisEnabled,animaEnabled:a.evidenceConfig?.anima??c.settings.animaEnabled}:null);
 if(chronicle&&!sameValue(c.settings,chronicle))await checkpointApi('/api/chronicle/settings',{revision:c.revision,settings:chronicle});
 if(!chronicle&&a.scope==='local'&&a.chronicleAux&&(!sameValue(a.chronicleAux,b.chronicleAux)||!sameValue(a.chronicleConfig,b.chronicleConfig)||a.scope!==b.scope||a.recent!==b.recent||a.budget!==b.budget)){
  await mutate({type:'chronicle-scope',scope:'local',enabled:a.mode==='chronicle',settings:{...a.chronicleConfig,...a.chronicleAux,recent:a.recent,budget:a.budget,recallBudget:a.stableConfig.recallBudget,maxRecall:a.stableConfig.maxRecall}});
 }else if(a.scope==='shared'&&a.scope!==b.scope)await mutate({type:'chronicle-scope',scope:'shared',enabled:a.mode==='chronicle'});
 if(a.mode!==b.mode||a.recent!==b.recent||a.budget!==b.budget)await mutate({type:'settings',mode:a.mode,recent:a.recent,budget:a.budget});
 if(!chronicle&&a.scope==='legacy'&&!sameValue(a.chronicleConfig,b.chronicleConfig))await mutate({type:'chronicle-config',...a.chronicleConfig});
 if(!sameValue(a.stableConfig,b.stableConfig))await mutate({type:'stable-config',...a.stableConfig});
 if(a.summaryEnabled!==b.summaryEnabled||!sameValue(a.summaryConfig,b.summaryConfig))await mutate({type:'summary-config',enabled:a.summaryEnabled,config:a.summaryConfig});
 if(!sameValue(a.evidenceConfig,b.evidenceConfig))await mutate({type:'evidence-config',...(a.evidenceConfig??{})});
 progress('Настройки браузера и модель');
 restoreBrowser(saved.browser,scope);
}
export function mountSettingsCheckpoint(parent,actions){
 const root=el('details','panel-card settings-checkpoint'),summary=el('summary','checkpoint-summary','✧ Контрольная точка настроек'),body=el('div','checkpoint-body'),status=el('p','panel-note'),bar=el('div','backup-controls');
 const list=el('div','checkpoint-history');
 body.append(el('p','panel-note','Три последних снимка настроек этого чата. Четвёртый заменит самый старый. Сохраняются пресет, встроенные промпты, Regex, модель и настройки памяти. Сообщения, факты и ключи API не меняются.'),bar,status,list);
 root.append(summary,body);root.open=false;parent.append(root);status.setAttribute('role','status');
 const scope=document.querySelector('meta[name="starlight-draft-scope"]')?.content;
 let busy=false,reading=0;
 const key=s=>scope+':'+s.id,storyNow=()=>{const s=actions.currentStory();if(!scope||!s||s.assistant)throw Error('Открой RP-чат');if(document.getElementById('narrative-send')?.disabled)throw Error('Заверши текущую операцию или генерацию');return s};
 const save=button('✧ Сохранить сейчас',()=>void run());
 bar.append(save);
 function sync(){
  const s=actions.currentStory();
  save.disabled=busy||!scope||!s||s.assistant===true;
  for(const b of list.querySelectorAll('button'))b.disabled=save.disabled;
 }
 const stamp=value=>new Date(value.createdAt).toLocaleString('ru-RU');
 function show(record){
  list.replaceChildren();
  const row=(snapshot,index)=>{
   const item=el('div','checkpoint-entry'),label=el('div');
   const title=index<0?'До восстановления':stamp(snapshot);
   label.append(el('strong','',title),el('small','muted',index<0?stamp(snapshot):snapshot.browser?.profile?.name??'Ручной режим'));
   const restore=button('Восстановить',()=>void run(snapshot,index));
   restore.title='Восстановить · '+stamp(snapshot);
   item.append(label,restore);list.append(item);
  };
  checkpointHistory(record).forEach(row);
  if(record?.previous)row(record.previous,-1);
  sync();
 }
 async function refresh(){
  const ticket=++reading;
  try{
   const s=actions.currentStory();if(!s||s.assistant||!scope){status.textContent='Открой RP-чат';return}
   const stored=await checkpointDB(key(s));
   if(ticket!==reading||actions.currentStory()?.id!==s.id)return;
   show(stored);status.textContent=stored?.saved?'':'Снимков пока нет.';
  }catch(e){status.textContent='Хранилище недоступно. '+e.message}finally{sync()}
 }
 async function run(target=null,index=0){
  if(busy)return;busy=true;reading++;sync();let applying=false;
  try{
   await actions.flushIdentityEdits();const s=storyNow(),k=key(s);
   if(!target){
    status.textContent='Сохраняю конфигурацию…';
    const value=await captureCheckpoint(s,scope,actions.currentStory);
    show(await checkpointDB(k,record=>pushCheckpoint(record,value)));
    status.textContent='✧ Сохранено · '+stamp(value);return;
   }
   if(target.story!==s.id||target.scope!==scope||target.schema!==1)throw Error('Снимок недоступен для этой истории.');
   const legacy=target.format?'':' В снимке нет встроенных промптов. Они не будут добавлены.';
   if(!confirm('Восстановить настройки от '+stamp(target)+'?'+legacy+' Общие настройки и тексты могут затронуть другие чаты. Сообщения сохранятся. Страница перезагрузится.'))return;
   status.textContent='Сохраняю настройки до восстановления…';
   const before=await captureCheckpoint(s,scope,actions.currentStory);
   show(await checkpointDB(k,record=>{
    const current=index<0?record?.previous:checkpointHistory(record)[index];
    if(!sameValue(target,current))throw Error('Список изменился в другой вкладке. Открой настройки заново.');
    return {...record,previous:before};
   }));
   applying=true;await applyCheckpoint(target,before,actions,scope,step=>{status.textContent='Восстановление · '+step});
   status.textContent='✧ Настройки восстановлены. Перезагрузка…';location.reload();
  }catch(e){status.textContent=(applying?'Восстановление не завершено. Часть настроек могла измениться. Снимок «До восстановления» сохранён. ':'')+e.message}
  finally{busy=false;sync()}
 }
 sync();root.addEventListener('toggle',()=>{if(root.open&&!busy)void refresh()});
}
