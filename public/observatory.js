import {previewSwipeMagic} from './narrative-magic.js';
import {panelPaint} from './loading.js';
import {reasoningBudgetNote} from './reasoning-capabilities.js';
import {selectedConnection,narrativeConnection,consoleTraceEnabled,setConsoleTrace,directGenerationEnabled,setDirectGeneration} from './connections.js';
import {contextSavings,contextLayerTotals,archiveOverviewRows,orbitTokenLayers,memoryHandLabel} from './context-meter-core.js';
// Local diagnostics, no background polling or inference.
const $=id=>document.getElementById(id);
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('ru-RU'):'—';
const fields={prompt_tokens:'Вход',completion_tokens:'Выход (по API)',total_tokens:'Всего',cached_tokens:'Кеш',cache_creation_tokens:'Создание кеша',reasoning_tokens:'Рассуждения',tool_input_tokens:'Входные данные инструмента'};
async function get(path,story){const r=await fetch('/api/observatory'+path+'?story='+encodeURIComponent(story??''),{headers:{'X-Starlight-Import':'1'}});if(!r.ok)throw Error('Observatory · HTTP '+r.status);return r.json()}
function line(host,key,value){const row=el('div','obs-line');row.append(el('span','',key),el('span','',value));host.append(row);return row}
function download(data,filename='starlight-observatory.json'){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
// Explain what each existing export can diagnose, without opening it or making a request.
const reportGuides={
 request:['Один запрос: лимиты, токены, окончание ответа, поток, сохранение и метки формата.','Почему ответ оборвался, не сохранился или остался без рекапа; где журнал подтверждает проблему, а где данных недостаточно.'],
 cache:['Последние до 30 генераций: расход, попадания в кеш, префикс, изменения блоков и сведения прокси. Без текста промпта.','Почему кеш снизился или не подтвердился, с какого блока изменился префикс и что сравнить дальше. Скрытая маршрутизация провайдера может остаться неизвестной.'],
 http:['Структура HTTP без текста: роли, части, размеры, параметры, порядок и соответствия блокам компилятора.','Правильно ли собран запрос для API, нет ли пустых или соседних одинаковых ролей и чем отличается структура. Локальный свайп не равен отправленному запросу.'],
 journal:['Числовой журнал сохранённых запросов: расход токенов, время, статусы, ошибки и технические параметры.','Где растёт контекст или время ответа, какие режимы дают ошибки, сколько токенов расходуется. Цена зависит от тарифа провайдера.'],
 ab:['Два выбранных запроса: фактические параметры из журнала или текущие настройки, помеченные отдельно.','Что изменилось между успешным и проблемным запросом: модель, лимиты, сэмплеры, роли или формат. Текущие настройки не доказывают прошлое.'],
 payload:['Фактическое тело последнего отправленного запроса: инструкции, история, память, параметры и возможные изображения.','Какие данные действительно были отправлены, что пропало, задублировалось или неверно расположено.','Содержит текст истории и может содержать изображения. Проверь перед передачей.'],
 raw:['Необработанный следующий HTTP JSON-ответ провайдера, до преобразования и сохранения.','Что именно вернул сервер: основной текст, reasoning, причину завершения, блокировку или необычные поля ответа.','Может содержать приватный текст и дополнительные данные провайдера. Проверь файл перед передачей.'],
 context:['Локальный отчёт о размере контекста, бюджете и экономии памяти; не отправленный промпт.','Что занимает токены, что было исключено или заменено, где не хватает бюджета и почему расчёт заблокирован.'],
 prompt:['Локальный текущий промпт или фактический сохранённый payload выбранного ответа.','Проверить наличие инструкций, лора, персоны, памяти и порядок ролей в соответствующем снимке. Текущая сборка не подтверждает историческую отправку.','Содержит приватный текст; в payload возможны изображения. Проверь перед передачей.'],
 swipes:['Исходные тексты выбранных свайпов, исторические снимки доставленной памяти и диагностические данные.','Чем отличаются варианты и какую память получил каждый; была ли известная деталь доставлена, а не только записана. Отсутствующий снимок нельзя восстановить догадкой.','Содержит историю и скрытую память. Проверь перед передачей.']
};
function reportHelp(kind){
 const [purpose,ai,privacy]=reportGuides[kind],p=el('p','panel-note obs-report-help');p.dataset.report=kind;
 p.append(el('strong','','Зачем: '),document.createTextNode(purpose+' '),el('br'),el('strong','','ИИ поможет: '),document.createTextNode(ai));
 if(privacy)p.append(el('br'),el('strong','','⚠ '),document.createTextNode(privacy));
 return p;
}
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
  if(snapshot?.preset?.name){const row=el('span','orbit-context-line');row.append(el('span','',local?'Пресет контекста':'Пресет прошлого запроса'),el('span','orbit-context-value',snapshot.preset.name));extra.push(row);}
  const n=last?.usage?.cached_tokens,known=Number.isSafeInteger(n)&&n>=0;
  const cacheRow=el('span','orbit-context-line');cacheRow.append(el('span','','Кеш · прошлый запрос'),el('span','orbit-context-saved',known?fmt(n)+' t':'Нет данных'));extra.push(cacheRow);
  if(!known&&lastConfirmed){const old=el('span','orbit-context-line');old.append(el('span','','Последний подтверждённый кеш'),el('span','orbit-context-value',fmt(lastConfirmed.usage.cached_tokens)+' t · '+new Date(lastConfirmed.startedAt).toLocaleTimeString()));extra.push(old)}

  if(tok?.status==='local-text'){
   heading.firstChild.textContent='Контекст';
   const t=orbitTokenLayers(tok,b);
   for(const [name,n] of [['Пресет / лор',t.instructions],['История',t.history],['Память',t.memory],['Инструкции памяти',t.memoryInstructions],...(t.summary?[['Summary · отдельно',t.summary]]:[]),['Черновик',t.draft]]){
    const row=el('span','orbit-context-line');row.append(el('span','',name),el('span','orbit-context-value',Number.isFinite(n)?(tok.approximate?'≈ ':'')+fmt(n)+' t':'—'));extra.push(row)
   }
   const overhead=b?.tokenizerStatus==='local'?b.estimated-tok.textTokens:null;
   if(Number.isFinite(overhead)&&overhead>=0){const row=el('span','orbit-context-line');row.append(el('span','','Служебная оценка'),el('span','orbit-context-value',fmt(overhead)+' t'));extra.push(row)}
   if(b){for(const [name,n] of [['Резерв ответа',b.output],...(b.safety?[['Запас',b.safety]]:[]),['Свободно',Math.max(0,b.available-b.estimated)]]){const row=el('span','orbit-context-line');row.append(el('span','',name),el('span','orbit-context-value',fmt(n)+' t'));extra.push(row)}}extra.push(el('span','orbit-context-state',tok.engine+' · локальная оценка'));
  }else{
   const totals=contextLayerTotals(b?.layers,b);if(totals){for(const [name,n] of [['Пресет / лор',totals.instructions],['История',totals.history],['Память',totals.memory],['Инструкции памяти',totals.memoryInstructions],['Черновик',totals.draft]]){const row=el('span','orbit-context-line');row.append(el('span','',name),el('span','orbit-context-value',Number.isFinite(n)?'≈ '+fmt(n)+' t':'—'));extra.push(row)}}
   if(tok)extra.push(el('span','orbit-context-state',tok.status==='unsupported'?'Модель не поддерживается локальным пакетом':'Токенизатор недоступен · npm run tokenizer:install'));
  }
  const instructionRow=extra.find(row=>row.firstChild?.textContent==='Инструкции памяти');
  if(instructionRow)instructionRow.title='Отдельные блоки правил памяти в сборке запроса, без архивов, фактов и подсказок с данными. Локальная токенизация текста или оценка компилятора; не счёт провайдера.';
  const archiveRows=archiveOverviewRows(b,{blocked:!!local?.blocked});
  const memoryRow=extra.find(row=>row.firstChild?.textContent==='Память');
  if(memoryRow&&archiveRows.length){const details=archiveRows.map(({label,value,title})=>{const row=el('span','orbit-context-line orbit-archive-detail');row.append(el('span','',label),el('span','orbit-context-value',value));row.title=(local?'Текущий локальный расчёт: ':'Последний запрос: ')+title;return row});extra.splice(extra.indexOf(memoryRow)+1,0,...details)}

  if(b?.sharedAllocation){const a=b.sharedAllocation,row=el('span','orbit-context-line');row.append(el('span','','Единый отбор'),el('span','orbit-context-value',a.status==='selected'?fmt(a.selected)+' из '+fmt(a.eligible)+' релевантных':a.status==='fallback'?'Прежний (запасной)':'Не применён'));row.title=a.status==='selected'?'Общий отбор экспериментального режима. Обязательное ядро: '+fmt(a.mandatory)+' t; выбранные слои: '+fmt(a.tokens)+' t.':'Для этого запроса применён прежний безопасный отбор; оригиналы не изменены.';extra.push(row)}
  const facts=b?.factSelection;
  if(!local?.blocked&&Number.isSafeInteger(facts?.selected)&&Number.isSafeInteger(facts?.total)&&facts.selected>=0&&facts.selected<=facts.total){
   const row=el('span','orbit-context-line');row.append(el('span','','Факты в контексте'),el('span','orbit-context-value',fmt(facts.selected)+' / '+fmt(facts.total)));row.title='Уникальные утверждённые Genesis / Anima в блоке проверенной памяти, включая закрытия и неопределённость. Не считает карточки Хроники и отложенные факты.';extra.push(row);
  }
  if(b?.memoryBudget){const m=b.memoryBudget;for(const [name,n] of [['Память · базовый бюджет',m.configured],...(Number.isFinite(m.delivered)?[['Занято бюджета памяти',m.delivered]]:[]),['Расширение обязательной памяти',m.expansion]]){const row=el('span','orbit-context-line');row.append(el('span','',name),el('span','orbit-context-value',(name.startsWith('Расширение')&&n>0?'+':'')+fmt(n)+' t'));extra.push(row)}}
  if(b?.memoryPressure){const p=b.memoryPressure,row=el('span','orbit-context-line');row.append(el('span','','Память · доступно'),el('span','orbit-context-value',fmt(p.target)+' / '+fmt(p.configured)+' t'));extra.push(row);if(p.overflow)extra.push(el('span','orbit-context-state','Защищённая память не помещается · '+fmt(p.overflow)+' t'))}
  const state=el('span','orbit-context-state',orbitState||(b?.tokenizerStatus==='fallback'?'Запасной UTF-8 расчёт':label));
  const count=el('span','orbit-context-line');count.append(el('span','','Сообщений'),el('span','orbit-context-value',Number.isSafeInteger(current.messages)&&current.messages>=0?fmt(current.messages):'—'));count.title='Все сохранённые сообщения текущей ветки, включая архивированные; альтернативные свайпы не считаются отдельными сообщениями';
  caption.replaceChildren(count,heading,track,savings,...extra,state);
  caption.title=label+' · вход без резерва ответа · экономия рекапов, prompt regex и подтверждённого архива; не кеш провайдера. Нажми для деталей.';
 }
 if(!current||!b){rail.textContent='— / —';meter.style.width='0%';desc.textContent=current?'Нет снимка · нажми ◉':'История не открыта';return}
 rail.textContent='≈'+fmt(b.estimated)+' / '+fmt(b.context);meter.style.width=Math.max(0,Math.min(100,ratio))+'%';desc.textContent=label+' · резерв '+fmt(b.output)+(last?' · '+last.cache:'');
}
let orbitController=null,observing=null;
export function cancelOrbitContext(){
 if(!orbitController)return;
 orbitController.abort();orbitController=null;orbitRequest++;orbitState='';
}
export async function observeStory(story,force=false){
 const same=current?.id===story?.id&&current?.revision===story?.revision;
 if(same&&(!force||observing?.story===story?.id&&observing?.revision===story?.revision))return;cancelOrbitContext();current=story;local=null;last=null;lastConfirmed=null;orbitState='';orbitRequest++;const n=++epoch;paintCounter();
 if(!story)return;
 const request={story:story.id,revision:story.revision};observing=request;
 try{const data=await get('',story.id);if(n!==epoch)return;last=data.rows?.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode))??null;lastConfirmed=data.rows?.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode)&&Number.isSafeInteger(r.usage?.cached_tokens)&&r.usage.cached_tokens>=0)??null;paintCounter()}catch{}finally{if(observing===request)observing=null}
}
export function observePreview(v){
 if(!current||v.versions?.story!==current.id||v.versions?.revision!==current.revision)return;
 local={budget:v.budget,savings:v.savings,tokenization:v.tokenization??null,blocked:v.blocked===true,revision:current.revision,preset:v.generationPreset?{name:v.generationPreset.name??null}:current.assistant?{name:'Assistant'}:null};orbitState='';paintCounter();
}
// Calculate only on opening Orbit, not on every keystroke or scroll.
 // Compiler preview is local and never sends a provider request.
