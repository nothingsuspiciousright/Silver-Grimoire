import {localReadSignal,localReadError,readBarrier,createReadSlot} from './local-read.js';
import {stabilityMark} from './stability-trace.js';
import {hasPendingIdentityEdits,flushIdentityEdits} from './identity-autosave.js';
import {parseCommand,findReply} from './command-core.js';
import {replyRequest,bindQuickReplies,quickRepliesEnabled} from './quick-replies.js';
import {runInteractiveScript} from './stscript-dialog.js';
import {cognitiveEnabled} from './cognitive-tools.js';
import {openHistory,closeHistory,showEmptySendHint,clearEmptySendHint,beginLive,updateLive,setHiddenStreamActive,setLiveStopping,discardLive,liveAnchor,patchHistory,refreshIdentityPortrait,macroDisplayedIndex,showStatus,clearStatus,readerPosition} from './reader.js';
import EventSourceStream,{power_user,Stopwatch} from './silly-streaming.js';
import {smoothStreamingEnabled,createSmoothPresenter,presentProviderStream} from './smooth-presenter.js';
import {createGenerationLifecycle,eventSource,event_types,nexus_events,revisionEvents} from './nexus.js';
import {bindExtensionContext,registerExtension,initializeExtensions,runGenerationInterceptors} from './constellations.js';
import {armChime,playChime} from './atmosphere.js';
import {switchMagic,prepareMagic,finishMagic} from './narrative-magic.js';
import {luminanceRequest,mountLuminance} from './luminance.js';
import {beginLoading,settleContent,restorePanelPosition} from './loading.js';
import {selectedConnection,narrativeConnection} from './connections.js';
import {observeStory,openPromptView,openMessageItemization,openMemoryDelivery} from './observatory.js';
const $=id=>document.getElementById(id);
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
const pendingDiscards=new Map();
const waitForDiscards=()=>Promise.allSettled([...pendingDiscards.values()]);
async function api(path,body,{signal}={}){const reading=body===undefined,readSignal=reading?localReadSignal(path.includes('/jsonl?')?30000:15000,signal):undefined;if(reading&&(path===''||path.startsWith('/page?')))await readBarrier(waitForDiscards(),readSignal);const r=await fetch('/api/stories'+path,reading?{signal:readSignal}:{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(body)});if(!r.ok){let msg='Ошибка '+r.status;try{msg=(await r.json()).error||msg}catch{}throw Error(msg)}if(path===''&&body!==undefined){try{const created=await r.clone().json();void revisionEvents.committed(null,created,{op:'create'})}catch{}}return r}
 // Use the session-pinned fetch rather than a browser download navigation.
 // The complete response must arrive successfully before a file is offered.
 export async function downloadLocalFile(path,name,headers){
  const response=await fetch(path,{cache:'no-store',headers});
  if(!response.ok){let message='Ошибка '+response.status;try{message=(await response.json()).error||message}catch{}throw Error(message)}
  const blob=await response.blob();
  const filename=String(name||'History.jsonl').replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,'_').trim()||'History.jsonl';
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;a.hidden=true;document.body.append(a);
  try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }
 async function downloadStoryFile(story,format='jsonl'){
  if(!story||!Number.isSafeInteger(story.revision)||!['jsonl','txt'].includes(format))throw Error('Ревизия истории недоступна');
  await downloadLocalFile('/api/stories/'+story.id+'/'+format+'?revision='+story.revision,story.title+'.'+format);
 }

