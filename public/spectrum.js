import {createIdentityAutosave,trackIdentityWrite,hasPendingIdentityEdits,flushIdentityEdits} from './identity-autosave.js';
import {panelPaint,settleContent} from './loading.js';
import {formatSwitch,formatDefaults,formatPlacementKeys,formatPlacementOrder,formatScope,formatLimit,hasFormatText,storyLayout,isPostHistory} from './roleplay-format.js';
import {utilityDefaults,utilityPrompts,utilityKey} from './utility-prompts.js';
import {currentStory,saveSpectrum,macroRuntime} from './narrative.js';
import {observePreview} from './observatory.js';
import {selectedConnection,narrativeConnection,reasoningDisplayEnabled,setReasoningDisplay} from './connections.js';
import {generationKey} from './preset-generation.js';
import {mountGenerationEditor} from './preset-generation-editor.js';
import {rememberInspectedPreset} from './regex-core.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
async function api(path='',body){const r=await fetch('/api/spectrum'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify(body)});if(!r.ok){let msg='Ошибка '+r.status;try{msg=(await r.json()).error||msg}catch{}throw Error(msg)}return r.json()}
function field(host,label,value='',type='text'){const l=el('label',type==='checkbox'?'setting-toggle':'library-field',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='checkbox')i.checked=!!value;else i.value=value??'';i.setAttribute('aria-label',label);if(type==='textarea')i.rows=4;l.append(i);host.append(l);return i}
function choice(host,label,options,value){const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o)}s.value=value??'';l.append(s);host.append(l);return s}
function download(name,data){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=u;a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
const formatLabels={format:'Формат ролевого ответа',chronicle:'Инструкции Хроники (все условные блоки)',reminder:'Напоминание перед Post History'};
const formatNames={format:'Формат ответа',chronicle:'Инструкции Хроники',reminder:'Напоминание'};
// Show literal tokens even when the matching line is below the textarea fold.
// Never expand a macro or copy a rendered value back into the preset.
function macroList(area){
 const list=el('div','prompt-macros');area.parentElement.before(list);
 function refresh(){
  const tokens=new Map();
  for(const match of area.value.matchAll(/\{\{[^{}\r\n]{1,160}\}\}/gu)){
   if(!tokens.has(match[0]))tokens.set(match[0],match.index);
  }
  list.hidden=!tokens.size;list.replaceChildren();
  for(const [text,start] of tokens){
   const b=button(text,()=>{
    area.focus({preventScroll:true});area.setSelectionRange(start,start+text.length);
   });
   b.title='Выделить в тексте модуля';list.append(b);
  }
 }
 area.addEventListener('input',refresh);area.refreshMacros=refresh;refresh();
}
function mountFormatField(host,editor,entry,changed,resetPosition){
 const {builtin:key,p}=entry;
 if(key==='chronicle'){
  host.append(el('p','panel-note','Инструкции для обычного отыгрыша. Состав зависит от включённых слоёв памяти; здесь показаны все условные блоки. Положение можно менять; отключение и текст регулирует сама Хроника. Данные памяти, аудит и сжатие томов остаются отдельно.'));
  const area=field(host,formatLabels[key],p.content,'textarea');area.rows=resetPosition?9:7;area.readOnly=true;
  if(resetPosition){const tools=el('div','prompt-order-tools format-actions'),position=button('↺ Положение',resetPosition);position.title='Вернуть исходное положение в этом пресете';tools.append(position);host.append(tools)}
  return;
 }
 const area=field(host,resetPosition?'Текст модуля':formatLabels[key],p.content,'textarea');
 area.rows=resetPosition?9:7;area.maxLength=formatLimit;area.dataset.formatKey=key;
 if(resetPosition)macroList(area);
 const tools=el('div','prompt-order-tools format-actions');
 const reset=button('↺ Исходный текст',()=>apply(formatDefaults[key]));
 reset.dataset.resetText=key;reset.disabled=p.content===formatDefaults[key];
 reset.title='Восстановить текст для всех пресетов';
 tools.append(reset);
 if(resetPosition){
  const position=button('↺ Положение',resetPosition);
  position.title='Вернуть исходное положение в этом пресете';
  tools.append(position);
 }
 host.append(tools);
 function apply(value){
  p.content=value;
  for(const field of editor.querySelectorAll('[data-format-key="'+key+'"]')){
   if(field.value!==value){field.value=value;field.refreshMacros?.()}
   field.removeAttribute('aria-invalid');
  }
  for(const b of editor.querySelectorAll('[data-reset-text="'+key+'"]'))b.disabled=value===formatDefaults[key];
  changed(entry);
 }
 area.oninput=()=>{
  if(hasFormatText(area.value))apply(area.value);
  else area.setAttribute('aria-invalid','true');
 };
 // Clearing a textarea to replace its contents must never disable a rule.
 area.onblur=()=>{if(!hasFormatText(area.value)){area.value=p.content;area.refreshMacros?.();area.removeAttribute('aria-invalid')}};
}
function mountUtilityPrompts(host,preset,readonly=false,changed=()=>{}){
 const panel=el('details','panel-card utility-prompts'),values=utilityPrompts(preset),inputs={};
 panel.append(el('summary','','✧ Utility Prompts · 4'),el('p','panel-note','Служебные инструкции только для соответствующего действия. Вступление и продолжение используют роль user; Web Search Guidance — system только при разрешённом поиске. Не записываются в историю. Эти поля не входят в порядок модулей. Для Assistant используется отдельное встроенное продолжение.'));
 const labels={opening:['First Opening','Первое вступление в пустой истории'],openingSwipe:['Opening Swipe','Альтернативное вступление при свайпе без предшествующего диалога'],continue:['Continue','Продолжение последнего ответа'],webSearch:['Web Search Guidance','Автоматический поиск: указания модели, не техническая гарантия приватности']};
 for(const [key,[label,description]] of Object.entries(labels)){
  const section=el('section','utility-prompt-entry'),area=field(section,label,values[key],'textarea');area.rows=4;area.maxLength=16000;area.readOnly=readonly;inputs[key]=area;if(!readonly)area.oninput=changed;
  section.append(el('p','panel-note',description));if(!readonly)section.append(button('↺ По умолчанию',()=>{area.value=utilityDefaults[key];changed()}));panel.append(section);
 }
 if(readonly)panel.append(el('p','panel-note','Встроенный минимальный пресет только для чтения. Для настройки выбери импортированный или собственный пресет.'));
 else panel.append(el('p','panel-note','Изменения сохраняются автоматически.'));
 host.append(panel);
 return ()=>{if(readonly)return;const next=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value]));utilityPrompts({extensions:{[utilityKey]:next}});preset.extensions={...preset.extensions,[utilityKey]:{...preset.extensions?.[utilityKey],...next}}};
}
export function mountSpectrum(parent){
 const root=el('section','spectrum-view'),status=el('p','library-status'),body=el('div','spectrum-body');root.append(status,body);parent.append(root);
 let story=currentStory(),catalog=[],record=null,loading=0,common=null,formatState;
 root.starlightDirty=hasPendingIdentityEdits;root.starlightFlush=flushIdentityEdits;
 const say=t=>status.textContent=t;
 const notice=(state,error)=>say(state==='pending'?'✧ Есть изменения':state==='saving'?'✧ Сохраняется…':state==='saved'?'✧ Сохранено':'⚠ Не сохранено: '+error.message);
 const safe=fn=>async(...args)=>{try{await fn(...args)}catch(e){say(e.message)}};
 const live=()=>root.isConnected&&parent.closest('dialog')?.open;
 async function refresh(selected){
  const n=++loading,[data,shared,format]=await Promise.all([api(),api('/shared'),api('/format')]);if(!live()||n!==loading)return;catalog=data.items;common=shared.settings;formatState=format;await render(selected);
 }
 async function render(selected){
  const finish=panelPaint(body);body.replaceChildren();const state={...(story?.spectrum??{}),...(common??{}),...(story?.assistant?{context:story.spectrum?.context??100000,output:common?.output??story.spectrum?.output??4096}:{})};
  body.append(el('h3','panel-section','✧ Spectrum · Prompt Manager'),el('p','panel-note','Импортированные пресеты сохраняются отдельными ревизиями. Инспектор использует последнюю сохранённую ревизию пресета. Копия сохраняется отдельно; общие параметры RP и тексты встроенного формата остаются общими.'));
  const presetBar=el('div','preset-transfer-bar');body.append(presetBar);
  const choose=choice(presetBar,'Пресет',[['','Встроенный минимальный'],...catalog.map(x=>[x.id,x.name])],selected??state.preset??'');
  const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;file.setAttribute('aria-label','Импорт пресета SillyTavern');
  function transferIcon(label,path,action){const b=button('',action);b.className='icon-button preset-transfer-icon';b.title=label;b.setAttribute('aria-label',label);const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.5');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(ns,'path');p.setAttribute('d',path);svg.append(p);b.append(svg);return b}
  const importIcon=transferIcon('Импорт пресета','M12 16V3m-5 5 5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',()=>{if(!file.disabled&&!choose.disabled)file.click()});
  let exporting=false,duplicating=false;
  const exportIcon=transferIcon('Экспорт пресета','M12 3v13m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',safe(async()=>{
   if(exporting||choose.disabled||!choose.value||choose.value!==activeChoice)return;
   const id=choose.value;exporting=true;syncTransfer();
   try{await flushIdentityEdits();if(!live()||choose.value!==id||choose.value!==activeChoice)return;const saved=await api('/'+id);if(live()&&choose.value===id)download(saved.name,saved.preset)}
   finally{exporting=false;syncTransfer()}
  }));
  const duplicateIcon=transferIcon('Копировать пресет','M9 9h11v11H9zM15 9V4H4v11h5',safe(async()=>{
   if(duplicating||exporting||choose.disabled||!choose.value||choose.value!==activeChoice||!record)return;
   const id=activeChoice;duplicating=true;choose.disabled=true;file.disabled=true;editor.inert=true;settings.inert=true;syncTransfer();paintManage();
   try{
    await trackIdentityWrite((async()=>{
     await Promise.all([presetSave?.flush(),formatSave.flush(),settingsSave.flush()]);
     if(record?.id!==id)throw Error('Пресет изменился. Открой его заново.');
     const v=await api('/duplicate',{id,revision:record.revision,formatRevision:formatState.revision});
     formatState={...formatState,...v.format};catalog.push({id:v.id,name:v.name,revision:v.revision});
     if(live()){fillChoices(id);say('✧ Создан пресет «'+v.name+'». Выбери его в списке для экспериментов. Оригинал не переключён.')}
    })());
   }finally{duplicating=false;choose.disabled=false;file.disabled=false;editor.inert=false;settings.inert=false;syncTransfer();paintManage()}
  }));
  const renameIcon=transferIcon('Переименовать пресет','M4 20h4L20 8l-4-4L4 16v4M13 7l4 4',()=>{const input=editor.querySelector('[aria-label="Название пресета"]');if(input){input.scrollIntoView({block:'center'});input.focus();input.select()}});
  function syncTransfer(){importIcon.disabled=choose.disabled||file.disabled||exporting||duplicating;exportIcon.disabled=renameIcon.disabled=choose.disabled||!choose.value||exporting||duplicating;duplicateIcon.disabled=exportIcon.disabled||!record}
  presetBar.append(renameIcon,duplicateIcon,importIcon,exportIcon,file);syncTransfer();
  const manage=el('details','panel-card preset-manager');manage.append(el('summary','','✧ Управление пресетами'));body.append(manage);
  file.onchange=safe(async()=>{const f=file.files?.[0];if(!f)return;file.disabled=true;choose.disabled=true;syncTransfer();try{await flushIdentityEdits();if(f.size>8*1024*1024)throw Error('Лимит 8 MiB');const preset=JSON.parse(await f.text());const v=await api('',{name:f.name.replace(/\.json$/i,''),preset});catalog.push({id:v.id,name:v.name,revision:v.revision});fillChoices(v.id);await switchPreset();say('Пресет импортирован и активен')}finally{file.value='';file.disabled=false;choose.disabled=false;syncTransfer()}});
  function fillChoices(id){catalog.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));choose.replaceChildren();for(const [v,t] of [['','Встроенный минимальный'],...catalog.map(x=>[x.id,x.name])]){const o=el('option','',t);o.value=v;choose.append(o)}choose.value=id;syncTransfer();paintManage()}
  const manageBody=el('div','preset-manager-body'),manageNotice=el('p','panel-note'),manageTools=el('div','prompt-order-tools'),manageList=el('div','spectrum-blocks');
  manage.append(manageBody);let inTrash=false,trashCatalog=[],manageBusy=false,selectedIds=new Set();
  const filter=field(manageBody,'Поиск пресетов','','search'),modeButton=button('Корзина',safe(async()=>{if(manageBusy)return;manageBusy=true;try{await flushIdentityEdits();if(!inTrash)trashCatalog=(await api('?trash=1')).items;inTrash=!inTrash;selectedIds.clear();filter.value='';paintManage()}finally{manageBusy=false;paintManage()}}));
  const allButton=button('Выбрать все найденные',()=>{for(const x of visiblePresets())if(selectablePreset(x))selectedIds.add(x.id);paintManage()});
  const clearButton=button('Снять выделение',()=>{selectedIds.clear();paintManage()});
  const applyButton=button('В корзину',safe(async()=>{
   if(manageBusy||choose.disabled||duplicating||!selectedIds.size)return;
   const ids=[...selectedIds],restore=inTrash;
   if(!confirm((restore?'Восстановить':'Переместить в корзину')+' пресетов: '+ids.length+'?'))return;
   manageBusy=true;choose.disabled=true;file.disabled=true;syncTransfer();editor.inert=true;settings.inert=true;paintManage();
   try{await flushIdentityEdits();const result=await api('/bulk',{op:restore?'restore':'trash',ids});const [a,b]=await Promise.all([api(),api('?trash=1')]);catalog=a.items;trashCatalog=b.items;selectedIds.clear();fillChoices(activeChoice);say((restore?'Восстановлено: ':'В корзину перемещено: ')+result.count);document.dispatchEvent(new Event('starlight:display-rules'))}
   finally{manageBusy=false;choose.disabled=false;file.disabled=false;syncTransfer();editor.inert=false;settings.inert=false;paintManage()}
  }));
  manageTools.append(modeButton,allButton,clearButton,applyButton);manageBody.append(manageTools,manageNotice,manageList);
  const visiblePresets=()=> (inTrash?trashCatalog:catalog).filter(x=>x.name.toLocaleLowerCase().includes(filter.value.trim().toLocaleLowerCase()));
  const selectablePreset=x=>inTrash||x.id!==choose.value&&x.id!==common?.preset;
  function paintManage(){
   if(!manage.open)return;
   for(const id of [...selectedIds])if(!(inTrash?trashCatalog:catalog).some(x=>x.id===id&&selectablePreset(x)))selectedIds.delete(id);
   const shown=visiblePresets();manageList.replaceChildren();
   modeButton.textContent=inTrash?'‹ Пресеты':'Корзина';applyButton.textContent=(inTrash?'Восстановить':'В корзину')+' ('+selectedIds.size+')';
   modeButton.disabled=manageBusy||duplicating;allButton.disabled=manageBusy||duplicating||!shown.some(selectablePreset);clearButton.disabled=manageBusy||duplicating||!selectedIds.size;applyButton.disabled=manageBusy||duplicating||!selectedIds.size;filter.disabled=manageBusy||duplicating;
   manageNotice.textContent=(inTrash?'Корзина сохраняет все ревизии.':'Активный пресет защищён.')+' · Найдено: '+shown.length+' · Выбрано: '+selectedIds.size;
   for(const item of shown){const row=el('label','setting-toggle',item.name+(selectablePreset(item)?'':' · активный')),check=el('input');check.type='checkbox';check.checked=selectedIds.has(item.id);check.disabled=manageBusy||duplicating||!selectablePreset(item);check.setAttribute('aria-label','Выбрать '+item.name);check.onchange=()=>{if(check.checked)selectedIds.add(item.id);else selectedIds.delete(item.id);paintManage()};row.append(check);manageList.append(row)}
   if(!shown.length)manageList.append(el('p','panel-note',inTrash?'Корзина пуста или нет совпадений.':'Нет подходящих пресетов.'));
  }
  manage.addEventListener('toggle',paintManage);filter.oninput=paintManage;
  const editor=el('div','spectrum-editor');body.append(editor);
  const settings=el('section','panel-card');body.append(settings);
  const order=choice(settings,'Порядок пресета',[['100001','100001 · стандартный']],state.orderKey??'100001');order.parentElement.hidden=true;
  const context=field(settings,'Контекст',state.context??100000,'number'),output=field(settings,'Резерв ответа / лимит генерации',state.output??4096,'number');
  settings.append(el('p','panel-note','Лимит ответа общий для RP и Assistant, для резервирования контекста и HTTP-запроса (max_tokens / maxOutputTokens). Контекст Assistant остаётся отдельным. Импортированный пресет не переопределяет эти значения.'));
  const scenario={value:state.scenario??''};
  const note=field(settings,'Author’s Note',state.note?.text??'','textarea'),enabled=field(settings,'Включить Author’s Note',state.note?.enabled??false,'checkbox'),depth=field(settings,'Глубина Author’s Note',state.note?.depth??4,'number'),noteRole=choice(settings,'Роль Author’s Note',[['system','system'],['user','user'],['assistant','assistant']],state.note?.role??'system'),freq=field(settings,'Частота Author’s Note',state.note?.frequency??1,'number');
  const notePosition=choice(settings,'Положение Author’s Note',[['depth','На глубине истории'],['before-main','Перед Main Prompt'],['after-main','После Main Prompt']],state.note?.position??'depth');
  const collect=()=>({...Object.fromEntries(["scanDepth","loreBudget","loreCase","loreWhole","loreNames","loreRecursive","loreGroupScoring","loreRecursionSteps","loreMinActivations","loreMinDepthMax","loreStrategy","loreNoteScan"].filter(k=>Object.hasOwn(common??state,k)).map(k=>[k,(common??state)[k]])),preset:activeChoice||null,orderKey:order.value,context:Number(context.value),output:Number(output.value),scenario:scenario.value,summary:currentStory()?.id===story?.id?(currentStory()?.spectrum?.summary??''):(story?.spectrum?.summary??''),note:{position:notePosition.value,text:note.value,enabled:enabled.checked,depth:Number(depth.value),role:noteRole.value,frequency:Number(freq.value)},regex:(common??state).regex!==false,recapOnly:(common??state).recapOnly??false,recapDepth:(common??state).recapDepth??4});
  const inspect=el('details','panel-card spectrum-inspector');body.append(inspect);inspect.append(el('summary','','Предпросмотр промпта · локально'));
  const result=el('div','spectrum-result');
  settings.append(el('p','panel-note','Пресет и общие параметры RP применяются ко всем RP-историям автоматически. Author’s Note (текст и все параметры) общий для RP-историй.'));
  const localValue=v=>story?{...(story.assistant?{context:v.context}:{})}:null;
  const globalValue=v=>{const {scenario,summary,note,...shared}=v;return story?.assistant?{...shared,context:common?.context??100000}:shared};
  // Do not silently promote an imported or legacy chat note when changing an
  // unrelated setting. Only an explicit note edit updates the shared note.
  let noteVersion=0,savedNoteVersion=0;
  if(!common?.note)settings.append(el('p','panel-note','Чтобы перенести прежнюю локальную Author’s Note во все RP-истории, измени её текст или тумблер.'));
  const noteControls=new Set([note,enabled,depth,noteRole,freq,notePosition]);
  const snapshotSettings=()=>{const v=collect(),global=globalValue(v);if(!activeChoice&&defaultGenerationEditor&&(defaultGenerationEditor.touched||defaultGenerationEditor.stored))global.generationOptions=defaultGenerationEditor.snapshot();return {global,local:localValue(v),note:v.note,noteVersion}};
  let lastGlobal,lastLocal,settingsSave,presetSave=null,defaultGenerationEditor=null,activeChoice=choose.value;
  if(story){
   inspect.append(button('Собрать запрос',safe(async()=>{await flushIdentityEdits();const before=currentStory();if(!before||before.id!==story.id)throw Error('История изменилась');story=before;result.replaceChildren(el('p','panel-note','Компиляция…'));const connection=await narrativeConnection(before);const v=await api('/preview',{story:before.id,revision:before.revision,settings:collect(),draft:document.getElementById('narrative-draft')?.value??'',tokenizerModel:connection?.model??null,promptPostProcessing:connection?.promptPostProcessing??'none',inheritPresetSettings:connection?.inheritPresetSettings,webSearch:connection?.webSearch===true,macroRuntime:macroRuntime(),localTokenizer:true});if(!live()||currentStory()?.id!==before.id||currentStory()?.revision!==before.revision)return;observePreview(v);showResult(v,result)})));
  }else inspect.append(el('p','panel-note','Открой историю, чтобы собрать локальный снимок запроса.'));
  inspect.append(el('p','panel-note','Собирает сообщения, активные лорбуки и память без отправки модели. Фактический HTTP-запрос — в Observatory.'));
  inspect.append(result);
  const formatSnapshot=()=>({texts:formatState.texts,positions:formatState.positions,states:formatState.states});
  const formatSave=createIdentityAutosave({snapshot:formatSnapshot,initial:JSON.stringify(formatSnapshot()),onState:notice,write:async data=>{
   const saved=await api('/format',{...data,revision:formatState.revision});
   formatState.revision=saved.revision;
  }});
  let editorEpoch=0,displayEdit=0;
  const markSettings=()=>settingsSave?.changed();
  const markPreset=()=>{if(presetSave){displayEdit++;presetSave.changed()}};
  const markGeneration=()=>presetSave?.changed();
  async function loadEditor(reveal=true){
   const n=++editorEpoch;record=null;presetSave=null;defaultGenerationEditor=null;const id=choose.value;rememberInspectedPreset(id);editor.inert=true;editor.setAttribute('aria-busy','true');order.disabled=true;
   if(!editor.childElementCount)editor.append(el('p','panel-note','Загрузка пресета…'));
   const ready=()=>{editor.inert=false;editor.removeAttribute('aria-busy');order.disabled=false;if(reveal)settleContent(editor)};
   const minimal=!id;
   let v;try{v=minimal?{preset:formatState.minimal}:await api('/'+id)}catch(e){if(live()&&editor.isConnected&&n===editorEpoch){editor.replaceChildren(el('p','panel-note',e.message),button('Повторить',()=>void safe(loadEditor)()));order.onchange=null;ready()}throw e}
   if(!live()||!editor.isConnected||n!==editorEpoch)return;editor.replaceChildren();record=v;
   const preset=structuredClone(v.preset),orders=Array.isArray(preset.prompt_order)?preset.prompt_order:[];
   const wanted=common?.orderKey||order.value||state.orderKey||'100001';order.replaceChildren();for(const key of (orders.length?orders.map(x=>String(x.character_id)):['100001'])){const o=el('option','',key);o.value=key;order.append(o)}order.value=[...order.options].some(o=>o.value===wanted)?wanted:[...order.options].some(o=>o.value==='100001')?'100001':order.options[0]?.value;
   const name=minimal?null:field(editor,'Название пресета',v.name);
   const generationEditor=mountGenerationEditor(editor,minimal?null:preset,selectedConnection(story?.id),minimal?markSettings:markGeneration,{stored:minimal?common?.generationOptions??null:null,showReasoning:reasoningDisplayEnabled(),onDisplay:setReasoningDisplay});
   if(minimal)defaultGenerationEditor=generationEditor;
   const search=field(editor,'Поиск модулей','','search'),overview=el('span','grimoire-token-total'),list=el('div','spectrum-blocks');const heading=el('div','grimoire-heading');heading.append(el('span','','✧ Prompts'),overview);editor.append(heading);search.placeholder='Название или текст модуля';search.title='Поиск по названию, содержимому, идентификатору и роли — включая отключённые модули';search.oninput=filterRows;
   const normalizeSearch=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\s\u2800]+/gu,' ').trim();
   const matchesPrompt=(p,q)=>!q||[p.name,p.identifier,p.role,p.content,p.formatLabel].some(value=>normalizeSearch(value).includes(q));
   let entries=[],editingOrder=order.value;
   const tokenBytes=new TextEncoder(),tokenCache=new WeakMap();let tokenTimer=0,tokenEpoch=0,tokenEngine='';
   const estimateBlock=s=>Math.ceil(tokenBytes.encode(s).length/3);
   const countBlock=p=>{const cached=tokenCache.get(p);return cached?.text===(p.content??'')?cached.count:estimateBlock(p.content??'')};
   const labelBlock=p=>p.marker?'—':(tokenCache.get(p)?.text===(p.content??'')&&!tokenCache.get(p)?.approximate?'':'≈')+countBlock(p).toLocaleString('ru-RU')+' t';
   function updateOverview(){const active=entries.filter(e=>e.enabled),total=active.filter(e=>!e.p.marker).reduce((n,e)=>n+countBlock(e.p),0);overview.textContent='≈ '+total.toLocaleString('ru-RU')+' t';overview.title='Только тексты активных модулей, до макросов и сборки контекста. '+(tokenEngine||'Приблизительная оценка UTF-8.')}
   function updateAmounts(){for(const d of list.querySelectorAll('.spectrum-block')){const p=entries[Number(d.dataset.index)]?.p,amount=d.querySelector('.prompt-amount');if(p&&amount){amount.textContent=entries[Number(d.dataset.index)].enabled?labelBlock(p):'—';amount.title=p.marker?'Динамический маркер — оценивается после сборки':(tokenCache.get(p)?.text===(p.content??'')&&tokenEngine?tokenEngine:'Приблизительная оценка UTF-8')+' · до раскрытия макросов'}}updateOverview()}
   function countLater(){clearTimeout(tokenTimer);const ticket=++tokenEpoch,model=selectedConnection(story?.id)?.model;const items=entries.filter(e=>!e.p.marker).map(e=>({p:e.p,text:e.p.content??''}));if(!model||!items.length)return;
    tokenTimer=setTimeout(async()=>{if(!live()||n!==editorEpoch||ticket!==tokenEpoch)return;
     try{const result=await api('/tokens',{model,texts:items.map(x=>x.text)});if(!live()||n!==editorEpoch||ticket!==tokenEpoch||model!==selectedConnection(story?.id)?.model)return;if(result.status!=='local-text'||result.counts?.length!==items.length||result.counts.some(x=>!Number.isSafeInteger(x)||x<0))return;tokenEngine=result.engine+(result.approximate?' · приблизительно':'');for(const [i,x] of items.entries())if((x.p.content??'')===x.text)tokenCache.set(x.p,{text:x.text,count:result.counts[i],approximate:result.approximate});updateAmounts()}catch{/* Keep the immediate estimate when the optional local tokenizer is unavailable. */}
    },400)
   }
   // Virtual rows share one text object with the fold. They are never added to
   // preset.prompts, prompt_order, the module library or exported JSON.
   const builtins={};
   for(const key of formatPlacementKeys){
    let identifier=key==='format'?'utility:story-format':key==='chronicle'?'utility:chronicle-instructions':'utility:final-output-reminder';
    while(preset.prompts.some(p=>p.identifier===identifier))identifier='@'+identifier;
    builtins[key]={builtin:key,enabled:true,p:{identifier,name:formatNames[key],formatLabel:formatLabels[key],role:'system',content:key==='chronicle'?formatState.chroniclePreview??'':formatState.texts[key]??formatDefaults[key],...(key==='chronicle'?{marker:true}:{})}};
   }
   function editFormat({builtin:key,p}){
    if(p.content===formatDefaults[key])delete formatState.texts[key];else formatState.texts[key]=p.content;
    formatSave.changed();updateAmounts();countLater();
   }
   const scope=()=>formatScope(id,editingOrder);
   const ordinary=()=>entries.filter(e=>!e.builtin);
   function setFormatSwitch(key,enabled){
    const id=scope(),states=formatState.states,next={...states[id]};
    if(enabled)delete next[key];else next[key]=false;
    if(Object.keys(next).length)states[id]=next;else delete states[id];
    builtins[key].enabled=enabled;
    formatSave.changed();
   }
   const layout=positions=>storyLayout(ordinary().map(e=>({...e.p,enabled:e.enabled})),positions,true);
   function arrange(){
    const placements=layout(formatState.positions[scope()]);
    entries=ordinary();
    for(const {key,slot} of placements.reverse()){
     const state=key==='chronicle'?true:formatSwitch(formatState.states[scope()],key);
     builtins[key].enabled=state===true;
     if(state!==null)entries.splice(slot,0,builtins[key]);
     const add=editor.querySelector('[data-add-format="'+key+'"]');
     if(add)add.hidden=state!==null;
    }
   }
   function setPositions(next){
    const key=scope(),positions=formatState.positions;
    if(JSON.stringify(positions[key]??{})===JSON.stringify(next))return;
    if(Object.keys(next).length)positions[key]=next;else delete positions[key];
    formatSave.changed();
   }
   function rememberPositions(moved){
    const positions=formatState.positions[scope()]??{},next={};
    const defaults=layout();
    const ordered=entries.filter(e=>e.builtin);
    for(const [i,entry] of ordered.entries()){
     const key=entry.builtin,slot=entries.indexOf(entry)-i;
     if(moved===key||Object.hasOwn(positions,key)||slot!==defaults.find(d=>d.key===key).slot)next[key]=slot;
    }
    const keys=ordered.map(e=>e.builtin),slots=ordered.map((e,i)=>entries.indexOf(e)-i);
    const defaultOrder=formatPlacementOrder();
    if(keys.some((key,i)=>keys.some((later,j)=>j>i&&slots[j]===slots[i]&&defaultOrder.indexOf(later)<defaultOrder.indexOf(key)))){
     next.order=[...keys,...defaultOrder.filter(key=>!keys.includes(key))];
    }
    setPositions(next);
   }
   function resetPosition(key){
    const next={...formatState.positions[scope()]};
    delete next[key];
    const defaultOrder=formatPlacementOrder(),remaining=formatPlacementOrder(next).filter(k=>k!==key);
    const at=remaining.findIndex(k=>defaultOrder.indexOf(k)>defaultOrder.indexOf(key));
    remaining.splice(at<0?remaining.length:at,0,key);
    delete next.reminderFirst;delete next.order;
    if(remaining.some((key,i)=>key!==defaultOrder[i]))next.order=remaining;
    setPositions(next);arrange();paint();revealText(builtins[key].p.identifier);
   }
   function prepare(){
    editingOrder=order.value;
    const selectedOrder=orders.find(o=>String(o.character_id)===order.value);
    const by=new Map(preset.prompts.map(p=>[p.identifier,p]));
    entries=(selectedOrder?.order??preset.prompts.map(p=>({identifier:p.identifier,enabled:p.enabled!==false}))).map(o=>({p:by.get(o.identifier),enabled:o.enabled!==false})).filter(x=>x.p);
    arrange();paint();countLater();
   }
   let expanded=null,drag=null,revealFrame=0,allRows=[],unfilteredTop=0,filtering=false;
   const toolbar=el('div','grimoire-toolbar'),library=el('select','prompt-library-select');library.setAttribute('aria-label','Библиотека модулей');
   const restore=transferIcon('Добавить выбранный модуль','M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2',()=>{const p=preset.prompts.find(p=>p.identifier===library.value);if(p)restoreBlock(p)});
   const erase=transferIcon('Удалить выбранный модуль из библиотеки','M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7',()=>{if(library.value)deleteStored([library.value])});
   const cleanup=transferIcon('Удалить пустые новые модули','M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5M12 8v5l3 2',()=>deleteStored(emptyBlocks().map(p=>p.identifier)));
   const addBlock=transferIcon('Добавить модуль','M5 5h14v14H5zM12 8v8M8 12h8',()=>{const p={identifier:crypto.randomUUID(),name:'Новый модуль',role:'system',content:'',injection_position:0,injection_depth:0,injection_order:100};preset.prompts.push(p);entries.push({p,enabled:true});arrange();expanded=p.identifier;search.value='';paint();countLater();markPreset();revealText(p.identifier)});
   const emptyBlocks=()=>preset.prompts.filter(p=>!p.marker&&['Новый модуль','Новый блок'].includes(p.name)&&!String(p.content??'').trim());
   function syncLibrary(){const p=preset.prompts.find(p=>p.identifier===library.value);restore.disabled=!p||entries.some(e=>e.p.identifier===p.identifier);erase.disabled=!p||!!p.marker||entries.some(e=>e.p.identifier===p.identifier)}
   library.onchange=syncLibrary;toolbar.append(library,restore,erase,cleanup,addBlock);if(!minimal)editor.append(toolbar);
   const grimoire=el('section','silver-grimoire');grimoire.append(el('h3','grimoire-title','✧ SILVER GRIMOIRE ✧'));const columns=el('div','grimoire-columns');columns.append(el('span','','Name'),el('span','','Tokens'));grimoire.append(columns,list);editor.append(grimoire);
   function revealText(id){cancelAnimationFrame(revealFrame);revealFrame=requestAnimationFrame(()=>{const row=list.querySelector('[data-prompt-id="'+CSS.escape(id)+'"]');const target=row?.querySelector('textarea[aria-label="Текст модуля"]')??row?.querySelector('.prompt-detail');target?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})})}
   function removeFromList(id){entries=entries.filter(e=>e.p.identifier!==id);if(expanded===id)expanded=null;afterRemoval()}
   function restoreBlock(p){if(entries.some(e=>e.p.identifier===p.identifier))return;entries.push({p,enabled:true});arrange();expanded=null;search.value='';paint();countLater();markPreset()}
   function deleteStored(ids){const selected=preset.prompts.filter(p=>ids.includes(p.identifier)&&!p.marker);if(!selected.length)return;const keys=new Set(selected.map(p=>p.identifier));if(!confirm('Удалить из библиотеки пресета '+selected.length+' модулей? Они исчезнут из всех порядков этого пресета. Предыдущие ревизии сохранятся.'))return;preset.prompts=preset.prompts.filter(p=>!keys.has(p.identifier));entries=entries.filter(e=>!keys.has(e.p.identifier));for(const o of orders)if(Array.isArray(o.order))o.order=o.order.filter(x=>!keys.has(x.identifier));if(keys.has(expanded))expanded=null;afterRemoval()}
   function paintLibrary(){const prior=library.value,ordered=new Set(entries.map(e=>e.p.identifier));library.replaceChildren();const placeholder=el('option','','✧ Библиотека модулей · '+preset.prompts.length);placeholder.value='';if(search.value.trim())placeholder.textContent+=' · найдено '+preset.prompts.filter(p=>matchesPrompt(p,normalizeSearch(search.value))).length;library.append(placeholder);for(const [label,inOrder] of [['В списке',true],['Вне списка',false]]){const group=el('optgroup');group.label=label;for(const p of preset.prompts.filter(p=>ordered.has(p.identifier)===inOrder&&matchesPrompt(p,normalizeSearch(search.value)))){const option=el('option','',p.name||p.identifier);option.value=p.identifier;group.append(option)}if(group.childElementCount)library.append(group)}library.value=[...library.options].some(o=>o.value===prior)?prior:'';const blanks=emptyBlocks();cleanup.hidden=!blanks.length;cleanup.setAttribute('aria-label','Удалить пустые новые модули ('+blanks.length+')');cleanup.title=cleanup.getAttribute('aria-label');syncLibrary()}
   function afterRemoval(){
    // Only custom positions need their slot adjusted after an ordinary deletion.
    const next={...formatState.positions[scope()]};
    let slot=0;
    for(const e of entries){
     if(!e.builtin)slot++;
     else if(Object.hasOwn(next,e.builtin))next[e.builtin]=slot;
    }
    setPositions(next);arrange();paint();countLater();markPreset();
   }
   function move(from,to){
    if(from===to||from<0||to<0||from>=entries.length||to>=entries.length)return;
    const prior=ordinary(),[item]=entries.splice(from,1);entries.splice(to,0,item);
    rememberPositions(item.builtin);
    if(!minimal&&ordinary().some((e,i)=>e!==prior[i]))markPreset();
    paint();
    const grip=list.querySelector('[data-prompt-id="'+CSS.escape(item.p.identifier)+'"] .prompt-grip');
    grip?.focus({preventScroll:true});grip?.scrollIntoView({block:'nearest'});
   }
   function beginDrag(event,index,grip){
    if(drag||grip.disabled||event.button!==0||!event.isPrimary)return;
    const source=grip.closest('.spectrum-block');event.preventDefault();grip.setPointerCapture(event.pointerId);
    let y=event.clientY,target=null,after=false,frame=0,started=false;
    const clearMark=()=>{target?.classList.remove('drop-before','drop-after');target=null};
    const locate=()=>{clearMark();const rows=[...list.querySelectorAll('.spectrum-block')];let best=null,distance=Infinity;
     for(const row of rows){const rect=row.querySelector('.prompt-row').getBoundingClientRect();const d=Math.abs(y-(rect.top+rect.height/2));if(d<distance){distance=d;best=row;after=y>rect.top+rect.height/2}}
     if(best&&best!==source){target=best;target.classList.add(after?'drop-after':'drop-before')}
    };
    const tick=()=>{frame=0;if(!drag||!started||!root.isConnected||!parent.closest('dialog')?.open)return;const box=list.getBoundingClientRect();const speed=y<box.top+32?-Math.min(16,(box.top+32-y)/3):y>box.bottom-32?Math.min(16,(y-box.bottom+32)/3):0;
     if(speed){list.scrollTop+=speed;locate()}frame=requestAnimationFrame(tick)};
    const onMove=e=>{if(e.pointerId!==event.pointerId)return;y=e.clientY;if(!started&&Math.abs(y-event.clientY)<5)return;if(!started){started=true;source.classList.add('prompt-dragging');frame=requestAnimationFrame(tick)}locate()};
    const finish=(e,commit)=>{if(e.pointerId!==event.pointerId)return;const to=target?Number(target.dataset.index)+(after?1:0):index;clearMark();source.classList.remove('prompt-dragging');cancelAnimationFrame(frame);grip.removeEventListener('pointermove',onMove);grip.removeEventListener('pointerup',up);grip.removeEventListener('pointercancel',cancel);grip.removeEventListener('lostpointercapture',cancel);drag=null;if(grip.hasPointerCapture(event.pointerId))grip.releasePointerCapture(event.pointerId);
     if(commit&&started)move(index,to>index?to-1:to)};
    const up=e=>finish(e,true),cancel=e=>finish(e,false);drag={index};grip.addEventListener('pointermove',onMove);grip.addEventListener('pointerup',up);grip.addEventListener('pointercancel',cancel);grip.addEventListener('lostpointercapture',cancel);
   }
   // Filtering changes membership only. Keep the open editor, its selection
   // and inner scroll, and never call scrollIntoView on the surrounding panel.
   function filterRows(event){
    if(event)cancelAnimationFrame(revealFrame);
    const q=normalizeSearch(search.value),outer=editor.closest('#panel-content'),outerTop=outer?.scrollTop;
    if(q&&!filtering)unfilteredTop=list.scrollTop;
    const anchor=expanded&&allRows.find(row=>row.dataset.promptId===expanded);
    const offset=anchor?.isConnected?anchor.getBoundingClientRect().top-list.getBoundingClientRect().top:null;
    const visible=allRows.filter((_,i)=>matchesPrompt(entries[i].p,q));
    const keep=new Set(visible);
    for(const node of Array.from(list.children))if(!keep.has(node))node.remove();
    // Insert missing siblings around retained rows, including on native search clear.
    let cursor=list.firstElementChild;
    for(const node of visible){
     if(node===cursor)cursor=cursor.nextElementSibling;
     else list.insertBefore(node,cursor);
    }
    if(q&&!visible.length)list.append(el('p','panel-note',preset.prompts.some(p=>matchesPrompt(p,q))?'Совпадения есть в библиотеке модулей, вне текущего порядка.':'Ничего не найдено по названию или тексту модуля.'));
    paintLibrary();
    if(event){
     if(anchor?.isConnected){
      const area=anchor.querySelector('textarea[data-format-key]');
      const text=entries[Number(anchor.dataset.index)].p.content;
      if(area&&area.value!==text){area.value=text;area.refreshMacros()}
      list.scrollTop+=anchor.getBoundingClientRect().top-list.getBoundingClientRect().top-(offset??0);
     }else list.scrollTop=q?0:unfilteredTop;
     if(outer)outer.scrollTop=outerTop;
     updateAmounts();
    }
    filtering=!!q;
   }
   function paint(){
    const scrollTop=list.scrollTop,focused=document.activeElement,focusId=list.contains(focused)?focused.closest('.spectrum-block')?.dataset.promptId:null,focusKind=focused?.classList.contains('prompt-row-title')?'title':focused?.classList.contains('prompt-grip')?'grip':null;
    allRows=[];updateOverview();
    for(const [i,e] of entries.entries()){
     const p=e.p;
     const d=el('section','spectrum-block'),row=el('div','prompt-row'),toggle=el('input');d.dataset.index=String(i);d.dataset.promptId=p.identifier;toggle.type='checkbox';toggle.checked=e.enabled;toggle.setAttribute('aria-label','Активен: '+(p.name||p.identifier));
     const title=button('',()=>{expanded=expanded===p.identifier?null:p.identifier;paint();if(expanded)revealText(expanded)});title.className='prompt-row-title';title.setAttribute('aria-expanded',String(expanded===p.identifier));title.append(el('span','prompt-type-glyph',p.marker?'♟':'✶'),el('span','prompt-name',p.name||p.identifier));
     const grip=el('button','prompt-grip','☰');grip.type='button';grip.title='Перетащить модуль · ↑ ↓ на клавиатуре';grip.setAttribute('aria-label','Переместить '+(p.name||p.identifier));grip.onpointerdown=e=>beginDrag(e,i,grip);grip.onkeydown=e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(i,i+(e.key==='ArrowUp'?-1:1))}};
     const up=button('↑',()=>move(i,i-1)),down=button('↓',()=>move(i,i+1));
     up.disabled=!i;down.disabled=i===entries.length-1;up.setAttribute('aria-label','Поднять '+(p.name||p.identifier));down.setAttribute('aria-label','Опустить '+(p.name||p.identifier));
     toggle.onchange=()=>{
      e.enabled=toggle.checked;
      if(p.identifier==='chatHistory'||isPostHistory(p)){arrange();paint()}
      else{d.classList.toggle('prompt-disabled',!e.enabled);amount.textContent=e.enabled?labelBlock(p):'—';updateOverview()}
      if(e.builtin)setFormatSwitch(e.builtin,e.enabled);else markPreset();
     };
     d.classList.toggle('prompt-disabled',!e.enabled);const amount=el('span','prompt-amount',e.enabled?labelBlock(p):'—');amount.title='Токены текста до раскрытия макросов; точнее — в Prompt Inspector';const remove=transferIcon('Убрать из списка: '+(p.name||p.identifier),'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7',()=>removeFromList(p.identifier));remove.classList.add('prompt-remove');const edit=transferIcon('Редактировать: '+(p.name||p.identifier),'M4 20h4L20 8l-4-4L4 16v4M13 7l4 4',()=>title.click());edit.classList.add('prompt-edit-icon');edit.setAttribute('aria-expanded',String(expanded===p.identifier));
     if(e.builtin){
      d.classList.add('prompt-builtin');d.dataset.builtin=e.builtin;
      const glyph=title.querySelector('.prompt-type-glyph');
      glyph.textContent='✧';glyph.title='Встроенный промпт';
      toggle.title='Включить в этом пресете';
      if(e.builtin==='chronicle'){
       const lock=el('span','prompt-dynamic-lock','✦');lock.title='Активность определяется Хроникой';lock.setAttribute('aria-label','Активность определяется Хроникой');
       row.append(grip,title,edit,lock,amount);
      }else row.append(grip,title,edit,toggle,amount);
     }else if(minimal){
      grip.disabled=true;grip.title='Встроенный минимальный пресет';
      row.append(grip,title,amount);
     }else row.append(grip,title,edit,toggle,amount);
     d.append(row);allRows.push(d);
     if(expanded!==p.identifier)continue;
     const detail=el('div','prompt-detail'),orderTools=el('div','prompt-order-tools');d.append(detail);
     if(e.builtin){
      detail.append(el('p','panel-note',e.builtin==='chronicle'?'Встроенные инструкции Хроники · system. Положение сохраняется для этого пресета.':'Встроенный промпт · system. Текст общий. Положение и включение сохраняются для этого пресета.'));
      mountFormatField(detail,editor,e,editFormat,()=>resetPosition(e.builtin));
      orderTools.append(up,down);detail.append(orderTools);continue;
     }
     if(minimal){
      detail.append(el('p','panel-note',p.content||'Динамический маркер · '+p.identifier));continue;
     }
     orderTools.append(up,down,remove);
     if(!p.marker){const t=field(detail,'Текст модуля',p.content??'','textarea');t.rows=9;macroList(t);t.oninput=()=>{p.content=t.value;amount.textContent=e.enabled?labelBlock(p):'—';updateOverview();paintLibrary();countLater();markPreset()}}else detail.append(el('p','panel-note','Динамический маркер · '+p.identifier));
     const nm=field(detail,'Название модуля',p.name??p.identifier),wasPost=isPostHistory(p);nm.oninput=()=>{p.name=nm.value;title.querySelector('.prompt-name').textContent=p.name;paintLibrary();markPreset()};
     nm.onchange=()=>{if(wasPost!==isPostHistory(p)){arrange();paint()}};
     const r=choice(detail,'Роль модуля',[['system','system'],['user','user'],['assistant','assistant']],p.role??'system');r.onchange=()=>{p.role=r.value;markPreset()};
     const pos=choice(detail,'Позиция модуля',[['0','В порядке пресета'],['1','В глубине истории']],String(p.injection_position??0));pos.onchange=()=>{p.injection_position=Number(pos.value);markPreset()};
     const dep=field(detail,'Глубина модуля',p.injection_depth??0,'number');dep.oninput=()=>{p.injection_depth=Number(dep.value);markPreset()};
     const pri=field(detail,'Порядок инъекции',p.injection_order??100,'number');pri.oninput=()=>{p.injection_order=Number(pri.value);markPreset()};
     detail.append(orderTools);
    }
    filterRows();list.scrollTop=scrollTop;if(focusId&&focusKind){const row=list.querySelector('[data-prompt-id="'+CSS.escape(focusId)+'"]');row?.querySelector(focusKind==='title'?'.prompt-row-title':'.prompt-grip')?.focus({preventScroll:true})}
   }
   const commitOrder=()=>{const rows=ordinary().map(e=>({identifier:e.p.identifier,enabled:e.enabled}));const o=orders.find(x=>String(x.character_id)===editingOrder);if(o)o.order=rows;else {orders.push({character_id:editingOrder,order:rows});preset.prompt_order=orders};};
   order.onchange=()=>{commitOrder();prepare();markSettings()};prepare();

   const format=el('details','panel-card story-format');
   format.append(el('summary','','🔒 Встроенный формат ответа'),el('p','panel-note','Тексты сохраняются для всех ролевых пресетов. Тумблер и порядок действуют только в текущем пресете. Инструкции Хроники зависят от её настроек: здесь можно менять их положение. По умолчанию формат и Хроника стоят перед историей, а напоминание — перед Post History. Перемещай серебристые строки выше, чтобы изменить порядок в этом пресете.'));
   for(const entry of Object.values(builtins)){
    const key=entry.builtin;
    if(key==='chronicle'){mountFormatField(format,editor,entry,editFormat);continue}
    const add=button('＋ Вернуть в список · '+formatNames[key],()=>{
     setFormatSwitch(key,false);arrange();paint();countLater();
     say('Промпт возвращён выключенным. Включи его тумблером в списке.');
    });
    add.dataset.addFormat=key;add.hidden=entries.includes(entry);format.append(add);
    mountFormatField(format,editor,entry,editFormat);
   }
   editor.append(format);
   const collectUtilities=mountUtilityPrompts(editor,minimal?null:preset,minimal,markPreset);
   if(minimal){ready();return}
   const snapshot=()=>{commitOrder();collectUtilities();if(generationEditor.touched||generationEditor.stored)preset.extensions={...preset.extensions,[generationKey]:generationEditor.snapshot()};return {name:name.value,preset}};
   // Generation-only settings do not change display regex, catalog names,
   // or the active preset. Do not fetch the complete preset again and reset
   // the reader worker for XHigh/Auto, temperature, or other sampling edits.
   // A concurrent ordinary edit is tracked independently and still refreshes
   // after its own successful save, not after a stale generation-only write.
   let savedDisplayEdit=displayEdit;
   presetSave=createIdentityAutosave({snapshot,initial:JSON.stringify(snapshot()),onState:notice,write:async value=>{
    const target=displayEdit,saved=await api('/'+v.id,{...value,revision:v.revision});
    v=saved;record=saved;const entry=catalog.find(x=>x.id===saved.id);if(entry){const renamed=entry.name!==saved.name;entry.name=saved.name;entry.revision=saved.revision;if(renamed)fillChoices(choose.value)}
    if(target!==savedDisplayEdit){savedDisplayEdit=target;document.dispatchEvent(new CustomEvent('starlight:display-rules',{detail:{source:'preset-save'}}))}
   }});
   name.oninput=markPreset;
   ready();
  }
  choose.disabled=true;file.disabled=true;syncTransfer();settings.inert=true;await safe(()=>loadEditor(false))();
  const initial=snapshotSettings();lastGlobal=JSON.stringify(initial.global);lastLocal=JSON.stringify(initial.local);
  settingsSave=createIdentityAutosave({snapshot:snapshotSettings,initial:JSON.stringify(initial),onState:notice,write:async value=>{
   const global=JSON.stringify(value.global),local=JSON.stringify(value.local);
   if(global!==lastGlobal||!common||value.noteVersion!==savedNoteVersion){const updateNote=value.noteVersion!==savedNoteVersion;const v=await api('/shared',{settings:{...value.global,...(updateNote?{note:value.note}:{})}});common=v.settings;lastGlobal=global;if(updateNote)savedNoteVersion=value.noteVersion;document.dispatchEvent(new Event('starlight:display-rules'))}
   if(story&&local!==lastLocal){const current=currentStory();if(current?.id!==story.id)throw Error('История изменилась');story=await saveSpectrum(current,{...(current.spectrum??{}),...value.local});lastLocal=local}
  }});
  const onSettingsEdit=e=>{if(e.target===order)return;if(noteControls.has(e.target))noteVersion++;markSettings()};
  settings.addEventListener('input',onSettingsEdit);
  settings.addEventListener('change',onSettingsEdit);
  let switching=false;
  async function switchPreset(){
   const next=choose.value;
   if(switching||next===activeChoice)return;
   if(manageBusy){choose.value=activeChoice;return}
   switching=true;choose.disabled=true;file.disabled=true;syncTransfer();settings.inert=true;
   editor.inert=true;editor.setAttribute('aria-busy','true');
   try{
    // Save edits to the old preset first. The selected ID must not depend
    // on rendering a potentially large editor or re-reading a mutable select.
    await trackIdentityWrite((async()=>{
     await Promise.all([presetSave?.flush(),formatSave.flush(),settingsSave.flush()]);
     notice('saving');
     const settings={...snapshotSettings().global,preset:next||null};
     const saved=await api('/shared',{selectPreset:settings.preset,settings});
     if(saved.settings?.preset!==settings.preset)throw Error('Сервер не подтвердил выбор пресета');
     common=saved.settings;activeChoice=next;choose.value=next;
     document.dispatchEvent(new Event('starlight:display-rules'));
     notice('saved');
    })());
    if(live())await loadEditor();
    lastGlobal=JSON.stringify(snapshotSettings().global);
   }catch(e){
    editor.inert=false;editor.removeAttribute('aria-busy');
    if(activeChoice!==next){
     choose.value=activeChoice;
     throw Error('Пресет не переключён. '+e.message);
    }
    throw Error('Пресет выбран, но редактор не загрузился. '+e.message);
   }finally{switching=false;choose.disabled=false;file.disabled=false;settings.inert=false;syncTransfer();paintManage()}
  }
  choose.oninput=choose.onchange=safe(switchPreset);choose.disabled=false;file.disabled=false;settings.inert=false;syncTransfer();
  if(editor.isConnected)finish();
 }
 function mountNativeInjections(v,host){
  const panel=el('details','panel-card native-injections');
  const trace=Array.isArray(v.trace)?v.trace:[],messages=Array.isArray(v.messages)?v.messages:[];
  const entries=trace.flatMap((t,index)=>{
   const source=t.source??'',native=source.startsWith('magic:')||source.startsWith('utility:')||source.startsWith('memory:')||(source==='draft'&&v.utilityMode)||(source==='preset:main'&&v.versions?.preset===null);
   if(!native)return [];
   const label=source==='draft'?'utility:'+v.utilityMode:source==='preset:main'?'preset:main · встроенный пресет / переопределение персонажа':source;
   return [{t,label,message:messages[index]}];
  });
  panel.append(el('summary','','Native Injections · '+entries.length),el('p','panel-note','Локальный снимок до преобразования ролей. Здесь только активные блоки встроенных механизмов и памяти; их текст может включать пользовательские данные. Отдельные запросы Chronicle, Summary, Genesis и Anima сюда не входят.'));
  if(!entries.length)panel.append(el('p','panel-note','В этом снимке нет блоков перечисленных встроенных механизмов.'));
  for(const {t,label,message} of entries){
   const item=el('details','panel-card');item.append(el('summary','',label+' · '+t.role+' · ≈'+t.estimatedTokens));
   const content=el('div');item.append(content);
   item.addEventListener('toggle',()=>{if(!item.open||content.childElementCount)return;const pre=el('pre','panel-note',typeof message?.content==='string'?message.content:'Текст недоступен в этом снимке.');pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';content.append(pre)});
   panel.append(item);
  }
  panel.append(el('p','panel-note','Порядок всех блоков — ниже. Предпросмотр не отправляет запрос и не воспроизводит автоматически режимы открытия, свайпа или продолжения. Фактическое тело последнего отправленного запроса доступно в Observatory → Показать последний payload; параметры и результат провайдера — в журнале Observatory.'));
  host.append(panel);
 }
 function showResult(v,host){
  host.replaceChildren();const b=v.budget;host.append(el('h3','',v.blocked?'⚠ Требуется проверка':'✧ Снимок собран'),el('p','panel-note','≈ '+b.estimated+' / '+b.available+' токенов · резерв '+b.output+' · история '+b.kept+' · исключено '+b.dropped),el('p','panel-note',(b.method??'Оценка')+' · Отправлено провайдеру: нет.'));
  if(b.engine==='silver-spectrum')host.append(el('p','panel-note','Silver Spectrum · исходные блоки ChatCompletion · остаток '+b.remaining+' токенов'));
  if(v.macroEngine)host.append(el('p','panel-note','Macro Engine · '+(v.macroEngine==='silly-original'?'Оригинальный SillyTavern · Chevrotain + CST Walker':'Встроенный Spectrum · '+(v.macroParser??'portable'))));
  if(v.macroEngineStatus==='portable-missing-dependencies'||v.macroEngineStatus==='portable-startup-check-failed')host.append(el('p','panel-note','Оригинальный движок не прошёл автоматическую проверку. Используется Spectrum: '+(v.macroEngineStatus==='portable-missing-dependencies'?'не установлены зависимости.':'ошибка инициализации.')));
  for(const w of v.warnings)host.append(el('p','library-error',w));
  mountNativeInjections(v,host);
  const trace=el('details','panel-card');trace.append(el('summary','','Порядок и роли · '+v.trace.length));for(const t of v.trace)trace.append(el('p','panel-note',t.role+' · '+t.source+' · ≈'+t.estimatedTokens+(t.depth===null?'':' · depth '+t.depth)));host.append(trace);
  const lore=el('details','panel-card');lore.append(el('summary','','Активация лора · '+v.lore.length));if(v.loreEngine)lore.append(el('p','panel-note','Silver Lore · '+v.loreEngine.name+' · '+v.loreEngine.loops+' проходов поиска'+(v.loreEngine.overflow?' · достигнут бюджет':'')));for(const t of v.lore)lore.append(el('p','panel-note',(t.active?'✓ ':'— ')+t.label+' · '+(t.scope?t.scope+' · ':'')+t.reason));host.append(lore);
  if(v.postProcessing)host.append(el('p','panel-note','Prompt Post-Processing · '+v.postProcessing.mode+' · '+v.postProcessing.before+' → '+v.postProcessing.after+' блоков · ≈ '+v.postProcessing.estimated+' токенов после преобразования; выше — бюджет исходной компиляции. Native API и inline media могут дополнительно изменить формат.'));
  const payload=el('details','panel-card');payload.append(el('summary','','JSON запроса · локально'));const text=el('textarea','');text.readOnly=true;text.rows=12;text.value=JSON.stringify({messages:v.processedMessages??v.messages},null,2);payload.append(text);host.append(payload,button('Экспорт снимка JSON',()=>download('starlight-prompt-preview',v)));
 }
 return safe(refresh)();
}
