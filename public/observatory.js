import {previewSwipeMagic} from './narrative-magic.js';
import {mountPayloadComparison} from './payload-comparison.js';
import {panelPaint} from './loading.js';
import {reasoningBudgetNote} from './reasoning-capabilities.js';
import {selectedConnection} from './connections.js';
import {contextSavings,contextLayerTotals} from './context-meter-core.js';
// Local diagnostics, no background polling or inference.
const $=id=>document.getElementById(id);
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('ru-RU'):'—';
const fields={prompt_tokens:'Вход',completion_tokens:'Выход (по API)',total_tokens:'Всего',cached_tokens:'Кеш',cache_creation_tokens:'Создание кеша',reasoning_tokens:'Reasoning',tool_input_tokens:'Tool input'};
async function get(path,story){const r=await fetch('/api/observatory'+path+'?story='+encodeURIComponent(story??''),{headers:{'X-Starlight-Import':'1'}});if(!r.ok)throw Error('Observatory · HTTP '+r.status);return r.json()}
function line(host,key,value){const row=el('div','obs-line');row.append(el('span','',key),el('span','',value));host.append(row)}
function download(data){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=u;a.download='starlight-observatory.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
let current=null,epoch=0,local=null,last=null,lastConfirmed=null,orbitRequest=0,orbitState='';
function paintCounter(){
 const snapshot=local??last,b=snapshot?.budget,caption=$('context-counter'),rail=$('obs-rail-value'),meter=$('obs-rail-meter'),desc=$('obs-rail-detail');
 if(!caption)return;caption.hidden=!current;
 const label=local?(local.blocked?'Локальный расчёт · запрос заблокирован':'Текущий локальный расчёт'):last?'Последний запрос':'Нет снимка';
 const ratio=b?.context?100*b.estimated/b.context:0,saved=contextSavings(snapshot?.savings);
 if(current){
  const heading=el('span','orbit-context-line'),usage=el('span','orbit-context-value',b?'≈ '+fmt(b.estimated)+' / '+fmt(b.context):'— / —');
  heading.append(el('span','','Контекст'),usage);
  const track=el('span','orbit-context-track'),fill=el('span','orbit-context-fill');fill.style.width=Math.max(0,Math.min(100,ratio))+'%';track.append(fill);
  const savings=el('span','orbit-context-line');savings.append(el('span','','Экономия'),el('span','orbit-context-saved',saved===null?'—':saved<0?'−'+fmt(-saved)+' t':'≈ '+fmt(saved)+' t'));
  const tok=local?.tokenization,extra=[];
  const n=last?.usage?.cached_tokens,known=Number.isSafeInteger(n)&&n>=0;
  const cacheRow=el('span','orbit-context-line');cacheRow.append(el('span','','Кеш · прошлый запрос'),el('span','orbit-context-saved',known?fmt(n)+' t':'Нет данных'));extra.push(cacheRow);
  if(!known&&lastConfirmed){const old=el('span','orbit-context-line');old.append(el('span','','Последний подтверждённый кеш'),el('span','orbit-context-value',fmt(lastConfirmed.usage.cached_tokens)+' t · '+new Date(lastConfirmed.startedAt).toLocaleTimeString()));extra.push(old)}

  if(tok?.status==='local-text'){
   heading.firstChild.textContent='Контекст';
   for(const [name,n] of [['Пресет / лор',tok.layers.instructions],['История',tok.layers.history],['Память',tok.layers.memory],['Черновик',tok.layers.draft]]){
    const row=el('span','orbit-context-line');row.append(el('span','',name),el('span','orbit-context-value',(tok.approximate?'≈ ':'')+fmt(n)+' t'));extra.push(row)
   }
   const overhead=b?.tokenizerStatus==='local'?b.estimated-tok.textTokens:null;
   if(Number.isFinite(overhead)&&overhead>=0){const row=el('span','orbit-context-line');row.append(el('span','','Служебная оценка'),el('span','orbit-context-value',fmt(overhead)+' t'));extra.push(row)}
   if(b){for(const [name,n] of [['Резерв ответа',b.output],...(b.safety?[['Запас',b.safety]]:[]),['Свободно',Math.max(0,b.available-b.estimated)]]){const row=el('span','orbit-context-line');row.append(el('span','',name),el('span','orbit-context-value',fmt(n)+' t'));extra.push(row)}}extra.push(el('span','orbit-context-state',tok.engine+' · локальная оценка'));
  }else{
   const totals=contextLayerTotals(b?.layers);if(totals){for(const [name,n] of [['Пресет / лор',totals.instructions],['История',totals.history],['Память',totals.memory],['Черновик',totals.draft]]){const row=el('span','orbit-context-line');row.append(el('span','',name),el('span','orbit-context-value','≈ '+fmt(n)+' t'));extra.push(row)}}
   if(tok)extra.push(el('span','orbit-context-state',tok.status==='unsupported'?'Модель не поддерживается локальным пакетом':'Токенизатор недоступен · npm run tokenizer:install'));
  }
  if(b?.memoryPressure){const p=b.memoryPressure,row=el('span','orbit-context-line');row.append(el('span','','Память · доступно'),el('span','orbit-context-value',fmt(p.target)+' / '+fmt(p.configured)+' t'));extra.push(row);if(p.overflow)extra.push(el('span','orbit-context-state','Защищённая память не помещается · '+fmt(p.overflow)+' t'))}
  const state=el('span','orbit-context-state',orbitState||(b?.tokenizerStatus==='fallback'?'Запасной UTF-8 расчёт':label));
  const count=el('span','orbit-context-line');count.append(el('span','','Сообщений'),el('span','orbit-context-value',Number.isSafeInteger(current.messages)&&current.messages>=0?fmt(current.messages):'—'));count.title='Все сохранённые сообщения текущей ветки, включая архивированные; альтернативные свайпы не считаются отдельными сообщениями';
  caption.replaceChildren(count,heading,track,savings,...extra,state);
  caption.title=label+' · вход без резерва ответа · экономия рекапов, prompt regex и подтверждённого архива; не provider cache. Нажми для деталей.';
 }
 if(!current||!b){rail.textContent='— / —';meter.style.width='0%';desc.textContent=current?'Нет снимка · нажми ◉':'История не открыта';return}
 rail.textContent='≈'+fmt(b.estimated)+' / '+fmt(b.context);meter.style.width=Math.max(0,Math.min(100,ratio))+'%';desc.textContent=label+' · резерв '+fmt(b.output)+(last?' · '+last.cache:'');
}
export async function observeStory(story,force=false){
 const same=current?.id===story?.id&&current?.revision===story?.revision;
 if(same&&!force)return;current=story;local=null;last=null;lastConfirmed=null;orbitState='';orbitRequest++;const n=++epoch;paintCounter();
 if(!story)return;
 try{const data=await get('',story.id);if(n!==epoch)return;last=data.rows?.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode))??null;lastConfirmed=data.rows?.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode)&&Number.isSafeInteger(r.usage?.cached_tokens)&&r.usage.cached_tokens>=0)??null;paintCounter()}catch{}
}
export function observePreview(v){
 if(!current||v.versions?.story!==current.id||v.versions?.revision!==current.revision)return;
 local={budget:v.budget,savings:v.savings,tokenization:v.tokenization??null,blocked:v.blocked===true,revision:current.revision};orbitState='';paintCounter();
}
// Calculate only on opening Orbit, not on every keystroke or scroll.
 // Compiler preview is local and never sends a provider request.