let active=null,serial=0,busy=false,opening=false,generation=null,activePersona=null,failedVault=null;
let lastNexusView=null,lastNexusRevision=null,lastNexusIdle=null;
function publishStoryState(){
 const story=currentStory(),id=story?.id??null,rev=story?.revision??null,idle=!!story&&!busy&&!opening&&!generation;
 if(id!==lastNexusView){lastNexusView=id;lastNexusRevision=rev;void revisionEvents.view(story)}
 else if(rev!==lastNexusRevision){const previous=lastNexusRevision;lastNexusRevision=rev;void revisionEvents.adopted(story,previous)}
 const idleKey=idle?id+':'+rev:null;if(idleKey!==lastNexusIdle){lastNexusIdle=idleKey;if(idleKey)void revisionEvents.idle(story)}
}
let vaultEpoch=0;const vaultRead=createReadSlot(),storyRead=createReadSlot();let backgroundCheck=null;
async function vaultApi(query='',body,{signal}={}){const r=await fetch('/api/recovery'+query,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},...(body===undefined?{signal:localReadSignal(15000,signal)}:{body:JSON.stringify(body)})});const v=await r.json();if(!r.ok)throw Error(v.error||'Recovery Vault HTTP '+r.status);return v}
async function refreshVaultNotice(){const t=++vaultEpoch,a=active,notice=$('recovery-vault-notice');vaultRead.cancel();if(!notice)return;if(!a){notice.hidden=true;return}const controller=vaultRead.replace();try{const v=await vaultApi('?story='+encodeURIComponent(a.id),undefined,{signal:controller.signal});if(t!==vaultEpoch||active?.id!==a.id)return;const n=v.entries.filter(x=>x.status!=='streaming').length;notice.hidden=!n;notice.textContent='✧ Recovery Vault · '+n+' фрагм.'}catch{if(t===vaultEpoch)notice.hidden=true}finally{vaultRead.finish(controller)}}
const facetPortrait=(item,id)=>item?.facets?.find(f=>f.id===id)?.portrait??item?.portrait??null;
const stop=$('generation-stop');
const jobHeaders={'Content-Type':'application/json','X-Starlight-Import':'1'};
const jobRunning=job=>job?.state==='running'||job?.state==='stopping';
async function jobStatus(story,id=null,signal){
 const r=await fetch('/api/generation-job?story='+encodeURIComponent(story)+(id?'&id='+encodeURIComponent(id):''),{headers:jobHeaders,cache:'no-store',signal:localReadSignal(5000,signal)});
 if(!r.ok)throw Error('Не удалось проверить фоновую генерацию');
 return (await r.json()).job??null;
}
function detachGeneration(){
 const g=generation;if(!g)return;
 generation=null;busy=false;g.detached=true;clearStatus(g);
 // A direct request also aborts its server-side provider on disconnect.
 g.controller.abort();discardLive(false);
}
async function requestStop(g){
 const r=await fetch('/api/generation-job/stop',{method:'POST',headers:jobHeaders,body:JSON.stringify({story:g.id,id:g.jobId}),signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error('Stop HTTP '+r.status);
 const {job}=await r.json();
 if(job?.id!==g.jobId||job.story!==g.id||!['stopped-before-start','stopping','stopped','saved','draft-ready','error'].includes(job.state))throw Error('Invalid stop receipt');
 return job;
}
async function stopGeneration(){
 const g=generation;if(!g||g.stopping)return;
 // The read-only preset preflight has not submitted a job. Cancel locally
 // and do not send a stop request or touch the draft/history.
 if(g.preflight){g.controller.abort();clearStatus(g);generation=null;busy=false;sync();commandStatus('Подготовка отменена · запрос модели не отправлен.');return}
 g.stopping=true;setHiddenStreamActive(false);setLiveStopping(true);stop.disabled=true;stop.classList.add('orbit-stopping');
 commandStatus('✧ Остановка генерации…',{owner:g,ttl:null});
 // For ordinary generation the response socket owns cancellation. Release
 // the UI even if an observer or local request never resolves. No Stop POST.
 if(g.direct&&!g.background){g.explicitStop=true;g.releaseLocalStream?.();g.controller.abort();g.directStop?.();return}
 if(!g.submitted){g.explicitStop=true;g.controller.abort();return}
 // Match the old immediate local cancellation, freeing the browser's SSE
 // connection before sending the idempotent control request for this job.
 // The server still owns the provider: closing a tab is NOT a Stop.
 const releaseReader=()=>{if(!g.background&&generation===g){g.stopReconcile=true;g.releaseLocalStream?.();g.controller.abort()}};
 g.stopTask=(async()=>{
  releaseReader();
  let job;
  try{job=await requestStop(g)}
  catch{
   if(generation!==g)return null;
   try{job=await requestStop(g)}
   catch{try{job=await jobStatus(g.id,g.jobId)}catch{}}
  }
  if(generation!==g)return job;
  if(job&&['stopped-before-start','stopping','stopped','saved','draft-ready','error'].includes(job.state)){
   g.stopReceipt=job;g.wakePoll?.();
   if(['stopped-before-start','stopping','stopped'].includes(job.state))g.explicitStop=true;
   if(job.state==='stopped-before-start')releaseReader();
   else if(job.state==='stopping'||job.state==='stopped')commandStatus(g.impersonate?'✧ Остановка Имперсонейта подтверждена':'✧ Остановка подтверждена · сохраняется полученный фрагмент',{owner:g,ttl:null});
   else if(job.state==='saved')commandStatus('✧ Ответ уже сохранён · обновление истории',{owner:g,ttl:null});
   else if(job.state==='draft-ready')commandStatus('✧ Черновик уже готов',{owner:g,ttl:null});
   return job;
  }
  g.stopping=false;setLiveStopping(false);stop.disabled=false;stop.classList.remove('orbit-stopping');g.renderPending?.();
  commandStatus(g.impersonate?'Не удалось подтвердить остановку Имперсонейта. Проверь черновик после обновления, не повторяй запрос.':'Не удалось подтвердить остановку. Проверь историю после обновления, не повторяй запрос.',{ttl:15000});
  return job??null;
 })();
 await g.stopTask;
}
async function waitForJob(g,initial){
 let job=initial,failures=0,stoppingSince=null;
 const observing=()=>generation===g&&(!g.controller.signal.aborted||g.stopReconcile&&!g.detached);
 while(observing()){
  if(job?.state==='stopping'){stoppingSince??=Date.now();if(Date.now()-stoppingSince>30000)return null;}else stoppingSince=null;
  if(job&&!jobRunning(job))return job;
  if(g.stopReceipt){job=g.stopReceipt;g.stopReceipt=null;if(!jobRunning(job))return job}
  if(job&&!g.stopping)commandStatus('✧ Генерация продолжается на сервере · можно вернуться позже',{owner:g,ttl:null});
  if(job||failures)await new Promise(resolve=>{const finish=()=>{clearTimeout(timer);if(g.wakePoll===finish)g.wakePoll=null;resolve()};const timer=setTimeout(finish,g.stopping?100:900);g.wakePoll=finish});
  if(g.stopReceipt){job=g.stopReceipt;g.stopReceipt=null;if(!jobRunning(job))return job}
  if(!observing())return null;
  try{job=await jobStatus(g.id,g.jobId);failures=0;if(!job)return null}
  catch{if(++failures>=6)return null;}
 }
 return null;
}
async function clearSubmittedDraft(job){
 const a=active,at=draftState.updatedAt,text=draft.value;
 if(!a||a.id!==job.story||a.revision!==job.savedRevision||job.mode!=='send'||at!==job.draftAt||!job.draftHash||!text||!crypto.subtle)return;
 try{
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  const hash=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash===job.draftHash&&active===a&&draftState.updatedAt===at&&draft.value===text){draft.value='';saveDraft(true)}
 }catch{/* never discard an unverified draft */}
}
async function followBackground(job,a){
 if(generation||busy||opening||active!==a)return;
 const g={id:a.id,jobId:job.id,controller:new AbortController(),submitted:true,stopping:false,background:true,impersonate:job.mode==='impersonate'};
 clearStatus();generation=g;busy=true;sync();
 const ticket=serial;
 const still=()=>generation===g&&active?.id===a.id&&serial===ticket;
 try{
  const done=jobRunning(job)?await waitForJob(g,job):job;
  if(!still())return;
  if(done?.state==='saved'&&Number.isSafeInteger(done.savedRevision)){
   let adopted=true;
   if(active.revision<done.savedRevision){
    adopted=await adoptRevision(a,done.savedRevision,ticket,false,{revealNonstream:true});
    if(adopted===null)adopted=await openStory(a.id,null,()=>generation===g&&active?.id===a.id,{revealNonstream:true});
   }
   if(generation===g&&active?.id===a.id){
    if(adopted){await clearSubmittedDraft(done);commandStatus('✧ Ответ сохранён в истории')}
    else commandStatus('Ответ сохранён на сервере · обнови историю, не повторяй запрос.',{ttl:15000});
   }
  }else if(done?.state==='draft-ready'&&done.mode==='impersonate'){await adoptImpersonateDraft(a);commandStatus('✧ Черновик готов, не отправлен')}
  else if(done&&g.impersonate)commandStatus(done.state==='stopped'?'Имперсонейт остановлен: черновик не изменён':(done.message||'Черновик не получен'),{ttl:12000});
  else if(done)commandStatus(done.state==='stopped'?'Генерация остановлена · проверь Recovery Vault':(done.message||'Генерация не завершилась')+' · проверь Recovery Vault',{ttl:12000});
  else if(!g.controller.signal.aborted)commandStatus('Не удалось проверить фоновую генерацию. Открой историю снова, не повторяй запрос.',{ttl:15000});
 }finally{if(generation===g){clearStatus(g);generation=null;busy=false;sync();void refreshVaultNotice()}}
}
async function checkBackground(a){
 if(!a||active!==a||generation||busy||opening||backgroundCheck?.story===a.id)return;
 backgroundCheck?.controller.abort();const check={story:a.id,controller:new AbortController()};backgroundCheck=check;
 try{
  const job=await jobStatus(a.id,null,check.controller.signal);
  if(active!==a||generation||busy||opening||!job)return;
  if(jobRunning(job)&&job.direct)return; // direct jobs cannot be reattached
  if(jobRunning(job)||job.state==='saved'&&job.savedRevision>a.revision)void followBackground(job,a);
  else if(job.state==='saved')await clearSubmittedDraft(job);
  else if(job.state==='draft-ready'&&job.mode==='impersonate'&&job.revision===a.revision)await adoptImpersonateDraft(a);
 }catch{/* normal opening remains available; server still prevents duplicate jobs */}finally{if(backgroundCheck===check)backgroundCheck=null}
}

export const readyChronicle=()=>!busy&&!opening&&!generation&&active?.chronicleNotice==='draft-ready'&&active.chronicleDraftId?{id:active.id,draft:active.chronicleDraftId}:null;
export const macroRuntime=()=>({isMobile:/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||navigator.maxTouchPoints>1&&matchMedia('(pointer: coarse)').matches,firstDisplayed:macroDisplayedIndex()});
export const currentStory=()=>active?{id:active.id,title:active.title,revision:active.revision,assistant:active.assistant===true,messages:active.messages,identity:structuredClone(active.identity),spectrum:structuredClone(active.spectrum)}:null;
export async function adoptMemoryRevision(expected,revision){if(!active||active.id!==expected.id||active.revision!==expected.revision||busy)throw Error('История изменилась; обнови её');const a=active,ticket=serial;busy=true;sync();try{void revisionEvents.committed(a,{id:a.id,revision,messages:a.messages},{op:'memory'});const adopted=await adoptRevision(a,revision,ticket);if(adopted===null){if(!await openStory(a.id,Math.max(0,Number($('number').value)-1),()=>active?.id===a.id))throw Error('История изменилась')}else if(!adopted)throw Error('История изменилась');return currentStory()}finally{busy=false;sync()}}
// Unknown revision after a lost response: refresh without emitting a fictitious commit.
export async function refreshMemoryStory(expected){if(!active||active.id!==expected.id||active.revision!==expected.revision||busy||generation||opening)throw Error('История изменилась; обнови её');const a=active;busy=true;sync();try{if(!await openStory(a.id,Math.max(0,Number($('number').value)-1),()=>active?.id===a.id&&active.revision===a.revision))throw Error('История изменилась');return currentStory()}finally{busy=false;sync()}}
export async function saveMemory(expected,action){if(!active||active.id!==expected.id||active.revision!==expected.revision||busy)throw Error('История изменилась');if(!await operation({op:'memory',action},Math.max(0,Number($('number').value)-1)))throw Error($('status').textContent||'Не удалось сохранить память');return currentStory()}
export async function saveVariables(expected,values){if(!active||active.id!==expected.id||active.revision!==expected.revision||busy)throw Error('История изменилась');if(!await operation({op:'variables',values},Math.max(0,Number($('number').value)-1)))throw Error($('status').textContent||'Не удалось сохранить переменные');return currentStory()}
export async function saveSpectrum(expected,settings){if(!active||active.id!==expected.id||active.revision!==expected.revision||busy)throw Error('Story changed');if(!await operation({op:'spectrum',settings},Math.max(0,Number($('number').value)-1)))throw Error('Could not save settings');return currentStory()}
export async function reapplyRecentRegex(expected){
 if(!active||active.id!==expected.id||active.revision!==expected.revision||busy)throw Error('Story changed');
 const a=active,ticket=serial;busy=true;sync();
 try{const result=await (await api('/'+a.id,{revision:a.revision,op:'regex-reapply-recent'})).json();
  if(result.revision!==a.revision){void revisionEvents.committed(a,result,{op:'regex-reapply-recent'});const adopted=await adoptRevision(a,result.revision,ticket);if(adopted===null){if(!await openStory(a.id,Math.max(0,Number($('number').value)-1),()=>active?.id===a.id))throw Error('Story changed')}else if(!adopted)throw Error('Story changed')}
  return result.regexReapply;
 }finally{busy=false;sync()}
}
export async function renameUserHistory(expected,from,to,first,last){
 if(!active||active.id!==expected.id||active.revision!==expected.revision||busy)throw Error('История изменилась. Откройте настройки заново.');
 if(!await operation({op:'rename-user-history',from,to,first,last},Math.max(0,Number($('number').value)-1)))throw Error('Не удалось переименовать сообщения. Проверьте статус истории.');
 return currentStory()
}
// Remember explicit persona choices independently of chat revisions and RP preset settings.
const lastPersonaKey='starlight-last-persona-v1';
const personaIdOK=value=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
function lastPersona(){try{const value=JSON.parse(localStorage.getItem(lastPersonaKey)||'null');return value&&(value.persona===null||personaIdOK(value.persona))&&(value.facet===null||personaIdOK(value.facet))&&(!value.facet||value.persona)?value:null}catch{return null}}
function rememberLastPersona(binding){try{localStorage.setItem(lastPersonaKey,JSON.stringify({persona:binding?.persona??null,facet:binding?.facet??null}))}catch(e){console.warn('Could not persist last persona',e)}}
async function newStoryPersona(){
 const saved=lastPersona();if(!saved?.persona)return {};
 const response=await fetch('/api/identity/'+saved.persona);
 if(response.status===404){rememberLastPersona(null);return {}}
 if(!response.ok)throw Error('Не удалось проверить последнюю персону');
 const value=await response.json();
 if(value.kind!=='persona'||value.deleted||saved.facet&&!value.facets?.some(f=>f.id===saved.facet)){rememberLastPersona(null);return {}}
 return {persona:saved.persona,facet:saved.facet};
}
export async function bindStory(expected,binding,{rememberPersona=false}={}){if(!active||active.id!==expected.id||active.revision!==expected.revision||busy)throw Error('История изменилась. Откройте настройки заново.');if(!await operation({op:'identity',binding},Math.max(0,Number($('number').value)-1)))throw Error('Не удалось сохранить привязку. Проверьте статус истории.');const saved=currentStory();if(rememberPersona||(expected.identity?.persona??null)!==(saved.identity?.persona??null)||(expected.identity?.facet??null)!==(saved.identity?.facet??null))rememberLastPersona(saved.identity);return saved}

const draft=$('narrative-draft'),tools=$('narrative-tools'),send=$('narrative-send'),dialog=$('narrative-dialog');
// Top scroll-edge indicator: never change the draft, caret or scroll position.
let draftEdgeFrame=0,draftMeasureFrame=0,lastDraftWidth=-1;
function scheduleDraftSize(){
 if(draftMeasureFrame)return;
 draftMeasureFrame=requestAnimationFrame(()=>{
  draftMeasureFrame=0;if(!draft.clientWidth)return;
  const css=getComputedStyle(draft),line=Number.parseFloat(css.lineHeight)||20;
  const configured=Number.parseFloat(css.getPropertyValue('--composer-height'))||42;
  const base=Math.max(1,Math.min(3,Math.floor((configured-12)/line)));
  const current=draft.clientHeight,scroll=draft.scrollTop;
  // Measure the real native wrapped content with a one-line scrollport.
  draft.style.height=line+'px';
  const content=Math.max(1,Math.ceil((draft.scrollHeight-.5)/line));
  const height=Math.min(3,Math.max(base,content))*line;
  draft.style.height=height+'px';
  // Keep the scroll position when editing existing long text; browsers clamp it
  // automatically when the content shrinks. Never alter selection or value.
  if(current&&scroll)draft.scrollTop=scroll;
  scheduleDraftEdges();
 });
}
function scheduleDraftEdges(){if(draftEdgeFrame)return;draftEdgeFrame=requestAnimationFrame(()=>{draftEdgeFrame=0;const max=Math.max(0,draft.scrollHeight-draft.clientHeight),top=Math.max(0,draft.scrollTop),hasText=!!draft.value&&draft.clientHeight>0;draft.dataset.overflowAbove=String(hasText&&max>1&&top>1)})}
draft.addEventListener('scroll',scheduleDraftEdges,{passive:true});
new ResizeObserver(()=>{scheduleDraftEdges();const width=draft.clientWidth;if(width!==lastDraftWidth){lastDraftWidth=width;scheduleDraftSize()}}).observe(draft);
draft.addEventListener('input',scheduleDraftSize);
document.addEventListener('starlight:appearance',scheduleDraftSize);
document.fonts?.ready.then(scheduleDraftSize);
function draftText(text){if(text!==draft.value&&draftState.impersonate){const {impersonate,...rest}=draftState;draftState=rest;}draft.value=text;saveDraft(true)}
function insertReply(text){if(!active||busy)return;const start=draft.selectionStart??draft.value.length,end=draft.selectionEnd??start;let value=draft.value.slice(0,start)+text+draft.value.slice(end);const escape=start===0&&value.startsWith('/');if(escape)value='/'+value;draftText(value);const cursor=start+text.length+(escape?1:0);draft.focus();draft.setSelectionRange(cursor,cursor)}
const quickReplyButton=$('quick-replies-toggle');
const quickReplyMenu=bindQuickReplies({draft,trigger:quickReplyButton,popup:$('quick-replies-popover'),currentStory,canEdit:()=>!!active&&!busy,insert:insertReply,runScript:runStoryScript,openSettings:()=>document.dispatchEvent(new Event('starlight:quick-reply-settings'))});

const personaButton=$('quick-persona'),personaPopup=$('persona-popover'),personaContent=$('persona-quick-content');
let personaEpoch=0;
function closePersonas(){personaEpoch++;personaPopup.hidden=true;personaButton.setAttribute('aria-expanded','false')}
document.addEventListener('starlight:identity-saved',e=>{
 const item=e.detail;if(!active||!item?.id)return;
 if(active.identity?.persona===item.id){activePersona={name:item.facets?.find(f=>f.id===active.identity?.facet)?.name||item.name,portrait:facetPortrait(item,active.identity.facet)};refreshIdentityPortrait(active.id,'user',activePersona.portrait);paintPersonaButton()}
 if(active.assistant&&item.id==='assistant'||active.identity?.character===item.id)refreshIdentityPortrait(active.id,'assistant',item.portrait);
});
let paintedPersona='';
function paintPersonaButton(){
 personaButton.disabled=!active||busy||active.assistant===true;
 const name=activePersona?.name??'Персона не выбрана',hash=activePersona?.portrait;
 personaButton.title=name+(active?.identity?.locked?' · закреплена':'')+' · быстрый выбор';
 const key=JSON.stringify([name,hash??null,!!active?.identity?.locked]);if(key===paintedPersona){if(!active)closePersonas();return}paintedPersona=key;
 personaButton.replaceChildren();
 if(hash&&/^[a-f0-9]{64}$/.test(hash)){const img=el('img');img.src='/api/identity/asset/'+hash;img.alt='';img.className='velvet-portrait';personaButton.append(img)}else personaButton.append(el('span','persona-star-glyph'));
 if(!active)closePersonas();
}
async function openPersonas(){
 if(!active||busy||active.assistant)return;const expected=currentStory(),token=++personaEpoch;personaPopup.style.setProperty('--persona-available',Math.max(80,personaButton.getBoundingClientRect().top-document.querySelector('.story-workspace').getBoundingClientRect().top-15)+'px');personaPopup.hidden=false;personaButton.setAttribute('aria-expanded','true');personaContent.replaceChildren(el('p','persona-quick-status','Загрузка…'));
 const still=()=>token===personaEpoch&&!personaPopup.hidden&&active?.id===expected.id&&active?.revision===expected.revision;
 try{const response=await fetch('/api/identity');if(!response.ok)throw Error('Не удалось открыть персоны');const data=await response.json();if(!still())return;
 const binding=expected.identity??{},locked=!!binding.locked,items=data.items.filter(x=>x.kind==='persona'),grid=el('div','persona-quick-grid'),status=el('p','persona-quick-status',locked?'Персона закреплена · разблокируй в Personas.':'Выбери портрет'),filter=el('input','persona-quick-search');filter.type='search';filter.placeholder='Поиск персоны…';filter.setAttribute('aria-label','Поиск персоны');
 const facetHost=el('div','persona-quick-facets');let saving=false;
 async function choose(persona,facet){
  if(!still()||saving||locked)return;
  if((binding.persona??null)===persona&&(binding.facet??null)===facet){rememberLastPersona(binding);closePersonas();return}
  saving=true;for(const b of personaContent.querySelectorAll('button'))b.disabled=true;status.textContent='Сохранение…';
  try{await bindStory(expected,{...binding,persona,facet},{rememberPersona:true});closePersonas()}catch(e){if(still()){status.textContent=e.message;for(const b of personaContent.querySelectorAll('button'))b.disabled=locked;saving=false}}
 }
 function showFacets(item){facetHost.replaceChildren();if(!item.facets?.length){choose(item.id,null);return}
  facetHost.append(el('p','persona-quick-status',item.name+' · воплощение'));
  for(const [id,name] of [[null,'Original'],...item.facets.map(f=>[f.id,f.name])]){const b=button(name,()=>choose(item.id,id));const h=facetPortrait(item,id);if(h){const img=el('img','facet-picker-portrait');img.src='/api/identity/asset/'+h;img.alt='';b.prepend(img)}b.disabled=locked;b.classList.add('persona-facet-choice');const selected=binding.persona===item.id&&(binding.facet??null)===id;b.setAttribute('aria-pressed',String(selected));if(selected){const mark=el('span','persona-facet-selected','✦');mark.setAttribute('aria-hidden','true');b.append(mark);b.setAttribute('aria-label',name+' · выбрано')}facetHost.append(b)}settleContent(facetHost);facetHost.scrollIntoView({block:'nearest'});
 }
 function render(){grid.replaceChildren();const q=filter.value.trim().toLocaleLowerCase();for(const item of items.filter(x=>!q||x.name.toLocaleLowerCase().includes(q))){
  const b=button('',()=>showFacets(item));b.className='persona-tarot';b.title=item.name;b.setAttribute('aria-label','Выбрать персону '+item.name);b.setAttribute('aria-pressed',String(binding.persona===item.id));b.disabled=locked;
  const portrait=el('span','persona-tarot-art');if(item.portrait&&/^[a-f0-9]{64}$/.test(item.portrait)){const img=el('img');img.src='/api/identity/asset/'+item.portrait;img.alt='';img.loading='lazy';img.decoding='async';portrait.append(img)}else portrait.append(el('span','persona-star-glyph'));
  b.append(portrait,el('span','persona-tarot-name',item.name));if(binding.persona===item.id)b.append(el('span','persona-selected-star','✦'));grid.append(b);
 }if(!grid.children.length)grid.append(el('p','persona-quick-status','Нет подходящих персон.'))}
 filter.oninput=render;const clear=button('Без персоны',()=>choose(null,null));clear.disabled=locked;clear.className='persona-clear';
 const outfits=el('div','persona-quick-outfits'),current=items.find(x=>x.id===binding.persona),currentFacet=current?.facets?.find(f=>f.id===binding.facet),wardrobe=currentFacet??current;
 if(current)status.textContent=(locked?'Персона закреплена · ':'Активная персона · ')+(currentFacet?.name??current.name)+(binding.facet&&!currentFacet?' · Facet недоступен':'');
 if(wardrobe&&(wardrobe.portraitVariants?.length||currentFacet?.portrait)){
  outfits.append(el('p','persona-quick-status','✧ Образы · '+wardrobe.name));const strip=el('div','persona-wardrobe-grid');
  for(const hash of [...(currentFacet?[null]:[]),...new Set([wardrobe.portrait,...(wardrobe.portraitVariants??[])].filter(Boolean))]){
   const tile=button('',async()=>{if(!still()||saving||hash===(wardrobe.portrait??null))return;saving=true;for(const b of personaContent.querySelectorAll('button'))b.disabled=true;try{
    let patch={revision:current.revision,portrait:hash};
    if(currentFacet){
     const get=await fetch('/api/identity/'+current.id),full=await get.json();if(!get.ok||full.revision!==current.revision||!full.facets?.some(f=>f.id===currentFacet.id))throw Error('Персона изменилась. Открой выбор заново.');
     if(!still())return;
     patch={revision:full.revision,facets:full.facets.map(f=>f.id===currentFacet.id?{...f,portrait:hash}:f)};
    }
    const r=await fetch('/api/identity/'+current.id,{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(patch)});
    const v=await r.json();if(!r.ok)throw Error(v.error||'Не удалось сменить портрет');
    document.dispatchEvent(new CustomEvent('starlight:identity-saved',{detail:v}));if(still())closePersonas();
   }catch(e){if(still()){status.textContent=e.message;for(const b of personaContent.querySelectorAll('button'))b.disabled=locked;for(const b of strip.querySelectorAll('button'))b.disabled=false;saving=false}}});
   tile.className='persona-outfit';tile.setAttribute('aria-label',hash===null?'Наследовать портрет персоны':hash===wardrobe.portrait?'Текущий образ':'Сменить образ');tile.setAttribute('aria-pressed',String(hash===(wardrobe.portrait??null)));const display=hash??current.portrait;if(display){const img=el('img');img.src='/api/identity/asset/'+display;img.alt='';img.loading='lazy';tile.append(img)}else tile.append(el('span','','↳'));if(hash===null)tile.append(el('span','facet-inherit-mark','↳'));if(hash===(wardrobe.portrait??null))tile.append(el('span','persona-outfit-star','✦'));strip.append(tile);
  }outfits.append(strip);
 }
 personaContent.replaceChildren(status,outfits,filter,grid,facetHost,clear);render();settleContent(personaContent);
 }catch(e){if(still())personaContent.replaceChildren(el('p','persona-quick-status',e.message))}
}
personaButton.onclick=()=>personaPopup.hidden?openPersonas():closePersonas();
document.addEventListener('pointerdown',e=>{if(!personaPopup.hidden&&!personaPopup.contains(e.target)&&!personaButton.contains(e.target))closePersonas()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!personaPopup.hidden){closePersonas();personaButton.focus()}});
document.addEventListener('starlight:opening',closePersonas);
document.addEventListener('starlight:closed',closePersonas);

