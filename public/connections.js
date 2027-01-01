import {localReadSignal,localReadError,createReadSlot} from './local-read.js';
import {stabilityMark} from './stability-trace.js';
import {createIdentityAutosave,hasPendingIdentityEdits,flushIdentityEdits} from './identity-autosave.js';
import {panelPaint} from './loading.js';
import {profilePromptMode,readGlobalPromptMode,writeGlobalPromptMode} from './prompt-transport.js';
import {generationKey,withGenerationOptions} from './preset-generation.js';
import {geminiSafetySettings,geminiSafetyThresholds,geminiSafetyPolicy} from './gemini-safety.js';
// Non-secret profiles in browser; secrets are write-only through the local server.
const KEY='starlight-connections-v1';
async function credential(op,id,endpoint,key,extra={},{signal}={}){const readOnly=op==='list'||op==='status';const r=await fetch('/api/credentials',{...(readOnly?{signal:localReadSignal(10000,signal)}:{}),method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({op,id,endpoint,key,...extra})});const v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка хранилища ключей');return v}
function sameOrigin(a,b){try{return new URL(a).origin===new URL(b).origin}catch{return false}}
function sameHost(a,b){try{const x=new URL(a),y=new URL(b);return x.hostname===y.hostname&&x.protocol===y.protocol}catch{return false}}
function read(){try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');return {profiles:Array.isArray(v.profiles)?v.profiles.filter(p=>p&&typeof p.id==='string'&&typeof p.endpoint==='string'&&typeof p.model==='string').slice(0,30):[],geminiSafety:geminiSafetyPolicy(v.geminiSafety),showReasoning:v.showReasoning!==false,consoleTrace:v.consoleTrace===true,selected:v.selected??null,lastEdited:v.lastEdited??null,stories:v.stories&&typeof v.stories==='object'?v.stories:{}}}catch{return {profiles:[],geminiSafety:geminiSafetyPolicy(),showReasoning:true,consoleTrace:false,selected:null,lastEdited:null,stories:{}}}}
let state=read();
export function globalPromptPostProcessing(){const p=state.profiles.find(p=>p.id===state.selected),legacy=p?(p.promptPostProcessing??'preset'):undefined;let storage;try{storage=globalThis.localStorage}catch{}return readGlobalPromptMode(storage,legacy)}
// Capture the original active profile before any new profile selection.
globalPromptPostProcessing();
function applyReasoningDisplay(){if(typeof document!=='undefined')document.documentElement.dataset.reasoningDisplay=state.showReasoning===false?'off':'on'}
applyReasoningDisplay();
const catalogKey='starlight-model-catalog-v1';let catalogs=null;
function loadCatalogs(){if(catalogs)return;catalogs={};try{const x=JSON.parse(localStorage.getItem(catalogKey)||'{}');if(x&&typeof x==='object'&&!Array.isArray(x))catalogs=x}catch{}}
function saveCatalogs(){try{while(Object.keys(catalogs).length>12)delete catalogs[Object.keys(catalogs)[0]];localStorage.setItem(catalogKey,JSON.stringify(catalogs))}catch{}}
function catalogScope(value,mode){try{const u=new URL(value);let p=u.pathname.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)$/,'');if(mode==='proxy'||mode==='auto'&&(!p||/\/proxy(?:\/|$)/.test(p)))p=p.replace(/\/proxy(?:\/.*)?$/,'');return JSON.stringify([u.origin+p,mode])}catch{return ''}}
function persist(next=state){try{localStorage.setItem(KEY,JSON.stringify(next))}catch{throw Error('Не удалось записать профиль в хранилище браузера. Настройки не сохранены.')}state=next;applyReasoningDisplay();document.dispatchEvent(new Event('starlight:connections'))}
export function auxiliaryProfiles(){return state.profiles.map(({id,name,model})=>({id,name,model}))}
export function auxiliaryConnection(id){const p=state.profiles.find(x=>x.id===id);return p?{...p,consoleTrace:state.consoleTrace===true,promptPostProcessing:globalPromptPostProcessing(),geminiSafety:geminiSafetyPolicy(state.geminiSafety),profileId:p.id,key:'',media:false,webSearch:false,requestReasoning:false,saveReasoning:false,verbosity:''}:null}
export function selectedConnection(story){const id=state.selected;const p=state.profiles.find(x=>x.id===id);return p?{...p,consoleTrace:state.consoleTrace===true,promptPostProcessing:globalPromptPostProcessing(),inheritPresetSettings:p.inheritPresetSettings??(profilePromptMode(p.promptPostProcessing)==='preset'),geminiSafety:geminiSafetyPolicy(state.geminiSafety),profileId:p.id,key:''}:null}
export function consoleTraceEnabled(){return state.consoleTrace===true}
export function setConsoleTrace(enabled){persist({...state,consoleTrace:enabled===true})}
export function reasoningDisplayEnabled(){return state.showReasoning!==false}
export function setReasoningDisplay(enabled){persist({...state,showReasoning:!!enabled})}
export async function narrativeConnection(story,{signal}={}){
 const profile=selectedConnection(story?.id);if(!profile||story?.assistant)return profile;
 // A suspended local server must not hold the composer forever before a job
 // even exists. Bound both reads (including reading their bodies) together.
 // Never fall back to stale generation options or retry a provider request.
 const deadline=AbortSignal.timeout(8000),requestSignal=signal?AbortSignal.any([signal,deadline]):deadline;
 const read=async path=>{const r=await fetch('/api/spectrum'+path,{signal:requestSignal}),v=await r.json();if(!r.ok)throw Error(v.error??'Не удалось получить настройки пресета');return v};
 try{
  const shared=(await read('/shared')).settings,id=shared?.preset??(shared?null:story?.spectrum?.preset);
  if(!id)return withGenerationOptions(profile,shared?.generationOptions);
  const record=await read('/'+id),options=record.preset?.extensions?.[generationKey];
  if(options==null)return profile;
  return {...withGenerationOptions(profile,options),presetGenerationRevision:{id:record.id,revision:record.revision}};
 }catch(error){if(deadline.aborted&&!signal?.aborted)throw Error('Локальный сервер не отвечает. Проверь Termux или работу сервера и повтори отправку.');throw error}
}
// Resolve on every auxiliary request, never copy or freeze the current RP profile.
export const CURRENT_AUX_PROFILE='@current';
// Background memory needs a real provider stream even when RP displays poems
// or requests a non-streamed reply. The saved RP profile is never modified.
export function chronicleConnection(choice,story){
 const p=choice===CURRENT_AUX_PROFILE?selectedConnection(story):auxiliaryConnection(choice);
 return p?{...p,stream:true,key:'',media:false,webSearch:false,requestReasoning:false,saveReasoning:false,verbosity:''}:null
}
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
function field(host,label,value='',type='text'){const l=el('label',type==='checkbox'?'setting-toggle':'library-field',label),i=el('input');i.type=type;if(type==='checkbox')i.checked=!!value;else i.value=value??'';i.setAttribute('aria-label',label);l.append(i);host.append(l);return i}
function select(host,label,options,value){const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o)}s.value=value??'';l.append(s);host.append(l);return s}
export function mountConnections(parent,story){
 const root=el('section','spectrum-view'),status=el('p','library-status'),body=el('div','connection-body');root.append(status,body);parent.append(root);
 const say=t=>status.textContent=t;
 root.starlightDirty=hasPendingIdentityEdits;root.starlightFlush=flushIdentityEdits;
 const blank=()=>({id:null,name:'Новый профиль',endpoint:'',model:'',stream:true,media:false,usage:false,keyless:false,reasoning:'',discoveryMode:'auto',adaptSystem:false,inheritPresetSettings:true,temperature:'',top_p:'',frequency_penalty:'',presence_penalty:''});
 let cancelPanelReads=()=>{};
 function render(id){
  cancelPanelReads();const keyRead=createReadSlot(),healthRead=createReadSlot();cancelPanelReads=()=>{keyRead.cancel();healthRead.cancel()};
  const finish=panelPaint(body,{reveal:true});body.replaceChildren();const help=el('details','connection-help'),helpTitle=el('summary','','✧ О подключениях');help.append(helpTitle,el('p','panel-note','Профили сохраняются локально. Ключи зашифрованы в локальном пуле. Их можно использовать в нескольких профилях и раскрыть только через отдельную форму с паролем. Sync обновляет каталог и статусы, не отправляя историю и не вызывая генерацию. Новый профиль активируется после сохранения. Для переключения используй «Профиль подключения».'));body.append(help);
  const selected=selectedConnection(story?.id);
  
  const activeLabel=el('p','panel-note');
  function updateActive(){const a=selectedConnection(story?.id);activeLabel.textContent='Активный профиль: '+(a?.name??'ручной режим')+(a&&!a.keyless?' · ключ из профиля':'');}
  updateActive();body.append(activeLabel);
  const post=select(body,'Prompt Post-Processing',[['preset','Как в пресете SillyTavern'],['none','None · исходные роли'],['merge','Объединять соседние сообщения одинаковых ролей'],['semi','Полустрогий · чередующиеся роли'],['strict','Строгий · пользователь первым, затем чередование ролей'],['single','Одно сообщение пользователя']],globalPromptPostProcessing());
  const postStatus=el('p','panel-note','Общий режим для всех подключений, моделей и запросов памяти. При выборе «Как в пресете» RP наследует его формат, вспомогательные запросы без RP-пресета используют None.');body.append(postStatus);
  post.onfocus=()=>{post.value=globalPromptPostProcessing()};
  post.onchange=()=>{try{writeGlobalPromptMode(localStorage,post.value);postStatus.textContent='✧ Общий формат сохранён для всех подключений и памяти.';document.dispatchEvent(new Event('starlight:connections'))}catch{post.value=globalPromptPostProcessing();postStatus.textContent='Не удалось сохранить общий формат. Прежний выбор не изменён.'}};
   const safetyPanel=el('details','connection-help panel-card');safetyPanel.append(el('summary','','Gemini · Safety Settings'),el('p','panel-note','Общие пороги для всех native Gemini-подключений, включая новые модели и вспомогательные запросы. Встроенные ограничения Google остаются активными.'));body.append(safetyPanel);
   const safetyLabels=['Блокировать большинство · низкий уровень и выше','Блокировать часть · средний уровень и выше','Блокировать только высокий уровень','Off'];
   const safetyInputs=geminiSafetySettings(state.geminiSafety).map(({category,threshold})=>[category,select(safetyPanel,category.replace('HARM_CATEGORY_','').replaceAll('_',' '),geminiSafetyThresholds.map((t,i)=>[t,safetyLabels[i]]),threshold)]);
   const safetyStatus=el('p','panel-note');safetyStatus.setAttribute('role','status');
   function saveSafety(policy){try{persist({...state,geminiSafety:geminiSafetyPolicy(policy)});safetyStatus.textContent='Общие настройки Gemini сохранены.';for(const [category,input] of safetyInputs)input.value=state.geminiSafety[category]}catch(e){safetyStatus.textContent=e.message}}
   safetyPanel.append(button('Сохранить настройки Gemini',()=>saveSafety(Object.fromEntries(safetyInputs.map(([category,input])=>[category,input.value])))),button('Сбросить пороги Gemini',()=>saveSafety({})),safetyStatus);
  const pick=select(body,'Профиль подключения',[['','Ручной режим'],...state.profiles.map(p=>[p.id,p.name]),['__new__','＋ Новый профиль']],id??selected?.id??'');
  pick.onchange=async()=>{const next=pick.value;pick.disabled=true;stabilityMark('connection:flush');try{await flushIdentityEdits();stabilityMark('connection:persist');if(next!=='__new__')persist({...state,selected:next||null,lastEdited:next||state.lastEdited});stabilityMark('connection:render');render(next);stabilityMark('connection:done')}catch(e){stabilityMark('connection:error');pick.value=profile.id??(id==='__new__'?'__new__':'');say(e.message)}finally{pick.disabled=false}};
  let profile=state.profiles.find(p=>p.id===pick.value)??blank();const draftId=profile.id??crypto.randomUUID(),card=el('div','panel-card');body.append(card);
  const name=field(card,'Название подключения',profile.name),endpoint=field(card,'Базовый URL API',profile.endpoint),key=field(card,'API ключ','','password');
  const keyStatus=el('p','panel-note credential-status');key.parentElement.after(keyStatus);let stored=false,storedAddress='',retained=false,endpointEditing=false,approvedOrigin='',declinedOrigin='',keyTicket=0,poolBusy=false,poolData={entries:[],attachedId:null,passwordConfigured:false};
  const vault=el('details','connection-help panel-card');vault.append(el('summary','','✧ Пул API-ключей'));keyStatus.after(vault);
  vault.append(el('p','panel-note','Ключи сохраняются независимо от профиля и библиотеки. При редактировании адреса ключ профиля сохраняется. На новом сервере его можно использовать после подтверждения.'));
  const pool=select(vault,'Сохранённый ключ',[['','Выбрать ключ']],'');
  const keyName=field(vault,'Название ключа',''),vaultStatus=el('p','panel-note');
  const password=field(vault,'Пароль раскрытия','','password');password.autocomplete='new-password';
  const revealed=field(vault,'Раскрытый ключ','','password');revealed.readOnly=true;revealed.parentElement.hidden=true;
  let revealTimer;
  function hideSecret(){clearTimeout(revealTimer);revealed.value='';revealed.type='password';revealed.parentElement.hidden=true;password.value=''}
  vault.addEventListener('toggle',()=>{if(!vault.open)hideSecret()});
  const vaultAction=fn=>async()=>{if(poolBusy)return;poolBusy=true;vaultStatus.textContent='Обработка…';try{await fn()}catch(e){vaultStatus.textContent=e.message}finally{poolBusy=false}};
  function paintPool(){
   const prior=pool.value;pool.replaceChildren(el('option','','Выбрать ключ'));pool.firstChild.value='';
   for(const e of poolData.entries){const o=el('option','',e.name+' · '+e.origin);o.value=e.id;pool.append(o)}
   pool.value=poolData.entries.some(e=>e.id===prior)?prior:poolData.attachedId??'';
   setup.hidden=poolData.passwordConfigured;
  }
  const reuseKey=button('Оставить прежний ключ',()=>{
   try{approvedOrigin=new URL(endpoint.value.trim()).origin;declinedOrigin='';endpointEditing=false;changed(true)}catch{keyStatus.textContent='Укажи корректный адрес'}
  });reuseKey.hidden=true;keyStatus.after(reuseKey);
  function keyHint(text){key.placeholder='•••••••• · сохранён';keyStatus.textContent=text}
  async function checkKey(health=true){
   stabilityMark('connection:key-check');const ticket=++keyTicket,address=endpoint.value.trim(),previous=profile.endpoint,controller=keyRead.replace(),readOptions={signal:controller.signal};
   if(!sameOrigin(storedAddress,address)){retained=retained||stored;stored=false}
   reuseKey.hidden=true;
   if(retained||stored)keyHint('Сохранённый ключ остаётся в профиле.');else{key.placeholder='Проверка…';keyStatus.textContent='Проверяю хранилище ключей…'}
   try{
    if(!address||!sameOrigin(address,address)){
     if(!address){const v=await credential('list',draftId,undefined,undefined,{},readOptions);if(ticket!==keyTicket||!key.isConnected||endpoint.value.trim()!==address)return;poolData=v;paintPool()}
     key.placeholder=retained||stored?'•••••••• · сохранён':'Введи API-ключ';keyStatus.textContent=retained||stored?'Сохранённый ключ не изменён. Закончи редактирование адреса.':'Укажи корректный адрес';return
    }
    const v=await credential('list',draftId,address,undefined,{},readOptions);
    if(ticket!==keyTicket||!key.isConnected||endpoint.value.trim()!==address)return;
    let previousSaved=false;
    if(!v.attachedId&&profile.id&&previous&&!sameOrigin(previous,address))previousSaved=(await credential('status',draftId,previous,undefined,{},readOptions)).saved===true;
    if(ticket!==keyTicket||!key.isConnected||endpoint.value.trim()!==address)return;
    poolData=v;stored=!!v.attachedId;storedAddress=stored?address:'';retained=stored||previousSaved;paintPool();
    key.placeholder=retained?'•••••••• · сохранён':'Введи API-ключ';
    keyStatus.textContent=key.value?'Новый ключ ещё не сохранён'+(retained?' · предыдущий ключ сохранён':''):stored?'Ключ сохранён в зашифрованном пуле. Пустое поле оставляет его без изменений.':previousSaved?'Прежний ключ сохранён. Он не сбрасывается при изменении адреса.':'Ключ не сохранён';
    reuseKey.hidden=!(previousSaved&&!stored&&!key.value);
    if(health&&!endpointEditing)void refreshHealth();
   }catch(e){if(ticket===keyTicket&&key.isConnected&&!controller.signal.aborted){e=localReadError(e);key.placeholder=retained||stored?'•••••••• · сохранён':'Введи API-ключ';keyStatus.textContent=retained||stored?'Сохранённый ключ не изменён. '+e.message:'Не удалось проверить ключ: '+e.message}}finally{keyRead.finish(controller);stabilityMark('connection:key-done')}
  }
  async function saveEnteredKey(){
   const secret=key.value,address=endpoint.value.trim();if(!secret)throw Error('Введи API-ключ');
   await credential('set',draftId,address,secret,{name:keyName.value||name.value});
   const confirmed=await credential('status',draftId,address);if(!confirmed.saved)throw Error('Хранилище не подтвердило сохранение ключа');
   if(key.value===secret&&sameOrigin(endpoint.value,address))key.value='';
   await checkKey();vaultStatus.textContent='Ключ сохранён в пуле';
  }
  const saveKey=button('Сохранить ключ в пуле',vaultAction(async()=>{await saveEnteredKey();changed()}));
  const attach=button('Подключить к профилю',vaultAction(async()=>{
   if(!pool.value)throw Error('Выбери сохранённый ключ');await credential('attach',draftId,endpoint.value,undefined,{entryId:pool.value});await checkKey();if(!stored)throw Error('Привязка не подтверждена');vaultStatus.textContent='Ключ подключён';changed();
  }));
  const rename=button('Переименовать ключ',vaultAction(async()=>{if(!pool.value)throw Error('Выбери ключ');await credential('rename',draftId,undefined,undefined,{entryId:pool.value,name:keyName.value});await checkKey();vaultStatus.textContent='Название сохранено'}));
  const setup=button('Задать пароль раскрытия',vaultAction(async()=>{await credential('setup-password',draftId,undefined,undefined,{password:password.value});password.value='';await checkKey();vaultStatus.textContent='Пароль задан'}));
  const reveal=button('Раскрыть ключ на 30 секунд',vaultAction(async()=>{
   if(!pool.value)throw Error('Выбери ключ');const v=await credential('reveal',draftId,undefined,undefined,{entryId:pool.value,password:password.value});hideSecret();if(!vault.open||!root.isConnected)return;revealed.type='text';revealed.value=v.key;revealed.parentElement.hidden=false;revealTimer=setTimeout(hideSecret,30000);vaultStatus.textContent='Ключ раскрыт временно';
  }));
  pool.onchange=()=>{hideSecret();keyName.value=poolData.entries.find(e=>e.id===pool.value)?.name??''};
  vault.append(saveKey,attach,rename,el('p','panel-note','Задай собственный пароль локально. Короткий пароль слабее; для автоматических API-вызовов используется отдельный ключ устройства.'),setup,reveal,button('Скрыть ключ',hideSecret),vaultStatus);
 const discovery=select(card,'Режим адреса',[['auto','Автоматически'],['proxy','Мультипровайдерный прокси'],['direct','Прямой API']],profile.discoveryMode??'auto');
 const model=field(card,'ID модели',profile.model);let selection=profile.selection??null;model.oninput=()=>{selection=null;showSelection()};
  key.autocomplete='off';key.spellcheck=false;endpoint.placeholder='https://proxy.example';model.placeholder='model-id';
  const routeHelp=el('details','connection-help');routeHelp.append(el('summary','','Адрес и маршруты'),el('p','panel-note','Для мультипрокси достаточно корневого адреса. Sync обнаруживает маршруты, выбор модели запоминает её API. Для ручного ID можно оставить точный API Base URL. HTTPS или HTTP на localhost.'));card.append(routeHelp);
  const keyless=field(card,'Сервер без API-ключа',profile.keyless===true,'checkbox');
  const adapt=field(card,'Разрешить преобразование внутренних system-блоков для native API',profile.adaptSystem===true,'checkbox');
 card.append(el('p','panel-note','Gemini и Anthropic не поддерживают произвольные system-роли внутри истории. Без разрешения несовместимый запрос остановится до отправки; с разрешением такие блоки станут явно помеченным user-текстом. При None OpenAI-compatible маршрут сохраняет роли.'));

  card.append(el('p','panel-note','Параметры генерации настраиваются в Prompt Engine · активный пресет.'));
  const saveStatus=el('p','panel-note');
  let saving=false,keyRevision=0;
  function snapshotProfile(){
    const u=new URL(endpoint.value.trim());if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))throw Error('Нужен HTTPS или локальный HTTP');
    if(!name.value.trim()||!model.value.trim())throw Error('Укажи название и ID модели');if(!profile.id&&state.profiles.length>=30)throw Error('До 30 профилей');
    // Keep legacy request values for auxiliary calls and presets not yet migrated.
    const v={...profile,id:draftId,name:name.value.trim().slice(0,160),endpoint:u.toString(),model:model.value.trim().slice(0,200),consoleTrace:false,keyless:keyless.checked,discoveryMode:discovery.value,adaptSystem:adapt.checked};delete v.selection;
    if(selection&&selection.id===v.model)v.selection={id:selection.id,name:selection.name,route:selection.route,label:selection.label,protocol:selection.protocol,base:selection.base,key:selection.key};
    return {v,keyRevision};
  }
  const autosave=createIdentityAutosave({snapshot:snapshotProfile,delay:650,onState:(phase,error)=>{const message=phase==='pending'?'✧ Есть изменения':phase==='saving'?'✧ Сохраняется…':phase==='saved'?(profile.id===state.selected?'Профиль сохранён и активен.':'Профиль сохранён.'):'⚠ Не сохранено: '+error.message;saveStatus.textContent=message;say(message)},write:async({v,keyRevision:revision})=>{
    const secret=revision===keyRevision&&sameOrigin(v.endpoint,endpoint.value)?key.value:'',old=state.profiles.find(p=>p.id===v.id);
    const moved=!!old&&!sameOrigin(old.endpoint,v.endpoint),targetOrigin=new URL(v.endpoint).origin;
    // Do not authorize an incomplete URL while the user is still typing.
    if(moved&&endpointEditing)throw Error('Закончи редактирование адреса. Ключ сохранён.');
    if(secret)await credential('set',v.id,v.endpoint,secret,{name:keyName.value||v.name});
    if(!v.keyless&&!(await credential('status',v.id,v.endpoint)).saved){
     if(!moved||!(await credential('status',v.id,old.endpoint)).saved)throw Error('Ключ не сохранён для этого сервера. Введи его или выбери из пула.');
     if(!sameOrigin(v.endpoint,endpoint.value)||endpointEditing)throw Error('Адрес изменился. Прежний ключ сохранён.');
     if(!sameHost(old.endpoint,v.endpoint)&&approvedOrigin!==targetOrigin){
      if(declinedOrigin===targetOrigin||!confirm('Использовать сохранённый API-ключ для нового сервера '+targetOrigin+'? Прежняя привязка сохранится.')){declinedOrigin=targetOrigin;reuseKey.hidden=false;throw Error('Прежний ключ сохранён. Подтверди его использование для нового адреса или введи другой ключ.');}
      approvedOrigin=targetOrigin;
     }
     await credential('rebind',v.id,v.endpoint,undefined,{fromEndpoint:old.endpoint,consent:true});
    }
    const profiles=[...state.profiles],existing=profiles.findIndex(p=>p.id===v.id);if(existing<0)profiles.push(v);else profiles[existing]=v;
    persist({...state,profiles,selected:old?state.selected:v.id,lastEdited:v.id});
    profile=v;remove.hidden=false;approvedOrigin='';declinedOrigin='';if(secret&&key.value===secret)key.value='';
    for(const dropdown of [pick]){let option=[...dropdown.options].find(o=>o.value===v.id);if(!option){option=el('option','',v.name);option.value=v.id;dropdown.append(option)}option.textContent=v.name;dropdown.value=v.id}
    updateActive();if(secret||!old||old.endpoint!==v.endpoint)await checkKey();
  }});
  function changed(immediate=false){
   if(!name.value.trim()||!endpoint.value.trim()||!model.value.trim()||(!profile.id&&!key.value&&!stored&&!keyless.checked)){saveStatus.textContent='Заполни название, адрес, модель и ключ (или режим без ключа).';return}
   autosave.changed();if(immediate)void autosave.flush().catch(()=>{});
  }
  saveStatus.className='panel-note connection-save-status';saveStatus.setAttribute('role','status');saveStatus.textContent='✧ Автосохранение';card.append(saveStatus);
  loadCatalogs();
  // Model picker is bounded to 60 mounted rows. Pins are scoped by origin and route.
  const picker=el('section','model-picker'),head=el('div','model-picker-head'),title=el('h3','','✧ Models'),count=el('span','model-count','0'),sync=button('↻ Sync',syncCatalog),manual=button('＋ ID',()=>{selection=null;model.value='';showSelection();model.focus()});const pulse=button('◉',()=>void refreshHealth(true));pulse.className='model-pulse';pulse.title='Stellar Pulse · обновить статусы';pulse.setAttribute('aria-label','Обновить статусы моделей');head.append(title,count,pulse,sync,manual);picker.append(head);
  const search=el('input');search.type='search';search.placeholder='Поиск модели…';search.setAttribute('aria-label','Поиск моделей');picker.append(search);
  const filters=el('div','model-filters'),notice=el('p','panel-note'),list=el('div','model-results'),more=button('Показать ещё',()=>{limit+=60;paint()});const pulseNote=el('p','model-health-note');picker.append(filters,notice,pulseNote,list,more);
  const badge=el('p','panel-note model-selection');card.insertBefore(picker,model.parentElement);card.insertBefore(saveStatus,model.parentElement);card.insertBefore(badge,model.parentElement.nextSibling);
  let group='all',limit=60,syncing=false,health=null,healthTicket=0;
  const normalizeRoute=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
  function healthFor(m,index){
   const candidates=index.remote.get(m.id)??[],route=normalizeRoute(m.route),matching=candidates.filter(r=>route&&normalizeRoute(r.provider)===route);
   const remote=matching.length===1?matching[0]:!route&&candidates.length===1&&index.counts.get(m.id)===1?candidates[0]:null;
   const local=index.local.get(JSON.stringify([m.id,m.base,m.protocol]))??null;
   const fresh=local&&Date.now()-Date.parse(local.checked)<300000;
   const state=remote?.state==='bad'||remote?.healthy===false?'bad':remote?.state==='warn'||remote?.lastStatus>=400||fresh&&!local.success?'warn':remote?.healthy===true||fresh&&local.success?'good':'unknown';
   return {remote,local,state};
  }
  async function refreshHealth(force=false){
   if(!root.isConnected||endpointEditing||!endpoint.value||(!stored&&!key.value&&!keyless.checked))return;
   const scope=catalogScope(endpoint.value,discovery.value),ticket=++healthTicket;if(!scope)return;const inputKey=key.value,controller=healthRead.replace();pulse.disabled=true;stabilityMark('connection:health');
   try{const r=await fetch('/api/models/health',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({endpoint:endpoint.value,key:inputKey,profileId:stored?draftId:undefined,keyless:keyless.checked,force:force===true}),signal:localReadSignal(15000,controller.signal)});const v=await r.json();if(ticket!==healthTicket||scope!==catalogScope(endpoint.value,discovery.value)||inputKey!==key.value||!picker.isConnected)return;health=r.ok?v:{status:'unavailable',rows:[],local:[]};paint()}catch(e){if(ticket===healthTicket&&picker.isConnected){health={status:'unavailable',rows:[],local:[]};paint()}}finally{healthRead.finish(controller);stabilityMark('connection:health-done');if(ticket===healthTicket)pulse.disabled=false}
  }
  const entry=()=>catalogs[catalogScope(endpoint.value,discovery.value)]??{models:[],pins:[],errors:[]};
  function routeProtocol(m){return m?.protocol==='gemini'?'Native Gemini':m?.protocol==='anthropic'?'Native Anthropic':'OpenAI-compatible'}
   function showSelection(){

    const protocol=selection?.protocol??'openai';
    let url='';
    try{
     const u=new URL(selection?.base??endpoint.value.trim()),p=u.pathname.replace(/\/+$/,'');
     u.username='';u.password='';u.search='';u.hash='';
     u.pathname=protocol==='gemini'?p+'/models/'+encodeURIComponent(model.value):protocol==='anthropic'?p+'/messages':p.endsWith('/chat/completions')?p:p+'/chat/completions';
     url=u.href;
    }catch{}
    badge.textContent=(selection?'Выбрано: '+selection.name+' · '+selection.label:'Ручной ID')+' · '+routeProtocol(selection)+(url?' · '+url:'')+(protocol==='gemini'?' · метод генерации определяется пресетом':'');
   }
  function invalidate(){healthRead.cancel();health=null;healthTicket++;pulse.disabled=false;selection=null;group='all';limit=60;showSelection();paint()}
  endpoint.addEventListener('input',()=>{endpointEditing=true;approvedOrigin='';declinedOrigin='';invalidate();void checkKey(false)});
  endpoint.addEventListener('blur',()=>{if(endpointEditing){endpointEditing=false;changed(true)}});discovery.onchange=invalidate;
  search.oninput=()=>{limit=60;list.scrollTop=0;paint()};key.addEventListener('input',()=>{healthRead.cancel();health=null;healthTicket++;pulse.disabled=false;paint()});
  function paint(){
   const data=entry(),models=Array.isArray(data.models)?data.models:[],pins=Array.isArray(data.pins)?data.pins:[],pinSet=new Set(pins);
   const index={remote:new Map(),local:new Map(),counts:new Map()},routes=new Map();
   for(const m of models){index.counts.set(m.id,(index.counts.get(m.id)??0)+1);if(!routes.has(m.route))routes.set(m.route,m.label??m.route)}
   for(const r of health?.rows??[]){if(!index.remote.has(r.id))index.remote.set(r.id,[]);index.remote.get(r.id).push(r)}
   for(const r of health?.local??[]){const k=JSON.stringify([r.id,r.base,r.protocol]);if(!index.local.has(k))index.local.set(k,r)}
   count.textContent=String(models.length);filters.replaceChildren();
   const groups=[['all','Все'],['pinned','★ Избранные'],['healthy','Доступные'],...Array.from(routes,([r,label])=>[r||'direct',label])];
   for(const [id,label] of groups){const b=button(label,()=>{group=id;limit=60;list.scrollTop=0;paint()});b.setAttribute('aria-pressed',String(group===id));filters.append(b)}
   const q=search.value.trim().toLowerCase(),visible=models.filter(m=>(group==='all'||group==='pinned'&&pinSet.has(m.key)||group==='healthy'&&healthFor(m,index).state==='good'||group===(m.route||'direct'))&&(!q||[m.name,m.id,m.label,routeProtocol(m)].some(s=>s.toLowerCase().includes(q)))).sort((a,b)=>Number(pinSet.has(b.key))-Number(pinSet.has(a.key))||a.name.localeCompare(b.name));
   const scrollTop=list.scrollTop;list.replaceChildren();let marked=false;
   for(const m of visible.slice(0,limit)){
    if(pinSet.has(m.key)&&!marked){list.append(el('div','model-section-label','★ ИЗБРАННЫЕ'));marked=true}
    const row=el('div','model-row'),choose=button('',()=>{selection=m;model.value=m.id;showSelection();paint();changed(true)}),pin=button(pinSet.has(m.key)?'★':'☆',()=>{const scope=catalogScope(endpoint.value,discovery.value);if(!scope)return;const d=entry(),next=new Set(d.pins??[]);if(next.has(m.key))next.delete(m.key);else next.add(m.key);catalogs[scope]={...d,pins:[...next].slice(0,500)};saveCatalogs();paint()});
    choose.className='model-choice';choose.setAttribute('aria-pressed',String(selection?.key===m.key));choose.append(el('span','model-name',(selection?.key===m.key?'✓  ':'')+m.name));if(m.id!==m.name)choose.append(el('small','model-id',m.id));choose.append(el('span','model-route',m.label+' · '+routeProtocol(m)+(m.stale?' · старый каталог':'')));choose.setAttribute('aria-label','Выбрать '+m.name+' · '+m.label+' · '+routeProtocol(m));pin.className='model-pin';pin.setAttribute('aria-label',(pinSet.has(m.key)?'Открепить ':'Закрепить ')+m.name+' · '+m.label);pin.setAttribute('aria-pressed',String(pinSet.has(m.key)));const h=healthFor(m,index),meta=el('span','model-health-meta'),routeBadge=choose.querySelector('.model-route');routeBadge.replaceWith(meta);meta.append(routeBadge);
    const code=Number.isInteger(h.remote?.lastStatus)?h.remote.lastStatus:null,localCode=Number.isInteger(h.local?.httpStatus)?h.local.httpStatus:null;
    const addCode=(value,source)=>{const t=el('small','model-health-code '+(value>=400?'error':value>=200&&value<300?'ok':''),source+' '+value);t.title=source==='HTTP'?'Последний HTTP-код по данным прокси':'HTTP-код последнего запроса Starlight';meta.append(t)};
    if(code!==null)addCode(code,'HTTP');if(localCode!==null)addCode(localCode,'Local');if(code===null&&localCode===null){if(Number.isInteger(h.remote?.cooldownSeconds)&&h.remote.state==='warn'){const seconds=h.remote.cooldownSeconds;meta.append(el('small','model-health-code cooldown','Cooldown · '+Math.floor(seconds/60)+'м '+seconds%60+'с'))}else{const t=el('small','model-health-code','HTTP —');t.title='Прокси не сообщил HTTP-код модели';meta.append(t)}}
    const details=el('div','model-health-detail');details.hidden=true;const dot=button('',()=>{if(!details.hidden){details.hidden=true;dot.setAttribute('aria-expanded','false');return}for(const other of list.querySelectorAll('.model-health-detail:not([hidden])')){other.hidden=true;other.parentElement.querySelector('.model-health-dot')?.setAttribute('aria-expanded','false')}const f=x=>x?new Date(x).toLocaleString():'—';details.textContent=[m.name,h.remote&&health?.provider==='jewproxy'?'Jewproxy · '+(h.remote.state==='good'?'Доступна по данным прокси':h.remote.state==='bad'?'Недоступна':h.remote.state==='warn'?'Ожидание':'Нет данных')+(h.remote.ready!==null?' · готовых Standard '+h.remote.ready:'')+(h.remote.cooldownSeconds!==null?' · ожидание при проверке '+Math.floor(h.remote.cooldownSeconds/60)+' мин '+h.remote.cooldownSeconds%60+' с':'')+' · проверено '+f(h.remote.checked):h.remote?'Pestcore · '+(h.remote.healthy===true?'Healthy':h.remote.healthy===false?'Unhealthy':'Нет данных')+' · HTTP '+(h.remote.lastStatus??'—')+' · ошибок '+(h.remote.errorCount??'—')+' · успех '+f(h.remote.lastSuccess)+' · ошибка '+f(h.remote.lastError)+' · проверено '+f(h.remote.checked):'Нет подтверждённого статуса прокси',h.local?'Starlight · '+(h.local.success?'успех':'ошибка')+' · HTTP '+(h.local.httpStatus??'—')+' · '+f(h.local.checked):'Нет локальных запросов'].join('\n');details.hidden=false;dot.setAttribute('aria-expanded','true')});dot.className='model-health-dot '+h.state;dot.setAttribute('aria-expanded','false');dot.setAttribute('aria-label','Статус '+m.name);dot.title='Stellar Pulse · '+(h.state==='good'?'Доступна':h.state==='bad'?'Недоступна':h.state==='warn'?'Ожидание / ошибка':'Нет данных');row.append(dot,choose,pin,details);list.append(row);
   }
   if(!visible.length)list.append(el('p','panel-empty',q?'Ничего не найдено.':group==='pinned'?'Закрепи любимые модели звёздочкой.':group==='healthy'?'Нет моделей с подтверждённой доступностью.':models.length?'В этом маршруте нет моделей.':'Нажми Sync, чтобы загрузить каталог.'));list.scrollTop=scrollTop;pulseNote.textContent=health?.status==='ok'?'Stellar Pulse · '+(health.provider==='jewproxy'?'Jewproxy':'Pestcore')+' · '+new Date(health.checked).toLocaleTimeString():health?.status==='unsupported'?'Stellar Pulse · только локальные наблюдения':health?'Stellar Pulse · данные прокси недоступны':'Stellar Pulse · нет данных';more.hidden=visible.length<=limit;notice.textContent=syncing?'Синхронизация каталогов…':data.updatedAt?'Последний Sync: '+new Date(data.updatedAt).toLocaleString()+(data.errors?.length?' · некоторые маршруты недоступны ('+data.errors.length+')':''):'Нажми Sync, чтобы получить модели. Список не содержит придуманных ID.';
  }
  async function syncCatalog(){
   if(syncing)return;const scope=catalogScope(endpoint.value,discovery.value);if(!scope){say('Укажи корректный адрес прокси');return}
   if(!key.value&&!stored&&!keyless.checked){say('Введи API-ключ или включи режим без ключа');return}
   syncing=true;sync.disabled=true;paint();let outcome='error';
   try{
    const response=await fetch('/api/models/sync',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({endpoint:endpoint.value,key:key.value,profileId:stored?draftId:undefined,keyless:keyless.checked,mode:discovery.value}),signal:AbortSignal.timeout(35000)});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Не удалось синхронизировать');
    if(!Array.isArray(result.models))throw Error('Некорректный каталог');outcome='ok';
    const old=catalogs[scope]??{},pins=old.pins??[];
    // Failed refresh must not erase the last successful catalog or favorite routes.
    if(result.models.length){const fresh=new Map(result.models.map(m=>[m.key,m]));for(const m of old.models??[])if(pins.includes(m.key)&&!fresh.has(m.key))fresh.set(m.key,{...m,stale:true});catalogs[scope]={...result,models:[...fresh.values()].slice(0,2500),pins}}
    else catalogs[scope]={...old,errors:result.errors??[],pins,updatedAt:result.updatedAt};
    saveCatalogs();if(root.isConnected){say(result.models.length?'Найдено моделей: '+result.models.length:'Ни один каталог не ответил. Сохранённые модели не удалены.');group='all';limit=60}
   }catch(e){if(e?.name==='TimeoutError')outcome='timeout';if(root.isConnected)say(outcome==='timeout'?'Синхронизация превысила время ожидания. Старый каталог сохранён.':e.message)}finally{syncing=false;sync.disabled=false;if(picker.isConnected){paint();if(outcome==='ok')void refreshHealth(true)}}
  }
  showSelection();paint();if(profile.keyless)void refreshHealth();
  for(const input of [name,endpoint,model])input.addEventListener('input',()=>changed());
  for(const input of [discovery,keyless,adapt])input.addEventListener('change',()=>changed(true));
  key.addEventListener('input',()=>{keyRead.cancel();keyRevision++;keyTicket++;keyStatus.textContent=key.value?'Новый ключ ещё не сохранён':'Проверяю хранилище ключей…';if(!key.value)void checkKey()});
  key.addEventListener('change',()=>changed(true));
  model.addEventListener('change',()=>changed(true));
  const remove=button('',async()=>{
   if(saving||!profile.id)return;
   if(poolBusy){say('Дождись завершения операции с ключом.');return}
   const target=profile.id;
   saving=true;remove.disabled=true;pick.disabled=true;card.inert=true;
   try{
    await autosave.flush();
    if(!remove.isConnected||target!==profile.id)return;
    const active=state.selected===target;
    if(!confirm('Удалить профиль «'+profile.name+'»? '+(active?'Активное подключение сбросится. ':'')+'Ключ останется в пуле.'))return;
    const stories={...state.stories};
    for(const k of Object.keys(stories))if(stories[k]===target)delete stories[k];
    const previous=state;
    persist({...state,profiles:state.profiles.filter(p=>p.id!==target),selected:active?null:state.selected,lastEdited:state.lastEdited===target?null:state.lastEdited,stories});
    // Detach only this ID. A failed localStorage write must leave bindings intact.
    try{await credential('clear',target)}catch(e){persist(previous);throw e}
    hideSecret();keyTicket++;
    if(remove.isConnected){render(state.selected??'');say('Профиль удалён. Ключи в пуле сохранены.')}
   }catch(e){say('Профиль не удалён. '+e.message)}
   finally{saving=false;card.inert=false;remove.disabled=false;pick.disabled=false}
  });
  remove.hidden=!profile.id;remove.title='Удалить профиль';remove.setAttribute('aria-label',remove.title);
  remove.className='icon-button profile-delete';
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d','M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7');
  svg.append(path);remove.append(svg);
  const editRow=el('div','connection-profile-editor'),label=pick.parentElement;
  label.before(editRow);editRow.append(label,remove);
  finish();void checkKey();
 }
 return render();
}
