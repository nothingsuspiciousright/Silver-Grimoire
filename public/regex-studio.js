import {panelPaint} from './loading.js';
import {createIdentityAutosave} from './identity-autosave.js';
import {currentStory,reapplyRecentRegex} from './narrative.js';
import {scriptList,setScriptList,importedRules,validateRules,validateScriptEdit,nativeFeatures,nativeSettings,effectivePresetId,lastInspectedPreset,characterScripts,characterScriptsAllowed,setCharacterScripts} from './regex-core.js';
import {mountDisplayRules} from './display-regex.js';
import {splitMessage,headerFields,recapText,speechParts,recapInlineTokens,headerWeather,headerStarfall,headerGlitch,headerEffect,headerDisplayField} from './manuscript-core.js';
import {renderManuscript} from './manuscript.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn,label=t)=>{const b=el('button','',t);b.type='button';b.onclick=fn;b.setAttribute('aria-label',label);return b};
function exportIcon(label,fn){const b=actionIcon(button('',fn,label),'download');b.classList.add('regex-export','icon-button');b.title=label;return b}
function actionIcon(b,kind){
 const shapes={download:'M8 2.5v8m-3-3 3 3 3-3M3 10.5v3h10v-3',menu:'M5 8h.01M8 8h.01M11 8h.01',edit:'M3 11.8 2.5 14l2.2-.5L12 6.2 9.8 4 3 11.8ZM9.8 4l1.5-1.5 2.2 2.2L12 6.2',trash:'M3 5h10M6 3h4M5 5l.5 8h5L11 5M7 7v4M9 7v4'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');path.setAttribute('d',shapes[kind]);if(kind==='menu')path.setAttribute('stroke-width','2.3');svg.append(path);b.replaceChildren(svg);b.classList.add('regex-action');return b
}
const field=(host,label,value='',type='text')=>{const l=el('label',type==='checkbox'?'setting-toggle':'library-field',label),i=el(type==='textarea'?'textarea':'input');if(type!=='textarea')i.type=type;if(type==='checkbox')i.checked=!!value;else if(type!=='file')i.value=value??'';i.setAttribute('aria-label',label);l.append(i);host.append(l);return i};
function select(host,label,options,value){const l=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o)}s.value=value;l.append(s);host.append(l);return s}
const download=(name,v)=>{const u=URL.createObjectURL(new Blob([JSON.stringify(v,null,2)],{type:'application/json'})),a=el('a');a.href=u;a.download=name.replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
const newId=()=>globalThis.crypto?.randomUUID?.()??'rx-'+Date.now().toString(36)+'-'+Array.from(crypto.getRandomValues(new Uint32Array(2)),x=>x.toString(36)).join('-');
const sampleRule=()=>({id:newId(),scriptName:'New script',findRegex:'',replaceString:'',trimStrings:[],placement:[2],disabled:false,markdownOnly:false,promptOnly:true,runOnEdit:true,substituteRegex:0,minDepth:null,maxDepth:null});
const clone=x=>structuredClone(x);
const headers={'Content-Type':'application/json','X-Starlight-Import':'1'};
async function api(url,body){const r=await fetch(url,body===undefined?{}:{method:'POST',headers,body:JSON.stringify(body)}),v=await r.json();if(!r.ok)throw Error(v.error||'HTTP '+r.status);return v}
function changed(){document.dispatchEvent(new Event('starlight:display-rules'))}
// Invalid input is private to this library, scope and last saved version.
// Never feed it to an executor or silently replace a newer server revision.
const localDrafts=new Map();
function draftStore(scope){
 const prefix='starlight-regex-draft-v1:'+document.querySelector('meta[name="starlight-draft-scope"]')?.content+':'+scope+':';
 const key=r=>prefix+(r.id!=null?'id:'+r.id:'anonymous:'+JSON.stringify([r.scriptName,r.findRegex]));
 const baseline=r=>JSON.stringify({...r,disabled:false});
 return {
  read(r){
   const k=key(r);
   try{const d=localDrafts.get(k)??JSON.parse(localStorage.getItem(k));if(d?.base===baseline(r))return {...d.rule,disabled:r.disabled}}catch{}
   return null;
  },
  keep(r,rule){
   const k=key(r),d={base:baseline(r),rule};localDrafts.set(k,d);
   try{localStorage.setItem(k,JSON.stringify(d));return true}catch{return false}
  },
  clear(r){const k=key(r);localDrafts.delete(k);try{localStorage.removeItem(k)}catch{}}
 };
}
export function mountScriptList(parent,{title,rules,enabled=true,onChange=()=>{},transfer=null,scope=title,focusRefs=[]}){
 const drafts=draftStore(scope);
 let list=clone(rules),on=enabled,expanded=-1,menu=-1,drag=null;const highlighted=new Set(list.filter((r,i)=>focusRefs.some(ref=>ref.id!=null?r.id===ref.id:ref.index===i&&ref.name===String(r.scriptName??'Unnamed script'))));
 const root=el('details','panel-card regex-list');root.open=true;const heading=el('summary',''),body=el('div','regex-list-body'),tools=el('div','regex-tools'),status=el('p','panel-note'),rows=el('div','regex-rows');root.append(heading,body);body.append(tools,status,rows);parent.append(root);
 const toggle=field(tools,'Включить область действия',on,'checkbox'),search=field(tools,'Поиск скриптов','','search');const scopeInfo=el('small','regex-scope-info');tools.append(scopeInfo);toggle.onchange=()=>{on=toggle.checked;notify();paint()};search.oninput=()=>{rows.scrollTop=0;paint()};
 function notify(){onChange(clone(list),on)}
 function safe(fn){return async()=>{try{await fn();status.textContent=''}catch(e){status.textContent=e.message}}}
 function move(i,j){if(i===j||j<0||j>=list.length)return;const [r]=list.splice(i,1);list.splice(j,0,r);expanded=menu=-1;notify();paint()}
 function editor(host,rule,i,row){
  const pending=drafts.read(rule),r=pending??rule;
  const name=field(host,'Название скрипта',r.scriptName),find=field(host,'Найти по Regex',r.findRegex,'textarea'),replace=field(host,'Заменить на',r.replaceString,'textarea'),trim=field(host,'Удаляемые строки (по одной на строку)',(r.trimStrings??[]).join('\n'),'textarea');
  const placements=el('div','regex-placements');host.append(placements);const known=[1,2,3,5,6],picks=known.map((v,j)=>[v,field(placements,['Ввод пользователя','Ответ модели','Слеш-команда','Лорбуки','Рассуждения'][j],r.placement?.includes(v),'checkbox')]);
  const md=field(host,'Только отображение (Display Only)',r.markdownOnly,'checkbox'),pr=field(host,'Только промпт (Prompt Only)',r.promptOnly,'checkbox'),edit=field(host,'Выполнять при редактировании',r.runOnEdit,'checkbox'),sub=select(host,'Подстановка в Regex',[['0','Нет'],['1','Без экранирования'],['2','С экранированием']],String(r.substituteRegex??0)),min=field(host,'Минимальная глубина',r.minDepth??'','number'),max=field(host,'Максимальная глубина',r.maxDepth??'','number');
  const collect=()=>({...r,scriptName:name.value,findRegex:find.value,replaceString:replace.value,trimStrings:trim.value?trim.value.split('\n'):[],placement:[...(r.placement??[]).filter(v=>!known.includes(v)),...picks.filter(([,c])=>c.checked).map(([v])=>v)],markdownOnly:md.checked,promptOnly:pr.checked,runOnEdit:edit.checked,substituteRegex:Number(sub.value),minDepth:min.value===''?null:Number(min.value),maxDepth:max.value===''?null:Number(max.value)});
  const hint=el('small','panel-note');hint.setAttribute('role','status');
  const update=()=>{
   if(!host.isConnected||list[i]!==rule)return;
   const next=collect();
   try{
    if(!min.validity.valid||!max.validity.valid)throw Error('Проверь глубину');
    validateScriptEdit(next);
   }catch(e){
    hint.textContent=(drafts.keep(rule,next)?'Черновик сохранён локально':'Черновик только до перезагрузки')+' · '+e.message;
    find.setAttribute('aria-invalid','true');return;
   }
   drafts.clear(rule);hint.textContent='';find.removeAttribute('aria-invalid');
   if(JSON.stringify(next)===JSON.stringify(rule))return;
   // Keep row actions bound to the same object and leave the caret untouched.
   Object.assign(rule,next);
   const label=row.querySelector('.regex-open');label.title=label.textContent=rule.scriptName;
   for(const [index,action] of ['Изменить порядок:','Открыть:','Включить:','Действия:','Редактировать:','Удалить:'].entries())row.children[index].setAttribute('aria-label',action+' '+rule.scriptName);
   notify();
  };
  if(pending){hint.textContent='Локальный черновик · исправь выражение для автосохранения';find.setAttribute('aria-invalid','true')}
  host.addEventListener('input',e=>{if(!e.isComposing)update()});
  host.addEventListener('compositionend',update);host.addEventListener('change',update);
  host.append(hint,exportIcon('Экспорт JSON',()=>download(name.value||'regex',collect())));
 }
 function paint(){
  const scrollTop=rows.scrollTop,focused=document.activeElement,focusIndex=rows.contains(focused)?focused.closest('.regex-script')?.dataset.index:null,focusLabel=focused?.getAttribute('aria-label');
  heading.textContent=title+' · '+list.length+' скриптов';scopeInfo.textContent=list.filter(rule=>!rule.disabled).length+' / '+list.length+' включено'+(!on?' · область выключена':'');rows.replaceChildren();const q=search.value.toLowerCase();
  for(const [i,r] of list.entries()){
   if(q&&!String(r.scriptName??'').toLowerCase().includes(q))continue;
   const box=el('div','regex-script'+(r.disabled?' regex-disabled':'')),row=el('div','regex-row');box.dataset.index=i;if(highlighted.has(r)){box.classList.add('regex-diagnostic-target');box.setAttribute('aria-description','Предупреждение о совместимости HTML')}rows.append(box);box.append(row);
   const grip=button('⠿',()=>{},'Изменить порядок: '+(r.scriptName??i));grip.className='prompt-grip';grip.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(i,i+(e.key==='ArrowUp'?-1:1))}};
   grip.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;drag={i,y:e.clientY};grip.setPointerCapture(e.pointerId)};
   grip.onpointerup=e=>{const d=drag;drag=null;if(!d||Math.abs(e.clientY-d.y)<6)return;const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.regex-script');if(hit&&rows.contains(hit))move(i,Number(hit.dataset.index))};grip.onpointercancel=()=>drag=null;grip.onlostpointercapture=()=>drag=null;
   const label=button(r.scriptName??'Безымянный скрипт',()=>{expanded=expanded===i?-1:i;menu=-1;paint()},'Открыть: '+(r.scriptName??'Безымянный скрипт'));label.className='regex-name regex-open';label.title=label.textContent;label.setAttribute('aria-expanded',String(expanded===i));
   const active=el('input');active.type='checkbox';active.checked=!r.disabled;active.setAttribute('aria-label','Включить: '+label.textContent);active.onchange=()=>{r.disabled=!active.checked;notify();paint()};
   row.append(grip,label,active,button('…',()=>{menu=menu===i?-1:i;expanded=-1;paint()},'Действия: '+label.textContent),button('✎',()=>{expanded=expanded===i?-1:i;menu=-1;paint()},'Редактировать: '+label.textContent),button('⌫',()=>{if(confirm('Удалить: '+label.textContent+'?')){drafts.clear(r);list.splice(i,1);expanded=menu=-1;notify();paint()}},'Удалить: '+label.textContent));
   for(const [j,kind] of ['menu','edit','trash'].entries())actionIcon(row.children[j+3],kind);
   if(menu===i){const m=el('div','regex-menu');box.append(m);m.append(button('↑',()=>move(i,i-1),'Переместить вверх'),button('↓',()=>move(i,i+1),'Переместить вниз'),button('Дублировать',()=>{list.splice(i+1,0,{...clone(r),id:newId()});menu=-1;notify();paint()}),exportIcon('Экспорт JSON',()=>download(r.scriptName??'regex',r)));
    if(transfer){m.append(button(transfer.copyLabel,safe(()=>transfer.run(i,false,clone(list),on))),button(transfer.moveLabel,safe(()=>transfer.run(i,true,clone(list),on))))}
   }
   if(expanded===i){const d=el('div','regex-editor');box.append(d);editor(d,r,i,row)}
  }
  if(!rows.childElementCount)rows.append(el('p','panel-empty',q?'Скрипты не найдены.':'В этой области пока нет скриптов.'));
  rows.scrollTop=scrollTop;if(focusIndex!==null&&focusIndex!==undefined&&focusLabel){const box=rows.querySelector('[data-index="'+CSS.escape(focusIndex)+'"]');const target=[...(box?.querySelectorAll('.regex-row [aria-label]')??[])].find(n=>n.getAttribute('aria-label')===focusLabel);target?.focus({preventScroll:true})}
 }
 const input=field(tools,'Импортировать скрипты','','file');input.multiple=true;input.accept='.json,application/json';input.onchange=safe(async()=>{let incoming=[];for(const f of input.files){if(f.size>8*1024*1024)throw Error('Размер файла превышает 8 МиБ');incoming.push(...importedRules(JSON.parse(await f.text())))}if(!incoming.length)return;const replace=confirm('Заменить существующие скрипты? «Отмена» — объединить, сохранив текущий порядок.');const next=replace?incoming:[...list,...incoming];validateRules(next);if(!confirm('Импортировать '+incoming.length+' скриптов ('+(replace?'замена':'объединение')+')?'))return;list=clone(next);expanded=menu=-1;notify();paint();input.value=''});
 tools.append(button('＋ Скрипт',()=>{list.push(sampleRule());expanded=list.length-1;search.value='';notify();paint()}),exportIcon('Экспортировать все в JSON',()=>download(title,list)));
 paint();return {get:()=>clone(list),enabled:()=>on};
}
export function mountRegexStudio(parent,diagnostic=[]){
 // Ordinary atlas navigation passes null; diagnostic navigation passes refs.
 diagnostic=Array.isArray(diagnostic)?diagnostic.filter(x=>x&&typeof x==='object'):[];
 const root=el('section','regex-studio'),status=el('p','library-status');parent.append(root);status.setAttribute('role','status');root.append(status);let busy=false,epoch=0,viewedPreset=undefined,focusPending=Array.isArray(diagnostic)&&diagnostic.length>0;
 const safe=fn=>async()=>{if(busy)return;busy=true;try{await fn()}catch(e){status.textContent=e.message;status.setAttribute('role','alert')}finally{busy=false}};
 async function paint(){
  const ticket=++epoch,story=currentStory();
  let [g,shared,catalog]=await Promise.all([api('/api/regex/global'),api('/api/spectrum/shared'),api('/api/spectrum')]);
  const activeId=effectivePresetId(story,shared.settings),items=catalog.items??[],recent=lastInspectedPreset();
  if(viewedPreset===undefined)viewedPreset=activeId??(items.some(x=>x.id===recent)?recent:null);
  const presetId=viewedPreset;let p=null,presetError=null;
  if(presetId)try{p=await api('/api/spectrum/'+presetId)}catch(e){presetError=e.message}
  let character=null,characterError=null;const characterId=story?.assistant?null:story?.identity?.character;if(characterId)try{character=await api('/api/identity/'+characterId)}catch(e){characterError=e.message}
  if(!root.isConnected||ticket!==epoch)return;
  const finish=panelPaint(root);root.replaceChildren(status);
  const activeName=items.find(x=>x.id===activeId)?.name??(activeId?'Неизвестный сохранённый пресет':'Встроенный пресет');
  const selector=el('div','regex-preset-picker');selector.append(el('p','panel-note','Активный RP-пресет · '+(story?.assistant?'Режим ассистента (RP-пресет не применяется)':activeName)));
  const picker=select(selector,'Просмотреть пресет',[['','Встроенный пресет'],...items.map(x=>[x.id,x.name+(x.id===activeId?' · активен':'')])],presetId??'');root.append(selector);
  if(presetError)selector.append(el('p','panel-note','Пресет недоступен: '+presetError));
  if(p&&presetId!==activeId)selector.append(el('p','panel-note','Просмотр сохранённого пресета · не используется в генерации'));
  const promptRegex=field(selector,'Включить Prompt Regex',(shared.settings??story?.spectrum)?.regex!==false,'checkbox');
  promptRegex.onchange=safe(async()=>{const previous=(shared.settings??story?.spectrum)?.regex!==false;promptRegex.disabled=true;try{const {note:localNote,summary:localSummary,scenario:localScenario,...fallback}=story?.spectrum??{};shared=await api('/api/spectrum/shared',{settings:fallback,runtimeSettings:{regex:promptRegex.checked}});promptRegex.checked=shared.settings?.regex!==false;status.textContent='✧ Сохранено';document.dispatchEvent(new Event('starlight:display-rules'))}catch(e){promptRegex.checked=previous;throw e}finally{promptRegex.disabled=false}});

  let gs,ps,cs,auto;const mark=()=>auto?.changed();
  const saveGlobal=async(rules,enabled,native=nativeSettings(g.native))=>{g=await api('/api/regex/global',{revision:g.revision,rules,enabled,native});changed()};
  const savePreset=async(rules,enabled)=>{if(!p)throw Error('Сначала выбери сохранённый пресет в Prompt Engine');const preset=setScriptList(clone(p.preset),rules);preset.extensions={...preset.extensions,starlight_regex_enabled:enabled};p=await api('/api/spectrum/'+p.id,{name:p.name,revision:p.revision,preset});changed()};
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const nativeValues=()=>Object.fromEntries(controls.map(([k,n])=>[k,n.checked]));
  async function doTransfer(fromGlobal,index,move,rules,enabled){
   if(busy)throw Error('Уже идёт другое сохранение');busy=true;
   root.inert=true;try{
    await auto.flush();
    if(!p)throw Error('Сначала выбери сохранённый пресет');const source=fromGlobal?gs:ps,dest=fromGlobal?ps:gs,sourceSaved=fromGlobal?g.rules:scriptList(p.preset),destSaved=fromGlobal?scriptList(p.preset):g.rules;
    if(JSON.stringify(rules)!==JSON.stringify(sourceSaved)||JSON.stringify(dest.get())!==JSON.stringify(destSaved)||enabled!==(fromGlobal?g.enabled!==false:p.preset.extensions?.starlight_regex_enabled!==false)||dest.enabled()!==(fromGlobal?p.preset.extensions?.starlight_regex_enabled!==false:g.enabled!==false))throw Error('Скрипты изменились во время переноса; повтори попытку.');
    const item=clone(rules[index]),target=dest.get();if(!item)throw Error('Скрипт больше не существует');
    if(!move)item.id=newId();else if(item.id!=null&&target.some(x=>x.id===item.id))throw Error('Совпадают идентификаторы в месте назначения; разреши конфликт перед переносом');
    if(!confirm((move?'Перенести':'Скопировать')+' '+item.scriptName+'? '+(!move?'Обе включённые копии могут выполняться.':'Сначала сохраняется место назначения, затем удаляется исходная копия.')))return;
    validateRules([...target,item]);const writeDest=fromGlobal?savePreset:saveGlobal,writeSource=fromGlobal?saveGlobal:savePreset;
    await writeDest([...target,item],dest.enabled());
    if(move){try{await writeSource(rules.filter((_,i)=>i!==index),enabled)}catch(e){changed();await paint();status.textContent='Назначение сохранено, исходник оставлен. Перенос не завершён: '+e.message;return}}
    changed();await paint();status.textContent=move?'Перемещено':'Скопировано';
   }finally{root.inert=false;busy=false}
  }
  const built=el('details','panel-card regex-list');built.open=true;built.append(el('summary','','✧ Native Scripts · Constellations'),el('p','panel-note','Только встроенное отображение, независимо от импортированных скриптов. При выключении остаётся обычный читаемый текст. Импортированные скрипты отображения поддерживают изолированные HTML, SVG и CSS; активное содержимое не выполняется.'));root.append(built);
  const flags=nativeSettings(g.native),nativeRows=el('div','native-regex-rows');built.append(nativeRows);
  const examples={header:'<mobile_header location="Winter Garden" time="23:42" weather="Snow" />',stat:'<statblock>Scene state</statblock>\n[CURRENT POSES AND PHYSICAL CONTACT]Standing by the window[/CURRENT POSES AND PHYSICAL CONTACT]',recap:'<en><details><summary>Recap</summary>One remembered event.</details></en>',transition:'[LOCATION CHANGE — Winter Garden]',paper:'<letter>Dear friend,</letter>',dialogue:'She thought *"not today"*. "Good evening," she said.',recapAccents:'<en>[LOCATION CHANGE — Garden] (CORE ITEM: silver key)</en>',reasoning:'<reasoning>Example reasoning text.</reasoning>'};
  const sources={header:[splitMessage,headerFields,headerEffect,headerWeather,headerStarfall,headerGlitch,headerDisplayField],stat:[splitMessage],recap:[splitMessage,recapText],transition:[splitMessage],paper:[splitMessage],dialogue:[speechParts],recapAccents:[recapInlineTokens],reasoning:[splitMessage]};
  const nativeDoc=(k,title,enabled)=>({type:'starlight-native-regex-rule',schema:1,id:k,scriptName:title,enabled,engine:'native-renderer',example:examples[k],sourceFiles:['public/manuscript-core.js','public/manuscript.js'],source:[...sources[k],renderManuscript].map(fn=>({name:fn.name,code:fn.toString()}))});
  const controls=nativeFeatures.map(([k,title])=>{
   const box=el('div','regex-script native-regex-script'),row=el('div','regex-row'),details=el('div','regex-editor native-regex-detail');details.hidden=true;box.dataset.nativeRule=k;box.append(row,details);nativeRows.append(box);
   const toggle=el('input');toggle.type='checkbox';toggle.checked=flags[k];toggle.onchange=mark;toggle.setAttribute('aria-label',title);
   const open=button(title,()=>{details.hidden=!details.hidden;open.setAttribute('aria-expanded',String(!details.hidden));if(!details.hidden&&!details.hasChildNodes())showDetails()},'Открыть: '+title);open.className='regex-name regex-open';open.setAttribute('aria-expanded','false');
   const exportOne=exportIcon('Экспортировать: '+title,()=>download('native-'+k,nativeDoc(k,title,toggle.checked)));row.append(open,toggle,exportOne);
   function showDetails(){
    details.append(el('p','panel-note','Встроенный обработчик · реализация доступна только для чтения. Можно импортировать состояние переключателя, но исходный код из JSON не выполняется.'));
    const example=field(details,'Пример текста',examples[k],'textarea');example.readOnly=true;
    const preview=el('div','native-regex-preview');details.append(preview);renderManuscript(preview,{text:examples[k],id:0,chosen:0,role:'assistant'},'story',new Set(),{...flags,[k]:true});
    const source=el('details','native-regex-source');source.append(el('summary','','Реализация · используемый парсер и обработчик отображения'));for(const f of nativeDoc(k,title,toggle.checked).source){source.append(el('h4','',f.name),el('pre','',f.code))}details.append(source,exportIcon('Экспорт JSON',()=>download('native-'+k,nativeDoc(k,title,toggle.checked))));
   }
   return [k,toggle]
  });
  const nativeFile=field(built,'Импорт настроек встроенных скриптов','','file');nativeFile.accept='.json,application/json';nativeFile.onchange=safe(async()=>{try{const f=nativeFile.files?.[0];if(!f)return;if(f.size>65536)throw Error('Файл встроенных настроек слишком велик');const v=JSON.parse(await f.text());if(v.type==='starlight-native-regex-rule'&&v.schema===1&&typeof v.enabled==='boolean'&&controls.some(([k])=>k===v.id)){controls.find(([k])=>k===v.id)[1].checked=v.enabled}else{if(v.type!=='starlight-native-regex'||v.schema!==1||!v.settings||typeof v.settings!=='object'||nativeFeatures.some(([k])=>typeof v.settings[k]!=='boolean'))throw Error('Некорректные встроенные настройки');for(const [k,n] of controls)n.checked=v.settings[k]}mark()}finally{nativeFile.value=''}});built.append(exportIcon('Экспорт настроек встроенных скриптов',()=>download('native-regex',{type:'starlight-native-regex',schema:1,settings:nativeValues()})));
  gs=mountScriptList(root,{title:'Глобальные скрипты',rules:g.rules,focusRefs:diagnostic.filter(x=>x.scope==='global'),enabled:g.enabled!==false,onChange:mark,scope:'global',transfer:p?{copyLabel:'Скопировать в текущий пресет',moveLabel:'Перенести в текущий пресет',run:(...args)=>doTransfer(true,...args)}:null});

  if(p){ps=mountScriptList(root,{title:'Скрипты пресета · '+p.name,rules:scriptList(p.preset),focusRefs:diagnostic.filter(x=>x.scope==='preset'),enabled:p.preset.extensions?.starlight_regex_enabled!==false,onChange:mark,scope:'preset:'+presetId,transfer:{copyLabel:'Скопировать в глобальные скрипты',moveLabel:'Перенести в глобальные скрипты',run:(...args)=>doTransfer(false,...args)}});}else{const empty=el('details','panel-card regex-list');empty.open=true;empty.append(el('summary','','Скрипты пресета · '+(story?.assistant?'Режим ассистента': 'Встроенный пресет')+' · 0 скриптов'),el('p','panel-note','Выбери сохранённый пресет в Prompt Engine и сохрани общие RP-настройки, чтобы увидеть его скрипты здесь.'));root.append(empty)}
  if(character){root.append(el('p','panel-note','Скрипты персонажа применяются только к этому персонажу, после глобальных скриптов и скриптов пресета. Для импортированных карт требуется явное разрешение.'));cs=mountScriptList(root,{title:'Скрипты персонажа · '+character.name,rules:characterScripts(character),focusRefs:diagnostic.filter(x=>x.scope==='character'),enabled:characterScriptsAllowed(character),onChange:mark,scope:'character:'+characterId});}else if(characterError)root.append(el('p','panel-note','Скрипты персонажа недоступны: '+characterError));
  const snapshot=()=>({global:{rules:gs.get(),enabled:gs.enabled(),native:nativeValues()},preset:ps?{rules:ps.get(),enabled:ps.enabled()}:null,character:cs?{rules:cs.get(),enabled:cs.enabled()}:null});
  const indicator=el('small','identity-autosave-status regex-autosave-status','✧ Автосохранение');indicator.setAttribute('role','status');selector.append(indicator);
  auto=createIdentityAutosave({snapshot,initial:JSON.stringify(snapshot()),delay:350,write:async value=>{
   const a=value.global,b=value.preset;
   if(!same(a.rules,g.rules)||a.enabled!==(g.enabled!==false)||!same(a.native,nativeSettings(g.native)))await saveGlobal(a.rules,a.enabled,a.native);
   if(b&&(!same(b.rules,scriptList(p.preset))||b.enabled!==(p.preset.extensions?.starlight_regex_enabled!==false)))await savePreset(b.rules,b.enabled);
   const v=value.character;if(v&&character&&(!same(v.rules,characterScripts(character))||v.enabled!==characterScriptsAllowed(character))){validateRules(v.rules);character=await api('/api/identity/'+character.id,{revision:character.revision,payload:setCharacterScripts(character.payload,v.rules),regexAllowed:v.enabled});changed()}
  },onState:(state,error)=>{indicator.dataset.state=state;indicator.textContent=state==='pending'?'✧ Есть изменения':state==='saving'?'✧ Сохраняется…':state==='saved'?'✧ Сохранено':'Не сохранено · '+(error?.message??'Ошибка')}});
  root.starlightDirty=()=>auto.dirty;root.starlightFlush=()=>auto.flush();
  picker.onchange=safe(async()=>{const next=picker.value||null;root.inert=true;try{await auto.flush();viewedPreset=next;await paint()}catch(e){picker.value=presetId??'';throw e}finally{root.inert=false}});
   if(story&&!story.assistant){const recentBox=el('section','panel-card');recentBox.append(el('h3','','Обычные Regex · история'),el('p','panel-note','Обычные скрипты сохраняют преобразованный текст однократно. Display Only и Prompt Only изменяют только отображение и промпт соответственно. Повторное применение обрабатывает до 40 последних необработанных сообщений по сохранённым активным правилам; сообщения, связанные с памятью, защищены. Отмена восстанавливает предыдущую ревизию.'));
    const feedback=el('p','panel-note','');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
    const reapply=button('Повторно применить Regex · последние 40 сообщений',async()=>{
     if(busy){feedback.textContent='Выполняется другая операция. Повтори позже.';return}
     if(!confirm('Применить сохранённые обычные скрипты один раз к последним 40 сообщениям? Ранее импортированные сообщения могут уже содержать изменения. Доступна отмена.'))return;
     busy=true;root.inert=true;reapply.disabled=true;feedback.textContent='Применение обычных Regex…';feedback.setAttribute('role','status');
     try{await auto.flush();const expected=currentStory();if(!expected||expected.id!==story.id)throw Error('История изменилась; открой Regex Studio снова');
      const result=await reapplyRecentRegex(expected);if(!result)throw Error('Результат обработки не получен');
      feedback.textContent=result.processed===0?'✓ Нет подходящих сообщений · уже обработаны или защищены памятью.':'✓ Regex: '+result.changed+' изменено / '+result.processed+' обработано';changed();
     }catch(e){feedback.setAttribute('role','alert');feedback.textContent='Ошибка Regex: '+e.message}
     finally{root.inert=false;busy=false;reapply.disabled=false}
    });recentBox.append(reapply,feedback);root.append(recentBox)}

  const legacy=el('details','panel-card');legacy.append(el('summary','','Старые локальные правила отображения'));root.append(legacy);mountDisplayRules(legacy);for(const ref of diagnostic.filter(x=>x.scope==='legacy')){const target=[...legacy.querySelectorAll('.legacy-regex-script')].find(x=>Number(x.dataset.regexIndex)===ref.index);if(target){legacy.open=true;target.classList.add('regex-diagnostic-target')}}
  legacy.append(button('Импортировать старые правила в глобальные',safe(async()=>{let old;try{old=JSON.parse(localStorage.getItem('starlight-display-rules-v1')||'[]')}catch{throw Error('Некорректные старые правила')};if(!old.length)throw Error('Старых правил нет');await auto.flush();if(!confirm('Скопировать старые правила в глобальные скрипты на сервере? Локальные оригиналы сохранятся как выключенная резервная копия.'))return;const mapped=old.map(r=>({...sampleRule(),scriptName:r.name,findRegex:'/'+r.pattern+'/'+r.flags,replaceString:r.replacement,disabled:r.enabled===false,markdownOnly:true,promptOnly:false,placement:[1,2]}));root.inert=true;try{await saveGlobal([...g.rules,...mapped],gs.enabled());localStorage.setItem('starlight-display-rules-v1-backup',JSON.stringify(old));localStorage.removeItem('starlight-display-rules-v1');changed();await paint();status.textContent='Старые правила перенесены; локальная резервная копия сохранена'}finally{root.inert=false}})));
  finish();
  if(focusPending){focusPending=false;const targets=root.querySelectorAll('.regex-diagnostic-target');status.textContent=targets.length?targets.length+' скриптов выделено · совместимость отображения HTML':'Указанные скрипты больше не находятся в активных областях';const target=targets[0];if(target&&!root.closest('[data-panel-pending]'))requestAnimationFrame(()=>{if(target.isConnected)target.scrollIntoView({block:'center',behavior:'instant'})})}
 }
 return safe(paint)();
}