// Immediate browser copy plus a debounced, library-local durable copy.
const draftScope=document.querySelector('meta[name="starlight-draft-scope"]')?.content||'legacy';
const draftKey=id=>'starlight-draft:v2:'+draftScope+':'+id;
const emptyDraft=()=>({text:'',role:'user',updatedAt:0});
let draftState=emptyDraft();
const pendingDrafts=new Map(),draftTransfers=new Map();
function localDraft(id){try{const v=JSON.parse(localStorage.getItem(draftKey(id))||'null');return v&&typeof v.text==='string'&&Number.isSafeInteger(v.updatedAt)?v:null}catch{return null}}
function rememberDraft(id,v){try{localStorage.setItem(draftKey(id),JSON.stringify(v));return true}catch{return false}}
function flushDraft(id){
 const p=pendingDrafts.get(id);if(!p)return;clearTimeout(p.timer);pendingDrafts.delete(id);
 const body=JSON.stringify(p.record);
 const transfer=fetch('/api/stories/'+id+'/draft',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body,keepalive:new TextEncoder().encode(body).length<=48000}).then(r=>{if(!r.ok)throw Error('Draft write failed');if(active?.id===id&&!p.local)draft.title='Черновик сохранён на устройстве';return true}).catch(()=>{if(active?.id===id&&!p.local)draft.title='Не удалось сохранить черновик. Скопируй текст перед закрытием.';return false});
 draftTransfers.set(id,transfer);void transfer.finally(()=>{if(draftTransfers.get(id)===transfer)draftTransfers.delete(id)});return transfer;
}
function queueDraft(id,record,local){const old=pendingDrafts.get(id);if(old)clearTimeout(old.timer);pendingDrafts.set(id,{record,local,timer:setTimeout(()=>flushDraft(id),250)})}
function saveDraft(flush=false){
 scheduleDraftSize();scheduleDraftEdges();if(!active)return;const id=active.id,text=draft.value,role=$('narrative-role').value==='assistant'?'assistant':'user';
 if(text!==draftState.text||role!==draftState.role){const origin=role==='user'&&text.trim()?draftState.impersonate:null;draftState={text,role,updatedAt:Math.max(Date.now(),draftState.updatedAt+1),...(origin?{impersonate:{...origin,edited:origin.edited||text!==draftState.text}}:{})};const local=rememberDraft(id,draftState);if(!local)draft.title='Сохраняю черновик на локальном сервере…';queueDraft(id,draftState,local)}
 if(flush)flushDraft(id);
}
async function readDraft(id,{signal}={}){
 let local=localDraft(id),remote=null;
 const deadline=localReadSignal(15000,signal);try{const r=await fetch('/api/stories/'+id+'/draft',{headers:{'X-Starlight-Import':'1'},signal:deadline});if(r.ok)remote=(await r.json()).draft}catch(e){if(deadline.aborted)throw localReadError(deadline.reason);}
 if(!local&&!remote){try{const old=JSON.parse(localStorage.getItem('starlight-draft:'+id)||'null');if(old&&typeof old.text==='string'){local={text:old.text,role:old.role==='assistant'?'assistant':'user',updatedAt:Date.now()};if(rememberDraft(id,local))localStorage.removeItem('starlight-draft:'+id)}}catch{}}
 const current=localDraft(id);if(current&&(!local||current.updatedAt>local.updatedAt))local=current;
 if(local&&(!remote||local.updatedAt>remote.updatedAt)){queueDraft(id,local,rememberDraft(id,local));return local}
 if(remote){rememberDraft(id,remote);return remote}
 return emptyDraft();
}
// Called only after leaving an active chat (or failing to open a just-created one).
// The server independently checks the exact revision, durable draft and recovery.
function discardOnExit(story,{unopened=false,closing=false}={}){
 if(!story?.unstarted||story.revision!==0||pendingDiscards.has(story.id))return;
 const id=story.id,isCurrent=active?.id===id;
 if(isCurrent&&(draft.value.trim()||generation||failedVault))return;
 if(!isCurrent&&!unopened)return;
 if(localDraft(id)?.text.trim())return;
 const transfer=draftTransfers.get(id);
 if(closing&&transfer)return; // do not race pending writes during document unload
 const send=async()=>{
  if(!closing&&active?.id===id)return;
  if(localDraft(id)?.text.trim())return;
  const r=await fetch('/api/stories/'+id+'/discard-empty',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({revision:story.revision}),keepalive:true});
  if(r.ok&&(await r.json()).discarded&&!localDraft(id)?.text.trim()){try{localStorage.removeItem(draftKey(id));localStorage.removeItem('starlight-draft:'+id)}catch{}}
 };
 const task=(transfer?transfer.then(ok=>{if(ok)return send()}):Promise.resolve().then(send)).catch(()=>{});
 pendingDiscards.set(id,task);void task.finally(()=>{if(pendingDiscards.get(id)===task)pendingDiscards.delete(id)});
}
let marks=new Map(),marksSerial=0;
function marksFor(row){return marks.get(active?.rowIds[row.id])??[]}
async function refreshMarks(story){const ticket=++marksSerial;try{const data=await luminanceRequest({marks:story});if(ticket!==marksSerial||active?.id!==story)return;marks=new Map();for(const item of data.items){const rows=marks.get(item.message)??[];rows.push(item);marks.set(item.message,rows)}document.dispatchEvent(new Event('starlight:luminance'))}catch(e){if(active?.id===story){showStatus(e.message,{ttl:12000})}}}
export function mountStoryLuminance(parent,close){
 mountLuminance(parent,{current:currentStory,changed:id=>{if(active?.id===id)refreshMarks(id)},locate:async(target,guard)=>{
  if(!await openStory(target.story,target.index,guard))return;
  if(target.kind==='gold'&&target.variant!==target.chosen){if(active.revision!==target.revision||active.rowIds[target.index]!==target.message)throw Error('История изменилась; открой запись заново');if(!await operation({op:'select',message:target.message,variant:target.variant},target.index))throw Error('Не удалось открыть вариант')}
  if(target.kind==='ribbon'&&document.body.dataset.reading!=='book')$('book-toggle').click();
  close();if(target.changed){showStatus('Исходный текст изменился; первоначальный фрагмент сохранён в Luminance.',{ttl:12000})}
 }});
}
function eraseUndoCount(row){return active?.eraseUndo?.[active.rowIds[row.id]]??0}
function editTicket(row){return active&&active.rowIds[row.id]?{story:active.id,revision:active.revision,message:active.rowIds[row.id],index:row.id}:null}
function swipeState(row){const canContinue=!!active&&row.role==='assistant'&&!!active.rowIds[row.id]&&!!selectedConnection(active.id);return {busy:busy||!active,connected:canContinue&&row.id===active.messages-1,canContinue}}
const brandTitle=$('brand-title'),brandName=$('brand-name'),brandSubtitle=$('brand-subtitle');
let titleFitFrame=0,lastTitleWidth=-1;
function fitStoryTitle(){
 if(titleFitFrame)return;
 titleFitFrame=requestAnimationFrame(()=>{
  titleFitFrame=0;if(brandTitle.dataset.story!=='true')return;
  const width=brandTitle.clientWidth;if(!width)return;
  // Measure only when the story or available width changes, never during a swipe.
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)return;
  const css=getComputedStyle(brandName),text=brandName.textContent;
  let size=15;const chars=Array.from(text).length;
  for(;size>11;size-=.5){ctx.font=css.fontWeight+' '+size+'px '+css.fontFamily;if(ctx.measureText(text).width+chars*size*.025<=width-2)break}
  brandTitle.style.setProperty('--fitted-title',size+'px');
 });
}
new ResizeObserver(entries=>{const width=entries[0].contentRect.width;if(width!==lastTitleWidth){lastTitleWidth=width;fitStoryTitle()}}).observe(brandTitle);
document.fonts?.ready.then(fitStoryTitle);
function sync(){
 scheduleDraftSize();scheduleDraftEdges();
 const title=active?.title||'SILVER',isStory=String(!!active);
 if(brandName.textContent!==title||brandTitle.dataset.story!==isStory){
  brandName.textContent=title;brandTitle.dataset.story=isStory;brandSubtitle.hidden=!!active;fitStoryTitle();
 }
 brandTitle.disabled=!active||busy;brandTitle.title=active?'Переименовать чат · '+title:'Silver Grimoire';
 document.body.dataset.assistant=active?.assistant?'on':'off';const enabled=!!active,connection=active?selectedConnection(active.id):null;tools.hidden=!enabled;quickReplyButton.hidden=!enabled||!quickRepliesEnabled();quickReplyButton.disabled=!enabled||busy||!quickRepliesEnabled();if(!enabled||busy||!quickRepliesEnabled())quickReplyMenu.close();draft.disabled=!enabled||busy;send.disabled=!enabled||busy;draft.placeholder=enabled?(connection?'Продолжение истории…':'Добавить сообщение вручную…'):'Открой историю…';
 draft.setAttribute('aria-label',enabled?'Черновик сообщения':'Поле ввода сообщения');send.setAttribute('aria-label',enabled?(connection?'Отправить модели':'Добавить сообщение'):'Отправить — пока недоступно');send.title=connection?'Отправить модели '+connection.model:enabled?'Сохранить сообщение без API':'Открой историю';stop.hidden=!generation;stop.disabled=!!generation?.stopping;stop.classList.toggle('orbit-stopping',!!generation?.stopping);send.hidden=!!generation;$('generation-repeat').hidden=$('generation-continue').hidden=!connection||active?.lastRole!=='assistant';$('generation-repeat').disabled=$('generation-continue').disabled=$('generation-manual').disabled=busy||!enabled;$('generation-impersonate').hidden=!connection||active?.assistant===true||active?.lastRole!=='assistant';$('generation-impersonate').disabled=busy||!enabled;
 $('composer-status').textContent=enabled?(connection?connection.model:'Ручное редактирование')+(active.chronicleNotice==='draft-ready'?' · ✧ том готов':''):'Только чтение';
 $('narrative-undo').disabled=busy||!active?.undo;$('narrative-redo').disabled=busy||!active?.redo;
 for(const id of ['narrative-clone','narrative-rename','narrative-refresh','narrative-role'])$(id).disabled=busy||!enabled;
 const exportLink=$('narrative-export');exportLink.setAttribute('aria-disabled',String(!enabled||busy));if(enabled){exportLink.href='#';exportLink.removeAttribute('download')}else exportLink.removeAttribute('href');
 switchMagic(active);paintPersonaButton();document.dispatchEvent(new Event('starlight:swipe-state'));publishStoryState();
}
let exportingChat=false;
$('narrative-export').addEventListener('click',async e=>{
 e.preventDefault();if(exportingChat||busy||!active)return;
 const story=active;exportingChat=true;const link=$('narrative-export');link.setAttribute('aria-busy','true');
 try{await flushIdentityEdits();await downloadStoryFile(story);if(active?.id===story.id)$('composer-status').textContent='✧ JSONL подготовлен к скачиванию'}
 catch(error){if(active?.id===story.id)$('composer-status').textContent='Экспорт: '+error.message}
 finally{exportingChat=false;link.removeAttribute('aria-busy')}
});
function clear(){const previous=active?.id;saveDraft(true);discardOnExit(active);failedVault=null;++vaultEpoch;vaultRead.cancel();storyRead.cancel();backgroundCheck?.controller.abort();backgroundCheck=null;if($('recovery-vault-notice'))$('recovery-vault-notice').hidden=true;quickReplyMenu.close();detachGeneration();active=null;activePersona=null;marks=new Map();marksSerial++;serial++;draftState=emptyDraft();draft.value='';draft.title='';sync();if(previous)void eventSource.emit(event_types.CHAT_CHANGED,null)}
document.addEventListener('starlight:opening',()=>{if(!opening)clear()});
document.addEventListener('starlight:closed',clear);
document.addEventListener('starlight:connections',sync);
document.addEventListener('starlight:quick-replies-preference',sync);
draft.addEventListener('input',()=>{if(draft.value.trim())clearEmptySendHint();saveDraft()});$('narrative-role').onchange=()=>saveDraft();window.addEventListener('pagehide',event=>{saveDraft(true);for(const id of pendingDrafts.keys())flushDraft(id);if(!event.persisted)discardOnExit(active,{closing:true})});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveDraft(true);else void checkBackground(active)});
export async function openStory(id,anchor=null,guard=()=>true,{newStory=false,revealNonstream=false}={}){
 if(active?.id!==id&&hasPendingIdentityEdits())await flushIdentityEdits();
 if(generation&&active?.id!==id)detachGeneration();
 const ticket=++serial,controller=storyRead.replace(),signal=controller.signal;
 try{
 let v=await(await api('/'+id,undefined,{signal})).json();
 if(v.trashed)throw Error('Чат находится в корзине. Сначала восстановите его.');
 if(v.lazy){if(ticket!==serial||!guard())return false;const loader=beginLoading('✧ Архив истории',{detail:'Подготавливаю историю…'});try{v=await(await api('/'+id+'/materialize',{})).json()}finally{loader.end()}if(ticket!==serial||!guard())return false}
 const links=v.identity||{};
 const [blob,identities]=await Promise.all([(await api('/'+id+'/jsonl?revision='+v.revision,undefined,{signal})).blob(),Promise.all([['assistant',v.assistant?'assistant':links.character],['user',links.persona]].filter(([,id])=>id).map(async([role,id])=>{try{const res=await fetch('/api/identity/'+id,{signal:localReadSignal(15000,signal)});if(!res.ok)return [];const data=await res.json();return [role,{portrait:role==='user'?facetPortrait(data,links.facet):data.portrait,name:(role==='user'?data.facets?.find(f=>f.id===links.facet)?.name:null)||data.name}]}catch{return []}})).then(entries=>Object.fromEntries(entries.filter(x=>x.length===2)))]);
 if(ticket!==serial||!guard())return false;
 const portraits=Object.fromEntries(Object.entries(identities).map(([role,v])=>[role,v.portrait])),names=Object.fromEntries(Object.entries(identities).map(([role,v])=>[role,v.name]));
 if(active?.id!==id){saveDraft(true);const saved=await readDraft(id,{signal});if(ticket!==serial||!guard())return false;saveDraft(true);discardOnExit(active);draftState=saved;draft.value=saved.text;$('narrative-role').value=saved.role==='assistant'?'assistant':'user';draft.title=''}
 if(active?.id!==id){marks=new Map();marksSerial++;failedVault=null;if($('recovery-vault-notice'))$('recovery-vault-notice').hidden=true}
 const previousStory=active?.id;active=v;activePersona=identities.user??null;if(!v.assistant&&links.persona&&identities.user&&lastPersona()===null)rememberLastPersona(links);opening=true;try{openHistory(new File([blob],v.title,{type:'application/json'}),{id,anchor,action,editTicket,eraseUndoCount,marksFor,portraits,names,swipeState,preset:v.spectrum?.preset??null,character:links.character??null,assistant:v.assistant===true,revealNonstream})}finally{opening=false}sync();refreshMarks(id);void refreshVaultNotice();if(previousStory!==id)void eventSource.emit(event_types.CHAT_CHANGED,id);if(newStory&&!v.assistant)document.dispatchEvent(new CustomEvent('starlight:new-story',{detail:{id,title:v.title}}));setTimeout(()=>void checkBackground(v),0);return true;
 }catch(error){if(signal.aborted||ticket!==serial||!guard())return false;throw localReadError(error)}finally{storyRead.finish(controller)}
}
async function adoptRevision(a,revision,ticket,identityChanged=false,{revealNonstream=false,preservePosition=null}={}){
 let delta;try{delta=await(await api('/'+a.id+'/delta?base='+a.revision+'&revision='+revision)).json()}catch{return null}
 if(ticket!==serial||active?.id!==a.id)return false;
 if(delta.reload)return null;
 let options={};if(identityChanged){
  const links=delta.story.identity||{},entries=await Promise.all([['assistant',links.character],['user',links.persona]].filter(([,id])=>id).map(async([role,id])=>{const res=await fetch('/api/identity/'+id);if(!res.ok)throw Error('Не удалось загрузить портрет');const data=await res.json();return [role,{...data,portrait:role==='user'?facetPortrait(data,links.facet):data.portrait,name:(role==='user'?data.facets?.find(f=>f.id===links.facet)?.name:null)||data.name}]}));
  if(ticket!==serial||active?.id!==a.id)return false;
  const identities=Object.fromEntries(entries);activePersona=identities.user??null;options={portraits:Object.fromEntries(entries.map(([k,v])=>[k,v.portrait])),names:Object.fromEntries(entries.map(([k,v])=>[k,v.name]))};
 }
 if(!patchHistory(delta,{...options,revealNonstream,preservePosition,preset:delta.story.spectrum?.preset??null,character:delta.story.identity?.character??null}))return null;
 active=delta.story;$('story-title').textContent=active.title;sync();return true;
}
async function operation(payload,anchor,position=null){
 if(!active||busy)return false;const preservePosition=payload.op==='edit'&&(position||anchor<active.messages-1)?(position??readerPosition()):null;if(payload.op!=='recover-partial')discardLive(!!preservePosition);
 const a=active,ticket=serial;busy=true;sync();
 try{const v=await(await api('/'+a.id,{revision:a.revision,...payload,...(['branch','clone'].includes(payload.op)&&!a.assistant?{roleplay:true}:{})})).json();
  void revisionEvents.committed(a,v,payload);
  if(ticket!==serial||active?.id!==a.id)return false;
  if(v.id===a.id){const adopted=await adoptRevision(a,v.revision,ticket,payload.op==='identity'||payload.op==='undo'||payload.op==='redo',{preservePosition});if(adopted!==null)return adopted}const latest=preservePosition&&readerPosition();return await openStory(v.id,preservePosition?(latest.intent===preservePosition.intent?preservePosition:latest):anchor,()=>active?.id===a.id)
 }catch(e){if(active?.id===a.id){showStatus(e.message,{ttl:12000});}return false}finally{busy=false;sync()}
}
let resolveForm=null;
function ask(title,{name=null,value=null,note=''}={}){
 if(dialog.open)return Promise.resolve(null);
 $('narrative-title').textContent=title;$('narrative-name-label').hidden=name===null;$('narrative-text-label').hidden=value===null;
 $('narrative-name').value=name??'';$('narrative-text').value=value??'';$('narrative-note').textContent=note;
 const deleting=title==='Удалить сообщение?';
 dialog.classList.toggle('confirm-deletion',deleting);$('narrative-cancel').hidden=!deleting;
 $('narrative-confirm').textContent=deleting?'Удалить':'Сохранить';dialog.showModal();return new Promise(resolve=>{resolveForm=resolve});
}
dialog.addEventListener('close',()=>{const fn=resolveForm;resolveForm=null;fn?.(null)});
$('narrative-cancel').onclick=$('narrative-close').onclick=()=>dialog.close();
$('narrative-form').onsubmit=e=>{e.preventDefault();const fn=resolveForm;resolveForm=null;const data={title:$('narrative-name').value,text:$('narrative-text').value};dialog.close();fn?.(data)};
async function action(op,row,variant){
 if(op==='memory-delivery'){if(active&&!row.temporary&&active.rowIds[row.id])openMemoryDelivery(currentStory(),row,active.rowIds[row.id]);return}
 if(!active||busy)return;
 const a=active;
 if(op==='recover-partial'){
  if(!variant||!row.temporary||!row.recoverable||!variant.text?.trim())return false;
  if(variant.continue&&!selectedConnection(a.id)){commandStatus('Выбери подключение для продолжения');return false}
  let text=variant.text;
  if(variant.edit){const answer=await ask('Править полученный фрагмент',{value:text,note:'Сохраняется полученный текст, без повторного запроса к модели.'});if(!answer||!answer.text.trim()||active!==a||busy)return false;text=answer.text}
  const entry=failedVault?.story===a.id&&failedVault.revision===a.revision?failedVault:null;
  const ok=entry?await restoreVaultHere(entry,variant.edit?text:undefined,row.id):await operation({op:'recover-partial',mode:variant.mode,draft:variant.draft,text},row.id);
  if(!ok||active?.id!==a.id)return false;
  if(variant.mode==='send'&&draft.value===variant.draft){draft.value='';saveDraft(true)}
  if(variant.continue)await continueRestored(a.id);
  return true;
 }
 const message=a.rowIds[row.id];if(!message)return;
 if(op==='continue'){if(!swipeState(row).canContinue)return;await generate('continue',false,false,row.id===a.messages-1?null:row);return}
 const base={op,message};
 if(op==='itemization'){openMessageItemization(row,currentStory());return}
 if(op==='prompt-view'){openPromptView(currentStory(),row,currentStory);return}
 if(op==='luminance'){
  const kind=variant?.kind,t=editTicket(row);let text=variant?.text??'';
  if(kind==='note'&&!variant?.anchor&&!variant?.noteId){const existing=marksFor(row).find(x=>x.kind==='note'&&!x.anchor),answer=await ask('Margin Notes · Заметка на полях',{value:existing?.text??'',note:'Личная заметка. Не отправляется модели.'});if(!answer)return false;text=answer.text}
  if(!t||active?.id!==t.story||active.revision!==t.revision||variant?.ticket&&(variant.ticket.story!==t.story||variant.ticket.revision!==t.revision||variant.ticket.message!==t.message))return false;
  try{if(variant?.noteId){if(!marksFor(row).some(x=>x.kind==='note'&&x.id===variant.noteId))return false;await luminanceRequest({}, {op:variant.remove?'remove':'update',id:variant.noteId,text})}else await luminanceRequest({}, {op:'add',kind,story:t.story,message:t.message,revision:t.revision,text,...(variant?.anchor?{anchor:variant.anchor}:{})});await refreshMarks(t.story);if(kind==='quote'){showStatus('✧ Цитата сохранена в Quote Garden')}return true}catch(e){showStatus(e.message,{ttl:12000});return false}
 }
 if(op==='inline-save'){
  const t=variant?.ticket;if(!t||t.story!==a.id||t.revision!==a.revision||t.message!==message)throw Error('История изменилась. Скопируй черновик, отмени редактирование и открой актуальный текст.');
  if(typeof variant.text!=='string'||!variant.text.trim())throw Error('Сообщение не может быть пустым. Для удаления целиком используй действие удаления.');
  return operation({op:'edit',message,text:variant.text,...(variant.erase?{erase:variant.erase}:{})},row.id,variant.position);
 }
 if(op==='undo-erase'){if(!eraseUndoCount(row))return false;return operation({op:'edit',message,restoreErase:true},row.id,readerPosition())}
 if(op==='regenerate'){if(swipeState(row).connected)await generate('regenerate',false,true);return}
 if(op==='select'){if(await operation({...base,variant},row.id))clearEmptySendHint();return}
 let args;
 if(op==='edit'||op==='alternate')args=await ask(op==='edit'?'Редактировать исходный текст':'Добавить альтернативный ответ',{value:op==='edit'?row.text:'',note:'Сохраняется новая ревизия. Оригинальный импорт не меняется.'});
 else if(op==='branch')args=await ask('Новая сюжетная ветка',{name:a.title+' · ветка',note:'Ветка включает выбранное сообщение и всё до него. Исходная история сохранится.'});
 else if(op==='delete')args=await ask('Удалить сообщение?',{note:'Сообщение можно вернуть через «↶ Отмена» в истории.'});
 if(!args||active!==a)return;
 await operation({...base,...args},row.id);
}
async function manualSend(){if(!active||busy||!draft.value.trim())return;const id=active.id,value=draft.value,revision=active.revision;if(draftState.impersonate){saveDraft(true);const transfer=draftTransfers.get(id);if(transfer&&!await transfer){commandStatus('Не удалось сохранить метку черновика');return}if(busy||active?.id!==id||active.revision!==revision||draft.value!==value)return}if(await operation({op:'append',role:$('narrative-role').value,text:value,...(draftState.impersonate?{draftAt:draftState.updatedAt,draftImpersonateId:draftState.impersonate.id}:{})},active.messages)){clearEmptySendHint();if(active?.id===id&&draft.value===value){draft.value='';saveDraft(true)}}}
// Draft-only impersonation: no live narrator row, no generation lifecycle
// commit, no post-answer macros. The server persists a compare-and-swap
// draft so tab switches and already paid background requests are safe.
async function adoptImpersonateDraft(a,record=null){
 const before=draftState.updatedAt,text=draft.value;
 if(!record)record=await readDraft(a.id);
 if(active?.id!==a.id||active.revision!==a.revision||draftState.updatedAt!==before||draft.value!==text||!record||record.role!=='user'||typeof record.text!=='string'||!Number.isSafeInteger(record.updatedAt)||record.updatedAt<=before)return false;
 draftState=record;rememberDraft(a.id,record);draft.value=record.text;$('narrative-role').value='user';scheduleDraftSize();scheduleDraftEdges();return true;
}
async function generateImpersonate(){
 if(!active||active.assistant||active.lastRole!=='assistant'||busy||opening||!selectedConnection(active.id))return;
 if(draft.value.trim()&&!window.confirm('Заменить текущий черновик предложенным ответом за персону? Старый черновик сохранится при отмене или ошибке.'))return;
 const initial=active;
 if(hasPendingIdentityEdits()){try{await flushIdentityEdits()}catch(e){commandStatus('Правки карточки не сохранены: '+e.message);return}}
 if(active?.id!==initial.id||busy||opening)return;
 const a=active,controller=new AbortController(),ticket=serial,g={controller,id:a.id,jobId:crypto.randomUUID().replaceAll('-',''),submitted:false,stopping:false,impersonate:true};
 clearStatus();generation=g;busy=true;sync();commandStatus('✧ Имперсонейт · готовлю черновик…',{owner:g,ttl:null});
 const valid=()=>generation===g&&active?.id===a.id&&active.revision===a.revision&&serial===ticket;
 let ready=false,message='';
 try{
  const config=await narrativeConnection(a,{signal:controller.signal});controller.signal.throwIfAborted();if(!valid()||!config)return;
  saveDraft(true);const transfer=draftTransfers.get(a.id);if(transfer&&!await transfer)throw Error('Не удалось сохранить прежний черновик.');
  controller.signal.throwIfAborted();if(!valid())return;
  const expectedDraft={...draftState};g.submitted=true;
  const response=await fetch('/api/generate',{method:'POST',headers:{...jobHeaders,Accept:'application/x-ndjson'},signal:controller.signal,body:JSON.stringify({story:a.id,revision:a.revision,mode:'impersonate',jobId:g.jobId,expectedDraft,connection:config,macroRuntime:macroRuntime(),allowMedia:false,cognitiveTools:false})});
  if(!response.ok||!response.body){let detail='';try{detail=(await response.json()).error??''}catch{}throw Error(detail||'HTTP '+response.status)}
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();let buffer='',result=null;
  g.releaseLocalStream=()=>{void reader.cancel().catch(()=>{})};
  const frame=line=>{if(!line.trim())return;const e=JSON.parse(line);if(e.type==='error')throw Error(e.message||'Имперсонейт не завершён');if(e.type==='draft-ready'){if(e.story!==a.id||e.revision!==a.revision||!e.draft)throw Error('Неверное подтверждение черновика');result=e.draft;}};
  try{for(;;){const {done,value}=await reader.read();if(done){if(buffer.trim())frame(buffer);break}buffer+=value;let j;while((j=buffer.indexOf('\n'))>=0){frame(buffer.slice(0,j));buffer=buffer.slice(j+1)}if(result)break;}}
  finally{g.releaseLocalStream();g.releaseLocalStream=null;reader.releaseLock()}
  if(!result)throw Error('Нет подтверждения черновика');
  if(valid())ready=await adoptImpersonateDraft(a,result);
  if(!ready&&valid())throw Error('Черновик изменился, результат не заменил его в поле ввода.');
 }catch(e){
  if(valid()&&g.submitted){
   let job=g.stopTask?await g.stopTask:null;
   if(!job)try{job=await jobStatus(a.id,g.jobId)}catch{}
   if(jobRunning(job))job=await waitForJob(g,job);
   if(job?.state==='draft-ready'&&valid())ready=await adoptImpersonateDraft(a);
   else if(!ready)message=job?.state==='stopped'||job?.state==='stopped-before-start'||controller.signal.aborted?'Имперсонейт остановлен. Черновик не изменён.':(job?.message||e.message);
  }else if(valid())message=controller.signal.aborted?'Имперсонейт остановлен. Черновик не изменён.':e.message;
 }finally{
  if(generation===g){clearStatus(g);generation=null;busy=false;sync();if(ready){draft.focus();commandStatus('✧ Черновик готов, не отправлен')}else if(message)commandStatus(message,{ttl:12000});}
 }
}
async function generate(mode,clearCommand=false,swipe=false,targetRow=null){
 if(!active||busy)return;stabilityMark('generation:click');
 const targetTicket=targetRow?editTicket(targetRow):null;
 if(targetRow&&!targetTicket)return;
 if(hasPendingIdentityEdits()){const expected=active;try{await flushIdentityEdits()}catch(e){showStatus('Правки карточки не сохранены: '+e.message,{ttl:12000});return}if(active?.id!==expected.id||busy)return}
 const a=active,value=draft.value,preflight={controller:new AbortController(),id:a.id,preflight:true,submitted:false,stopping:false};let config;
 clearStatus();generation=preflight;busy=true;sync();commandStatus('✧ Читаю настройки генерации…',{owner:preflight,ttl:null});
 try{stabilityMark('generation:preflight');config=await narrativeConnection(a,{signal:preflight.controller.signal});stabilityMark('generation:preflight-done')}
 catch(e){stabilityMark('generation:error');if(generation===preflight)commandStatus('Настройки генерации: '+e.message,{ttl:12000});return}
 finally{if(generation===preflight){clearStatus(preflight);generation=null;busy=false;sync()}}
 if(preflight.controller.signal.aborted||active!==a||draft.value!==value||opening)return;
 if(targetTicket&&(a.id!==targetTicket.story||a.revision!==targetTicket.revision||a.rowIds[targetRow.id]!==targetTicket.message)){commandStatus('История изменилась. Открой сообщение заново.');return}
 if(!config||mode==='send'&&!value.trim()||mode==='opening'&&(a.messages!==0||a.assistant))return;
 if(mode==='reply'&&a.lastRole!=='user'){commandStatus('Последнее сообщение должно принадлежать игроку.');return}
 if(!targetRow&&['regenerate','continue'].includes(mode)&&a.lastRole!=='assistant'){commandStatus('Нет последнего ответа рассказчика. Нажми астролябию для ответа на сохранённую реплику.');return}
 
 // Explicit permission per call, separate from the profile's capability switch.
 const count=a.identity?.media?.length??0;
 if(config.media&&count>0&&!window.confirm('Отправить '+count+' выбранных изображений вместе с контекстом на '+new URL(config.endpoint).host+'?'))return;
 const displayStreaming=presentProviderStream(config.stream);
 if(!beginLive(mode,value,config.model,displayStreaming,targetRow)){commandStatus('История ещё не готова к генерации.');return}
 armChime();const magic=targetRow?{}:prepareMagic(a,mode);
 const controller=new AbortController(),ticket=serial;
 const jobId=crypto.randomUUID().replaceAll('-',''),g={controller,id:a.id,jobId,submitted:false,stopping:false,direct:true};clearStatus();generation=g;busy=true;sync();
 const lifecycle=createGenerationLifecycle({story:a.id,revision:a.revision,mode,model:config.model,stream:config.stream,swipe});
 let saved=null,partial='',model=config.model,vaultId=null,runAfterAnswer=false,commitNotice=null;failedVault=null;
 const reducedMotion=()=>document.body.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;
 const smooth=displayStreaming&&!reducedMotion()&&smoothStreamingEnabled();
 // Original SillyTavern StreamingProcessor cadence (30 FPS by default).
 const sw=new Stopwatch(1000/power_user.streaming_fps),started=performance.now();
 let firstDelta=null,lastDelta=null,deltaCount=0;
 const paint=()=>{if(valid()&&!g.stopping)updateLive(partial,model)};
 const valid=()=>generation===g&&active?.id===a.id&&serial===ticket;
 const presenter=smooth?createSmoothPresenter({paint:text=>{if(valid()&&!g.stopping)updateLive(text,model)},frameMs:1000/power_user.streaming_fps}):null;
 g.renderPending=()=>{if(displayStreaming&&valid()){if(presenter){presenter.offer(partial);presenter.flush()}else paint()}};
 if(g.direct)g.directStop=()=>{
  if(!valid()||saved)return;
  presenter?.dispose();if(vaultId)failedVault={id:vaultId,story:a.id,revision:a.revision,mode,draft:mode==='send'?value:''};
  updateLive(partial,model,'Остановлено локально · при сомнении проверь историю / Recovery Vault',!targetRow&&!!partial.trim());
  clearStatus(g);generation=null;busy=false;sync();void refreshVaultNotice();setTimeout(()=>void refreshVaultNotice(),1200);
 };
 let recoveryTicket=ticket;
 async function recoverSaved(){
  if(!valid())return false;
  try{const adopted=await adoptRevision(a,saved.revision,ticket,false,{revealNonstream:!targetRow&&!displayStreaming});if(adopted!==null)return adopted;if(!valid())return false;recoveryTicket=serial+1;return await openStory(a.id,liveAnchor(targetRow?.id??(mode==='opening'?0:mode==='send'?a.messages+1:mode==='reply'?a.messages:a.messages-1)),()=>active?.id===a.id,{revealNonstream:!targetRow&&!displayStreaming})}catch{return false}
 }
 function warnSaved(){if(active?.id===a.id&&serial===recoveryTicket)updateLive(partial,model,'Ответ сохранён на сервере · обнови историю, не повторяй запрос.');}
 try{
  await initializeExtensions();
  await lifecycle.start();
  controller.signal.throwIfAborted();
  if(await runGenerationInterceptors({story:a.id,revision:a.revision,mode,messageCount:a.messages,swipe:swipe===true},a.spectrum?.context??null,mode,controller.signal)){controller.abort();throw Error('Генерация остановлена локальным расширением')}
  controller.signal.throwIfAborted();
  saveDraft(true);
  if(mode==='send'&&draftState.impersonate){const transfer=draftTransfers.get(a.id);if(transfer&&!await transfer)throw Error('Не удалось сохранить метку черновика');controller.signal.throwIfAborted();}
  g.submitted=true;
   stabilityMark('generation:dispatch');const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1','Accept':'text/event-stream'},signal:controller.signal,body:JSON.stringify({story:a.id,revision:a.revision,mode,jobId,draftAt:draftState.updatedAt,...(mode==='send'&&draftState.impersonate?{draftImpersonateId:draftState.impersonate.id}:{}),...(targetTicket?{message:targetTicket.message}:{}),...(swipe?{swipe:true}:{}),draft:mode==='send'?value:'',connection:config,cognitiveTools:!targetRow&&!a.assistant&&cognitiveEnabled(a.id),magic,macroRuntime:macroRuntime(),allowMedia:config.media&&count>0})});
  stabilityMark('generation:headers');if(!response.ok||!response.body){let detail='';try{const v=await response.json();if(typeof v.error==='string')detail=v.error.slice(0,600)}catch{}throw Error('Локальный HTTP '+response.status+(detail?' · '+detail:''))}
  // Older local callers and browser fixtures may still return NDJSON.
  // Production uses SSE directly, with the original upstream transform.
  let wire=response.body;
  if(!response.headers.get('content-type')?.includes('text/event-stream')){
   const encoder=new TextEncoder();let buffer='';
   wire=wire.pipeThrough(new TextDecoderStream()).pipeThrough(new TransformStream({
    transform(chunk,c){buffer+=chunk;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);if(line.trim())c.enqueue(encoder.encode('data: '+line+'\n\n'))}},
    flush(c){if(buffer.trim())c.enqueue(encoder.encode('data: '+buffer+'\n\n'))}
   }));
  }
  const eventStream=new EventSourceStream();
  const reader=wire.pipeThrough(eventStream).getReader();
  // Cancellation must release a pending local read, even if the browser or
  // transport is slow to acknowledge AbortController or cancel upstream.
  let cancelled=false;
  g.releaseLocalStream=()=>{if(cancelled)return;cancelled=true;void reader.cancel().catch(()=>{})};
  const event=async line=>{
   const e=JSON.parse(line);
   if(e.type==='error'){stabilityMark('generation:error');if(e.stopped===true)g.explicitStop=true;const err=Error(e.message);err.recoverable=e.recoverable===true;err.serverReported=true;throw err}
   if(e.type==='saved'){stabilityMark('generation:saved');if(e.story!==a.id||typeof e.revision!=='string'&&typeof e.revision!=='number')throw Error('Некорректное подтверждение сохранения');if(valid())clearEmptySendHint();saved=e;if(valid())setHiddenStreamActive(false);presenter?.flush();void revisionEvents.committed(a,{id:a.id,revision:e.revision,messages:a.messages+(mode==='send'?2:['opening','reply'].includes(mode)?1:0)},{op:'generated',mode});commitNotice=lifecycle.commit(saved).catch(()=>{});return}
   if(!valid())return;
   if(e.type==='vault'&&typeof e.id==='string')vaultId=e.id;
   if(e.type==='vault-warning')commandStatus('Recovery Vault: не удалось записать контрольную точку. Скопируй текст перед закрытием.',{ttl:15000});
   if(e.type==='request'){if(e.model)model=e.model;await lifecycle.prepared({model,estimated:e.estimated,mediaCount:e.mediaCount})}
   if(e.type==='cognitive-tool')commandStatus('✧ Cognitive Tools · '+e.name);
   if(e.type==='delta'){
    const text=e.choices?.[0]?.delta?.content??e.text;
    if(typeof text!=='string'||!text)return;
    partial+=text;lastDelta=performance.now();deltaCount++;
    if(!displayStreaming&&config.stream!==false&&!g.stopping)setHiddenStreamActive(true);
    await lifecycle.token(partial);
    if(firstDelta===null){stabilityMark('generation:first-delta');firstDelta=lastDelta;if(displayStreaming&&!g.stopping){if(presenter)presenter.offer(partial);else paint()}}
    else if(displayStreaming&&!g.stopping){if(presenter)presenter.offer(partial);else await sw.tick(paint)}
   }
  };
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(value.data==='[DONE]')break;await event(value.data);if(saved)break}}
  finally{g.releaseLocalStream();g.releaseLocalStream=null;reader.releaseLock()}
  // A validated saved receipt is terminal. Do not wait for a stale HTTP
  // connection, cancellation promise or extension notification to settle.
  if(valid())setHiddenStreamActive(false);
  if(!saved){const err=Error('Поток завершился без подтверждения сохранения.');err.recoverable=true;throw err}
  if(!targetRow)finishMagic(a,mode,value,partial,magic);
  // Live-presented text is already visible. Buffered presentation stays behind the
  // waiting verse until the authoritative saved row can fade in; no flash
  // of the temporary full answer before the saved revision is adopted.
  presenter?.flush();if(displayStreaming)paint();
  console.info('[Starlight · Silly stream]',{stream:config.stream!==false,displayStreaming,smooth,deltaCount,firstDeltaMs:firstDelta===null?null:Math.round(firstDelta-started),deltaSpanMs:firstDelta===null?null:Math.round(lastDelta-firstDelta)});
  if(valid()){
   if((mode==='send'||clearCommand)&&draft.value===value){draft.value='';saveDraft(true)}
   const restored=await recoverSaved();if(restored&&active?.id===a.id&&!controller.signal.aborted){playChime();runAfterAnswer=!targetRow;}else if(!restored)warnSaved();if(saved.globalVariableWarning)commandStatus('Ответ сохранён, но глобальные переменные не записаны: конфликт ревизии или ошибка хранилища.',{ttl:15000});
  }
 }catch(e){stabilityMark('generation:error');presenter?.dispose();if(valid()){
   setHiddenStreamActive(false);
   let failureMessage=e.message,recoverable=e.recoverable===true;
   if(!saved&&!g.direct&&g.submitted&&(!controller.signal.aborted||g.stopReconcile)&&!e.serverReported){
    let receipt=null;if(g.stopReconcile)receipt=await g.stopTask;
    if(!receipt)try{receipt=await jobStatus(a.id,jobId)}catch{}
    if(jobRunning(receipt))receipt=await waitForJob(g,receipt);
    if(receipt?.state==='saved'&&Number.isSafeInteger(receipt.savedRevision)){saved={story:a.id,revision:receipt.savedRevision};void revisionEvents.committed(a,{id:a.id,revision:saved.revision,messages:a.messages+(mode==='send'?2:['opening','reply'].includes(mode)?1:0)},{op:'generated',mode});commitNotice=lifecycle.commit(saved).catch(()=>{})}
    else if(receipt?.state==='stopped'||receipt?.state==='stopped-before-start')g.explicitStop=true;
    else if(g.stopReconcile&&!receipt){g.stopUncertain=true;failureMessage='Состояние генерации не подтверждено. Обнови историю, не повторяй запрос.';}
    else if(receipt?.state==='error'){failureMessage=receipt.message||failureMessage;recoverable=receipt.recoverable===true}
   }
   if(!valid())return;
   if(saved){
   // The server has committed this turn. Never present it as an unsaved retry.
   if((mode==='send'||clearCommand)&&draft.value===value){draft.value='';saveDraft(true)}
   if(!await recoverSaved())warnSaved();
  }else {if(vaultId)failedVault={id:vaultId,story:a.id,revision:a.revision,mode,draft:mode==='send'?value:''};updateLive(partial,model,(!g.stopUncertain&&(g.explicitStop||controller.signal.aborted&&!g.stopReconcile))?'Остановлено · полученный текст не сохранён':failureMessage,!targetRow&&!!partial.trim()&&(controller.signal.aborted||g.explicitStop||recoverable||e instanceof TypeError))}}}
 finally{presenter?.dispose();if(generation===g){clearStatus(g);generation=null;busy=false;sync();void refreshVaultNotice();setTimeout(()=>void refreshVaultNotice(),1200)}
  await commitNotice;await lifecycle.finish({stopped:!g.stopUncertain&&(!!g.explicitStop||controller.signal.aborted&&!g.detached&&!g.stopReconcile),adopted:runAfterAnswer,savedRevision:saved?.revision??null,messageCount:active?.id===a.id?active.messages:null});
 }
}
// Quick Replies now subscribes to the successful, adopted generation lifecycle.
// The existing story/revision and preference guards remain mandatory.
// Core observers are always active; optional extension preferences cannot disable them.
function refreshObserved(detail){const story=currentStory();if(detail===null&&!story||detail&&story?.id===detail.story&&story.revision===detail.revision)void observeStory(story)}
eventSource.on(nexus_events.STORY_VIEW_CHANGED,refreshObserved);
eventSource.on(nexus_events.REVISION_ADOPTED,refreshObserved);
eventSource.on(nexus_events.GENERATION_SETTLED,detail=>{const story=currentStory();if(story?.id===detail.story)void observeStory(story,true)});
bindExtensionContext({currentStory,isBusy:()=>busy});
registerExtension({id:'quick-replies',display_name:'Quick Replies · Automation',version:'1',loading_order:100,defaultEnabled:true,description:'Автоматические Quick Replies после подтверждённого сохранения ответа. Основной переключатель Quick Replies остаётся в силе.'},api=>{
 api.on(nexus_events.GENERATION_SETTLED,detail=>{
  if(detail.outcome==='committed'&&detail.adopted&&!busy&&active?.id===detail.story&&active.revision===detail.savedRevision&&quickRepliesEnabled())void runStoryScript('',{automation:'after-answer'});
 });
});
async function waitReader(expected){
 if(active?.id!==expected)return false;
 if(document.body.dataset.reader==='open')return true;
 return new Promise(resolve=>{
  let timer;const finish=ok=>{clearTimeout(timer);document.removeEventListener('starlight:opened',onOpen);document.removeEventListener('starlight:closed',onClose);resolve(ok)};
  const onOpen=()=>finish(active?.id===expected),onClose=()=>finish(false);
  document.addEventListener('starlight:opened',onOpen);document.addEventListener('starlight:closed',onClose);
  timer=setTimeout(()=>finish(false),10000);
 })
}
async function continueRestored(expected){
 if(await waitReader(expected)&&active?.id===expected&&!busy){await generate('continue');return}
 commandStatus('Фрагмент сохранён. Открой историю и нажми Continue.');
}
async function restoreVaultHere(entry,text,anchor,restoreLegacyCopyOnly=false){
 if(!active||busy||active.id!==entry.story||active.revision!==entry.revision)return false;
 const a=active,ticket=serial;busy=true;sync();
 try{
  const v=await vaultApi('',{op:'restore',id:entry.id,revision:entry.revision,...(restoreLegacyCopyOnly?{restoreLegacyCopyOnly:true}:{}),...(text===undefined?{}:{text})});
  void revisionEvents.committed(a,v,{op:'recover-partial',mode:entry.mode});
  if(ticket!==serial||active?.id!==a.id)return false;
  const adopted=document.body.dataset.reader==='open'?await adoptRevision(a,v.revision,ticket):null;
  const ok=adopted===null?await openStory(v.id,anchor,()=>active?.id===a.id):adopted;
  if(ok&&entry.mode==='send'&&draft.value===entry.draft){draft.value='';saveDraft(true)}
  if(ok)failedVault=null;
  return !!ok;
 }catch(e){commandStatus(e.message);return false}finally{busy=false;sync();void refreshVaultNotice()}
}
export function mountRecoveryVault(parent,close){
 const root=el('section','recovery-vault-view'),status=el('p','panel-note'),items=el('div','recovery-vault-list');
 root.append(el('p','panel-note','Полученный текст сохраняется в локальной библиотеке примерно раз в секунду и при завершении запроса. API-ключи и системный промпт не записываются. Восстановление не отправляет запрос, пока ты не нажмёшь Continue.'),status,items);
 parent.append(root);let epoch=0;
 const live=()=>root.isConnected;
 async function load(){
  const ticket=++epoch;status.textContent='Загрузка…';
  try{const {entries,warnings}=await vaultApi();if(!live()||ticket!==epoch)return;items.replaceChildren();
   status.textContent=entries.length?entries.length+' фрагм. · локальное хранилище':'Нет сохранённых фрагментов';
   if(warnings)status.textContent+=' · '+warnings+' записей не удалось прочитать';
   for(const entry of entries){
    const card=el('section','panel-card recovery-entry'),meta=el('p','panel-note'),actions=el('div','recovery-entry-actions');
    const mode={opening:'Вступление',send:'Ответ',regenerate:'Свайп',continue:'Продолжение'}[entry.mode]??entry.mode;
    meta.textContent=mode+' · '+(entry.model||'Модель неизвестна')+' · '+entry.chars.toLocaleString('ru-RU')+' симв. · '+new Date(entry.updatedAt).toLocaleString();
    card.append(el('h3','',entry.title||'История'),meta,el('p','panel-note',entry.status==='streaming'?'Генерация ещё идёт':entry.canRestore?'Можно восстановить в исходной истории':entry.canRestoreLegacy?'Старый фрагмент: причина прерывания не записана. Можно вручную сохранить исходный текст без запроса.':entry.status==='copy-only'?'Только копирование: генерация не завершилась штатно':'История изменилась или недоступна · можно скопировать'));
    const details=el('details','recovery-details'),summary=el('summary','','Исходный фрагмент'),area=el('textarea');area.readOnly=true;area.rows=8;area.setAttribute('aria-label','Исходный фрагмент');details.append(summary,area);
    const fetchEntry=()=>vaultApi('?id='+encodeURIComponent(entry.id));
    details.ontoggle=async()=>{if(!details.open)return;try{const v=await fetchEntry();if(live())area.value=v.text}catch(e){status.textContent=e.message}};
    const safe=fn=>async()=>{if(!live())return;try{await fn()}catch(e){if(live())status.textContent=e.message}};
    const copy=button('Копировать',safe(async()=>{const v=await fetchEntry();await navigator.clipboard.writeText(v.text);status.textContent='✧ Фрагмент скопирован'}));
    const discard=button('Удалить',safe(async()=>{if(!window.confirm('Удалить сохранённый фрагмент из Recovery Vault?'))return;await vaultApi('',{op:'discard',id:entry.id});void refreshVaultNotice();await load()}));
    const restore=async continuation=>{
     if(busy)throw Error('Дождись завершения текущей операции');
     const v=await fetchEntry(),legacy=!continuation&&v.canRestoreLegacy===true;if(!v.canRestore&&!legacy)throw Error('История изменилась; скопируй фрагмент');
     if(legacy&&!window.confirm('В старой записи не сохранена причина прерывания. Восстановить только уже полученный текст в исходной истории? Новый запрос не отправится.'))return;
     if(continuation&&!selectedConnection(v.story))throw Error('Выбери подключение для Continue');
     if(active?.id!==v.story||active.revision!==v.revision){if(!await openStory(v.story,null,live))throw Error('Не удалось открыть историю')}
     if(!live()||active?.revision!==v.revision)return;
     const anchor=v.mode==='opening'?0:v.mode==='send'?active.messages+1:v.mode==='reply'?active.messages:active.messages-1;
     if(!await restoreVaultHere(v,undefined,anchor,legacy))throw Error($('status').textContent||'Не удалось восстановить');
     close();if(continuation)await continueRestored(v.story);
    };
    const save=button(entry.canRestoreLegacy?'Восстановить вручную':'Восстановить',safe(()=>restore(false))),resume=button('→ Continue',safe(()=>restore(true)));
    save.disabled=!entry.canRestore&&!entry.canRestoreLegacy;resume.disabled=!entry.canRestore;discard.disabled=entry.status==='streaming';
    actions.append(copy,save,resume,discard);card.append(details,actions);items.append(card);
   }
  }catch(e){if(live()&&ticket===epoch)status.textContent=e.message}
 }
 const refresh=button('Обновить',()=>void load());root.prepend(refresh);return load();
}
function commandStatus(text,options){showStatus(text,options)}
async function runStoryScript(source,{clear=false,automation=null}={}){
 if(!active||busy||active.assistant)return false;
 const a=active,ticket=serial,original=draft.value;
 // Quick Replies being enabled does not imply an after-answer script exists.
 // Check the read-only configuration without blocking the reader or composer.
 if(automation){
  try{const {replies}=await replyRequest(undefined,{signal:AbortSignal.timeout(5000)});if(!replies?.some(r=>r.kind==='script'&&r.trigger==='after-answer'&&(r.story===null||r.story===a.id)))return true;}
  catch{return false}
  if(ticket!==serial||active!==a||busy||!quickRepliesEnabled())return false;
 }
 busy=true;sync();
 try{
  const body={story:a.id,revision:a.revision,source,...(automation?{automation}:{}),isMobile:macroRuntime().isMobile};
  let result;
  if(automation){const r=await fetch('/api/stscript/run',{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify(body)});result=await r.json();if(!r.ok)throw Error(result.error||'STscript unavailable')}
  else result=await runInteractiveScript('/api/stscript/run',body);
  if(ticket!==serial||active?.id!==a.id)return false;
  if(result.revision!==a.revision){
   void revisionEvents.committed(a,{id:a.id,revision:result.revision},{op:'script'});
   const adopted=await adoptRevision(a,result.revision,ticket);
   if(adopted===null){if(!await openStory(a.id,Math.max(0,Number($('number').value)-1),()=>active?.id===a.id))throw Error('История изменилась')}
   else if(!adopted)return false;
  }
  if(clear&&draft.value===original)draftText('');
  if(result.skipped)return true;
  if(!result.aborted)for(const e of result.events??[])if(e.type==='popup')window.alert(String(e.title??'STscript')+'\n\n'+String(e.text??''));
  const output=[...(result.events??[]).map(x=>x.text),result.pipe].filter(Boolean).filter((x,i,all)=>all.indexOf(x)===i).join(' · ');
  commandStatus((result.aborted?'STscript остановлен':result.committed==='none'?'STscript выполнен':'STscript · изменения сохранены')+(output?' · '+output.slice(0,1000):''));return true;
 }catch(e){if(active?.id===a.id)commandStatus(e.message);return false}finally{busy=false;sync()}
}
async function dispatchSend(){
 if(!active||busy)return;const original=draft.value,cmd=parseCommand(original),story=currentStory(),config=selectedConnection(story.id);const still=()=>active?.id===story.id&&active.revision===story.revision&&!busy&&draft.value===original;const normal=()=>{if(!config)return manualSend();if(draft.value.trim())return generate('send');if(active.lastRole==='user')return generate('reply');if(!active.messages&&!active.assistant&&active.identity?.character)return generate('opening');showEmptySendHint()};if(!cmd)return normal();
 const {name,arg}=cmd;const noArg=()=>{if(arg.trim())throw Error('Команда не принимает аргументы');};const clearIf=()=>{if(active?.id===story.id&&draft.value===original)draftText('')};
 try{
  if(name==='literal'){draftText(arg);return normal()}
  if(name==='help'){noArg();clearIf();quickReplyMenu.help();return}
  if(name==='stscript'){if(!arg.trim())throw Error('Укажи сценарий');await runStoryScript(arg,{clear:true});return}
  if(name==='send'||name==='manual'){if(!arg.trim())throw Error('Укажи текст');if(name==='send'&&!config)throw Error('Выбери подключение');draftText(arg);return name==='manual'?manualSend():generate('send')}
  if(name==='continue'||name==='regenerate'){noArg();if(!config||!story.messages)throw Error('Нужна история и подключение');return generate(name,true)}
  if(name==='undo'||name==='redo'){noArg();if(!active[name])throw Error('Нет изменения для '+name);if(await operation({op:name},Math.max(0,Number($('number').value)-1)))clearIf();return}
  if(name==='qr'){if(!quickRepliesEnabled())throw Error('Quick Replies выключены в настройках');if(!arg.trim())throw Error('Укажи название реплики');const v=await replyRequest();if(!still()||!quickRepliesEnabled())return;const r=findReply(v.replies,story.id,arg);if(!r)throw Error('Реплика не найдена');if(r.kind==='script'){await runStoryScript(r.text,{clear:true});return}draftText(r.text.startsWith('/')?'/'+r.text:r.text);draft.focus();return}
  if(['setvar','getvar','getglobalvar'].includes(name)){
   const m=/^([\w.-]{1,128})(?:[ \t]+([\s\S]*))?$/.exec(arg);if(!m||['__proto__','constructor','prototype'].includes(m[1]))throw Error('Некорректное имя переменной');const key=m[1];if(name==='setvar'&&m[2]===undefined)throw Error('Укажи значение');if(name!=='setvar'&&m[2]!==undefined)throw Error('Укажи только имя');if(story.assistant&&name!=='getglobalvar')throw Error('В Assistant нет RP-переменных');
   const response=await fetch(name==='getglobalvar'?'/api/variables/global':'/api/stories/'+story.id,{headers:{'X-Starlight-Import':'1'},cache:'no-store'});if(!response.ok)throw Error('Не удалось прочитать переменные');const v=await response.json();if(!still())return;const values=name==='getglobalvar'?v.values:v.macroVariables??{};if(name!=='getglobalvar'&&v.revision!==story.revision)throw Error('История изменилась');
   if(name==='setvar'){await saveVariables(story,{...values,[key]:m[2]});clearIf();commandStatus('Переменная сохранена: '+key)}else{if(!Object.hasOwn(values,key))throw Error('Переменная не найдена: '+key);clearIf();commandStatus(key+' = '+values[key].slice(0,500)+(values[key].length>500?'…':''))}return
  }
  throw Error('Неизвестная команда. /help — список; // — буквальный слэш.')
 }catch(e){if(active?.id===story.id)commandStatus(e.message)}
}
send.onclick=dispatchSend;
$('generation-manual').onclick=manualSend;
export function generateOpening(){return generate('opening')}
$('generation-repeat').onclick=()=>generate('regenerate');
$('generation-continue').onclick=()=>generate('continue');
$('generation-impersonate').onclick=()=>void generateImpersonate();
stop.onclick=()=>void stopGeneration();


