import {createIdentityAutosave,createChatLoreAutosave,createPersonaBindingAutosave} from './identity-autosave.js';
import {renderDefinitionMarkdown} from './manuscript.js';
import {mountLoreEditor} from './lore-editor.js';
import {mountLoreSettings} from './lore-settings.js';
import {currentStory,bindStory,renameUserHistory,createCharacterStory,ASSISTANT_SCOPE,mountCharacterChats,openStory,openLatestCharacterStory,characterStoriesPage,emptyCharacterStory} from './narrative.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};
const uid=()=>crypto.randomUUID().replaceAll('-','');
const estimateTokens=s=>s?.trim()?Math.ceil(new TextEncoder().encode(s).length/3)+6:0;
const tokenLabel=n=>'≈ '+n+'t';
function tokenCounter(input){const n=el('small','persona-token-count',tokenLabel(estimateTokens(input.value)));n.title='Оценка UTF-8 / 3 + 6; не точный токенизатор модели';input.parentElement.append(n);input.addEventListener('input',()=>n.textContent=tokenLabel(estimateTokens(input.value)));return n}
async function api(path='',body,bin=false){
 const r=await fetch('/api/identity'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':bin?'application/octet-stream':'application/json','X-Starlight-Import':'1'},body:bin?body:JSON.stringify(body)});
 if(!r.ok){let msg='Ошибка '+r.status;try{msg=(await r.json()).error||msg}catch{}throw Error(msg)}return r.json();
}
const personaGlyph=()=>{const n=el('span','persona-star-glyph');n.setAttribute('aria-hidden','true');return n};
const image=(h,eager=false)=>{const i=el('img','identity-portrait');i.alt='Локальный портрет';i.loading=eager?'eager':'lazy';i.decoding='async';if(eager)i.fetchPriority='high';i.src='/api/identity/asset/'+h;return i};
function definitionField(root,label,value='',large=false){
 const section=el('div','definition-editor'),input=field(section,label,value,true),bar=el('div','definition-toolbar'),preview=el('div','definition-preview');preview.hidden=true;
 if(large){input.rows=8;input.classList.add('character-description');const grip=el('button','definition-resize-grip','');grip.type='button';grip.title='Потяни, чтобы изменить высоту';grip.setAttribute('aria-label','Изменить высоту описания');input.parentElement.classList.add('definition-resizable');input.parentElement.append(grip);grip.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();const y=e.clientY,h=input.getBoundingClientRect().height;grip.setPointerCapture(e.pointerId);const move=ev=>{if(ev.pointerId===e.pointerId)input.style.height=Math.max(160,h+ev.clientY-y)+'px'};const end=ev=>{if(ev.pointerId!==e.pointerId)return;grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',end);grip.removeEventListener('pointercancel',end);grip.removeEventListener('lostpointercapture',end)};grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',end);grip.addEventListener('pointercancel',end);grip.addEventListener('lostpointercapture',end)};grip.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();input.style.height=Math.max(160,input.getBoundingClientRect().height+(e.key==='ArrowDown'?32:-32))+'px'};}
 const toggle=button('✧ Предпросмотр',()=>{preview.hidden=!preview.hidden;input.hidden=!preview.hidden;toggle.textContent=preview.hidden?'✧ Предпросмотр':'✎ Редактировать';toggle.setAttribute('aria-pressed',String(!preview.hidden));if(!preview.hidden)renderDefinitionMarkdown(preview,input.value)});
 toggle.type='button';toggle.setAttribute('aria-pressed','false');
 bar.append(toggle);section.append(bar,preview);root.append(section);return input;
}
function field(root,label,value='',multi=false){const wrap=el('label','library-field',label),i=el(multi?'textarea':'input');i.value=value??'';i.setAttribute('aria-label',label);if(multi)i.rows=4;wrap.append(i);root.append(wrap);return i}
function select(root,label,values,selected=''){const wrap=el('label','library-field',label),s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of values){const o=el('option','',t);o.value=v;s.append(o)}s.value=selected;wrap.append(s);root.append(wrap);return s}
function checkbox(root,label,checked){const wrap=el('label','setting-toggle',label),i=el('input');i.type='checkbox';i.checked=!!checked;wrap.append(i);root.append(wrap);return i}
function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
// Crop a local portrait before upload. The original is never modified.
async function cropPortrait(file){
 const url=URL.createObjectURL(file),img=new Image();
 try{img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Не удалось прочитать портрет');
  return await new Promise((resolve,reject)=>{
   const dialog=el('dialog','portrait-crop-dialog'),host=el('section','portrait-crop-body'),canvas=el('canvas','portrait-crop-preview'),controls=el('div','portrait-crop-controls'),actions=el('div','library-bar');canvas.width=620;canvas.height=950;canvas.setAttribute('aria-label','Предпросмотр кадрирования портрета');
   const slider=(label,min,max,value)=>{const wrap=el('label','library-field',label),input=el('input');input.type='range';input.min=min;input.max=max;input.step=1;input.value=value;input.setAttribute('aria-label',label);wrap.append(input);controls.append(wrap);return input};
   const zoom=slider('Масштаб портрета',100,400,100),x=slider('Смещение по горизонтали',0,100,50),y=slider('Смещение по вертикали',0,100,50);
   const ctx=canvas.getContext('2d');if(!ctx){reject(Error('Кадрирование недоступно'));return}
   function paint(){const scale=Math.max(canvas.width/img.naturalWidth,canvas.height/img.naturalHeight)*Number(zoom.value)/100,w=img.naturalWidth*scale,h=img.naturalHeight*scale;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,(canvas.width-w)*Number(x.value)/100,(canvas.height-h)*Number(y.value)/100,w,h)}
   for(const input of [zoom,x,y])input.oninput=paint;
   let settled=false;const finish=(result,error)=>{if(settled)return;settled=true;dialog.close();dialog.remove();if(error)reject(error);else resolve(result)};
   const apply=button('Обрезать и загрузить',()=>{apply.disabled=true;canvas.toBlob(blob=>{if(!blob){finish(null,Error('Не удалось создать портрет'));return}finish(new File([blob],'portrait.png',{type:'image/png'}))},'image/png')});
   actions.append(button('Без обрезки',()=>finish(file)),button('Отмена',()=>finish(null)),apply);
   host.append(el('h3','','✧ Кадрирование портрета'),canvas,controls,actions);dialog.append(host);document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null)});dialog.addEventListener('close',()=>finish(null));try{paint();dialog.showModal()}catch(e){finish(null,e)}
  });
 }finally{URL.revokeObjectURL(url)}
}
function fileInput(root,label,accept,fn,multiple=false,track=null){const wrap=el('label','library-field',label),i=el('input');i.type='file';i.accept=accept;i.multiple=multiple;i.setAttribute('aria-label',label);i.onchange=async()=>{const files=Array.from(i.files||[]);i.value='';if(!files.length)return;i.disabled=true;try{const task=Promise.resolve().then(()=>fn(files));track?.(task);await task}finally{i.disabled=false}};wrap.append(i);root.append(wrap);return i}
export function mountIdentity(parent,mode,options={}){
 const root=el('section','identity-view'),status=el('p','library-status','Загрузка…'),body=el('div','identity-body');root.append(status,body);parent.append(root);
 let assistant=null,assistantChatCount=null,token=0,catalog=[],initial=options.characterId??null,requestedAction=options.action??null,selecting=false,trash=false,selected=new Set(),inEditor=false,listScroll=0,catalogReady=false,returning=false,motion=null,savedCharacterNodes=null;
 const scroller=()=>root.closest('#panel-content');
 const alive=()=>root.isConnected&&(!root.closest('dialog')||root.closest('dialog').open);
 const canAnimate=()=>alive()&&document.body.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof body.animate==='function';
 function settle(from=.82,duration=145){motion?.cancel();motion=null;if(!canAnimate())return;const a=body.animate([{opacity:from},{opacity:1}],{duration,easing:'cubic-bezier(.18,.78,.28,1)'});motion=a;a.onfinish=()=>{if(motion===a)motion=null}}
 // Keep the editor visible while data is pending. Fade only the content, not
 // the glass panel; swap and restore scroll synchronously before the reveal.
 async function revealCatalog(ticket,{back=false,reuse=false}={}){
  if(!alive()||ticket!==token)return false;
  let outgoing=null;
  if(back&&canAnimate()){
   motion?.cancel();outgoing=body.animate([{opacity:1},{opacity:.08}],{duration:95,easing:'ease-in',fill:'forwards'});motion=outgoing;
   try{await outgoing.finished}catch{}
   if(!alive()||ticket!==token){if(motion===outgoing){outgoing.cancel();motion=null}return false}
  }
  if(back)root.closest('dialog')?.querySelector('#panel-title')?.focus({preventScroll:true});
  inEditor=false;
  if(reuse&&savedCharacterNodes)body.replaceChildren(...savedCharacterNodes);else renderList();
  savedCharacterNodes=null;
  if(back&&scroller())scroller().scrollTop=listScroll;
  settle(back?.08:.82,back?210:145);
  return true;
 }
 function leaveEditor(){if(!inEditor)return false;if(returning)return true;returning=true;const ticket=++token;
  void guard(async()=>{try{if(root.starlightFlush){await root.starlightFlush();root.starlightCleanup?.();root.starlightFlush=null;root.starlightDirty=null;root.starlightCleanup=null}if(mode==='character'&&catalogReady&&savedCharacterNodes)await revealCatalog(ticket,{back:true,reuse:true});else await refresh(true)}finally{returning=false}})();return true
 }
 root.starlightBack=leaveEditor;
 function enterEditor(){if(!inEditor){listScroll=scroller()?.scrollTop??0;savedCharacterNodes=mode==='character'&&catalogReady?[...body.childNodes]:null}inEditor=true;if(scroller())scroller().scrollTop=0}
 const sortOptions=[['recent','Последняя правка карточки'],['activity','Последнее изменение чата'],['count','Больше всего чатов'],['countAsc','Меньше всего чатов'],['name','По имени А–Я'],['nameDesc','По имени Я–А']];
 let characterSort='name',characterFilter='all',characterQuery='',filtersOpen=false;
 try{const saved=JSON.parse(localStorage.getItem('starlight-character-catalog-v1')||'{}');if(sortOptions.some(([k])=>k===saved.sort))characterSort=saved.sort;if(['all','favorite','empty'].includes(saved.filter))characterFilter=saved.filter}catch{}
 function rememberSort(){try{localStorage.setItem('starlight-character-catalog-v1',JSON.stringify({sort:characterSort,filter:characterFilter}))}catch{}}
 const charIcon=(label,paths,fn)=>{const b=button('',fn);b.title=label;b.setAttribute('aria-label',label);const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');for(const d of paths){const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.5');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p)}b.append(svg);return b};
 function characterItems(){
  const q=characterQuery.trim().toLocaleLowerCase(),name=(a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}),time=(a,b,k)=>String(b[k]??'').localeCompare(String(a[k]??''));
  const all=catalog.filter(x=>x.kind==='character'&&(!q||x.name.toLocaleLowerCase().includes(q))&&(characterFilter==='all'||characterFilter==='favorite'&&x.favorite||characterFilter==='empty'&&x.chatCount===0));
  return all.sort((a,b)=>(characterFilter==='all'?Number(!!b.favorite)-Number(!!a.favorite):0)||({recent:()=>time(a,b,'updatedAt'),activity:()=>time(a,b,'lastStoryUpdate'),count:()=> (b.chatCount??0)-(a.chatCount??0),countAsc:()=> (a.chatCount??0)-(b.chatCount??0),name:()=>name(a,b),nameDesc:()=>name(b,a)}[characterSort]())||name(a,b)||a.id.localeCompare(b.id));
 }
 const tell=s=>{status.textContent=s};
 const guard=fn=>async(...args)=>{try{await fn(...args)}catch(e){tell(e.message)}};
 async function refresh(back=false){
  if(root.starlightDirty?.())await root.starlightFlush();
  root.starlightCleanup?.();root.starlightFlush=null;root.starlightDirty=null;root.starlightCleanup=null;
  const t=++token,params=new URLSearchParams(),direct=mode==='character'?initial:null;
  // Direct defs do not need chat counts. Read the card and lightweight catalogue
  // concurrently; never paint the catalogue before showing the requested editor.
  if(mode==='character'&&!direct)params.set('characterStats','1');if(trash)params.set('trash','1');
  const [result,record,profile]=await Promise.all([api('?'+params),direct&&direct!==ASSISTANT_SCOPE?api('/'+direct):Promise.resolve(null),mode==='character'?api('/assistant'):Promise.resolve(null)]);
  if(!alive()||t!==token)return;
  assistant=profile;assistantChatCount=result.assistantChatCount??null;catalog=result.items;catalogReady=mode!=='character'||!direct;selected=new Set([...selected].filter(id=>catalog.some(x=>x.id===id)));
  tell(result.warnings||result.storyWarnings?'Недоступные записи: '+(result.warnings||0)+' · истории: '+(result.storyWarnings||0)+' (счётчики могут быть неполными)':'');
  if(direct){initial=null;if(direct===ASSISTANT_SCOPE){assistantProfile();return}if(record?.kind==='character'){editor(record);return}}
  savedCharacterNodes=null;await revealCatalog(t,{back:back===true});
 }
 async function openRecord(recordId,galleryOnly=false){if(root.starlightDirty?.())await root.starlightFlush();const ticket=++token;const record=await api('/'+recordId);if(alive()&&ticket===token)editor(record,galleryOnly)}
 function assistantProfile(){
  enterEditor();++token;root.starlightCleanup?.();root.starlightFlush=null;root.starlightDirty=null;body.replaceChildren();
  const bar=el('div','library-bar assistant-profile-navigation');bar.append(button('‹ Назад',leaveEditor));
  const hero=el('div','identity-hero'),frame=button('',()=>upload.click());frame.className='identity-hero-frame';frame.title='Заменить аватар Assistant';frame.setAttribute('aria-label',frame.title);hero.append(frame);
  function paint(){frame.replaceChildren(assistant.portrait?image(assistant.portrait,true):el('span','identity-hero-placeholder','✧'))}
  body.append(bar,el('h3','panel-section identity-editor-name','Assistant'),hero);
  const defs=definitionField(body,'Дефы Assistant',assistant.definitions,true);defs.maxLength=100000;
  const actions=el('div','library-bar');body.append(actions);
  let portrait=assistant.portrait;
  const upload=fileInput(actions,'Аватар Assistant','image/png,image/jpeg,image/webp',guard(async([f])=>{const cropped=await cropPortrait(f);if(!cropped)return;portrait=(await api('/asset',cropped,true)).hash;frame.replaceChildren(image(portrait,true));auto.changed();await auto.flush()}));
  actions.append(button('Убрать аватар',()=>{portrait=null;frame.replaceChildren(el('span','identity-hero-placeholder','✧'));auto.changed()}));
  body.append(el('p','panel-note','Дефы отправляются как системное сообщение во всех чатах Assistant. RP-пресеты, персоны и лорбуки не подключаются.'));
  const snapshot=()=>({definitions:defs.value,portrait});const auto=createIdentityAutosave({snapshot,initial:JSON.stringify(snapshot()),write:async fields=>{assistant=await api('/assistant',{revision:assistant.revision,...fields});savedCharacterNodes=null;document.dispatchEvent(new CustomEvent('starlight:identity-saved',{detail:assistant}));return assistant},onState:(state,error)=>tell(state==='error'?'Не сохранено · '+error.message:state==='saved'?'Сохранено':state==='saving'?'Сохраняется…':'Есть изменения')});
  defs.addEventListener('input',()=>auto.changed());root.starlightFlush=()=>auto.flush();root.starlightDirty=()=>auto.dirty;root.starlightCleanup=()=>{};
  paint();
  mountCharacterChats(body,ASSISTANT_SCOPE,()=>parent.closest('dialog')?.close());settle();
 }
 function renderList(){
  body.replaceChildren();
  if(['gallery','lore'].includes(mode))renderBinding(body);
  if(mode==='lore'&&options.chatOnly)return;
  const title=el('h3','panel-section',mode==='lore'?'Silver Lorebooks':mode==='gallery'?'Портреты и галереи':mode==='character'?'Персонажи · Character Cards':'Персоны · Facets');body.append(title);
  const createActions=el('div','identity-create-actions');
  if(mode==='persona'){
   createActions.classList.add('persona-create-actions');createActions.append(button('＋ Персона',()=>editor({kind:'persona',name:'Новая персона',description:'',facets:[]})));body.append(createActions);
  }
  if(mode==='character'){
   createActions.classList.add('character-create-actions');createActions.append(charIcon('＋ Персонаж',['M12 5v14M5 12h14'],()=>editor({kind:'character',payload:{spec:'chara_card_v2',spec_version:'2.0',data:{name:'Новый персонаж',description:'',personality:'',scenario:'',first_mes:'',mes_example:'',alternate_greetings:[]}}})));body.append(createActions);
   const activeCharacterId=currentStory()?.identity?.character??options.selectedCharacterId;
   const activeCharacter=catalog.find(x=>x.kind==='character'&&x.id===activeCharacterId);
   if(activeCharacter&&!trash){
    const defs=button(activeCharacter.name,guard(()=>openRecord(activeCharacter.id)));
    defs.className='character-current-defs';defs.title='Открыть дефы · '+activeCharacter.name;defs.setAttribute('aria-label',defs.title);body.append(defs)
   }
   const characterImport=fileInput(createActions,'Импорт карточки JSON / PNG','.json,.png,application/json,image/png',guard(async([f])=>{if(f.size>12*1024*1024)throw Error('Файл слишком большой');if(f.name.toLowerCase().endsWith('.png')){const saved=await api('/png',f,true);await api('/'+saved.id,{revision:saved.revision,worldInfoIdentity:{filename:f.name,tagIds:null}})}else await api('',{kind:'character',payload:JSON.parse(await f.text())});await refresh()}));
   const importLabel=characterImport.parentElement;importLabel.firstChild.textContent='';characterImport.tabIndex=-1;characterImport.setAttribute('aria-hidden','true');const importButton=charIcon('Импорт карточки JSON / PNG',['M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4'],()=>characterImport.click());importButton.title='Импорт карточки JSON или PNG';importButton.setAttribute('aria-label','Импорт карточки JSON / PNG');importLabel.before(importButton);importLabel.classList.add('visually-file-only');
   if(!trash){
    const tools=el('details','character-library-tools');tools.append(el('summary','','Архив и объединение'));
    const archive=el('section','character-library-tool');archive.append(el('h3','','Импорт архива чатов (ZIP)'),el('p','panel-note','Существующие карточки не перезаписываются. Карточки без чатов пропускаются. Точные дубли и уже существующие названия чатов пропускаются.'));
    const progress=el('p','panel-note'),results=el('div','library-bar');archive.append(progress,results);
    fileInput(archive,'ZIP с папками чатов и карточками','.zip,application/zip',guard(async([f])=>{
     if(f.size>8*1024**3)throw Error('ZIP превышает 8 GiB');if(!confirm('Импортировать архив в текущую библиотеку? Оригинальный ZIP не изменится.'))return;
     results.replaceChildren();progress.textContent='Подготовка ZIP…';
     let pollBusy=false;const tick=async()=>{if(pollBusy)return;pollBusy=true;try{const r=await fetch('/api/identity/archive-status',{headers:{'X-Starlight-Import':'1'}});if(!r.ok)return;const {progress:p}=await r.json();if(!p)return;progress.textContent=p.phase==='upload'?'Загрузка ZIP · '+Math.round(p.bytes/f.size*100)+'%':p.phase==='cards'?'Проверка карточек · '+p.done+' / '+p.total:'Импорт чатов · '+p.done+' / '+p.total+' · добавлено '+p.imported+' · дубли '+p.duplicates+' · ошибки '+p.errors}catch{}finally{pollBusy=false}};
     const timer=setInterval(tick,1000);let r;try{r=await api('/archive',f,true)}finally{clearInterval(timer)}
     await refresh();tell('ZIP: '+r.imported+' чатов · '+r.duplicates+' дублей (по названию: '+r.duplicateTitles+') · '+r.errors.length+' ошибок. Новых карт: '+r.created+' · без карты: '+r.placeholders);
     const report=el('details','panel-card');report.open=true;report.append(el('summary','','Отчёт импорта'),el('p','panel-note','Существующие: '+r.existing+' · новые: '+r.created+' · пустые карточки: '+r.placeholders+' · карточки без импортированных чатов: '+r.ignoredCards));
     report.append(button('Скачать отчёт JSON',()=>download('starlight-zip-import',r)));
     for(const g of r.groups)report.append(el('p','panel-note',g.folder+' → '+g.name+' · '+g.count+' чатов'+(g.warning?' · '+g.warning:'')));
     for(const t of r.skippedTitles)report.append(el('p','panel-note',t.path+' · совпало название чата'));
     for(const e of r.errors)report.append(el('p','panel-note',e.path+' · '+e.error));const drawer=body.querySelector('.character-library-tools');if(drawer?.isConnected){drawer.open=true;drawer.append(report)}
    }));
    tools.append(archive);createActions.after(tools);
    const choices=catalog.filter(x=>x.kind==='character');if(choices.length>1){
     const merge=el('section','character-library-tool');merge.append(el('h3','','Объединить карточки'),el('p','panel-note','Чаты первой карточки перейдут во вторую. Её дефы и аватар останутся прежними; первая карта уйдёт в корзину.'));
     const opts=[['','Выбрать карточку'],...choices.map(x=>[x.id,x.name+' · '+(x.chatCount??0)+' чатов · '+x.id.slice(0,6)])];
     const source=select(merge,'Перенести чаты из',opts),target=select(merge,'Оставить карточку',opts),apply=button('Объединить',guard(async()=>{
      if(!source.value||!target.value||source.value===target.value)throw Error('Выбери две разные карточки');
      const from=choices.find(x=>x.id===source.value),to=choices.find(x=>x.id===target.value);
      if(!confirm('Перенести все чаты «'+from.name+'» в «'+to.name+'»? Исходная карточка сохранится в корзине.'))return;
      apply.disabled=true;const story=currentStory();
      try{const r=await api('/merge',{source:from.id,target:to.id,consent:true});if(story?.identity?.character===from.id)await openStory(story.id);await refresh();
       tell('Перенесено: '+r.moved+(r.archived?' · исходная карточка в корзине':' · исходная карточка сохранена')+(r.failures.length?' · ошибок: '+r.failures.length:''));
       if(r.failures.length){const errors=el('details','panel-card');errors.open=true;errors.append(el('summary','','Не перенесено'));for(const e of r.failures)errors.append(el('p','panel-note',e.title+' · '+e.error));const drawer=body.querySelector('.character-library-tools');if(drawer?.isConnected){drawer.open=true;drawer.append(errors)}}
      }finally{apply.disabled=false}
     }));merge.append(apply);tools.append(merge);
    }
   }
   const filters=el('div','character-filters panel-card');filters.hidden=!filtersOpen;const sortButton=charIcon('Сортировка и фильтры',['M4 5h16M4 10h11M4 15h6M18 10v10m-3-3 3 3 3-3'],()=>{filtersOpen=!filtersOpen;filters.hidden=!filtersOpen;sortButton.setAttribute('aria-expanded',String(filtersOpen))});sortButton.setAttribute('aria-expanded',String(filtersOpen));createActions.append(sortButton);const order=select(filters,'Сортировка персонажей',sortOptions,characterSort),filter=select(filters,'Фильтр персонажей',[['all','Все персонажи'],['favorite','Только избранные'],['empty','Без чатов']],characterFilter),query=field(filters,'Поиск по имени',characterQuery);query.type='search';order.onchange=()=>{characterSort=order.value;rememberSort();paintCharacters()};filter.onchange=()=>{characterFilter=filter.value;rememberSort();paintCharacters()};query.oninput=()=>{characterQuery=query.value;paintCharacters()};createActions.after(filters);
  }
  if(mode==='lore'){
   if(!trash)mountLoreSettings(body,currentStory());
   createActions.append(button('＋ Лорбук',()=>editor({kind:'lorebook',name:'Новый лорбук',payload:{entries:{}}})));body.append(createActions);
   fileInput(body,'Импорт лорбука JSON','.json,application/json',guard(async([f])=>{if(f.size>8*1024*1024)throw Error('Файл слишком большой');await api('',{kind:'lorebook',name:f.name.replace(/\.json$/i,''),payload:JSON.parse(await f.text())});await refresh()}));
  }
  const selectionTools=el('div','identity-bulk-tools'+(mode==='character'?' character-bulk-icons':''));
  const bulkIcons={select:['M4 4h16v16H4z','m8 12 3 3 5-6'],cancel:['M6 6l12 12M18 6 6 18'],trash:['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7'],back:['m10 5-7 7 7 7M3 12h17'],all:['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','m15.5 17 1.5 1.5 3-3'],restore:['M5 7v-4M5 7h4M5 7a8 8 0 1 1-1 10','M12 8v5l3 2']};
  const bulkButton=(label,kind,fn)=>mode==='character'?charIcon(label,bulkIcons[kind],fn):button(label,fn);
  function paintSelection(){const del=selectionTools.querySelector('.identity-bulk-apply');if(del){del.disabled=selected.size===0;const label=(trash?'Восстановить':'Удалить')+' ('+selected.size+')';if(mode==='character'){del.setAttribute('aria-label',label);del.title=label;del.querySelector('.bulk-count').textContent=String(selected.size)}else del.textContent=label}for(const tile of body.querySelectorAll('[data-bulk-id]')){const on=selected.has(tile.dataset.bulkId);tile.setAttribute('aria-pressed',String(on));tile.classList.toggle('identity-bulk-selected',on);tile.querySelector('.identity-select-indicator').textContent=on?'✓':'○'}}
  function toggleSelection(id){if(selected.has(id))selected.delete(id);else if(selected.size<500)selected.add(id);else tell('За один раз можно выбрать до 500 записей');paintSelection()}
  function selectable(tile,item){if(!selecting&&!trash)return false;tile.dataset.bulkId=item.id;tile.append(el('span','identity-select-indicator','○'));tile.onclick=()=>toggleSelection(item.id);return true}
  if(['character','persona'].includes(mode)){
   const toggle=bulkButton(selecting?'Отменить выбор':'Выбрать несколько',selecting?'cancel':'select',()=>{selecting=!selecting;selected.clear();renderList()});toggle.setAttribute('aria-pressed',String(selecting));selectionTools.append(toggle,bulkButton(trash?'‹ Обычный список':'Корзина',trash?'back':'trash',guard(async()=>{trash=!trash;selecting=trash;selected.clear();await refresh()})));
   if(selecting||trash){selectionTools.append(bulkButton('Выбрать видимые','all',()=>{const ids=[...body.querySelectorAll('[data-bulk-id]')].map(x=>x.dataset.bulkId);selected=new Set(ids.slice(0,500));paintSelection()}));const del=bulkButton('',trash?'restore':'trash',guard(async()=>{const records=catalog.filter(x=>selected.has(x.id)&&x.kind===mode);if(!records.length)return;if(!confirm((trash?'Восстановить ':'Переместить в корзину ')+records.length+' записей? Истории и изображения сохранятся.'))return;del.disabled=true;const result=await api('/bulk',{op:trash?'restore':'delete',items:records.map(x=>({id:x.id,revision:x.revision}))});const failed=result.results.filter(x=>!x.ok);selected=new Set(failed.map(x=>x.id));await refresh();tell('Готово: '+(records.length-failed.length)+' из '+records.length+(failed.length?' · '+failed[0].error:''))}));del.className='identity-bulk-apply';if(mode==='character')del.append(el('span','bulk-count','0'));selectionTools.append(del)}
   selectionTools.classList.toggle('is-selecting',selecting||trash);if(mode==='character'){createActions.append(selectionTools);createActions.classList.toggle('is-selecting',selecting||trash)}else body.append(selectionTools);if(trash)body.append(el('p','panel-note','Корзина · карточки скрыты из обычных списков. Существующие истории и портреты сохранены.'));
  }
  if(mode==='persona'&&!trash){const d=el('details','persona-title-import');d.append(el('summary','','Восстановить подписи из SillyTavern'));fileInput(d,'Исходный settings.json','.json,application/json',guard(async([f])=>{if(f.size>32*1024*1024)throw Error('Файл настроек слишком большой');const data=JSON.parse(await f.text()),descs=data?.power_user?.persona_descriptions;if(!descs||typeof descs!=='object'||Array.isArray(descs))throw Error('Нет persona_descriptions');const titles=Object.entries(descs).filter(([,v])=>typeof v?.title==='string'&&v.title.trim()&&v.title.length<=1000).map(([avatar,v])=>({avatar,title:v.title}));if(!titles.length){tell('В файле нет коротких подписей');return}const result=await api('/persona-titles',{titles});await refresh();tell('Подписей восстановлено: '+result.restored+' · пропущено: '+result.skipped)}));d.append(el('p','panel-note','Только подписи из файла; ключи и прочие настройки не передаются серверу. Существующие подписи не перезаписываются.'));body.append(d)}
  function characterTile(name,avatar,open,active=false){const tile=button('',open);tile.className='identity-card character-tarot-tile';tile.setAttribute('aria-label','Открыть '+name);tile.title=name;tile.append(avatar,el('span','character-tarot-name',name));if(active)tile.setAttribute('aria-current','true');return tile}
  const list=el('div','identity-list'+(mode==='character'?' identity-character-grid':''));body.append(list);
  async function openCharacterTile(item,tile){
   const ticket=++token,dialog=parent.closest('dialog'),valid=()=>ticket===token&&tile.isConnected&&alive();
   tile.disabled=true;
   try{
    let opened;
    try{opened=await openLatestCharacterStory(item.id,valid)}
    catch(error){
     if(!valid())return;
     // The card can still be used when its latest chat cannot be read.
     // Keep the active story and its draft until a chat actually opens.
     let record;
     try{record=await api('/'+item.id)}
     catch(profileError){
      if(valid()){
       tell('Не удалось открыть карточку «'+item.name+'». '+profileError.message);
       status.scrollIntoView({block:'nearest'});
      }
      return;
     }
     if(valid())editor(record,false,error.message||'Чат недоступен');
     return;
    }
    if(!valid()||opened===null)return;
    if(!opened)emptyCharacterStory({id:item.id,name:item.name});
    dialog?.close();
   }finally{tile.disabled=false}
  }
  function paintCharacters(){
   if(mode!=='character')return;list.replaceChildren();
   if(!selecting&&!trash&&characterFilter==='all'&&!characterQuery.trim()){
   const avatar=el('div','identity-avatar-wrap'),art=assistant?.portrait?image(assistant.portrait):el('div','library-cover','✧');
   avatar.append(art);if(currentStory()?.assistant)avatar.append(el('span','identity-active-star','✦'));
   const openAssistant=guard(async()=>{
    const ticket=++token,dialog=parent.closest('dialog'),valid=()=>ticket===token&&tile.isConnected&&alive();
    tile.disabled=true;
    try{
     const opened=await openLatestCharacterStory(ASSISTANT_SCOPE,valid);
     if(!valid()||opened===null)return;
     if(opened)dialog?.close();else assistantProfile();
    }finally{tile.disabled=false}
   });
    const tile=characterTile('Assistant',avatar,openAssistant,!!currentStory()?.assistant);tile.classList.add('assistant-card');tile.dataset.characterId=ASSISTANT_SCOPE;
    const shell=el('div','character-tile-shell'),count=el('small','character-chat-count',assistantChatCount===null?'…':assistantChatCount+' чатов');shell.append(tile,count);list.append(shell);
    if(assistantChatCount===null)void characterStoriesPage(ASSISTANT_SCOPE,0,1).then(data=>{if(count.isConnected)count.textContent=data.total+' чатов'}).catch(()=>{if(count.isConnected)count.textContent='—'});
   }
   for(const item of characterItems()){
    const avatar=el('div','identity-avatar-wrap');if(item.portrait)avatar.append(image(item.portrait));else avatar.append(el('div','library-cover','✧'));
    const active=currentStory()?.identity?.character===item.id;if(active){const mark=el('span','identity-active-star','✦');mark.title='Текущая история';mark.setAttribute('aria-label','Персонаж текущей истории');avatar.append(mark)}
    const tile=characterTile(item.name,avatar,guard(()=>openCharacterTile(item,tile)),active);tile.dataset.characterId=item.id;const picking=selectable(tile,item);
    const wrap=el('div','character-tile-shell'),fav=button('',guard(async()=>{fav.disabled=true;try{const next=await api('/'+item.id,{revision:item.revision,favorite:!item.favorite});item.favorite=next.favorite;item.revision=next.revision;item.updatedAt=next.updatedAt;if(root.isConnected&&list.isConnected&&catalog.includes(item))paintCharacters()}finally{fav.disabled=false}}));fav.className='character-favorite';const star=document.createElementNS('http://www.w3.org/2000/svg','svg');star.setAttribute('viewBox','0 0 24 24');star.setAttribute('aria-hidden','true');const shape=document.createElementNS(star.namespaceURI,'path');shape.setAttribute('d','M12 2.5Q13.4 10.6 21.5 12Q13.4 13.4 12 21.5Q10.6 13.4 2.5 12Q10.6 10.6 12 2.5Z');star.append(shape);fav.append(star);fav.setAttribute('aria-label',(item.favorite?'Убрать из избранного: ':'В избранное: ')+item.name);fav.setAttribute('aria-pressed',String(item.favorite));fav.title=fav.getAttribute('aria-label');wrap.append(tile,...(picking?[]:[fav]),el('small','character-chat-count',(item.chatCount??0)+' чатов'));list.append(wrap);
   }
   if(!list.children.length)list.append(el('p','panel-empty','Нет подходящих персонажей.'));paintSelection();
  }
  if(mode==='character'){paintCharacters();return}
  const story=currentStory(),activeBinding=mode==='persona'&&!trash&&!story?.assistant?story?.identity:null;
  const entries=catalog.filter(x=>mode==='gallery'?x.kind!=='lorebook':mode==='lore'?x.kind==='lorebook':x.kind===mode);
  // A stable partition, not a persistent sort or another copy of the persona.
  const pinned=entries.findIndex(x=>x.id===activeBinding?.persona);
  if(pinned>0)entries.unshift(...entries.splice(pinned,1));
  for(const item of entries){
    const activePersona=mode==='persona'&&activeBinding?.persona===item.id;
    const activeFacet=activePersona?item.facets?.find(f=>f.id===activeBinding.facet):null;
    const portrait=activeFacet?.portrait??item.portrait;
   const card=el('article','identity-card'),info=el('div','identity-detail'),avatar=el('div','identity-avatar-wrap');if(portrait)avatar.append(image(portrait));else {const placeholder=el('div','library-cover',item.kind==='persona'?undefined:'✧');if(item.kind==='persona')placeholder.append(personaGlyph());avatar.append(placeholder)}
   if(mode==='persona'){const tile=button('',guard(()=>openRecord(item.id)));tile.className='identity-card persona-profile-tile';tile.setAttribute('aria-label','Открыть '+item.name);const heading=el('div','persona-profile-heading'),counter=el('small','persona-token-count',tokenLabel(item.estimatedTokens??0));counter.title='Приблизительное число токенов Original';heading.append(el('span','persona-profile-name',item.name),counter);info.append(heading);if(item.shortTitle)info.append(el('span','persona-short-title',item.shortTitle));info.append(el('span','muted persona-profile-meta',item.facets.length+' Facets · '+((item.portrait?1:0)+(item.portraitVariants?.length??0))+' портр.'));tile.dataset.personaId=item.id;if(activePersona){info.append(el('span','identity-active-label','✦ '+(activeFacet?.name??'Original')+(activeBinding.locked?' · закреплена':' · текущая персона')));tile.setAttribute('aria-current','true')}tile.append(avatar,info);selectable(tile,item);list.append(tile);continue}
   card.append(avatar);
   info.append(el('h3','',item.name),el('p','muted',item.kind==='character'?'Карта персонажа':item.kind==='persona'?'Persona · '+item.facets.length+' Facets':item.global?'Глобальные лорбуки':'Lorebook'),button(mode==='gallery'?'Галерея':'Открыть',guard(()=>openRecord(item.id,mode==='gallery'))));if(mode==='persona'&&currentStory()?.identity?.persona===item.id)info.append(el('p','identity-active-label','✦ Привязана к истории'));card.append(info);list.append(card);
  }
  if(!list.children.length)list.append(el('p','panel-empty','Пока нет записей.'));paintSelection();
 }
 function renderBinding(host,personaItem=null){
  const story=currentStory(),card=el('section',personaItem?'panel-card persona-binding':'panel-card');host.append(card);card.append(el('h3','','Привязка к истории'));
  if(!story){card.append(el('p','panel-note','Открой историю, чтобы изменить её привязку в этом разделе.'));return}
  const b=story.identity||{},personas=catalog.filter(i=>i.kind==='persona');
  card.append(el('p','muted',story.title));
  let collect;
  if(mode==='persona'&&personaItem){
   if(story.assistant){card.append(el('p','panel-note','В чате Assistant персоны не используются.'));return}
   if(b.locked&&b.persona!==personaItem.id){card.append(el('p','panel-note','Другая персона закреплена. Сними Persona Lock внутри её карточки.'));return}
   const bound=b.persona===personaItem.id;
   const bindingNote=el('p','panel-note',bound?'Эта персона привязана к текущей истории.':'Эта персона пока не привязана к текущей истории.');card.append(bindingNote);
   const per=select(card,'Персона',[['','Не выбрана'],[personaItem.id,personaItem.name]],bound?personaItem.id:'');
   const facet=select(card,'Воплощение Facet',[['','Original']],''),fill=()=>{facet.replaceChildren();for(const [v,t] of [['','Original'],...(catalog.find(x=>x.id===per.value)?.facets||[]).map(x=>[x.id,x.name])]){const o=el('option','',t);o.value=v;facet.append(o)}};
   fill();facet.value=bound?(b.facet||''):'';facet.addEventListener('focus',()=>{const value=facet.value;fill();facet.value=value});
   const locked=checkbox(card,'Закрепить персону (Persona Lock)',bound&&b.locked);
   const lock=()=>{per.disabled=locked.checked;facet.disabled=locked.checked||!per.value;};lock();
   const indicator=el('p','panel-note','✧ Автосохранение привязки');indicator.setAttribute('role','status');
   const renameHost=el('details','panel-card');renameHost.hidden=!bound;renameHost.append(el('summary','','✧ Переименовать в истории'));
   const target=personaItem.facets?.find(f=>f.id===b.facet)?.name||personaItem.name;
   const old=field(renameHost,'Старое имя',personaItem.name),next=field(renameHost,'Новое имя',target),first=field(renameHost,'С сообщения (необязательно)',''),last=field(renameHost,'По сообщение (необязательно)','');
   first.type=last.type='number';first.min=last.min='1';
   renameHost.append(el('p','panel-note','Только подписи сообщений пользователя с точным старым именем в этой истории. Текст, свайпы и другие персонажи не меняются. Можно отменить через Undo. Проверенные тома и Evidence с изменёнными источниками могут потребовать повторной проверки.'));
   renameHost.append(button('Переименовать сообщения',guard(async()=>{if(!confirm('Переименовать сообщения пользователя «'+old.value+'» в «'+next.value+'»? Источники памяти могут потребовать повторной проверки.'))return;await root.starlightFlush?.();const current=currentStory();if(current?.id!==story.id||current.identity?.persona!==personaItem.id)throw Error('Привязка изменилась');await renameUserHistory(current,old.value,next.value,first.value?Number(first.value):undefined,last.value?Number(last.value):undefined);tell('Подписи сообщений изменены')})));
   const selection=()=>({persona:per.value||null,facet:per.value?facet.value||null:null,locked:!!per.value&&locked.checked});
   const bindingAuto=createPersonaBindingAutosave({story,personaId:personaItem.id,readStory:currentStory,bindStory,selection,onState:(phase,error)=>{
    indicator.textContent=phase==='pending'?'✧ Есть изменения':phase==='saving'?'✧ Сохраняется…':phase==='saved'?'✧ Привязка сохранена':'Не сохранено · '+(error?.message??'Ошибка');
    retry.hidden=phase!=='error';
    if(phase==='saved'){const current=currentStory();if(current?.id!==story.id)return;const linked=current.identity?.persona===personaItem.id;bindingNote.textContent=linked?'Эта персона привязана к текущей истории.':'Эта персона пока не привязана к текущей истории.';renameHost.hidden=!linked}
   }});
   const retry=button('Повторить сохранение',guard(()=>bindingAuto.flush()));retry.hidden=true;
   const events=new AbortController();
   per.addEventListener('change',()=>{fill();facet.value='';if(!per.value)locked.checked=false;lock();bindingAuto.changed()},{signal:events.signal});
   facet.addEventListener('change',()=>bindingAuto.changed(),{signal:events.signal});
   locked.addEventListener('change',()=>{if(locked.checked&&!per.value){per.value=personaItem.id;fill();facet.value=''}lock();bindingAuto.changed()},{signal:events.signal});
   card.append(indicator,retry,renameHost);
   return {flush:()=>bindingAuto.flush(),get dirty(){return bindingAuto.dirty},cleanup:()=>events.abort()};
  }else if(mode==='lore'){
   if(story.assistant){card.append(el('p','panel-note','В чате Assistant лорбуки не используются.'));return}
   const lore=el('div','identity-options');card.append(el('p','panel-note','Chat World Info · только для этой истории. Глобальные лорбуки активируются независимо, персонажные — в профиле персонажа.'),lore);
   const books=catalog.filter(x=>x.kind==='lorebook').map(x=>[x.id,checkbox(lore,x.name,b.lorebooks?.includes(x.id))]);
   const known=new Set(books.map(x=>x[0])),unlisted=(b.lorebooks??[]).filter(id=>!known.has(id));
   const search=field(card,'Поиск лорбука','');search.type='search';card.insertBefore(search.parentElement,lore);
   search.oninput=()=>{const q=search.value.trim().toLocaleLowerCase();for(const [id,input] of books)input.parentElement.hidden=!catalog.find(x=>x.id===id)?.name.toLocaleLowerCase().includes(q)};
   const indicator=el('p','panel-note','✧ Изменения сохраняются автоматически');indicator.setAttribute('role','status');
   const count=el('p','muted','');const selection=()=>[...unlisted,...books.filter(x=>x[1].checked).map(x=>x[0])];
   const updateCount=()=>{count.textContent='Лорбуков этого чата: '+selection().length};updateCount();
   const auto=createChatLoreAutosave({story,readStory:currentStory,bindStory,selection,onState:(phase,error)=>{
    indicator.textContent=phase==='pending'?'✧ Есть изменения':phase==='saving'?'✧ Сохраняется…':phase==='saved'?'✧ Сохранено для этого чата':'Не сохранено · '+(error?.message??'Ошибка');
    retry.hidden=phase!=='error';
   }});
   const retry=button('Повторить сохранение',guard(()=>auto.flush()));retry.hidden=true;
   root.starlightFlush=()=>auto.flush();root.starlightDirty=()=>auto.dirty;
   const events=new AbortController();root.starlightCleanup=()=>events.abort();
   for(const [,input] of books)input.addEventListener('change',()=>{updateCount();auto.changed()},{signal:events.signal});
   card.append(count,indicator,retry);
   if(!books.length)lore.append(el('p','panel-empty','Нет доступных лорбуков. Импортируй их в Silver Lorebooks.'));
   return;
  }else{
   const media=el('div','identity-options');card.append(el('h3','','Визуальные референсы · локальный выбор'),media);
   const hashes=new Set([...(b.media||[]),...catalog.filter(x=>x.id===b.character||x.id===b.persona).flatMap(x=>[x.portrait,...x.gallery].filter(Boolean))]);
   const refs=[];for(const h of hashes){const wrap=el('div','identity-ref');wrap.append(image(h));refs.push([h,checkbox(wrap,'Включить в будущий запрос',b.media?.includes(h))]);media.append(wrap)}
   collect=()=>({...b,media:refs.filter(x=>x[1].checked).map(x=>x[0])});
  }
  const save=button('Сохранить привязку',guard(async()=>{save.disabled=true;try{await root.starlightFlush?.();await bindStory(story,collect(),{rememberPersona:mode==='persona'&&!!personaItem});if(personaItem){host.replaceChildren();renderBinding(host,personaItem)}else await refresh();tell('Привязка сохранена для этой истории')}finally{save.disabled=false}}));
  card.append(save);

 }
 function editor(item,galleryOnly=false,chatError=''){
  enterEditor();++token;root.starlightCleanup?.();root.starlightFlush=null;root.starlightDirty=null;body.replaceChildren();let auto=null,bindingAuto=null;const track=task=>auto?.hold(task);const draft=structuredClone(item),bar=el('div','library-bar');bar.append(button('‹ Назад',leaveEditor));const heading=el('h3','panel-section identity-editor-name',item.name||item.payload?.data?.name||'Новая запись');
  body.append(bar,heading);
  let deleteCard=null;
  if(item.kind==='character'&&!galleryOnly&&!item.deleted){
   deleteCard=charIcon('Удалить карточку',['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7'],guard(async()=>{
    if(!item.id||item.deleted||deleteCard.disabled)return;
    if(!confirm('Переместить карточку «'+item.name+'» в корзину? Все её чаты и изображения сохранятся.'))return;
    deleteCard.disabled=true;body.inert=true;
    try{
     await root.starlightFlush?.();
     const r=await api('/bulk',{op:'delete',items:[{id:item.id,revision:item.revision}]});
     if(!r.results?.[0]?.ok)throw Error(r.results?.[0]?.error||'Не удалось удалить карточку');
     savedCharacterNodes=null;selected.delete(item.id);await refresh(true);tell('Карточка в корзине · чаты сохранены');
    }finally{body.inert=false;deleteCard.disabled=false}
   }));
   deleteCard.className='character-profile-delete';deleteCard.hidden=!item.id;bar.append(deleteCard);
  }
  const hero=el('div','identity-hero');if(item.kind==='character'||item.kind==='persona')body.append(hero);
  const wardrobe=el('section','persona-wardrobe'),wardrobeUpload=el('div','wardrobe-upload');if(['character','persona'].includes(item.kind))body.append(wardrobe,wardrobeUpload);
  if(item.id&&item.kind==='persona'&&!galleryOnly){const binding=el('div','persona-binding-host');body.append(binding);bindingAuto=renderBinding(binding,item)}
  let collect,readGreetings;
  if(item.kind==='character'){
   const payload=draft.payload,d=payload.data||payload;
   if(!galleryOnly){
    const inputs={};for(const [k,l] of [['name','Имя персонажа'],['description','Описание'],['personality','Личность'],['scenario','Сценарий'],['first_mes','Первое сообщение'],['mes_example','Примеры диалогов'],['system_prompt','Системный промпт'],['post_history_instructions','Инструкции после истории'],['creator_notes','Заметки автора']])inputs[k]=['description','personality','scenario','creator_notes'].includes(k)?definitionField(body,l,d[k]||'',k==='description'):field(body,l,d[k]||'',k!=='name');
    const greetings=el('div','identity-options');body.append(el('h3','panel-section','Альтернативные приветствия'),greetings);const gi=[];
    function greet(v=''){gi.push(field(greetings,'Приветствие '+(gi.length+1),v,true))}
    for(const g of d.alternate_greetings||[])greet(g);body.append(button('＋ Приветствие',()=>greet()));
    readGreetings=()=>[inputs.first_mes.value,...gi.map(i=>i.value)];
    const world=el('details','panel-card');world.append(el('summary','','✧ Character World Info'));body.append(world);
    world.append(el('p','panel-note','Эти лорбуки действуют во всех историях персонажа. Встроенный character_book сохранён отдельно.'));
    const links=catalog.filter(x=>x.kind==='lorebook').map(x=>[x.id,checkbox(world,x.name,draft.worldInfoBooks?.includes(x.id))]);
    const meta=draft.worldInfoIdentity??{},filename=field(world,'Исходное имя файла персонажа в SillyTavern',meta.filename??''),tags=field(world,'ID тегов SillyTavern (через запятую)',(meta.tagIds??[]).join(', ')),tagsKnown=checkbox(world,'Соответствие тегов проверено (в том числе их отсутствие)',Array.isArray(meta.tagIds));
    world.append(el('p','panel-note','Для импортированных Character Filters укажи исходное имя PNG и реальные ID тегов ST, не их отображаемые названия.'));
    collect=()=>{for(const [k,i] of Object.entries(inputs))d[k]=i.value;d.alternate_greetings=gi.map(i=>i.value).filter(x=>x.trim());return {payload,worldInfoBooks:links.filter(x=>x[1].checked).map(x=>x[0]),...(draft.worldInfoIdentity||filename.value.trim()||tags.value.trim()||tagsKnown.checked?{worldInfoIdentity:{filename:filename.value,tagIds:tagsKnown.checked||tags.value.trim()?tags.value.split(',').map(s=>s.trim()).filter(Boolean):null}}:{})}}
   }else collect=()=>({payload});
  }else if(item.kind==='persona'){
   if(!galleryOnly){
    const n=field(body,'Имя персоны',draft.name),shortTitle=field(body,'Короткое описание · подпись',draft.shortTitle??''),desc=field(body,'Original · описание',draft.description,true),fs=el('div','identity-options'),editors=[];shortTitle.maxLength=1000;tokenCounter(desc);body.append(el('h3','panel-section','Facets · воплощения'),fs);
    function facet(f={id:uid(),name:'Новый вариант',description:''}){
     const card=el('div','panel-card'),look=el('div','facet-wardrobe'),grid=el('div','persona-wardrobe-grid');
     const state={id:f.id,portrait:f.portrait??null,portraitVariants:[...(f.portraitVariants??[])]};
     function select(h){const variants=state.portraitVariants.filter(x=>x!==h);if(state.portrait&&state.portrait!==h&&!variants.includes(state.portrait))variants.push(state.portrait);if(variants.length>40)throw Error('До 40 дополнительных портретов Facet');state.portrait=h;state.portraitVariants=variants;paintFacet()}
     function paintFacet(){grid.replaceChildren();const inherit=button('↳',guard(async()=>select(null)));inherit.className='persona-outfit facet-inherit';inherit.title='Портрет родительской персоны';inherit.setAttribute('aria-label','Наследовать портрет персоны');inherit.setAttribute('aria-pressed',String(!state.portrait));grid.append(inherit);
      for(const h of [state.portrait,...state.portraitVariants].filter(Boolean)){const cell=el('div','persona-outfit-cell'),tile=button('',guard(async()=>select(h)));tile.className='persona-outfit';tile.title=h===state.portrait?'Текущий портрет Facet':'Выбрать портрет Facet';tile.setAttribute('aria-label',tile.title);tile.setAttribute('aria-pressed',String(h===state.portrait));tile.append(image(h));if(h===state.portrait)tile.append(el('span','persona-outfit-star','✦'));cell.append(tile);if(h!==state.portrait){const remove=button('×',()=>{state.portraitVariants=state.portraitVariants.filter(x=>x!==h);paintFacet()});remove.setAttribute('aria-label','Убрать дополнительный портрет Facet');cell.append(remove)}grid.append(cell)}auto?.changed();
     }
     look.append(el('h3','panel-section','✧ Facet Wardrobe'),grid);paintFacet();
     fileInput(look,'Загрузить портрет Facet','image/png,image/jpeg,image/webp',guard(async([file])=>select((await api('/asset',file,true)).hash)),false,track);
     fileInput(look,'Добавить образы Facet','image/png,image/jpeg,image/webp',guard(async files=>{for(const file of files){if(state.portraitVariants.length>=40)break;const h=(await api('/asset',file,true)).hash;if(h!==state.portrait&&!state.portraitVariants.includes(h))state.portraitVariants.push(h)}paintFacet()}),true,track);
     card.append(look);const name=field(card,'Название Facet',f.name),description=field(card,'Описание Facet',f.description,true);tokenCounter(description);editors.push({state,name,description});fs.append(card);auto?.changed()
    }
    for(const f of draft.facets||[])facet(f);body.append(button('＋ Facet',()=>facet()));
    const world=el('details','panel-card');world.append(el('summary','','✧ Persona World Info'),el('p','panel-note','Лорбуки этой персоны действуют во всех её историях, включая Facets.'));body.append(world);const links=catalog.filter(x=>x.kind==='lorebook').map(x=>[x.id,checkbox(world,x.name,draft.worldInfoBooks?.includes(x.id))]);
    collect=()=>({name:n.value,shortTitle:shortTitle.value,description:desc.value,facets:editors.map(f=>({...f.state,name:f.name.value,description:f.description.value})),worldInfoBooks:links.filter(x=>x[1].checked).map(x=>x[0])});
   }else collect=()=>({name:draft.name,description:draft.description,facets:draft.facets});
  }else{
   const n=field(body,'Название лорбука',draft.name),global=checkbox(body,'Global World Info · все RP-чаты',draft.global),editor=mountLoreEditor(body,draft.payload);
   collect=()=>({name:n.value,global:global.checked,payload:editor.collect()});

  }
  const pics=el('div','identity-pictures');let portrait=draft.portrait||null,gallery=[...(draft.gallery||[])],portraitVariants=[...(draft.portraitVariants||[])];body.append(el('h3','panel-section','Портрет и галерея'),pics);
  let portraitInput;
  function selectPortrait(h){if(['character','persona'].includes(item.kind)&&portrait&&portrait!==h&&!portraitVariants.includes(portrait)){if(portraitVariants.length>=40&&!portraitVariants.includes(h))throw Error('До 40 дополнительных портретов');portraitVariants.push(portrait)}portrait=h;portraitVariants=portraitVariants.filter(x=>x!==h);paint()}
  function paintWardrobe(){if(!['character','persona'].includes(item.kind))return;wardrobe.replaceChildren(el('h3','panel-section','✧ Гардероб портретов'));const grid=el('div','persona-wardrobe-grid');for(const h of [portrait,...portraitVariants].filter(Boolean)){const tile=button('',guard(async()=>selectPortrait(h)));tile.className='persona-outfit';tile.title=h===portrait?'Текущий портрет':'Выбрать портрет';tile.setAttribute('aria-label',tile.title);tile.setAttribute('aria-pressed',String(h===portrait));tile.append(image(h));if(h===portrait)tile.append(el('span','persona-outfit-star','✦'));const cell=el('div','persona-outfit-cell');cell.append(tile);if(h!==portrait)cell.append(button('×',()=>{portraitVariants=portraitVariants.filter(x=>x!==h);paint()}));grid.append(cell)}wardrobe.append(grid,el('p','panel-note',item.kind==='character'?'Один персонаж · разные образы. Выбранный портрет сохраняется автоматически. Карточка и чаты не меняются.':'Одна персона · разные образы. Выбранный портрет сохраняется автоматически. Имя, описание и Facets не меняются.'));}
  const resetPortrait=guard(async()=>{if(!portrait)return;portrait=null;paint();await auto?.flush()});
  function paint(){paintWardrobe();hero.replaceChildren();if(item.kind==='character'||item.kind==='persona'){const frame=button('',()=>portraitInput?.click());frame.className='identity-hero-frame';frame.title=portrait?'Заменить портрет':'Выбрать портрет';frame.setAttribute('aria-label',frame.title);frame.append(portrait?image(portrait,true):item.kind==='persona'?personaGlyph():el('span','identity-hero-placeholder','✧'));hero.append(frame);if(item.kind==='character'&&portrait){
    const reset=charIcon('Удалить аватар и вернуть звёздочку',['m7 7 10 10M17 7 7 17'],resetPortrait);reset.className='character-avatar-reset';hero.append(reset)
   }}pics.replaceChildren();if(portrait){const p=el('div','identity-ref');p.append(image(portrait),button('Убрать портрет',resetPortrait));pics.append(p)}for(const h of gallery){const p=el('div','identity-ref');p.append(image(h),button('В портрет',guard(async()=>selectPortrait(h))),button('Убрать',()=>{gallery=gallery.filter(x=>x!==h);paint()}));pics.append(p)}auto?.changed()}
  paint();portraitInput=fileInput(body,'Загрузить портрет','image/png,image/jpeg,image/webp',guard(async([f])=>{const cropped=await cropPortrait(f);if(cropped&&root.isConnected&&portraitInput?.isConnected)selectPortrait((await api('/asset',cropped,true)).hash)}),false,track);
  if(['character','persona'].includes(item.kind))fileInput(wardrobeUpload,item.kind==='character'?'Добавить портреты персонажа':'Добавить портреты персоны','image/png,image/jpeg,image/webp',guard(async files=>{for(const f of files){if(portraitVariants.length>=40)break;const h=(await api('/asset',f,true)).hash;if(h!==portrait&&!portraitVariants.includes(h))portraitVariants.push(h)}paint()}),true,track);
  fileInput(body,'Добавить изображения в галерею','image/png,image/jpeg,image/webp',guard(async files=>{for(const f of files){if(gallery.length>=40)break;const h=(await api('/asset',f,true)).hash;if(!gallery.includes(h))gallery.push(h)}paint()}),true,track);
  const snapshot=()=>({kind:item.kind,...collect(),portrait,gallery,...(['character','persona'].includes(item.kind)?{portraitVariants}:{})});
  const persist=async fields=>{const saved=await api(item.id?'/'+item.id:'',{revision:item.revision,...fields});item=saved;if(deleteCard)deleteCard.hidden=!saved.id||saved.deleted===true;document.dispatchEvent(new CustomEvent('starlight:identity-saved',{detail:saved}));return saved};
  if(['character','persona'].includes(item.kind)){
   const indicator=el('small','identity-autosave-status','✧ Автосохранение');indicator.setAttribute('role','status');bar.append(indicator);
   const events=new AbortController();
   auto=createIdentityAutosave({snapshot,initial:item.id?JSON.stringify(snapshot()):null,write:async fields=>{
    const saved=await persist(fields);if(saved.kind==='character')savedCharacterNodes=null;const previous=catalog.find(x=>x.id===saved.id);
    const summary={...previous,...saved,facets:(saved.facets??[]).map(f=>({...f,estimatedTokens:estimateTokens(f.description)})),estimatedTokens:estimateTokens(saved.description)};
    catalog=previous?catalog.map(x=>x.id===saved.id?summary:x):[...catalog,summary];
    if(heading.isConnected)heading.textContent=saved.name;
   },onState:(state,error)=>{indicator.dataset.state=state;indicator.textContent=state==='pending'?'✧ Есть изменения':state==='saving'?'✧ Сохраняется…':state==='saved'?'✧ Сохранено':'Не сохранено · '+(error?.message??'Ошибка');if(state==='error')tell('Автосохранение: '+error.message+' · правки остались в редакторе');else if(state==='saved'&&status.textContent.startsWith('Автосохранение:'))tell('')}});
   root.starlightFlush=async()=>{await auto.flush();await bindingAuto?.flush()};root.starlightDirty=()=>auto.dirty||!!bindingAuto?.dirty;root.starlightCleanup=()=>{events.abort();bindingAuto?.cleanup()};
   const edited=e=>{if(e.target.matches('input:not([type=file]), textarea, select')&&!e.target.closest('.persona-binding-host, #character-new-story'))auto.changed()};
   body.addEventListener('input',edited,{signal:events.signal});body.addEventListener('change',edited,{signal:events.signal});
   if(!item.id)auto.changed();
  }else{
   const save=button('Сохранить запись',guard(async()=>{save.disabled=true;try{await persist(snapshot());await refresh();tell('Запись сохранена')}finally{save.disabled=false}}));body.append(save);
  }
  if(item.id||auto)body.append(button('Экспорт JSON',guard(async()=>{await auto?.flush();if(item.id)download(item.name,item.kind==='persona'?item:item.payload)})));
  if(item.id&&item.kind==='character'&&!galleryOnly){

   const start=el('section','panel-card');start.id='character-new-story';start.append(el('h3','','Новая история с персонажем'),el('p','panel-note','Правки карточки сохраняются перед открытием истории. Выбранное вступление можно отредактировать ниже.'));
   let greets=readGreetings();
   const choices=()=>[['','Пустой чат'],['manual','Ввести вручную'],...greets.flatMap((g,i)=>g.trim()?[[String(i),'Приветствие '+(i+1)]]:[])];
   const title=field(start,'Название новой истории',item.name+' · история'),choose=select(start,'Выбор вступления',choices(),'');
   const intro=field(start,'Вступление истории','',true);intro.parentElement.hidden=true;
   function refreshGreetings(){
    const selected=choose.value,previous=greets[Number(selected)],next=readGreetings();
    if(next.length===greets.length&&next.every((g,i)=>g===greets[i]))return;
    greets=next;choose.replaceChildren();
    for(const [v,label] of choices()){const o=el('option','',label);o.value=v;choose.append(o)}
    const isGreeting=selected!==''&&selected!=='manual';
    choose.value=isGreeting&&!greets[Number(selected)]?.trim()?'manual':selected;
    if(isGreeting&&choose.value!=='manual'&&intro.value===previous)intro.value=greets[Number(selected)];
    intro.parentElement.hidden=choose.value==='';
   }
   choose.addEventListener('focus',refreshGreetings);
   choose.addEventListener('pointerdown',refreshGreetings);
   choose.onchange=()=>{intro.parentElement.hidden=choose.value==='';intro.value=choose.value===''||choose.value==='manual'?'':greets[Number(choose.value)]};
   const make=button('Начать историю',guard(async()=>{make.disabled=true;try{refreshGreetings();await auto?.flush();const v=await createCharacterStory(item,title.value,choose.value===''?'':intro.value,()=>root.isConnected&&parent.closest('dialog')?.open);if(v)parent.closest('dialog')?.close()}finally{make.disabled=false}}));make.className='arcana-primary';start.append(make);body.append(start);
   const old=el('details','panel-card character-old-stories');old.id='character-old-stories';old.hidden=true;old.append(el('summary','','✧ Выбрать старый чат'));body.insertBefore(old,start);
   if(chatError){
    const notice=el('p','library-status character-open-warning','Не удалось открыть чат. '+chatError);
    notice.dataset.state='error';notice.setAttribute('role','alert');
    heading.after(notice,old);old.open=true;
   }
   async function oldPage(offset=0){
    try{
     const data=await characterStoriesPage(item.id,offset,24,true);
     if(!old.isConnected)return;
     old.hidden=!data.total;
     while(old.children.length>1)old.lastElementChild.remove();
     if(!data.total)return;
     if(requested==='old'&&!offset){old.open=true;old.scrollIntoView({block:'start'})}
     for(const s of data.stories){
      const b=button('',guard(async()=>{
       await auto?.flush();
       if(await openStory(s.id,null,()=>old.isConnected&&parent.closest('dialog')?.open))parent.closest('dialog')?.close();
      }));
      b.className='character-story-link';
      b.append(el('span','character-chat-title',s.title),el('span','character-chat-preview',s.preview?.text||(!s.messages?'Пустой чат':'Предпросмотр недоступен')));
      old.append(b);
     }
     if(offset>0)old.append(button('‹ Назад',()=>oldPage(Math.max(0,offset-24))));
     if(data.next!==null)old.append(button('Дальше ›',()=>oldPage(data.next)));
    }catch(e){
     if(!old.isConnected)return;
     const retry=button('Повторить загрузку чатов',()=>{retry.disabled=true;void oldPage(offset)});
     old.hidden=false;
     old.replaceChildren(old.firstElementChild,el('p','library-status',e.message),retry);
    }
   }
   void oldPage();
   const requested=requestedAction;requestedAction=null;if(requested){requestAnimationFrame(()=>{if(!start.isConnected)return;if(requested==='old'&&!old.hidden){old.open=true;old.scrollIntoView({block:'start'})}else start.scrollIntoView({block:'start'})})}
  }
  settle();
 }
 guard(refresh)();
}