export async function refreshOrbitContext(){
 if(!current)return;
 cancelOrbitContext();
 const story=current,n=epoch,ticket=++orbitRequest,model=selectedConnection(story.id)?.model??null;
 if($('narrative-draft')?.disabled){orbitState='Расчёт после завершения операции';paintCounter();return}
 orbitState='Локальный расчёт…';paintCounter();
 const controller=new AbortController();orbitController=controller;
 try{
  const response=await fetch('/api/spectrum/preview',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:story.id,revision:story.revision,draft:$('narrative-draft')?.value??'',localTokenizer:true,tokenizerModel:model,promptPostProcessing:selectedConnection(story.id)?.promptPostProcessing??'none'})});
  const v=await response.json();if(n!==epoch||ticket!==orbitRequest||model!==(selectedConnection(story.id)?.model??null))return;
  if(!response.ok||v.versions?.story!==story.id||v.versions?.revision!==story.revision)throw Error(v.error||'Снимок недоступен');
  observePreview(v);
 }catch{if(n===epoch&&ticket===orbitRequest){local=null;orbitState=last?'Последний запрос · расчёт недоступен':'Расчёт недоступен';paintCounter()}}finally{if(orbitController===controller)orbitController=null}
}
// Export only the already rendered local report, never the compiler payload,
// draft, prompt, raw tokenizer blocks, or connection configuration.
function localContextReport(card,title,blocked){
 const lines=[title,blocked?'Запрос заблокирован · требуется проверка':'Локальный расчёт · без запроса к модели'];
 for(const row of card.children){
  if(row.classList.contains('obs-line'))lines.push(row.firstElementChild.textContent+': '+row.lastElementChild.textContent);
  else if(row.classList.contains('panel-note'))lines.push(row.textContent);
 }
 return lines.join('\n');
}
function budgetCard(host,b,s,title,{savingsOnly=false,collapsed=false,preset=null,copyAll=false,blocked=false}={}){
 const card=el(collapsed?'details':'section','panel-card'),tag=collapsed?'summary':'h3';
 card.append(copyAll&&b?diagnosticHeading(tag,title,()=>localContextReport(card,title,blocked),{label:'Копировать весь локальный контекст',plain:true}):el(tag,'',title));
 if(!b){card.append(el('p','panel-note','Нет снимка запроса.'));host.append(card);return}
 if(preset)line(card,'Пресет',preset.name??'Не записано');
 if(!savingsOnly){line(card,'Контекст (оценка)','≈ '+fmt(b.estimated)+' / '+fmt(b.context));line(card,'Резерв ответа',fmt(b.output));if(b.safety)line(card,'Запас токенизации',fmt(b.safety));line(card,'Метод подсчёта',b.method??'—');line(card,'Доступно для входа',fmt(b.available));line(card,'История · вошло / исключено',fmt(b.kept)+' / '+fmt(b.dropped));
 if(b.layers){const split=contextLayerTotals(b.layers,b);for(const [k,label] of Object.entries({archive:'Chronicle · архив',verified:'Genesis / Anima · подтверждённая память',summary:'Summary · отдельный блок',worldPulse:'World Pulse · состояние мира',recall:'Deep Archive · дополнительный поиск',history:'Обычная история',fallback:'Восстановленные оригиналы',draft:'Текущий ввод',other:'Пресет, лор и прочее'}))line(card,label,'≈ '+fmt(k==='other'&&split?.memoryInstructions!==undefined?split.instructions:b.layers[k]));if(split?.memoryInstructions!==undefined){line(card,'Инструкции памяти (оценка)','≈ '+fmt(split.memoryInstructions));if(b.memoryHintTokens)line(card,'Подсказки памяти (данные, оценка)','≈ '+fmt(b.memoryHintTokens));}if(b.summaryDelivery==='macro')line(card,'Summary','Внутри блока пресета · учтено в прочем');if(b.summaryDelivery==='not-injected')line(card,'Summary','Не включён в запрос · None без макроса')}if(b.chronicleReserve){line(card,'Chronicle · резерв истории',b.chronicleReserve.percent+'% · ≈ '+fmt(b.chronicleReserve.target));line(card,'Защищённая история / доступно','≈ '+fmt(b.chronicleReserve.required)+' / '+fmt(b.chronicleReserve.available))}
 if(b.factSelection){const f=b.factSelection;line(card,'Факты в контексте · вошло / сохранено',fmt(f.selected)+' / '+fmt(f.total));line(card,'Genesis',fmt(f.genesis?.selected)+' / '+fmt(f.genesis?.total));line(card,'Anima',fmt(f.anima?.selected)+' / '+fmt(f.anima?.total));}
 for(const {label,value,title} of archiveOverviewRows(b)){const row=line(card,label,value);if(row)row.title=title;}
 if(b.memoryBudget){const m=b.memoryBudget;if(Number.isFinite(m.delivered))line(card,'Занято бюджета памяти',fmt(m.delivered)+' t');if(memoryHandLabel(b.memoryHand)){line(card,'Независимые защищённые · вошло / всего',fmt(b.memoryHand.protectedSelected)+' / '+fmt(b.memoryHand.protectedCandidates));line(card,'Архивировано сообщений',fmt(b.memoryHand.covered));}line(card,'Память · базовый бюджет',fmt(m.configured)+' t');line(card,'Память · эффективный бюджет',fmt(m.effective)+' t');line(card,'Расширение обязательной памяти','+'+fmt(m.expansion)+' t');}
 if(b.memoryPressure){const p=b.memoryPressure;line(card,'Living Memory · доступно / настроено',fmt(p.target)+' / '+fmt(p.configured));if(p.overflow)line(card,'Защищённая память · превышение',fmt(p.overflow));}
 }
 if(s?.summary)line(card,'Summary · память (оценка)','≈ '+fmt(s.summary.tokens)+' · '+s.summary.position);
 if(s?.archive){line(card,'Chronicle / книга памяти · замещено',fmt(s.archive.covered));line(card,'Архив · экономия (оценка)',s.archive.estimated==null?'Не подтверждена':'≈ '+fmt(s.archive.estimated));line(card,'Архив · токены памяти','≈ '+fmt(s.archive.tokens));line(card,'Архив · пропущено томов',fmt(s.archive.skipped));if(s.archive.integrity){const i=s.archive.integrity;line(card,'Восстановленные исходники',fmt(i.fallbackIncluded)+' / '+fmt(i.fallbackRequired));if(i.fallbackMissing)line(card,'⚠ Не поместились в контекст',fmt(i.fallbackMissing));for(const issue of i.archiveIssues??[])card.append(el('p','panel-note',issue.volume.slice(0,12)+' · '+issue.reason+' · '+issue.surviving+' доступно / '+issue.missing+' удалено или исключено'));}for(const note of s.archive.notes??[])card.append(el('p','panel-note',note))}
 if(s){line(card,'Рекапы · вся история','≈ '+fmt(s.whole.recap));line(card,'Рекапы · вошедшие','≈ '+fmt(s.allocated.recap));line(card,'Prompt Regex · вся история','≈ '+fmt(s.whole.regex));line(card,'Prompt Regex · вошедшие','≈ '+fmt(s.allocated.regex));line(card,'Без рекапа · сохранён оригинал',fmt(s.missingRecaps));}
 card.append(el('p','panel-note','Положительное число — экономия, отрицательное — увеличение. Экономия уже учтена в оценке; не вычитается повторно.'));
 host.append(card);
}
function tokenizerAudit(host,t,last){
 if(t?.status!=='local-text')return;
 const card=el('section','panel-card');card.append(el('h3','','✧ Токены · состав запроса'));
 line(card,'Текст всех блоков',fmt(t.textTokens));line(card,'Токенизатор',t.engine);line(card,'Активная модель',t.model??'—');
 if(last){line(card,last.protocol==='anthropic'?'Некешированный вход последнего запроса (API)':'Вход последнего запроса (API)',fmt(last.usage?.prompt_tokens));line(card,'Модель / дата последнего запроса',last.model+' · '+new Date(last.startedAt).toLocaleString());card.append(el('p','panel-note','Это предыдущий запрос, а не точное измерение текущего снимка. Кеш, служебная упаковка и изменение истории могут влиять на сравнение.'))}
 const rows=t.blocks??[],details=el('details','panel-card');details.append(el('summary','','Блоки по размеру · '+rows.length));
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
 return {requestId:row.id??null,model:row.model,preset:row.preset??null,transport:row.transport??null,promptPostProcessing:row.promptPostProcessing??null,httpStatus:row.httpStatus??null,durationMs:row.durationMs??null,payloadBytes:row.payloadBytes??null,usage:row.usage??{},requestShape:row.shape??null,integrity:row.integrity??null,cacheUsageAudit:row.cacheUsageAudit??null,proxyCache:row.proxyCache??null,structure:{gateway:row.integrity?.provider?.structure??null,stored:row.integrity?.stored?.structure??null,fragment:row.integrity?.fragment??null},protocol:row.protocol,mode:row.mode,startedAt:row.startedAt,status:row.status,finish:row.finish??null,explicitFinish:row.integrity?.transport?.explicitFinish??null,endSignal:row.integrity?.transport?.endSignal??null,stopFields:row.shape?.stopFields??null,legacyStopCount:p.stopSequenceCount??null,outputLimits:limits,reasoningEffort:p.reasoning_effort??p.thinkingLevel??null,promptTokens:row.usage?.prompt_tokens??null,completionTokens:row.usage?.completion_tokens??null,reasoningTokens:row.usage?.reasoning_tokens??null,providerOutcome:row.providerOutcome??null,providerDiagnostic:row.providerDiagnostic??null,...(row.budget?.shadowKeysOfferStatus?{shadowKeysOfferStatus:row.budget.shadowKeysOfferStatus,shadowKeysOffered:row.budget.shadowKeysOffered??0}:{}),...(row.budget?.shadowKeyEligibility?{shadowKeyEligibility:row.budget.shadowKeyEligibility}:{}),...(row.shadowKeyDiagnostics?{shadowKeyDiagnostics:row.shadowKeyDiagnostics}:{})};
}
// Share the stored, content-free diagnostic, not the request or reply text.
function diagnosticHeading(tag,title,value,{label='Копировать диагностику',plain=false}={}){
 const heading=el(tag,'obs-copy-heading'),caption=el('span','',title),feedback=el('span','obs-copy-feedback');
 feedback.setAttribute('role','status');
 const copy=memoryCopyIcon(label,()=>plain?value():JSON.stringify(value(),null,2),feedback);
 copy.classList.add('obs-copy-icon');
 heading.append(caption,copy,feedback);
 return heading;
}
function stopDescription(d){
 if(d.stopFields===null)return d.legacyStopCount===null?'Не записано (старый журнал)':'Gemini · '+d.legacyStopCount+' (старый журнал)';
 const entries=Object.entries(d.stopFields);if(!entries.length)return 'Не переданы';
 return entries.map(([k,v])=>k+' · '+({present:'заданы',empty:'пусто',null:'null',invalid:'некорректный тип'}[v.state]??'неизвестно')+(v.count==null?'':' ('+v.count+')')).join(' · ');
}
function rowCard(row,host,{label=''}={}){
 const d=el('details','panel-card obs-request');d.dataset.requestId=row.id;const cache=Number.isSafeInteger(row.usage?.cached_tokens)&&row.usage.cached_tokens>=0?fmt(row.usage.cached_tokens)+' t':'—';d.append(diagnosticHeading('summary',(label?label+' · ':'')+row.model+(row.preset?.name?' · '+row.preset.name:'')+' · '+row.status+' · '+new Date(row.startedAt).toLocaleString()+' · вход '+fmt(row.usage?.prompt_tokens)+' · кеш '+cache,()=>completionDiagnostic(row)));
 let initialized=false;d.ontoggle=()=>{if(!d.open||initialized)return;initialized=true;
 const diagnostic=completionDiagnostic(row);
 line(d,'Пресет запроса',row.preset?.name??'Не записано');
 if(row.preset){line(d,'Ревизия пресета',row.preset.revision==null?'—':fmt(row.preset.revision));line(d,'SHA-256 пресета',row.preset.sha256??'Не записано');}
 line(d,'Максимум токенов ответа (HTTP)',Object.entries(diagnostic.outputLimits).map(([k,v])=>k+': '+fmt(v)).join(' · ')||'Не записано');
 line(d,'Протокол / режим',row.protocol+' / '+row.mode);if(row.transport==='silly-custom-wire')line(d,'Точка перехвата','SillyTavern Original Router · исходящее HTTP-тело');if(row.promptPostProcessing)line(d,'Prompt Post-Processing',row.promptPostProcessing);if(row.protocol==='gemini'){const settings=row.shape?.safetySettings;line(d,'Gemini safetySettings',settings?.length?settings.map(s=>s.category.replace('HARM_CATEGORY_','')+': '+s.threshold).join(' · '):'Не записано');}line(d,'Завершение (API)',row.finish??'Не записано');if(row.providerOutcome)line(d,'Результат провайдера',({structured_refusal:'Структурированный отказ',provider_block:'Блокировка провайдера',empty_response:'Пустой ответ'})[row.providerOutcome]??'Не записано');line(d,'Размер payload',fmt(row.payloadBytes)+' B');line(d,'Время',fmt(row.durationMs)+' ms');line(d,'Изображения',fmt(row.mediaCount));
 if(row.integrity){const i=row.integrity,t=i.transport;const tagNames={header:'header',ruOpen:'<ru>',ruClose:'</ru>',poseOpen:'pose +',poseClose:'pose −',recapOpen:'<en>',recapClose:'</en>',detailsClose:'</details>'};const tags=s=>s?Object.keys(tagNames).filter(k=>s[k]).map(k=>tagNames[k]).join(' · ')||'нет':'не записано';
  d.append(el('h4','','✧ Response Integrity'));
  line(d,'Ответ Gateway'+(i.fragment?' (фрагмент Continue)':''),fmt(i.provider?.chars)+' зн.');line(d,'Метки Gateway',tags(i.provider));line(d,'Метки сохранённого сообщения',tags(i.stored));
  const structureLabel=s=>{if(!s)return 'Не записано';const label=({complete:'RU / EN завершены',incomplete:'Неполная структура',malformed:'Нарушен порядок / баланс тегов','not-tagged':'Нет RU / EN разметки'})[s.status]??'Неизвестно';return [label,s.missing?.length?'нет: '+s.missing.join(' · '):'',s.malformed?.length?'ошибки: '+s.malformed.join(' · '):''].filter(Boolean).join(' · ');};
  line(d,'Структура Gateway',i.fragment?'Фрагмент Continue · оценивай сохранённый ответ':structureLabel(i.provider?.structure));line(d,'Структура сохранённого ответа',structureLabel(i.stored?.structure));
  line(d,'После regex',i.regexChanged==null?'не записано':i.regexChanged?'текст изменён':'без изменений');line(d,'Порции текста',fmt(i.emittedChunks));line(d,'Первая / последняя порция',fmt(i.firstDeltaMs)+' / '+fmt(i.lastDeltaMs)+' ms');line(d,'Передано = ответ Gateway',i.emittedMatchesResult==null?'не проверялось':i.emittedMatchesResult?'да':'нет');line(d,'Сохранение',fmt(i.saveMs)+' ms');
  if(t){line(d,'Байты тела ответа',fmt(t.receivedBytes));line(d,'События протокола',fmt(t.events));line(d,'HTTP / finish / конец чтения',fmt(t.httpMs)+' / '+fmt(t.finishMs)+' / '+fmt(t.endMs)+' ms');line(d,'Конец потока',t.endSignal??'не записано');line(d,'Явный finish_reason',t.explicitFinish?'да':'нет');if(t.nonStringContent)line(d,'Нестроковые content',fmt(t.nonStringContent));line(d,'Последние байты / событие',fmt(t.lastByteMs)+' / '+fmt(t.lastEventMs)+' ms');line(d,'Reasoning: события / символы',fmt(t.reasoningEvents)+' / '+fmt(t.reasoningChars));line(d,'Последнее reasoning',fmt(t.lastReasoningMs)+' ms');line(d,'Дополнительные поля text: события / символы',fmt(t.alternateTextEvents)+' / '+fmt(t.alternateTextChars));line(d,'Usage / прочие события',fmt(t.usageEvents)+' / '+fmt(t.emptyEvents));}
  d.append(el('p','panel-note','Метки — наблюдение, не проверка всех требований пресета. Нет новых запросов; текст и ключи в этой диагностике не сохраняются. В Original Router метрики тела относятся к ответу локального маршрутизатора.'));
 }
 line(d,'Stop Sequences',stopDescription(diagnostic));line(d,'Reasoning Effort',diagnostic.reasoningEffort??'Не записано');
 if(diagnostic.providerDiagnostic){const p=diagnostic.providerDiagnostic;line(d,'Символы основного текста / reasoning',fmt(p.textChars)+' / '+fmt(p.reasoningChars));line(d,'Символы альтернативных text',fmt(p.alternateTextChars));line(d,'Нестроковые content',fmt(p.nonStringContent));if(!row.integrity?.transport)line(d,'Байты ответа',fmt(p.receivedBytes));}
 for(const [k,v] of Object.entries(fields))line(d,row.protocol==='anthropic'&&k==='prompt_tokens'?'Вход без кеша (API)':row.protocol==='gemini'&&k==='completion_tokens'?'Выход (candidates)':v,fmt(row.usage?.[k]));
 if(row.protocol==='anthropic'){const parts=[row.usage?.prompt_tokens,row.usage?.cached_tokens,row.usage?.cache_creation_tokens];const sum=parts.every(n=>Number.isSafeInteger(n)&&n>=0)?parts.reduce((a,b)=>a+b,0):null;line(d,'Полный вход (расчёт)',fmt(Number.isSafeInteger(sum)?sum:null));}
 
 if(row.protocol==='openai'&&Number.isSafeInteger(row.usage?.reasoning_tokens)&&row.usage.completion_tokens>=row.usage.reasoning_tokens)line(d,'Выход без reasoning (расчёт)',fmt(row.usage.completion_tokens-row.usage.reasoning_tokens));
 const warning=reasoningBudgetNote(row.model,row.shape?.parameters?.reasoning_effort??row.shape?.parameters?.thinkingLevel,row.budget?.output);if(warning)d.append(el('p','panel-note',warning));
 const cacheDetails=el('details','panel-card');cacheDetails.append(el('summary','','Кеш и префикс'));line(cacheDetails,'Серия кеша',row.cacheFamily??'Старый журнал · без разделения');line(cacheDetails,'Совпавший префикс',row.prefix?.matched==null?'Нет предыдущего сравнения':fmt(row.prefix.matched)+' / '+fmt(row.prefix.currentUnits)+' блоков');line(cacheDetails,'Байты префикса',fmt(row.prefix?.bytes));cacheInspector(cacheDetails,row);d.append(cacheDetails);
 if(row.budget?.shadowKeysOfferStatus){
  const q=row.shadowKeyDiagnostics,status=({offered:'предложено', 'output-budget':'недостаточно резерва ответа','input-budget':'недостаточно места во входе','no-eligible-source':'нет подходящих источников','excluded-audit-type':'неподходящий вид аудита','preparation-error':'ошибка подготовки'})[row.budget.shadowKeysOfferStatus]??'неизвестно';
  line(d,'Теневые ключи · предложение',status+' · '+fmt(row.budget.shadowKeysOffered??0));
  const e=row.budget.shadowKeyEligibility;if(e){line(d,'Теневые ключи · подходят / проверено',fmt(e.eligible)+' / '+fmt(e.considered));line(d,'Не подошли · доступ или тип / источник',fmt(e.notPublicOrKind)+' / '+fmt(e.sourceShape));line(d,'Не подошли · цитата / дубль / оригинал',[e.recapOrRepair,e.covered,e.originalMismatch].map(fmt).join(' / '));}
  if(q){line(d,'Теневые ключи · получено / принято / сохранено',[q.returned,q.accepted,q.stored].map(v=>v==null?'—':fmt(v)).join(' / '));line(d,'Теневые ключи · состояние ответа',({missing:'поле отсутствует',empty:'пустой список',received:'получен список','invalid-type':'неверный тип',oversized:'слишком много ключей','output-limited':'ответ ограничен','malformed-optional-tail':'повреждён хвост ответа'})[q.response]??'неизвестно');}
 }
 if(row.budget)budgetCard(d,row.budget,row.savings,'Контекст и экономия',{collapsed:true});
 const actions=el('div','obs-bar');actions.append(button('JSON ↓',()=>download(diagnostic)));d.append(actions,reportHelp('request'));
 };host.append(d);return d;
}
function cacheInspector(host,row){
 const card=el('section','obs-cache-detail');
 const u=row.usage??{},d=row.cacheDetail;
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 const total=row.protocol==='anthropic'?[u.prompt_tokens,u.cached_tokens,u.cache_creation_tokens].every(valid)?u.prompt_tokens+u.cached_tokens+u.cache_creation_tokens:null:u.prompt_tokens;
 const proxy=row.proxyCache??{};line(card,'Прочитано из кеша · HTTP',fmt(proxy.readTokens));line(card,'Записано в кеш · HTTP',fmt(proxy.writeTokens));line(card,'Стоимость · HTTP',typeof proxy.costUsd==='number'?'USD '+String(proxy.costUsd):'—');
 line(card,'Доля кеша прошлого запроса',valid(total)&&total>0&&valid(u.cached_tokens)?fmt(Math.round(1000*u.cached_tokens/total)/10)+'%':'—');
 line(card,'ID запроса',row.id);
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
 const shape=row.shape,result={Модель:row.model,Протокол:row.protocol,Режим:row.mode,Результат:row.status,'Контекст (лимит)':row.budget?.context??'не записано','Вход (оценка)':row.budget?.estimated??'не записано','Резерв ответа':row.budget?.output??'не записано','Байты запроса':row.payloadBytes,'Изображения':row.mediaCount};if(row.promptPostProcessing)result['Prompt Post-Processing']=row.promptPostProcessing;if(row.preset){result['Пресет запроса']=row.preset.name;result['SHA-256 пресета']=row.preset.sha256??'не записано';result['Ревизия пресета']=row.preset.revision??'—';}
 if(shape){result['Stop Sequences']=stopDescription(completionDiagnostic(row));if(shape.safetySettings)result.safetySettings=shape.safetySettings.map(s=>s.category+': '+s.threshold).join(' · ');Object.assign(result,shape.parameters,{'Первая роль':shape.first??'нет','Последняя роль':shape.last??'нет','Пустые сообщения':shape.empty,'Соседние одинаковые роли':shape.adjacentSameRole,'Отдельный system':shape.systemInstruction});for(const [k,v] of Object.entries(shape.roles))result['Роль '+k]=v}
 return result;
}
function currentValues(s,common){
 const p=selectedConnection(s.id),settings={...(s.spectrum??{}),...(!s.assistant?common??{}:{output:common?.output??s.spectrum?.output??4096})};
 const v={Модель:p?.model??'ручной режим',Профиль:p?.name??'нет',Протокол:p?.selection?.protocol??'авто / ручной',Пресет:s.assistant?'Assistant':settings.preset??'встроенный',Контекст:settings.context??100000,'Резерв ответа':settings.output??4096,Сообщений:s.messages,Streaming:p?.stream!==false,Usage:p?.usage===true,Media:p?.media===true,'Prompt Post-Processing':p?.promptPostProcessing??'none'};
 for(const k of ['temperature','top_p','frequency_penalty','presence_penalty','reasoning'])v[k]=p?.[k]|| (p?.[k]===0?0:k==='reasoning'?'Авто · настройки провайдера':'не отправляется');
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
  a.onchange=b.onchange=actual;const bar=el('div','obs-bar');bar.append(button('Фактические запросы',actual),button('Текущие настройки',now),button('Копировать сравнение',async()=>{try{await navigator.clipboard.writeText(JSON.stringify(exportData,null,2));status.textContent='Сравнение скопировано'}catch{status.textContent='Не удалось скопировать; используй экспорт'}}),button('Экспорт сравнения',()=>download(exportData)));selectors.after(bar,reportHelp('ab'));actual();
 }catch(e){status.textContent=e.message}
}
export function mountObservatory(parent,story){
 const root=el('section','obs-view'),status=el('p','panel-note'),bar=el('div','obs-bar'),body=el('div','obs-body'),exports=el('details','panel-card obs-exports');exports.append(el('summary','','Экспорт технических отчётов'),el('p','panel-note','Экспорт локальный: отчёт сам никуда не отправляется. Перед передачей даже числового отчёта проверь названия, адреса и другие метаданные.'));root.append(bar,status,body,exports);parent.append(root);
 const runtimeStatus=el('p','panel-note');runtimeStatus.setAttribute('role','status');
 const pauseStatus=el('p','panel-note');pauseStatus.setAttribute('role','status');
 let paused=null,pauseBusy=false;
 async function pauseRequest(value){
  const init={headers:{'X-Starlight-Import':'1'},signal:AbortSignal.timeout(5000)};
  if(value!==undefined){init.method='POST';init.headers['Content-Type']='application/json';init.body=JSON.stringify({action:'background-pause',paused:value});}
  const r=await fetch('/api/runtime-watch',init);if(!r.ok)throw Error('HTTP '+r.status);const v=await r.json();if(typeof v.backgroundPaused!=='boolean')throw Error('Обнови сервер');
  paused=v.backgroundPaused;pauseStatus.textContent=paused?'Фоновые задачи приостановлены до возобновления или перезапуска.':'Фоновые задачи работают.';pauseButton.textContent=paused?'Возобновить фоновые задачи':'Приостановить фоновые задачи';
 }
 const pauseButton=button('Проверить фоновые задачи',async()=>{
  if(pauseBusy)return;pauseBusy=true;pauseButton.disabled=true;
  try{await pauseRequest(paused===null?undefined:!paused)}catch(e){paused=null;pauseButton.textContent='Проверить фоновые задачи';pauseStatus.textContent='Не удалось подтвердить состояние. '+e.message}
  finally{pauseBusy=false;pauseButton.disabled=false}
 });
 exports.append(el('h3','','✧ Диагностика фоновых задач'),el('p','panel-note','Временный тест: остановить прединдексацию источников, индекс библиотеки и необязательный подсчёт точности кеша. Существующие индексы, Хроника, аудит и обычная генерация не отключаются. Холодный поиск может стать медленнее; после перезапуска режим выключается.'),pauseButton,pauseStatus);
 exports.addEventListener('toggle',()=>{if(exports.open&&paused===null&&!pauseBusy)void pauseButton.click()});
 const directLabel=el('label','setting-toggle','Прямая генерация · совместимость'),directToggle=el('input'),directStatus=el('p','panel-note');directToggle.type='checkbox';directToggle.checked=directGenerationEnabled();directToggle.setAttribute('aria-label','Прямая генерация · совместимость');directLabel.append(directToggle);directStatus.setAttribute('role','status');
 directToggle.onchange=()=>{try{setDirectGeneration(directToggle.checked);directStatus.textContent=directToggle.checked?'✧ Прямой режим для следующих запросов.':'✧ Фоновая генерация восстановлена.'}catch(e){directToggle.checked=directGenerationEnabled();directStatus.textContent='Не удалось сохранить режим.'}};
 exports.append(directLabel,el('p','panel-note','Временный тест старого режима обычных ответов и свайпов. Stop сразу обрывает локальный запрос без ожидания подтверждения; закрытие вкладки или потеря связи может прервать оплаченный ответ. Хроника, память, Recovery Vault, защита от дублей и Имперсонейт не меняются. Действует со следующего запроса; можно выключить в любой момент.'),directStatus);
 exports.append(button('Скачать диагностику зависаний',async()=>{
  try{const r=await fetch('/api/runtime-watch',{headers:{'X-Starlight-Import':'1'},signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('HTTP '+r.status);download(await r.json(),'starlight-runtime-watch.json');runtimeStatus.textContent='Локальная диагностика сохранена.'}catch{runtimeStatus.textContent='Сервер не ответил. Повтори после восстановления.'}
 }),el('p','panel-note','Последние задержки интерфейса, сервера и синхронизации моделей. Только числовые метаданные и тип операции; без истории и ключей.'),runtimeStatus);

 const trace=el('section','panel-card obs-console-trace'),label=el('label','setting-toggle','Включить Console Trace'),toggle=el('input'),traceStatus=el('p','panel-note');toggle.type='checkbox';toggle.checked=consoleTraceEnabled();toggle.setAttribute('aria-label','Включить Console Trace');label.append(toggle);traceStatus.setAttribute('role','status');trace.append(label,el('p','panel-note','Выводит текст запроса и ответа в терминал сервера. Может содержать приватный текст истории. Включай только на время диагностики. Медленный терминал не блокирует генерацию; при переполнении буфера часть вывода может быть пропущена.'),traceStatus);root.insertBefore(trace,body);
 toggle.onchange=()=>{try{setConsoleTrace(toggle.checked);traceStatus.textContent=toggle.checked?'✧ Console Trace включён для подключений':'Console Trace выключен'}catch(error){toggle.checked=consoleTraceEnabled();traceStatus.textContent=error.message}};
 let all=false,seq=0,contextHost=null,contextTicket=0,contextBusy=false;
 function paintLocalContext(){
  if(!contextHost?.isConnected||all||!story)return;
  const finish=panelPaint(contextHost);contextHost.replaceChildren();
  const matching=current?.id===story.id&&current?.revision===story.revision&&local;
  if(matching){budgetCard(contextHost,local.budget,local.savings,'Текущий локальный контекст',{preset:local.preset??{name:null},copyAll:true,blocked:local.blocked});contextHost.append(reportHelp('context'));if(local.tokenization?.status==='local-text'){const t=el('details','panel-card');t.append(el('summary','','Точная локальная токенизация'));let mounted=false;t.ontoggle=()=>{if(t.open&&!mounted){mounted=true;tokenizerAudit(t,matching.tokenization,null)}};contextHost.append(t)}}
  else {const card=el('section','panel-card');card.append(el('h3','','Текущий локальный контекст'),el('p','panel-note',contextBusy?'Локальный расчёт…':'Нет снимка запроса. Нажми «Рассчитать контекст».'));contextHost.append(card)}
  finish();
 }
 const refresh=async()=>{const n=++seq;status.textContent='Чтение локального журнала…';try{
 const data=await get('',all?null:story?.id);if(!root.isConnected||n!==seq)return;
 const finish=panelPaint(body);status.textContent='Последние '+data.retained+' записей · максимум 500 на сервере';body.replaceChildren();
 // Keep this control above the expanded context, including when the in-memory capture is absent.
 const group=el('section','panel-card obs-payload-inline'),area=el('textarea',''),note=el('p','panel-note','Содержит историю и может содержать изображения. Не публикуй без проверки. Ключ в тело не записан.'),result=el('div','obs-payload-result'),feedback=el('p','panel-note');
 result.hidden=true;feedback.setAttribute('role','status');area.readOnly=true;area.rows=12;area.setAttribute('aria-label','Фактическое тело запроса');
 const unavailable=!story?'Открой историю, чтобы посмотреть её payload.':all?'Переключись на текущую историю, чтобы посмотреть её payload.':!data.payloadAvailable?'В этом сеансе ещё нет сохранённого HTTP-запроса. После следующей генерации нажми «Обновить».':'';
 feedback.textContent=unavailable;feedback.hidden=!unavailable;
 const show=button('Показать последний payload',async()=>{
  if(!result.hidden){result.hidden=true;show.textContent='Показать последний payload';return}
  if(unavailable){feedback.hidden=false;return}
  show.disabled=true;
  try{const p=await get('/payload',story.id);if(!group.isConnected||n!==seq)return;area.value=p.body;feedback.hidden=true;result.hidden=false;show.textContent='Скрыть последний payload'}
  catch(e){if(group.isConnected&&n===seq){feedback.textContent=e.message;feedback.hidden=false}}
  finally{show.disabled=false}
 });
 result.append(note,reportHelp('payload'),area,button('Скачать payload JSON',()=>{const u=URL.createObjectURL(new Blob([area.value],{type:'application/json'})),a=el('a');a.href=u;a.download='starlight-payload.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}));
 group.append(show,result,feedback);body.append(group);
 if(story&&!all){
  const capture=el('section','panel-card'),captureStatus=el('p','panel-note');
  captureStatus.setAttribute('role','status');
  const rawApi=async(op,method='GET')=>{
   const q=new URLSearchParams({story:story.id,op});
   const r=await fetch('/api/observatory/raw-response?'+q,{method,headers:{'X-Starlight-Import':'1'},cache:'no-store'});
   if(!r.ok)throw Error('HTTP '+r.status);
   return r.json();
  };
  function paintRaw(v){
   if(!capture.isConnected)return;
   captureStatus.textContent=v.available?'✧ Ответ перехвачен · '+v.id:v.pending?'Ожидание ответа…':v.armed?'✧ Перехват вооружён · следующий JSON-ответ':'Перехват выключен';
   saveRaw.disabled=!v.available;armRaw.disabled=!!(v.armed||v.pending);clearRaw.disabled=!(v.armed||v.pending||v.available);
  }
  const armRaw=button('Перехватить следующий JSON-ответ',async()=>{armRaw.disabled=true;try{paintRaw(await rawApi('arm','POST'))}catch(e){captureStatus.textContent=e.message;armRaw.disabled=false}});
  const clearRaw=button('Очистить / отменить перехват',async()=>{try{paintRaw(await rawApi('clear','POST'))}catch(e){captureStatus.textContent=e.message}});
  const saveRaw=button('Скачать исходный HTTP-ответ',async()=>{
   saveRaw.disabled=true;
   try{
    const data=await rawApi('download');
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=el('a');
    a.href=url;a.download='starlight-raw-response-'+data.id+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    captureStatus.textContent='✧ Исходный ответ экспортирован · '+data.id;
   }catch(e){captureStatus.textContent=e.message}finally{saveRaw.disabled=false}
  });
  armRaw.disabled=clearRaw.disabled=saveRaw.disabled=true;
  capture.append(el('h3','','✧ Raw HTTP Response'),el('p','panel-note','Один следующий ответ текущей истории · OpenAI-compatible, Streaming OFF, без Original Custom Router. Хранится только в оперативной памяти до очистки, нового перехвата или перезапуска. Может содержать приватный текст и дополнительные данные провайдера; проверь файл перед отправкой.'),armRaw,saveRaw,clearRaw,reportHelp('raw'),captureStatus);
  body.append(capture);
  rawApi('status').then(paintRaw).catch(e=>{captureStatus.textContent='Перехват недоступен · '+e.message});
 }

 const latestNarrative=data.rows.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));
 const latestAudit=data.rows.find(r=>r.mode==='memory-auditor');
 const shadowAudits=data.shadowAuditRows??data.rows.filter(r=>r.mode==='memory-auditor'&&r.budget?.shadowKeysOfferStatus&&r.budget.shadowKeysOfferStatus!=='excluded-audit-type').slice(0,12);
 const latestShadowAudit=shadowAudits[0];
 contextHost=null;if(story&&!all){contextHost=el('div','obs-local-context');body.append(contextHost);paintLocalContext();}
 if(latestNarrative)rowCard(latestNarrative,body,{label:'Последний ответ'});
 if(latestAudit&&latestAudit.id!==latestNarrative?.id)rowCard(latestAudit,body,{label:'Последний аудит памяти'});
 if(latestShadowAudit){
  const card=el('section','panel-card');card.append(el('h3','','✧ Теневые ключи · диагностика аудита'));
  card.append(el('p','panel-note','Обычные аудиты отдельно от разбора карантина. Только сохранённые технические отчёты, без новых запросов и текста истории.'));
  if(latestShadowAudit.id!==latestAudit?.id)rowCard(latestShadowAudit,card,{label:'Последний обычный аудит с экспериментом'});
  card.append(button('Скачать диагностику теневых ключей',()=>download({format:'Starlight Shadow Key Diagnostics v1',rows:shadowAudits.map(completionDiagnostic)},'starlight-shadow-key-diagnostics.json')));
  body.append(card);
 }
 const totals=el('details','panel-card');totals.append(el('summary','','Расход токенов · '+data.retained+' записей'));
 for(const [schema,t] of Object.entries(data.totals)){totals.append(el('h4','',schema+' · '+t.requests+' запросов'));line(totals,'Сохранено / вспом. / ошибки / прочие',t.saved+' / '+(t.completed??0)+' / '+t.errors+' / '+t.unfinished);for(const [k,v] of Object.entries(fields)){const a=t.fields[k];line(totals,v,a.known?fmt(a.sum)+' ('+a.known+'/'+t.requests+')':'—')}}body.append(totals);

 const history=el('details','panel-card obs-history'),seen=new Set([latestNarrative?.id,latestAudit?.id,latestShadowAudit?.id].filter(Boolean)),older=data.rows.filter(r=>!seen.has(r.id));history.append(el('summary','','Другие запросы · '+older.length));let historyMounted=false;history.ontoggle=()=>{if(!history.open||historyMounted)return;historyMounted=true;for(const row of older)rowCard(row,history)};body.append(history);
 const tools=el('details','panel-card obs-advanced');tools.append(el('summary','','Расширенная диагностика'));const comparison=el('details','panel-card');comparison.append(el('summary','','Сравнить запросы A/B'));let compared=false;comparison.ontoggle=()=>{if(comparison.open&&!compared){compared=true;void mountComparison(comparison,story)}};tools.append(comparison,button('Экспорт числового журнала',()=>download(data)),reportHelp('journal'));body.append(tools);finish();

 }catch(e){if(n===seq)status.textContent=e.message}};
 bar.append(button('↻ Обновить',refresh),button('Все запросы / эта история',()=>{all=!all;refresh()}));
 exports.append(button('✧ Экспорт диагностики кеша · TXT',async()=>{
  try{
   const data=await get('',story?.id);
   const rows=data.rows.filter(r=>['send','reply','regenerate','continue','opening'].includes(r.mode)).slice(0,30).map(r=>({
    id:r.id,startedAt:r.startedAt,mode:r.mode,status:r.status,model:r.model,protocol:r.protocol,route:r.route,httpStatus:r.httpStatus,
    usage:r.usage,cache:r.cache,cacheDetail:r.cacheDetail,cachePrecision:r.cachePrecision,cacheUsageAudit:r.cacheUsageAudit,
    prefix:r.prefix,successComparison:r.successComparison,proxyCache:r.proxyCache,explicitCache:r.explicitCache,shape:r.shape,transport:r.transport
   }));
   const report={format:'Starlight Cache Diagnostics v1',exportedAt:new Date().toISOString(),notes:['No provider requests made by export','No payload or story text included','Successful baseline is process-local and requires observed HTTP 2xx and saved/completed status','Missing fields are unknown, not zero'],rows};
   const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'text/plain;charset=utf-8'})),link=el('a');link.href=url;link.download='starlight-cache-diagnostics.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   status.textContent='Диагностика кеша экспортирована · '+rows.length+' записей';
  }catch(e){status.textContent=e.message}
 }),reportHelp('cache'));
 if(story)exports.append(button('✧ Экспорт структуры HTTP · TXT',async()=>{
   try{
    const data=await get('',story.id),modes=['send','reply','regenerate','continue','opening'];
    let snapshot=null,source='local-swipe-preview';
    if(data.payloadAvailable&&data.rows.some(r=>r.id===data.payloadId&&modes.includes(r.mode))){
     try{const p=await get('/payload',story.id);if(p.id===data.payloadId){snapshot=p;source='sent-http'}}catch{}
    }
    if(!snapshot){
     const {currentStory,macroRuntime}=await import('./narrative.js'),active=currentStory();
     if(!active||active.id!==story.id)throw Error('Чат изменился');
     const connection=await narrativeConnection(active);if(!connection)throw Error('Нет подключения');
     const {magic}=previewSwipeMagic(active);
     const response=await fetch('/api/observatory/preview-swipe',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({story:active.id,revision:active.revision,connection,magic,macroRuntime:macroRuntime()})});
     if(!response.ok)throw Error('Локальная сборка недоступна · HTTP '+response.status);
     snapshot=await response.json();
     if(currentStory()?.id!==active.id||currentStory()?.revision!==active.revision)throw Error('Чат изменился');
    }
    const payload=JSON.parse(snapshot.body),compiled=Array.isArray(snapshot.compiled)?snapshot.compiled:[],protocol=snapshot.protocol;
    const turns=protocol==='gemini'?payload.contents:payload.messages;
    const texts=u=>{const p=u?.parts??u?.content??u;return typeof p==='string'?[p]:Array.isArray(p)?p.flatMap(x=>typeof x?.text==='string'?[x.text]:[]):[]};
    const bytes=s=>new TextEncoder().encode(s).length;
    const safeRole=r=>['system','user','assistant','model','tool','developer'].includes(r)?r:'other';
    const describe=(u,index)=>{const t=texts(u),joined=t.join('\n\n'),parts=u?.parts??u?.content;
     const exactCompiled=compiled.flatMap((m,i)=>typeof m.content==='string'&&m.content===joined?[{index:i,role:safeRole(m.role)}]:[]).slice(0,20);
     const markers=['[Start a new chat]','[New Chat]','[New chat]','[Start a new chat with the character]'];
     return {index,role:safeRole(u?.role),bytes:bytes(JSON.stringify(u)),textChars:t.reduce((n,s)=>n+s.length,0),parts:Array.isArray(parts)?parts.map(p=>({kind:typeof p?.text==='string'?'text':p?.inlineData||p?.image_url?'image':'other',chars:typeof p?.text==='string'?p.text.length:null})):null,empty:!joined.trim(),knownMarker:markers.includes(joined.trim())?joined.trim():null,exactCompiled};
    };
    const row=data.rows.find(r=>r.id===snapshot.id),g=payload.generationConfig??{},numeric=o=>Object.fromEntries(Object.entries(o).filter(([k,v])=>['maxOutputTokens','max_tokens','max_completion_tokens','temperature','topP','top_p','topK','frequencyPenalty','presencePenalty','frequency_penalty','presence_penalty','stream','candidateCount','seed'].includes(k)&&['number','boolean'].includes(typeof v)));
    const report={format:'Starlight HTTP Structure v1',source,providerSent:source==='sent-http',transport:snapshot.transport,protocol,route:snapshot.route,post:snapshot.post,topLevelFields:Object.keys(payload),system:payload.systemInstruction?describe({role:'system',parts:payload.systemInstruction.parts},0):null,turns:(Array.isArray(turns)?turns:[]).map(describe),parameters:{...numeric(payload),...numeric(g),thinkingLevel:['low','medium','high','minimal'].includes(g.thinkingConfig?.thinkingLevel)?g.thinkingConfig.thinkingLevel:null},audit:row?{mode:row.mode,usage:row.usage,prefix:row.prefix,cacheDetail:row.cacheDetail}:null,notes:['No new provider request','No story text or credentials included','Local preview is a swipe simulation, not historical HTTP','Exact compiled matches are indices, not source IDs']};
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'text/plain;charset=utf-8'})),link=el('a');link.href=url;link.download='starlight-http-structure.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    status.textContent='Структура экспортирована · '+(source==='sent-http'?'отправленный HTTP':'локальный свайп, без отправки');
   }catch(e){status.textContent=e.message}
 }),reportHelp('http'));
 async function calculateContext(){
  if(!root.isConnected||!story||current?.id!==story.id||current?.revision!==story.revision||contextBusy)return;
  const ticket=++contextTicket;contextBusy=true;contextButton.disabled=true;paintLocalContext();
  try{await refreshOrbitContext()}finally{
   if(ticket===contextTicket){contextBusy=false;contextButton.disabled=false;if(root.isConnected)paintLocalContext()}
  }
 }
 const contextButton=button('Рассчитать контекст',()=>void calculateContext());
 if(story)bar.append(contextButton);
 // The journal and panel loader must never wait for a full compiler/tokenizer pass.
 // Repaint just the context section when the local calculation is ready.
 return (async()=>{await refresh();if(root.isConnected&&story&&current?.id===story.id&&current?.revision===story.revision&&!local)void calculateContext()})();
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
 const toolbar=el('div','quick-prompt-tools');toolbar.append(copy,save);tabs.append(saved,preview);body.append(tabs,note,reportHelp('prompt'),feedback,area,toolbar);dialog.append(top,body);document.body.append(dialog);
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


