import {entryDefaults,entryView,patchEntry,positions as sourcePositions,secondaryModes as sourceSecondaryModes,scanFields as sourceScanFields,splitKeys,loreEntries,packEntries,unsupportedEntry} from './lore-core.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn,label=t)=>{const b=el('button','',t);b.type='button';b.onclick=fn;b.setAttribute('aria-label',label);return b};
const str=v=>String(v??'');
const pageSize=25;
// Translate only labels; all World Info mode and position values remain unchanged.
const positions=sourcePositions.map(([key,label])=>[key,['Перед персонажем','После персонажа','Перед заметкой автора','После заметки автора','На глубине','Перед примерами сообщений','После примеров сообщений','Выход (Outlet)'][key]??label]);
const secondaryModes=sourceSecondaryModes.map(([key,label])=>[key,['И любое (AND ANY)','Не все (NOT ALL)','Ни одно (NOT ANY)','И все (AND ALL)'][key]??label]);
const scanLabels={matchPersonaDescription:'Описание персоны',matchCharacterDescription:'Описание персонажа',matchCharacterPersonality:'Личность персонажа',matchCharacterDepthPrompt:'Промпт персонажа на глубине',matchScenario:'Сценарий',matchCreatorNotes:'Заметки автора карты'};
const scanFields=sourceScanFields.map(([key,label])=>[key,scanLabels[key]??label]);
export function mountLoreEditor(host,payload){
 let pairs=loreEntries(structuredClone(payload)),page=0,expanded=null,sort='original',filter='all',flush=()=>{},selected=new Set();
 const root=el('section','silver-lore-editor'),bar=el('div','lore-tools'),rows=el('div','lore-rows'),status=el('p','panel-note'),nav=el('div','lore-nav');host.append(root);root.append(bar,status,rows,nav);
 const input=(parent,label,value,type='text')=>{const w=el('label',type==='checkbox'?'setting-toggle':'library-field',label),n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;if(type==='checkbox')n.checked=!!value;else n.value=value??'';n.setAttribute('aria-label',label);if(type==='textarea')n.rows=4;w.append(n);parent.append(w);return n};
 const choose=(parent,label,opts,value)=>{const w=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of opts){const o=el('option','',t);o.value=String(v);s.append(o)}if(![...s.options].some(o=>o.value===String(value))){const o=el('option','','Импортировано: '+value);o.value=String(value);s.append(o)}s.value=String(value);w.append(s);parent.append(w);return s};
 const search=input(bar,'Поиск записей','','search'),sortBy=choose(bar,'Сортировка',[['original','Порядок файла'],['order','Порядок вставки'],['name','Название'],['tokens','Размер текста']],'original'),filterBy=choose(bar,'Фильтр',[['all','Все'],['enabled','Активные'],['disabled','Отключённые'],['constant','Постоянная'],['advanced','Расширенные']],'all');
 function newKey(){const ids=new Set(pairs.flatMap(([k,r])=>[String(k),String(r.uid??r.id??k)]));let n=0;while(ids.has(String(n)))n++;return String(n)}
 function add(raw=entryDefaults()){flush();if(pairs.length>=5000)return;const k=newKey(),r={...structuredClone(raw),uid:Number(k)};if(Object.hasOwn(r,'id'))r.id=Number(k);pairs.push([k,r]);expanded=k;page=Math.floor((pairs.length-1)/pageSize);search.value='';filter=filterBy.value='all';sort=sortBy.value='original';paint()}
 function refresh(){flush();page=0;expanded=null;paint()}
 search.oninput=refresh;sortBy.onchange=()=>{sort=sortBy.value;refresh()};filterBy.onchange=()=>{filter=filterBy.value;refresh()};
 const enableSelected=button('Включить выбранные',()=>batch(false)),disableSelected=button('Выключить выбранные',()=>batch(true)),clearSelected=button('Снять выделение',()=>{selected.clear();flush();paint()});bar.append(button('＋ Запись',()=>add()),enableSelected,disableSelected,clearSelected);
 function selectionStatus(visibleCount){const n=selected.size;enableSelected.disabled=disableSelected.disabled=clearSelected.disabled=!n;status.textContent=visibleCount+' / '+pairs.length+' записей · '+n+' выбрано · '+pairs.filter(([,r])=>unsupportedEntry(entryView(r)).length).length+' с неактивными расширенными режимами';}
 function batch(disable){flush();pairs=pairs.map(([k,r])=>[k,selected.has(k)?patchEntry(r,{disable}):r]);paint()}
 function edit(parent,k,r){
  const v=entryView(r),controls=[],sections=[];
  const track=(key,n,read)=>{const before=JSON.stringify(read());controls.push({key,read,before});return n};
  const txt=(h,key,label,multi=false)=>{const n=input(h,label,v[key],multi?'textarea':'text');return track(key,n,()=>n.value)};
  const arr=(h,key,label,split=splitKeys)=>{const n=input(h,label,(v[key]??[]).join(', '),'textarea');return track(key,n,()=>split(n.value))};
  const num=(h,key,label,min,max,nullable=false)=>{const n=input(h,label,v[key]??'','number');n.min=min;n.max=max;return track(key,n,()=>nullable&&n.value===''?null:Math.max(min,Math.min(max,Number(n.value)||0)))};
  const check=(h,key,label)=>{const n=input(h,label,v[key],'checkbox');return track(key,n,()=>n.checked)};
  const sel=(h,key,label,opts,read=Number)=>{const n=choose(h,label,opts,v[key]);return track(key,n,()=>read(n.value))};
  const tri=(h,key,label)=>sel(h,key,label,[['null','Inherit'],['true','Yes'],['false','No']],x=>x==='null'?null:x==='true');
  const section=title=>{const d=el('details','lore-section');d.append(el('summary','',title));parent.append(d);return d};
  txt(parent,'comment','Название записи');arr(parent,'key','Ключевые слова');arr(parent,'keysecondary','Дополнительные ключи');sel(parent,'selectiveLogic','Логика дополнительных ключей',secondaryModes);check(parent,'selective','Выборочная активация');
  const content=txt(parent,'content','Содержание записи',true);content.rows=8;
  const place=section('✧ Активация и позиция');place.open=true;
  check(place,'constant','Постоянная');check(place,'vectorized','Векторный поиск (пока не активен)');check(place,'useProbability','Учитывать вероятность');num(place,'probability','Вероятность срабатывания (%)',0,100);sel(place,'position','Позиция',positions);num(place,'order','Порядок вставки',-10000,100000);num(place,'depth','Глубина',0,1000);sel(place,'role','Роль',[[0,'Система'],[1,'Пользователь'],[2,'Ассистент']]);txt(place,'outletName','Название выхода (Outlet)');check(place,'ignoreBudget','Игнорировать бюджет');
  const scan=section('✧ Поиск и рекурсия');num(scan,'scanDepth','Глубина поиска',0,1000,true);tri(scan,'caseSensitive','Учитывать регистр');tri(scan,'matchWholeWords','Только целые слова');for(const [key,label] of scanFields)check(scan,key,label);check(scan,'excludeRecursion','Не участвует в рекурсии');check(scan,'preventRecursion','Запретить дальнейшую рекурсию');num(scan,'delayUntilRecursion','Отложить до уровня рекурсии',0,1000);
  const group=section('✧ Группы включения');txt(group,'group','Группа включения');check(group,'groupOverride','Приоритет включения');num(group,'groupWeight','Вес группы',0,100000);tri(group,'useGroupScoring','Оценка группы');
  const timed=section('✧ Эффекты с длительностью');timed.append(el('p','panel-note','Измеряется в исходных сообщениях переписки, не в токенах и не в рекапах. Предпросмотр не изменяет таймеры.'));for(const [key,label] of [['sticky','Длительность активности'],['cooldown','Пауза до повторной активации'],['delay','Задержка']])num(timed,key,label,0,100000,true);
  const adv=section('✧ Фильтры и расширенные настройки');arr(adv,'triggers','Триггеры генерации');txt(adv,'automationId','ID автоматизации (только хранение)');check(adv,'addMemo','Добавить заметку');
  const cf=v.characterFilter??{},names=input(adv,'Имена файлов персонажей',(cf.names??[]).join(', ')),tags=input(adv,'ID тегов персонажей',(cf.tags??[]).join(', ')),exclude=input(adv,'Исключить выбранных персонажей',cf.isExclude,'checkbox');
  const initialFilter=JSON.stringify([names.value,tags.value,exclude.checked]);const raw=el('details','lore-section');raw.append(el('summary','','Исходный JSON · сохранённые поля'));const pre=input(raw,'Исходный JSON записи',JSON.stringify(r,null,2),'textarea');pre.readOnly=true;parent.append(raw);
  flush=()=>{let next={};for(const c of controls){const val=c.read();if(JSON.stringify(val)!==c.before)next[c.key]=val}if(JSON.stringify([names.value,tags.value,exclude.checked])!==initialFilter)next.characterFilter={...cf,names:splitKeys(names.value),tags:splitKeys(tags.value),isExclude:exclude.checked};const at=pairs.findIndex(([id])=>id===k);if(at>=0)pairs[at][1]=patchEntry(pairs[at][1],next);flush=()=>{}};
 }
 function paint(){
  const oldFocus=document.activeElement,focusLabel=rows.contains(oldFocus)?oldFocus.getAttribute('aria-label'):null;rows.replaceChildren();nav.replaceChildren();const q=search.value.toLowerCase();let visible=pairs.filter(([k,r])=>{const e=entryView(r);return (!q||[k,e.comment,e.content,...e.key,...e.keysecondary].some(s=>str(s).toLowerCase().includes(q)))&&(filter==='all'||filter==='enabled'&&!e.disable||filter==='disabled'&&e.disable||filter==='constant'&&e.constant||filter==='advanced'&&unsupportedEntry(e).length)});
  if(sort==='name')visible.sort((a,b)=>entryView(a[1]).comment.localeCompare(entryView(b[1]).comment));if(sort==='order')visible.sort((a,b)=>entryView(b[1]).order-entryView(a[1]).order);if(sort==='tokens')visible.sort((a,b)=>str(b[1].content).length-str(a[1].content).length);
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/pageSize)-1));selectionStatus(visible.length);
  for(const [k,r] of visible.slice(page*pageSize,(page+1)*pageSize)){const e=entryView(r),card=el('article','lore-entry'+(e.disable?' lore-disabled':'')),row=el('div','lore-row');rows.append(card);card.append(row);
   const pick=el('input');pick.type='checkbox';pick.checked=selected.has(k);pick.setAttribute('aria-label','Выбрать запись '+k);pick.onchange=()=>{if(pick.checked)selected.add(k);else selected.delete(k);selectionStatus(visible.length)};
   const title=button('',()=>{flush();expanded=expanded===k?null:k;paint()},'Редактировать: '+(e.comment||k));title.className='lore-title';title.setAttribute('aria-expanded',String(expanded===k));title.append(el('span','lore-name',e.comment||'Entry #'+k),el('small','', (e.constant?'Постоянная':e.vectorized?'Векторный поиск':'По ключам')+' · '+(positions.find(([id])=>id===e.position)?.[1]??e.position)+' · '+e.order+' · '+(e.content??'').length.toLocaleString('ru-RU')+' симв.'));
   const toggle=el('input');toggle.type='checkbox';toggle.checked=!e.disable;toggle.setAttribute('aria-label','Включить запись '+k);toggle.onchange=()=>{flush();const p=pairs.find(x=>x[0]===k);p[1]=patchEntry(p[1],{disable:!toggle.checked});paint()};
   row.append(pick,title,toggle,button('⧉',()=>{flush();add(pairs.find(x=>x[0]===k)[1])},'Дублировать запись '+k),button('⌫',()=>{if(confirm('Удалить запись '+k+'?')){flush();pairs=pairs.filter(x=>x[0]!==k);selected.delete(k);expanded=null;paint()}},'Удалить запись '+k));
   if(expanded===k){const d=el('div','lore-detail');card.append(d);edit(d,k,r)}
  }
  if(!visible.length)rows.append(el('p','panel-empty',q?'Ничего не найдено.':pairs.length?'Нет записей с выбранным фильтром.':'Пока нет записей лорбука.'));
  if(focusLabel){const nextFocus=[...rows.querySelectorAll('[aria-label]')].find(n=>n.getAttribute('aria-label')===focusLabel);nextFocus?.focus({preventScroll:true})}
  const prev=button('‹',()=>{flush();expanded=null;page--;paint()},'Предыдущая страница лорбука'),next=button('›',()=>{flush();expanded=null;page++;paint()},'Следующая страница лорбука');prev.disabled=page===0;next.disabled=(page+1)*pageSize>=visible.length;nav.append(prev,el('span','',String(page+1)+' / '+Math.max(1,Math.ceil(visible.length/pageSize))),next);
 }
 paint();return {collect(){flush();return packEntries(payload,pairs)}};
}