$('narrative-undo').onclick=()=>operation({op:'undo'},Math.max(0,Number($('number').value)-1));
$('narrative-redo').onclick=()=>operation({op:'redo'},Math.max(0,Number($('number').value)-1));
$('narrative-clone').onclick=async()=>{const a=active;if(!a)return;const v=await ask('Клонировать историю',{name:a.title+' · копия'});if(v&&active===a)await operation({op:'clone',title:v.title},0)};
$('brand-title').onclick=()=>$('narrative-rename').click();
$('narrative-rename').onclick=async()=>{const a=active;if(!a)return;const v=await ask('Название истории',{name:a.title});if(v&&active===a)await operation({op:'rename',title:v.title},Math.max(0,Number($('number').value)-1))};
$('narrative-refresh').onclick=async()=>{if(!active||busy)return;try{await openStory(active.id,Math.max(0,Number($('number').value)-1))}catch(e){showStatus(e.message,{ttl:12000})}};
export async function createFromImport(entry,guard,close){const existing=(await(await api('')).json()).stories.find(s=>s.source===entry.id&&!s.parent);const v=existing??await(await api('',{source:entry.id,title:entry.displayTitle.replace(/\.jsonl$/i,''),roleplay:true})).json();if(guard()&&await openStory(v.id,0,guard))close()}
export function mountStories(parent,close,{query='',sort='recent'}={}){
 const root=el('section','working-list'),status=el('p','library-status','Загрузка историй…'),list=el('div','working-list');
 const create=button('＋ Новая история',async()=>{const v=await ask('Новая история',{name:'Новая история',value:'',note:'Введи первое сообщение рассказчика.'});if(!v||!root.isConnected)return;try{const binding=await newStoryPersona();const created=await(await api('',{...v,role:'assistant',roleplay:true,...(binding.persona?{binding}:{})})).json();if(root.isConnected&&await openStory(created.id,0,()=>root.isConnected&&parent.closest('dialog')?.open,{newStory:true}))close()}catch(e){status.textContent=e.message}});create.className='arcana-primary';root.append(el('h3','panel-section','✧ Истории'),create,status,list);
 parent.append(root);const pager=el('div','library-bar');root.append(pager);let pageSeq=0;status.setAttribute('role','status');status.setAttribute('aria-atomic','true');status.dataset.state='loading';
 async function loadPage(offset=0){const seq=++pageSeq;status.dataset.state='loading';status.textContent='Загрузка историй…';try{const [data,cards]=await Promise.all([api('/page?'+new URLSearchParams({query,sort,offset:String(offset),limit:'24'})).then(r=>r.json()),fetch('/api/identity').then(r=>r.ok?r.json():{items:[]}).catch(()=>({items:[]}))]);if(!root.isConnected||seq!==pageSeq)return;const stories=data.stories;list.replaceChildren();pager.replaceChildren();status.textContent=data.total+' игровых историй'+(data.warnings?' · ошибок: '+data.warnings:'');status.dataset.state=data.warnings?'warning':'ready';if(!stories.length)list.append(el('p','panel-empty',query.trim()?'Ничего не найдено.':'Здесь появятся твои истории. Создай новую или импортируй JSONL.'));
 list.classList.add('grimoire-grid');const byId=new Map((cards.items??[]).map(x=>[x.id,x]));if(!root.isConnected||seq!==pageSeq)return;
 for(const story of stories){const card=el('article','panel-card grimoire-story');card.append(el('div','grimoire-cover','✧'),el('h3','',story.title),el('p','',story.messages+' сообщений · '+(story.lazy?'архив · откроется по запросу':'ревизия '+story.revision)+(story.parent?' · ветка/копия':'')),button('Открыть историю',async()=>{try{if(await openStory(story.id,null,()=>root.isConnected&&parent.closest('dialog')?.open))close()}catch(e){status.textContent=e.message}}));const openButton=card.lastElementChild;openButton.classList.add('grimoire-open-story');const portrait=byId.get(story.identity?.character)?.portrait;if(portrait){const image=el('img','grimoire-cover-image');image.src='/api/identity/asset/'+portrait;image.alt='';image.loading='lazy';image.decoding='async';card.querySelector('.grimoire-cover').prepend(image)}if(story.source){const source=el('details','grimoire-source');source.append(el('summary','','Исходник JSONL'));const download=el('a','','Экспорт оригинала');download.href='#';download.onclick=async e=>{e.preventDefault();if(download.getAttribute('aria-busy')==='true')return;download.setAttribute('aria-busy','true');try{await downloadLocalFile('/api/library/'+story.source+'/original',story.title+'.jsonl')}catch(error){status.textContent='Экспорт: '+error.message}finally{download.removeAttribute('aria-busy')}};source.append(download,button('Читать оригинал',async()=>{try{const res=await fetch('/api/library/'+story.source+'/original');if(!res.ok)throw Error('Исходник недоступен');const blob=await res.blob();if(!root.isConnected)return;openHistory(new File([blob],story.title+'.jsonl',{type:'application/json'}));close()}catch(e){status.textContent=e.message}}));card.insertBefore(source,openButton)}list.append(card)}
 if(offset>0)pager.append(button('‹ Назад',()=>loadPage(Math.max(0,offset-24))));if(data.next!==null)pager.append(button('Дальше ›',()=>loadPage(data.next)));settleContent(list);restorePanelPosition(root.closest('#panel-content'));
 }catch(e){if(root.isConnected&&seq===pageSeq){status.textContent=e.message;status.dataset.state='error'}}}loadPage();
}
sync();

