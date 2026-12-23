import {entryDefaults,entryView,patchEntry,positions,secondaryModes,scanFields,splitKeys,loreEntries,packEntries,unsupportedEntry} from './lore-core.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn,label=t)=>{const b=el('button','',t);b.type='button';b.onclick=fn;b.setAttribute('aria-label',label);return b};
const str=v=>String(v??'');
const pageSize=25;
export function mountLoreEditor(host,payload){
 let pairs=loreEntries(structuredClone(payload)),page=0,expanded=null,sort='original',filter='all',flush=()=>{},selected=new Set();
 const root=el('section','silver-lore-editor'),bar=el('div','lore-tools'),rows=el('div','lore-rows'),status=el('p','panel-note'),nav=el('div','lore-nav');host.append(root);root.append(bar,status,rows,nav);
 const input=(parent,label,value,type='text')=>{const w=el('label',type==='checkbox'?'setting-toggle':'library-field',label),n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;if(type==='checkbox')n.checked=!!value;else n.value=value??'';n.setAttribute('aria-label',label);if(type==='textarea')n.rows=4;w.append(n);parent.append(w);return n};
 const choose=(parent,label,opts,value)=>{const w=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of opts){const o=el('option','',t);o.value=String(v);s.append(o)}if(![...s.options].some(o=>o.value===String(value))){const o=el('option','','Imported: '+value);o.value=String(value);s.append(o)}s.value=String(value);w.append(s);parent.append(w);return s};
 const search=input(bar,'Поиск записей','','search'),sortBy=choose(bar,'Сортировка',[['original','Порядок файла'],['order','Insertion Order'],['name','Название'],['tokens','Размер текста']],'original'),filterBy=choose(bar,'Фильтр',[['all','Все'],['enabled','Активные'],['disabled','Отключённые'],['constant','Constant'],['advanced','Расширенные']],'all');
 function newKey(){const ids=new Set(pairs.flatMap(([k,r])=>[String(k),String(r.uid??r.id??k)]));let n=0;while(ids.has(String(n)))n++;return String(n)}
 function add(raw=entryDefaults()){flush();if(pairs.length>=5000)return;const k=newKey(),r={...structuredClone(raw),uid:Number(k)};if(Object.hasOwn(r,'id'))r.id=Number(k);pairs.push([k,r]);expanded=k;page=Math.floor((pairs.length-1)/pageSize);search.value='';filter=filterBy.value='all';sort=sortBy.value='original';paint()}
 function refresh(){flush();page=0;expanded=null;paint()}
 search.oninput=refresh;sortBy.onchange=()=>{sort=sortBy.value;refresh()};filterBy.onchange=()=>{filter=filterBy.value;refresh()};
 const enableSelected=button('Enable selected',()=>batch(false)),disableSelected=button('Disable selected',()=>batch(true)),clearSelected=button('Снять выделение',()=>{selected.clear();flush();paint()});bar.append(button('＋ Запись',()=>add()),enableSelected,disableSelected,clearSelected);
 function selectionStatus(visibleCount){const n=selected.size;enableSelected.disabled=disableSelected.disabled=clearSelected.disabled=!n;status.textContent=visibleCount+' / '+pairs.length+' entries · '+n+' selected · '+pairs.filter(([,r])=>unsupportedEntry(entryView(r)).length).length+' with pending advanced modes';}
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
  txt(parent,'comment','Название записи');arr(parent,'key','Ключевые слова');arr(parent,'keysecondary','Secondary Keys');sel(parent,'selectiveLogic','Secondary Logic',secondaryModes);check(parent,'selective','Selective');
  const content=txt(parent,'content','Содержание записи',true);content.rows=8;
  const place=section('✧ Activation & Position');place.open=true;
  check(place,'constant','Constant');check(place,'vectorized','Vectorized (not active yet)');check(place,'useProbability','Use Probability');num(place,'probability','Trigger %',0,100);sel(place,'position','Position',positions);num(place,'order','Insertion Order',-10000,100000);num(place,'depth','Depth',0,1000);sel(place,'role','Role',[[0,'System'],[1,'User'],[2,'Assistant']]);txt(place,'outletName','Outlet Name');check(place,'ignoreBudget','Ignore Budget');
  const scan=section('✧ Scan & Recursion');num(scan,'scanDepth','Scan Depth',0,1000,true);tri(scan,'caseSensitive','Case Sensitive');tri(scan,'matchWholeWords','Match Whole Words');for(const [key,label] of scanFields)check(scan,key,label);check(scan,'excludeRecursion','Non-recursable');check(scan,'preventRecursion','Prevent further recursion');num(scan,'delayUntilRecursion','Delay until recursion level',0,1000);
  const group=section('✧ Inclusion Groups');txt(group,'group','Inclusion Group');check(group,'groupOverride','Prioritize Inclusion');num(group,'groupWeight','Group Weight',0,100000);tri(group,'useGroupScoring','Group Scoring');
  const timed=section('✧ Timed Effects');timed.append(el('p','panel-note','Measured in original chat messages, not tokens or recaps. Preview does not change timers.'));for(const [key,label] of [['sticky','Sticky'],['cooldown','Cooldown'],['delay','Delay']])num(timed,key,label,0,100000,true);
  const adv=section('✧ Filters & Advanced');arr(adv,'triggers','Generation Triggers');txt(adv,'automationId','Automation ID (stored only)');check(adv,'addMemo','Add Memo');
  const cf=v.characterFilter??{},names=input(adv,'Character filenames',(cf.names??[]).join(', ')),tags=input(adv,'Character tag IDs',(cf.tags??[]).join(', ')),exclude=input(adv,'Exclude selected characters',cf.isExclude,'checkbox');
  const initialFilter=JSON.stringify([names.value,tags.value,exclude.checked]);const raw=el('details','lore-section');raw.append(el('summary','','Original JSON · preserved fields'));const pre=input(raw,'Original entry JSON',JSON.stringify(r,null,2),'textarea');pre.readOnly=true;parent.append(raw);
  flush=()=>{let next={};for(const c of controls){const val=c.read();if(JSON.stringify(val)!==c.before)next[c.key]=val}if(JSON.stringify([names.value,tags.value,exclude.checked])!==initialFilter)next.characterFilter={...cf,names:splitKeys(names.value),tags:splitKeys(tags.value),isExclude:exclude.checked};const at=pairs.findIndex(([id])=>id===k);if(at>=0)pairs[at][1]=patchEntry(pairs[at][1],next);flush=()=>{}};
 }
 function paint(){
  const oldFocus=document.activeElement,focusLabel=rows.contains(oldFocus)?oldFocus.getAttribute('aria-label'):null;rows.replaceChildren();nav.replaceChildren();const q=search.value.toLowerCase();let visible=pairs.filter(([k,r])=>{const e=entryView(r);return (!q||[k,e.comment,e.content,...e.key,...e.keysecondary].some(s=>str(s).toLowerCase().includes(q)))&&(filter==='all'||filter==='enabled'&&!e.disable||filter==='disabled'&&e.disable||filter==='constant'&&e.constant||filter==='advanced'&&unsupportedEntry(e).length)});
  if(sort==='name')visible.sort((a,b)=>entryView(a[1]).comment.localeCompare(entryView(b[1]).comment));if(sort==='order')visible.sort((a,b)=>entryView(b[1]).order-entryView(a[1]).order);if(sort==='tokens')visible.sort((a,b)=>str(b[1].content).length-str(a[1].content).length);
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/pageSize)-1));selectionStatus(visible.length);
  for(const [k,r] of visible.slice(page*pageSize,(page+1)*pageSize)){const e=entryView(r),card=el('article','lore-entry'+(e.disable?' lore-disabled':'')),row=el('div','lore-row');rows.append(card);card.append(row);
   const pick=el('input');pick.type='checkbox';pick.checked=selected.has(k);pick.setAttribute('aria-label','Select entry '+k);pick.onchange=()=>{if(pick.checked)selected.add(k);else selected.delete(k);selectionStatus(visible.length)};
   const title=button('',()=>{flush();expanded=expanded===k?null:k;paint()},'Edit '+(e.comment||k));title.className='lore-title';title.setAttribute('aria-expanded',String(expanded===k));title.append(el('span','lore-name',e.comment||'Entry #'+k),el('small','', (e.constant?'Constant':e.vectorized?'Vectorized':'Keyword')+' · '+(positions.find(([id])=>id===e.position)?.[1]??e.position)+' · '+e.order+' · '+(e.content??'').length.toLocaleString('ru-RU')+' симв.'));
   const toggle=el('input');toggle.type='checkbox';toggle.checked=!e.disable;toggle.setAttribute('aria-label','Enable entry '+k);toggle.onchange=()=>{flush();const p=pairs.find(x=>x[0]===k);p[1]=patchEntry(p[1],{disable:!toggle.checked});paint()};
   row.append(pick,title,toggle,button('⧉',()=>{flush();add(pairs.find(x=>x[0]===k)[1])},'Duplicate entry '+k),button('⌫',()=>{if(confirm('Delete entry '+k+'?')){flush();pairs=pairs.filter(x=>x[0]!==k);selected.delete(k);expanded=null;paint()}},'Delete entry '+k));
   if(expanded===k){const d=el('div','lore-detail');card.append(d);edit(d,k,r)}
  }
  if(!visible.length)rows.append(el('p','panel-empty',q?'Ничего не найдено.':pairs.length?'Нет записей с выбранным фильтром.':'Пока нет записей лорбука.'));
  if(focusLabel){const nextFocus=[...rows.querySelectorAll('[aria-label]')].find(n=>n.getAttribute('aria-label')===focusLabel);nextFocus?.focus({preventScroll:true})}
  const prev=button('‹',()=>{flush();expanded=null;page--;paint()},'Previous lore page'),next=button('›',()=>{flush();expanded=null;page++;paint()},'Next lore page');prev.disabled=page===0;next.disabled=(page+1)*pageSize>=visible.length;nav.append(prev,el('span','',String(page+1)+' / '+Math.max(1,Math.ceil(visible.length/pageSize))),next);
 }
 paint();return {collect(){flush();return packEntries(payload,pairs)}};
}