export async function refreshOrbitContext(){
 if(!current)return;
 const story=current,n=epoch,ticket=++orbitRequest,model=selectedConnection(story.id)?.model??null;
 if($('narrative-draft')?.disabled){orbitState='Расчёт после завершения операции';paintCounter();return}
 orbitState='Локальный расчёт…';paintCounter();
 try{
  const response=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:story.id,revision:story.revision,draft:$('narrative-draft')?.value??'',localTokenizer:true,tokenizerModel:model,promptPostProcessing:selectedConnection(story.id)?.promptPostProcessing??'none'})});
  const v=await response.json();if(n!==epoch||ticket!==orbitRequest||model!==(selectedConnection(story.id)?.model??null))return;
  if(!response.ok||v.versions?.story!==story.id||v.versions?.revision!==story.revision)throw Error(v.error||'Снимок недоступен');
  observePreview(v);
 }catch{if(n===epoch&&ticket===orbitRequest){local=null;orbitState=last?'Последний запрос · расчёт недоступен':'Расчёт недоступен';paintCounter()}}
}
function budgetCard(host,b,s,title){
 const card=el('section','panel-card');card.append(el('h3','',title));
 if(!b){card.append(el('p','panel-note','Нет снимка запроса.'));host.append(card);return}
 line(card,'Контекст (оценка)','≈ '+fmt(b.estimated)+' / '+fmt(b.context));line(card,'Резерв ответа',fmt(b.output));if(b.safety)line(card,'Запас токенизации',fmt(b.safety));line(card,'Метод подсчёта',b.method??'—');line(card,'Доступно для входа',fmt(b.available));line(card,'История · вошло / исключено',fmt(b.kept)+' / '+fmt(b.dropped));
 if(b.layers){for(const [k,label] of Object.entries({archive:'Chronicle · архив',verified:'Genesis / Anima · подтверждённая память',summary:'Summary · отдельный блок',worldPulse:'World Pulse · состояние мира',recall:'Deep Archive · дополнительный поиск',history:'Обычная история',fallback:'Восстановленные оригиналы',draft:'Текущий ввод',other:'Пресет, лор и прочее'}))line(card,label,'≈ '+fmt(b.layers[k]));if(b.summaryDelivery==='macro')line(card,'Summary','Внутри блока пресета · учтено в прочем');if(b.summaryDelivery==='not-injected')line(card,'Summary','Не включён в запрос · None без макроса')}if(b.chronicleReserve){line(card,'Chronicle · резерв истории',b.chronicleReserve.percent+'% · ≈ '+fmt(b.chronicleReserve.target));line(card,'Защищённая история / доступно','≈ '+fmt(b.chronicleReserve.required)+' / '+fmt(b.chronicleReserve.available))}
 if(b.memoryPressure){const p=b.memoryPressure;line(card,'Living Memory · доступно / настроено',fmt(p.target)+' / '+fmt(p.configured));if(p.overflow)line(card,'Защищённая память · превышение',fmt(p.overflow));}
 if(s?.summary)line(card,'Summary · память (оценка)','≈ '+fmt(s.summary.tokens)+' · '+s.summary.position);
 if(s?.archive){line(card,'Chronicle / Palimpest · замещено',fmt(s.archive.covered));line(card,'Архив · экономия (оценка)',s.archive.estimated==null?'Не подтверждена':'≈ '+fmt(s.archive.estimated));line(card,'Архив · токены памяти','≈ '+fmt(s.archive.tokens));line(card,'Архив · пропущено томов',fmt(s.archive.skipped));if(s.archive.integrity){const i=s.archive.integrity;line(card,'Восстановленные исходники',fmt(i.fallbackIncluded)+' / '+fmt(i.fallbackRequired));if(i.fallbackMissing)line(card,'⚠ Не поместились в контекст',fmt(i.fallbackMissing));for(const issue of i.archiveIssues??[])card.append(el('p','panel-note',issue.volume.slice(0,12)+' · '+issue.reason+' · '+issue.surviving+' доступно / '+issue.missing+' удалено или исключено'));}for(const note of s.archive.notes??[])card.append(el('p','panel-note',note))}
 if(s){line(card,'Рекапы · вся история','≈ '+fmt(s.whole.recap));line(card,'Рекапы · вошедшие','≈ '+fmt(s.allocated.recap));line(card,'Prompt Regex · вся история','≈ '+fmt(s.whole.regex));line(card,'Prompt Regex · вошедшие','≈ '+fmt(s.allocated.regex));line(card,'Без рекапа · сохранён оригинал',fmt(s.missingRecaps));}
 card.append(el('p','panel-note','Положительное число — экономия, отрицательное — увеличение. Экономия уже учтена в оценке; не вычитается повторно.'));
 host.append(card);
}
function tokenizerAudit(host,t,last){
 if(t?.status!=='local-text')return;
 const card=el('section','panel-card');card.append(el('h3','','✧ Токены · состав запроса'));
 line(card,'Текст всех блоков',fmt(t.textTokens));line(card,'Токенизатор',t.engine);line(card,'Активная модель',t.model??'—');
 if(last){line(card,last.protocol==='anthropic'?'Некешированный вход последнего запроса (API)':'Вход последнего запроса (API)',fmt(last.usage?.prompt_tokens));line(card,'Модель / дата последнего запроса',last.model+' · '+new Date(last.startedAt).toLocaleString());card.append(el('p','panel-note','Это предыдущий запрос, а не точное измерение текущего снимка. Кеш, служебная упаковка и изменение истории могут влиять на сравнение.'))}
 const rows=t.blocks??[],details=el('details','panel-card');details.append(el('summary','','Блоки по размеру · '+rows.length));details.open=true;
 for(const b of [...rows].sort((a,b)=>b.tokens-a.tokens||a.index-b.index)){
  line(details,'#'+(b.index+1)+' · '+(b.label||b.source)+' · '+(b.role??''),fmt(b.tokens));
  if(b.duplicateOf!==null&&b.duplicateOf!==undefined)details.append(el('p','panel-note','Повторяет текст блока #'+(b.duplicateOf+1)+'; может быть намеренным.'));
  if(b.containsLastHistory)details.append(el('p','panel-note','Содержит полный текст последнего сообщения истории. Проверь макрос lastmessage или повторное включение.'));
 }
 card.append(details);host.append(card);
}
function completionDiagnostic(row){
 const p=row.shape?.parameters??{};
 const limits={};for(const k of ['max_tokens','max_completion_tokens','maxOutputTokens'])if(typeof p[k]==='number')limits[k]=p[k];
 return {model:row.model,protocol:row.protocol,mode:row.mode,startedAt:row.startedAt,status:row.status,finish:row.finish??null,explicitFinish:row.integrity?.transport?.explicitFinish??null,endSignal:row.integrity?.transport?.endSignal??null,stopFields:row.shape?.stopFields??null,legacyStopCount:p.stopSequenceCount??null,outputLimits:limits,reasoningEffort:p.reasoning_effort??p.thinkingLevel??null,promptTokens:row.usage?.prompt_tokens??null,completionTokens:row.usage?.completion_tokens??null,reasoningTokens:row.usage?.reasoning_tokens??null,providerOutcome:row.providerOutcome??null,providerDiagnostic:row.providerDiagnostic??null};
}
function stopDescription(d){
 if(d.stopFields===null)return d.legacyStopCount===null?'Не записано (старый журнал)':'Gemini · '+d.legacyStopCount+' (старый журнал)';
 const entries=Object.entries(d.stopFields);if(!entries.length)return 'Не переданы';
 return entries.map(([k,v])=>k+' · '+({present:'заданы',empty:'пусто',null:'null',invalid:'некорректный тип'}[v.state]??'неизвестно')+(v.count==null?'':' ('+v.count+')')).join(' · ');
}
function completionCard(host,row,title='✧ Generation Finish'){
 const card=el('section','panel-card obs-completion');card.append(el('h3','',title));
 const d=completionDiagnostic(row);
 line(card,'Модель / протокол',d.model+' / '+d.protocol);line(card,'Запрос',new Date(d.startedAt).toLocaleString()+' · '+d.mode);line(card,'Finish Reason',d.finish??'Не записано');line(card,'Stop Sequences',stopDescription(d));line(card,'Max Output (HTTP)',Object.entries(d.outputLimits).map(([k,v])=>k+': '+fmt(v)).join(' · ')||'Не записано');line(card,'Completion Tokens',fmt(d.completionTokens));line(card,'Reasoning Tokens',fmt(d.reasoningTokens));line(card,'Reasoning Effort',d.reasoningEffort??'Не записано');line(card,'Явный finish_reason',d.explicitFinish==null?'Не записано':d.explicitFinish?'Да':'Нет');line(card,'Конец потока',d.endSignal??'Не записано');
 if(d.providerDiagnostic){const p=d.providerDiagnostic;line(card,'Результат','Пустой основной ответ');line(card,'Символы основного текста',fmt(p.textChars));line(card,'Символы reasoning',fmt(p.reasoningChars));line(card,'Символы альтернативных text',fmt(p.alternateTextChars));line(card,'Нестроковые content',fmt(p.nonStringContent));line(card,'Байты ответа',fmt(p.receivedBytes));}
 const note=el('p','panel-note','Фактический запрос · только технические поля. Stop Sequences: без самих строк. stop не доказывает причину остановки у провайдера.');const status=el('p','panel-note');status.setAttribute('role','status');const bar=el('div','obs-bar');bar.append(button('Копировать диагностику',async()=>{try{await navigator.clipboard.writeText(JSON.stringify(d,null,2));status.textContent='Скопировано'}catch{status.textContent='Не удалось скопировать; используй экспорт'}}),button('JSON ↓',()=>download(d)));card.append(note,bar,status);host.append(card);
}
function rowCard(row,host){
 const d=el('details','panel-card obs-request');d.append(el('summary','',row.model+' · '+row.cache+' · '+row.status+' · '+new Date(row.startedAt).toLocaleString()));
 line(d,'Протокол / режим',row.protocol+' / '+row.mode);if(row.transport==='silly-custom-wire')line(d,'Точка перехвата','SillyTavern Original Router · исходящее HTTP-тело');if(row.promptPostProcessing)line(d,'Prompt Post-Processing',row.promptPostProcessing);if(row.protocol==='gemini'){const settings=row.shape?.safetySettings;line(d,'Gemini safetySettings',settings?.length?settings.map(s=>s.category.replace('HARM_CATEGORY_','')+': '+s.threshold).join(' · '):'Не записано');}line(d,'Завершение (API)',row.finish??'Не записано');if(row.providerOutcome)line(d,'Результат провайдера',({structured_refusal:'Структурированный отказ',provider_block:'Блокировка провайдера',empty_response:'Пустой ответ'})[row.providerOutcome]??'Не записано');line(d,'Размер payload',fmt(row.payloadBytes)+' B');line(d,'Время',fmt(row.durationMs)+' ms');line(d,'Изображения',fmt(row.mediaCount));
 if(row.integrity){const i=row.integrity,t=i.transport;const tagNames={header:'header',ruOpen:'<ru>',ruClose:'</ru>',poseOpen:'pose +',poseClose:'pose −',recapOpen:'<en>',recapClose:'</en>',detailsClose:'</details>'};const tags=s=>s?Object.keys(tagNames).filter(k=>s[k]).map(k=>tagNames[k]).join(' · ')||'нет':'не записано';
  d.append(el('h4','','✧ Response Integrity'));
  line(d,'Ответ Gateway'+(i.fragment?' (фрагмент Continue)':''),fmt(i.provider?.chars)+' зн.');line(d,'Метки Gateway',tags(i.provider));line(d,'Метки сохранённого сообщения',tags(i.stored));line(d,'После regex',i.regexChanged==null?'не записано':i.regexChanged?'текст изменён':'без изменений');line(d,'Порции текста',fmt(i.emittedChunks));line(d,'Первая / последняя порция',fmt(i.firstDeltaMs)+' / '+fmt(i.lastDeltaMs)+' ms');line(d,'Передано = ответ Gateway',i.emittedMatchesResult==null?'не проверялось':i.emittedMatchesResult?'да':'нет');line(d,'Сохранение',fmt(i.saveMs)+' ms');
  if(t){line(d,'Байты тела ответа',fmt(t.receivedBytes));line(d,'События протокола',fmt(t.events));line(d,'HTTP / finish / конец чтения',fmt(t.httpMs)+' / '+fmt(t.finishMs)+' / '+fmt(t.endMs)+' ms');line(d,'Конец потока',t.endSignal??'не записано');line(d,'Явный finish_reason',t.explicitFinish?'да':'нет');if(t.nonStringContent)line(d,'Нестроковые content',fmt(t.nonStringContent));line(d,'Последние байты / событие',fmt(t.lastByteMs)+' / '+fmt(t.lastEventMs)+' ms');line(d,'Reasoning: события / символы',fmt(t.reasoningEvents)+' / '+fmt(t.reasoningChars));line(d,'Последнее reasoning',fmt(t.lastReasoningMs)+' ms');line(d,'Дополнительные поля text: события / символы',fmt(t.alternateTextEvents)+' / '+fmt(t.alternateTextChars));line(d,'Usage / прочие события',fmt(t.usageEvents)+' / '+fmt(t.emptyEvents));}
  d.append(el('p','panel-note','Метки — наблюдение, не проверка всех требований пресета. Нет новых запросов; текст и ключи в этой диагностике не сохраняются. В Original Router метрики тела относятся к ответу локального маршрутизатора.'));
 }
 line(d,'Stop Sequences',stopDescription(completionDiagnostic(row)));
 for(const [k,v] of Object.entries(fields))line(d,row.protocol==='anthropic'&&k==='prompt_tokens'?'Вход без кеша (API)':v,fmt(row.usage?.[k]));
 if(row.protocol==='anthropic'){const parts=[row.usage?.prompt_tokens,row.usage?.cached_tokens,row.usage?.cache_creation_tokens];const sum=parts.every(n=>Number.isSafeInteger(n)&&n>=0)?parts.reduce((a,b)=>a+b,0):null;line(d,'Полный вход (расчёт)',fmt(Number.isSafeInteger(sum)?sum:null));}
 if(row.protocol==='gemini'&&Number.isSafeInteger(row.usage?.completion_tokens))line(d,'Видимый ответ (candidates)',fmt(row.usage.completion_tokens));
 if(row.protocol==='openai'&&Number.isSafeInteger(row.usage?.reasoning_tokens)&&row.usage.completion_tokens>=row.usage.reasoning_tokens)line(d,'Выход без reasoning (расчёт)',fmt(row.usage.completion_tokens-row.usage.reasoning_tokens));
 const warning=reasoningBudgetNote(row.model,row.shape?.parameters?.reasoning_effort??row.shape?.parameters?.thinkingLevel,row.budget?.output);if(warning)d.append(el('p','panel-note',warning));
 line(d,'Серия кеша',row.cacheFamily??'Старый журнал · без разделения');
 line(d,'Совпавший префикс',row.prefix?.matched==null?'Нет предыдущего сравнения':fmt(row.prefix.matched)+' / '+fmt(row.prefix.currentUnits)+' блоков');
 line(d,'Байты префикса',fmt(row.prefix?.bytes));
 d.append(el('p','panel-note','Префикс — совпадение сериализованных блоков, не доказательство кеширования. HIT/MISS только по явному usage.'));
 host.append(d);
}
function proxyIntelligence(host,row,story){
 const card=el('section','panel-card');card.append(el('h3','','✧ Astral Cache · Proxy Intelligence'));
 const p=row?.proxyCache??{};
 line(card,'Прочитано из кеша · HTTP',fmt(p.readTokens));
 line(card,'Записано в кеш · HTTP',fmt(p.writeTokens));
 line(card,'Стоимость · HTTP',typeof p.costUsd==='number'?'
 const card=el('section','panel-card');card.append(el('h3','','✧ Astral Cache · Inspector'));
 const u=row.usage??{},d=row.cacheDetail;
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 const total=row.protocol==='anthropic'?[u.prompt_tokens,u.cached_tokens,u.cache_creation_tokens].every(valid)?u.prompt_tokens+u.cached_tokens+u.cache_creation_tokens:null:u.prompt_tokens;
 line(card,'Кеш провайдера',valid(u.cached_tokens)?fmt(u.cached_tokens)+' t':'—');
 line(card,'Доля кеша прошлого запроса',valid(total)&&total>0&&valid(u.cached_tokens)?fmt(Math.round(1000*u.cached_tokens/total)/10)+'%':'—');
 line(card,'Запрос · время / ID',new Date(row.startedAt).toLocaleString()+' · '+row.id);
 if(row.protocol==='gemini')line(card,'Явный cachedContent',row.explicitCache==null?'—':row.explicitCache?'Присутствует':'Отсутствует в запросе Starlight');
 const a=row.cacheUsageAudit;
 if(a){
  line(card,'UsageMetadata · событий',fmt(a.events));
  line(card,'Событий с cachedContentTokenCount',fmt(a.cacheEvents));
  line(card,'Первое / последнее значение кеша',fmt(a.first)+' / '+fmt(a.last));
  line(card,'Изменений значения в потоке',fmt(a.changes));
  line(card,'Последний usage содержит кеш',a.lastEventHasCache?'Да':'Нет');
  if(row.protocol==='openai'){
   line(card,'prompt_tokens_details.cached_tokens',fmt(a.nested));
   line(card,'usage.cached_tokens',fmt(a.flat));
   line(card,'usageMetadata.cachedContentTokenCount',fmt(a.gemini));
   line(card,'Расхождения двух OpenAI полей',fmt(a.conflicts));
  }
 }
 const p=row.cachePrecision;
 if(p?.status==='local-text'){
  line(card,'Совпавшие целые блоки · текст','≈ '+fmt(p.tokens)+' t');
  line(card,'Токенизатор',p.engine??'Локальный');
  if(valid(p.systemTokens))line(card,'Системные блоки · текст','≈ '+fmt(p.systemTokens)+' t');
  if(valid(u.cached_tokens))line(card,'Разница оценки и кеша',fmt(p.tokens-u.cached_tokens)+' t');
  card.append(el('p','panel-note','Только текст совпавших целых блоков; без частичного блока, служебной упаковки и серверной токенизации. Разница не доказывает потерю кеша.'));
 }else if(d)line(card,'Токенизация префикса','Недоступна / нет завершённого расчёта');
 if(!d){card.append(el('p','panel-note','Нужны два запроса одной серии в текущей сессии сервера.'));host.append(card);return}
 line(card,'Совпавший префикс · минимум',fmt(d.matchedBytePercent)+'% байтов');
 line(card,'Совпавшие блоки',fmt(row.prefix?.matched)+' / '+fmt(row.prefix?.currentUnits));
 line(card,'Первое изменение',d.change==='changed'?'Блок №'+d.firstChangedUnit+' · '+d.previousRole+' → '+d.currentRole:d.change==='appended'?'Добавлен новый хвост':d.change==='removed'?'Удалён хвост':'Блоки совпадают');
 line(card,'Совпадение внутри изменённого блока',fmt(d.partialUnitBytesLowerBound)+' B');
 if(d.origin){
  const describe=items=>items?.length?items.map(x=>x.sources.map(s=>s.startsWith('history:')?'История · индекс '+s.slice(8):s).join(' + ')+(x.depth==null?'':' · глубина '+x.depth)+(x.regexChanged?' · Prompt Regex изменил текст':'')+(x.recapChanged?' · рекап заменил текст':'')).join('; '):'—';
  line(card,'Источники раньше',describe(d.origin.previous));
  line(card,'Источники сейчас',describe(d.origin.current));
  line(card,'Изменённые / новые',describe(d.origin.changed));
  line(card,'Прежние / исчезнувшие',describe(d.origin.removed));
  card.append(el('p','panel-note',d.origin.coverage==='unmapped'?'Источник не подтверждён по фактическому тексту.':'Частичная привязка по уникальному совпадению текста в блоке; индексы истории — индексы компилятора с нуля. Флаги преобразования не доказывают причину изменения между запросами.'));
 }
 card.append(el('p','panel-note','Локальная нижняя граница по сериализованным блокам, не токены и не гарантия кеша. Причина изменения и маршрутизация прокси пока неизвестны.'));
 host.append(card);
}
function cacheTimeline(host,rows){
 const card=el('details','panel-card');card.append(el('summary','','✧ Astral Cache · Timeline'));
 const rp=rows.filter(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));
 for(const r of rp.slice(0,30)){
  const n=r.usage?.cached_tokens,known=Number.isSafeInteger(n)&&n>=0;
  line(card,new Date(r.startedAt).toLocaleTimeString()+' · '+r.model,known?fmt(n)+' t':'Нет данных');
 }
 card.append(el('p','panel-note','Последние 30 повествовательных запросов; разные модели и маршруты не образуют одну серию кеша.'));
 host.append(card);
}
function compareValues(a,b,host){
 host.replaceChildren();let differences=0;
 for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
  const x=Object.hasOwn(a,key)?a[key]:'не записано',y=Object.hasOwn(b,key)?b[key]:'не записано',same=JSON.stringify(x)===JSON.stringify(y);
  if(!same)differences++;
  const row=el('div','obs-compare-row'+(same?'':' obs-difference'));row.append(el('span','',key),el('span','',String(x)),el('span','',String(y)));host.append(row);
 }
 host.prepend(el('p','panel-note','Различий: '+differences+' · «не записано» не означает ноль.'));
}
function requestValues(row){
 const shape=row.shape,result={Модель:row.model,Протокол:row.protocol,Режим:row.mode,Результат:row.status,'Контекст (лимит)':row.budget?.context??'не записано','Вход (оценка)':row.budget?.estimated??'не записано','Резерв ответа':row.budget?.output??'не записано','Байты запроса':row.payloadBytes,'Изображения':row.mediaCount};if(row.promptPostProcessing)result['Prompt Post-Processing']=row.promptPostProcessing;
 if(shape){result['Stop Sequences']=stopDescription(completionDiagnostic(row));if(shape.safetySettings)result.safetySettings=shape.safetySettings.map(s=>s.category+': '+s.threshold).join(' · ');Object.assign(result,shape.parameters,{'Первая роль':shape.first??'нет','Последняя роль':shape.last??'нет','Пустые сообщения':shape.empty,'Соседние одинаковые роли':shape.adjacentSameRole,'Отдельный system':shape.systemInstruction});for(const [k,v] of Object.entries(shape.roles))result['Роль '+k]=v}
 return result;
}
function currentValues(s,common){
 const p=selectedConnection(s.id),settings={...(s.spectrum??{}),...(!s.assistant?common??{}:{})};
 const v={Модель:p?.model??'ручной режим',Профиль:p?.name??'нет',Протокол:p?.selection?.protocol??'авто / ручной',Пресет:s.assistant?'Assistant':settings.preset??'встроенный',Контекст:settings.context??100000,'Резерв ответа':settings.output??4096,Сообщений:s.messages,Streaming:p?.stream!==false,Usage:p?.usage===true,Media:p?.media===true,'Prompt Post-Processing':p?.promptPostProcessing??'none'};
 for(const k of ['temperature','top_p','frequency_penalty','presence_penalty','reasoning'])v[k]=p?.[k]|| (p?.[k]===0?0:k==='reasoning'?'Auto · Provider Default':'не отправляется');
 return v;
}
async function mountComparison(host,story){
 const card=el('section','panel-card obs-comparison');card.append(el('h3','','✧ Request Comparison'),el('p','panel-note','Старые записи не содержат сэмплеров; текущие настройки можно сопоставить отдельно.'));host.append(card);
 const status=el('p','panel-note'),selectors=el('div','obs-compare-selects'),results=el('div','obs-compare-results');card.append(status,selectors,results);
 try{
  const data=await get('',null);if(!card.isConnected)return;
  const rows=data.rows.filter(r=>['send','regenerate','continue','opening'].includes(r.mode));if(!rows.length){status.textContent='Нет записей RP-запросов.';return}
  const stories=new Map();const ids=[...new Set(rows.map(r=>r.story).concat(story?.id??[]))].filter(id=>/^[a-f0-9]{32}$/.test(id));
  // Retrieve only summaries of the recent distinct stories, not source messages.
  for(let i=0;i<ids.length;i+=8){if(!card.isConnected)return;await Promise.all(ids.slice(i,i+8).map(async id=>{try{const r=await fetch('/api/stories/'+id);if(r.ok)stories.set(id,await r.json())}catch{}}))}
  if(!card.isConnected)return;
  const pick=(label)=>{const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const row of rows){const o=el('option','',(stories.get(row.story)?.title??row.story.slice(0,8))+' · '+row.status+' · '+row.mode+' · '+new Date(row.startedAt).toLocaleTimeString());o.value=row.id;s.append(o)}l.append(s);selectors.append(l);return s};
  const a=pick('Запрос A'),b=pick('Запрос B'),failed=rows.find(r=>r.story===story?.id&&r.status==='error')??rows.find(r=>r.status==='error')??rows[0],good=rows.find(r=>r.status==='saved'&&r.mode===failed.mode&&r.story!==failed.story)??rows.find(r=>r.status==='saved'&&r.story!==failed.story)??rows.find(r=>r.status==='saved')??rows[1]??rows[0];a.value=good.id;b.value=failed.id;
  const chosen=()=>[rows.find(r=>r.id===a.value),rows.find(r=>r.id===b.value)];
  let exportData=null;
  function paint(x,y,kind){compareValues(x,y,results);exportData={kind,A:x,B:y};status.textContent=kind==='actual'?'Фактические запросы · отсутствующие поля старого журнала не восстанавливаются.':'Текущие настройки · не доказательство содержания предыдущего запроса.'}
  const actual=()=>{const [x,y]=chosen();paint(requestValues(x),requestValues(y),'actual')};
  const now=async()=>{try{const [x,y]=chosen();const res=await fetch('/api/spectrum/shared');if(!res.ok)throw Error('Общие настройки недоступны');const common=(await res.json()).settings;if(!stories.has(x.story)||!stories.has(y.story))throw Error('История недоступна');paint(currentValues(stories.get(x.story),common),currentValues(stories.get(y.story),common),'current')}catch(e){status.textContent=e.message}};
  a.onchange=b.onchange=actual;const bar=el('div','obs-bar');bar.append(button('Фактические запросы',actual),button('Текущие настройки',now),button('Копировать сравнение',async()=>{try{await navigator.clipboard.writeText(JSON.stringify(exportData,null,2));status.textContent='Сравнение скопировано'}catch{status.textContent='Не удалось скопировать; используй экспорт'}}),button('Экспорт сравнения',()=>download(exportData)));selectors.after(bar);actual();
 }catch(e){status.textContent=e.message}
}
export function mountObservatory(parent,story){
 const root=el('section','obs-view'),status=el('p','panel-note'),bar=el('div','obs-bar'),body=el('div','obs-body');root.append(bar,status,body);parent.append(root);
 let all=false,seq=0;
 const refresh=async()=>{const n=++seq;status.textContent='Чтение локального журнала…';try{
 const data=await get('',all?null:story?.id);if(!root.isConnected||n!==seq)return;
 const finish=panelPaint(body);status.textContent='Последние '+data.retained+' записей · максимум 500 на сервере';body.replaceChildren();
 const latest=data.latest;
 const latestNarrative=data.rows.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));if(latestNarrative){completionCard(body,latestNarrative);cacheInspector(body,latestNarrative);cacheTimeline(body,data.rows);}
 proxyIntelligence(body,latestNarrative,all?null:story);
 const latestAudit=data.rows.find(r=>r.mode==='memory-auditor');if(latestAudit)completionCard(body,latestAudit,'✧ Astral Auditor · последний запрос');
 if(!all&&local&&current?.id===story?.id){budgetCard(body,local.budget,local.savings,'Текущий локальный снимок');tokenizerAudit(body,local.tokenization,data.rows.find(r=>['send','regenerate','continue','opening'].includes(r.mode)))}
 budgetCard(body,latest?.budget,latest?.savings,'Последний отправленный запрос');
 if(latest){const card=el('section','panel-card');card.append(el('h3','','✧ Lunar Cache'));const aux=data.rows.find(r=>!['send','reply','regenerate','continue','opening'].includes(r.mode));for(const [label,r] of [['Повествование',latestNarrative],['Вспомогательные запросы',aux]]){if(!r)continue;card.append(el('h4','',label+' · '+r.cache));line(card,'Модель / режим',r.model+' / '+r.mode);line(card,'Кешированные токены',fmt(r.usage?.cached_tokens));line(card,r.protocol==='anthropic'?'Некешированный вход от провайдера':'Вход от провайдера',fmt(r.usage?.prompt_tokens));line(card,'Совпавший префикс',r.prefix?.matched==null?'—':fmt(r.prefix.matched)+' / '+fmt(r.prefix.currentUnits)+' блоков');line(card,'Байты префикса',fmt(r.prefix?.bytes))}card.append(el('p','panel-note','Сравнение отдельно по повествованию и каждому вспомогательному режиму. Отсутствующее usage не означает ноль. Нет автоматического прогрева, повторов или платного explicit cache.'));body.append(card)}
 const totals=el('section','panel-card');totals.append(el('h3','','Token Audit · сохранённый журнал'));
 for(const [schema,t] of Object.entries(data.totals)){totals.append(el('h4','',schema+' · '+t.requests+' запросов'));line(totals,'Сохранено / вспом. / ошибки / прочие',t.saved+' / '+(t.completed??0)+' / '+t.errors+' / '+t.unfinished);for(const [k,v] of Object.entries(fields)){const a=t.fields[k];line(totals,v,a.known?fmt(a.sum)+' ('+a.known+'/'+t.requests+')':'—')}}body.append(totals);
 const rpRows=story&&!all?data.rows.filter(r=>['send','reply','regenerate','continue','opening'].includes(r.mode)):[];
 const retainedRow=rpRows.find(row=>row.id===data.payloadId);
 const loadLatest=retainedRow&&data.payloadAvailable?async()=>{
  const payload=await get('/payload',story.id);
  if(payload.id!==data.payloadId)throw Error('Payload changed');
  const row=retainedRow;
  return JSON.stringify({...payload,status:row?.status,finish:row?.finish,httpStatus:row?.httpStatus,
   providerOutcome:row?.providerOutcome,reportedModel:row?.reportedModel});
 }:null;
 const previewSwipe=story&&!all&&selectedConnection(story.id)?async()=>{
  const {currentStory,macroRuntime}=await import('./narrative.js');
  const active=currentStory();
  if(!active||active.id!==story.id)throw Error('Swipe unavailable');
  const connection=selectedConnection(story.id),{magic,random}=previewSwipeMagic(active);
  const response=await fetch('/api/observatory/preview-swipe',{method:'POST',
   headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},
   body:JSON.stringify({story:active.id,revision:active.revision,connection,magic,macroRuntime:macroRuntime()})});
  if(!response.ok)throw Error('Swipe preview unavailable');
  const preview=await response.json();
  const now=currentStory();
  if(now?.id!==active.id||now.revision!==active.revision)throw Error('Chat changed');
  return JSON.stringify({...preview,random});
 }:null;
 mountPayloadComparison(body,loadLatest,previewSwipe,rpRows);
 if(story&&!all&&data.payloadAvailable){body.append(button('Показать последний payload',async()=>{try{const p=await get('/payload',story.id);if(!root.isConnected)return;const d=el('details','panel-card'),area=el('textarea','');d.open=true;d.append(el('summary','','Фактическое тело запроса · локально'),el('p','panel-note','Содержит историю и может содержать изображения. Не публикуй без проверки. Ключ в тело не записан.'));area.readOnly=true;area.rows=12;area.value=p.body;d.append(area);body.append(d)}catch(e){status.textContent=e.message}}))}
 body.append(button('Экспорт числового журнала',()=>download(data)));const comparison=mountComparison(body,story);body.append(el('h3','','История запросов'));for(const row of data.rows)rowCard(row,body);await comparison;if(!root.isConnected||n!==seq)return;finish();
 }catch(e){if(n===seq)status.textContent=e.message}};
 bar.append(button('↻ Обновить',refresh),button('Все запросы / эта история',()=>{all=!all;refresh()}));
 if(story)bar.append(button('Рассчитать контекст',async()=>{try{const response=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:story.id,revision:story.revision,draft:$('narrative-draft')?.value??'',localTokenizer:true,tokenizerModel:selectedConnection(story.id)?.model??null,promptPostProcessing:selectedConnection(story.id)?.promptPostProcessing??'none'})});const v=await response.json();if(!response.ok)throw Error(v.error||'Ошибка компиляции');observePreview(v);refresh()}catch(e){status.textContent=e.message}}));
 return refresh();
}