export async function createCharacterStory(character,title,text,guard=()=>true){const v=await(await api('',{title,text,empty:!text.trim(),role:'assistant',name:character.name,binding:{character:character.id,...await newStoryPersona()}})).json();let opened=false;try{opened=guard()&&await openStory(v.id,0,guard,{newStory:true});return opened?v:null}finally{if(!opened)discardOnExit(v,{unopened:true})}}
// Shared fresh-chat action. Never copy messages or mutate the source story.
export const ASSISTANT_SCOPE='assistant';
export async function createEmptyCharacterStory(characterId,guard=()=>true){
 if(!characterId||!guard())return null;
 if(busy||generation||opening)throw Error('Дождитесь завершения текущей операции.');
 busy=true;sync();
 try{
  if(characterId===ASSISTANT_SCOPE)return await createAssistantStory('Assistant',guard);
  const r=await fetch('/api/identity/'+encodeURIComponent(characterId));
  if(!r.ok)throw Error('Не удалось открыть карточку персонажа.');
  const character=await r.json();
  if(character.id!==characterId||character.kind!=='character'||!character.name)throw Error('Карточка персонажа недоступна.');
  if(!guard())return null;
  return await createCharacterStory(character,character.name+' · история','',guard);
 }finally{busy=false;sync()}
}