// Copy the entire saved active branch, not the historical request or the virtual reader window.
function historyCopyCard(story){
 const card=el('section','panel-card'),status=el('p','panel-note'),area=el('textarea','');
 status.setAttribute('role','status');area.hidden=true;area.readOnly=true;area.rows=6;area.style.width='100%';area.setAttribute('aria-label','Текст всей истории');
 const copy=button('Копировать всю историю',async()=>{
  copy.disabled=true;status.textContent='Чтение всей истории…';area.hidden=true;area.value='';
  try{
   const transcript=fetch('/api/stories/'+encodeURIComponent(story.id)+'/txt?revision='+encodeURIComponent(story.revision),{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.text()});
   let copied=false;
   // Promise-backed clipboard items preserve the original click activation during large exports.
   if(typeof ClipboardItem==='function'&&typeof navigator.clipboard?.write==='function'){
    try{await navigator.clipboard.write([new ClipboardItem({'text/plain':transcript.then(t=>new Blob([t],{type:'text/plain'}))})]);copied=true}catch{}
   }
   const value=await transcript;
   if(!copied){try{await navigator.clipboard.writeText(value);copied=true}catch{}}
   if(copied){status.textContent='✧ Вся история скопирована';return}
   area.value=value;area.hidden=false;area.focus();area.select();status.textContent='Буфер обмена недоступен · текст выделен для ручного копирования';
  }catch(e){status.textContent='Не удалось прочитать историю · '+e.message}
  finally{copy.disabled=false}
 });
 const downloads=el('div','history-export-actions');
 for(const [label,format,withMemory] of [['Скачать всю историю · JSON','json',false],['Скачать всю историю · ZIP','zip',false],['Скачать историю и память · JSON','json',true],['Скачать историю и память · ZIP','zip',true]]){
  downloads.append(button(label,()=>{
   const url='/api/stories/'+encodeURIComponent(story.id)+'/history-export?revision='+encodeURIComponent(story.revision)+'&format='+format+'&memory='+(withMemory?'1':'0')+'&instance='+encodeURIComponent(document.querySelector('meta[name="starlight-instance"]')?.content??'');
   // Let the browser stream directly to Downloads, without constructing a
   // large Blob on a mobile device or losing the original click activation.
   const link=el('a');link.href=url;link.download='starlight-history-'+story.id+'-r'+story.revision+(withMemory?'-memory':'')+'.'+format;document.body.append(link);link.click();link.remove();
   status.textContent='Запрошена загрузка '+(withMemory?'истории и памяти':'истории')+' · '+format.toUpperCase();
  }));
 }
 card.append(copy,el('p','panel-note','Копирование: с первого до последнего сообщения · только выбранные варианты · обычный текст.'),downloads,el('p','panel-note','Экспорт: все сообщения и свайпы, исходники и номера ревизий. ZIP содержит тот же JSON в сжатом виде. Данные остаются на твоём устройстве.'),status,area);return card;
}
export function openMessageItemization(row,story=null){
  document.getElementById('message-itemization')?.close();
  const dialog=el('dialog','message-itemization');dialog.id='message-itemization';dialog.setAttribute('aria-labelledby','message-itemization-title');
  const top=el('div','panel-top'),title=el('h2','','✧ Prompt Itemization');title.id='message-itemization-title';
  const close=button('×',()=>dialog.close());close.className='quick-prompt-close';close.setAttribute('aria-label','Закрыть');top.append(title,close);
  const body=el('div','message-itemization-body'),identity=el('section','panel-card'),content=el('div','message-itemization-content'),note=el('p','panel-note','Чтение сохранённого запроса…');
  identity.append(el('h3','','Сообщение #'+(row.id+1)+' · вариант '+(Math.max(0,(row.valid??[]).indexOf(row.chosen))+1)));
  line(identity,'Модель',row.model||'Не записана');line(identity,'Дата сообщения',row.date?new Date(row.date).toLocaleString():'—');
  if(row.generationPreset)line(identity,'Пресет',row.generationPreset.name);
  if(row.generationIdentity?.persona)line(identity,'Персона',row.generationIdentity.persona+(row.generationIdentity.facet?' · '+row.generationIdentity.facet:''));
  if(Number.isFinite(row.generationMs))line(identity,'Время генерации',(row.generationMs/1000).toFixed(1)+' с');
  body.append(identity);if(story?.id&&Number.isSafeInteger(story.revision))body.append(historyCopyCard(story));body.append(note,content);dialog.append(top,body);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  function paint(record){
   if(!dialog.open||!dialog.isConnected)return;
   content.replaceChildren();
   note.textContent=record?'Исторический снимок выбранного запроса. Локальные оценки и usage провайдера показаны раздельно.': 'Полный исторический снимок недоступен. Показаны только сохранённые метаданные этого сообщения; текущий промпт не подставляется.';
   const usage=record?.usage??row.usage??{},card=el('section','panel-card');card.append(diagnosticHeading('h3','✧ API · фактический расход',()=>completionDiagnostic(record??{id:row.auditId,model:row.model,startedAt:row.date,finish:row.finishReason,usage,preset:row.generationPreset,durationMs:row.generationMs})));
   if(record?.protocol)line(card,'Протокол',record.protocol);
   if(record?.geminiPartsMode)line(card,'Gemini Parts',record.geminiPartsMode);
   for(const [k,label] of Object.entries(fields))line(card,record?.protocol==='anthropic'&&k==='prompt_tokens'?'Вход без кеша (API)':label,fmt(usage[k]));
   line(card,'Причина завершения',record?.finish??row.finishReason??'—');content.append(card);
   if(!record?.budget)return;
   const b=record.budget,layers=b.layers??{},parts=Object.entries({archive:'Chronicle',verified:'Genesis / Anima',summary:'Summary',worldPulse:'World Pulse',psyche:'Psyche',recall:'Deep Archive',history:'История чата',fallback:'Восстановленные оригиналы',draft:'Ввод',other:'Пресет, лор и прочее'}).filter(([k])=>Number.isFinite(layers[k])&&layers[k]>=0);
   const palette=['#a99bc7','#88b9c9','#cf9fab','#bea97b','#8695bc','#89ba9d','#b5a19a','#9db6cc','#d0a090'];
   const chart=el('section','panel-card itemization-chart');chart.append(el('h3','','✧ Состав контекста · оценка'));
   const total=parts.reduce((s,[k])=>s+layers[k],0);
   if(total>0){const bar=el('div','itemization-bar');bar.setAttribute('aria-hidden','true');
    parts.forEach(([k,label],i)=>{const color=palette[i%palette.length];if(layers[k]>0){const seg=el('span','');seg.style.flex=String(layers[k]);seg.style.background=color;bar.append(seg)}const legend=el('div','obs-line itemization-legend'),name=el('span','',label),dot=el('i','');dot.style.background=color;name.prepend(dot);legend.append(name,el('span','','≈ '+fmt(layers[k])));chart.append(legend)});chart.insertBefore(bar,chart.children[1]??null);
   }
   line(chart,'Всего в промпте (оценка)','≈ '+fmt(b.estimated));line(chart,'Максимальный вход',fmt(b.available));line(chart,'Контекст модели',fmt(b.context));line(chart,'Резерв ответа',fmt(b.output));line(chart,'История · вошло / исключено',fmt(b.kept)+' / '+fmt(b.dropped));line(chart,'Токенизатор',b.tokenizer??b.method??'—');content.append(chart);
   if(record.savings)budgetCard(content,b,record.savings,'✧ Экономия и целостность архива',{savingsOnly:true,collapsed:true});
  }
  if(!row.auditId){paint(null);return}
  fetch('/api/observatory/record?audit='+encodeURIComponent(row.auditId),{headers:{'X-Starlight-Import':'1'}}).then(async r=>r.ok?await r.json():null).then(v=>paint(v?.id===row.auditId&&v.status==='saved'?v:null)).catch(()=>paint(null));
 }

 // Copy only the loaded historical snapshot, never recompile or refetch it.
 function memoryCopyIcon(label,value,feedback){
  const control=button('',async()=>{});
  control.className='memory-copy-icon';control.title=label;control.setAttribute('aria-label',label);
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.5');svg.setAttribute('stroke-linejoin','round');
  for(const [x,y] of [[8,8],[3,3]]){const p=document.createElementNS(ns,x===8?'rect':'path');if(x===8){for(const [k,v] of Object.entries({x,y,width:12,height:13,rx:2}))p.setAttribute(k,v)}else p.setAttribute('d','M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1');svg.append(p)}
  control.append(svg);
  control.onclick=async e=>{
   e.preventDefault();e.stopPropagation();
   const text=value();let copied=false;
   try{await navigator.clipboard.writeText(text);copied=true}catch{}
   if(!copied&&control.isConnected){
    const area=el('textarea','memory-copy-fallback');area.value=text;area.readOnly=true;(control.closest('dialog')??document.body).append(area);
    try{area.focus({preventScroll:true});area.select();copied=document.execCommand('copy')}catch{}finally{area.remove();control.focus({preventScroll:true})}
   }
   if(!control.isConnected)return;
   feedback.textContent=copied?'Скопировано · '+label.replace(/^Копировать /,''):'Не удалось скопировать. Попробуй снова.';
   control.classList.toggle('is-copied',copied);
  };
  return control;
 }
 // The constellation is a local reader for immutable per-variant memory text.
 export function openMemoryDelivery(story,row,message){
  if(!story||!message)return;
  document.getElementById('memory-delivery')?.close();
  const dialog=el('dialog','memory-delivery-dialog');dialog.id='memory-delivery';dialog.setAttribute('aria-labelledby','memory-delivery-title');
  const top=el('div','panel-top'),title=el('h2','','✧ Memory Constellation');title.id='memory-delivery-title';
  const close=button('×',()=>dialog.close());close.className='quick-prompt-close';close.setAttribute('aria-label','Закрыть');top.append(title,close);
  const body=el('div','message-itemization-body'),meta=el('p','panel-note','Сообщение #'+(row.id+1)+' · вариант '+(Math.max(0,(row.valid??[]).indexOf(row.chosen))+1)+' · '+(row.model||'Модель не записана'));
  const note=el('p','panel-note','Чтение исторических воспоминаний…'),content=el('div','message-itemization-content');
  const feedback=el('p','memory-copy-feedback');feedback.setAttribute('role','status');
  body.append(meta,note,content);dialog.append(top,feedback,body);document.body.append(dialog);
  const controller=new AbortController();dialog.addEventListener('close',()=>{controller.abort();dialog.remove()},{once:true});dialog.showModal();
  // Temporary local diagnostic export, independent of the selected swipe's
 // individual snapshot. Keep the user on the same variant and revision.
 const compare=el('section','panel-card'),compareStatus=el('p','panel-note'),compareArea=el('textarea','');
 compareStatus.setAttribute('role','status');compareArea.hidden=true;compareArea.readOnly=true;compareArea.rows=6;compareArea.style.width='100%';compareArea.setAttribute('aria-label','Сравнение выбранных вариантов и памяти');
 const valid=Array.isArray(row.valid)&&row.valid.length?row.valid:[0],selection=el('input','');selection.type='text';selection.placeholder='Например: 2, 7';selection.setAttribute('aria-label','Номера свайпов для сравнения');selection.autocomplete='off';
 const selectionNote=el('p','panel-note','Можно выбрать до пяти любых свайпов · номера от 1 до '+valid.length+' как в счётчике сообщения.');
 let comparisonText='';
 const saveComparison=button('Скачать JSON',()=>{if(!comparisonText)return;const url=URL.createObjectURL(new Blob([comparisonText],{type:'application/json'})),a=el('a');a.href=url;a.download='starlight-swipe-comparison.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 saveComparison.hidden=true;
 async function copySelected(variants=null){
  copyComparison.disabled=copyOlder.disabled=copyCurrent.disabled=selection.disabled=true;saveComparison.hidden=true;compareArea.hidden=true;compareArea.value='';comparisonText='';compareStatus.textContent='Чтение сохранённых вариантов…';
  try{
   const q=new URLSearchParams({story:story.id,revision:String(story.revision),message});if(variants!==null)q.set('variants',variants.join(','));
   const pending=fetch('/api/memory-swipe-comparison?'+q,{headers:{'X-Starlight-Import':'1'},cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(!Array.isArray(data.variants))throw Error('Некорректное сравнение');return {data,text:JSON.stringify(data,null,2)}});
   let copied=false;
   if(typeof ClipboardItem==='function'&&typeof navigator.clipboard?.write==='function'){
    try{await navigator.clipboard.write([new ClipboardItem({'text/plain':pending.then(v=>new Blob([v.text],{type:'text/plain'}))})]);copied=true}catch{}
   }
   const {data,text}=await pending;if(!dialog.open||!dialog.isConnected)return;
   comparisonText=text;saveComparison.hidden=false;
   if(!copied){try{await navigator.clipboard.writeText(text);copied=true}catch{}}
   const missing=data.variants.filter(v=>!v.delivery).length,report=data.variants.length+' вариантов'+(missing?' · без сохранённой памяти: '+missing:'');
   if(copied){compareStatus.textContent='✧ Скопировано · '+report;return}
   compareArea.value=text;compareArea.hidden=false;compareArea.focus();compareArea.select();compareStatus.textContent='Буфер обмена недоступен · '+report+' · скачай JSON или скопируй выделенный текст.';
  }catch(e){if(!controller.signal.aborted&&dialog.isConnected)compareStatus.textContent='Не удалось прочитать сравнение · '+e.message}
  finally{copyComparison.disabled=copyOlder.disabled=copyCurrent.disabled=selection.disabled=false}
 }
 const currentVariant=()=>[valid.includes(row.chosen)?row.chosen:valid[0]];
 function downloadZip(variants=null){
  const q=new URLSearchParams({story:story.id,revision:String(story.revision),message,format:'zip',instance:document.querySelector('meta[name="starlight-instance"]')?.content??''});
  if(variants!==null)q.set('variants',variants.join(','));
  const a=el('a');a.href='/api/memory-swipe-comparison?'+q;
  a.download='starlight-swipe-comparison-'+message+'-r'+story.revision+'.zip';
  // The server streams the compressed historical JSON straight to Downloads.
  // There is no clipboard, client-side zip library, or large browser Blob.
  document.body.append(a);a.click();a.remove();
  compareStatus.textContent='Запрошена загрузка ZIP · '+(variants?.length??Math.min(5,valid.length))+' вариантов';
 }
 const copyComparison=button('Копировать последние пять свайпов + их память',()=>void copySelected());
 const copyCurrent=button('Копировать всё для диагностики этого свайпа',()=>void copySelected(currentVariant()));
 const zipCurrent=button('Скачать этот свайп и память · ZIP',()=>downloadZip(currentVariant()));
 const zipLast=button('Скачать последние пять свайпов и память · ZIP',()=>downloadZip());
 function selectedVariants(){
  const value=selection.value.trim();
  if(!/^\d+(?:[\s,]+\d+){0,4}$/.test(value)){compareStatus.textContent='Укажи от одного до пяти номеров через запятую.';return}
  const numbers=value.split(/[\s,]+/).map(Number);
  if(new Set(numbers).size!==numbers.length||numbers.some(n=>!Number.isSafeInteger(n)||n<1||n>valid.length)){compareStatus.textContent='Проверь номера свайпов: от 1 до '+valid.length+', без повторов.';return}
  return numbers.map(n=>valid[n-1]);
 }
 const copyOlder=button('Копировать выбранные свайпы',()=>{const selected=selectedVariants();if(selected)void copySelected(selected)});
 const zipOlder=button('Скачать выбранные свайпы и память · ZIP',()=>{const selected=selectedVariants();if(selected)downloadZip(selected)});
 const zipActions=el('div','history-export-actions');zipActions.append(zipCurrent,zipLast);
 const selectedZip=el('div','history-export-actions');selectedZip.append(zipOlder);
 compare.append(copyCurrent,copyComparison,zipActions,selectionNote,selection,copyOlder,selectedZip,saveComparison,reportHelp('swipes'),el('p','panel-note','Текст, историческая память и сохранённая диагностика каждого выбранного варианта. ZIP содержит тот же JSON в сжатом виде. Если снимка нет, он отмечается как недоступный. Ничего не генерируется заново.'),compareStatus,compareArea);
 body.insertBefore(compare,note);
 const label=s=>s==='memory:scene-recall'?'Chronicle · точечное воспоминание сцены':s==='memory:verified'?'Genesis / Anima · подтверждённая память':s==='memory:world-pulse'?'World Pulse':s==='memory:psyche'?'Psyche · психологическая память':s.startsWith('memory:summary')?'Summary':s.startsWith('memory:recall:')?'Deep Archive · найденное воспоминание':'Chronicle · архивный блок';
  function paint(delivery){
   if(!dialog.open||!dialog.isConnected)return;
   if(!delivery){note.textContent='Исторический снимок не сохранён или недоступен. Текущая Хроника не подставляется вместо него.';return}
   note.textContent=(delivery.generationMode==='continue'?'Снимок запроса Continue, создавшего этот вариант. ':'')+'Это память, выбранная для данного запроса, а не доказательство её влияния на ответ. '+(delivery.wireObserved?'Точное присутствие проверено по отправленному HTTP-тексту.':'Фактическое HTTP-тело недоступно; показан результат компилятора.');
   const entries=Array.isArray(delivery.entries)?delivery.entries:[];
   const copyAll=memoryCopyIcon('Копировать весь снимок памяти',()=>JSON.stringify({story:story.id,revision:story.revision,message,variant:row.chosen??0,delivery},null,2),feedback);top.insertBefore(copyAll,close);
   if(!entries.length){content.append(el('p','panel-note','Для этого запроса не было отдельных блоков памяти.'));}
   const relevance=delivery.relevance;
   if(delivery.noteChest?.version===1){const n=delivery.noteChest,box=el('section','panel-card');box.append(el('h3','','✧ Шкатулка аннотаций'));line(box,'Исходные сообщения',fmt(n.indexedRows??0));line(box,'Выбрано / разобрано',fmt(n.selected??0)+' / '+fmt(n.parsed??0));if((n.retained??0)+(n.retentionDeferred??0)>0)line(box,'Устойчивые наблюдения до первого тома · вошло / доступно',fmt(n.retained??0)+' / '+fmt((n.retained??0)+(n.retentionDeferred??0)));line(box,'Не прошло предварительную проверку',fmt(n.rejected??0));line(box,'Токены выбранных записей',fmt(n.tokens??0));if(n.selectedSources?.length)line(box,'Источники',n.selectedSources.map(x=>'m'+x.source.message).join(', '));box.append(el('p','panel-note','Исходные аннотации сохранены в истории для тома и аудита. Выбранные записи не являются подтверждёнными фактами.'));content.append(box);}
   if(delivery.narrativeLoops?.version===1){const n=delivery.narrativeLoops;if(n.annotationsDeferred||n.historicalPoses||n.incidentalArcs){const continuity=el('section','panel-card');continuity.append(el('h3','','✧ Непрерывность сцены'));line(continuity,'Повторные наблюдения отложены в проекции истории',fmt(n.annotationsDeferred??0));line(continuity,'Прошлые снимки поз обозначены как исторические',fmt(n.historicalPoses??0));if(n.incidentalArcs){line(continuity,'Распознано повторяющихся малых действий',fmt(n.incidentalArcs));line(continuity,'Подсказка перед текущей сценой',n.incidentalCueDelivered?'Добавлена':'Не отправлена');}continuity.append(el('p','panel-note','Оригинальные сообщения и память сохранены. Это локальная проекция истории, не гарантия отсутствия повторов в ответе модели.'));content.append(continuity);}}
   if(delivery.awakening?.version===1)paintAwakening(content,delivery.awakening,relevance);
   else content.append(el('p','panel-note','Awakening · диагностика этого исторического запроса не сохранена.'));
   if(relevance?.version===1)paintRelevance(content,relevance,entries.some(e=>e.source==='memory:verified'),entries.some(e=>e.source==='memory:verified'&&e.confirmed));
   else content.append(el('p','panel-note','Диагностика Astral Relevance для этого исторического запроса не сохранена.')); 
   if(!entries.length)return;
   const totals=el('section','panel-card');line(totals,'Режим памяти',delivery.mode??'—');line(totals,'Блоков выбрано',fmt(entries.length));line(totals,'Точный текст найден в запросе',fmt(entries.filter(e=>e.confirmed).length));content.append(totals);
   for(const entry of entries){
    const block=el('details','panel-card memory-delivery-block'),summary=el('summary',''),heading=el('span','memory-copy-heading',label(entry.source));
    heading.append(memoryCopyIcon('Копировать '+label(entry.source),()=>entry.text,feedback));summary.append(heading);block.append(summary);
    block.open=entry.source.startsWith('memory:recall:')||entry.source==='memory:verified'||entry.source==='memory:scene-recall';
    line(block,'Статус',entry.confirmed?'Найдено в отправленном запросе':'Выбрано компилятором · точное присутствие не подтверждено');
    if(Number.isFinite(entry.tokens))line(block,'Токены (оценка)',fmt(entry.tokens));
    block.append(el('p','panel-note',entry.source),el('pre','memory-delivery-text',entry.text));content.append(block);
   }
  }
  const q=new URLSearchParams({story:story.id,revision:String(story.revision),message,variant:String(row.chosen??0)});
  fetch('/api/memory-delivery?'+q,{headers:{'X-Starlight-Import':'1'},signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}).then(v=>paint(v?.delivery??null)).catch(e=>{if(controller.signal.aborted||!dialog.open||!dialog.isConnected)return;note.textContent='Не удалось прочитать исторический снимок ('+e.message+'). Это не означает, что он отсутствует. Закрой окно и попробуй снова.'});
 }

// Read-only historical selection diagnostics, not a claim of model attention.
// Use textContent throughout. No current-memory lookup or secret expansion.
function paintRelevance(host,snapshot,blockSelected,blockConfirmed){
 const panel=el('details','panel-card');panel.append(el('summary','','✧ Astral Relevance · почему выбрана память'));panel.open=false;
 panel.append(el('p','panel-note','Решения локального компилятора для этого варианта. '+(blockConfirmed?'Полный блок Genesis / Anima найден в HTTP-тексте; отдельное влияние записей на ответ неизвестно.':blockSelected?'Блок выбран, но точное присутствие в HTTP не подтверждено.':'Блок Genesis / Anima не найден среди выбранных блоков.')));
 const labels={'due-today':'Срок сегодня','upcoming':'Ближайшие два дня','scene-state':'Состояние связано со сценой','background-state':'Фоновое состояние','protected':'Защищённый канон','foundation':'Базовая память','closure':'Закрытое обязательство','uncertainty':'Неопределённое состояние','direct-history':'Прямое / смысловое совпадение','episode-companion':'Дополняющий факт того же эпизода','experience-history':'Предыдущий подтверждённый опыт','weak-history':'Слабая ассоциация','unfocused-history':'Без сигнала сцены','not-relevant':'Недостаточная релевантность','budget':'Не вместилось в бюджет'};
 for(const [key,value] of Object.entries(snapshot.counts??{}))if(Object.hasOwn(labels,key)&&Number.isSafeInteger(value)&&value>0)line(panel,labels[key],fmt(value));
 const items=Array.isArray(snapshot.items)?snapshot.items:[];
 const select=el('select','');select.setAttribute('aria-label','Фильтр воспоминаний');
 for(const [v,t] of [['all','Все решения'],['selected','Выбрано компилятором'],['deferred','Отложено']]){const o=el('option','',t);o.value=v;select.append(o)}
 const list=el('div','');let limit=20;
 const more=button('Показать ещё',()=>{limit+=20;render()});
 function render(){
  list.replaceChildren();const filtered=items.filter(r=>select.value==='all'||(select.value==='selected'?r.chosen===true:r.chosen===false));
  for(const item of filtered.slice(0,limit)){
   const row=el('section','panel-card');
   row.append(el('p','', (item.chosen?'✓ ':'○ ')+(labels[item.reason]??'Решение компилятора')+' · '+(item.kind??'')+' / '+(item.category??'')+(Number.isInteger(item.message)?' · #'+item.message:'')));
   if(item.restricted)row.append(el('p','panel-note','Ограниченная запись · содержание не дублируется в диагностике.'));
   else if(item.preview)row.append(el('p','',item.preview));
   if(item.members)line(row,'Записей в связанной цепочке',fmt(item.members));
   if(Number.isFinite(item.score))line(row,'Локальная оценка релевантности',fmt(item.score));
   if(item.pastDate)row.append(el('p','panel-note','Срок прошёл; исполнение не подтверждено.'));
   row.append(el('p','panel-note',String(item.id??'')));list.append(row);
  }
  if(!filtered.length)list.append(el('p','panel-note','Нет решений в этой категории.'));
  more.hidden=filtered.length<=limit;
 }
 select.onchange=()=>{limit=20;render()};panel.append(select,list,more);
 if(snapshot.truncated)panel.append(el('p','panel-note','Показаны до 240 решений из '+fmt(snapshot.total)+'. Суммарные счётчики полные.'));
 render();host.append(panel);
}

 // Historic local search report. Rank is not proof of attention or delivery.
function paintAwakening(host,d,relevance){
 const panel=el('details','panel-card');panel.append(el('summary','','✧ Astral Awakening · диагностика поиска'));
 const states={'local-synergy':'E5 + BGE / Synergy','local-e5':'E5 · смысловой поиск','fallback':'Обычная память · резервный режим','inactive':'Не запускалась','no-cue':'Нет сигнала сцены'};
 const reasons={'disabled':'Выключена','assistant-only':'Режим ассистента','utility':'Служебный запрос','memory-paused':'Память приостановлена','chronicle-off':'Хроника выключена','living-off':'Умный контекст выключен','no-facts':'Нет записей','no-cue':'Нет сигнала сцены','deadline':'Истекло окно поиска','local-error':'Ошибка локального этапа','model-identity-unavailable':'Не удалось подтвердить локальную модель BGE','evaluation-failed':'Ошибка оценки BGE','no-primary':'Нет основного сигнала','no-candidates':'Нет кандидатов','time-budget':'Не осталось времени для BGE','long-query':'Слишком длинный сигнал для BGE','no-eligible-pairs':'Нет допустимых пар','abstained':'BGE не нашла уверенных совпадений','not-attempted':'Не запускалась'};
 line(panel,'Результат',states[d.status]??'Неизвестно');
 if(Number.isFinite(d.ms))line(panel,'Время Awakening',fmt(d.ms)+' ms');
 if(d.reason)line(panel,'Причина',reasons[d.reason]??'Неизвестно');
 if(d.stage)line(panel,'Этап сбоя',String(d.stage));
 if(Number.isFinite(d.indexed))line(panel,'Проверенных записей в индексе E5',fmt(d.indexed));
 if(Number.isFinite(d.hits))line(panel,'Допущено смысловым поиском',fmt(d.hits));
 if(d.rerankState)line(panel,'BGE',d.rerankState==='synergy'?'Synergy · применена':d.rerankState==='fallback'?'Результат E5 сохранён':'Не применена');
 if(d.rerankReason)line(panel,'Причина BGE',reasons[d.rerankReason]??'Неизвестно');
 if(d.wideningState)line(panel,'BGE · расширение поиска',({'agreement':'Не нужно · E5 и BGE согласны','small-pool':'Не нужно · небольшой список','no-e5-admissions':'Не расширен · E5 не нашёл основной сигнал','deferred':'Отложено · базовый результат сохранён','complete':'Выполнено · новых '+fmt(d.wideAdded??0),'deadline':'Истекло окно · базовый результат сохранён','fallback':'Недоступно · базовый результат сохранён','not-attempted':'Не запускалось'})[d.wideningState]??'Неизвестно');
 if(d.compoundRankPreserved>0)line(panel,'Составной вопрос · сохранён приоритет',fmt(d.compoundRankPreserved));

 if(d.noteChestState&&d.noteChestState!=='inactive')line(panel,'Шкатулка · смысловой поиск',({'complete':'Выполнен · допущено '+fmt(d.noteChestHits??0),'deadline':'Истекло окно поиска','fallback':'Обычный отбор сохранён','deferred':'Отложен','no-candidates':'Нет подходящих записей'})[d.noteChestState]??'Неизвестно');
 if(d.noteChestAdmission==='source-actor')line(panel,'Шкатулка · второй путь','Согласованы аннотация и фрагмент её источника');
 if(d.originalDenseState&&d.originalDenseState!=='inactive')line(panel,'Индекс оригиналов · поиск',({'complete':'Выполнен','no-cue':'Нет сигнала сцены','deadline':'Истекло окно поиска','fallback':'Обычный поиск сохранён','deferred':'Отложен'})[d.originalDenseState]??'Неизвестно');
 if(d.originalDenseCoverage)line(panel,'Индекс оригиналов · готово / доступно',fmt(d.originalDenseCoverage.indexed??0)+' / '+fmt(d.originalDenseCoverage.rows??0)+' · '+fmt(d.originalDenseCoverage.passages??0)+' фрагментов');
 if(d.originalDenseState==='complete')line(panel,'Индекс оригиналов · допущено',fmt(d.originalDenseHits??0));
 if(d.originalDenseWidening)line(panel,'Индекс оригиналов · второй проход',({'not-needed':'Не нужен · первый проход нашёл совпадение','no-candidates':'Нет независимых кандидатов','complete':'Проверено разных эпизодов: '+fmt(d.originalDenseWidening.candidates??0),'deadline':'Истекло окно второго прохода','fallback':'Второй проход недоступен','not-attempted':'Не запускался'})[d.originalDenseWidening.state]??'Неизвестно');
 if(d.originalDenseWidening?.dialogue){const w=d.originalDenseWidening.dialogue;line(panel,'Индекс оригиналов · длинный диалог',({'selected':'Подтверждён точный фрагмент','compared':'Сверено · нет точного совпадения','no-candidates':'Нет независимых кандидатов','deadline':'Истекло окно поиска','fallback':'Дополнительный поиск недоступен'})[w.state]??'Неизвестно');}
 if(d.originalDenseWidening?.sourceContext){const w=d.originalDenseWidening.sourceContext;line(panel,'Индекс оригиналов · связь с подтверждённым событием',({'selected':'Подтверждён точный фрагмент','abstained':'Сверено · нет надёжного совпадения','no-candidates':'Нет связанных кандидатов','deadline':'Истекло окно поиска','fallback':'Дополнительный поиск недоступен'})[w.state]??'Неизвестно');}
 if(d.originalBackground==='size-limit')line(panel,'Фоновый индекс оригиналов','История превышает предел подготовки · обычный поиск сохранён');
 if(d.sourceState)line(panel,'Поиск по исходным цитатам',({'complete':'Выполнен','complete-cache-unavailable':'Выполнен · кеш не сохранён','deadline':'Индекс подготавливается · обычный поиск сохранён','fallback':'Недоступен · обычный поиск сохранён','deferred':'Отложен · обычный поиск сохранён','not-attempted':'Не запускался'})[d.sourceState]??'Неизвестно');
 if(d.sourcePassages)line(panel,'Кеш исходных цитат',fmt(d.sourcePassages.hits??0)+' / '+fmt(d.sourcePassages.misses??0)+' попаданий / новых');
 if(d.journalState&&d.journalState!=='inactive')line(panel,'World Pulse · смысловой поиск',({'complete':'Выполнен','deadline':'Индекс постепенно подготавливается','fallback':'Резервный локальный отбор','deferred':'Отложен до следующего запроса'})[d.journalState]??'Неизвестно');
 if(d.journalIndexed>0)line(panel,'World Pulse · записей в индексе',fmt(d.journalIndexed));
 if(d.journalState==='complete')line(panel,'World Pulse · уверенные / слабые кандидаты',fmt(d.journalHits??0)+' / '+fmt(d.journalWeak??0));
 if(d.journalPassages)line(panel,'Кеш World Pulse · из кеша / новые',fmt(d.journalPassages.hits??0)+' / '+fmt(d.journalPassages.misses??0));

 if(d.cacheState)line(panel,'Кеш E5',String(d.cacheState));
 if(d.passages)line(panel,'E5 · из кеша / новые',fmt(d.passages.hits)+' / '+fmt(d.passages.misses));
 if(d.pairs)line(panel,'BGE · из кеша / рассчитано',fmt(d.pairs.hits)+' / '+fmt(d.pairs.evaluated));
 const items=Array.isArray(d.ranking?.items)?d.ranking.items:[];
 if(items.length){
  panel.append(el('p','panel-note','E5: косинусное сходство основного сигнала, а для дополнительных совпадений — их собственное сходство. BGE: сырая оценка модели, не вероятность. Допуск в поиск не гарантирует попадание в промпт.'));
  const decisions=new Map((relevance?.items??[]).map(x=>[x.id,x]));
  const filter=el('select','');filter.setAttribute('aria-label','Фильтр Awakening');
  for(const [v,t] of [['admitted','Допущенные совпадения'],['all','Все сохранённые оценки'],['cross','Оценённые BGE']]){const option=el('option','',t);option.value=v;filter.append(option)}
  const list=el('div','');let limit=20;
  const more=button('Показать ещё',()=>{limit+=20;render()});
  function render(){
   list.replaceChildren();const filtered=items.filter(x=>filter.value==='all'||(filter.value==='cross'?Number.isFinite(x.bgeScore):x.admitted));
   for(const x of filtered.slice(0,limit)){
    const row=el('section','panel-card'),decision=decisions.get(x.id);
    row.append(el('p','', (x.admitted?'✓ ':'○ ')+(decision?.restricted?'Ограниченная запись':decision?.preview??'Запись '+x.id)));
    if(Number.isFinite(x.e5Rank))line(row,'E5 · место',fmt(x.e5Rank));
    if(Number.isFinite(x.similarity))line(row,'E5 · сходство',x.similarity.toFixed(4));
    if(Number.isFinite(x.sourceRank))line(row,'Цитата · место',fmt(x.sourceRank));
    if(Number.isFinite(x.sourceSimilarity))line(row,'Цитата · сходство',x.sourceSimilarity.toFixed(4));
    if(Number.isFinite(x.bgeRank))line(row,'BGE · место',fmt(x.bgeRank)+(x.wide?' · расширенный поиск':''));
    if(Number.isFinite(x.bgeScore))line(row,'BGE · оценка',x.bgeScore.toFixed(4));
    if(Number.isFinite(x.score))line(row,'Итоговый сигнал поиска',fmt(x.score));
    if(x.lane)line(row,'Сигнал',x.lane==='primary'?'Основной':'Фоновый');
    if(decision)line(row,'Выбор компилятора',decision.chosen?'Выбрано · '+decision.reason:'Отложено · '+decision.reason);
    row.append(el('p','panel-note',String(x.id??'')));list.append(row);
   }
   if(!filtered.length)list.append(el('p','panel-note','Нет записей в этой категории.'));
   more.hidden=filtered.length<=limit;
  }
  filter.onchange=()=>{limit=20;render()};panel.append(filter,list,more);render();
  if(d.ranking.truncated)panel.append(el('p','panel-note','Сохранено до 240 оценок из '+fmt(d.ranking.total)+'.'));
 }
 host.append(panel);
}
