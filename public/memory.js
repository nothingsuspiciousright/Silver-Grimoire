import {panelPaint} from './loading.js';
import {mountNpcProfiles} from './npc-profiles.js';
import {epochProtectionFor,epochProtectionVersion} from './epoch-protection.js';
import {memoryExtractionPlans,extractionGroup,backgroundChronicleAllowed,createMemoryLive,memoryOperationStatus,memoryProgressText,memoryCheckpointAction,automaticAuditOffer,readyCheckpointRecovery,auditShortcutState,recoveryShortcutState,auditAwaitingConsent,holdAuditConsent,releaseAuditConsent,automaticAttemptSeen,claimAutomaticAttempt,nextAutomaticEvidence,readEvidenceResult,recoverMemorySnapshot,mountMemoryPages,whenMemoryOpen,mountRemoteMemoryPages,sortQuarantineNewest,captureMemoryView,restoreMemoryView} from './memory-live.js';
import {currentStory,saveMemory,adoptMemoryRevision,refreshMemoryStory} from './narrative.js';
import {mountLinguisticInstall} from './linguistic-install.js';
import {observePreview} from './observatory.js';
import {browserAstralIndex} from './astral-index.js';
import {auxiliaryProfiles,auxiliaryConnection,chronicleConnection,CURRENT_AUX_PROFILE,selectedConnection} from './connections.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
function field(host,label,value='',type='text'){const l=el('label',type==='checkbox'?'setting-toggle':'library-field',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='checkbox')i.checked=!!value;else i.value=value;i.setAttribute('aria-label',label);if(type==='textarea')i.rows=6;l.append(i);host.append(l);return i}
function select(host,label,options,value){const l=el('label','library-field',label),i=el('select');i.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;i.append(o)}i.value=value;l.append(i);host.append(l);return i}
function button(host,label,fn){const b=el('button','',label);b.type='button';b.onclick=fn;host.append(b);return b}
function section(host,title){const c=el('section','panel-card');c.append(el('h3','',title));host.append(c);return c}
function details(host,title,key){const d=el('details','panel-card');if(key)d.dataset.memoryViewKey=key;d.append(el('summary','',title));host.append(d);return d}
function note(host,t){host.append(el('p','panel-note',t))}
const recapReasons={
 'recap-notes':'Повреждён или смещён блок пометок перед рекапом',
 'recap-envelope':'Незакрытый, повторный или не последний блок <en>',
 'recap-quantity':'Расходится количество предметов · используется оригинал',
 'recap-detail':'Расходится время, дата, сумма или номер комнаты · используется оригинал',
 'echo-format':'ECHO вне установленного формата',
 'echo-json':'Ошибка JSON в ECHO',
 'echo-fields':'Некорректные поля ECHO',
 'echo-source':'Нет доступной предыдущей реплики игрока',
 'echo-fragment':'ECHO · восстановлена непрерывная часть реплики',
 'echo-world-restricted':'ECHO · в сцене есть тайна World Pulse, цитата оставлена закрытой до аудита',
 'psyche-player':'Psyche · записи о персонаже игрока пропущены',
 'psyche-snapshot':'Lacuna · описание текущей сцены пропущено',
 'psyche-speech':'Psyche · в прямой речи найдено возможное совпадение с мыслью',
 'echo-mismatch':'Цитата не совпадает с оригиналом',
 'echo-spaces-restored':'Пробелы в цитате восстановлены по оригиналу',
 'echo-limit':'Больше двух ECHO в ответе',
 'echo-duplicate':'Повтор ECHO',
 'echo-restricted':'Конфликт hidden и knows · только закрытый кандидат',
 'psyche-owner-conflict':'Psyche · неясно, кому принадлежит мысль',
 'psyche-plain':'Psyche · не удалось однозначно разобрать пометку',
 'psyche-recovered':'Psyche · распознано в свободном тексте',
 'invalid-owner-or-audience':'Не указан владелец или круг осведомлённых',
 'malformed-lacuna-thread':'Ошибка идентификатора Lacuna',
 'malformed-psyche-arc':'Ошибка линии изменений Psyche',
 'malformed-psyche-annotation':'Ошибка формата Psyche'
};
function lazyNote(host,t){let loaded=false;const render=()=>{if(!loaded&&host.open){loaded=true;note(host,t);host.removeEventListener('toggle',render)}};host.addEventListener('toggle',render);render()}
function download(data,filename='starlight-memory.json'){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
let sharedSettingsQueue=Promise.resolve();
// The last verified readiness belongs to the running app, not to an
// individual Chronicle panel. Probe again when explicitly requested or
// while a model is loading; no recurring inference after readiness settles.
let awakeningSnapshot=null,awakeningFlight=null,awakeningEpoch=0,awakeningSetting=null;
function invalidateAwakeningView(){awakeningEpoch++;awakeningSnapshot=null;awakeningFlight=null}
function readAwakeningView(force=false){
 if(awakeningFlight)return awakeningFlight;
 if(!force&&awakeningSnapshot)return Promise.resolve(awakeningSnapshot);
 const epoch=awakeningEpoch,task=fetch('/api/awakening/status'+(force?'?refresh=1':''),{headers:{'X-Starlight-Import':'1'},signal:AbortSignal.timeout(5000)}).then(async r=>{if(!r.ok)throw Error('status');const value=await r.json();if(epoch===awakeningEpoch)awakeningSnapshot=value;return value}).finally(()=>{if(awakeningFlight===task)awakeningFlight=null});
 awakeningFlight=task;return task;
}
const offeredEvidence=new Set();
const offeredMemoryJobs=new Set();
const offeredRecoveryJobs=new Set();
const chronicleViewKey='starlight-chronicle-advanced-default';
function advancedDefault(){try{return localStorage.getItem(chronicleViewKey)!=='0'}catch{return true}}

const completeJob=j=>j?.edited!==true&&j?.status==='ready'&&!!j.text?.trim()&&['stop','STOP','end_turn','stop_sequence','done'].includes(j.finish);
export function mountMemory(parent,mode,{background=false,onSettled=()=>{},onStatus=()=>{}}={}){
 const root=el('div','memory-view'+(mode==='memory'?' chronicle-native':'')),status=el('p','library-status'),body=el('div','memory-body');root.append(status,body);parent.append(root);
 let story=currentStory(),busy=false,seq=0,streamController=null,chronicleRun=null,stopPending=false,disposed=false,flushChronicleSettings=null,closeChronicleSettings=null,chronicleFields=[],nextAutomatic=null,autoTimer=null,liveRun=false;
 const live=mode==='memory'?createMemoryLive():null;
 // A declined epoch consent is local to this panel visit, not a session-wide veto.
 const epochEntryOffers=new Set();
 let serverAuditHeld=false;
 const needsAuditConsent=()=>serverAuditHeld||!!story&&auditAwaitingConsent(localStorage,story.id);
 let simpleView=!background&&mode==='memory'&&!advancedDefault(),simpleChain=null,simpleStep=null,simpleButton=null,simpleInfo=null,simpleModeControls=null,simpleStopNode=null,simpleTimer=null,advancedNodes=[];
 function syncSimple(){
  if(!simpleButton?.isConnected)return;
  simpleButton.disabled=!!(busy||remoteStatus?.busy||simpleChain||!simpleStep);
  simpleButton.textContent=simpleChain?'✧ Обновляю память…':'✧ Обновить память';
  simpleButton.setAttribute('aria-busy',String(!!simpleChain||busy));
  if(simpleModeControls)for(const n of simpleModeControls)n.disabled=!!(simpleChain||busy);if(simpleStopNode?.isConnected){simpleStopNode.hidden=!simpleChain&&!remoteStatus?.runId;simpleStopNode.disabled=stopPending||!!remoteStatus?.stopping||!simpleChain&&!remoteStatus?.runId}
 }
 function endSimple(message){
  clearTimeout(simpleTimer);simpleTimer=null;simpleChain=null;
  if(message&&same()){storedStatus=message;status.textContent=message}
  syncOverview();syncSimple();
 }
 function applyChronicleView(){
  root.dataset.chronicleView=simpleView?'simple':'advanced';
  for(const n of advancedNodes)n.hidden=simpleView;
  if(simpleInfo)simpleInfo.hidden=!simpleView;
 }
 function scheduleSimple(){
  if(!simpleChain||busy||simpleTimer!==null||!same())return;
  if(outcome?.state==='error'||outcome?.state==='stopped')return endSimple(outcome.text);
  if(remoteStatus?.busy)return endSimple('Операция выполняется на сервере. Дождись завершения.');
  if(!simpleStep)return endSimple(storedStatus||'✓ Память готова.');
  const {key,button:target,label}=simpleStep;
  if(simpleChain.seen.has(key)||simpleChain.seen.size>=6)return endSimple('Часть работы сохранена. Следующий запрос требует отдельного нажатия.'+(storedStatus?' '+storedStatus:''));
  if(!target?.isConnected||target.disabled)return endSimple('Следующий этап недоступен. Проверь состояние в продвинутом режиме.');
  simpleTimer=setTimeout(()=>{simpleTimer=null;if(!simpleChain||busy||!same()||simpleStep?.button!==target)return;
   simpleChain.seen.add(key);storedStatus='✧ '+label;syncOverview();target.click();
   if(!busy)scheduleSimple();
  },0);
 }
 let reviewing=false,feedbackTimer;
 function decisionStatus(text){
  status.textContent=text;status.classList.add('quarantine-result');
  clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>status.classList.remove('quarantine-result'),4500);
 }
 function revealStatus(immediate=false){
  if(!background&&overviewNode?.isConnected)overviewNode.scrollIntoView({block:'start',behavior:immediate||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 function syncManualButtons(){
  for(const b of root.querySelectorAll('[data-memory-manual]'))b.disabled=busy||!!remoteStatus?.busy;
 }
 let operation=null,outcome=null,overviewNode=null,storedStatus='',remoteStatus=null,remoteTimer=null,automaticClick=false,quickAuditButton=null,quickAuditPending=0,quickAuditQuarantined=0,quickAuditBlocked=false,quickAuditRecovery=null,auditCompleted=false;
 function syncAuditShortcut(){if(!quickAuditButton?.isConnected)return;const options={busy:busy||remoteStatus?.busy,blocked:quickAuditBlocked,completed:auditCompleted,awaitingConsent:needsAuditConsent()};const v=quickAuditRecovery?recoveryShortcutState(quickAuditPending,{...options,resume:quickAuditRecovery==='resume',quarantined:quickAuditQuarantined}):auditShortcutState(quickAuditPending,options);quickAuditButton.textContent=v.label;quickAuditButton.disabled=v.disabled;quickAuditButton.setAttribute('aria-busy',String(v.running))}
 function syncOverview(){syncManualButtons();syncAuditShortcut();syncSimple();if(!overviewNode?.isConnected)return;const v=memoryOperationStatus({operation,busy,remote:remoteStatus,stored:storedStatus,outcome});if(background)onStatus(v.text);overviewNode.hidden=!v.text;overviewNode.textContent=v.text;overviewNode.dataset.state=v.state;overviewNode.setAttribute('aria-busy',String(v.state==='running'))}
 function operationText(text){if(operation){operation.text=text;syncOverview()}}
 function remotePoll(){clearTimeout(remoteTimer);remoteTimer=null;if(remoteStatus?.busy&&!busy&&same())remoteTimer=setTimeout(()=>{remoteTimer=null;if(!busy&&same())run(()=>load(true))()},2000)}
 if(!story||story.assistant){note(body,'Открой рабочую RP-историю. Для Assistant сюжетная память не используется.');return}
 const same=()=>!disposed&&root.isConnected&&currentStory()?.id===story.id;
 let awakeningStatus=awakeningSnapshot,awakeningStatusNode=null,awakeningRefreshButton=null,awakeningTimer=null,awakeningPending=false;
 const readinessLabels={ready:'готов',loading:'загрузка',unavailable:'недоступен',timeout:'не отвечает',incompatible:'ошибка модели',disabled:'отключён',checking:'проверка…',unknown:'нет данных'};
 function drawAwakeningStatus(){if(awakeningStatusNode?.isConnected){const v=awakeningStatus??{e5:'checking',bge:'checking'};awakeningStatusNode.textContent='E5 · '+(readinessLabels[v.e5]??readinessLabels.unknown)+'   /   BGE · '+(readinessLabels[v.bge]??readinessLabels.unknown);if(v.checkedAt)awakeningStatusNode.title='Последняя проверка: '+new Date(v.checkedAt).toLocaleTimeString();if(awakeningRefreshButton)awakeningRefreshButton.disabled=awakeningPending;}}
 function pollIfLoading(){if(['loading','checking'].includes(awakeningStatus?.e5)||['loading','checking'].includes(awakeningStatus?.bge))awakeningTimer=setTimeout(()=>void refreshAwakeningStatus(true),8000)}
 async function refreshAwakeningStatus(force=false){
  clearTimeout(awakeningTimer);awakeningTimer=null;
  if(background||!same()||!awakeningStatusNode?.isConnected||awakeningPending)return;
  awakeningPending=true;drawAwakeningStatus();const epoch=awakeningEpoch;
  try{const value=await readAwakeningView(force);if(epoch===awakeningEpoch)awakeningStatus=value;}
  catch{if(epoch===awakeningEpoch)awakeningStatus={e5:'unknown',bge:'unknown'};}
  finally{awakeningPending=false;if(same()&&awakeningStatusNode?.isConnected){drawAwakeningStatus();if(epoch!==awakeningEpoch)void refreshAwakeningStatus(true);else pollIfLoading()}}
 }
 function showAwakeningStatus(host,setting){
  if(background)return;
  if(awakeningSetting!==null&&awakeningSetting!==setting){invalidateAwakeningView();awakeningStatus=null;}
  awakeningSetting=setting;awakeningStatus=awakeningSnapshot??awakeningStatus;
  awakeningStatusNode=el('p','panel-note awakening-readiness');awakeningStatusNode.setAttribute('role','status');awakeningStatusNode.setAttribute('aria-live','polite');host.append(awakeningStatusNode);
  awakeningRefreshButton=button(host,'Проверить модели',()=>void refreshAwakeningStatus(true));drawAwakeningStatus();
  if(!awakeningPending&&!awakeningTimer){if(!awakeningStatus)void refreshAwakeningStatus();else pollIfLoading()}
 }
 const dialog=parent.closest('dialog'),observer=new MutationObserver(()=>{if(!root.isConnected||dialog&&!dialog.open){closeChronicleSettings?.();disposed=true;seq++;clearTimeout(remoteTimer);clearTimeout(autoTimer);clearTimeout(simpleTimer);clearTimeout(awakeningTimer);if(!chronicleRun)streamController?.abort();live?.dispose();observer.disconnect()}});observer.observe(parent,{childList:true});if(dialog)observer.observe(dialog,{attributes:true,attributeFilter:['open']});
 async function reviseVolume(op,draftId,extra={}){
  const expected={...story};
  const r=await fetch('/api/chronicle',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({op,story:expected.id,revision:expected.revision,draftId,...extra})});
  const v=await r.json();if(!r.ok)throw Error(v.error||'Не удалось изменить черновик');
  if(same())story=await adoptMemoryRevision(expected,v.revision);
 }
 async function load(recover=false,localOnly=false){
  if(recover&&same())story=currentStory();
  const n=++seq,headers={'X-Starlight-Import':'1'},expected={...story};if(mode==='memory')await sharedSettingsQueue.catch(()=>{});
  const read=async()=>{const r=await fetch('/api/stories/'+expected.id+'/memory'+(mode==='memory'?'?view=review':''),{headers});if(!r.ok)throw Error('Память · HTTP '+r.status);const data=await r.json();
   let jobState=null;if(mode==='memory'){try{const j=await fetch('/api/chronicle?story='+expected.id+(!background?'&live=1':''),{headers});if(!j.ok)throw Error('Контрольная точка · HTTP '+j.status);jobState=await j.json()}catch(e){jobState={error:e.message}}}return {data,jobState}};
  const snapshot=recover===true?await recoverMemorySnapshot(expected,{read,current:()=>same()&&n===seq?currentStory():null,refresh:refreshMemoryStory}):await read();
  if(!same()||n!==seq)return;if(snapshot.story)story=snapshot.story;
  const {data,jobState}=snapshot;if(data.revision!==story.revision||jobState?.revision!==undefined&&jobState.revision!==story.revision){remoteStatus=null;storedStatus='История изменилась. Открой панель заново для проверки сохранения.';throw Error(storedStatus)};
  if(mode==='memory'&&data.resizePending&&!jobState?.error&&!jobState?.busy&&!jobState?.evidence?.busy&&!jobState?.job&&!background&&localOnly!=='resized'){
   await reviseVolume('resize-draft',data.memory.draft?.id??null,{settingsRevision:data.chronicleSettings.revision});
   if(same())return load(false,'resized');
   return;
  }
  const view=background?null:captureMemoryView(body),finish=panelPaint(body);paint(data,jobState,localOnly);finish();if(view)restoreMemoryView(body,view);return data
 }
 // The next stage is scheduled only after the previous run releases its lock.
 function scheduleAutomatic(){
  if(simpleView||simpleChain)return;
  if(busy||remoteStatus?.busy||outcome?.state==='error'||outcome?.state==='stopped'||!nextAutomatic||autoTimer!==null||!same())return;
  autoTimer=setTimeout(()=>{
   autoTimer=null;if(busy||remoteStatus?.busy||outcome?.state==='error'||outcome?.state==='stopped'||!same()||!nextAutomatic){if(background&&same()&&!busy)onSettled(outcome);return}
   const next=nextAutomatic;nextAutomatic=null;
   if(!next.button.isConnected||next.button.disabled||next.seen.has(next.key)){if(background)onSettled(outcome);return}
   next.seen.add(next.key);automaticClick=true;try{next.button.click()}finally{automaticClick=false}
  },0);
 }
 function syncStopButtons(){
  const remote=remoteStatus?.runId;
  for(const b of root.querySelectorAll('[data-memory-stop]')){b.hidden=!streamController&&!remote;b.disabled=stopPending||!!operation?.stopping||!!remoteStatus?.stopping||!!streamController?.signal.aborted;}
 }
 async function requestStop(){
  const target=chronicleRun??(remoteStatus?.runId?{story:story.id,id:remoteStatus.runId}:null);
  if(!target){if(operation){operation.stopping=true;syncOverview()}streamController?.abort();syncStopButtons();return}
  if(stopPending)return;stopPending=true;syncStopButtons();
  try{
   const r=await fetch('/api/chronicle',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},signal:AbortSignal.timeout(5000),body:JSON.stringify({op:'stop',story:target.story,runId:target.id})});
   if(!r.ok)throw Error('Не удалось подтвердить остановку');
   if(operation){operation.stopping=true;syncOverview()}
   if(remoteStatus?.runId===target.id)remoteStatus.stopping=true;
   if(!busy&&same())remotePoll();
  }catch{if(same())status.textContent='Не удалось подтвердить остановку. Попробуй ещё раз.'}
  finally{stopPending=false;syncStopButtons()}
 }
 function stopButton(host,label){const b=button(host,label,()=>void requestStop());b.dataset.memoryStop='true';b.hidden=!streamController&&!remoteStatus?.runId;b.disabled=stopPending||!!operation?.stopping||!!remoteStatus?.stopping||!!streamController?.signal.aborted;return b}
 function setStream(controller){streamController=controller;if(controller){operation={text:'подготовка запроса',stopping:false};outcome=null;syncOverview()}syncStopButtons()}
 const run=(fn,{singleAudit=false,localRecaps=false,reportError}={})=>async()=>{if(busy||!same()||singleAudit&&remoteStatus?.busy)return;const automated=automaticClick;if(singleAudit){clearTimeout(autoTimer);autoTimer=null;nextAutomatic=null}busy=true;liveRun=false;operation=null;syncOverview();const fields=chronicleFields,previous=fields.map(i=>i.disabled);try{const pendingSettings=flushChronicleSettings?.(!localRecaps);for(const i of fields)i.disabled=true;await pendingSettings;if(!same())return;await fn(automated);if(liveRun&&same())live?.finish(status.textContent||'Ответ получен · итог в карточке памяти')}catch(e){if(same()){const stopped=e.name==='AbortError'||operation?.stopping;status.textContent=stopped?'Запрос остановлен · проверь сохранённое состояние':e.message;reportError?.(status.textContent);outcome={state:stopped?'stopped':'error',text:stopped?'Запрос остановлен':'Ошибка запроса: '+e.message};if(liveRun)live?.finish(status.textContent);if(operation){try{await load(true)}catch{storedStatus='Сохранение не подтверждено. Открой память заново для проверки.'}}}}finally{liveRun=false;operation=null;fields.forEach((i,k)=>i.disabled=previous[k]);busy=false;syncStopButtons();syncOverview();remotePoll();if(simpleChain){nextAutomatic=null;scheduleSimple()}else if(singleAudit){nextAutomatic=null}else scheduleAutomatic();if(background&&autoTimer===null&&(!nextAutomatic||outcome?.state==='error'||outcome?.state==='stopped'||remoteStatus?.busy))onSettled(outcome)}};
 const action=a=>run(async()=>{story=await saveMemory(story,a);if(!same())return;await load();status.textContent='✧ Сохранено'});
 async function evidenceRequest(payload){
  liveRun=true;operationText(memoryProgressText(payload.auditOnly?'audit':'candidates','preparing'));live?.begin(payload.auditOnly?'audit':'candidates','',false,payload.connection?.model);
  const owned=payload.auditOnly===true?{story:payload.story,id:crypto.randomUUID().replaceAll('-','')}:null;
  if(owned)chronicleRun=owned;
  try{
  const r=await fetch('/api/evidence/extract',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},signal:streamController.signal,body:JSON.stringify({...payload,progress:true,...(owned?{runId:owned.id}:{})})});
  if(!r.ok||!r.headers.get('content-type')?.includes('application/x-ndjson')){const v=await r.json();if(!r.ok)throw Error(v.error||'Не удалось получить доказательства');operationText('ответ получен · обновление сохранённой памяти');if(v.auditStatus==='deferred')outcome={state:'error',text:'Извлечение сохранено, аудит отложен: '+(v.auditError??'ошибка')};return v}
  let batchInfo='';
  const result=await readEvidenceResult(r.body.getReader(),e=>{
   if(e.type==='progress'&&same()){const key=e.stage==='audit'?'audit':'candidates',stage=e.stage==='audit'?'✧ Astral Auditor':'✧ Genesis / Anima';live?.stage(key,e.state,e.characters??0);status.textContent=stage+' · '+({preparing:'подготовка источников',waiting:'ожидание ответа модели',receiving:e.characters>0?'получено '+e.characters+' символов':'ожидание первого символа',saving:'проверка и сохранение'}[e.state]??e.state)+(key==='audit'?batchInfo:'');operationText(memoryProgressText(key,e.state,e.characters??0)+(key==='audit'?batchInfo:''))}
   if(e.type==='metrics'&&same())live?.metric(e.stage==='audit'?'audit':'candidates',e.metrics);
   if(e.type==='text'&&same()&&typeof e.text==='string')live?.text(e.stage==='audit'?'audit':'candidates',e.text);
   if(e.type==='audit-batch'&&same()){const fit=Number.isFinite(e.estimated)&&Number.isFinite(e.inputLimit)?' · вход ≈'+e.estimated+' / '+e.inputLimit+'t · '+(e.method??'оценка')+(e.notSent?' · остальное следующим пакетом':''):'';batchInfo=' · '+e.sent+' из '+e.pending+' кандидатов'+fit;operationText('аудит'+batchInfo);status.textContent='✧ Astral Auditor'+batchInfo}
   if(e.type==='range'&&same()&&e.to<e.requestedTo)status.textContent='✧ Извлечение #'+e.from+'–'+e.to+' · остальное следующим пакетом';
  });
  operationText('ответ получен · обновление сохранённой памяти');if(result.auditStatus==='deferred')outcome={state:'error',text:'Извлечение сохранено, аудит отложен: '+(result.auditError??'ошибка')};return result;
  }finally{if(owned&&chronicleRun===owned)chronicleRun=null}
 }
 function auxiliary(host,draft,t,kind){
  const aux=details(host,'✧ Вспомогательная модель');
  const prefKey='starlight-memory-aux:'+story.id+':'+kind;let pref={};try{pref=JSON.parse(localStorage.getItem(prefKey)||'{}')||{}}catch{}
  const profile=select(aux,'Отдельный профиль',[['','Выбери профиль'],...auxiliaryProfiles().map(p=>[p.id,p.name+' · '+p.model])],pref.profile||'');
  const context=field(aux,'Контекст вспомогательной модели',pref.context??100000,'number'),maxOutput=field(aux,'Макс. output',pref.maxOutput??8192,'number'),prompt=field(aux,'Дополнительный промпт',pref.prompt||'','textarea');
  note(aux,'Только выбранный исходный диапазон, без RP-пресета и медиа. Запрос может расходовать квоту; результат останется в редакторе до явного сохранения и применения.');
  
  button(aux,'Сгенерировать черновик',run(async()=>{
   const connection=auxiliaryConnection(profile.value);if(!connection)throw Error('Выбери отдельный профиль');
   if(t.value!==draft.text&&!confirm('Заменить несохранённый текст результатом генерации?'))return;
   if(!confirm('Отправить выбранный диапазон вспомогательной модели?'))return;
   const expected={...story};const options={profile:profile.value,context:Number(context.value),maxOutput:Number(maxOutput.value),prompt:prompt.value};
   try{localStorage.setItem(prefKey,JSON.stringify(options))}catch{}
   setStream(new AbortController());const controller=streamController;status.textContent='✧ Генерация черновика…';
   try{const r=await fetch('/api/memory/generate',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},signal:controller.signal,body:JSON.stringify({story:expected.id,revision:expected.revision,kind,draftId:draft.id,connection,context:options.context,maxOutput:options.maxOutput,prompt:options.prompt})});const v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка вспомогательной генерации');
    if(!same()||currentStory()?.revision!==expected.revision||!t.isConnected)return;
    if(v.draftId!==draft.id||v.revision!==expected.revision)throw Error('Источник изменился');
    t.value=v.text;status.textContent='✧ Результат в редакторе · '+v.model+' · сначала сохрани черновик';
   }finally{if(streamController===controller)setStream(null)}
  }));
  stopButton(aux,'Остановить');
 }
 function chronicleProfile(host,saved=null){
  const prefKey='starlight-memory-aux:'+story.id+':chronicle';let pref={};try{pref=JSON.parse(localStorage.getItem(prefKey)||'{}')||{}}catch{}
  if(saved)pref=saved;
  const options=[['','Выбери профиль'],[CURRENT_AUX_PROFILE,'Использовать текущие настройки'],...auxiliaryProfiles().map(p=>[p.id,p.name+' · '+p.model])];if(pref.profile&&!options.some(([id])=>id===pref.profile))options.push([pref.profile,'Профиль отсутствует · выбери сохранённое подключение']);
  const profile=select(host,'Вспомогательный API-профиль',options,pref.profile||'');
  const activeNote=el('p','panel-note');host.append(activeNote);
  function updateActive(){const p=selectedConnection(story.id);activeNote.hidden=profile.value!==CURRENT_AUX_PROFILE;activeNote.textContent=p?'Текущее RP-подключение · '+p.name+' · '+p.model:'Нет активного RP-подключения · выбери подключение перед генерацией'}
  profile.addEventListener('change',updateActive);updateActive();
  const maxOutput=field(host,'Максимум токенов ответа',pref.maxOutput??8192,'number');maxOutput.min=256;maxOutput.max=32000;
  const advanced=details(host,'Расширенные настройки API'),context=field(advanced,'Лимит контекста',pref.context??100000,'number'),prompt=field(advanced,'Дополнительный промпт',pref.prompt||'','textarea');context.min=4096;context.max=200000;
  const effortOptions=[['low','Низкий'],['medium','Средний'],['high','Высокий'],['xhigh','Очень высокий (если поддерживается)'],['auto','Авто'],['inherit','Как в API-профиле']];
  const effortFields=Object.fromEntries(Object.entries({chronicle:['Рассуждения · том','medium'],epoch:['Рассуждения · эпоха','medium'],extraction:['Рассуждения · кандидаты','low'],audit:['Рассуждения · аудит','low']}).map(([key,[label,defaultValue]])=>[key,select(advanced,label,effortOptions,pref.memoryReasoning?.[key]??defaultValue)]));
  const memoryReasoning=()=>Object.fromEntries(Object.entries(effortFields).map(([key,node])=>[key,node.value]));
  note(advanced,'Хроника использует потоковую передачу независимо от настроек RP. Уровни рассуждений памяти не меняют RP-профиль. Неподдерживаемый уровень отправляется как Auto; провайдер может игнорировать requested effort.');
  const collect=()=>({profile:profile.value,context:Number(context.value),maxOutput:Number(maxOutput.value),prompt:prompt.value,memoryReasoning:memoryReasoning()});
  const savePrefs=()=>{if(!saved)localStorage.setItem(prefKey,JSON.stringify(collect()))};
  return {profile,context,maxOutput,prompt,savePrefs,collect,effortFields,memoryReasoning};
 }
 function chronicleGenerator(host,draft,t,jobState,shared=null,kind='chronicle',automation=null){
  const aux=details(host,kind==='epoch'?'✧ Epoch Distillation · API / Continue':'✧ Вспомогательная модель · потоковый черновик');let job=jobState?.job??null;aux.open=!!job;
  if(jobState?.error){note(aux,jobState.error);button(aux,'Проверить снова',run(load));return}
  const {profile,context,maxOutput,prompt,savePrefs,memoryReasoning}=shared??chronicleProfile(aux);
  note(aux,'Можно закрыть Хронику: запрос продолжится на сервере. Только явная остановка отменяет генерацию. Независимый запрос без RP-пресета и медиа. При потоковой передаче контрольная точка сохраняется примерно каждые 12 секунд поступления текста. Продолжение использует тот же источник и промпт, провайдера можно сменить. Активный архив не меняется.');
  const result=field(aux,'Результат генерации',job?.text??'','textarea'),meta=el('p','panel-note');aux.append(meta);
  const local=()=>!t||t.value===draft.text;
  async function jobAction(op,extra={}){if(!job)throw Error('Нет сохранённой генерации');const r=await fetch('/api/chronicle',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({op,story:story.id,revision:story.revision,jobId:job.id,...extra})});const v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка Chronicle');return v}
  function show(v){job=v;result.value=v?.text??'';meta.textContent=v?'#'+v.from+'–'+v.to+' · '+(v.orphan?'⚠ Источники или черновик изменились. Текст сохранён отдельно · ': '')+(v.finish??v.status)+' · '+v.text.length+' символов'+(v.evidenceCount?' · Genesis/Anima '+v.evidenceCount:'')+(v.evidenceWarning?' · '+v.evidenceWarning:''): 'Готово к отдельному запросу';result.readOnly=!!streamController;}
  const generate=op=>run(async automated=>{
   if(!local())throw Error('Сначала сохрани правки локального черновика');
   if(!draft||job?.orphan)throw Error('Исходный черновик недоступен');
   const connection=chronicleConnection(profile.value,story.id);if(!connection)throw Error(profile.value===CURRENT_AUX_PROFILE?'Нет активного API-подключения истории. Выбери подключение.':'Выбери отдельный профиль');
   if(op==='resume'&&job&&result.value!==job.text){const r=await jobAction('edit',{text:result.value});job=r.job}
   if(!simpleChain&&((automation?.ask()??true)||kind==='epoch'&&op==='resume'&&automated)&&!confirm((kind==='epoch'&&op==='resume'?'Продолжить сжатие эпохи':'Сжать '+(kind==='epoch'?'эпоху':'том'))+' через API модели '+connection.model+'? Запрос расходует квоту.'))return;
   savePrefs();const expected={...story};liveRun=true;live?.begin(kind,op==='resume'?job?.text??'':'',true,connection.model);if(op==='resume'&&job?.text)live?.text(kind,job.text);setStream(new AbortController());const runId=crypto.randomUUID().replaceAll('-','');chronicleRun={story:expected.id,id:runId};result.readOnly=true;stop.hidden=false;status.textContent=kind==='epoch'?'✧ Генерация эпохи…':'✧ Генерация тома…';operationText(memoryProgressText(kind,'preparing'));
   try{
    const r=await fetch('/api/chronicle',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},signal:streamController.signal,body:JSON.stringify({op,kind,story:expected.id,revision:expected.revision,draftId:draft.id,jobId:job?.id,connection,context:Number(context.value),maxOutput:Number(maxOutput.value),prompt:prompt.value,memoryReasoning:memoryReasoning(),includeEvidence:kind==='chronicle'&&!!automation?.includeEvidence?.(),runId,finalize:!!automation,autoApply:!!automation?.apply(kind)&&!draft?.protectedEpoch})});
    if(!r.ok){const v=await r.json();throw Error(v.error||'Ошибка Chronicle')}
    const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='',error=null,saved=false,committed=null,deferred=null;
    try{for(;;){const {value,done}=await reader.read();buffer+=done?decoder.decode():decoder.decode(value,{stream:true});let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);if(!line)continue;const e=JSON.parse(line);
     if(e.type==='committed'){committed=e;continue}
     if(e.type==='deferred'){deferred=e.message;continue}
     if(e.type==='saved')saved=true;
     if(e.type==='error')error=e.message;
     if(!same()||currentStory()?.revision!==expected.revision)continue;
     if(e.type==='job'||e.type==='saved'){show(e.job);if(e.type==='job'){live?.stage(kind,'waiting');operationText(memoryProgressText(kind,'waiting'));if(e.job.text)live?.text(kind,e.job.text)}if(e.type==='saved'){saved=true;operationText('ответ получен · проверка результата');if(!completeJob(e.job))live?.text(kind,e.job.text??'')}}else if(e.type==='metrics'){live?.metric(kind,e.metrics)}else if(e.type==='text'){result.value=e.text;live?.text(kind,e.text);meta.textContent='✧ Получено '+e.text.length+' символов';operationText(memoryProgressText(e.text.includes('<<<STARLIGHT_EVIDENCE_JSON>>>')?'candidates':kind,'receiving',e.text.length))}else if(e.type==='error')error=e.message;
    }if(done)break}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
    if(error)throw Error(error);
    if(!saved)throw Error('Поток закрыт без подтверждения сохранения');
    if(committed){
     // Even when the panel has been closed, update the still-open story.
     // A different story or a concurrent RP request must never be replaced.
     if(currentStory()?.id===expected.id&&currentStory()?.revision===expected.revision){
      try{story=await adoptMemoryRevision(expected,committed.revision)}catch{/* persisted; refresh on opening the Chronicle */}
     }
     if(same())status.textContent=committed.autoApply?'✧ '+(kind==='epoch'?'Эпоха':'Том')+' сжат и применён автоматически':'✧ Сжатие завершено · проверь черновик';
    }else if(deferred){outcome={state:'error',text:deferred};if(same())status.textContent=deferred}
    else if(same())status.textContent=saved?'✧ Генерация сохранена · неполный результат требует проверки':'Поток закрыт · проверь контрольную точку';
   }finally{chronicleRun=null;setStream(null);result.readOnly=false;stop.hidden=true;if(same()&&(!dialog||dialog.open)){try{await load(true)}catch{}}}

  });
  const start=button(aux,kind==='epoch'?'Сжать эпоху через API':'Сжать том через API',generate('start')),resume=button(aux,job&&!job.text?.trim()?'Повторить запрос с начала':'Продолжить с места остановки',generate('resume')),stop=button(aux,'Остановить и сохранить черновик',()=>void requestStop());stop.hidden=true;
  const edit=button(aux,'Сохранить правки результата',run(async()=>{show((await jobAction('edit',{text:result.value})).job);status.textContent='✧ Контрольная точка сохранена'}));
  const commit=button(aux,'Сохранить результат в черновик тома',run(async automated=>{
   if(!local())throw Error('Сначала сохрани правки локального черновика');
   if(automated&&(!local()||result.value!==job?.text||!readyCheckpointRecovery(job,{enabled:!!automation?.apply(kind),protectedEpoch:!!draft?.protectedEpoch,busy:!!jobState?.busy})))return;
   if(result.value!==job?.text){show((await jobAction('edit',{text:result.value})).job)}
   const autoApply=!!automation?.apply(kind)&&completeJob(job)&&!draft?.protectedEpoch;
   if(!automated&&!simpleChain&&!confirm(autoApply?'Применить завершённый сжатый '+(kind==='epoch'?'архив эпохи':'том')+'? Оригиналы останутся.':'Заменить текст локального черновика? Активный архив не изменится.'))return;
   const expected={...story},r=await jobAction('commit',{autoApply});story=await adoptMemoryRevision(expected,r.revision);if(same()){await load();status.textContent=autoApply?'✧ Сжатая память применена':'✧ Сохранено в черновик · осталось проверить и применить'}
  }));
  const exportBtn=button(aux,'Экспорт результата',()=>download({story:story.id,job:{...job,text:result.value}}));
  const discard=button(aux,'Закрыть сохранённую генерацию',run(async()=>{if(!confirm('Удалить эту контрольную точку? Существующий черновик тома и архив останутся.'))return;await jobAction('discard');await load()}));
  start.disabled=!!job||!draft||!!jobState?.busy;resume.disabled=!job||job.orphan||!draft||!!jobState?.busy;edit.disabled=!job||!!jobState?.busy;commit.disabled=!job||job.orphan||!!jobState?.busy;discard.disabled=!job||!!jobState?.busy;exportBtn.disabled=!job;
  if(jobState?.busy)button(aux,'Обновить статус',run(load));show(job);return {start,resume,commit,aux,recover:readyCheckpointRecovery(job,{enabled:!!automation?.apply(kind),protectedEpoch:!!draft?.protectedEpoch,busy:!!jobState?.busy})};
 }
 function renderSummary(data,s){
  const settings=section(body,'✧ Summary · отдельная память истории');
  const enabled=field(settings,'Включить Summary',s.summaryEnabled,'checkbox');
  note(settings,'Summary — общая нить сюжета. Может работать вместе с Chronicle: не заменяет сообщения и не прибавляет себе экономию архива. Общий бюджет памяти задаётся в Chronicle. Старый ручной {{Summary}} из Prompt Engine нужно очистить перед включением нативного Summary.');
  button(settings,'Сохранить настройки Summary',()=>action({type:'summary-toggle',enabled:enabled.checked})());
  const c=section(body,'Новый Summary'),from=field(c,'Первое сообщение',1,'number'),to=field(c,'Последнее сообщение',Math.max(1,data.messages-s.recent),'number');
  const manual=field(c,'Текст Summary (необязательно)','','textarea');
  button(c,'Подготовить черновик Summary',()=>action({type:'summary-draft',from:Number(from.value),to:Number(to.value),title:'Summary',text:manual.value})());
  const draft=s.summaryDraft;
  if(draft){const d=section(body,'✦ Черновик Summary');note(d,'#'+draft.from+'–'+draft.to+' · оригиналов вместо рекапов · '+draft.fallbacks);const t=field(d,'Текст черновика',draft.text,'textarea');auxiliary(d,draft,t,'summary');
   button(d,'Сохранить черновик',()=>action({type:'summary-edit',id:draft.id,text:t.value})());
   button(d,'Применить Summary',()=>{if(t.value!==draft.text){status.textContent='Сначала сохрани правки черновика';return}if(confirm('Применить этот Summary?'))action({type:'summary-apply',id:draft.id})()});
  }
  if(s.summary){const a=section(body,'Активный Summary');note(a,s.summary.text);note(a,'#'+s.summary.from+'–'+s.summary.to+' · '+s.summary.approvedAt)}
  for(const v of s.summaryVersions){const a=details(body,'Предыдущий Summary · '+v.approvedAt);note(a,v.text);button(a,'Восстановить',action({type:'summary-restore',id:v.id}))}
  const diagnostics=details(body,'Техническая диагностика');note(diagnostics,'Ревизия истории: '+data.revision);
  button(body,'Экспорт памяти JSON',run(async()=>{const full=await fullExport(data);if(same())download(full)}));
 }
 async function fullExport(data){if(!data.pagedCollections)return data;const r=await fetch('/api/stories/'+data.story+'/memory?revision='+data.revision,{headers:{'X-Starlight-Import':'1'}});if(!r.ok)throw Error('Экспорт памяти · HTTP '+r.status);const full=await r.json();if(full.story!==data.story||full.revision!==data.revision||full.pagedCollections||!Array.isArray(full.memory?.evidenceAuditLog))throw Error('Неполный экспорт памяти');return full}
 function paint(data,jobState,localOnly){
  const s=data.memory,pendingAudit=s.candidates.filter(c=>c.origin==='model'&&!c.auditRestored),pendingRecovery=pendingAudit.filter(c=>c.recoveryPending===true);nextAutomatic=null;simpleStep=null;advancedNodes=[];simpleButton=null;simpleInfo=null;simpleModeControls=null;quickAuditButton=null;quickAuditPending=0;quickAuditQuarantined=0;quickAuditBlocked=false;quickAuditRecovery=null;body.replaceChildren();note(body,(story.title.replace(/(?:\s+·\s+(?:история|ветка))+$/u,'').trim()||story.title)+' · '+data.messages+' сообщений');if(mode==='summary'){renderSummary(data,s);return}
  if(data.migrationMemory){const m=data.migrationMemory,d=details(body,'✧ Migration · '+(m.state==='review'?'память восстановлена':'память отложена'));note(d,'Тома: '+(m.imported??0)+' · пропущено: '+(m.skipped??0)+' · кандидаты Evidence: '+(m.evidenceCandidates??0));note(d,'Эпохи: '+(m.epochsImported??0)+' · пропущено: '+(m.epochsSkipped??0));note(d,m.reason);for(const v of m.volumeIssues??[])note(d,'Том #'+(v.from??'?')+'–'+(v.to??'?')+' · '+v.reason);for(const e of m.epochIssues??[])note(d,'Эпоха #'+e.index+' · '+e.reason);if(m.evidenceDeferred)note(d,'Не преобразовано: '+Object.entries(m.evidenceDeferred).map(([k,v])=>k+' '+v).join(' · '));note(d,'Исходный экспорт сохранён. Проверь память перед включением.');}
  const {plans,next:nextExtraction}=memoryExtractionPlans(data,localStorage,story.id),auditReceipt=jobState?.evidence?.auditReceipt??null;
  const isBook=mode==='palimpest';let shared=null,settings,automation=null,volumeControls=null,quickVolume=null,epochOffer=null,activeEpochControls=null,epochReview=null,enableAutoEpoch=null,evidenceOffers=[],recoveryOffer=null,evidenceAutomation=()=>false,auditorSetting=()=> 'manual',dashboard=null,dashboardActions=null,prepareButton=null,extractButton=null,reviewButton=null,reviewShortcut=null,quarantineReview=null,receiptButton=null,simpleApplyDraft=null;
  if(isBook){
   settings=section(body,'✧ Источник памяти');const source=select(settings,'Режим',[['off','Выключена'],['chronicle','Chronicle'],['palimpest','Ручная книга памяти']],s.mode),recent=field(settings,'Защищённые последние сообщения',s.recent,'number'),budget=field(settings,'Бюджет памяти (оценка)',s.budget,'number');
   button(settings,'Сохранить настройки',()=>action({type:'settings',mode:source.value,recent:Number(recent.value),budget:Number(budget.value)})());
  }else{
   dashboard=section(body,'✧ Память истории');dashboard.classList.add('chronicle-dashboard');
   settings=details(body,'Расширенные настройки');
   const profileSnapshot={id:data.story,revision:data.revision};
   const profilePanel=mountNpcProfiles(body,data,{current:()=>same()&&currentStory()?.revision===profileSnapshot.revision,onSource:number=>{if(!same()||currentStory()?.revision!==profileSnapshot.revision){status.textContent='История изменилась; открой профиль снова.';return}const n=document.getElementById('number'),j=document.getElementById('jump');if(!n||!j||j.disabled)return;n.value=String(number);dialog?.close();j.click()}});
   body.insertBefore(profilePanel,settings);
   if(!background){
    const viewControls=el('div','chronicle-view-controls'),simple=button(viewControls,'Упрощённый',()=>{if(!busy&&!simpleChain){simpleView=true;clearTimeout(autoTimer);autoTimer=null;applyChronicleView();simple.setAttribute('aria-pressed','true');advanced.setAttribute('aria-pressed','false');syncSimple()}}),advanced=button(viewControls,'Продвинутый',()=>{if(!busy&&!simpleChain){simpleView=false;applyChronicleView();simple.setAttribute('aria-pressed','false');advanced.setAttribute('aria-pressed','true');syncSimple()}});
    simple.setAttribute('aria-pressed',String(simpleView));advanced.setAttribute('aria-pressed',String(!simpleView));
    const preferred=field(viewControls,'Продвинутый режим по умолчанию',advancedDefault(),'checkbox');
    preferred.onchange=()=>{try{localStorage.setItem(chronicleViewKey,preferred.checked?'1':'0')}catch{preferred.checked=advancedDefault()}};
    simpleModeControls=[simple,advanced,preferred];dashboard.append(viewControls);advancedNodes.push(settings,profilePanel);
   }
   const switches=el('div','celestial-memory-switches');dashboard.append(switches);
   const settingsScope=data.chronicleSettings??{scope:'legacy',revision:0,settings:null},global=settingsScope.settings;
   const cfg=global??s.chronicleConfig??{},enabled=field(switches,'Память включена',s.mode==='chronicle'&&s.memoryPaused!==true,'checkbox');
   note(switches,'Живая память: сохраняет события, отношения и детали. При отключении данные остаются на диске.');
   const includePreset=field(switches,'Включать пресет при запросе',global?.includePreset===true,'checkbox');includePreset.parentElement.classList.add('chronicle-technical-toggle');
   note(switches,'Эксперимент: добавляет активные текстовые блоки пресета в запросы Хроники, эпох, кандидатов и аудитора. Служебный формат ответа сохраняет приоритет.');
   const overview=el('p','chronicle-status');overviewNode=overview;overview.setAttribute('role','status');dashboard.append(overview);
   serverAuditHeld=jobState?.evidence?.auditAwaitingConsent===true;
   if(jobState?.evidence&&!jobState.error&&!jobState.busy&&!jobState.evidence.busy&&!serverAuditHeld&&!auditReceipt&&!pendingAudit.length&&!pendingRecovery.length)releaseAuditConsent(localStorage,story.id);
   remoteStatus=jobState?.evidence?.busy?{busy:true,runId:jobState.runId,stopping:jobState.stopping,text:jobState.stopping?'остановка · сохраняю контрольную точку':memoryProgressText(jobState.evidence.stage,jobState.evidence.state,jobState.evidence.characters??0)}:jobState?.busy?{busy:true,runId:jobState.runId,stopping:jobState.stopping,text:jobState.stopping?'остановка · сохраняю контрольную точку':jobState.job?.text?memoryProgressText(jobState.job.kind,'receiving',jobState.job.text.length):'сжатие памяти на сервере'}:null;
   dashboardActions=el('div','chronicle-actions');dashboard.append(dashboardActions);advancedNodes.push(dashboardActions);
   const psycheDispositionCount=(s.evidenceReport?.results??[]).filter(x=>x.status==='psyche-only').length;
   if(psycheDispositionCount)note(dashboard,'✧ Сохранено в Psyche · '+psycheDispositionCount+' · перенос в Anima не нужен, оригиналы сохранены. Повторный аудит не требуется.');
   if(auditReceipt){
    note(dashboard,auditReceipt.damaged?'Сохранённый вердикт повреждён; ни одна запись не будет подтверждена автоматически.':'✧ Сохранён уже оплаченный вердикт · '+auditReceipt.count+' записей · можно применить повторно без API.');
    const localReceiptAction=discard=>run(async()=>{
     if(discard&&!confirm('Удалить только сохранённый результат аудита? Кандидаты и оригиналы останутся, но для нового вердикта может понадобиться платный запрос.'))return;
     const expected={...story};outcome=null;operation={text:discard?'удаление сохранённого вердикта':'локальная проверка сохранённого вердикта · без API',stopping:false};syncOverview();revealStatus();
     const r=await fetch('/api/evidence/extract',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:expected.id,revision:expected.revision,auditOnly:true,...(discard?{auditReplayDiscard:true}:{auditReplay:true})})});
     const v=await r.json();if(!r.ok){const reason=v.error||'Локальное восстановление не удалось';throw Error(reason.includes('Saved audit receipt sources changed')?'История изменилась после аудита; вердикт сохранён, но не применён.':reason.includes('Saved audit receipt candidate changed')?'Кандидат изменился после аудита; вердикт сохранён, но не применён.':reason.includes('Enable the original audit mode')?'Включи прежний режим аудитора, чтобы применить сохранённый вердикт.':reason)}
     if(!same()||currentStory()?.revision!==expected.revision)return;
     if(v.revision!==expected.revision)story=await adoptMemoryRevision(expected,v.revision);
     if(v.auditStatus==='completed'){releaseAuditConsent(localStorage,story.id);serverAuditHeld=false;}
     await load(false,true);
     status.textContent=discard?'✧ Сохранённый вердикт удалён. Кандидаты остались.':v.auditStatus==='no-receipt'?'✧ Сохранённого вердикта больше нет.':'✧ Обработано без API: '+(v.auditReplayApplied??0)+(v.auditReplayApproved!==undefined?' · подтверждено '+v.auditReplayApproved+' · отклонено или в карантине '+(v.auditReplayQuarantined??0):'')+' · осталось '+(v.auditReplayPending??0)+(v.auditReplayPending?' · '+(v.report?.results?.find(r=>r.status==='error')?.reason??'решения сохранены для повторной проверки'):'');
     storedStatus=status.textContent;syncOverview();
    },{singleAudit:true,localRecaps:true});
    if(auditReceipt.available){const b=receiptButton=button(dashboardActions,'✦ Применить сохранённый вердикт · без API',localReceiptAction(false));b.dataset.memoryCheckpoint='true';b.dataset.memoryManual='true';}
    const discard=button(dashboardActions,'Удалить сохранённый вердикт',localReceiptAction(true));discard.dataset.memoryCheckpoint='true';discard.dataset.memoryManual='true';
   }

   if(live){dashboard.append(live.root);if(!background&&!liveRun)live.syncRemoteAudit(jobState);live.restore(jobState?.job)}
   const pending=pendingAudit.length;
   const archived=s.volumes.reduce((n,v)=>n+(v.source?.length??0),0);
   note(settings,'Томов: '+s.volumes.length+' · подтверждённых фактов: '+s.facts.length+' · в архиве: '+archived+' сообщ.');
   if(s.memoryPaused===true)overview.textContent='Вся память отключена · 0 токенов памяти в новых запросах.';
   else if(s.mode!=='chronicle')overview.textContent='Chronicle выключена; отдельные источники памяти могут быть активны.';
   else if(jobState?.error)overview.textContent='Не удалось получить состояние генерации. Обнови статус.';
   else if(remoteStatus?.busy)overview.textContent='Состояние памяти обновляется. Для проверки дождись окончания операции.';
   else if(jobState?.job?.orphan||s.chronicleStatus?.state==='stale-draft'||s.chronicleStatus?.state==='stale')overview.textContent='Источники изменились. Требуется проверка архива.';
   else if(auditReceipt)overview.textContent='✧ Уже оплаченный вердикт сохранён локально · новый запрос не нужен для его применения.';
   else if(pendingRecovery.length)overview.textContent='✧ Astral Recovery · осталось '+pendingRecovery.length+' записей · продолжи восстановление по оригиналам.';
   else if(pending)overview.textContent=needsAuditConsent()?'✧ Следующий этап — аудит · ожидает разрешения · осталось '+pending+' записей. Запрос сейчас не выполняется.':'✧ Следующий этап — аудит · осталось '+pending+' записей памяти.';
   else if(nextExtraction)overview.textContent='Том сохранён. Дополнительные факты ещё не извлечены.';
   else if(jobState?.job?.status==='interrupted')overview.textContent='Запрос прерван · сохранено '+(jobState.job.text?.length??0).toLocaleString('ru-RU')+' символов.';
   else if(s.draft?.generationJob&&!jobState?.job)overview.textContent='Сжатие завершено. Проверь черновик тома.';
   else if(s.draft||jobState?.job)overview.textContent=jobState?.job?.kind==='epoch'?'Есть подготовленная эпоха. Сжатие ещё не завершено.':'Есть подготовленный том. Сжатие ещё не завершено.';
   else if(s.chronicleStatus?.state==='error'||s.chronicleStatus?.state==='limit')overview.textContent='Память сохранена. Подготовка нового тома остановлена.';
   else if(s.chronicleStatus?.state==='paused')overview.textContent='Подготовка новых томов приостановлена.';
   else if(s.candidates.length)overview.textContent='Хроника готова. Есть записи для ручной проверки.';
   else if(plans.length)overview.textContent='';
   else overview.textContent=s.volumes.length?'✓ Память готова.':'Память готова к первому тому.';
   if(reviewing&&s.evidenceQuarantine?.length&&!pending)overview.textContent='Ручная проверка · в карантине '+s.evidenceQuarantine.length;
   storedStatus=overview.textContent;syncOverview();
   if(s.chronicleStatus?.state==='waiting')note(dashboard,'До следующего тома: '+Math.max(0,s.chronicleStatus.target-s.chronicleStatus.count)+' рекапов.');
   if(s.evidenceQuarantine?.length)note(settings,'Спорные сведения отложены автоматически; их не нужно проверять для продолжения игры.');
   note(settings,'Включение сохраняется сразу для этой истории. Оригинальные сообщения и Regex не изменяются.');
   const recaps=field(settings,'Рекапов в томе',cfg.recapsPerVolume??20,'number');recaps.min=1;recaps.max=200;
   const recapEstimate=el('p','panel-note');recapEstimate.id='recap-volume-estimate';recaps.setAttribute('aria-describedby',recapEstimate.id);settings.append(recapEstimate);
   const recapPlural=new Intl.PluralRules('ru'),recapHelp='Лимит считается по ответам модели (рекап или оригинал), а не по всем сообщениям. Реплики пользователя входят в том, но не расходуют этот лимит.';
   function updateRecapEstimate(){
    const n=recaps.valueAsNumber,word=(v,forms)=>forms[recapPlural.select(v)]??forms.many;
    recapEstimate.textContent=recapHelp+(Number.isInteger(n)&&n>=1&&n<=200?' При обычном чередовании: '+n+' '+word(n,{one:'рекап',few:'рекапа',many:'рекапов'})+' ≈ '+(n*2)+' '+word(n*2,{one:'сообщение',few:'сообщения',many:'сообщений'})+' переписки.':'');
   }
   recaps.addEventListener('input',updateRecapEstimate);updateRecapEstimate();
   const recent=field(settings,'Сохранять последних сообщений (всего)',global?.recent??s.recent,'number');recent.min=1;recent.max=1000;
   shared=chronicleProfile(settings,global??s.chronicleAux??null);
   const scopeLabel=el('p','chronicle-status',global?'✧ Общие настройки · сохранены для всех историй':'✧ Общие настройки · сохраняются при первом действии');scopeLabel.style.minHeight='2lh';settings.append(scopeLabel);
   const auto=field(switches,'Автоматическая хроника',cfg.autoPrepare===true,'checkbox');
   note(switches,'Готовит новые тома по мере развития истории.');
   const originalVolumes=field(settings,'Использовать оригиналы сообщений вместо рекапов',global?.originalVolumes??s.chronicleAux?.originalVolumes??false,'checkbox');
   note(settings,'По умолчанию Хроника берёт оригинал ответа, если рекап отсутствует, повреждён или проверка нашла расхождение. Включи, чтобы взять все оригиналы. Это может увеличить расход токенов.');
   const brailleVolumes=field(settings,'Писать том Хроники с брайлевскими пробелами',global?.brailleVolumes??s.chronicleAux?.brailleVolumes??false,'checkbox');
   note(settings,'U+2800 между словами прямо при генерации тома. Точные цитаты и JSON Genesis/Anima не меняются. Уже сохранённые тома не переписываются.');
   const autoGen=field(settings,'Автоматически генерировать тома',global?.autoGenerate!==false,'checkbox'),askGen=field(settings,'Спрашивать перед генерацией через API',global?.askBeforeGeneration!==false,'checkbox'),applyGen=field(settings,'Автоматически применять готовые тома',global?.autoApplyVolumes!==false,'checkbox');
   note(settings,'Настройки автоматически сохраняются для всех историй. Запросы к API могут расходовать квоту. Прерванная генерация или результат по изменившемуся источнику не применяются автоматически.');
   const p=s.chronicleStatus,notice=el('div','chronicle-status');settings.append(notice);
   let label='Проверь доступные исходные сообщения.';
   if(s.mode!=='chronicle')label='Хроника выключена.';else if(p?.state==='stale-draft')label='⚠ Источник черновика изменился · экспортируй или скопируй текст, затем удали черновик либо отмени изменение истории.';else if(s.draft)label='✦ Черновик готов · #'+s.draft.from+'–'+s.draft.to;else if(p?.state==='waiting')label='Ожидается ещё '+Math.max(0,p.target-p.count)+' подходящих рекапов · '+p.count+'/'+p.target+' готово · '+p.protected+' последних сообщений защищено.';else if(p?.state==='stale')label='⚠ '+p.stale+' томов с изменившимся источником. Проверь или убери их перед продолжением.';else if(p?.state==='paused')label='Подготовка приостановлена · повтори действие для возобновления.';else if(p?.state==='error'||p?.state==='limit')label='⚠ '+(p.message??'Достигнут лимит источника или тома.');
   notice.textContent=label;
   const tools=el('div','chronicle-actions');settings.append(tools);
   prepareButton=button(tools,'Подготовить том',action({type:'chronicle-prepare'}));prepareButton.disabled=s.mode!=='chronicle'||!!s.draft;
   if(s.draft&&!s.draft.generationJob&&s.mode==='chronicle'&&p?.state!=='stale-draft'){
    const j=jobState?.job;
    quickVolume=button(tools,j?.kind==='epoch'?'Идёт генерация эпохи':j?(completeJob(j)?'✦ Применить готовый том':'✦ Продолжить сжатие'):'✦ Сгенерировать том через API',()=>{const b=j?(completeJob(j)?volumeControls?.commit:volumeControls?.resume):volumeControls?.start;if(b&&!b.disabled)b.click()});
    quickVolume.disabled=!!jobState?.busy||!!jobState?.error||j?.kind==='epoch'||!!j?.orphan;
   }
   stopButton(tools,'Остановить запрос к API');
   const foundation=details(settings,'✧ Memory Foundation'),budget=field(foundation,'Базовый бюджет памяти (оценка)',global?.budget??s.budget,'number'),reserve=field(foundation,'Резерв для остального контекста',cfg.reservePercent??0,'range');budget.min=256;budget.max=200000;budget.step=1;reserve.min=0;reserve.max=90;reserve.step=1;
   const reserveLabel=el('p','chronicle-reserve');foundation.append(reserveLabel);const paintReserve=()=>{reserveLabel.textContent=Number(reserve.value)===0?'Резерв выключен':'Резерв для остального контекста '+reserve.value+'% · для памяти и остальных постоянных блоков остаётся до '+(100-Number(reserve.value))+'%'};reserve.oninput=paintReserve;paintReserve();
   note(foundation,'С Умным контекстом заданный бюджет служит верхней границей. Без него обязательные записи Хроники могут занять больше базового бюджета. В обоих случаях Звёздочка учитывает доступный контекст модели и резерв ответа. Сохранённое значение не меняется.');
   const eternal=details(settings,'✧ Eternal Memory'),autoEpoch=field(eternal,'Автоматически объединять утверждённые тома в эпохи',cfg.autoEpoch===true,'checkbox'),perEpoch=field(eternal,'Томов в эпохе',cfg.volumesPerEpoch??5,'number');perEpoch.min=2;perEpoch.max=100;
   note(eternal,'Применённые эпохи заменяют полные тома; оригиналы остаются на диске. Защищённые фрагменты сохраняются дословно. Неоднозначные или пересекающиеся эпохи остаются полными.');
   const epochEnabled=field(eternal,'Включить сжатие эпох (Epoch Distillation)',global?.epochEnabled??(s.epochConfig?.enabled===true),'checkbox'),epochTarget=field(eternal,'Цель сжатия (%)',global?.epochTarget??s.epochConfig?.target??40,'number');epochTarget.min=10;epochTarget.max=75;
   const autoEpochGen=field(eternal,'Автоматически сжимать готовые эпохи',global?.autoGenerateEpochs!==false,'checkbox'),applyEpochGen=field(eternal,'Автоматически применять готовые эпохи',global?.autoApplyEpochs!==false,'checkbox');
   automation={includeEvidence:()=>!!simpleChain||evidenceAutomation(),ask:()=>askGen.checked,apply:kind=>!!simpleChain||(kind==='epoch'?applyEpochGen.checked:applyGen.checked),generate:kind=>kind==='epoch'?autoEpochGen.checked&&epochEnabled.checked&&autoEpoch.checked:autoGen.checked&&auto.checked};
   const stable=field(eternal,'Включить Stable Memory и Deep Archive',global?.stableEnabled??(s.stableConfig?.enabled===true),'checkbox'),recallBudget=field(eternal,'Бюджет извлечения из Deep Archive',global?.recallBudget??s.stableConfig?.recallBudget??4000,'number'),maxRecall=field(eternal,'Максимум извлекаемых томов',global?.maxRecall??s.stableConfig?.maxRecall??3,'number');recallBudget.min=0;recallBudget.max=32000;maxRecall.min=0;maxRecall.max=12;
   const living=field(switches,'Умный контекст',global?.livingEnabled??(s.stableConfig?.living===true),'checkbox');
   note(switches,'Подбирает воспоминания для текущей сцены. В спокойных сценах бюджет памяти может снижаться, а при необходимости автоматически растёт до заданного лимита в Memory Foundation, если хватает контекста модели.');
   const shadowKeys=field(eternal,'✧ Теневые ключи · проверка',s.shadowRecallKeysEnabled===true,'checkbox');
   note(eternal,'Только для этой истории. Обычный аудит может вернуть до двух коротких двуязычных поисковых ключей при свободном бюджете. Они сохраняются отдельно в журнале, не участвуют в поиске и не попадают в отыгрыш. Новых API-запросов нет.');
   button(eternal,'Скачать теневые ключи',async()=>{
    try{const full=await fullExport(data),facts=new Map((full.memory?.facts??[]).map(f=>[f.id,f]));const records=(full.memory?.evidenceAuditLog??[]).filter(x=>x.status==='approve'&&x.shadowRecallKey?.version===1).map(x=>{const key=x.shadowRecallKey,f=facts.get(x.id);return {id:x.id,at:x.at,...key,sourceMatchesCurrentPublicFact:!!(f&&f.hidden===false&&!f.knows?.length&&f.source?.id===key.source?.id&&f.source?.hash===key.source?.hash)}});download({version:1,story:full.story,revision:full.revision,records},'starlight-shadow-keys.json');}
    catch(e){status.textContent='Экспорт теневых ключей: '+e.message;}
   });
   note(eternal,'✧ Шкатулка аннотаций. Штатная часть Умного контекста: технические аннотации остаются в исходных сообщениях, доступны тому и аудиту. В запрос входят выбранные наблюдения; до первого тома защищён небольшой раздел устойчивых сведений о персонажах. Свежие и неоднозначные блоки сохраняют прежний путь.');
   note(eternal,'✧ Единый отбор памяти. При включённом Умном контексте все слои делят общий бюджет, а обязательные факты и границы знаний защищены. Нерелевантные записи не заполняют бюджет. Без дополнительных API-запросов.');
   const awakening=field(switches,'✧ Astral Awakening',global?.awakeningEnabled??(s.stableConfig?.awakening===true),'checkbox');
   showAwakeningStatus(switches,awakening.checked);
   awakening.addEventListener('change',()=>{if(!background){clearTimeout(awakeningTimer);awakeningTimer=null;awakeningSetting=awakening.checked;invalidateAwakeningView();awakeningStatus=null;drawAwakeningStatus();awakeningTimer=setTimeout(()=>{void sharedSettingsQueue.catch(()=>{}).then(()=>refreshAwakeningStatus(true))},900)}});

   note(switches,'Экспериментальный смысловой поиск через локальные модели E5 и BGE. Требует включённого Умного контекста. При недоступности моделей работает обычная память. При едином отборе локальный индекс оригиналов постепенно готовится в свободное время после генерации; пока он не готов, работает прежний поиск. Без дополнительных API-запросов.');
   const temporalTravel=field(switches,'✧ Путешествия во времени',s.temporalTravelEnabled===true,'checkbox');
   note(switches,'Только для этой истории. При откате модель получает правила остановки на прибытии, поиск исходной сцены и «Эффект бургера» — сверку событий по месту и времени. В выключенном режиме эти подсказки не отправляются.');
   const psycheControls=details(settings,'✧ Psyche · психологическая память');
   const psycheEnabled=field(psycheControls,'✧ Psyche · психологическая память',(global?.psycheEnabled??s.psycheEnabled)!==false,'checkbox');
   note(psycheControls,'Предлагает модели отмечать важные изменения в рекапах и возвращает значимые переживания, убеждения и открытые вопросы.');
   const psycheMotifs=field(psycheControls,'Palimpsest · личные ассоциации Psyche',(global?.psycheMotifsEnabled??s.psycheMotifsEnabled)!==false,'checkbox');
   note(psycheControls,'Личные ассоциации с вещами, музыкой и местами.');
   const psycheResonance=field(psycheControls,'Resonance · двуязычный поиск',(global?.psycheResonanceEnabled??s.psycheResonanceEnabled)!==false,'checkbox');
   note(psycheControls,'Русская сцена может найти английскую запись. Архивы, проверка канона и знания NPC сохраняются при отключении этих опций.');
   note(switches,'Рекомендуемый базовый бюджет: 20 000 токенов. Общий лимит модели задаётся в Prompt Engine.');
   note(eternal,'Adaptive Composer: защищённое ядро, актуальные состояния, ограничения знаний и проверенные связи остаются в промпте. Исторические публичные факты выбираются под текущую сцену и бюджет памяти (рекомендуется 20000). Отложенные записи остаются на диске; обязательные архивы могут временно превысить цель.');
   note(eternal,'Последняя применённая эпоха остаётся в контексте, более ранние переходят в выборочный поиск. Секреты, Genesis, актуальная Anima и свежая история остаются обязательными. При отключённом поиске или пустых подсказках эпохи остаются полными. Возможны пропуски старых подробностей; отключение возвращает полные синтезы.');
   note(eternal,'Настройки памяти автоматически сохраняются для всех историй. Архив и исходные сообщения не изменяются.');
   note(eternal,'Локальный двуязычный поиск по словам, понятиям и уникальным именам. Дополнительный словарь Linguistica учитывает морфологию и значения слов; без него используется базовый поиск. Эмбеддинги и платные запросы не нужны. Дополнительное извлечение памяти не вытесняет выделенную историю. Тома с пометками о секретах остаются целыми. Включение также разрешает наследование подтверждённой памяти при ветвлении с учётом источников.');
   button(eternal,'Проверить текущее извлечение',run(async()=>{const r=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:story.id,revision:story.revision})});const v=await r.json();if(!r.ok)throw Error(v.error||'Не удалось построить предпросмотр');const d=v.memory?.stable,focus=v.memory?.focus;status.textContent=d?'Эпохи: '+(d.epochs??0)+' · экономия эпох ≈ '+(d.epochSavings??0)+' · Living: '+(d.living?.coldEpochs??0)+' холодных / '+(d.living?.hotEpochs??0)+' активных · экономия ≈ '+(d.living?.saved??0)+' · Stable Memory: '+d.stable+' · полных: '+d.full+' · protected: '+d.protectedFull+' · извлечено: '+(d.included??0)+' · жизненный цикл Anima: '+JSON.stringify(v.memory?.evidence?.lifecycle??{})+' · дубли Genesis очищены: '+(v.memory?.evidence?.deduplicated??0)+' · Astral Focus: '+(focus?focus.rows+' строк сцены, '+focus.factHints+' проверенных связей, '+(focus.motifNodes??0)+' мотивов, '+(focus.emotionalHints??0)+' эмоциональных отголосков, '+(focus.anticipatedHints??0)+' upcoming, '+(focus.inertiaHints??0)+' inertia, '+focus.characters+' chars':'недоступно')+' · Eternal Core: '+(v.memory?.evidence?.core?.protected??0)+' protected · Astral Ledger: '+(v.memory?.evidence?.ledger?.state??'не настроено')+' · Adaptive Budget: '+(d.adaptive?d.adaptive.plannedTokens+'/'+d.adaptive.available+' tokens, '+d.adaptive.selected+' selected':'off')+' · Composer: '+(v.memory?.evidence?.composer?JSON.stringify({selected:v.memory.evidence.composer.selected,deferred:v.memory.evidence.composer.deferred,protectedOverflow:v.memory.evidence.composer.protectedOverflow}):'off')+' · Linguistica: '+(d.linguistic?.state??'не запрошено')+' · '+d.recall.map(x=>x.volume.slice(0,8)+': '+x.status+' ('+x.score+')').join(' · '):'Нет активной проекции Stable Memory'}));
   const psycheDetails=details(body,'✧ Каталог памяти · Psyche / Echoes / Relicarium','psyche-archive'),psycheResult=el('div','navigator-results');
   const diagnostics=el('div','navigator-results');
   const checkRecaps=button(psycheDetails,'Проверить рекапы · без API',run(async()=>{
    const expected={id:data.story,revision:data.revision};
    diagnostics.replaceChildren();note(diagnostics,'Проверяю выбранные ответы…');
    const r=await fetch('/api/stories/'+expected.id+'/memory-page?revision='+expected.revision+'&collection=recapDiagnostics',{headers:{'X-Starlight-Import':'1'}});
    if(!r.ok){diagnostics.replaceChildren();throw Error('Проверка рекапов · HTTP '+r.status)}
    const {report:v}=await r.json();
    if(!same()||!diagnostics.isConnected||currentStory()?.revision!==expected.revision)return;
    diagnostics.replaceChildren();
    note(diagnostics,'Рекапы в ответах · '+v.recaps+' из '+v.answers+' · записей Psyche · '+v.psyche);
    note(diagnostics,'ECHO · '+v.echoes+' с точной цитатой · учтено ранее '+v.known+' · в последних защищённых сообщениях '+v.recent+' · доступно для аудита '+v.missing);
    if(v.documentsMissing)note(diagnostics,'Полные письменные записи, доступные для сохранения без API: '+v.documentsMissing);
    if(v.recent)note(diagnostics,'Защита последних сообщений ('+s.recent+', включая твои реплики и ответы модели) откладывает их включение в том и восстановление ECHO. Глубина сжатия ответов до рекапа в запросе настраивается отдельно.');
    for(const issue of v.issues){
     const positions=issue.positions.map(p=>'№'+p.message+(p.line?' (стр. '+p.line+')':'')).join(', ');
     note(diagnostics,(recapReasons[issue.code]??issue.code)+' · '+issue.count+' · '+positions+(issue.count>issue.positions.length?' …':''));
    }
    if(v.issues.some(issue=>issue.code==='psyche-recovered'))note(diagnostics,'При применении нового тома Psyche сохранит такие наблюдения автоматически. Они не дают персонажам новых знаний. Ранее применённые тома не меняются.');
    if(!v.messages.length)return;
    if(s.mode!=='chronicle'||s.memoryPaused||s.evidenceConfig?.genesis===false){
     note(diagnostics,'Для восстановления включи Chronicle и Genesis.');return;
    }
    note(diagnostics,'Новые цитаты попадут в очередь кандидатов. Полные документы уже проверенных ECHO сохранятся локально без повторного аудита. За один раз проверяется до 50 сообщений.');
    button(diagnostics,v.documentsMissing?'Восстановить полные записи и пропущенные ECHO':'Добавить пропущенные ECHO в очередь',run(async()=>{
     if(!diagnostics.isConnected||currentStory()?.revision!==expected.revision)throw Error('История изменилась. Повтори проверку рекапов.');
     story=await saveMemory(story,{type:'evidence-recover-echoes',messages:v.messages});
     if(!same())return;
     const fresh=await load(),results=fresh?.memory?.evidenceReport?.results??[],count=results.filter(r=>r.status==='candidate').length,docs=results.filter(r=>r.status==='document-archived').length;
     status.textContent='✧ ECHO · добавлено в очередь '+count+' · полных записей сохранено '+docs+(count?(auditorSetting()==='manual'?' · открой список кандидатов':' · для проверки открой Astral Auditor'):'')+(v.missing>count||v.documentsMissing>docs?' · повтори поиск для следующей партии':'');
    },{singleAudit:true,localRecaps:true}));
   },{singleAudit:true,localRecaps:true}));
   checkRecaps.disabled=!!jobState?.busy;
   if(s.mode==='chronicle'&&!s.memoryPaused&&s.evidenceConfig?.genesis!==false){
    note(psycheDetails,'ECHO: перепроверка слушателя сохраняет дословную цитату и прежние права; новые знания возможны только по точному непосредственному ответу.');
    button(psycheDetails,'Добавить слушателей ECHO на проверку',run(async()=>{
     story=await saveMemory(story,{type:'evidence-recover-echo-listeners'});
     if(!same())return;
     const fresh=await load(),count=(fresh?.memory?.evidenceReport?.results??[]).filter(r=>r.status==='candidate').length;
     status.textContent='✧ ECHO · слушателей добавлено на проверку '+count+(count?' · оригиналы сохранены':' · нет подходящих исходных реплик');
    },{singleAudit:true,localRecaps:true})).disabled=!!jobState?.busy;
   }
   psycheDetails.append(diagnostics);
   note(psycheDetails,'Просмотр владельца по запросу. Психологические наблюдения — приписанные персонажам записи рассказчика, не доказательства знаний NPC. Полный список проверенных фактов, включая закрытые, доступен в Genesis / Anima; компактные предметы и цитаты здесь показывают только открытые записи.');
   button(psycheDetails,'Обновить каталог и статистику',run(async()=>{
    const expected={...story};
    const r=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:expected.id,revision:expected.revision})});
    const v=await r.json();if(!r.ok)throw Error(v.error||'Не удалось построить предпросмотр');
    if(!same()||!psycheResult.isConnected||currentStory()?.revision!==expected.revision)return;
    psycheResult.replaceChildren();const p=v.memory?.psyche,o=v.memory?.relicarium,e=v.memory?.echoes,a=v.memory?.divergence;
    if(a){const d=details(psycheResult,'✧ Divergence · '+a.total+' переломных событий');for(const q of a.records){note(d,'#'+q.message);d.append(el('p','navigator-hit-text',q.text))}if(a.partial)note(d,'Остальные записи доступны в Semantic Navigator, категория divergence.');}
    if(e){const d=details(psycheResult,'✧ Echoes · '+e.total+' значимых цитат');for(const q of e.records){note(d,'#'+q.message+' · '+q.text);d.append(el('p','navigator-hit-text',q.quote))}if(e.partial)note(d,'Остальные записи доступны в Semantic Navigator, категория quote.');}
    if(p){const psycheArchive=details(psycheResult,'✧ Psyche · наблюдения · '+p.attributed);
     note(psycheArchive,'Строго для владельца истории. Точные источники, заявленная роль и видимость; никакого автоматического предоставления знаний NPC.');
     mountRemoteMemoryPages(psycheArchive,{story:expected.id,revision:expected.revision,collection:'psycheObservations',count:p.attributed},async offset=>{const response=await fetch('/api/stories/'+expected.id+'/memory-page?revision='+expected.revision+'&collection=psycheObservations&offset='+offset+'&limit=40',{headers:{'X-Starlight-Import':'1'}});if(!response.ok)throw Error('HTTP '+response.status);return response.json()},(q,host)=>{const kind=({private:'Переживание / намерение',belief:'Субъективное убеждение',residue:'Ассоциация',unresolved:'Вопрос',update:'Изменение'})[q.kind]??q.kind;const card=details(host,'#'+q.message+' · '+kind+' · '+(q.owner??q.subject??'')+' · '+q.text.slice(0,70));note(card,q.text);note(card,'Видимость рассказчика: '+({revealed:'показано',withheld:'скрыто',unspecified:'не определено'})[q.readerVisibility]+' · Заявленные знающие: '+(q.declaredAudience.join(', ')||'не указаны')+' · Независимые права не подтверждены');if(q.quote)note(card,'Источник: '+q.quote);}, {current:()=>same()&&psycheArchive.isConnected&&currentStory()?.revision===expected.revision});
     note(psycheResult,'Psyche · '+(p.recall?.selected??0)+' извлечено · '+(p.recall?.tokens??0)+' токенов');note(psycheResult,'Lacuna: '+(p.lacuna?.questions??0)+' наблюдений о вопросах · Metamorphosis: '+(p.metamorphosis?.arcs??0)+' линий развития · Palimpsest: '+(p.palimpsest?.anchored??0)+' связанных ассоциаций');if(p.invalidVolumes?.length||p.staleVolumes?.length||p.malformed)note(psycheResult,'Диагностика: '+(p.malformed??0)+' некорректных меток · '+(p.invalidVolumes?.length??0)+' неподтверждённых томов · '+(p.staleVolumes?.length??0)+' изменённых томов');}
    else note(psycheResult,'Психологических наблюдений в проверенных томах пока нет.');
    const wp=v.memory?.worldPulse;if(wp)note(psycheResult,'World Pulse · '+(wp.active??0)+' активных · '+(wp.retiredObservations??0)+' прошлых временных наблюдений в истории · '+(wp.reviewedClosures??0)+' подтверждённых закрытий · '+(wp.privateObservationsDeferred??0)+' приватных исторических снимков отложено по релевантности');
    if(!o?.catalog){note(psycheResult,'Каталог недоступен.');return}
    const c=o.catalog;note(psycheResult,'Core Items · '+c.totalItems+' ключей · '+c.totalUnlinked+' отдельных исторических или неклассифицированных записей');
    const record=(host,x)=>{const label=({ownership:'Владелец',custody:'У кого находится',location:'Местонахождение',condition:'Состояние',existence:'Существование'})[x.facet]??'История';const state=({'last-reviewed':'последнее проверенное','historical':'историческое','historical-event':'событие','unknown':'неизвестно'})[x.status]??x.status;note(host,label+' · '+state+' · #'+(x.message??'?'));host.append(el('p','navigator-hit-text',x.text+(x.truncated?'…':'')))};
    for(const item of c.items){const card=details(psycheResult,'✧ '+item.key+' · '+item.total);for(const x of item.records)record(card,x)}
    if(c.unlinked.length){const other=details(psycheResult,'История без подтверждённой связи с ключом');for(const x of c.unlinked)record(other,x)}
    if(c.partial)note(psycheResult,'Компактный просмотр: полный архив доступен через Semantic Navigator. Данные не удалены.');
   }));psycheDetails.append(psycheResult);
   mountLinguisticInstall(eternal);
   const nav=details(eternal,'✧ Astral Index · смысловой поиск'),navQuery=field(nav,'Поиск памяти по смыслу','','textarea'),navScope=select(nav,'Область повествования',[['all','Все области'],['current','Текущая линия времени'],['flashback','Воспоминание'],['dream','Сон'],['meanwhile','Параллельная сцена'],['interlude','Интерлюдия'],['alternate','Альтернативная линия'],['unknown','Неклассифицированные фрагменты томов']],'all');
   const navCategory=select(nav,'Категория проверенной записи',[['all','Все записи и фрагменты'],...Object.entries({event:'Событие',relationship:'Отношения',obligation:'Обязательство',object:'Предмет',secret:'Секрет',world:'Мир',location:'Место',time:'Время',weather:'Погода',atmosphere:'Атмосфера',scene:'Сцена',condition:'Состояние',quote:'Цитата',divergence:'Переломное событие',other:'Прочее'})],'all');
   navQuery.rows=2;navQuery.maxLength=4000;navQuery.placeholder='Знакомый жест, потерянная вещь, обещание…';
   note(nav,'Локальный поиск без изменений по утверждённым фактам и томам с проверенными источниками. Запрос «A → B: trust» ищет проверенные направленные отношения или соответствующие проверенные эмоциональные ассоциации с однозначно подтверждёнными именами. Неклассифицированные отрывки не считаются текущими событиями. Скрытые результаты HIDDEN доступны только автору и не становятся знаниями NPC.');
   const indexStatus=el('p','panel-note','✧ Astral Index · локальный кеш создаётся при поиске; сервер проверяет результаты'),navResults=el('div','navigator-results');nav.append(indexStatus,navResults);
   const search=button(nav,'Найти связанные события',run(async()=>{
    if(!navQuery.value.trim())throw Error('Введи запрос для поиска памяти');const expected={...story};navResults.replaceChildren();note(navResults,'Поиск в локальной памяти…');
    const query=navQuery.value;indexStatus.textContent='✧ Astral Index · синхронизация локального кеша…';
    browserAstralIndex(expected.id,s.volumes,data.volumeSignatures,query).then(x=>{if(same()&&indexStatus.isConnected&&navQuery.value===query)indexStatus.textContent='✧ IndexedDB · '+x.total+' фрагментов · '+x.reused+' из кеша / '+x.built+' построено · '+x.matched+' локальных лексических кандидатов (проверяются отдельно на сервере)'}).catch(()=>{if(indexStatus.isConnected)indexStatus.textContent='✧ Локальный кеш недоступен · поиск на сервере остаётся доступным'});
    const r=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:expected.id,revision:expected.revision,navigatorQuery:navQuery.value,navigatorScope:navScope.value,navigatorCategory:navCategory.value})});const v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка смыслового поиска');if(!same()||!navResults.isConnected||currentStory()?.revision!==expected.revision)return;
    const d=v.navigator;if(!d)throw Error('Смысловой поиск недоступен');navResults.replaceChildren();note(navResults,(d.hits?.length??0)+' совпадений · '+(d.scanned??0)+' записей проверено · '+(d.mnemonicMatches??0)+' ассоциативных совпадений · '+(d.linguistic?.state??'только базовый поиск')+(d.partial?' · ограниченная выборка / частичный поиск':'')+(d.archiveIssues?.length?' · '+d.archiveIssues.length+' неподходящих или защищённых томов пропущено':'')+(d.astral?' · Astral Index: '+d.astral.reused+' из кеша / '+d.astral.built+' построено · '+d.astral.shortlisted+'/'+d.astral.total+' фрагментов отобрано':''));
    if(d.factIndex)note(navResults,'✧ Evidence index · '+Object.entries(d.factIndex.categories).map(([k,v])=>k+' '+v).join(' · ')+' · '+d.factIndex.directions+' направлений · '+d.factIndex.links+' проверенных связей · '+(d.factIndex.reused?'из кеша':'пересобрано'));
    if(d.blocked)note(navResults,(d.notes??[]).join(' · '));if(d.direction==='ambiguous or unknown identity')note(navResults,'Не удалось определить направление связи: используй уникальные подтверждённые имена.');
    const cards=new Map(),hits=d.hits??[];
    function go(number){if(!same()||currentStory()?.revision!==expected.revision){status.textContent='История изменилась; повтори поиск';return}const n=document.getElementById('number'),j=document.getElementById('jump');if(!n||!j||j.disabled)return;n.value=String(number);dialog?.close();j.click()}
    for(const h of hits){
     const card=el('article','navigator-hit panel-card');cards.set(h.id,card);const range='#'+h.from+(h.to!==h.from?'–'+h.to:'');
     card.append(el('div','navigator-hit-label',(h.kind==='fact'?'ПРОВЕРЕННАЯ ЗАПИСЬ':'ФРАГМЕНТ ТОМА')+' · '+range+' · '+h.scope+' · '+h.score));
     if(h.hidden)note(card,'HIDDEN · KNOWS: '+(h.knows.join(', ')||'НЕТ ПОДТВЕРЖДЁННЫХ'));else if(h.kind==='passage')note(card,'Осведомлённость и временная линия не установлены · только фрагмент текста');
     if(h.title)card.append(el('strong','',h.title));
     card.append(el('p','navigator-hit-text',h.text));const why=details(card,'Почему найдено');for(const reason of h.reasons)note(why,reason);
     if(h.quote){const proof=details(card,'Точные цитаты источника · '+(h.proof?.length||1));for(const p of h.proof?.length?h.proof:[{number:h.from,quote:h.quote}]){note(proof,'#'+p.number);proof.append(el('p','navigator-hit-text',p.quote));button(proof,'Перейти к #'+p.number,()=>go(p.number))}}
     for(const link of h.relations??[])note(why,'Проверенная связь записей: '+link.kind+' · '+link.from.slice(0,8)+' → '+link.to.slice(0,8)+' · evidence '+link.evidence.slice(0,8));
     button(card,h.kind==='fact'?'Перейти к исходному сообщению':'Перейти к исходному диапазону тома',()=>go(h.from));
    }
    for(const g of d.hierarchy?.groups??[]){const epoch=details(navResults,'✧ '+g.title+' · '+g.volumes.reduce((n,v)=>n+v.hits.length,0));epoch.open=true;for(const v of g.volumes){const volume=details(epoch,v.title+(v.from?' · #'+v.from+'–'+v.to:'')+' · '+v.hits.length);volume.open=true;for(const id of v.hits){const c=cards.get(id);if(c){volume.append(c);cards.delete(id)}}}}
    for(const c of cards.values())navResults.append(c);
    if(d.hierarchy?.issues?.length)note(navResults,'Неоднозначная принадлежность к эпохе · '+d.hierarchy.issues.length+' томов показано без группировки по эпохам');
   }));nav.insertBefore(search,navResults);navQuery.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();search.click()}});
   const evidenceToggles=details(settings,'✧ Настройки Genesis и Anima'),gEnabled=field(evidenceToggles,'Genesis · постоянные факты',global?.genesisEnabled!==false,'checkbox'),aEnabled=field(evidenceToggles,'Anima · состояние сцены',global?.animaEnabled!==false,'checkbox');
   const worldPulse=field(evidenceToggles,'✧ World Pulse · живое состояние мира',global?.worldPulseEnabled!==false,'checkbox');
   note(evidenceToggles,'World Pulse: скрытый SC_WORLD_DELTA в обычном ответе, локальное восстановление по выбранным свайпам и динамические кандидаты. Не требует отдельного API-запроса. Аннотации не заменяют проверенные Evidence.');
   const autoEvidence=field(evidenceToggles,'Genesis / Anima + Nomina вместе с томом (один запрос)',global?.autoExtractEvidence!==false,'checkbox');evidenceAutomation=()=>autoEvidence.checked;
   const auditor=select(evidenceToggles,'✧ Astral Auditor',[['intelligent','Интеллектуальный автопилот'],['silent','Тихий автопилот'],['manual','Manual']],global?.auditorMode??'intelligent');auditorSetting=()=>auditor.value;
   note(evidenceToggles,'Общие настройки сохраняются автоматически. Новые тома включают структурированное приложение Evidence в том же запросе. Независимый аудит или восстановление старых данных могут потребовать дополнительных запросов; в промпт попадают только проверенные записи. Режим «Только Summary» приостанавливает Evidence.');
   const collectSettings=()=>({psycheEnabled:psycheEnabled.checked,psycheMotifsEnabled:psycheMotifs.checked,psycheResonanceEnabled:psycheResonance.checked,auditorMode:auditor.value,autoExtractEvidence:autoEvidence.checked,genesisEnabled:gEnabled.checked,animaEnabled:aEnabled.checked,worldPulseEnabled:worldPulse.checked,autoGenerate:autoGen.checked,askBeforeGeneration:askGen.checked,autoApplyVolumes:applyGen.checked,includePreset:includePreset.checked,brailleVolumes:brailleVolumes.checked,originalVolumes:originalVolumes.checked,autoGenerateEpochs:autoEpochGen.checked,autoApplyEpochs:applyEpochGen.checked,stableEnabled:stable.checked,livingEnabled:living.checked,awakeningEnabled:awakening.checked,epochEnabled:epochEnabled.checked,epochTarget:Number(epochTarget.value),recallBudget:Number(recallBudget.value),maxRecall:Number(maxRecall.value),recent:Number(recent.value),budget:Number(budget.value),autoPrepare:auto.checked,recapsPerVolume:Number(recaps.value),autoEpoch:autoEpoch.checked,volumesPerEpoch:Number(perEpoch.value),reservePercent:Number(reserve.value),...shared.collect()});
   button(foundation,'Применить профиль 100k / 20k памяти',()=>{if(!confirm('Включить автоматическую подготовку, API-сжатие и применение новых томов без дополнительных подтверждений для всех историй? Запросы расходуют квоту выбранного API. Архивы не изменятся. Лимит RP-модели настраивается отдельно.'))return;budget.value='20000';auto.checked=true;stable.checked=true;living.checked=true;autoGen.checked=true;askGen.checked=false;applyGen.checked=true;applyEpochGen.checked=true;budget.dispatchEvent(new Event('change'));});
   const editFields=[recaps,recent,shared.profile,shared.maxOutput,shared.context,shared.prompt,...Object.values(shared.effortFields),budget,reserve,auto,autoEpoch,perEpoch,recallBudget,maxRecall,epochEnabled,epochTarget,stable,living,awakening,includePreset,originalVolumes,brailleVolumes,autoGen,askGen,applyGen,autoEpochGen,applyEpochGen,gEnabled,aEnabled,worldPulse,autoEvidence,auditor,psycheEnabled,psycheMotifs,psycheResonance];
   chronicleFields=[enabled,temporalTravel,shadowKeys,...editFields];
   let revision=settingsScope.revision,saved=global?JSON.stringify(collectSettings()):null,timer=null;
   const initial=JSON.stringify(collectSettings());
   // Serialize writes, keep the current DOM intact and guard against stale panels.
   const persist=({force=false}={})=>{
    clearTimeout(timer);timer=null;
    const values=collectSettings(),key=JSON.stringify(values);
    const invalid=editFields.some(i=>!i.checkValidity()||i.type==='number'&&i.value==='')||values.maxOutput>=values.context;
    const task=sharedSettingsQueue.catch(()=>{}).then(async()=>{
     if(key===saved||!force&&saved===null&&key===initial)return;
     if(invalid)throw Error('Проверь настройки Хроники: некорректное число или бюджет контекста/ответа');
     if(scopeLabel.isConnected)scopeLabel.textContent='✧ Сохранение общих настроек…';
     const r=await fetch('/api/chronicle/settings',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({revision,settings:values})});
     const v=await r.json();if(!r.ok)throw Error(v.error||'Не удалось сохранить общие настройки');
     revision=v.revision;saved=key;
     if(scopeLabel.isConnected)scopeLabel.textContent='✧ Общие настройки · сохранены для всех историй';
    });
    sharedSettingsQueue=task;return task;
   };
   const report=e=>{if(scopeLabel.isConnected)scopeLabel.textContent='⚠ Общие настройки не сохранены · '+e.message;if(same())status.textContent='⚠ Настройки памяти не сохранены · '+e.message;};
   flushChronicleSettings=(force=true)=>background?Promise.resolve():persist({force}).catch(e=>{report(e);throw e});
   if(!applyEpochGen.checked)enableAutoEpoch=run(async()=>{applyEpochGen.checked=true;await persist({force:true});if(same()){await load();status.textContent='✧ Автоприменение обычных эпох включено для всех историй'}});
   closeChronicleSettings=()=>{if(timer!==null||JSON.stringify(collectSettings())!==(saved??initial))persist().catch(report)};
   for(const i of editFields){
    i.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>persist().catch(report),300)});
    i.addEventListener('change',()=>persist().catch(report));
   }
   // Re-read the eligible range on commit, never midway through typing a number.
   // Don't replace a form containing unsaved prose, or start any provider work.
   let dirty=false;
   body.oninput=e=>{if(!chronicleFields.includes(e.target))dirty=true};
   recaps.addEventListener('change',async()=>{
    if(!recaps.checkValidity()||!recaps.value||Number(recaps.value)===cfg.recapsPerVolume)return;
    try{await persist()}catch{return}
    if(!same()||!recaps.isConnected||busy)return;
    if(dirty){notice.textContent='Лимит сохранён. Сохрани правки и открой память заново для пересчёта.';return}
    await run(()=>load(false,true),{localRecaps:true})();
   });
   shadowKeys.onchange=async()=>{
    const desired=shadowKeys.checked,previous=s.shadowRecallKeysEnabled===true;if(busy||!same()){shadowKeys.checked=previous;return}
    let committed=false;
    await run(async()=>{story=await saveMemory(story,{type:'shadow-recall-keys',enabled:desired});committed=true;if(same()){await load();status.textContent=desired?'✧ Теневой сбор включён':'✧ Теневой сбор выключен'}})();
    if(!committed)shadowKeys.checked=previous;
   };
   temporalTravel.onchange=async()=>{
    const desired=temporalTravel.checked,previous=s.temporalTravelEnabled===true;if(busy||!same()){temporalTravel.checked=previous;return}
    let committed=false;
    await run(async()=>{story=await saveMemory(story,{type:'temporal-travel',enabled:desired});committed=true;if(same()){await load();status.textContent=desired?'✧ Путешествия во времени включены для этой истории':'✧ Путешествия во времени выключены для этой истории'}})();
    if(!committed)temporalTravel.checked=previous;
   };
   enabled.onchange=async()=>{
    const desired=enabled.checked,previous=s.mode==='chronicle'&&s.memoryPaused!==true;if(busy||!same()){enabled.checked=previous;return}
    let committed=false;
    await run(async()=>{story=await saveMemory(story,{type:'chronicle-enable',enabled:desired});committed=true;if(same()){await load();status.textContent=desired?'✧ Хроника включена для этой истории':'✧ Все слои памяти отключены для этой истории'}})();
    if(!committed)enabled.checked=previous;
   };
   note(settings,'Новый лимит применяется к незавершённому тому. Ручной диапазон, правки, сохранённую генерацию и готовые тома оставляем без изменений.');

  }
  button(settings,'Проверить бюджет и источники',run(async()=>{const r=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:story.id,revision:story.revision})});const v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка компиляции');if(!same())return;observePreview(v);const a=v.savings?.archive;status.textContent=(v.blocked?'⚠ Требуется проверка · ':'✧ Снимок собран · ')+(a?'Архив: '+a.covered+' сообщений · экономия ≈ '+(a.estimated??'не подтверждена')+' · пропущено '+a.skipped+' · '+a.notes.join(' '):'Память выключена')+' · '+(v.warnings??[]).join(' · ')}));
  const create=isBook?section(body,'Ручная книга памяти · черновик'):details(body,'✧ Ручной диапазон источников · создать черновик');
  const from=field(create,'Первое сообщение',1,'number'),to=field(create,'Последнее сообщение',Math.max(1,data.messages-s.recent),'number'),title=field(create,'Название',isBook?'Memory Book':'Том '+(s.volumes.length+1));
  note(create,'Локальный черновик диапазона из рекапов (при отсутствии рекапа — оригинал). При API-генерации Хроники используется выбранный в общих настройках источник. Никаких запросов при подготовке черновика.');
  const manual=isBook?field(create,'Текст книги (необязательно)','', 'textarea'):null;
  button(create,'Подготовить черновик',()=>action({type:isBook?'book-draft':'volume-draft',from:Number(from.value),to:Number(to.value),title:title.value,text:manual?.value})()).disabled=!isBook&&!!s.draft;
  const draft=isBook?s.bookDraft:s.draft;
  if(draft){const d=isBook?section(body,'✦ Черновик · '+draft.title):details(body,'✦ Черновик · '+draft.title);if(!isBook){d.classList.add('memory-draft-panel');d.open=!!jobState?.job||!automation?.generate('chronicle')||!!draft.generationJob;}note(d,'#'+draft.from+'–'+draft.to+' · оригиналов вместо рекапов · '+draft.fallbacks);const t=field(d,'Текст черновика',draft.text,'textarea');if(isBook)auxiliary(d,draft,t,'palimpest');else if(s.chronicleStatus?.state==='stale-draft')note(d,'⚠ Источник изменился. Текст сохранён, но генерация и применение недоступны до восстановления исходника.');else volumeControls=chronicleGenerator(d,draft,t,jobState?.job?.kind==='epoch'?{...jobState,job:null,busy:true}:jobState,shared,'chronicle',automation);button(d,'Сохранить черновик',()=>action({type:isBook?'book-edit':'draft-edit',id:draft.id,text:t.value})());const applyDraft=button(d,'Применить сохранённый черновик',()=>{if(t.value!==draft.text){status.textContent='Сначала сохрани правки черновика';return}if(!isBook&&jobState?.job?.draftId===draft.id){status.textContent='Сначала сохрани или закрой генерацию тома';return}if(draft.finish&&!['stop','STOP','end_turn','stop_sequence','done'].includes(draft.finish)&&!confirm('Генерация могла быть неполной. Продолжить применение?'))return;if(confirm('Применить этот проверенный текст? Исходные сообщения не будут удалены.'))action({type:isBook?'book-apply':'volume-apply',id:draft.id})()});applyDraft.disabled=!isBook&&s.chronicleStatus?.state==='stale-draft';if(!isBook&&draft.generationJob&&!draft.edited&&['stop','STOP','end_turn','stop_sequence','done'].includes(draft.finish)&&s.chronicleStatus?.state!=='stale-draft'&&!jobState?.job){simpleApplyDraft=button(d,'Применить завершённый том',action({type:'volume-apply',id:draft.id}));simpleApplyDraft.hidden=true;}if(!isBook){
    const linked=jobState?.job?.kind!=='epoch'&&jobState?.job?.draftId===draft.id?jobState.job:null;
    const remove=button(d,'Удалить черновик тома',run(async()=>{
     if(!confirm('Удалить черновик «'+draft.title+'»'+(linked?' и его сохранённую генерацию':'')+'? Сообщения, рекапы, факты и готовые тома останутся. Подготовку можно возобновить вручную.'))return;
     await reviseVolume('discard-draft',draft.id,{jobId:linked?.id??null});
     if(same()){await load(false,true);status.textContent='Черновик удалён. Чтобы собрать том заново, нажми «Подготовить том».'}
    },{localRecaps:true}));
    remove.disabled=!!remoteStatus?.busy||!!jobState?.error;
   }
  }
  if(!isBook&&jobState?.job&&jobState.job.kind!=='epoch'&&!draft)chronicleGenerator(body,null,null,jobState,shared,'chronicle',automation);
  if(isBook){if(s.book){const c=details(body,'Активная книга · '+s.book.title);note(c,s.book.text)}for(const b of s.bookVersions){const c=details(body,'Версия · '+b.title+' · '+b.approvedAt);note(c,b.text);button(c,'Восстановить версию',action({type:'book-restore',id:b.id}))}}
  else{
   const archive=details(body,'✧ Тома Хроники · '+s.volumes.length,'volumes');const volumeCards=new Map(),volumeExtractors=new Map();const capsules=new Map((s.capsules??[]).map(c=>[c.volume,c]));mountMemoryPages(archive,s.volumes,(v,page)=>{const c=details(page,v.title+' · #'+v.from+'–'+v.to,'record:'+v.id);volumeCards.set(v.id,c);if(v.evidenceWarning)note(c,'Том сохранён. Проверь извлечение кандидатов в настройках этого тома.');lazyNote(c,v.text);for(const {label,handler} of volumeExtractors.get(v.id)??[])button(c,label,handler);const capsule=capsules.get(v.id),edit=details(c,'✧ Stable backbone · '+(capsule?'reviewed':'полный том сохранён')),backbone=field(edit,'Проверенная основа повествования',capsule?.text??'','textarea'),pins=field(edit,'Защищённые точные фрагменты (по одному на строку)',capsule?.pins?.join('\n')??'','textarea');note(edit,'Сохрани все ключевые события, невыполненные обязательства, границы осведомлённости и причинно-следственные связи. Тома с пометками о секретах не сжимаются. Точные фрагменты должны дословно встречаться в полном томе.');button(edit,'Утвердить основу',()=>{if(confirm('Подтверди, что проверила полный том, а основа сохраняет существенные факты и секреты. Полный том останется в архиве.'))action({type:'stable-capsule',volume:v.id,signature:data.volumeSignatures?.[v.id],text:backbone.value,pins:pins.value.split('\n').filter(x=>x.trim()),reviewed:true})()});if(capsule)button(edit,'Восстановить полный том',action({type:'stable-remove',volume:v.id}));if(v.evidenceRetry===true)note(c,'✧ Повторное извлечение доступно вручную, если диапазон ещё не обработан. Сам том сохранён.');button(c,'Удалить том',()=>{if(busy||remoteStatus?.busy)return;if(confirm('Удалить том и всю его автоматически извлечённую память (Genesis, Anima, ECHO, Nomina, Psyche, Lacuna, кандидатов, карантин и связанные записи)? Также будет удалена автопамять ранее удалённых томов, если ВСЕ её источники точно находятся в этом томе. Оригинальные сообщения и независимые записи останутся. API-запрос не выполняется.'))action({type:'volume-remove',id:v.id,resetEvidence:true})()})})
   const epochs=details(body,'✧ Epochs · '+s.epochs.length,'epochs');
   const activeJob=jobState?.job;
   const pending=s.epochConfig?.enabled===true?s.epochs.filter(e=>!e.distillation&&!e.distillationDraft):[];
   if(pending.length){note(epochs,'✦ '+pending.length+' эпох ожидают проверенного сжатия. До подтверждения запрос к API не отправляется.');epochs.open=true}
   if(activeJob?.kind==='epoch'||s.epochs.some(e=>e.distillationDraft))epochs.open=true;
   if(activeJob?.kind==='epoch'&&!s.epochs.some(e=>e.id===activeJob.draftId))chronicleGenerator(epochs,null,null,jobState,shared,'epoch',automation);
   for(const e of s.epochs){
    const group=details(epochs,e.title+' · '+e.volumes.length+' томов'+(e.distillation?' · проверенное сжатие':''),'record:'+e.id);
    if(e.id===pending[0]?.id||e.distillationDraft||activeJob?.kind==='epoch'&&activeJob.draftId===e.id)group.open=true;
    const members=e.volumes.map(id=>s.volumes.find(v=>v.id===id)).filter(Boolean);
    const partitions=members.map(v=>epochProtectionFor(v.text,epochProtectionVersion(e))),eligible=members.length===e.volumes.length&&members.length>=2&&partitions.every(Boolean),protectedCount=eligible?partitions.reduce((n,p)=>n+p.pins.length,0):0;
    if(protectedCount){const protectedPanel=details(group,'✧ Защищённые оригиналы · '+protectedCount);note(protectedPanel,'Эти фрагменты сохраняются дословно с ограничениями знания и включаются в расчёт экономии. Защищённая эпоха требует явного утверждения; обычные завершённые эпохи применяются автоматически при включённой настройке.');for(let i=0;i<members.length;i++)for(const pin of partitions[i].pins){const part=details(protectedPanel,members[i].title+' · '+pin.kind);lazyNote(part,pin.text)}}
    if(!eligible)note(group,'Эпоху нельзя безопасно сжать: отсутствуют тома или разметка секретов неоднозначна. Полные тома сохранены.');
    const original=details(group,'✧ Исходные тома · Deep Archive');for(const v of members){const part=details(original,v.title+' · #'+v.from+'–'+v.to);lazyNote(part,v.text)}
    button(group,'Расформировать эпоху',()=>{if(confirm('Убрать только объединение и синтез эпохи? Все исходные тома и факты сохранятся.'))action({type:'epoch-remove',id:e.id})()});
    if(e.distillation){const review=details(group,'Утверждённое сжатие эпохи');note(review,e.distillation.text);button(review,'Восстановить полные тома',()=>{if(confirm('Вернуть все исходные тома в промпт? Оригинальные сообщения истории останутся нетронутыми.'))action({type:'stable-epoch-restore',epoch:e.id})()})}
    if(e.distillationDraft){
     const draft=details(group,'✦ Проверить черновик эпохи');draft.open=true;
     const t=field(draft,'Сжатие эпохи',e.distillationDraft.text,'textarea');
     if(e.distillationDraft.chronos?.matches)note(draft,'⚠ Chronos: возможное повторение защищённого текста · строки '+e.distillationDraft.chronos.matchedLines.join(', ')+'. Проверь права знаний. Это буквальное совпадение, не семантический вердикт.');
     const before=members.reduce((n,v)=>n+v.text.length,0);note(draft,'Исходный текст: '+before+' characters · draft: '+e.distillationDraft.text.length+' символов. Точную экономию токенов рассчитывает Spectrum.');
     const approve=button(draft,'Утвердить проверенную эпоху',()=>{if(confirm('Проверь хронологию, отношения, обязательства и границы осведомлённости. Заменить полные тома в промпте этим сжатием? Оригиналы останутся доступны.'))action({type:'stable-epoch-approve',epoch:e.id,signature:e.distillationDraft.signature,text:t.value,reviewed:true})()});
     if(!epochReview)epochReview={approve,protectedCount,eligible,title:e.title,draft};
     button(draft,'Удалить черновик сжатия',()=>{if(confirm('Удалить этот черновик? Утверждённый архив не изменится.'))action({type:'stable-epoch-discard',epoch:e.id})()});
    }
    const ownJob=activeJob?.kind==='epoch'&&activeJob.draftId===e.id;
    if(ownJob||s.epochConfig?.enabled===true&&eligible){
     const state=activeJob&&!ownJob?{...jobState,job:null,busy:true}:jobState;
     const controls=chronicleGenerator(group,{id:e.id,text:e.distillationDraft?.text??'',title:e.title,protectedEpoch:protectedCount>0},null,state,shared,'epoch',automation);
     if(ownJob)activeEpochControls=controls;
     if(!epochOffer&&!e.distillation&&!e.distillationDraft&&!activeJob&&eligible)epochOffer={id:e.id,controls};
     if(ownJob&&controls?.recover)recoveryOffer={id:activeJob.id,button:controls.commit};
    }
   }if(s.volumes.length){const title=field(epochs,'Название эпохи'),choices=s.volumes.map(v=>[v.id,field(epochs,v.title,false,'checkbox')]);button(epochs,'Создать эпоху',()=>action({type:'epoch',title:title.value,volumes:choices.filter(([,i])=>i.checked).map(([id])=>id)})())}
   const live=details(body,'✧ Live State · текущая сцена');note(live,'Локальное чтение последнего активного хедера; не архивируется и не требует API.');if(data.liveState){note(live,'Сообщение #'+data.liveState.message);for(const [k,v] of Object.entries(data.liveState.fields))note(live,k+' · '+v)}else note(live,'В последнем ответе нет распознанного mobile_header.');
   const evidence=details(body,'✧ Подробности памяти · Genesis / Anima');
   button(evidence,'✦ Очистить автопамять удалённых томов',()=>{if(confirm('Удалить оставшиеся автоматически созданные записи и отметки извлечения, которые принадлежат уже удалённым томам? Независимые записи и оригинальные сообщения сохранятся.'))action({type:'volume-evidence-cleanup',resetEvidence:true})()});
   note(evidence,'Genesis / Anima: '+(s.evidenceConfig?.genesis??(s.mode!=='off')?'Genesis включён':'Genesis выключен')+' · '+(s.evidenceConfig?.anima??(s.mode!=='off')?'Anima включена':'Anima выключена')+' · общие переключатели выше.');
   note(evidence,'Модули независимы от архивных томов. Проверенная цитата подтверждает источник, а не автоматически истинность интерпретации. Только подтверждённые записи попадают в контекст.');
   if(shared)for(const plan of plans){
    const {ranges,batchRecovery,count}=extractionGroup(plans,plan),{manualOnly}=plan;
    const rangeLabel=ranges.map(p=>'#'+p.from+(p.to===p.from?'':'–'+p.to)).join(', ');
    const extractNext=run(async automated=>{
     if(auditReceipt)throw Error('Сначала примени уже оплаченный вердикт без API.');
     const connection=chronicleConnection(shared.profile.value,story.id);if(!connection)throw Error('Выбери API-профиль Хроники');
     if(automated&&manualOnly)return;
     if(!simpleChain&&!confirm((manualOnly?'Этот диапазон уже запрашивался или был обработан не полностью. Повтор — отдельный платный запрос. ':'')+'Извлечь Genesis и Anima из оставшихся сообщений тома ('+count+' · '+rangeLabel+')? Сначала пробуем весь пакет; остаток потребует отдельного разрешения только при нехватке бюджета. '+(auditorSetting()==='manual'?'Факты требуют ручного утверждения.':'Astral Auditor выполнит дополнительный запрос и применит проверенные факты.')+''))return;
     if(automated&&!claimAutomaticAttempt(localStorage,story.id,'extract:'+plan.kind+':'+plan.signature))throw Error('Автоизвлечение уже запрашивалось для этого диапазона. Проверь состояние или запусти вручную.');
     const expected={...story};setStream(new AbortController());status.textContent='✧ Genesis / Anima · извлечение кандидатов…';
     try{const v=await evidenceRequest({story:expected.id,revision:expected.revision,automatic:automated,deferAudit:true,batchRecovery,signature:plan.signature,kind:plan.kind,from:plan.from,to:plan.to,context:Number(shared.context.value),maxOutput:Number(shared.maxOutput.value),memoryReasoning:shared.memoryReasoning(),prompt:'',mnemonic:true,connection});if(!same()||currentStory()?.revision!==expected.revision)return;story=await adoptMemoryRevision(expected,v.revision);if(same()){const fresh=await load(),remaining=memoryExtractionPlans(fresh,localStorage,story.id).next;status.textContent=v.report?.incomplete?'✧ Извлечение завершено с замечаниями: часть предложений не прошла проверку источников. Принятые кандидаты сохранены. Повтор доступен в расширенных настройках.':remaining?'✧ Пакет #'+v.range.from+'–'+v.range.to+' сохранён · осталось #'+remaining.from+'–'+remaining.to+(v.auditStatus==='deferred'?' · аудит отложен: '+v.auditError:''):v.auditStatus==='completed'?'✧ Astral Auditor · проверенные записи применены':v.auditStatus==='deferred'?'✧ Аудит отложен · '+v.auditError:v.auditStatus==='partial'?'✧ Astral Auditor · осталось '+v.auditPending+' кандидатов':'✧ Извлечение завершено · кандидаты готовы к проверке'+(v.report?.rejectedProposals?' · отклонено предложений: '+v.report.rejectedProposals:'')}}finally{setStream(null)}
    });
    const quick=button(evidence,(manualOnly?'✦ Повторить извлечение (вручную) · #':'✦ Извлечь факты из тома · #')+plan.from+'–'+plan.to,extractNext);if(plan===nextExtraction)extractButton=quick;const label=(manualOnly?'✦ Перегенерировать кандидатов · #':'✦ Извлечь кандидатов · #')+plan.from+'–'+plan.to;const actions=volumeExtractors.get(plan.volume)??[];actions.push({label,handler:extractNext});volumeExtractors.set(plan.volume,actions);const owner=volumeCards.get(plan.volume);if(owner)button(owner,label,extractNext);
    if(plan===plans[0])stopButton(evidence,'Остановить Evidence / Auditor');
    // Separate extraction is a manual recovery path only. Normal generation bundles candidates with the volume.
    if(manualOnly)note(evidence,'Повтор для '+rangeLabel+' доступен вручную и расходует квоту API. Принятые записи сохранены.');
   }
   const latestVolume=s.volumes.at(-1);
   if(shared&&s.mode==='chronicle'&&s.evidenceConfig?.anima!==false&&latestVolume&&latestVolume.source?.length<=200&&!plans.length){
    const owned=[...s.facts,...s.candidates,...(s.evidenceQuarantine??[])].filter(c=>c.kind==='anima'&&c.volumeId===latestVolume.id);
    if(!owned.length){
     note(evidence,'Последний том не содержит записей Anima. Если в нём были значимые договорённости или изменения, их можно извлечь отдельно.');
     button(evidence,'✦ Восстановить Anima последнего тома',run(async()=>{
      const connection=chronicleConnection(shared.profile.value,story.id);if(!connection)throw Error('Выбери API-профиль Хроники');
      if(!confirm('Извлечь только Anima из #'+latestVolume.from+'–'+latestVolume.to+' по рекапам, не пересжимая том? Это отдельный API-запрос'+(auditorSetting()==='manual'?'. Кандидаты требуют проверки.':'. Кандидаты войдут в общий пакет аудита.')+' Продолжить?'))return;
      const expected={...story};setStream(new AbortController());status.textContent='✧ Anima · восстановление состояний…';
      try{
       const v=await evidenceRequest({story:expected.id,revision:expected.revision,kind:'anima',deferAudit:true,repairAnimaVolume:latestVolume.id,from:latestVolume.from,to:latestVolume.to,context:Number(shared.context.value),maxOutput:Number(shared.maxOutput.value),memoryReasoning:shared.memoryReasoning(),connection});
       if(!same()||currentStory()?.revision!==expected.revision)return;
       story=await adoptMemoryRevision(expected,v.revision);if(same()){await load();status.textContent=v.auditStatus==='deferred'?'✧ Anima сохранена кандидатами · '+v.auditError:v.auditStatus==='partial'?'✧ Anima · осталось проверить '+v.auditPending:v.auditStatus==='completed'?'✧ Anima · проверка завершена':'✧ Anima · извлечение завершено'}
      }finally{setStream(null)}
     }));
     stopButton(evidence,'Остановить восстановление Anima');
    }
   }
   const extract=details(evidence,'✦ Извлечь кандидатов · независимая модель');
   const key='starlight-evidence-profile:'+story.id;let pref={};try{pref=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
   const xKind=select(extract,'Модуль извлечения',[['both','Genesis + Anima'],['genesis','Genesis'],['anima','Anima']],'both');
   const xFrom=field(extract,'Начальное сообщение',Math.max(1,data.messages-39),'number'),xTo=field(extract,'Конечное сообщение',data.messages,'number');
   const profile=select(extract,'Профиль Evidence',[['','Выбери профиль'],...auxiliaryProfiles().map(p=>[p.id,p.name+' · '+p.model])],pref.profile||'');
   const ctx=field(extract,'Контекст',pref.context??100000,'number'),out=field(extract,'Max output',pref.output??8192,'number'),custom=field(extract,'Дополнительный промпт',pref.prompt||'','textarea');
   const mnemonic=field(extract,'Mnemonic Constellations · search hints',pref.mnemonic??true,'checkbox');
   note(extract,'До 200 сообщений за запрос, оригиналы с активными свайпами. Без RP-пресета. Отправка расходует квоту только после подтверждения. Результат сохраняется кандидатами и ASK, не фактами.');
   note(extract,'Травмирующие события: сохраняются только нейтральные факты и подтверждённые последствия, без подробностей. Выбирай сообщения с неэксплицитным упоминанием события или его последствий. Отклонённые записи не восстанавливаются автоматически; проверка Astral Auditor сохраняется.');
   button(extract,'Извлечь кандидатов',run(async()=>{
    const connection=auxiliaryConnection(profile.value);if(!connection)throw Error('Выбери отдельный профиль');
    if(!confirm('Отправить выбранные оригиналы сообщений вспомогательной модели?'))return;
    const expected={...story},opts={profile:profile.value,context:Number(ctx.value),output:Number(out.value),prompt:custom.value,mnemonic:mnemonic.checked};
    try{localStorage.setItem(key,JSON.stringify(opts))}catch{}
    setStream(new AbortController());status.textContent='✧ Извлечение Evidence…';
    try{
     const v=await evidenceRequest({story:expected.id,revision:expected.revision,kind:xKind.value,from:Number(xFrom.value),to:Number(xTo.value),context:opts.context,maxOutput:opts.output,prompt:opts.prompt,mnemonic:opts.mnemonic,connection});
     
     if(!same()||currentStory()?.revision!==expected.revision)return;
     story=await adoptMemoryRevision(expected,v.revision);if(same()){await load();status.textContent='✧ Кандидаты сохранены · проверь Evidence и ASK'}
    }finally{setStream(null)}
   }));
   stopButton(extract,'Остановить запрос');
   const categories=['event','relationship','obligation','object','secret','world','location','time','weather','atmosphere','scene','condition','quote','divergence','other'];
   const scopes=['current','flashback','dream','meanwhile','interlude','alternate','unknown'];
   const names=t=>t.split(',').map(x=>x.trim()).filter(Boolean);
   function mnemonicEditor(host,c){const d=details(host,'✧ Mnemonic Constellations · поисковые ассоциации');note(d,'Необязательные двуязычные метаданные JSON, только для поиска. Поле refs должно содержать номер исходного сообщения, а не других сообщений. Знания и состояния не меняются.');const input=field(d,'Метаданные резонанса',c?.resonance?JSON.stringify(c.resonance,null,2):'','textarea');input.rows=4;for(const warning of c?.resonanceWarnings??[])note(d,warning);return {d,collect:()=>{const t=input.value.trim();if(!t)return null;try{const v=JSON.parse(t);if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v}catch{throw Error('Некорректный JSON резонанса')}}}}
   function supportEditor(host,c){const d=details(host,'✧ Дополнительные точные источники');note(d,'До 7 более ранних сообщений. Основным источником должно быть самое позднее. Каждая цитата должна точно совпадать с источником; не объединяй разные события или временные линии.');const input=field(d,'Подтверждающие цитаты',c?.support?.length?JSON.stringify(c.support.map(({message,quote})=>({message,quote})),null,2):'','textarea');input.rows=3;input.placeholder='[{"message": 1, "quote": "Exact quotation"}]';return {d,collect:()=>{const t=input.value.trim();if(!t)return [];try{const v=JSON.parse(t);if(!Array.isArray(v))throw Error();return v}catch{throw Error('Некорректный JSON подтверждающих цитат')}}}}
   function candidateEditor(host,c){
    const kind=select(host,'Модуль',[['genesis','Genesis'],['anima','Anima'],['entity','Имя / алиасы']],c?.kind??'genesis');kind.disabled=!!c;
    const message=field(host,'Номер сообщения',c?.message??1,'number'),quote=field(host,'Точная цитата',c?.quote??'','textarea'),fact=field(host,'Запись памяти',c?.text??'','textarea');
    const category=select(host,'Категория',categories.map(v=>[v,v]),c?.category??'other'),scope=select(host,'Временной контекст',scopes.map(v=>[v,v]),c?.scope??'unknown');
    const slot=field(host,'Ключ Anima (например location или relationship:entityID)',c?.slot??''),due=field(host,'Срок обязательства (как в источнике)',c?.due??'');
    const hidden=field(host,'HIDDEN · скрытый факт',c?.hidden??false,'checkbox'),knows=field(host,'Кто знает (через запятую)',(c?.knows??[]).join(', '));
    const en=field(host,'Имя EN',c?.entity?.en??''),ru=field(host,'Имя RU',c?.entity?.ru??''),ae=field(host,'Aliases EN',(c?.entity?.aliases_en??[]).join(', ')),ar=field(host,'Aliases RU',(c?.entity?.aliases_ru??[]).join(', '));
    const hint=mnemonicEditor(host,c),support=supportEditor(host,c);
    const toggle=()=>{const entity=kind.value==='entity';hint.d.hidden=support.d.hidden=entity;for(const el of [en,ru,ae,ar])el.parentElement.hidden=!entity;for(const el of [fact,category,scope,due,hidden,knows])el.parentElement.hidden=entity;slot.parentElement.hidden=kind.value!=='anima'};
    kind.onchange=toggle;toggle();
    return ()=>({kind:kind.value,message:Number(message.value),quote:quote.value,text:fact.value,category:kind.value==='entity'?'other':category.value,scope:kind.value==='entity'?'unknown':scope.value,slot:kind.value==='anima'?slot.value:'',due:kind.value==='entity'?'':due.value,hidden:kind.value==='entity'?false:hidden.checked,knows:kind.value==='entity'?[]:names(knows.value),en:en.value,ru:ru.value,aliases_en:names(ae.value),aliases_ru:names(ar.value),resonance:kind.value==='entity'?null:hint.collect(),support:kind.value==='entity'?[]:support.collect()});
   }
   const createEvidence=details(evidence,'＋ Кандидат вручную'),collect=candidateEditor(createEvidence,null);
   button(createEvidence,'Создать кандидата',()=>{try{const c=collect();action({type:'evidence-batch',from:c.message,to:c.message,items:[c],origin:'manual'})()}catch(e){status.textContent=e.message}});
   const auditorPanel=details(evidence,'✧ Astral Auditor · '+s.facts.length+' verified','auditor');
   note(auditorPanel,'Независимый смысловой аудит использует компактные рекапы и точные цитаты источников. Большие пакеты делятся локально, без автоматического повторного платного запроса. Записи в карантине и отклонённые записи не попадают в промпт. Точные дубли Genesis могут объединяться; исторические записи Anima сохраняются.');
   if(auditReceipt)note(auditorPanel,'Сначала примени сохранённый вердикт в панели памяти. Новый платный аудит заблокирован, пока он сохранён.');
   if(!auditReceipt&&shared&&pendingAudit.length&&!pendingRecovery.length&&auditorSetting()!=='manual'){
    const awaitingConsent=needsAuditConsent(),autoOffer=automaticAuditOffer(s,{awaitingConsent});
    if(awaitingConsent)note(auditorPanel,'Следующий платный запрос только с твоего разрешения. Все полученные решения уже сохранены; оставшиеся кандидаты не потеряны.');
    const executeAudit=async(automated,shortcut=false)=>{
     const connection=chronicleConnection(shared.profile.value,story.id);if(!connection)throw Error('Выбери API-профиль Хроники');
     const held=needsAuditConsent();
     if(automated&&(held||!autoOffer||!evidenceAutomation()))return;
     if(!automated&&!simpleChain&&(held||!shortcut&&automation.ask())&&!confirm('Отправить один запрос аудита для всех оставшихся кандидатов ('+pendingAudit.length+')? Если ответ не вместится, решения сохранятся, а следующий запрос потребует нового разрешения.'))return;
     if(automated&&!claimAutomaticAttempt(localStorage,story.id,autoOffer.key))throw Error('Этот набор кандидатов уже отправлялся автоматически.');
     if(!holdAuditConsent(localStorage,story.id))throw Error('Не удалось сохранить защиту от повторного платного запроса.');
     const controller=new AbortController();setStream(controller);status.textContent='✧ Astral Auditor · весь пакет…';
     try{
      const expected={...story};
      const v=await evidenceRequest({story:expected.id,revision:expected.revision,auditOnly:true,...(automated?{automaticVolumeAudit:true}:{}),context:Number(shared.context.value),maxOutput:Number(shared.maxOutput.value),memoryReasoning:shared.memoryReasoning(),connection});
      if(!same()||currentStory()?.revision!==expected.revision)return;
      const complete=v.auditStatus==='no-candidates'||v.auditStatus==='completed'&&v.auditPending===0;
      auditCompleted=complete;
      story=await adoptMemoryRevision(expected,v.revision);
      // Keep the durable hold until successful adoption. On partial/error the
      // next request is a new explicit click, not a loop or background offer.
      if(complete){releaseAuditConsent(localStorage,story.id);serverAuditHeld=false;}
      const fresh=await load();
      status.textContent=(v.auditStatus==='partial'?'✧ Astral Auditor · требуется разрешение на следующий запрос · осталось '+v.auditPending:'✧ Astral Auditor · '+v.auditStatus)+(v.auditSent!==undefined?' · отправлено '+v.auditSent+' · решений '+v.auditVerdicts+' · обработано '+v.auditProcessed:'')+(v.auditError?' · '+v.auditError:'')+(v.auditInvalidVerdicts?.length?' · неверная схема: '+v.auditInvalidVerdicts.length+' (оставлены на повтор: '+v.auditInvalidVerdicts.slice(0,10).map(x=>'#'+x.index+' '+x.field).join(', ')+')':'')+(v.auditFinish?' · finish: '+v.auditFinish:'')+(v.auditMissingVerdicts?' · модель пропустила решений: '+v.auditMissingVerdicts:'')+(v.auditUnsent?' · не поместилось в input: '+v.auditUnsent:'')+(v.auditLimited?' · лимит ответа':'')+(v.auditBudget?' · input ≈ '+v.auditBudget.estimated+(v.auditBudget.inputLimit?' / '+v.auditBudget.inputLimit:'')+(v.auditBudget.format?' · '+v.auditBudget.format:'')+' · output '+(v.auditUsage?.completion_tokens??'—')+' · '+v.auditBudget.method:'');
      if(v.auditBudget?.sectionBytes){const labels={records:'хронология',evidence:'доказательства',candidates:'кандидаты',registry:'имена',existing:'прежние факты',restricted:'скрытые факты',instruction:'инструкция',graphEarlier:'связи',omittedTimeline:'пропуски'};const parts=Object.entries(v.auditBudget.sectionBytes).filter(([,n])=>n>=1024).sort((a,b)=>b[1]-a[1]).map(([k,n])=>(labels[k]??k)+' '+(n/1024).toFixed(1)+' КиБ');const attempts=(v.auditBudget.attempts??[]).filter(a=>a.count===v.auditSent+(v.auditUnsent??0));status.textContent+=' · пакет: '+parts.join(', ')+(attempts.length?' · весь пакет '+attempts.at(-1).count+' ≈ '+Math.min(...attempts.map(a=>a.estimated))+' токенов':'');}
      const remaining=memoryExtractionPlans(fresh,localStorage,story.id).next;if(complete&&remaining)status.textContent+=' · аудит пакета завершён, извлечение ещё не завершено: #'+remaining.from+'–'+remaining.to;
     }finally{setStream(null)}
    };
    const auditButton=reviewButton=button(auditorPanel,'✦ Проверить память · '+pendingAudit.length,run(executeAudit));
    reviewShortcut=run(()=>executeAudit(false,true),{singleAudit:true});
    quickAuditPending=pendingAudit.length;auditCompleted=false;
    if(autoOffer&&evidenceAutomation()){
     evidenceOffers.unshift({id:autoOffer.key,attemptKey:autoOffer.key,button:auditButton});
     if(automaticAttemptSeen(localStorage,story.id,autoOffer.key))note(auditorPanel,'Этот пакет уже запрашивался. Автоматический платный повтор заблокирован; продолжи кнопкой проверки.');
    }
   }
   const ledger=details(evidence,'✧ Astral Ledger · диагностика');
   note(ledger,'Журнал и отчёты аудита остаются в локальном хранилище. Отдельный экспорт журнала не изменяет память, не требует API и не заменяет полный резервный экспорт.');
   const auditCount=data.pagedCollections?.evidenceAuditLog??(s.evidenceAuditLog??[]).length;
   note(ledger,'Вердиктов в журнале: '+auditCount+' · Карантин: '+(s.evidenceQuarantine??[]).length);
   button(ledger,'Экспорт журнала и доказательств',run(async()=>{const full=await fullExport(data),m=full.memory;if(same())download({story:full.story,revision:full.revision,kind:'astral-ledger',facts:m.facts,candidates:m.candidates,quarantine:m.evidenceQuarantine,log:m.evidenceAuditLog,report:m.evidenceReport,checks:m.evidenceChecks})}));
   const quarantined=sortQuarantineNewest(s.evidenceQuarantine??[]);
   const recoveryPending=pendingRecovery,recoverable=quarantined.filter(c=>c.origin==='model'&&['quarantine','reject'].includes(c.audit?.status)&&(['genesis','anima','unclassified'].includes(c.kind)||c.kind==='entity'&&c.nominaProof));
   if(quarantined.length&&!s.candidates.length&&!pendingAudit.length&&!recoveryPending.length&&!auditReceipt&&s.mode==='chronicle'&&!s.memoryPaused&&!remoteStatus?.busy){
    const host=dashboardActions??auditorPanel,file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;file.dataset.offlineReview='true';host.append(file);
    const offline=button(host,'✦ Импорт проверенных решений · без API',()=>file.click());
    file.addEventListener('change',run(async()=>{
     const chosen=file.files?.[0];file.value='';if(!chosen)return;
     if(chosen.size>150000)throw Error('Слишком большой файл проверенных решений.');
     let pack;try{pack=JSON.parse(await chosen.text())}catch{throw Error('Некорректный JSON пакета.')}
     if(pack?.schema!=='starlight-offline-evidence-review-v1'||pack.story!==story.id||!Array.isArray(pack.items)||!pack.items.length)throw Error('Пакет не относится к этой истории.');
     if(!confirm('Применить '+pack.items.length+' проверенных решений из файла? Оригиналы, все прежние факты и права доступа будут проверены локально. API-запросов не будет.'))return;
     const expected={...story};story=await saveMemory(expected,{type:'evidence-import-offline-review',package:pack});if(!same())return;
     const fresh=await load();if(!fresh)return;
     status.textContent='✧ Проверенные решения применены · '+pack.items.length+' · карантин '+(fresh.memory.evidenceQuarantine?.length??0)+' · без API';
     storedStatus=status.textContent;syncOverview();
    },{singleAudit:true}));
    offline.title='Импорт файла независимой ручной проверки только для этой истории и точных оригиналов.';
   }
   if(!auditReceipt&&shared&&auditorSetting()!=='manual'&&s.mode==='chronicle'&&!s.memoryPaused&&!remoteStatus?.busy&&!jobState?.error&&(recoveryPending.length||!pendingAudit.length&&recoverable.length)){
    const recover=run(async()=>{
     let toReview=recoverable.length;
     if(!recoveryPending.length){
      // Try only source-bound local maintenance first. This cannot queue
      // an audit or send anything to an API, even when no profile is set.
      operation={text:'Карантин · локальная проверка',stopping:false};outcome=null;syncOverview();
      story=await saveMemory(story,{type:'evidence-rescue-exact'});if(!same())return;
      const fresh=await load(false,true);if(!fresh)return;
      toReview=(fresh.memory.evidenceQuarantine??[]).filter(c=>c.origin==='model'&&['quarantine','reject'].includes(c.audit?.status)&&(['genesis','anima','unclassified'].includes(c.kind)||c.kind==='entity'&&c.nominaProof)).length;
      if(!toReview){status.textContent='✧ Локальная проверка завершена · без API'+(fresh.memory.evidenceQuarantine?.length?' · ручных записей '+fresh.memory.evidenceQuarantine.length:' · карантин пуст');storedStatus=status.textContent;return}
     }
     const connection=chronicleConnection(shared.profile.value,story.id);
     if(!connection){revealStatus(true);throw Error('Выбери профиль API для Хроники.')}
     if(!confirm('Карантин: '+(recoveryPending.length||toReview)+' записей требуют независимой проверки. Отправить платный запрос по оригиналам? Следующие пакеты только при успешном прогрессе; ошибка или отсутствие прогресса остановит проверку.'))return;
     if(!holdAuditConsent(localStorage,story.id))throw Error('Не удалось сохранить защиту платного запроса.');
     reviewing=false;
     operation={text:'Astral Recovery · подготовка оригиналов',stopping:false};outcome=null;syncOverview();revealStatus(true);
     let remaining=recoveryPending.length,priorQuarantine=quarantined.length;
     if(!remaining){
      story=await saveMemory(story,{type:'evidence-requeue-recovery'});if(!same())return;
      const fresh=await load();remaining=fresh?.memory?.candidates?.filter(c=>c.recoveryPending===true).length??0;priorQuarantine=fresh?.memory?.evidenceQuarantine?.length??priorQuarantine;
      if(!remaining){releaseAuditConsent(localStorage,story.id);status.textContent='✧ Recovery · нет доступных источников; карантин сохранён';return}
     }
     const controller=new AbortController();setStream(controller);const total=remaining;let batches=0,accepted=0,returned=0,technical=0,quarantineCount=null,problem='',cacheInfo='',batchBudget=null;
     try{
      while(remaining>0&&!controller.signal.aborted&&same()){
       const previous=remaining,expected={...story};status.textContent='✧ Astral Recovery · осталось '+remaining+' из '+total+' · пакет '+(batches+1);
       const v=await evidenceRequest({story:expected.id,revision:expected.revision,auditOnly:true,recoveryOnly:true,context:Number(shared.context.value),maxOutput:Number(shared.maxOutput.value),memoryReasoning:shared.memoryReasoning(),connection});
       if(!same()||currentStory()?.revision!==expected.revision)return;
       story=await adoptMemoryRevision(expected,v.revision);batches++;accepted+=v.auditAccepted??0;returned+=v.auditReturned??0;technical+=v.auditTechnicalFailures??0;batchBudget=v.auditBudget??batchBudget;cacheInfo=v.auditBudget?.preparationCache??cacheInfo;
       const fresh=await load();remaining=fresh?.memory?.candidates?.filter(c=>c.recoveryPending===true).length??previous;quarantineCount=fresh?.memory?.evidenceQuarantine?.length??quarantineCount;
       if(!remaining){releaseAuditConsent(localStorage,story.id);serverAuditHeld=false;if(v.auditError)problem=v.auditError;break}
       if(v.auditStatus!=='partial'||v.auditProgress!==true||remaining>=previous||v.auditInvalidVerdicts?.length||v.auditError){problem=v.auditError||v.report?.results?.find(r=>r.status==='error')?.reason||'нет полного корректного прогресса';break}
      }
      status.textContent='✧ Astral Recovery · обработано '+(total-remaining)+' из '+total+' · подтверждено '+accepted+' · возвращено в карантин '+returned+' (из них технических '+technical+')'+' · запросов '+batches+' · кандидатов осталось '+remaining+(quarantineCount===null?'':' · всего в карантине '+quarantineCount+' (до этого прохода '+priorQuarantine+')')+(batchBudget?' · последний вход ≈'+batchBudget.estimated+' / '+batchBudget.inputLimit+'t · '+batchBudget.method:'')+(cacheInfo?' · источники: '+({'packet-hit':'готовый пакет','archive-hit':'из кеша архива','miss':'собраны'}[cacheInfo]??cacheInfo):'')+(problem?' · остановлено: '+problem:'')+(controller.signal.aborted?' · остановлено пользователем':'');
      storedStatus=status.textContent;syncOverview();
     }finally{setStream(null)}
    },{singleAudit:true});
    button(auditorPanel,'✦ '+(recoveryPending.length?'Продолжить Astral Recovery · '+recoveryPending.length:'Astral Recovery · проверить весь карантин · '+recoverable.length),recover);
    if(dashboardActions){quickAuditRecovery=recoveryPending.length?'resume':'start';quickAuditPending=recoveryPending.length||recoverable.length;quickAuditQuarantined=quarantined.length;quickAuditBlocked=!!jobState?.error;quickAuditButton=button(dashboardActions,'',recover);quickAuditButton.className='chronicle-audit-shortcut';quickAuditButton.dataset.memoryCheckpoint='true';quickAuditButton.title='Сверка по указанным оригиналам · следующие пакеты только при успешном прогрессе';syncAuditShortcut();}
   }
   const decisions=(d,c,quarantine=true)=>{
     const reportKind=quarantine?'quarantine-review':'review',actionType=quarantine?'evidence-quarantine-review':'evidence-review',retained=quarantine?'Запись осталась в карантине. ':'Кандидат не подтверждён. ';
     const feedback=el('p','panel-note quarantine-feedback'),sources=el('div','quarantine-originals');
     feedback.setAttribute('role','status');
     const proofs=[];
     const original=button(d,'Выбрать цитату из оригинала',async()=>{
      const expected={...story};original.disabled=true;
      try{
       const r=await fetch('/api/stories/'+expected.id+'/quarantine-sources?revision='+expected.revision+'&candidate='+encodeURIComponent(c.id),{headers:{'X-Starlight-Import':'1'}});
       const data=await r.json();if(!r.ok)throw Error(data.error||'Не удалось открыть оригинал');
       if(!same()||!d.isConnected||story.revision!==expected.revision)return;
       if(data.story!==story.id||data.revision!==expected.revision||data.candidate!==c.id||!data.missing?.length)throw Error('Источник изменился. Открой память заново.');
       for(const {message,text} of data.missing){
        const source=field(sources,'Оригинал #'+message,text,'textarea');source.readOnly=true;
        const quote=field(sources,'Цитата #'+message,'','textarea');quote.rows=2;quote.maxLength=16000;
        const use=button(sources,'Взять выделенное',()=>{
         const selection=source.value.slice(source.selectionStart,source.selectionEnd);
         if(!selection.trim()||selection.length>16000){feedback.textContent='Выдели фрагмент до 16 000 символов.';return}
         quote.value=selection;
        });
        quote.parentElement.before(use);
        proofs.push({message,quote,text});
       }
       original.hidden=true;feedback.textContent='Выдели подтверждающие слова в каждом оригинале или вставь их в поле цитаты. Затем подтверди запись.';
      }catch(e){feedback.textContent=e.message;original.disabled=false}
     });
     original.hidden=true;
     function showError(reason,needsOriginal=false){
      feedback.textContent=retained+reason;
      original.hidden=!needsOriginal||proofs.length>0;
     }
     const last=s.evidenceReport?.kind===reportKind&&s.evidenceReport.results?.find(x=>x.id===c.id);
     if(last?.status==='error')showError(last.reason,last.needsOriginal);
     const decide=decision=>async()=>{
      if(busy||remoteStatus?.busy||!same()||!d.isConnected)return;
      const approve=decision==='approve',item={id:c.id,decision};
      if(approve&&proofs.length){
       item.citationProofs=[];
       for(const {message,quote,text} of proofs){
        const value=quote.value,at=text.replaceAll('\r\n','\n').indexOf(value);
        if(!value.trim()||at<0){feedback.textContent='Цитата должна дословно совпадать с оригиналом #'+message;quote.focus();return}
        item.citationProofs.push({message,quote:text.includes(value)?value:value.replaceAll('\n','\r\n')});
       }
      }
      if(!confirm(approve?'Подтвердить запись, её источники и права осведомлённости?':'Отклонить эту запись? История и журнал аудита сохранятся.'))return;
      feedback.textContent='Проверяю источники и сохраняю решение…';outcome=null;
      await run(async()=>{
       story=await saveMemory(story,{type:actionType,items:[item]});if(!same())return;
       const fresh=await load(false,true);if(!fresh)return;
       const result=fresh.memory.evidenceReport?.results?.find(x=>x.id===c.id);
       if(result?.status==='error'){decisionStatus(retained+(result.reason==='Review explicit knowledge permissions before approval'?'Нужны точные доказательства того, кто знает этот факт; запусти повторный аудит, не подтверждай предположение вручную.':result.reason));return}
       const destination=c.kind==='entity'?'Имена':c.kind==='anima'?'Anima':'Genesis';
       const pending=(quarantine?fresh.memory.evidenceQuarantine:fresh.memory.candidates).some(x=>x.id===c.id);
       decisionStatus(result?.status==='consolidated'&&!pending?(result.reason?.startsWith('Короткое имя добавлено')?'✓ Короткое имя добавлено · '+destination:'✓ Уже сохранено · '+destination):result?.status===decision&&!pending
        ?approve?'✓ Подтверждено · '+destination:'✓ Отклонено вручную'
        :'Проверь сохранённое решение в отчёте');
       if(quarantine&&!fresh.memory.evidenceQuarantine.length)reviewing=false;
      },{localRecaps:true,singleAudit:true,reportError:reason=>{feedback.textContent='Не удалось подтвердить сохранение. '+reason}})();
     };
     d.append(feedback,original,sources);
     if(c.kind==='unclassified')note(d,'Для уточнения типа запусти восстановление кандидатов.');
     else if(!quarantine||c.audit?.status==='quarantine')button(d,quarantine?'Подтвердить':'Подтвердить сохранённое',decide('approve')).dataset.memoryManual='true';
     button(d,'Отклонить',decide('reject')).dataset.memoryManual='true';
     if(quarantine&&c.kind!=='unclassified')button(d,'Вернуть для редактирования',action({type:'evidence-quarantine-restore',id:c.id})).dataset.memoryManual='true';
    };
   if(quarantined.length){
    const q=details(auditorPanel,'✧ Карантин · '+quarantined.length,'quarantine');const ready=!pendingAudit.length&&!remoteStatus?.busy&&!jobState?.error;
    if(ready){
     quarantineReview=q;
     if(reviewing&&dashboardActions)dashboardActions.after(q);
    }
    note(q,'Сначала свежие события · по номеру исходного сообщения.');
    note(q,ready?'Ручная проверка необязательна. Непроверенные сведения остаются вне контекста; поддержанные записи сохраняются.':'Ручные решения доступны после завершения всех пакетов аудита.');
    if(quarantined.some(c=>c.audit?.status==='quarantine'&&c.auditPolicy!==5))button(q,'✦ Rescue legacy candidates · без API',run(async()=>{if(!confirm('Вернуть старые Genesis/Anima на проверку по новым правилам, включая частные договорённости и доказательства поздних изменений? Том не изменится. Повторный аудит расходует квоту; сущности не возвращаются.'))return;story=await saveMemory(story,{type:'evidence-requeue-history'});await load();status.textContent='✧ Старые кандидаты подготовлены · следующий аудит исправит подтверждённую часть'}));
    note(q,'Локальные точные дубли и однозначные имена исправляются автоматически. Независимая повторная проверка нужна только там, где не хватает доказательств.');
    mountMemoryPages(q,quarantined,(c,page)=>{const d=details(page,(c.audit?.status==='reject'?'Отклонено аудитором':'На ручной проверке')+' · '+c.text.slice(0,80),'record:'+c.id);note(d,c.text);note(d,'Вердикт: '+(c.audit?.reason??'—'));note(d,'Источник: #'+(c.message??'—')+' · '+c.quote);note(d,'Модуль: '+c.kind+' · '+c.scope+(c.slot?' · '+c.slot:''));if(c.hidden)note(d,'HIDDEN · '+(c.knows?.join(', ')||'НЕТ ПОДТВЕРЖДЁННЫХ'));for(const x of c.support??[])note(d,'Доп. источник #'+x.message+' · '+x.quote);
     if(c.nominaProof)note(d,'Имя в оригинале · '+c.nominaProof.ruQuote);
     if(c.kind==='anima'&&c.slot?.startsWith('condition:psyche:'))note(d,'Если аудитор обнаружил лишь ситуативное чувство или сомнение, не обязательно превращать его в устойчивое состояние Anima. «Отклонить» убирает только неподтверждённого кандидата; оригинальная сцена и её заметки Psyche сохраняются. Повторная проверка нужна только при наличии новых доказательств.');
     if(ready)decisions(d,c);
    })
   }
   const psycheOnlyCount=(s.evidenceReport?.results??[]).filter(x=>x.status==='psyche-only').length;
   if(psycheOnlyCount)note(auditorPanel,'✧ Сохранено в Psyche · '+psycheOnlyCount+' · это ситуативная реакция или частное убеждение, не установленное устойчивое состояние Anima. Повторный аудит не нужен; оригинал и журнал сохранены.');
   const auditLog=details(auditorPanel,'История аудита · '+auditCount,'audit-history'),renderAudit=(x,page)=>note(page,(x.status==='psyche-only'?'Сохранено в Psyche · без переноса в Anima':x.status)+' · '+x.reason);
   if(data.pagedCollections)mountRemoteMemoryPages(auditLog,{story:data.story,revision:data.revision,collection:'evidenceAuditLog',count:auditCount},async offset=>{const r=await fetch('/api/stories/'+data.story+'/memory-page?revision='+data.revision+'&collection=evidenceAuditLog&offset='+offset+'&limit=40',{headers:{'X-Starlight-Import':'1'}});if(!r.ok)throw Error('HTTP '+r.status);return r.json()},renderAudit,{current:()=>same()&&auditLog.isConnected&&currentStory()?.revision===data.revision});else mountMemoryPages(auditLog,s.evidenceAuditLog??[],renderAudit);
   const list=details(evidence,'Кандидаты · '+s.candidates.length,'candidates'),selected=[];note(list,'Сначала свежие события · от последних сообщений к первым.');
   const psychePending=s.candidates.filter(c=>c.origin==='model'&&c.kind==='anima'&&c.slot?.startsWith('condition:psyche:'));
   if(!auditReceipt&&shared&&psychePending.length&&s.mode==='chronicle'&&!s.memoryPaused&&s.evidenceConfig?.anima!==false){
    const repair=button(list,'✦ Автоматически найти доказательства Anima · '+psychePending.length,run(async()=>{
     const connection=chronicleConnection(shared.profile.value,story.id);if(!connection)throw Error('Выбери профиль API для Хроники.');
     if(!confirm('Проверить психологические Anima ('+psychePending.length+') по оригиналам одним запросом аудита? Запрос расходует квоту; повтор только вручную. Если источник не подтверждает запись, она не попадёт в проверенную память.'))return;
     if(!holdAuditConsent(localStorage,story.id))throw Error('Не удалось сохранить защиту от повторного платного запроса.');
     const controller=new AbortController();setStream(controller);status.textContent='✧ Anima · поиск оригинальных доказательств…';
     try{
      const expected={...story};
      const v=await evidenceRequest({story:expected.id,revision:expected.revision,auditOnly:true,psycheRepairOnly:true,context:Number(shared.context.value),maxOutput:Number(shared.maxOutput.value),memoryReasoning:shared.memoryReasoning(),connection});
      if(!same()||currentStory()?.revision!==expected.revision)return;
      story=await adoptMemoryRevision(expected,v.revision);
      const fresh=await load(false,true);if(!fresh)return;
      if(v.auditStatus==='completed'&&!fresh.memory.candidates.some(c=>c.origin==='model'&&!c.auditRestored)){releaseAuditConsent(localStorage,story.id);serverAuditHeld=false;}
      const ids=new Set(psychePending.map(c=>c.id)),results=(fresh.memory.evidenceReport?.results??[]).filter(x=>ids.has(x.id));
      decisionStatus('✧ Anima · подтверждено '+results.filter(x=>x.status==='approve'||x.status==='consolidated').length+' · не подтверждено '+results.filter(x=>['quarantine','reject','error'].includes(x.status)).length+' · сохранено только в Psyche '+results.filter(x=>x.status==='psyche-only').length+' · в очереди '+fresh.memory.candidates.filter(c=>ids.has(c.id)).length+(v.auditError?' · '+v.auditError:''));
     }finally{setStream(null)}
    },{singleAudit:true}));
    repair.dataset.memoryManual='true';
   }
   mountMemoryPages(list,s.candidates,(c,page)=>{
    const d=details(page,(c.kind==='unclassified'?'Уточнение типа при аудите':c.kind)+' · '+c.text.slice(0,70),'record:'+c.id);note(d,'Доказательство: '+c.quote);if(c.hidden)note(d,'HIDDEN · '+(c.knows.join(', ')||'НЕТ ПОДТВЕРЖДЁННЫХ'));if(c.resonance)note(d,'✧ Поисковые ассоциации · '+Object.keys(c.resonance).join(', '));for(const warning of c.resonanceWarnings??[])note(d,'Поисковая ассоциация пропущена: '+warning);
    if(c.kind==='unclassified'){
     note(d,'Аудитор сверит запись с оригиналом и уточнит её тип. До проверки запись не используется в игре.');
     button(d,'Отклонить',action({type:'evidence-review',items:[{id:c.id,decision:'reject'}]}));
     return;
    }
    const decision=select(d,'Пакетное решение',[['','Не выбрано'],['approve','Подтвердить'],['reject','Отклонить']],'');selected.push({id:c.id,decision});
    const editor=details(d,'Редактировать текст, цитату, срок и осведомлённость'),collect=candidateEditor(editor,c);
    button(editor,'Сохранить правки кандидата',()=>{try{action({type:'evidence-edit',id:c.id,...collect()})()}catch(e){status.textContent=e.message}});
    decisions(d,c,false);
   });
   button(list,'Применить выбранные решения',()=>{const items=selected.filter(x=>x.decision.value).map(x=>({id:x.id,decision:x.decision.value}));if(items.length>200){status.textContent='За один пакет можно применить до 200 решений. Сними лишние отметки; выбранные решения сохранены в панели.';return}if(items.length&&confirm('Применить '+items.length+' решений независимо? Ошибка одной записи не отменяет остальные.'))run(async()=>{story=await saveMemory(story,{type:'evidence-review',items});if(!same())return;const fresh=await load(false,true);if(!fresh)return;const results=fresh.memory.evidenceReport?.kind==='review'?fresh.memory.evidenceReport.results:[],errors=results.filter(x=>x.status==='error');decisionStatus('✧ Решений сохранено: '+results.filter(x=>['approve','reject','consolidated'].includes(x.status)).length+' / '+items.length+(errors.length?' · Не подтверждено: '+errors.length+' · '+errors[0].reason:''));},{localRecaps:true,singleAudit:true})()}).disabled=!s.candidates.length;
   if(s.evidenceReport){const report=details(evidence,'Последний отчёт · '+s.evidenceReport.kind);for(const r of s.evidenceReport.results)note(report,(r.index!==undefined?'#'+(r.index+1):r.id?.slice(0,8)??'ASK')+' · '+r.status+(r.reason?' · '+r.reason:''))}
   const openQuestions=s.questions.filter(q=>!q.status||q.status==='open'),closedQuestions=s.questions.filter(q=>q.status&&q.status!=='open');
   const asks=details(evidence,'✧ Lacuna · открытые вопросы · '+openQuestions.length,'questions');
   note(asks,'Сверка с дальнейшими событиями при создании следующих томов. Ответы остаются в архиве вопроса и не выдают персонажам знания.');
   mountMemoryPages(asks,openQuestions,(q,page)=>{const d=details(page,'#'+q.message+' · '+q.text.slice(0,70),'record:'+q.id);note(d,q.text);if(q.resolution)note(d,'Прежний ответ больше не подтверждён активным источником. Вопрос открыт снова.');button(d,'Закрыть вопрос',action({type:'evidence-ask-dismiss',id:q.id}))});
   if(closedQuestions.length){const archive=details(asks,'Архив вопросов · '+closedQuestions.length,'closed-questions');mountMemoryPages(archive,closedQuestions,(q,page)=>{const label={resolved:'Разрешён',obsolete:'Неактуален',dismissed:'Закрыт вручную',stale:'Источник изменился'}[q.status]??q.status;const d=details(page,label+' · #'+q.message+' · '+q.text.slice(0,70),'record:'+q.id);note(d,q.text);if(q.resolution&&['resolved','obsolete'].includes(q.status)){note(d,q.resolution.answer);note(d,'Источник #'+q.resolution.message+' · '+(q.resolution.sourceKind==='recap'?'рекап':'оригинал')+' · '+q.resolution.quote)}})}

   const checks=details(evidence,'Контрольные точки · '+s.evidenceChecks.length,'checks');mountMemoryPages(checks,s.evidenceChecks,(c,page)=>{const d=details(page,'#'+c.from+'–'+c.to+' · '+(c.reviewed?'просмотрен':'не проверен'),'record:'+c.id);note(d,'Источник: '+c.signature.slice(0,12)+' · '+c.candidateIds.length+' кандидатов. Проверка не гарантирует полноту извлечения.');if(c.incomplete)note(d,'В пакете были ошибки предложений. Необходимость повтора определяет актуальный план извлечения, а не число отказов.');if(Array.isArray(c.extractionResults)){const counts={};for(const r of c.extractionResults){const k=r.kind??'unknown';counts[k]??={};counts[k][r.status]=(counts[k][r.status]??0)+1;}for(const [k,v] of Object.entries(counts))note(d,k+' · '+Object.entries(v).map(([status,n])=>status+' '+n).join(' · '));for(const r of c.extractionResults.filter(x=>x.status==='rejected'||x.status==='ask-rejected'))note(d,(r.kind??'unknown')+' · '+(r.message?'#'+r.message+' · ':'')+r.reason);}if(!c.reviewed)button(d,'Отметить проверенным',()=>{if(confirm('Все кандидаты этого диапазона рассмотрены?'))action({type:'evidence-check-review',id:c.id})()})})
   const facts=details(evidence,'Подтверждённые записи · '+s.facts.length,'facts');
   mountMemoryPages(facts,s.facts,(c,page)=>{const d=details(page,'✦ '+c.kind+' · '+c.text.slice(0,60),'record:'+c.id);note(d,c.text);if(c.historyOnly)note(d,'История · не входит в актуальные состояния');if(c.sourceBasis==='recap')note(d,'Только рекап · контекст рассказчика, не подтверждён независимо');if(c.unconfirmedKnows?.length)note(d,'Права не подтверждены: '+c.unconfirmedKnows.join(', '));note(d,'Доказательство: '+c.quote);if(c.echoDocument?.body){const w=c.echoDocument,full=details(d,'✧ ECHO · полная письменная запись','echo-document:'+c.id);note(full,[w.kind,w.date,w.place,w.signature].filter(Boolean).join(' · '));if(w.inWorldLanguage)note(full,'Язык записи: '+w.inWorldLanguage+(w.languageEvidence?.basis==='recap'?' · указано в рекапе, не проверено независимо':' · указан в оригинале'));const prose=el('p','navigator-hit-text',w.body);prose.style.whiteSpace='pre-wrap';prose.style.overflowWrap='anywhere';full.append(prose);note(full,'Архив оригинала · '+(w.author?'доступ подтверждён только для '+w.author:'нет подтверждённого автора всего документа')+' · обычная цитата остаётся короткой.');}if(c.category||c.scope||c.slot||c.due)note(d,[c.category,c.scope,c.slot,c.due].filter(Boolean).join(' · '));if(c.hidden)note(d,'HIDDEN · '+(c.knows.join(', ')||'НЕТ ПОДТВЕРЖДЁННЫХ'));const support=supportEditor(d,c);button(support.d,'Сохранить проверенные источники',()=>{try{const citations=support.collect();if(confirm('Проверить и сохранить дополнительные источники? Основной факт и границы осведомлённости не изменятся.'))action({type:'evidence-support-edit',id:c.id,support:citations,reviewed:true})()}catch(e){status.textContent=e.message}});const hint=mnemonicEditor(d,c);button(hint.d,'Сохранить проверенные ассоциации',()=>{try{const resonance=hint.collect();if(confirm('Сохранить только поисковые ассоциации? Факт и его источник не изменятся.'))action({type:'evidence-mnemonic-edit',id:c.id,resonance,reviewed:true})()}catch(e){status.textContent=e.message}});button(d,'Убрать запись',()=>{if(confirm('Убрать утверждённую запись?'))action({type:'fact-remove',id:c.id})()})})
   const graph=details(body,'✧ Связи памяти · '+(s.memoryLinks?.length??0),'links');note(graph,'Только проверенные отношения между записями. Они не раскрывают секреты и не закрывают обязательства автоматически. Направленные связи требуют текущей временной линии и правильного порядка источников.');whenMemoryOpen(graph,()=>{if(s.facts.length>=2){const opts=s.facts.map(f=>[f.id,f.text.slice(0,80)]),from=select(graph,'Более ранняя запись / субъект',opts,opts[0][0]),to=select(graph,'Более поздняя запись / объект',opts,opts[1][0]),proof=select(graph,'Запись-доказательство',opts,opts[1][0]),kind=select(graph,'Тип связи',Object.entries({related:'Связано',causes:'Вызывает',resolves:'Разрешает',reveals:'Раскрывает',contradicts:'Противоречит'}),'related');button(graph,'Утвердить связь',()=>{if(confirm('Подтвердить связь и её доказательство?'))action({type:'stable-link',kind:kind.value,from:from.value,to:to.value,evidence:proof.value})()});}const byId=new Map(s.facts.map(f=>[f.id,f]));mountMemoryPages(graph,s.memoryLinks??[],(l,page)=>{const d=details(page,l.kind+' · '+l.id.slice(0,8),'record:'+l.id);note(d,[l.from,l.to,l.evidence].map(id=>byId.get(id)?.text??'(запись отсутствует)').join(' → '));button(d,'Удалить связь',action({type:'stable-link-remove',id:l.id}));});});
   const entities=details(body,'✧ Nomina · EN / RU · '+s.entities.length,'entities');note(entities,'Новые тома предлагают пары полных и одиночных имён, найденных в оригинале и рекапе; Astral Auditor проверяет их вместе с фактами. Неоднозначные или тайные личности автоматически не добавляются.');const dictionary=field(entities,'Словарь имён · English — Русский','','textarea');dictionary.placeholder='Ominis Gaunt — Оминис Мракс';button(entities,'Добавить / исправить словарь · без API',()=>{if(dictionary.value.trim())action({type:'nomina-import',text:dictionary.value})()});mountMemoryPages(entities,s.entities,(e,page)=>{const d=details(page,e.en+' · '+e.ru+' · '+e.id.slice(0,8),'record:'+e.id);note(d,'EN: '+(e.aliases_en??[]).join(', ')+' · RU: '+(e.aliases_ru??[]).join(', '));if(e.sourcedAliases)note(d,'Исторические варианты с привязкой к источнику: '+[...(e.sourcedAliases.aliases_en??[]),...(e.sourcedAliases.aliases_ru??[])].join(', '));if(e.aliasProofs?.length)note(d,'Сохранённые публичные варианты с источником (в поиск идут только действующие): '+e.aliasProofs.map(v=>v.name).join(', '));const aliasEdit=details(d,'Варианты написания · редактор'),ae=field(aliasEdit,'Aliases EN',(e.aliases_en??[]).join(', ')),ar=field(aliasEdit,'Aliases RU',(e.aliases_ru??[]).join(', '));note(aliasEdit,'Только общеизвестные варианты написания и прозвища, не секретные личности или частные обращения. Поиск также распознаёт ограниченные варианты написания и транслитерации, но не связывает совпадающие имена разных персонажей. Эти подсказки не меняют знания персонажей.');button(aliasEdit,'Сохранить варианты',()=>{if(confirm('Сохранить эти общедоступные варианты написания?'))action({type:'evidence-entity-aliases',id:e.id,reviewed:true,aliases_en:ae.value.split(',').map(v=>v.trim()).filter(Boolean),aliases_ru:ar.value.split(',').map(v=>v.trim()).filter(Boolean)})()});if(e.quote)note(d,'Доказательство: '+e.quote);button(d,'Убрать сущность',()=>{if(confirm('Убрать эту сущность? Другие записи не объединяются.'))action({type:'evidence-entity-remove',id:e.id})()})})
   note(entities,'Предложенные имена находятся в кандидатах Evidence. Одинаковые имена никогда не объединяются автоматически.');
    if(shared&&s.mode==='chronicle'&&s.volumes.length){
     const backfill=details(entities,'✧ Nomina · старые тома');
     note(backfill,'Извлечение только имён из исходных сообщений сохранённых томов. Том и факты не переписываются. Использует профиль Хроники; кандидаты имён входят в общий пакет аудита. Пустые диапазоны проверяются локально.');
     const plan=data.nominaPlan??{ranges:[],unavailable:[]};
     const ranges=plan.ranges;
     const pending=m=>m.candidates.filter(c=>c.kind==='entity'&&c.nominaProof&&c.origin==='model'&&!c.auditRestored).length;
     if(plan.unavailable.length)note(backfill,'Недоступно томов: '+plan.unavailable.length+' · исходники изменены или защищены.');
     if(!ranges.length)note(backfill,'Все доступные тома уже извлечены Nomina.');
     if(pending(s))note(backfill,'Ожидают аудита имён: '+pending(s));
     const selected=ranges.length?select(backfill,'Том',ranges.map(p=>[p.volume,'#'+p.from+'–'+p.to+' · необработанный диапазон']),ranges[0].volume):null;
     const executeNomina=async(all)=>{
      if(remoteStatus?.busy)throw Error('Другой запрос памяти уже выполняется');
      const connection=chronicleConnection(shared.profile.value,story.id);if(!connection)throw Error('Выбери API-профиль Хроники');
      const selectedId=all?null:selected?.value;
      if(!all&&!selectedId)return;
      const manual=auditorSetting()==='manual';
      if(!confirm(all?'Восстановить имена всех доступных старых томов? При наличии подсказок будут последовательные платные API-запросы'+(manual?' без автоматического аудита.':' и общий аудит после извлечения.')+' Прогресс сохраняется после каждого диапазона.':'Восстановить имена выбранного диапазона? При наличии подсказок будет отдельный API-запрос.'))return;
      const controller=new AbortController();setStream(controller);
      const config={context:Number(shared.context.value),maxOutput:Number(shared.maxOutput.value),memoryReasoning:shared.memoryReasoning(),connection};
      let fresh=data,scanned=0,requests=0;
      const active=()=>same()&&!controller.signal.aborted;
      const invoke=async(payload)=>{
       const expected={...story};
       const v=await evidenceRequest({story:expected.id,revision:expected.revision,...config,...payload});
       if(!same()||currentStory()?.revision!==expected.revision)return null;
       story=await adoptMemoryRevision(expected,v.revision);if(!same())return null;
       fresh=await load();if(!fresh)return null;
       return v;
      };
      try{
       while(active()){
        const before=pending(fresh.memory);
        // Resume previously saved name candidates before further extraction.
        if(all&&!manual&&before&&needsAuditConsent()){status.textContent='✧ Nomina · сначала разреши следующий общий аудит памяти';break}
        const p=fresh.nominaPlan?.ranges?.find(x=>all||x.volume===selectedId);
        if(!p){status.textContent='✧ Nomina · обработано '+scanned+' сообщений · ожидают аудита '+before+(fresh.nominaPlan?.unavailable?.length?' · недоступно томов '+fresh.nominaPlan.unavailable.length:'');break}
        status.textContent='✧ Nomina · #'+p.from+'–'+p.to;
        const v=await invoke({kind:'nomina',deferAudit:true,nominaVolume:p.volume,from:p.from,to:p.to});if(!v)return;
        if(!v.range||v.range.from!==p.from||!Number.isInteger(v.range.to)||v.range.to<p.from||v.range.to>p.to)throw Error('Nomina: диапазон не подтверждён');
        scanned+=v.range.to-v.range.from+1;if(!v.noHints)requests++;
        if(!active())break;
        if(v.auditStatus==='deferred')throw Error('Nomina: извлечение сохранено, аудит отложен · '+(v.auditError??'ошибка'));
        if(!all){status.textContent='✧ Nomina · #'+v.range.from+'–'+v.range.to+(v.noHints?' · нет пар, API не использован':' · извлечение сохранено')+' · ожидают аудита '+pending(fresh.memory);break}
        const next=fresh.nominaPlan?.ranges?.find(x=>x.volume===p.volume);
        if(next&&next.from<=v.range.to)throw Error('Nomina: контрольная точка не продвинулась; автоматический повтор остановлен');
        status.textContent='✧ Nomina · обработано '+scanned+' сообщений · запросов извлечения '+requests;
       }
      }finally{setStream(null)}
     };
     if(ranges.length||pending(s)&&auditorSetting()!=='manual')button(backfill,'✧ Nomina Autopilot · все старые тома',run(()=>executeNomina(true),{singleAudit:true}));
     if(selected)button(backfill,'✦ Восстановить имена выбранного тома',run(()=>executeNomina(false),{singleAudit:true}));
     stopButton(backfill,'Остановить Nomina');
    }
  }
  const diagnostics=details(body,'Техническая диагностика');note(diagnostics,'Ревизия истории: '+data.revision);
  button(body,'Экспорт памяти JSON',run(async()=>{const full=await fullExport(data);if(same())download(full)}));
  if(dashboardActions){
   const active=jobState?.job;
   const proxy=(label,target,{persistent=false}={})=>{if(target&&!target.disabled){const b=button(dashboardActions,label,()=>{if(!busy&&!remoteStatus?.busy&&target.isConnected&&!target.disabled)target.click()});if(persistent){b.dataset.memoryCheckpoint='true';b.dataset.memoryManual='true'}return b}};
   const checkpoint=memoryCheckpointAction(active,{busy:!!jobState?.busy||!!jobState?.evidence?.busy||!!remoteStatus?.busy,blocked:!!jobState?.error});
   const checkpointControls=active?.kind==='epoch'?activeEpochControls:volumeControls;
   if(s.mode==='chronicle'&&!s.memoryPaused&&checkpoint)proxy(checkpoint.label,checkpointControls?.[checkpoint.control],{persistent:true});
   if(s.mode==='chronicle'&&!s.memoryPaused&&!active&&!remoteStatus?.busy&&!jobState?.error){
    if(quickVolume&&volumeControls?.start&&!pendingRecovery.length&&!pendingAudit.length&&s.chronicleStatus?.state!=='stale-draft'){
     proxy('✦ Сжать готовый том',volumeControls.start,{persistent:true});
    }
    if(!auditReceipt&&epochOffer?.controls?.start)proxy('✦ Сжать готовую эпоху',epochOffer.controls.start,{persistent:true});
    if(enableAutoEpoch&&s.epochConfig?.enabled===true){const b=button(dashboardActions,'✦ Включить автоприменение эпох',enableAutoEpoch);b.dataset.memoryCheckpoint='true';b.title='Один раз для всех историй; не запускает платный запрос самостоятельно';}
    if(epochReview?.eligible){
     if(epochReview.protectedCount){const b=button(dashboardActions,'✦ Проверить защищённую эпоху',()=>{if(busy||remoteStatus?.busy)return;settings.open=true;for(let d=epochReview.draft;d&&d!==settings;d=d.parentElement?.closest('details'))d.open=true;epochReview.draft.scrollIntoView({block:'start',behavior:'smooth'})});b.dataset.memoryCheckpoint='true';b.title=epochReview.title+' · защищённые оригиналы требуют явного утверждения';}
     else proxy('✦ Применить готовую эпоху',epochReview.approve,{persistent:true});
    }
   }
   if(!pendingRecovery.length&&!quickAuditRecovery&&s.mode==='chronicle'&&!s.memoryPaused&&(reviewShortcut||auditCompleted&&auditorSetting()!=='manual')){
    quickAuditBlocked=!!jobState?.error;quickAuditButton=button(dashboardActions,'',()=>{if(!quickAuditButton.disabled&&reviewShortcut)void reviewShortcut()});quickAuditButton.className='chronicle-audit-shortcut';quickAuditButton.title='Один запрос для всех помещающихся кандидатов · следующий запрос только с разрешения · расходует квоту API';syncAuditShortcut();
   }
   if(remoteStatus?.busy||jobState?.error||outcome?.state==='error'||outcome?.state==='stopped')button(dashboardActions,'Обновить состояние',run(async()=>{await load(true);outcome=null}));
   else if(s.mode==='chronicle'&&!pendingRecovery.length&&!quickAuditRecovery){
    if(reviewButton){/* The top shortcut runs this audit without a second confirmation. */}
    else if(extractButton){/* Persistent extraction shortcut below. */}
    else if(quickVolume&&active&&!checkpoint)proxy('✦ Продолжить сжатие',quickVolume);
    else if(!active&&epochOffer?.controls?.start){/* Persistent epoch shortcut above. */}
    else if(s.chronicleStatus?.state==='paused')proxy('Возобновить подготовку',prepareButton);
    else if(s.draft?.generationJob)button(dashboardActions,'Открыть черновик',()=>{const d=body.querySelector('.memory-draft-panel');if(d){settings.open=true;d.open=true;d.scrollIntoView({block:'start',behavior:'smooth'})}});
    else if(!s.volumes.length&&s.chronicleStatus?.state!=='waiting'&&!s.draft)proxy('Подготовить первый том',prepareButton);
   }
   if(nextExtraction&&extractButton&&!reviewButton&&!pendingRecovery.length&&!remoteStatus?.busy&&!jobState?.error&&s.mode==='chronicle'&&!s.memoryPaused){
    const {count}=extractionGroup(plans,nextExtraction);
    proxy('✦ Продолжить извлечение · '+count+' сообщ.',extractButton,{persistent:true});
   }
   if(quarantineReview){
    const b=button(dashboardActions,'✦ Разобрать карантин · '+s.evidenceQuarantine.length,()=>{
     if(busy||remoteStatus?.busy)return;
     // Manual review is local. Show the list directly under its status without
     // starting Recovery or scrolling away to the advanced settings drawer.
     reviewing=true;dashboardActions.after(quarantineReview);quarantineReview.open=true;
     storedStatus='Ручная проверка · в карантине '+s.evidenceQuarantine.length;
     syncOverview();revealStatus();
    });
    if(!quickAuditRecovery)b.dataset.memoryCheckpoint='true';b.dataset.memoryManual='true';
   }
   stopButton(dashboardActions,'Остановить запрос');
  }
  if(dashboard&&settings){
   // Keep all manual controls reachable, but out of the everyday switch block.
   for(const child of [...body.children])if(child!==dashboard&&child!==settings&&child!==body.firstElementChild)settings.append(child);
   // Preserve visible progress, errors and cancellation; other manual shortcuts live in the drawer.
   if(dashboardActions){const manual=section(settings,'Ручное управление');for(const child of [...dashboardActions.children])if(!child.hasAttribute('data-memory-stop')&&!child.hasAttribute('data-memory-checkpoint')&&child.textContent!=='Обновить состояние'&&!(child===quickAuditButton&&needsAuditConsent()))manual.append(child);}
  }
  if(dashboard&&settings&&!background){
   simpleInfo=el('div','chronicle-simple');dashboard.append(simpleInfo);
   note(simpleInfo,'Томов: '+s.volumes.length+' · фактов: '+s.facts.length+' · в архиве: '+s.volumes.reduce((n,v)=>n+(v.source?.length??0),0)+' сообщений');
   const stage=(key,target,label)=>target?.isConnected&&!target.disabled?{key,button:target,label}:null;
   const active=jobState?.job,phase=s.chronicleStatus?.state;
   if(s.mode==='chronicle'&&!s.memoryPaused&&!remoteStatus?.busy&&!jobState?.error&&!['stale','stale-draft','error','limit'].includes(phase)&&!active?.orphan){
    if(auditReceipt)simpleStep=stage('receipt',receiptButton,'Применяю сохранённый вердикт');
    else if(pendingRecovery.length)storedStatus='Продвинутый режим: заверши Astral Recovery.';
    else if(pendingAudit.length)simpleStep=stage('audit',reviewButton,'Проверяю кандидатов');
    else if(nextExtraction)simpleStep=stage('extract',extractButton,'Извлекаю факты');
    else if(active?.edited)storedStatus='Отредактированный результат требует проверки в продвинутом режиме.';
    else if(active?.kind==='epoch')simpleStep=stage('epoch',completeJob(active)?activeEpochControls?.commit:activeEpochControls?.resume,'Сжимаю эпоху');
    else if(active)simpleStep=stage('volume',completeJob(active)?volumeControls?.commit:volumeControls?.resume,'Сжимаю том');
    else if(s.draft?.generationJob)simpleStep=stage('apply',simpleApplyDraft,'Применяю готовый том');
    else if(s.draft&&!s.draft.edited)simpleStep=stage('volume',volumeControls?.start,'Сжимаю том');
    else if(!s.draft&&epochOffer&&automation?.generate('epoch'))simpleStep=stage('epoch',epochOffer.controls.start,'Сжимаю эпоху');
    else if(!s.draft&&!simpleChain?.seen.has('volume')&&['ready','paused',undefined,null].includes(phase))simpleStep=stage('prepare',prepareButton,'Подготавливаю том');
   }
   if(!simpleStep&&pendingAudit.length&&!reviewButton&&!auditReceipt)storedStatus='Ожидается ручная проверка. Открой продвинутый режим.';
   if(!simpleStep&&s.draft?.generationJob&&!simpleApplyDraft&&!active)storedStatus='Черновик требует проверки в продвинутом режиме.';
   if(!simpleStep&&epochReview?.protectedCount)storedStatus='Защищённая эпоха требует явной проверки в продвинутом режиме.';
   if(!simpleStep&&plans.length&&!nextExtraction)storedStatus='Оставшиеся диапазоны требуют отдельной ручной проверки.';
   simpleButton=button(simpleInfo,'✧ Обновить память',()=>{
    if(!simpleView||busy||remoteStatus?.busy||!simpleStep||simpleChain)return;
    if((automation?.ask()||needsAuditConsent())&&!confirm('Обновить память: подготовить и сжать том, извлечь и проверить факты, применить завершённые результаты? Запросы могут расходовать квоту. Неполные ответы и спорные сведения не применяются автоматически.'))return;
    clearTimeout(autoTimer);autoTimer=null;nextAutomatic=null;outcome=null;simpleChain={seen:new Set()};syncSimple();scheduleSimple();
   });
   simpleButton.className='chronicle-simple-run';
   simpleStopNode=button(simpleInfo,'Остановить',()=>{void requestStop();endSimple('Работа остановлена · сохранённые результаты остаются.');});simpleStopNode.hidden=true;
   applyChronicleView();syncOverview();
  }
  syncManualButtons();
  if(localOnly||data.resizePending&&!jobState?.job)return;
  // A background mount never asks for consent or starts a paid request without explicit opt-in.
  if(background&&(!backgroundChronicleAllowed(data.chronicleSettings?.settings)||automation?.ask()||s.memoryPaused||s.mode!=='chronicle'))return;
  // Recover completed local checkpoints before offering a new paid request.
  if(!isBook&&s.mode==='chronicle'&&!jobState?.busy&&!jobState?.evidence?.busy&&!jobState?.error){
   const j=jobState?.job;
   if(j&&volumeControls?.recover&&j.kind!=='epoch'&&s.chronicleStatus?.state!=='stale-draft')recoveryOffer={id:j.id,button:volumeControls.commit};
   if(recoveryOffer&&!offeredRecoveryJobs.has(story.id+':'+recoveryOffer.id)){nextAutomatic={key:story.id+':'+recoveryOffer.id,button:recoveryOffer.button,seen:offeredRecoveryJobs};scheduleAutomatic();return}
   if(!background&&!auditReceipt&&s.memoryPaused!==true&&automation?.generate('epoch')&&j?.kind==='epoch'&&j.status==='interrupted'&&!j.orphan&&!j.edited&&activeEpochControls?.resume&&!activeEpochControls.resume.disabled){
    const key=story.id+':resume-epoch:'+j.id;
    if(!epochEntryOffers.has(key)){nextAutomatic={key,button:activeEpochControls.resume,seen:epochEntryOffers};scheduleAutomatic();return}
   }
  }
  // Once per frozen draft, after the panel has rendered and the prior action has released its lock.
  if(!isBook&&s.mode==='chronicle'&&!s.memoryPaused&&!jobState?.job&&!jobState?.busy&&!jobState?.evidence?.busy&&!jobState?.error){
   if(auditReceipt)return; // a saved paid verdict must not trigger another paid request
   const evidenceOffer=nextAutomaticEvidence(evidenceOffers,localStorage,story.id,offeredEvidence,{blockedKeys:data.autonomy?.blockedExtractionKeys});
   if(evidenceOffer){nextAutomatic={key:story.id+':'+evidenceOffer.id,button:evidenceOffer.button,seen:offeredEvidence};scheduleAutomatic();return}
   const next=s.draft&&!s.draft.generationJob&&s.chronicleStatus?.state!=='stale-draft'&&automation?.generate('chronicle')?{id:s.draft.id,controls:volumeControls}:!s.draft&&automation?.generate('epoch')?epochOffer:null;
   if(next?.controls?.start&&!next.controls.start.disabled){const key=story.id+':'+next.id,seen=next===epochOffer&&!background&&automation?.ask()?epochEntryOffers:offeredMemoryJobs;nextAutomatic={key,button:next.controls.start,seen};scheduleAutomatic()}
  }
 }
 run(()=>load(mode==='memory'))();
}