export async function createAssistantStory(title,guard=()=>true){
 const v=await(await api('',{title,assistant:true})).json();let opened=false;try{opened=guard()&&await openStory(v.id,0,guard);return opened?v:null}finally{if(!opened)discardOnExit(v,{unopened:true})}
}
export async function characterStoriesPage(characterId,offset=0,limit=24,preview=false,options={}){return (await api('/page?'+new URLSearchParams({...(characterId===ASSISTANT_SCOPE?{kind:'assistant'}:{character:characterId,kind:'rp'}),offset:String(offset),limit:String(limit),...(preview?{preview:'1'}:{}),...(options.trash?{trash:'1'}:{}),...(options.favorites?{favorites:'1'}:{}),...(options.query?{query:options.query}:{}),...(options.sort?{sort:options.sort}:{})}))).json()}
const chatIcons={import:'M10 13V2.5M6 6.5l4-4 4 4M3 12v5.5h14V12',new:'M3 3h14v10H8l-5 4V3z M10 5.5v5m-2.5-2.5h5',search:'M14 14l4 4M15 9a6 6 0 1 1-12 0 6 6 0 0 1 12 0',clear:'M5 5l10 10M15 5 5 15',bookmark:'M5 2.5h10v17l-5-3.5-5 3.5z M10 5.5l1.1 2.4 2.6 1-2.6 1.1-1.1 2.6-1.1-2.6-2.6-1.1 2.6-1z',rename:'M4 14.5 3 18l3.5-1L16 7.5 12.5 4z M11 5.5 14.5 9 M13 3.5l1-1 3.5 3.5-1 1',jsonl:'M3 2.5h8l4 4v6 M11 2.5v4h4 M3 2.5v15h7 M11 13h7m-3-3 3 3-3 3',txt:'M4 2.5h8l4 4v11H4z M12 2.5v4h4 M7 10h6M7 13h6M7 15.5h4',trash:'M3.5 5h13M7 5V2.5h6V5M5 5l1 12.5h8L15 5M8 8v6m4-6v6',restore:'M4 8a7 7 0 1 1 1 8 M4 3v5h5',messages:'M3 3h14v10H9l-4 4v-4H3z M6 8h.1m4 0h.1m4 0h.1'};
function chatGlyph(kind){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');svg.setAttribute('viewBox','0 0 20 20');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.25');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');p.setAttribute('d',chatIcons[kind]);svg.append(p);return svg}
function chatAction(kind,label,fn){const b=button('',fn);b.className='character-chat-action';b.title=label;b.setAttribute('aria-label',label);b.append(chatGlyph(kind));return b}
function chatSize(n){if(!Number.isFinite(n))return '';return n>=1048576?(n/1048576).toFixed(2)+' MB':(n/1024).toFixed(1)+' KB'}
export function mountCharacterChats(parent,characterId,close){
 const root=el('section','character-chat-list'),status=el('p','library-status'),list=el('div','character-chat-rows'),nav=el('div','library-bar'),top=el('div','character-chat-top');let sequence=0,trash=false,acting=false,searchTimer=0,composing=false,searchSession=null,searchController=null,openFamily=null;
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const searchBox=el('div','character-chat-search'),search=el('input','library-search');
 search.type='search';search.placeholder='Поиск чатов…';search.setAttribute('aria-label',characterId===ASSISTANT_SCOPE?'Поиск по названиям и содержимому чатов Assistant':'Поиск по названиям и содержимому чатов персонажа');search.maxLength=200;search.autocomplete='off';
 const clearSearch=chatAction('clear','Очистить поиск',()=>{search.value='';scheduleSearch(true);search.focus()});clearSearch.hidden=true;
 searchBox.append(chatGlyph('search'),search,clearSearch);
 const sortBar=el('div','character-chat-sort-bar'),sort=el('select','library-select character-chat-sort');
 sort.setAttribute('aria-label','Сортировка чатов');
 for(const [value,label] of [['recent','Последнее изменение'],['custom','Сначала свои названия'],['messages','Больше сообщений'],['created','Сначала новые (создание)']]){const o=el('option','',label);o.value=value;sort.append(o)}
 const sortKey='starlight-character-chat-sort-v1';try{const saved=localStorage.getItem(sortKey);if([...sort.options].some(o=>o.value===saved))sort.value=saved}catch{}
 sort.addEventListener('change',()=>{try{localStorage.setItem(sortKey,sort.value)}catch{}scheduleSearch(true)});
 sortBar.append(sort);

 function scheduleSearch(immediate=false){
  clearSearch.hidden=!search.value;clearTimeout(searchTimer);searchController?.abort();searchSession=null;openFamily=null;sequence++;list.inert=nav.inert=true;
  if(composing&&!immediate)return;
  const run=()=>{if(!guard())return;if(acting){searchTimer=setTimeout(run,180);return}void load(0)};
  if(immediate)run();else searchTimer=setTimeout(run,250);
 }
 search.addEventListener('compositionstart',()=>{composing=true;clearTimeout(searchTimer)});
 search.addEventListener('compositionend',()=>{composing=false;scheduleSearch()});
 search.addEventListener('input',()=>{if(!composing)scheduleSearch()});
 search.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();scheduleSearch(true)}});
 const toggle=chatAction('trash','Корзина чатов',()=>{if(acting)return;searchController?.abort();searchSession=null;openFamily=null;trash=!trash;importChat.disabled=!characterId||trash;toggle.setAttribute('aria-pressed',String(trash));toggle.title=trash?'Вернуться к чатам':'Корзина чатов';toggle.setAttribute('aria-label',toggle.title);toggle.replaceChildren(chatGlyph(trash?'restore':'trash'));void load()});toggle.setAttribute('aria-pressed','false');
 const newChat=chatAction('new',characterId===ASSISTANT_SCOPE?'Новый чат Assistant':'Новый чат с персонажем',async()=>{if(acting||busy||!guard())return;acting=true;newChat.disabled=true;try{if(await createEmptyCharacterStory(characterId,guard))close()}catch(e){if(guard())status.textContent=e.message}finally{acting=false;newChat.disabled=false}});newChat.disabled=!characterId;
 const importFile=el('input');importFile.type='file';importFile.accept='.jsonl,application/json,text/plain';importFile.hidden=true;importFile.setAttribute('aria-label','Выбрать JSONL чата');
 const importChat=chatAction('import','Импорт чата JSONL',()=>{if(!acting&&!busy&&!generation&&!opening&&!trash&&guard())importFile.click()});importChat.disabled=!characterId;
 importFile.onchange=async()=>{
  const file=importFile.files?.[0];importFile.value='';
  if(!file||!characterId||acting||busy||generation||opening||trash||!guard())return;
  acting=true;importChat.disabled=newChat.disabled=toggle.disabled=true;list.inert=nav.inert=true;status.textContent='Импорт…';
  try{
   if(file.size>64*1048576)throw Error('Файл превышает 64 MiB');
   await flushIdentityEdits();if(!guard())return;
   const target=characterId===ASSISTANT_SCOPE?{assistant:true}:{roleplay:true,binding:{character:characterId,...await newStoryPersona()}};if(!guard())return;
   const response=await fetch('/api/library/import',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Starlight-Import':'1','X-Starlight-Filename':encodeURIComponent(file.name)},body:file});
   if(!response.ok){let message='Ошибка '+response.status;try{message=(await response.json()).error||message}catch{}throw Error(message)}
   const data=await response.json();if(!guard())return;
   if(!/^[a-f0-9]{64}$/.test(data.entry?.id??''))throw Error('Импортированный исходник недоступен');
   // Every explicit character import creates its own working story, even
   // when an identical immutable source is already in the library.
   const created=await(await api('',{source:data.entry.id,title:file.name.replace(/\.jsonl$/i,'')||'Импортированная история',...target})).json();
   if(guard()&&await openStory(created.id,null,guard))close();
  }catch(e){if(guard())status.textContent='Импорт: '+e.message}
  finally{acting=false;importChat.disabled=!characterId||trash;newChat.disabled=!characterId;toggle.disabled=false;list.inert=nav.inert=false}
 };
 top.append(status,searchBox,newChat,importChat,toggle,importFile);root.append(top,sortBar,list,nav);parent.append(root);
 const guard=()=>root.isConnected&&(!root.closest('dialog')||root.closest('dialog').open);
 const dialog=root.closest('dialog'),cleanup=()=>{sequence++;clearTimeout(searchTimer);searchController?.abort();observer.disconnect();dialog?.removeEventListener('close',cleanup)};
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup()});observer.observe(parent,{childList:true,subtree:true});dialog?.addEventListener('close',cleanup,{once:true});
 // Families are server-verified; imported anonymous branches may instead
 // share an exact full-message match. Neither means the chats are merged.
 function addSearchStories(session,stories){
  for(const s of stories){
   const exact=s.match?.kind==='content'&&Number.isInteger(s.match.index)&&/^[a-f0-9]{64}$/.test(s.identicalMatchKey??''),verified=typeof s.lineageId==='string'&&!!s.lineageId;
   const key=JSON.stringify(exact?['match',s.identicalMatchKey]:[verified?'lineage':'story',verified?s.lineageId:s.id]);
   let family=session.families.get(key);
   if(!family){family={key,title:exact?'Совпадение №'+(s.match.index+1):verified?s.lineageTitle||s.title:s.title,stories:new Map(),page:0};session.families.set(key,family)}
   if(!exact&&verified&&s.lineageTitle)family.title=s.lineageTitle;
   if(!family.stories.has(s.id))session.total++;
   family.stories.set(s.id,s);
  }
 }
 function commonMatch(stories){
  const first=stories[0];
  if(!first?.preview?.text||first.match?.kind!=='content'||!Number.isInteger(first.match.index))return null;
  return stories.every(s=>s.match?.kind==='content'&&s.match.index===first.match.index&&s.preview?.text===first.preview.text)?first.preview.text:null;
 }
 async function resolveStory(s){let v=await(await api('/'+s.id)).json();if(v.lazy)v=await(await api('/'+s.id+'/materialize',{})).json();return v}
 async function act(s,offset,job){
  if(acting||busy||!guard())return;acting=true;list.inert=nav.inert=true;status.textContent='Обработка…';
  try{const v=await resolveStory(s);if(!guard())return;const changed=await job(v);if(changed&&guard()){searchSession=null;await load(offset)}else if(guard())status.textContent='Готово'}
  catch(e){if(guard())status.textContent=e.message}finally{acting=false;list.inert=nav.inert=false}
 }
 async function mutateCard(s,v,payload){
  const a=active?.id===s.id?active:null,ticket=serial;
  if(a&&a.revision!==v.revision)throw Error('Чат изменился. Обновите его перед действием.');
  const result=await(await api('/'+s.id,{revision:v.revision,...payload})).json();
  void revisionEvents.committed(v,result,payload);
  if(a&&active?.id===a.id&&ticket===serial){if(payload.op==='story-trash')closeHistory();else{const adopted=await adoptRevision(a,result.revision,ticket);if(adopted===null)await openStory(a.id,Math.max(0,Number($('number').value)-1),()=>active?.id===a.id)}}
  return result;
 }
 async function exportCard(s,offset,format){await act(s,offset,async v=>{await downloadStoryFile(v,format);return false})}
 async function load(offset=0){
  clearTimeout(searchTimer);const query=search.value.trim(),order=sort.value,ticket=++sequence;status.textContent='Загрузка…';list.inert=nav.inert=true;
  try{
   let data;
   await waitForDiscards();if(!guard()||ticket!==sequence)return;
   if(query){
    searchController?.abort();const c=new AbortController();searchController=c;
    const key=JSON.stringify([query,trash,order]);if(searchSession?.key!==key)searchSession={key,families:new Map(),total:0,next:null,complete:false,errors:0};
    const session=searchSession;
    while(!session.complete&&session.families.size<offset+25){
     if(!guard()||ticket!==sequence||c.signal.aborted)return;
     const response=await fetch('/api/stories/search',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({mode:'chats',query,character:characterId,trash:trash?'1':'0',sort:order,cursor:session.next,limit:24}),signal:c.signal});
     const v=await response.json();if(!response.ok){searchSession=null;throw Error(v.error||'Ошибка поиска')}
     if(!guard()||ticket!==sequence||c.signal.aborted)return;
     const previous=session.next;
     addSearchStories(session,v.stories);session.next=v.next;session.complete=!v.next;session.errors+=(v.errors?.length??0);
     status.textContent='Найдено: '+session.total+' · историй '+session.families.size+' · проверено '+v.scanned+'/'+v.totalChats;
     if(v.next&&JSON.stringify(v.next)===JSON.stringify(previous))throw Error('Поиск не продвинулся. Повтори поиск.');
     if(!session.complete&&session.families.size<offset+25)await new Promise(resolve=>setTimeout(resolve,25));
    }
    data={families:[...session.families.values()].slice(offset,offset+24),total:session.total,familyCount:session.families.size,next:offset+24<session.families.size||!session.complete?offset+24:null,partial:!session.complete,errors:session.errors};
   }else data=await characterStoriesPage(characterId,offset,24,true,{trash,favorites:!trash&&order==='recent',sort:order});
   if(!guard()||ticket!==sequence)return;
   if(offset>0&&!(query?data.families:data.stories).length){await load(Math.max(0,offset-24));return}
   list.replaceChildren();nav.replaceChildren();status.textContent=query?'Найдено: '+data.total+(data.partial?'+':'')+(data.familyCount!==data.total?' · историй '+data.familyCount+(data.partial?'+':''):'')+(data.errors?' · пропущено: '+data.errors:''):data.total?data.total+' · '+(trash?'в корзине':'чаты'):(trash?'Корзина пуста':'Пока нет чатов');if(query&&!data.total)list.append(el('p','panel-note','Совпадения в названиях и сообщениях не найдены.'));
   function storyCard(s,shared=null){
    const current=currentStory()?.id===s.id,card=el('article','character-chat-card'),b=button('',async()=>{if(acting||busy||trash)return;if(currentStory()?.id===s.id){close();return}b.disabled=true;try{if(await openStory(s.id,null,guard))close()}catch(e){if(guard())status.textContent=e.message}finally{b.disabled=false}});b.className='character-chat-row';
    if(current){card.classList.add('is-current');b.setAttribute('aria-current','true')}
    const head=el('div','character-chat-card-head'),heading=el('span','character-chat-heading'),title=el('span','character-chat-title',s.title);
    if(current)heading.append(el('span','character-chat-mark','✧'));heading.append(title);b.append(heading);if(trash)b.disabled=true;
    const mark=chatAction(trash?'restore':'bookmark',trash?'Восстановить чат':s.favorite?'Убрать из избранного':'В избранное',()=>act(s,offset,async v=>{await mutateCard(s,v,trash?{op:'story-restore'}:{op:'story-favorite',favorite:!v.favorite});return true}));mark.classList.add('character-chat-bookmark');if(s.favorite&&!trash){mark.classList.add('is-favorite');mark.setAttribute('aria-pressed','true')}else if(!trash)mark.setAttribute('aria-pressed','false');
    head.append(mark,b);if(!trash)head.append(chatAction('rename','Переименовать чат',async()=>{if(acting||busy)return;const input=await ask('Название истории',{name:s.title});if(input?.title.trim()&&guard())await act(s,offset,async v=>{await mutateCard(s,v,{op:'rename',title:input.title});return true})}));card.append(head);
    const meta=el('div','character-chat-meta'),info=el('span','character-chat-info'),date=new Date(order==='created'?(s.createdAt??s.updatedAt):s.updatedAt);
    if(Number.isFinite(date.getTime())){const stamp=el('span','',date.toLocaleString('ru-RU',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}));stamp.title=order==='created'?'Дата создания':'Последнее изменение';info.append(stamp)}
    const size=chatSize(s.bytes);if(size)info.append(el('span','',size));const count=el('span','character-chat-count');count.append(chatGlyph('messages'),document.createTextNode(String(s.messages)));info.append(count);meta.append(info);
    const actions=el('div','character-chat-actions');actions.append(chatAction('jsonl','Экспорт JSONL',()=>exportCard(s,offset,'jsonl')),chatAction('txt','Экспорт TXT',()=>exportCard(s,offset,'txt')));
    if(!trash)actions.append(chatAction('trash','Переместить в корзину',()=>{if(acting||busy||!confirm('Переместить чат «'+s.title+'» в корзину? История и память сохранятся.'))return;void act(s,offset,async v=>{await mutateCard(s,v,{op:'story-trash'});return true})}));meta.append(actions);card.append(meta);
    const excerpt=s.preview?.text||(!s.messages?'Пустой чат':s.preview?'Нет повествовательного текста':'Предпросмотр недоступен'),preview=button(s.match?.kind==='content'?'#'+(s.match.index+1)+' · '+(shared?'К совпадению':excerpt):excerpt,async()=>{if(s.match?.kind!=='content'){b.click();return}if(acting||busy||trash)return;preview.disabled=true;try{if(await openStory(s.id,s.match.index,guard))close()}catch(e){if(guard())status.textContent=e.message}finally{preview.disabled=false}});preview.className='character-chat-preview'+(!s.preview?.text?' is-empty':'');if(trash)preview.disabled=true;card.append(preview);return card;
   }
   if(query){
    for(const family of data.families){
     const stories=[...family.stories.values()];
     if(stories.length===1){list.append(storyCard(stories[0]));continue}
     const shared=commonMatch(stories),details=el('details','character-chat-family'),summary=el('summary','character-chat-family-summary'),body=el('div','character-chat-family-rows');
     summary.append(el('span','character-chat-family-title',family.title),el('span','character-chat-family-count','Чаты · '+stories.length));
     if(shared)summary.append(el('span','character-chat-family-preview',shared));
     details.append(summary,body);list.append(details);
     function renderFamily(){
      const limit=12,pages=Math.ceil(stories.length/limit);family.page=Math.max(0,Math.min(family.page,pages-1));body.replaceChildren();
      for(const s of stories.slice(family.page*limit,(family.page+1)*limit))body.append(storyCard(s,shared));
      if(pages>1){const bar=el('div','library-bar character-chat-family-nav'),before=button('‹ Чаты',()=>{family.page--;renderFamily()}),after=button('Чаты ›',()=>{family.page++;renderFamily()});before.disabled=family.page===0;after.disabled=family.page+1>=pages;bar.append(before,el('span','panel-note','Порция '+(family.page+1)+'/'+pages),after);body.append(bar)}
      settleContent(body);
     }
     details.addEventListener('toggle',()=>{if(!details.isConnected)return;if(details.open){openFamily=family.key;for(const other of list.querySelectorAll('.character-chat-family[open]'))if(other!==details)other.open=false;renderFamily()}else{if(openFamily===family.key)openFamily=null;body.replaceChildren()}});
     if(openFamily===family.key){details.open=true;renderFamily()}
    }
   }else for(const s of data.stories)list.append(storyCard(s));
   if(offset>0)nav.append(button('‹ Назад',()=>load(Math.max(0,offset-24))));if(data.next!==null)nav.append(button('Дальше ›',()=>load(data.next)));settleContent(list);restorePanelPosition(root.closest('#panel-content'));
  }catch(e){if(guard()&&ticket===sequence)status.textContent=e.message}finally{if(ticket===sequence){list.inert=nav.inert=false}}
 }
 if(characterId)void load();else status.textContent='Персонаж не выбран';
}
export async function listCharacterStories(characterId){return (await characterStoriesPage(characterId)).stories}
export function emptyCharacterStory(character){closeHistory({id:character.id,name:character.name})}
export async function openLatestCharacterStory(characterId,guard=()=>true){
 const latest=(await characterStoriesPage(characterId,0,1)).stories[0];
 // Only an empty list may start an empty character view. A cancelled
 // navigation must never close the current story or discard its draft.
 if(!guard())return null;
 if(!latest)return false;
 if(active?.id===latest.id)return true;
 return await openStory(latest.id,null,guard)?true:null;
}
export async function listAssistantStories(){return (await(await api('')).json()).stories.filter(s=>s.assistant)}

