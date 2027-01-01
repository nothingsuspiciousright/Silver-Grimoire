// Read-only display of actual streamed text, never interpreted as HTML.
const START='<<<STARLIGHT_EVIDENCE_JSON>>>',END='<<<END_STARLIGHT_EVIDENCE_JSON>>>';
export function splitLiveVolume(raw){
 const at=raw.indexOf(START);
 if(at<0)return {chronicle:raw,candidates:null};
 const tail=raw.slice(at+START.length),end=tail.indexOf(END);
 return {chronicle:raw.slice(0,at).trimEnd(),candidates:(end<0?tail:tail.slice(0,end)).trimStart()};
}
const labels={chronicle:'Том',epoch:'Эпоха',candidates:'Кандидаты',audit:'Аудит'};
const stageNames={chronicle:'Сжатие тома',epoch:'Эпоха',candidates:'Извлечение кандидатов',audit:'Аудит'};
export function memoryStreamPresentation({active=null,selected='chronicle',lastStage=null,phase='',metricStage=selected}={}){
 const current=stageNames[active],view=stageNames[selected],last=stageNames[lastStage];
 return {
  summary:active?'✧ Живой поток · '+current:'✧ Последний запрос'+(last?' · '+last:''),
  status:active===selected||!active&&lastStage===selected?(phase||view):'Архив ответа · '+view+' (не текущий этап)',
  metricsPrefix:'Метрики · '+stageNames[metricStage]+': ',
  foot:active?'Показан текст этапа «'+view+'». Текущий этап: '+current+'. До сохранения результат предварительный.':'Запрос не выполняется. Это сохранённое отображение последнего текста, а не текущий статус памяти.'
 };
}
export function memoryMetricsText(metric,elapsed=metric?.elapsedMs){
 const number=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('ru-RU'):'—';
 const duration=Number.isFinite(elapsed)&&elapsed>=0?(elapsed/1000).toLocaleString('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1})+' с':'—';
 return 'Ответ '+number(metric?.usage?.completion_tokens)+' · '+duration+' · Лимит '+number(metric?.maxOutput)+' · Рассуждения '+number(metric?.usage?.reasoning_tokens)+(metric?.reasoningEffort?' ('+metric.reasoningEffort+')':'')+(Number.isSafeInteger(metric?.inputEstimated)&&metric.inputEstimated>=0?' · Вход ≈ '+number(metric.inputEstimated)+' / '+number(metric.inputLimit)+(metric.tokenizerMethod?' · '+metric.tokenizerMethod:''):'');
}
// The request's selected model is known before streaming. A provider may
// report a different identifier (or none); never treat a proxy's label as
// independent proof of the underlying weights.
const modelName=v=>typeof v==='string'&&v.trim()?v.trim().slice(0,200):'';
export function memoryModelText(meta){
 const requested=modelName(meta?.requestedModel),reported=modelName(meta?.providerModel),legacy=modelName(meta?.legacyModel);
 if(!requested&&!reported)return legacy?'Модель сохранённого запроса: '+legacy:'Модель запроса: —';
 return 'Модель: '+(requested||reported||'—')+(reported&&reported!==requested?' · API сообщил: '+reported:meta?.done&&!reported?' (API не указал модель)':'');
}
export function createMemoryLive(){
 const root=document.createElement('details');root.className='panel-card memory-live';root.hidden=true;
 const summary=document.createElement('summary');summary.textContent='✧ Живой поток памяти';
 const metrics=document.createElement('p');metrics.className='panel-note memory-live-metrics';metrics.style.fontSize='0.78em';metrics.style.margin='4px 0';metrics.style.fontVariantNumeric='tabular-nums';metrics.title='Ответ и рассуждения — токены по данным API; время — длительность запроса; лимит — установленный предел выходных токенов. Прочерк означает, что API пока не сообщил значение. Токены рассуждений могут входить в токены ответа в зависимости от провайдера.';
 const label=document.createElement('p');label.className='panel-note memory-live-status';label.setAttribute('aria-live','polite');
 const tabs=document.createElement('div');tabs.className='memory-live-tabs';
 const output=document.createElement('pre');output.className='memory-live-output';output.tabIndex=0;output.setAttribute('aria-label','Полученный текст модели');
 const foot=document.createElement('p');foot.className='panel-note';foot.textContent='Текст поступает от модели. Кандидаты и решения до сохранения предварительные.';
 root.append(summary,metrics,label,tabs,output,foot);
 let streams={},measurements={},models={},bundledCandidates=false,selected='chronicle',active=null,lastStage=null,phase='',started=false,lastText=null,timer=null,remoteAudit=null;
 function stopClock(){if(timer!==null){clearInterval(timer);timer=null}}
 function paintMetrics(){const metricStage=selected==='candidates'&&!measurements.candidates&&measurements.chronicle?'chronicle':selected,m=measurements[metricStage];const elapsed=m&&!m.done?m.elapsedMs+Math.max(0,performance.now()-m.receivedAt):m?.elapsedMs;metrics.textContent=memoryStreamPresentation({selected,metricStage}).metricsPrefix+memoryMetricsText(m,elapsed)+' · '+memoryModelText(modelFor(selected))+(active&&active!==selected?' | Сейчас: '+stageNames[active]+' · '+memoryModelText(modelFor(active)):'');}
 function updateClock(){stopClock();if(Object.values(measurements).some(m=>!m.done))timer=setInterval(()=>{if(!root.isConnected){stopClock();return}paintMetrics()},250);}
 function modelFor(key){return key==='candidates'&&bundledCandidates?models.chronicle:models[key];}
 function metric(key,value){if(!value)return;measurements[key]={...value,elapsedMs:Number.isFinite(value.elapsedMs)?value.elapsedMs:0,receivedAt:performance.now()};models[key]={...models[key],...(value.requestedModel!==undefined?{requestedModel:value.requestedModel}:{}),...(value.providerModel!==undefined?{providerModel:value.providerModel}:{}),done:value.done===true};paintMetrics();updateClock();}
 const buttons={};
 for(const [key,title] of Object.entries(labels)){const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=()=>{selected=key;render(true)};buttons[key]=b;tabs.append(b)}
 function render(force=false){
  root.hidden=!started;if(!started)return;
  const presentation=memoryStreamPresentation({active,selected,lastStage,phase});label.textContent=presentation.status;foot.textContent=presentation.foot;paintMetrics();
  for(const [key,b] of Object.entries(buttons)){b.hidden=!(key in streams);b.setAttribute('aria-pressed',String(key===selected));}
  const text=streams[selected]??'',empty=active===selected?'Ожидание первого символа…':'Нет полученного текста.';
  const display=text||empty;
  const bottom=output.scrollHeight-output.scrollTop-output.clientHeight<48;
  if(force||lastText!==display){output.textContent=display;lastText=display;if(force||bottom)output.scrollTop=output.scrollHeight}
  summary.textContent=presentation.summary;
 }
 function begin(key,initial='',reset=false,requestedModel=null){
  remoteAudit=null;
  if(reset){streams={};measurements={};models={};bundledCandidates=false;stopClock()}else{delete measurements[key];delete models[key];if(key==='candidates'){delete measurements.chronicle;bundledCandidates=false;}stopClock();}
  if(modelName(requestedModel))models[key]={requestedModel};
  foot.textContent='Текст поступает от модели. Кандидаты и решения до сохранения предварительные.';streams[key]=initial;selected=active=lastStage=key;started=true;phase=labels[key]+' · '+(initial?'продолжение':'подготовка запроса');root.open=true;render(true);
 }
 function stage(key,state,characters=0){
  if(active!==key){begin(key)}
  phase=memoryProgressText(key,state,characters);render();
 }
 function text(key,value){
  if(!started)begin(key);
  if(key==='chronicle'){
   const split=splitLiveVolume(value);streams.chronicle=split.chronicle;
   if(split.candidates!==null){bundledCandidates=true;streams.candidates=split.candidates;if(active!=='candidates'){active=selected=lastStage='candidates';root.open=true}}
   const k=split.candidates===null?'chronicle':'candidates';
   phase=memoryProgressText(k,'receiving',streams[k].length);
  }else{streams[key]=value;phase=memoryProgressText(key,'receiving',value.length)}
  render();
 }
 function restore(job){
  if(!job||started)return;
  const key=job.kind==='epoch'?'epoch':'chronicle';begin(key,job.text??'',true);text(key,job.text??'');
  if(job.metrics)metric(key,{...job.metrics,done:true});
  if(!models[key]?.requestedModel&&!models[key]?.providerModel&&modelName(job.model))models[key]={legacyModel:job.model,done:true};
  lastStage=active??key;active=null;root.open=false;
  phase=(job.status==='interrupted'?'Прервано':'Сохранённая контрольная точка')+' · '+(job.text?.length??0).toLocaleString('ru-RU')+' символов';render();
 }
 // Only this read-only observer is restored. The original request keeps its
 // server-owned run ID and remains cancellable by the existing stop button.
 function syncRemoteAudit(state){
  if(!state||state.error)return;
  const e=state.evidence,id=state.runId;
  if(e?.busy&&e.stage==='audit'&&typeof id==='string'&&id){
   const snapshot=e.live??{};
   if(remoteAudit!==id){begin('audit',snapshot.text??'',true,snapshot.requestedModel);remoteAudit=id;}
   if(modelName(snapshot.requestedModel))models.audit={...models.audit,requestedModel:snapshot.requestedModel};
   if(typeof snapshot.text==='string')streams.audit=snapshot.text;
   if(snapshot.metrics)metric('audit',snapshot.metrics);
   phase=state.stopping?'Аудит · остановка · проверка сохранения':memoryProgressText('audit',e.state??'preparing',e.characters??0);
   const b=snapshot.batch;if(Number.isFinite(b?.sent)&&Number.isFinite(b?.pending))phase+=' · '+b.sent+' из '+b.pending+' кандидатов'+(Number.isFinite(b.estimated)&&Number.isFinite(b.inputLimit)?' · вход ≈'+b.estimated+' / '+b.inputLimit+'t · '+(b.method??'оценка'):'');
   render();return;
  }
  if(remoteAudit){remoteAudit=null;finish('Запрос больше не выполняется · последний видимый фрагмент; проверь состояние памяти.');}
 }
 function finish(message){stopClock();for(const m of Object.values(measurements))if(!m.done){m.elapsedMs+=Math.max(0,performance.now()-m.receivedAt);m.done=true}if(!started)return;lastStage=active??lastStage;active=null;selected=lastStage??selected;phase=message;root.open=false;render(true)}
 return {root,begin,stage,text,restore,syncRemoteAudit,finish,metric,dispose:stopClock};
}

export function memoryOperationStatus({operation=null,busy=false,remote=null,stored='',outcome=null}={}){
 if(operation&&busy)return {state:'running',text:operation.stopping?'Остановка запроса · проверяем сохранение…':'В процессе · '+operation.text};
 if(remote?.busy)return {state:'running',text:'В процессе · '+(remote.text||'память обновляется на сервере')};
 if(busy)return {state:'running',text:'В процессе · обновление состояния памяти…'};
 if(outcome?.state==='error'||outcome?.state==='stopped')return {state:outcome.state,text:outcome.text+' · '+stored};
 return {state:'idle',text:stored};
}
export function memoryProgressText(stage,state,characters=0){
 const label=stage==='audit'?'Аудит':stage==='candidates'?'Извлечение кандидатов':stage==='epoch'?'Эпоха':'Сжатие тома';
 return label+' · '+({preparing:'подготовка источников',waiting:'ожидание первого символа',receiving:characters>0?'получено '+characters.toLocaleString('ru-RU')+' символов':'ожидание первого символа',saving:'проверка и сохранение результата'}[state]??state);
}

// Automatic audit is restricted to volume-owned model candidates. A smaller
// pending set after a successful batch is a new offer, not a retry.
export function automaticAuditOffer(memory,{continuation=false,attempts=0,maxAttempts=4,awaitingConsent=false}={}){
 if(awaitingConsent||attempts>=maxAttempts||(memory.candidates??[]).some(c=>c.recoveryPending===true))return null;
 const volumes=new Set((memory.volumes??[]).map(v=>v.id));
 const pending=(memory.candidates??[]).filter(c=>c.origin==='model'&&!c.auditRestored&&volumes.has(c.volumeId));
 const extracted=new Set((memory.evidenceChecks??[]).filter(c=>c.origin==='model'&&c.kind!=='nomina'&&volumes.has(c.volumeId)).flatMap(c=>c.candidateIds??[]));
 if(!pending.length||!continuation&&!pending.some(c=>c.bundled||extracted.has(c.id)))return null;
 const ids=[...new Set(pending.map(c=>c.id))].sort();
 return {ids,key:'volume-audit:'+JSON.stringify(ids)};
}

// Only a complete provider result may be recovered automatically, never an
// interrupted run, an edited result, a protected epoch, or a stale snapshot.
export function readyCheckpointRecovery(job,{busy=false,enabled=false,protectedEpoch=false,stale=false}={}){
 return !!job&&!busy&&enabled&&!protectedEpoch&&!stale&&!job.orphan&&job.edited!==true&&job.status==='ready'&&typeof job.text==='string'&&!!job.text.trim()&&['stop','STOP','end_turn','stop_sequence','done'].includes(job.finish);
}

// An explicitly started full audit can continue only after a durable
// reduction in pending records; no automatic replay of a failed request.
export function continueAuditBatch(previous,result){
 return Number.isSafeInteger(previous)&&previous>0&&result?.auditStatus==='partial'&&result.auditProgress===true&&Number.isSafeInteger(result.auditPending)&&result.auditPending>0&&result.auditPending<previous;
}
 // An explicit click drains progressing batches. Unverified manual candidates
 // and quarantined records are not counted as pending model audits.
export function auditShortcutState(pending,{busy=false,blocked=false,completed=false,awaitingConsent=false}={}){
 if(pending>0)return {label:(busy?'✧ Проверка памяти… · осталось ':awaitingConsent?'✧ Продолжить аудит · осталось ':'✧ Проверить память · осталось ')+pending,disabled:!!(busy||blocked),running:!!busy};
 return {label:completed?'✓ Автоматическая проверка завершена':'✧ Нет записей для аудита',disabled:true,running:false};
}

export function recoveryShortcutState(pending,{resume=true,busy=false,blocked=false,quarantined=0}={}){
 return {label:(busy?'✧ Проверка карантина… · осталось ':resume?'✦ Продолжить проверку · ':'✦ Проверить карантин · ')+pending+(resume&&quarantined>0?' · в карантине '+quarantined:''),disabled:!!(busy||blocked||pending<=0),running:!!busy};
}

// Browser-local paid-operation guard, scoped to a story and exact pending
// work. Claim before sending; never clear merely because a request failed.
// A different saved pending set is new work. Explicit user retries bypass
// the guard. No story prose, credentials or provider output is stored.
// A paid audit may issue ONE request per consent. Persist BEFORE sending;
// a partial result, network error or reload must not authorize another request.
const auditConsentKey=story=>'starlight-audit-awaiting-consent:'+story;
export function auditAwaitingConsent(storage,story){try{return storage.getItem(auditConsentKey(story))==='1'}catch{return true}}
export function holdAuditConsent(storage,story){try{storage.setItem(auditConsentKey(story),'1');return auditAwaitingConsent(storage,story)}catch{return false}}
export function releaseAuditConsent(storage,story){try{storage.setItem(auditConsentKey(story),'0');return !auditAwaitingConsent(storage,story)}catch{return false}}
const attemptKey=story=>'starlight-memory-attempts:'+story;
// Saved ranges may still be offered for an optional paid retry. Keep those
// controls in the drawer, independently of pending work on other volumes.
export function memoryExtractionPlans(data,storage,story){
 const blocked=new Set(data?.autonomy?.blockedExtractionKeys??[]);
 const plans=(data?.evidencePlans??(data?.evidenceAutoPlan?[data.evidenceAutoPlan]:[])).map(p=>{
  const key='extract:'+p.kind+':'+p.signature;
  const manualOnly=!!p.manualOnly||blocked.has(key)||automaticAttemptSeen(storage,story,key);
  return {...p,manualOnly};
 });
 return {plans,next:plans.find(p=>!p.manualOnly)};
}
export function extractionGroup(plans,plan){
 const group=plans.filter(p=>p.volume===plan.volume&&p.kind===plan.kind&&p.from>=plan.from&&p.to-plan.from<200);
 // A batch request includes every range in the window. Never silently
 // bundle a manual retry into the first extraction of a fresh range.
 const batchRecovery=plan.manualOnly||!group.some(p=>p.manualOnly);
 const ranges=batchRecovery?group:[plan];
 return {ranges,batchRecovery,count:ranges.reduce((n,p)=>n+p.to-p.from+1,0)};
}
export function automaticAttemptSeen(storage,story,key){
 try{const list=JSON.parse(storage.getItem(attemptKey(story))??'[]');return !Array.isArray(list)||list.includes(key)}catch{return true}
}
export function claimAutomaticAttempt(storage,story,key){
 if(automaticAttemptSeen(storage,story,key))return false;
 try{
  const list=JSON.parse(storage.getItem(attemptKey(story))??'[]');
  // Never evict failed paid attempts just because newer ranges were processed.
  // Storage exhaustion fails closed; the explicit manual retry remains available.
  storage.setItem(attemptKey(story),JSON.stringify([...list,key]));
  return true;
 }catch{return false}
}

export function nextAutomaticEvidence(offers,storage,story,seen,{blockedKeys=[]}={}){
 const blocked=new Set(blockedKeys??[]);
 return offers.find(o=>o&&!blocked.has(o.attemptKey)&&!automaticAttemptSeen(storage,story,o.attemptKey)&&!seen.has(story+':'+o.id))??null;
}

// The result event is terminal and already represents a durable server result.
export async function readEvidenceResult(reader,onEvent=()=>{}){
 const decoder=new TextDecoder();let buffer='';
 const consume=line=>{if(!line.trim())return null;const e=JSON.parse(line);if(e.type==='error')throw Error(e.message);if(e.type==='result'){if(!e.result||!Number.isSafeInteger(e.result.revision)||e.result.revision<0)throw Error('Некорректный результат Evidence');return e.result}onEvent(e);return null};
 try{for(;;){const {value,done}=await reader.read();buffer+=done?decoder.decode():decoder.decode(value,{stream:true});let i;
  while((i=buffer.indexOf('\n'))>=0){const result=consume(buffer.slice(0,i));buffer=buffer.slice(i+1);if(result)return result}
  if(done){const result=consume(buffer);if(result)return result;throw Error('Поток закрыт без подтверждения результата; проверь сохранённое состояние')}
 }}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}

// Recovery is read-only. Never replay the provider request.
export async function recoverMemorySnapshot(expected,{read,refresh,current}){
 const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.revision===b.revision;
 const coherent=(snapshot,story)=>snapshot.data.revision===story.revision&&(snapshot.jobState?.revision===undefined||snapshot.jobState.revision===story.revision);
 let story=expected,snapshot=await read();
 if(!same(current(),story))throw Error('История изменилась');
 if(!coherent(snapshot,story)){
  story=await refresh(story);
  if(!same(current(),story)||story.id!==expected.id)throw Error('История изменилась');
  snapshot=await read();
 }
 if(!same(current(),story)||!coherent(snapshot,story))throw Error('История изменилась; обнови состояние памяти');
 return {...snapshot,story};
}

// Heavy review lists are materialized only when opened. Append, rather than
// replace, so unsaved editors and cross-page batch selections stay intact.
export function whenMemoryOpen(host,render){
 const open=()=>{if(!host.open)return;host.removeEventListener('toggle',open);render()};
 host.addEventListener('toggle',open);open();
}
const localMemoryPages=new WeakMap();
export function mountMemoryPages(host,records,render,{pageSize=40}={}){
 const doc=host.ownerDocument,body=doc.createElement('div'),more=doc.createElement('button'),status=doc.createElement('p');
 body.className='memory-page';more.type='button';status.className='panel-note';
 status.setAttribute('aria-live','polite');host.append(body,status,more);
 let offset=0;
 const update=()=>{status.textContent='Показано '+offset+' из '+records.length;more.hidden=offset>=records.length;more.textContent='Показать ещё '+Math.min(pageSize,records.length-offset)};
 const ensure=count=>{const end=Math.min(records.length,Math.max(offset,count));while(offset<end){render(records[offset],body);offset++}update()};
 const next=()=>ensure(offset+pageSize);
 localMemoryPages.set(host,{count:()=>offset,ensure});
 more.onclick=next;update();whenMemoryOpen(host,()=>{if(!offset)next()});
}

// Accept pages only for the immutable snapshot that opened the list.
export function validateMemoryPage(page,{story,revision,collection,count,offset}){
 if(page?.story!==story||page.revision!==revision||page.collection!==collection||page.count!==count||page.offset!==offset||!Array.isArray(page.records)||page.records.length>40||offset+page.records.length>count||page.next!==(offset+page.records.length<count?offset+page.records.length:null)||(!page.records.length&&offset<count))throw Error('Некорректная страница памяти');
 return page;
}
export function mountRemoteMemoryPages(host,scope,read,render,{current=()=>true}={}){
 const doc=host.ownerDocument,body=doc.createElement('div'),more=doc.createElement('button'),status=doc.createElement('p');
 body.className='memory-page';more.type='button';status.className='panel-note';status.setAttribute('aria-live','polite');host.append(body,status,more);
 let offset=0,busy=false;
 const update=()=>{status.textContent='Показано '+offset+' из '+scope.count;more.hidden=offset>=scope.count;more.textContent='Показать ещё '+Math.min(40,scope.count-offset)};
 const next=async()=>{if(busy||offset>=scope.count||!current())return;busy=true;more.disabled=true;
  try{const page=validateMemoryPage(await read(offset),{...scope,offset});if(!current())return;const batch=doc.createDocumentFragment();for(const row of page.records)render(row,batch);if(!current())return;body.append(batch);offset+=page.records.length;update()}
  catch(e){if(current()){status.textContent='Страница не загружена: '+e.message;more.textContent='Повторить загрузку'}}
  finally{busy=false;more.disabled=false}
 };
 more.onclick=next;update();whenMemoryOpen(host,next);
}

// Only an explicitly saved consent setting can authorize nonmodal paid requests.
export function backgroundChronicleAllowed(settings){return settings?.askBeforeGeneration===false&&settings?.autoGenerate!==false&&settings?.autoPrepare===true}

// A persisted checkpoint is manually actionable even after a zero-output
// failure. Never replay paid work automatically or apply incomplete output.
export function memoryCheckpointAction(job,{busy=false,blocked=false}={}){
 if(!job||busy||blocked||job.orphan)return null;
 const epoch=job.kind==='epoch',text=typeof job.text==='string'&&!!job.text.trim();
 const complete=job.edited!==true&&job.status==='ready'&&text&&['stop','STOP','end_turn','stop_sequence','done'].includes(job.finish);
 if(complete)return {control:'commit',label:epoch?'✦ Сохранить эпоху':'✦ Применить том'};
 if(!['ready','interrupted'].includes(job.status))return null;
 return {control:'resume',label:epoch?(text?'✦ Продолжить сжатие эпохи':'✦ Повторить генерацию эпохи'):(text?'✦ Продолжить сжатие тома':'✦ Повторить генерацию тома')};
}

// Sort the complete quarantine before pagination. Audit time is only a tie-breaker.
export function sortQuarantineNewest(records){
 const message=c=>Number.isSafeInteger(c?.message)&&c.message>0?c.message:0;
 const timestamp=c=>Date.parse(c?.createdAt)||Date.parse(c?.audit?.at)||0;
 return [...records].sort((a,b)=>message(b)-message(a)||timestamp(b)-timestamp(a));
}


// Preserve the local review surface across a saved-revision repaint. Stable
// record IDs are scoped to their list; changing a label/count is not navigation.
function memoryViewPath(host,d){
 const parts=[];
 for(let node=d;node&&host.contains(node);node=node.parentElement?.closest('details')){
  const summary=node.querySelector(':scope > summary');
  parts.unshift(node.dataset.memoryViewKey||summary?.textContent||'');
 }
 return JSON.stringify(parts);
}
const memoryViewDetails=host=>[...host.querySelectorAll('details')].filter(d=>!d.closest('.memory-live'));
function memoryScroller(host){return host.closest('#panel-content')??host.closest('.arcana-inner')??host.closest('dialog')}
function visibleSummary(d){
 const summary=d.querySelector(':scope > summary');if(!summary||!summary.getClientRects().length)return null;
 for(let p=d.parentElement?.closest('details');p;p=p.parentElement?.closest('details'))if(!p.open)return null;
 return summary;
}
export function captureMemoryView(host,scroller=memoryScroller(host)){
 const details=memoryViewDetails(host),state=new Map();
 for(const d of details){const key=memoryViewPath(host,d);state.set(key,{open:d.open,count:localMemoryPages.get(d)?.count()??0})}
 const view={state,scroller,top:scroller?.scrollTop??0,anchor:null,fallback:[]};
 if(!scroller||!details.length)return view;
 const viewport=scroller.getBoundingClientRect(),visible=[];
 for(const d of details){
  const summary=visibleSummary(d);if(!summary)continue;
  const rect=summary.getBoundingClientRect(),card=d.getBoundingClientRect();
  if(card.bottom<=viewport.top||rect.top>=viewport.bottom)continue;
  visible.push({d,key:memoryViewPath(host,d),offset:rect.top-viewport.top,record:d.dataset.memoryViewKey?.startsWith('record:')});
 }
 // Prefer the record intersecting the viewport top, then the nearest record.
 const records=visible.filter(x=>x.record),choices=records.length?records:visible;
 choices.sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset));
 const anchor=choices[0];if(!anchor)return view;
 view.anchor={key:anchor.key,offset:anchor.offset};
 if(anchor.record){
  const siblings=details.filter(d=>d.parentElement===anchor.d.parentElement&&d.dataset.memoryViewKey?.startsWith('record:'));
  const index=siblings.indexOf(anchor.d);
  view.fallback=[...siblings.slice(index+1),...siblings.slice(0,index).reverse()].map(d=>memoryViewPath(host,d));
 }
 return view;
}
export function restoreMemoryView(host,view){
 if(!view?.state?.size)return;
 const visited=new Set(),byKey=new Map();
 // Reopen and materialize before restoring scroll. Lazy pages can create new
 // nested details synchronously; keep visiting until the saved tree is rebuilt.
 for(;;){
  const batch=memoryViewDetails(host).filter(d=>!visited.has(d));if(!batch.length)break;
  for(const d of batch){
   visited.add(d);const key=memoryViewPath(host,d);byKey.set(key,d);const saved=view.state.get(key);if(!saved)continue;
   d.open=saved.open;
   if(saved.open)d.dispatchEvent(new Event('toggle'));
   if(saved.count)localMemoryPages.get(d)?.ensure(saved.count);
  }
 }
 const scroller=view.scroller;if(!scroller?.isConnected)return;
 let summary=view.anchor&&visibleSummary(byKey.get(view.anchor.key)??{querySelector:()=>null});
 let offset=view.anchor?.offset??0;
 if(!summary&&view.anchor){for(const key of view.fallback){const d=byKey.get(key);if(d&&(summary=visibleSummary(d))){offset=Math.max(0,offset);break}}}
 if(summary)scroller.scrollTop+=summary.getBoundingClientRect().top-scroller.getBoundingClientRect().top-offset;
 else scroller.scrollTop=view.top;
}
