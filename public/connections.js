import {createIdentityAutosave,hasPendingIdentityEdits,flushIdentityEdits} from './identity-autosave.js';
import {panelPaint} from './loading.js';
import {profilePromptMode} from './prompt-transport.js';
import {providerOptions} from './provider-options.js';
import {geminiSafetySettings,geminiSafetyThresholds,geminiSafetyPolicy} from './gemini-safety.js';
import {gemini4,reasoningLevels,officialGemini4,reasoningBudgetNote,reasoningOffMode} from './reasoning-capabilities.js';
// Non-secret profiles in browser; secrets are write-only through the local server.
const KEY='starlight-connections-v1';
async function credential(op,id,endpoint,key,extra={}){const r=await fetch('/api/credentials',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({op,id,endpoint,key,...extra})});const v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка хранилища ключей');return v}
function sameOrigin(a,b){try{return new URL(a).origin===new URL(b).origin}catch{return false}}
function read(){try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');return {profiles:Array.isArray(v.profiles)?v.profiles.filter(p=>p&&typeof p.id==='string'&&typeof p.endpoint==='string'&&typeof p.model==='string').slice(0,30):[],geminiSafety:geminiSafetyPolicy(v.geminiSafety),showReasoning:v.showReasoning!==false,selected:v.selected??null,lastEdited:v.lastEdited??null,stories:v.stories&&typeof v.stories==='object'?v.stories:{}}}catch{return {profiles:[],geminiSafety:geminiSafetyPolicy(),showReasoning:true,selected:null,lastEdited:null,stories:{}}}}
let state=read();
function applyReasoningDisplay(){if(typeof document!=='undefined')document.documentElement.dataset.reasoningDisplay=state.showReasoning===false?'off':'on'}
applyReasoningDisplay();
const catalogKey='starlight-model-catalog-v1';let catalogs={};try{const x=JSON.parse(localStorage.getItem(catalogKey)||'{}');if(x&&typeof x==='object'&&!Array.isArray(x))catalogs=x}catch{}
function saveCatalogs(){try{while(Object.keys(catalogs).length>12)delete catalogs[Object.keys(catalogs)[0]];localStorage.setItem(catalogKey,JSON.stringify(catalogs))}catch{}}
function catalogScope(value,mode){try{const u=new URL(value);let p=u.pathname.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)$/,'');if(mode==='proxy'||mode==='auto'&&(!p||/\/proxy(?:\/|$)/.test(p)))p=p.replace(/\/proxy(?:\/.*)?$/,'');return JSON.stringify([u.origin+p,mode])}catch{return ''}}
function persist(next=state){try{localStorage.setItem(KEY,JSON.stringify(next))}catch{throw Error('Не удалось записать профиль в хранилище браузера. Настройки не сохранены.')}state=next;applyReasoningDisplay();document.dispatchEvent(new Event('starlight:connections'))}
export function auxiliaryProfiles(){return state.profiles.map(({id,name,model})=>({id,name,model}))}
export function auxiliaryConnection(id){const p=state.profiles.find(x=>x.id===id);return p?{...p,geminiSafety:geminiSafetyPolicy(state.geminiSafety),profileId:p.id,key:'',media:false,webSearch:false,requestReasoning:false,saveReasoning:false,verbosity:''}:null}
export function selectedConnection(story){const id=state.selected;const p=state.profiles.find(x=>x.id===id);return p?{...p,promptPostProcessing:profilePromptMode(p.promptPostProcessing),inheritPresetSettings:p.inheritPresetSettings??(profilePromptMode(p.promptPostProcessing)==='preset'),geminiSafety:geminiSafetyPolicy(state.geminiSafety),profileId:p.id,key:''}:null}
// Resolve on every auxiliary request, never copy or freeze the current RP profile.
export const CURRENT_AUX_PROFILE='@current';
export function chronicleConnection(choice,story){if(choice!==CURRENT_AUX_PROFILE)return auxiliaryConnection(choice);const p=selectedConnection(story);return p?{...p,key:'',media:false,webSearch:false,requestReasoning:false,saveReasoning:false,verbosity:''}:null}
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
function field(host,label,value='',type='text'){const l=el('label',type==='checkbox'?'setting-toggle':'library-field',label),i=el('input');i.type=type;if(type==='checkbox')i.checked=!!value;else i.value=value??'';i.setAttribute('aria-label',label);l.append(i);host.append(l);return i}
function select(host,label,options,value){const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o)}s.value=value??'';l.append(s);host.append(l);return s}
export function mountConnections(parent,story){
 const root=el('section','spectrum-view'),status=el('p','library-status'),body=el('div','connection-body');root.append(status,body);parent.append(root);
 const say=t=>status.textContent=t;
 root.starlightDirty=hasPendingIdentityEdits;root.starlightFlush=flushIdentityEdits;
 const blank=()=>({id:null,name:'Новый профиль',endpoint:'',model:'',stream:true,media:false,usage:false,keyless:false,reasoning:'',discoveryMode:'auto',adaptSystem:false,promptPostProcessing:'preset',inheritPresetSettings:true,temperature:'',top_p:'',frequency_penalty:'',presence_penalty:''});
 function render(id){
  const finish=panelPaint(body,{reveal:true});body.replaceChildren();const help=el('details','connection-help'),helpTitle=el('summary','','✧ О подключениях');help.append(helpTitle,el('p','panel-note','Профили сохраняются локально. Ключи зашифрованы в локальном пуле. Их можно использовать в нескольких профилях и раскрыть только через отдельную форму с паролем. Sync обновляет каталог и статусы, не отправляя историю и не вызывая генерацию. Первый профиль активируется автоматически.'));body.append(help);
  const selected=selectedConnection(story?.id);
  
  const global=select(body,'Общий профиль',[['','Ручной режим'],...state.profiles.map(p=>[p.id,p.name])],state.selected??'');
  const activeLabel=el('p','panel-note');
  function updateActive(){const a=selectedConnection(story?.id);activeLabel.textContent='Активный профиль: '+(a?.name??'ручной режим')+(a&&!a.keyless?' · ключ из профиля':'');}
  global.onchange=async()=>{const id=global.value;global.disabled=true;pick.disabled=true;try{await flushIdentityEdits();persist({...state,selected:id||null,lastEdited:id||state.lastEdited});render(id||'')}catch(e){global.value=state.selected??'';say(e.message)}finally{global.disabled=false;pick.disabled=false}};
  updateActive();body.append(activeLabel);
  const literaryStatus=el('p','panel-note'),literary=button('✧ Literary Benchmark · текущий профиль',async()=>{
   const p=selectedConnection(story?.id);
   if(!p){say('Выбери сохранённый профиль подключения.');return}
   if(!confirm('Запустить до 20 платных запросов через '+p.name+' ('+p.model+')? High · 48k max output. Истории не изменяются.'))return;
   literary.disabled=true;stopLiterary.hidden=false;const controller=new AbortController();stopLiterary.onclick=()=>controller.abort();
   literaryStatus.textContent='Подготовка испытания…';
   try{
    const response=await fetch('/api/observatory/literary-benchmark',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({confirmLiterary:true,connection:{...p,key:''}}),signal:controller.signal});
    if(!response.ok)throw Error((await response.json()).error||'Испытание недоступно');
    if(!response.body)throw Error('Нет потока результатов');
    const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',done=false;
    try{for(;;){const part=await reader.read();if(part.done)break;pending+=decoder.decode(part.value,{stream:true});let i;while((i=pending.indexOf('\n'))>=0){const line=pending.slice(0,i);pending=pending.slice(i+1);if(!line.trim())continue;const v=JSON.parse(line);if(v.type==='progress')literaryStatus.textContent='Literary Benchmark · '+v.attempted+'/'+v.total+' · '+v.label;else if(v.type==='done'){done=true;literaryStatus.textContent='Готово · '+v.attempted+' запросов · '+(v.downloads?.reportPath?'Downloads: '+v.downloads.reportPath.split('/').at(-1)+(v.downloads.reviewPath?' + review.json':''):v.dir);}else if(v.type==='error')throw Error(v.message);}}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
    if(!done)throw Error('Поток завершился без подтверждения. Проверь локальный отчёт.');
   }catch(e){literaryStatus.textContent=controller.signal.aborted?'Остановлено. Частичный отчёт сохранён; повторов нет.':e.message;}
   finally{literary.disabled=false;stopLiterary.hidden=true;}
  });
  const stopLiterary=button('Остановить испытание',()=>{});stopLiterary.hidden=true;
  literaryStatus.setAttribute('role','status');const diagnostics=el('details','panel-card connection-diagnostics');diagnostics.append(el('summary','','Диагностика и испытания'),literary,stopLiterary,literaryStatus);
   const safetyPanel=el('details','connection-help panel-card');safetyPanel.append(el('summary','','Gemini · Safety Settings'),el('p','panel-note','Общие пороги для всех native Gemini-подключений, включая новые модели и вспомогательные запросы. Встроенные ограничения Google остаются активными.'));body.append(safetyPanel);
   const safetyLabels=['Block most · Low and above','Block some · Medium and above','Block few · High only','Off'];
   const safetyInputs=geminiSafetySettings(state.geminiSafety).map(({category,threshold})=>[category,select(safetyPanel,category.replace('HARM_CATEGORY_','').replaceAll('_',' '),geminiSafetyThresholds.map((t,i)=>[t,safetyLabels[i]]),threshold)]);
   const safetyStatus=el('p','panel-note');safetyStatus.setAttribute('role','status');
   function saveSafety(policy){try{persist({...state,geminiSafety:geminiSafetyPolicy(policy)});safetyStatus.textContent='Общие настройки Gemini сохранены.';for(const [category,input] of safetyInputs)input.value=state.geminiSafety[category]}catch(e){safetyStatus.textContent=e.message}}
   safetyPanel.append(button('Сохранить настройки Gemini',()=>saveSafety(Object.fromEntries(safetyInputs.map(([category,input])=>[category,input.value])))),button('Сбросить пороги Gemini',()=>saveSafety({})),safetyStatus);
  const pick=select(body,'Редактировать профиль',[['','＋ Новый профиль'],...state.profiles.map(p=>[p.id,p.name])],id??selected?.id??'');
  pick.onchange=async()=>{const id=pick.value;pick.disabled=true;global.disabled=true;try{await flushIdentityEdits();if(id)persist({...state,selected:id,lastEdited:id});render(id)}catch(e){pick.value=profile.id??'';say(e.message)}finally{pick.disabled=false;global.disabled=false}};
  let profile=state.profiles.find(p=>p.id===pick.value)??blank();const draftId=profile.id??crypto.randomUUID(),card=el('div','panel-card');body.append(card);
  const name=field(card,'Название подключения',profile.name),endpoint=field(card,'API Base URL',profile.endpoint),key=field(card,'API ключ','','password');
  const keyStatus=el('p','panel-note credential-status');key.parentElement.after(keyStatus);let stored=false,keyTicket=0,poolBusy=false,poolData={entries:[],attachedId:null,passwordConfigured:false};
  const vault=el('details','connection-help panel-card');vault.append(el('summary','','✧ Пул API-ключей'));keyStatus.after(vault);
  vault.append(el('p','panel-note','Ключи сохраняются независимо от профиля и библиотеки. Привязка разрешена только к исходному серверу.'));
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
  async function checkKey(){
   const ticket=++keyTicket,address=endpoint.value.trim();stored=false;key.placeholder='Проверка…';keyStatus.textContent='Проверяю хранилище ключей…';
   try{
    const v=await credential('list',draftId,address||undefined);
    if(ticket!==keyTicket||!key.isConnected||endpoint.value.trim()!==address)return;
    poolData=v;stored=!!v.attachedId;paintPool();key.placeholder=stored?'•••••••• · сохранён':'Введи API-ключ';
    keyStatus.textContent=key.value?'Новый ключ ещё не сохранён'+(stored?' · предыдущий ключ сохранён':''):stored?'Ключ сохранён в зашифрованном пуле. Пустое поле оставляет его без изменений.':'Ключ не сохранён';
    void refreshHealth();
   }catch(e){if(ticket===keyTicket&&key.isConnected){key.placeholder='Введи API-ключ';keyStatus.textContent='Не удалось проверить ключ: '+e.message}}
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
 const post=select(card,'Prompt Post-Processing',[['preset','Как в пресете SillyTavern'],['none','None · исходные роли'],['merge','Merge consecutive roles'],['semi','Semi-strict · alternating roles'],['strict','Strict · user first, alternating roles'],['single','Single user message']],profilePromptMode(profile.promptPostProcessing));
 card.append(el('p','panel-note','Режим задаёт формат сообщений. Модель задаёт профиль подключения.'));
 const inherit=field(card,'Наследовать параметры RP-пресета',profile.inheritPresetSettings??(profilePromptMode(profile.promptPostProcessing)==='preset'),'checkbox');
 card.append(el('p','panel-note','На OpenAI-совместимом маршруте наследуются незаполненные поля сэмплирования. Явные значения профиля имеют приоритет. Контекст и лимит ответа всегда задаются в Промпте.'));
 const stream=field(card,'Потоковая генерация',profile.stream!==false,'checkbox'),usage=field(card,'Запрашивать usage в SSE',profile.usage===true,'checkbox'),media=field(card,'Разрешить inline media',profile.media===true,'checkbox');
  const probabilities=field(card,'Запрашивать logprobs · топ-5 токенов (OpenAI API)',profile.requestTokenProbabilities===true,'checkbox');
  probabilities.title='Как в SillyTavern при включённых вероятностях токенов. Требует поддержки logprobs и top_logprobs у провайдера.';
  const consoleTrace=field(diagnostics,'Console Trace · промпт и ответ',profile.consoleTrace===true,'checkbox');
  consoleTrace.title='Выводит приватный текст запроса и ответа в терминал сервера. Ключ и изображения скрываются. Выключи после диагностики.';consoleTrace.parentElement.title=consoleTrace.title;
  const reasoning=select(card,'Reasoning effort',[['','Auto · Provider Default'],['off','Off'],['low','Low'],['medium','Medium'],['high','High'],['xhigh','XHigh']],profile.reasoning||'');
  const reasoningNote=el('p','panel-note reasoning-note');reasoning.parentElement.after(reasoningNote);
  const imageQuality=select(card,'Inline Image Quality',[['','Auto · Provider Default'],['low','Low'],['medium','Medium'],['high','High']],profile.imageQuality??'');
  const requestReasoning=field(card,'Request Gemini Thought Summary',profile.requestReasoning===true,'checkbox');
  requestReasoning.parentElement.classList.add('gemini-thought-toggle');
  const saveReasoning=field(card,'Save reasoning · сохранять в истории',profile.saveReasoning!==false,'checkbox');
  const showReasoning=field(card,'Oracle’s Reverie · показывать во всех чатах',state.showReasoning!==false,'checkbox');
  showReasoning.onchange=()=>{try{persist({...state,showReasoning:showReasoning.checked})}catch(e){showReasoning.checked=state.showReasoning!==false;say(e.message)}};
  card.append(el('p','panel-note','Save reasoning OFF отбрасывает новые отдельные блоки рассуждений, не меняя старые сообщения. Это не отключает мышление и не гарантирует экономию токенов провайдера. Oracle’s Reverie — только отображение.'));
  const verbosity=select(card,'Verbosity',[['','Auto · Provider Default'],['low','Low'],['medium','Medium'],['high','High']],profile.verbosity??'');
  const webSearch=field(card,'Web Search · Auto',profile.webSearch===true,'checkbox'),optionNote=el('p','panel-note');card.append(optionNote);
  const geminiGeneration=el('details','connection-help');geminiGeneration.append(el('summary','','Gemini · Generation Parameters'),el('p','panel-note','Дополнительные параметры native Gemini. Пустые поля используют настройки провайдера; не все модели поддерживают Top K.'));card.append(geminiGeneration);
  const topK=field(geminiGeneration,'Top K',profile.top_k??'','number'),seed=field(geminiGeneration,'Seed',profile.seed??'','number');topK.min='1';topK.max='2147483647';topK.step='1';seed.min='0';seed.max='2147483647';seed.step='1';
  const stopsLabel=el('label','library-field','Stop Sequences · по одной на строку (до 5)'),stops=el('textarea');stops.rows=3;stops.value=Array.isArray(profile.stopSequences)?profile.stopSequences.join('\n'):'';stops.setAttribute('aria-label','Stop Sequences');stopsLabel.append(stops);geminiGeneration.append(stopsLabel);
  function updateOptions(protocol){
   probabilities.parentElement.hidden=protocol!=='openai';
   geminiGeneration.hidden=protocol!=='gemini';topK.disabled=protocol!=='gemini'||officialGemini4(model.value,selection?.base??endpoint.value)||/gemini-3\.[678]-flash|gemini-3\.5-flash-lite/i.test(model.value);seed.disabled=stops.disabled=protocol!=='gemini';
   const caps=providerOptions(model.value,protocol),old=imageQuality.value;
   imageQuality.replaceChildren();for(const [v,t] of [['','Auto · Provider Default'],...caps.imageQuality.map(x=>[x,x[0].toUpperCase()+x.slice(1)])]){const o=el('option','',t);o.value=v;imageQuality.append(o)}imageQuality.value=caps.imageQuality.includes(old)?old:'';
   imageQuality.disabled=!caps.imageQuality.length;requestReasoning.parentElement.hidden=!caps.thoughtSummary;requestReasoning.disabled=!caps.thoughtSummary||reasoning.value==='off';if(requestReasoning.disabled)requestReasoning.checked=false;
   verbosity.disabled=!caps.verbosity;if(verbosity.disabled)verbosity.value='';
   webSearch.disabled=!caps.webSearch;if(webSearch.disabled)webSearch.checked=false;
   optionNote.textContent='Дополнительные поля только для поддерживаемых маршрутов. Gemini Thought Summary запрашивает резюме мышления; отображение Oracle’s Reverie отдельно. '+(caps.webSearch?'Поиск Claude по необходимости (до 3 раз на ответ); может стоить дополнительно и передавать поисковые фразы вовне. Промпт не гарантирует конфиденциальность.':'Auto Search пока только native Claude; Google и OpenAI Responses требуют отдельной реализации.');
  }
  const numbers={};for(const [k,l] of [['temperature','Temperature'],['top_p','Top P'],['frequency_penalty','Frequency penalty'],['presence_penalty','Presence penalty']]){numbers[k]=field(card,l,profile[k]??'','number');numbers[k].step='0.05'}
  const samplerHints=()=>{for(const field of Object.values(numbers))field.placeholder=inherit.checked?'Из пресета на OpenAI-совместимом маршруте':'По умолчанию провайдера'};
  inherit.onchange=samplerHints;samplerHints();
  function updateReasoning(){
   const protocol=selection?.protocol??'openai',g=gemini4(model.value),off=reasoningOffMode(model.value,protocol,selection?.base??endpoint.value),levels=[...(off?['off']:[]),...reasoningLevels(model.value,protocol)],old=reasoning.value,official=officialGemini4(model.value,selection?.base??endpoint.value);
   reasoning.replaceChildren();for(const [v,t] of [['','Auto · Provider Default'+(g?' (Google: '+g.defaultLevel+')':'')],...levels.map(x=>[x,x==='off'?'Off · Disable thinking':x==='xhigh'?'XHigh · Extended Thinking':x[0].toUpperCase()+x.slice(1)])]){const o=el('option','',t);o.value=v;reasoning.append(o)}
   reasoning.value=levels.includes(old)?old:'';
   const fallback=old&&!levels.includes(old)?'Предыдущий уровень недоступен для этой модели/маршрута; выбран Auto. ':'';
   reasoningNote.textContent=fallback+[!off?'Off недоступен или не подтверждён для этой модели/маршрута. Auto оставляет мышление провайдеру.':'',g&&!official?'Уровни по документации Google; прокси может иметь другие ограничения.':'',reasoningBudgetNote(model.value,reasoning.value),official?'Temperature и Top P не отправляются на официальный Gemini 4.':''].filter(Boolean).join(' ');
   for(const k of ['temperature','top_p'])numbers[k].disabled=official;updateOptions(protocol);
  }
  reasoning.onchange=updateReasoning;
  const saveStatus=el('p','panel-note');
  let saving=false,keyRevision=0;
  function snapshotProfile(){
    const u=new URL(endpoint.value.trim());if(u.username||u.password||u.search||u.hash||!(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))throw Error('Нужен HTTPS или локальный HTTP');
    if(!name.value.trim()||!model.value.trim())throw Error('Укажи название и ID модели');if(!profile.id&&state.profiles.length>=30)throw Error('До 30 профилей');
    const v={id:draftId,name:name.value.trim().slice(0,160),endpoint:u.toString(),model:model.value.trim().slice(0,200),stream:stream.checked,consoleTrace:consoleTrace.checked,usage:usage.checked,requestTokenProbabilities:probabilities.checked,keyless:keyless.checked,media:media.checked,reasoning:reasoning.value,imageQuality:imageQuality.value,requestReasoning:requestReasoning.checked,saveReasoning:saveReasoning.checked,verbosity:verbosity.value,webSearch:webSearch.checked,discoveryMode:discovery.value,adaptSystem:adapt.checked,promptPostProcessing:post.value,inheritPresetSettings:inherit.checked};
    if(selection&&selection.id===v.model)v.selection={id:selection.id,name:selection.name,route:selection.route,label:selection.label,protocol:selection.protocol,base:selection.base,key:selection.key};
    if(selection?.protocol==='gemini'){for(const [k,i,min] of [['top_k',topK,1],['seed',seed,0]]){if(i.disabled||i.value==='')continue;const n=Number(i.value);if(!Number.isSafeInteger(n)||n<min||n>2147483647)throw Error('Некорректное значение '+k);v[k]=n}const seq=stops.value.split(/\r?\n/).filter(s=>s.length);if(seq.length>5||seq.some(s=>s.length>256))throw Error('До 5 Stop Sequences по 256 символов');if(seq.length)v.stopSequences=seq;}
    for(const [k,i] of Object.entries(numbers)){if(i.value==='')continue;const n=Number(i.value),bounds=k==='temperature'?[0,2]:k==='top_p'?[0,1]:[-2,2];if(!Number.isFinite(n)||n<bounds[0]||n>bounds[1])throw Error('Некорректное значение '+k);v[k]=n}
    return {v,keyRevision};
  }
  const autosave=createIdentityAutosave({snapshot:snapshotProfile,delay:650,onState:(phase,error)=>{const message=phase==='pending'?'✧ Есть изменения':phase==='saving'?'✧ Сохраняется…':phase==='saved'?'Профиль сохранён и активен.':'⚠ Не сохранено: '+error.message;saveStatus.textContent=message;say(message)},write:async({v,keyRevision:revision})=>{
    const secret=revision===keyRevision&&sameOrigin(v.endpoint,endpoint.value)?key.value:'',old=state.profiles.find(p=>p.id===v.id);
    if(secret)await credential('set',v.id,v.endpoint,secret,{name:keyName.value||v.name});
    if(!v.keyless&&!(await credential('status',v.id,v.endpoint)).saved)throw Error('Ключ не сохранён для этого сервера. Введи его или выбери из пула.');
    const profiles=[...state.profiles],existing=profiles.findIndex(p=>p.id===v.id);if(existing<0)profiles.push(v);else profiles[existing]=v;
    persist({...state,profiles,selected:v.id,lastEdited:v.id});
    profile=v;if(secret&&key.value===secret)key.value='';
    for(const dropdown of [global,pick]){let option=[...dropdown.options].find(o=>o.value===v.id);if(!option){option=el('option','',v.name);option.value=v.id;dropdown.append(option)}option.textContent=v.name;dropdown.value=v.id}
    updateActive();if(secret||!old||!sameOrigin(old.endpoint,v.endpoint))await checkKey();
  }});
  function changed(immediate=false){
   if(!name.value.trim()||!endpoint.value.trim()||!model.value.trim()||(!profile.id&&!key.value&&!stored&&!keyless.checked)){saveStatus.textContent='Заполни название, адрес, модель и ключ (или режим без ключа).';return}
   autosave.changed();if(immediate)void autosave.flush().catch(()=>{});
  }
  saveStatus.className='panel-note connection-save-status';saveStatus.setAttribute('role','status');saveStatus.textContent='✧ Автосохранение';card.append(saveStatus);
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
   if(!root.isConnected||!endpoint.value||(!stored&&!key.value&&!keyless.checked))return;
   const scope=catalogScope(endpoint.value,discovery.value),ticket=++healthTicket;if(!scope)return;const inputKey=key.value;pulse.disabled=true;
   try{const r=await fetch('/api/models/health',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({endpoint:endpoint.value,key:inputKey,profileId:stored?draftId:undefined,keyless:keyless.checked,force:force===true})});const v=await r.json();if(ticket!==healthTicket||scope!==catalogScope(endpoint.value,discovery.value)||inputKey!==key.value||!picker.isConnected)return;health=r.ok?v:{status:'unavailable',rows:[],local:[]};paint()}catch{if(ticket===healthTicket&&picker.isConnected){health={status:'unavailable',rows:[],local:[]};paint()}}finally{if(ticket===healthTicket)pulse.disabled=false}
  }
  const entry=()=>catalogs[catalogScope(endpoint.value,discovery.value)]??{models:[],pins:[],errors:[]};
  function routeProtocol(m){return m?.protocol==='gemini'?'Native Gemini':m?.protocol==='anthropic'?'Native Anthropic':'OpenAI-compatible'}
   function showSelection(){
    updateReasoning();
    const protocol=selection?.protocol??'openai';
    let url='';
    try{
     const u=new URL(selection?.base??endpoint.value.trim()),p=u.pathname.replace(/\/+$/,'');
     u.username='';u.password='';u.search='';u.hash='';
     u.pathname=protocol==='gemini'?p+'/models/'+encodeURIComponent(model.value)+':'+(stream.checked?'streamGenerateContent':'generateContent'):protocol==='anthropic'?p+'/messages':p.endsWith('/chat/completions')?p:p+'/chat/completions';
     if(protocol==='gemini'&&stream.checked)u.searchParams.set('alt','sse');
     url=u.href;
    }catch{}
    badge.textContent=(selection?'Выбрано: '+selection.name+' · '+selection.label:'Ручной ID')+' · '+routeProtocol(selection)+(url?' · '+url:'');
   }
   stream.addEventListener('change',showSelection);
  function invalidate(){health=null;healthTicket++;pulse.disabled=false;selection=null;group='all';limit=60;showSelection();paint()}
  endpoint.addEventListener('input',()=>{invalidate();checkKey()});discovery.onchange=invalidate;
  search.oninput=()=>{limit=60;list.scrollTop=0;paint()};key.addEventListener('input',()=>{health=null;healthTicket++;pulse.disabled=false;paint()});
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
   syncing=true;sync.disabled=true;paint();
   try{
    const response=await fetch('/api/models/sync',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({endpoint:endpoint.value,key:key.value,profileId:stored?draftId:undefined,keyless:keyless.checked,mode:discovery.value})});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Sync failed');
    if(!Array.isArray(result.models))throw Error('Некорректный каталог');
    const old=catalogs[scope]??{},pins=old.pins??[];
    // Failed refresh must not erase the last successful catalog or favorite routes.
    if(result.models.length){const fresh=new Map(result.models.map(m=>[m.key,m]));for(const m of old.models??[])if(pins.includes(m.key)&&!fresh.has(m.key))fresh.set(m.key,{...m,stale:true});catalogs[scope]={...result,models:[...fresh.values()].slice(0,2500),pins}}
    else catalogs[scope]={...old,errors:result.errors??[],pins,updatedAt:result.updatedAt};
    saveCatalogs();if(root.isConnected){say(result.models.length?'Найдено моделей: '+result.models.length:'Ни один каталог не ответил. Сохранённые модели не удалены.');group='all';limit=60}
   }catch(e){if(root.isConnected)say(e.message)}finally{syncing=false;sync.disabled=false;if(picker.isConnected){paint();void refreshHealth(true)}}
  }
  showSelection();paint();if(profile.keyless)void refreshHealth();
  for(const input of [name,endpoint,model,topK,seed,stops,...Object.values(numbers)])input.addEventListener('input',()=>changed());
  for(const input of [discovery,keyless,adapt,post,inherit,stream,usage,probabilities,media,consoleTrace,reasoning,imageQuality,requestReasoning,saveReasoning,verbosity,webSearch])input.addEventListener('change',()=>changed(true));
  key.addEventListener('input',()=>{keyRevision++;keyTicket++;keyStatus.textContent=key.value?'Новый ключ ещё не сохранён':'Проверяю хранилище ключей…';if(!key.value)void checkKey()});
  key.addEventListener('change',()=>changed(true));
  model.addEventListener('change',()=>changed(true));
  if(profile.id){const remove=button('Удалить профиль',async()=>{if(saving||autosave.dirty||!confirm('Удалить профиль «'+profile.name+'» ? Ключ останется в зашифрованном пуле.'))return;saving=true;remove.disabled=true;try{await credential('clear',profile.id);const stories={...state.stories};for(const k of Object.keys(stories))if(stories[k]===profile.id)stories[k]=null;persist({...state,profiles:state.profiles.filter(p=>p.id!==profile.id),selected:state.selected===profile.id?null:state.selected,lastEdited:state.lastEdited===profile.id?null:state.lastEdited,stories});render('');say('Профиль удалён')}catch(e){say(e.message)}finally{saving=false;remove.disabled=false}});const danger=el('div','connection-delete-actions');danger.append(remove);card.append(danger)}
  body.append(diagnostics);finish();return checkKey();
 }
 return render();
}