// Read-only, local inspection; never calls the provider or changes the story.
// A retained payload is identified by the audit ID of the selected swipe.
export function openPromptView(story,row,getStory){
 if(!story)return;
 document.getElementById('quick-prompt-view')?.remove();
 const dialog=el('dialog','quick-prompt-view');dialog.id='quick-prompt-view';dialog.setAttribute('aria-labelledby','quick-prompt-title');
 const top=el('div','panel-top'),heading=el('h2','','✧ Prompt View');heading.id='quick-prompt-title';
 const close=button('×',()=>dialog.close());close.className='quick-prompt-close';close.setAttribute('aria-label','Закрыть');
 top.append(heading,close);
 const body=el('div','panel-content quick-prompt-body'),tabs=el('div','quick-prompt-tabs'),note=el('p','panel-note'),feedback=el('p','panel-note'),area=el('textarea','quick-prompt-text');
 area.readOnly=true;area.spellcheck=false;area.setAttribute('aria-label','Текст локального снимка запроса');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 let epoch=0,format='prompt',raw='',filename='starlight-prompt-preview.json';
 const saved=button('Отправленный payload',()=>void showSaved()),preview=button('Текущий промпт',()=>void showPreview());
 const copy=button('Копировать',async()=>{try{await navigator.clipboard.writeText(raw);feedback.textContent='Скопировано'}catch{area.focus();area.select();feedback.textContent='Текст выделен · скопируй через меню браузера'}});
 const save=button('JSON ↓',()=>{const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 const toolbar=el('div','quick-prompt-tools');toolbar.append(copy,save);tabs.append(saved,preview);body.append(tabs,note,feedback,area,toolbar);dialog.append(top,body);document.body.append(dialog);
 dialog.addEventListener('close',()=>{epoch++;raw='';area.value='';dialog.remove()},{once:true});
 const live=t=>dialog.open&&dialog.isConnected&&t===epoch;
 function begin(which,description){const t=++epoch;format=which;saved.setAttribute('aria-pressed',String(which==='saved'));preview.setAttribute('aria-pressed',String(which==='prompt'));raw='';area.value='';copy.disabled=save.disabled=true;note.textContent=description;feedback.textContent='Загрузка…';return t}
 function render(t,text,name,message){if(!live(t))return;raw=text;filename=name;area.value=text;area.scrollTop=0;copy.disabled=save.disabled=!text;feedback.textContent=message}
 async function showSaved(){
  const t=begin('saved','Фактическое тело запроса из локального Observatory. Оно может включать личные данные и изображения.');
  if(!row?.auditId){render(t,'','','Для выбранного сообщения нет идентификатора запроса. Открой текущий промпт.');return}
  try{const p=await get('/payload',story.id);if(p.id!==row.auditId){render(t,'','','Последний доступный payload относится к другому запросу. Исторический оригинал недоступен.');return}
   render(t,p.body,'starlight-sent-payload.json','✓ Совпадает с выбранным ответом · '+p.protocol);
  }catch(e){render(t,'','','Сохранённый payload недоступен в этой сессии. '+e.message)}
 }
 async function showPreview(){
  const t=begin('prompt','Локальная сборка всей текущей истории и черновика с сохранёнными настройками, Prompt Regex и памятью. Это не исторический payload; транспорт, изображения и случайные служебные вставки могут отличаться.');
  const currentStory=getStory();if(!currentStory||currentStory.id!==story.id){render(t,'','','Чат изменился. Открой инспектор снова.');return}
  const c=selectedConnection(story.id),draft=$('narrative-draft')?.value??'';
  try{const response=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:currentStory.id,revision:currentStory.revision,draft,tokenizerModel:c?.model??null,promptPostProcessing:c?.promptPostProcessing??'none',webSearch:c?.webSearch===true,localTokenizer:true})});
   const v=await response.json();if(!response.ok)throw Error(v.error||'Ошибка компиляции');if(!live(t))return;
   const now=getStory();if(now?.id!==currentStory.id||now.revision!==currentStory.revision||($('narrative-draft')?.value??'')!==draft){render(t,'','','История или черновик изменились. Нажми вкладку снова.');return}
   observePreview(v);
   const text=JSON.stringify({messages:v.processedMessages??v.messages},null,2);
   render(t,text,'starlight-current-prompt.json',(v.blocked?'⚠ Компиляция заблокирована: '+(v.warnings??[]).join(' · '):'✓ Собрано локально · ≈ '+fmt(v.postProcessing?.estimated??v.budget?.estimated)+' токенов')+' · Не отправлено');
  }catch(e){render(t,'','','Ошибка: '+e.message)}
 }
 dialog.showModal();if(row?.auditId)void showSaved();else void showPreview();
}
+String(p.costUsd):'—');
 card.append(el('p','panel-note','Только фактические числовые заголовки ответа. Прочерк — данные не получены.'));
 if(story){
  const result=el('p','panel-note','Проверка списка кешей: только GET, без создания кеша и генерации.');
  const probe=button('Проверить Explicit Cache',async()=>{
   const connection=selectedConnection(story.id);
   if(!connection){result.textContent='Нет активного подключения';return}
   probe.disabled=true;
   try{
    const r=await fetch('/api/observatory/cache-probe',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(connection)});
    const v=await r.json();if(!r.ok)throw Error(v.error??'HTTP '+r.status);
    result.textContent='HTTP '+v.status+(v.listAccepted?' · список доступен; создание и стоимость не проверены.':' · список недоступен; поддержка создания не установлена.');
   }catch(e){result.textContent=e.message}finally{probe.disabled=false}
  });card.append(probe,result);
 }
 host.append(card);
}
function cacheInspector(host,row){
 const card=el('section','panel-card');card.append(el('h3','','✧ Astral Cache · Inspector'));
 const u=row.usage??{},d=row.cacheDetail;
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 const total=row.protocol==='anthropic'?[u.prompt_tokens,u.cached_tokens,u.cache_creation_tokens].every(valid)?u.prompt_tokens+u.cached_tokens+u.cache_creation_tokens:null:u.prompt_tokens;
 line(card,'Кеш провайдера',valid(u.cached_tokens)?fmt(u.cached_tokens)+' t':'—');
 line(card,'Доля кеша прошлого запроса',valid(total)&&total>0&&valid(u.cached_tokens)?fmt(Math.round(1000*u.cached_tokens/total)/10)+'%':'—');
 line(card,'Запрос · время / ID',new Date(row.startedAt).toLocaleString()+' · '+row.id);
 if(row.protocol==='gemini')line(card,'Явный cachedContent',row.explicitCache==null?'—':row.explicitCache?'Присутствует':'Отсутствует в запросе Starlight');
 const a=row.cacheUsageAudit;
 if(a){
  line(card,'UsageMetadata · событий',fmt(a.events));
  line(card,'Событий с cachedContentTokenCount',fmt(a.cacheEvents));
  line(card,'Первое / последнее значение кеша',fmt(a.first)+' / '+fmt(a.last));
  line(card,'Изменений значения в потоке',fmt(a.changes));
  line(card,'Последний usage содержит кеш',a.lastEventHasCache?'Да':'Нет');
  if(row.protocol==='openai'){
   line(card,'prompt_tokens_details.cached_tokens',fmt(a.nested));
   line(card,'usage.cached_tokens',fmt(a.flat));
   line(card,'usageMetadata.cachedContentTokenCount',fmt(a.gemini));
   line(card,'Расхождения двух OpenAI полей',fmt(a.conflicts));
  }
 }
 const p=row.cachePrecision;
 if(p?.status==='local-text'){
  line(card,'Совпавшие целые блоки · текст','≈ '+fmt(p.tokens)+' t');
  line(card,'Токенизатор',p.engine??'Локальный');
  if(valid(p.systemTokens))line(card,'Системные блоки · текст','≈ '+fmt(p.systemTokens)+' t');
  if(valid(u.cached_tokens))line(card,'Разница оценки и кеша',fmt(p.tokens-u.cached_tokens)+' t');
  card.append(el('p','panel-note','Только текст совпавших целых блоков; без частичного блока, служебной упаковки и серверной токенизации. Разница не доказывает потерю кеша.'));
 }else if(d)line(card,'Токенизация префикса','Недоступна / нет завершённого расчёта');
 if(!d){card.append(el('p','panel-note','Нужны два запроса одной серии в текущей сессии сервера.'));host.append(card);return}
 line(card,'Совпавший префикс · минимум',fmt(d.matchedBytePercent)+'% байтов');
 line(card,'Совпавшие блоки',fmt(row.prefix?.matched)+' / '+fmt(row.prefix?.currentUnits));
 line(card,'Первое изменение',d.change==='changed'?'Блок №'+d.firstChangedUnit+' · '+d.previousRole+' → '+d.currentRole:d.change==='appended'?'Добавлен новый хвост':d.change==='removed'?'Удалён хвост':'Блоки совпадают');
 line(card,'Совпадение внутри изменённого блока',fmt(d.partialUnitBytesLowerBound)+' B');
 if(d.origin){
  const describe=items=>items?.length?items.map(x=>x.sources.map(s=>s.startsWith('history:')?'История · индекс '+s.slice(8):s).join(' + ')+(x.depth==null?'':' · глубина '+x.depth)+(x.regexChanged?' · Prompt Regex изменил текст':'')+(x.recapChanged?' · рекап заменил текст':'')).join('; '):'—';
  line(card,'Источники раньше',describe(d.origin.previous));
  line(card,'Источники сейчас',describe(d.origin.current));
  line(card,'Изменённые / новые',describe(d.origin.changed));
  line(card,'Прежние / исчезнувшие',describe(d.origin.removed));
  card.append(el('p','panel-note',d.origin.coverage==='unmapped'?'Источник не подтверждён по фактическому тексту.':'Частичная привязка по уникальному совпадению текста в блоке; индексы истории — индексы компилятора с нуля. Флаги преобразования не доказывают причину изменения между запросами.'));
 }
 card.append(el('p','panel-note','Локальная нижняя граница по сериализованным блокам, не токены и не гарантия кеша. Причина изменения и маршрутизация прокси пока неизвестны.'));
 host.append(card);
}
function cacheTimeline(host,rows){
 const card=el('details','panel-card');card.append(el('summary','','✧ Astral Cache · Timeline'));
 const rp=rows.filter(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));
 for(const r of rp.slice(0,30)){
  const n=r.usage?.cached_tokens,known=Number.isSafeInteger(n)&&n>=0;
  line(card,new Date(r.startedAt).toLocaleTimeString()+' · '+r.model,known?fmt(n)+' t':'Нет данных');
 }
 card.append(el('p','panel-note','Последние 30 повествовательных запросов; разные модели и маршруты не образуют одну серию кеша.'));
 host.append(card);
}
function compareValues(a,b,host){
 host.replaceChildren();let differences=0;
 for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
  const x=Object.hasOwn(a,key)?a[key]:'не записано',y=Object.hasOwn(b,key)?b[key]:'не записано',same=JSON.stringify(x)===JSON.stringify(y);
  if(!same)differences++;
  const row=el('div','obs-compare-row'+(same?'':' obs-difference'));row.append(el('span','',key),el('span','',String(x)),el('span','',String(y)));host.append(row);
 }
 host.prepend(el('p','panel-note','Различий: '+differences+' · «не записано» не означает ноль.'));
}
function requestValues(row){
 const shape=row.shape,result={Модель:row.model,Протокол:row.protocol,Режим:row.mode,Результат:row.status,'Контекст (лимит)':row.budget?.context??'не записано','Вход (оценка)':row.budget?.estimated??'не записано','Резерв ответа':row.budget?.output??'не записано','Байты запроса':row.payloadBytes,'Изображения':row.mediaCount};if(row.promptPostProcessing)result['Prompt Post-Processing']=row.promptPostProcessing;
 if(shape){result['Stop Sequences']=stopDescription(completionDiagnostic(row));if(shape.safetySettings)result.safetySettings=shape.safetySettings.map(s=>s.category+': '+s.threshold).join(' · ');Object.assign(result,shape.parameters,{'Первая роль':shape.first??'нет','Последняя роль':shape.last??'нет','Пустые сообщения':shape.empty,'Соседние одинаковые роли':shape.adjacentSameRole,'Отдельный system':shape.systemInstruction});for(const [k,v] of Object.entries(shape.roles))result['Роль '+k]=v}
 return result;
}
function currentValues(s,common){
 const p=selectedConnection(s.id),settings={...(s.spectrum??{}),...(!s.assistant?common??{}:{})};
 const v={Модель:p?.model??'ручной режим',Профиль:p?.name??'нет',Протокол:p?.selection?.protocol??'авто / ручной',Пресет:s.assistant?'Assistant':settings.preset??'встроенный',Контекст:settings.context??100000,'Резерв ответа':settings.output??4096,Сообщений:s.messages,Streaming:p?.stream!==false,Usage:p?.usage===true,Media:p?.media===true,'Prompt Post-Processing':p?.promptPostProcessing??'none'};
 for(const k of ['temperature','top_p','frequency_penalty','presence_penalty','reasoning'])v[k]=p?.[k]|| (p?.[k]===0?0:k==='reasoning'?'Auto · Provider Default':'не отправляется');
 return v;
}
async function mountComparison(host,story){
 const card=el('section','panel-card obs-comparison');card.append(el('h3','','✧ Request Comparison'),el('p','panel-note','Старые записи не содержат сэмплеров; текущие настройки можно сопоставить отдельно.'));host.append(card);
 const status=el('p','panel-note'),selectors=el('div','obs-compare-selects'),results=el('div','obs-compare-results');card.append(status,selectors,results);
 try{
  const data=await get('',null);if(!card.isConnected)return;
  const rows=data.rows.filter(r=>['send','regenerate','continue','opening'].includes(r.mode));if(!rows.length){status.textContent='Нет записей RP-запросов.';return}
  const stories=new Map();const ids=[...new Set(rows.map(r=>r.story).concat(story?.id??[]))].filter(id=>/^[a-f0-9]{32}$/.test(id));
  // Retrieve only summaries of the recent distinct stories, not source messages.
  for(let i=0;i<ids.length;i+=8){if(!card.isConnected)return;await Promise.all(ids.slice(i,i+8).map(async id=>{try{const r=await fetch('/api/stories/'+id);if(r.ok)stories.set(id,await r.json())}catch{}}))}
  if(!card.isConnected)return;
  const pick=(label)=>{const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const row of rows){const o=el('option','',(stories.get(row.story)?.title??row.story.slice(0,8))+' · '+row.status+' · '+row.mode+' · '+new Date(row.startedAt).toLocaleTimeString());o.value=row.id;s.append(o)}l.append(s);selectors.append(l);return s};
  const a=pick('Запрос A'),b=pick('Запрос B'),failed=rows.find(r=>r.story===story?.id&&r.status==='error')??rows.find(r=>r.status==='error')??rows[0],good=rows.find(r=>r.status==='saved'&&r.mode===failed.mode&&r.story!==failed.story)??rows.find(r=>r.status==='saved'&&r.story!==failed.story)??rows.find(r=>r.status==='saved')??rows[1]??rows[0];a.value=good.id;b.value=failed.id;
  const chosen=()=>[rows.find(r=>r.id===a.value),rows.find(r=>r.id===b.value)];
  let exportData=null;
  function paint(x,y,kind){compareValues(x,y,results);exportData={kind,A:x,B:y};status.textContent=kind==='actual'?'Фактические запросы · отсутствующие поля старого журнала не восстанавливаются.':'Текущие настройки · не доказательство содержания предыдущего запроса.'}
  const actual=()=>{const [x,y]=chosen();paint(requestValues(x),requestValues(y),'actual')};
  const now=async()=>{try{const [x,y]=chosen();const res=await fetch('/api/spectrum/shared');if(!res.ok)throw Error('Общие настройки недоступны');const common=(await res.json()).settings;if(!stories.has(x.story)||!stories.has(y.story))throw Error('История недоступна');paint(currentValues(stories.get(x.story),common),currentValues(stories.get(y.story),common),'current')}catch(e){status.textContent=e.message}};
  a.onchange=b.onchange=actual;const bar=el('div','obs-bar');bar.append(button('Фактические запросы',actual),button('Текущие настройки',now),button('Копировать сравнение',async()=>{try{await navigator.clipboard.writeText(JSON.stringify(exportData,null,2));status.textContent='Сравнение скопировано'}catch{status.textContent='Не удалось скопировать; используй экспорт'}}),button('Экспорт сравнения',()=>download(exportData)));selectors.after(bar);actual();
 }catch(e){status.textContent=e.message}
}
export function mountObservatory(parent,story){
 const root=el('section','obs-view'),status=el('p','panel-note'),bar=el('div','obs-bar'),body=el('div','obs-body');root.append(bar,status,body);parent.append(root);
 let all=false,seq=0;
 const refresh=async()=>{const n=++seq;status.textContent='Чтение локального журнала…';try{
 const data=await get('',all?null:story?.id);if(!root.isConnected||n!==seq)return;
 const finish=panelPaint(body);status.textContent='Последние '+data.retained+' записей · максимум 500 на сервере';body.replaceChildren();
 const latest=data.latest;
 const latestNarrative=data.rows.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));if(latestNarrative){completionCard(body,latestNarrative);cacheInspector(body,latestNarrative);cacheTimeline(body,data.rows);}
 const latestAudit=data.rows.find(r=>r.mode==='memory-auditor');if(latestAudit)completionCard(body,latestAudit,'✧ Astral Auditor · последний запрос');
 if(!all&&local&&current?.id===story?.id){budgetCard(body,local.budget,local.savings,'Текущий локальный снимок');tokenizerAudit(body,local.tokenization,data.rows.find(r=>['send','regenerate','continue','opening'].includes(r.mode)))}
 budgetCard(body,latest?.budget,latest?.savings,'Последний отправленный запрос');
 if(latest){const card=el('section','panel-card');card.append(el('h3','','✧ Lunar Cache'));const aux=data.rows.find(r=>!['send','reply','regenerate','continue','opening'].includes(r.mode));for(const [label,r] of [['Повествование',latestNarrative],['Вспомогательные запросы',aux]]){if(!r)continue;card.append(el('h4','',label+' · '+r.cache));line(card,'Модель / режим',r.model+' / '+r.mode);line(card,'Кешированные токены',fmt(r.usage?.cached_tokens));line(card,r.protocol==='anthropic'?'Некешированный вход от провайдера':'Вход от провайдера',fmt(r.usage?.prompt_tokens));line(card,'Совпавший префикс',r.prefix?.matched==null?'—':fmt(r.prefix.matched)+' / '+fmt(r.prefix.currentUnits)+' блоков');line(card,'Байты префикса',fmt(r.prefix?.bytes))}card.append(el('p','panel-note','Сравнение отдельно по повествованию и каждому вспомогательному режиму. Отсутствующее usage не означает ноль. Нет автоматического прогрева, повторов или платного explicit cache.'));body.append(card)}
 const totals=el('section','panel-card');totals.append(el('h3','','Token Audit · сохранённый журнал'));
 for(const [schema,t] of Object.entries(data.totals)){totals.append(el('h4','',schema+' · '+t.requests+' запросов'));line(totals,'Сохранено / вспом. / ошибки / прочие',t.saved+' / '+(t.completed??0)+' / '+t.errors+' / '+t.unfinished);for(const [k,v] of Object.entries(fields)){const a=t.fields[k];line(totals,v,a.known?fmt(a.sum)+' ('+a.known+'/'+t.requests+')':'—')}}body.append(totals);
 const rpRows=story&&!all?data.rows.filter(r=>['send','reply','regenerate','continue','opening'].includes(r.mode)):[];
 const retainedRow=rpRows.find(row=>row.id===data.payloadId);
 const loadLatest=retainedRow&&data.payloadAvailable?async()=>{
  const payload=await get('/payload',story.id);
  if(payload.id!==data.payloadId)throw Error('Payload changed');
  const row=retainedRow;
  return JSON.stringify({...payload,status:row?.status,finish:row?.finish,httpStatus:row?.httpStatus,
   providerOutcome:row?.providerOutcome,reportedModel:row?.reportedModel});
 }:null;
 const previewSwipe=story&&!all&&selectedConnection(story.id)?async()=>{
  const {currentStory,macroRuntime}=await import('./narrative.js');
  const active=currentStory();
  if(!active||active.id!==story.id)throw Error('Swipe unavailable');
  const connection=selectedConnection(story.id),{magic,random}=previewSwipeMagic(active);
  const response=await fetch('/api/observatory/preview-swipe',{method:'POST',
   headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},
   body:JSON.stringify({story:active.id,revision:active.revision,connection,magic,macroRuntime:macroRuntime()})});
  if(!response.ok)throw Error('Swipe preview unavailable');
  const preview=await response.json();
  const now=currentStory();
  if(now?.id!==active.id||now.revision!==active.revision)throw Error('Chat changed');
  return JSON.stringify({...preview,random});
 }:null;
 mountPayloadComparison(body,loadLatest,previewSwipe,rpRows);
 if(story&&!all&&data.payloadAvailable){body.append(button('Показать последний payload',async()=>{try{const p=await get('/payload',story.id);if(!root.isConnected)return;const d=el('details','panel-card'),area=el('textarea','');d.open=true;d.append(el('summary','','Фактическое тело запроса · локально'),el('p','panel-note','Содержит историю и может содержать изображения. Не публикуй без проверки. Ключ в тело не записан.'));area.readOnly=true;area.rows=12;area.value=p.body;d.append(area);body.append(d)}catch(e){status.textContent=e.message}}))}
 body.append(button('Экспорт числового журнала',()=>download(data)));const comparison=mountComparison(body,story);body.append(el('h3','','История запросов'));for(const row of data.rows)rowCard(row,body);await comparison;if(!root.isConnected||n!==seq)return;finish();
 }catch(e){if(n===seq)status.textContent=e.message}};
 bar.append(button('↻ Обновить',refresh),button('Все запросы / эта история',()=>{all=!all;refresh()}));
 if(story)bar.append(button('Рассчитать контекст',async()=>{try{const response=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:story.id,revision:story.revision,draft:$('narrative-draft')?.value??'',localTokenizer:true,tokenizerModel:selectedConnection(story.id)?.model??null,promptPostProcessing:selectedConnection(story.id)?.promptPostProcessing??'none'})});const v=await response.json();if(!response.ok)throw Error(v.error||'Ошибка компиляции');observePreview(v);refresh()}catch(e){status.textContent=e.message}}));
 return refresh();
}