export function mountSceneFinder(parent,close){
 const root=el('section','scene-finder'),query=el('input','library-search'),filters=el('div','library-bar'),status=el('p','library-status'),list=el('div','scene-results'),nav=el('div','library-bar');
 status.setAttribute('role','status');status.setAttribute('aria-atomic','true');query.type='search';query.placeholder='Фраза из истории…';query.setAttribute('aria-label','Фраза Scene Finder');
 function select(label,values){const s=el('select','library-select');s.setAttribute('aria-label',label);for(const [v,t] of values){const o=el('option','',t);o.value=v;s.append(o)}return s}
 const scope=select('Область поиска',[['all','Вся библиотека'],['current','Текущий чат'],['character','Чаты персонажа']]),character=select('Персонаж поиска',[['','Все персонажи']]),persona=select('Персона поиска',[['','Все персоны']]),role=select('Автор сообщения',[['','Все сообщения'],['user','Пользователь'],['assistant','Рассказчик'],['system','Системные']]);
 const current=currentStory();if(!current){scope.options[1].disabled=true;scope.options[2].disabled=true}else if(!current.identity?.character)scope.options[2].disabled=true;
 const field=select('Область текста',[['all','Весь текст'],['prose','Повествование'],['recap','Только рекапы']]);filters.append(scope,character,persona,role,field);if(current)scope.value='current';
 fetch('/api/identity').then(r=>r.ok?r.json():{items:[]}).then(v=>{if(!root.isConnected)return;for(const x of v.items.filter(x=>['character','persona'].includes(x.kind))){const o=el('option','',x.name);o.value=x.id;(x.kind==='character'?character:persona).append(o)}}).catch(()=>{});
 const PAGE_SIZE=40,groups=new Map(),skippedStories=new Map(),skippedDetails=el('details','panel-card scene-skipped'),skippedSummary=el('summary'),skippedBody=el('div','panel-note');skippedDetails.hidden=true;skippedDetails.append(skippedSummary,skippedBody);
 let controller=null,cursor=null,request=null,seq=0,page=0,total=0,visited=0,totalMessages=null,totalChats=null,indexed=0,unindexed=0,errors=0,complete=false,openGroup=null;
 const search=button('Найти',()=>start()),buildIndex=button('✧ Индексировать всю библиотеку',()=>start(true)),stop=button('Остановить',()=>{controller?.abort();stop.disabled=true;status.textContent='Останавливаю поиск…'}),more=button('Показать ещё',()=>advance()),prev=button('‹ Предыдущие',()=>{if(page>0){page--;paint()}}),next=button('Следующие ›',()=>{if((page+1)*PAGE_SIZE<groups.size){page++;paint()}});
 stop.disabled=more.disabled=true;nav.append(prev,next,more);
 root.append(query,filters,el('div','library-bar'),status,list,nav,skippedDetails);root.children[2].append(search,buildIndex,stop);parent.append(root);
 const dialog=parent.closest('dialog'),cleanup=()=>{seq++;controller?.abort();observer.disconnect();dialog?.removeEventListener('close',cleanup)};
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup()});observer.observe(parent,{childList:true,subtree:true});dialog?.addEventListener('close',cleanup,{once:true});
 function highlightedSnippet(hit){const p=el('p','scene-snippet'),h=hit.highlight;if(h&&Number.isInteger(h.start)&&Number.isInteger(h.length)&&h.start>=0&&h.length>0&&h.start+h.length<=hit.snippet.length)p.append(document.createTextNode(hit.snippet.slice(0,h.start)),el('mark','scene-match',hit.snippet.slice(h.start,h.start+h.length)),document.createTextNode(hit.snippet.slice(h.start+h.length)));else p.textContent=hit.snippet;return p}
 // A shared immutable message is one result only within its lineage. Keep
 // each branch destination: a different selected text has its own sharedKey.
 // Without verified lineage metadata, do not guess from duplicate text.
 function addHits(hits){let added=0;
  for(const hit of hits){
   const confirmedLineage=typeof hit.lineageId==='string'&&!!hit.lineageId,lineage=confirmedLineage?hit.lineageId:hit.story;
   let group=groups.get(lineage);
   if(!group){group={id:lineage,title:hit.lineageTitle||hit.title,rows:new Map(),page:0};groups.set(lineage,group)}
   else if(hit.lineageTitle)group.title=hit.lineageTitle;
   const occurrence=JSON.stringify([hit.story,hit.revision,hit.index]),key=confirmedLineage&&typeof hit.sharedKey==='string'&&hit.sharedKey?'shared:'+hit.sharedKey:'occurrence:'+occurrence;
   let item=group.rows.get(key);
   if(!item){item={primary:hit,occurrences:new Map()};group.rows.set(key,item);added++}
   item.occurrences.set(occurrence,{story:hit.story,title:hit.title,revision:hit.revision,index:hit.index,lazy:hit.lazy});
   if(hit.story===lineage&&item.primary.story!==lineage)item.primary=hit;
  }
  total+=added;return added;
 }
 async function jump(hit){try{const v=await(await api('/'+hit.story)).json();if(v.revision!==hit.revision&&!(hit.lazy&&v.lazy))throw Error('История изменилась. Повтори поиск.');if(await openStory(hit.story,hit.index,()=>root.isConnected&&(!dialog||dialog.open)))close()}catch(e){status.textContent=e.message}}
 function hitCard(group,item){
  const hit=item.primary,card=el('article','panel-card scene-hit'),where=hit.story===group.id?'Исходный чат':'Ветка: '+hit.title;
  card.append(el('h3','',where),el('p','panel-note',(hit.name||hit.role)+' · #'+(hit.index+1)+(hit.lazy?' · архив':'')),highlightedSnippet(hit),button('К сообщению',()=>jump(hit)));
  const alternates=[...item.occurrences.values()].filter(v=>v.story!==hit.story||v.revision!==hit.revision||v.index!==hit.index);
  if(alternates.length){const details=el('details','scene-occurrences'),body=el('div','scene-occurrence-list');details.append(el('summary','','Другие места · '+alternates.length),body);let at=0;
   function renderOccurrences(){
    body.replaceChildren();for(const v of alternates.slice(at*PAGE_SIZE,(at+1)*PAGE_SIZE))body.append(button((v.story===group.id?'Исходный чат':v.title)+' · #'+(v.index+1),()=>jump(v)));
    if(alternates.length>PAGE_SIZE){const bar=el('div','library-bar scene-group-nav'),before=button('‹ Места',()=>{at--;renderOccurrences()}),after=button('Места ›',()=>{at++;renderOccurrences()});before.disabled=!at;after.disabled=(at+1)*PAGE_SIZE>=alternates.length;bar.append(before,el('span','panel-note','Порция '+(at+1)+'/'+Math.ceil(alternates.length/PAGE_SIZE)),after);body.append(bar)}
   }
   details.addEventListener('toggle',()=>{if(!details.isConnected)return;if(details.open){for(const other of card.closest('.scene-group')?.querySelectorAll('.scene-occurrences[open]')??[])if(other!==details)other.open=false;renderOccurrences()}else body.replaceChildren()});card.append(details);
  }
  return card;
 }
 function renderGroup(group,body){
  body.replaceChildren();const rows=[...group.rows.values()],pages=Math.ceil(rows.length/PAGE_SIZE);
  group.page=Math.max(0,Math.min(group.page,pages-1));
  for(const item of rows.slice(group.page*PAGE_SIZE,(group.page+1)*PAGE_SIZE))body.append(hitCard(group,item));
  if(pages>1){const bar=el('div','library-bar scene-group-nav'),before=button('‹ Сообщения',()=>{group.page--;renderGroup(group,body)}),after=button('Сообщения ›',()=>{group.page++;renderGroup(group,body)});before.disabled=group.page===0;after.disabled=group.page+1>=pages;bar.append(before,el('span','panel-note','Порция '+(group.page+1)+'/'+pages),after);body.append(bar)}
 }
 function groupCard(group){
  const details=el('details','panel-card scene-group'),summary=el('summary'),body=el('div','scene-group-body');summary.append(el('span','scene-group-title',group.title),el('span','scene-group-count',group.rows.size+' сообщ.'));details.append(summary,body);
  details.open=openGroup===group.id;if(details.open)renderGroup(group,body);
  // Only one expanded chat is mounted at a time. Navigation stays bounded
  // even for a very large result set or many branches.
  details.addEventListener('toggle',()=>{
   if(!details.isConnected)return;
   if(details.open){openGroup=group.id;for(const other of list.querySelectorAll('details.scene-group[open]'))if(other!==details)other.open=false;if(!body.hasChildNodes())renderGroup(group,body)}
   else{if(openGroup===group.id)openGroup=null;body.replaceChildren()}
  });return details;
 }
 function paint(rebuild=true){
  const groupPages=Math.ceil(groups.size/PAGE_SIZE);page=Math.max(0,Math.min(page,groupPages-1));
  if(rebuild){list.replaceChildren();for(const group of [...groups.values()].slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE))list.append(groupCard(group))}
  prev.disabled=page<=0;next.disabled=page+1>=groupPages;more.disabled=!!controller||complete||!request;
  if(!request){status.textContent='';status.dataset.state='ready';list.append(el('p','panel-empty','Введи фразу, чтобы найти её в историях.'));return}
  const progress=visited+(totalMessages!==null?'/'+totalMessages:'')+' сообщений',scopeCount=totalChats!==null?' · в области '+totalChats+' чатов':'';
  if(request.mode==='index'){status.dataset.state=controller?'loading':errors?'warning':'ready';status.textContent='✧ Astral Index · '+progress+' обработано'+scopeCount+' · '+indexed+' индексировано или переиспользовано'+(unindexed?' · без индекса '+unindexed+' (доступны поиску)':'')+(errors?' · ошибок '+errors:'')+(controller?' · индексация идёт…':complete?(errors?' · завершено с пропусками':' · индекс готов'):' · можно продолжить');return}
  if(rebuild&&complete&&!total)list.append(el('p','panel-empty',errors?'Совпадений в проверенных историях нет. Некоторые истории пропущены.':'Совпадений не найдено.'));
  status.dataset.state=controller?'loading':errors?'warning':'ready';status.textContent='Найдено '+total+' сообщений · чатов '+groups.size+' · проверено '+progress+scopeCount+' · индекс '+indexed+(errors?' · не удалось прочитать историй: '+errors:'')+(controller?' · поиск идёт…':complete?(errors?' · поиск завершён с пропусками':' · поиск завершён'):' · поиск можно продолжить')+(groupPages>1?' · порция чатов '+(page+1)+'/'+groupPages:'');
 }
 async function advance(){if(controller||complete||!request)return;const ticket=++seq,c=new AbortController();controller=c;stop.disabled=false;more.disabled=true;status.dataset.state='loading';status.textContent='Ищу по историям…';let added=0,failure='';
  try{do{
   const before=cursor,r=await fetch('/api/stories/search',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({...request,cursor,limit:PAGE_SIZE}),signal:c.signal});const v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка поиска');if(ticket!==seq||!root.isConnected)return;
   if(v.next&&v.next===before)throw Error('Поиск не продвинулся. Попробуй начать заново.');
   cursor=v.next;complete=!cursor;visited+=v.visited;indexed+=v.indexed??0;unindexed+=v.unindexed??0;errors+=v.errors.length;
   if(v.errors.length){for(const entry of v.errors){if(skippedStories.size<50&&entry?.story)skippedStories.set(entry.story,{title:entry.title||'История недоступна',reason:entry.reason??'Не удалось прочитать исходные данные',fromMessage:entry.fromMessage,story:entry.story,lazy:entry.lazy===true,revision:entry.revision})}skippedDetails.hidden=false;skippedSummary.textContent='Не удалось прочитать · '+errors;skippedBody.replaceChildren(...[...skippedStories.values()].map(entry=>{const p=el('p','panel-note',entry.title);p.append(el('small','panel-note',' · '+entry.reason+(entry.fromMessage?' · с сообщения #'+entry.fromMessage:'')));if(entry.lazy||Number.isSafeInteger(entry.revision)){const note=el('small','panel-note'),download=button(entry.lazy?'Скачать оригинал':'Скачать JSONL для диагностики',async()=>{if(download.disabled)return;download.disabled=true;note.textContent='Читаю исходный файл…';try{await downloadLocalFile('/api/stories/'+encodeURIComponent(entry.story)+'/diagnostic-export?revision='+(entry.lazy?'archive':entry.revision),entry.title+'.diagnostic.jsonl',{'X-Starlight-Import':'1'});note.textContent='Файл скачан. История не изменена.'}catch(e){note.textContent=e.message}finally{download.disabled=false}});p.append(document.createElement('br'),download);if(entry.lazy){const check=button('Проверить файл',async()=>{if(check.disabled)return;check.disabled=true;note.textContent='Проверяю исходные записи…';try{const r=await fetch('/api/stories/'+encodeURIComponent(entry.story)+'/diagnostic-check',{headers:{'X-Starlight-Import':'1'},cache:'no-store'}),v=await r.json();if(!r.ok)throw Error(v.error||'Ошибка проверки');note.textContent='Корректных записей: '+v.validRows+' · ошибок: '+v.invalidRows+' · корректных после первой ошибки: '+v.validAfterFirstError+(v.issues.length?' · '+v.issues.map(x=>'строка '+x.line+': '+x.reason).join('; '):'')}catch(e){note.textContent=e.message}finally{check.disabled=false}});p.append(check)}p.append(note)}return p}));if(errors>skippedStories.size)skippedBody.append(el('p','panel-note','Ещё '+(errors-skippedStories.size)));}
   if(Number.isFinite(v.totalMessages))totalMessages=v.totalMessages;if(Number.isFinite(v.totalChats))totalChats=v.totalChats;
   added+=addHits(v.hits);paint(v.hits.length>0);
   // Cooperatively yield between cursor requests so closing the dialog, the
   // Stop button and other UI work can take effect before the next page.
   if(!complete&&added<PAGE_SIZE&&!c.signal.aborted)await new Promise(resolve=>setTimeout(resolve,25));
  }while(!complete&&added<PAGE_SIZE&&!c.signal.aborted&&ticket===seq&&root.isConnected);
  }catch(e){if(ticket===seq&&!c.signal.aborted)failure=e.message}
  finally{if(ticket===seq&&root.isConnected){controller=null;stop.disabled=true;paint();if(failure){status.dataset.state='error';status.textContent=failure+' · ранее найдено '+total;}else if(c.signal.aborted)status.textContent='Поиск остановлен · найдено '+total+' · можно продолжить'}}
 }
 function start(indexOnly=false){seq++;controller?.abort();controller=null;const q=query.value.trim();if(!q&&!indexOnly){status.textContent='Введи фразу для поиска';return}request={query:q,field:field.value,role:role.value,character:scope.value==='character'?current?.identity?.character??'':character.value,persona:persona.value,story:scope.value==='current'?current?.id??'':''};if(indexOnly)request={mode:'index',query:'',field:'all'};cursor=null;groups.clear();skippedStories.clear();skippedDetails.hidden=true;skippedDetails.open=false;skippedBody.replaceChildren();openGroup=null;page=total=visited=indexed=unindexed=errors=0;totalMessages=totalChats=null;complete=false;list.replaceChildren();advance()}

 query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();start()}};paint();
}