// Read-only, local inspection; never calls the provider or changes the story.
// A retained payload is identified by the audit ID of the selected swipe.
export function openPromptView(story,row,getStory){
 if(!story)return;
 document.getElementById('quick-prompt-view')?.remove();
 const dialog=el('dialog','quick-prompt-view');dialog.id='quick-prompt-view';dialog.setAttribute('aria-labelledby','quick-prompt-title');
 const top=el('div','panel-top'),heading=el('h2','','✧ Prompt View');heading.id='quick-prompt-title';
 const close=button('×',()=>dialog.close());close.className='quick-prompt-close';close.setAttribute('aria-label','Закрыть');
 top.append(heading,close);
 const body=el('div','panel-content quick-prompt-body'),tabs=el('div','quick-prompt-tabs'),note=el('p','panel-note'),feedback=el('p','panel-note'),area=el('textarea','quick-prompt-text');
 area.readOnly=true;area.spellcheck=false;area.setAttribute('aria-label','Текст локального снимка запроса');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 let epoch=0,format='prompt',raw='',filename='starlight-prompt-preview.json';
 const saved=button('Отправленный payload',()=>void showSaved()),preview=button('Текущий промпт',()=>void showPreview());
 const copy=button('Копировать',async()=>{try{await navigator.clipboard.writeText(raw);feedback.textContent='Скопировано'}catch{area.focus();area.select();feedback.textContent='Текст выделен · скопируй через меню браузера'}});
 const save=button('JSON ↓',()=>{const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 const toolbar=el('div','quick-prompt-tools');toolbar.append(copy,save);tabs.append(saved,preview);body.append(tabs,note,feedback,area,toolbar);dialog.append(top,body);document.body.append(dialog);
 dialog.addEventListener('close',()=>{epoch++;raw='';area.value='';dialog.remove()},{once:true});
 const live=t=>dialog.open&&dialog.isConnected&&t===epoch;
 function begin(which,description){const t=++epoch;format=which;saved.setAttribute('aria-pressed',String(which==='saved'));preview.setAttribute('aria-pressed',String(which==='prompt'));raw='';area.value='';copy.disabled=save.disabled=true;note.textContent=description;feedback.textContent='Загрузка…';return t}
 function render(t,text,name,message){if(!live(t))return;raw=text;filename=name;area.value=text;area.scrollTop=0;copy.disabled=save.disabled=!text;feedback.textContent=message}
 async function showSaved(){
  const t=begin('saved','Фактическое тело запроса из локального Observatory. Оно может включать личные данные и изображения.');
  if(!row?.auditId){render(t,'','','Для выбранного сообщения нет идентификатора запроса. Открой текущий промпт.');return}
  try{const p=await get('/payload',story.id);if(p.id!==row.auditId){render(t,'','','Последний доступный payload относится к другому запросу. Исторический оригинал недоступен.');return}
   render(t,p.body,'starlight-sent-payload.json','✓ Совпадает с выбранным ответом · '+p.protocol);
  }catch(e){render(t,'','','Сохранённый payload недоступен в этой сессии. '+e.message)}
 }
 async function showPreview(){
  const t=begin('prompt','Локальная сборка всей текущей истории и черновика с сохранёнными настройками, Prompt Regex и памятью. Это не исторический payload; транспорт, изображения и случайные служебные вставки могут отличаться.');
  const currentStory=getStory();if(!currentStory||currentStory.id!==story.id){render(t,'','','Чат изменился. Открой инспектор снова.');return}
  const c=selectedConnection(story.id),draft=$('narrative-draft')?.value??'';
  try{const response=await fetch('/api/spectrum/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:currentStory.id,revision:currentStory.revision,draft,tokenizerModel:c?.model??null,promptPostProcessing:c?.promptPostProcessing??'none',webSearch:c?.webSearch===true,localTokenizer:true})});
   const v=await response.json();if(!response.ok)throw Error(v.error||'Ошибка компиляции');if(!live(t))return;
   const now=getStory();if(now?.id!==currentStory.id||now.revision!==currentStory.revision||($('narrative-draft')?.value??'')!==draft){render(t,'','','История или черновик изменились. Нажми вкладку снова.');return}
   observePreview(v);
   const text=JSON.stringify({messages:v.processedMessages??v.messages},null,2);
   render(t,text,'starlight-current-prompt.json',(v.blocked?'⚠ Компиляция заблокирована: '+(v.warnings??[]).join(' · '):'✓ Собрано локально · ≈ '+fmt(v.postProcessing?.estimated??v.budget?.estimated)+' токенов')+' · Не отправлено');
  }catch(e){render(t,'','','Ошибка: '+e.message)}
 }
 dialog.showModal();if(row?.auditId)void showSaved();else void showPreview();
}
