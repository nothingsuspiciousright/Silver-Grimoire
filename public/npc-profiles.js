import {whenMemoryOpen,mountRemoteMemoryPages} from './memory-live.js';
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
function details(host,title,key){const d=el('details','panel-card');if(key)d.dataset.memoryViewKey=key;d.append(el('summary','',title));host.append(d);return d}
function note(host,t){host.append(el('p','panel-note',t))}
function button(host,label,fn){const b=el('button','',label);b.type='button';b.onclick=fn;host.append(b);return b}
const npcFacetLabels={
 appearance:'Внешность',identity:'Личность и имя',origin:'Происхождение',personality:'Характер',temperament:'Темперамент',psychology:'Психология',belief:'Убеждения',beliefs:'Убеждения',memory:'Воспоминания',preferences:'Предпочтения',preference:'Предпочтения',likes:'Симпатии',dislikes:'Антипатии',habits:'Привычки',habit:'Привычки',traits:'Черты характера',trait:'Черты характера',goals:'Цели',goal:'Цели',motivation:'Мотивы',motive:'Мотивы',boundaries:'Границы',boundary:'Границы',relationships:'Отношения',relationship:'Отношения',family:'Семья',skills:'Навыки',skill:'Навыки',health:'Здоровье',condition:'Состояние',fears:'Страхи',occupation:'Занятие',role:'Роль',speech:'Речь и манера общения',voice:'Речь и манера общения',language:'Язык',nickname:'Имя и прозвища',name:'Имя и прозвища',knowledge:'Знания',backstory:'Прошлое',history:'История',intimacy:'Близость',objects:'Вещи',object:'Вещи',location:'Местонахождение',other:'Другие сведения'
};
const npcStatusLabels={current:'Текущее подтверждённое',historical:'История',unreviewed:'Не проверено',uncertain:'Не определено'};
const npcStatusOrder={current:0,unreviewed:1,uncertain:2,historical:3};
const npcOriginLabels={canon:'Канон',original:'Оригинальный NPC',unknown:'Происхождение не установлено'};
// Source-bound profile is an author-facing reading view, never another
// independent memory store or an NPC's knowledge. Render all text literally.
export function renderNpcProfileCard(profile,host,{onSource}={}){
 if(!profile||typeof profile.name!=='string'||!profile.name.trim())return;
 const card=details(host,'','npc-profile:'+String(profile.id??profile.name));card.classList.add('npc-profile-card');
 const head=card.querySelector('summary');head.classList.add('npc-profile-summary');
 const title=el('span','npc-profile-name'),star=el('span','npc-profile-seal','✧');star.setAttribute('aria-hidden','true');title.append(star,el('span','npc-profile-name-text',profile.name));
 const meta=el('span','npc-profile-meta');meta.append(el('span','npc-profile-origin',npcOriginLabels[profile.origin]??npcOriginLabels.unknown));
 if(profile.perspective)note(card,'Взгляд персонажа игрока: '+profile.perspective);
 const facts=Array.isArray(profile.facets)?profile.facets.filter(f=>f&&typeof f.text==='string'&&f.text.trim()):[];
 const count=Number.isSafeInteger(profile.count)&&profile.count>=facts.length?profile.count:facts.length;
 meta.append(el('span','npc-profile-count',String(count)+' запис.'));head.append(title,meta);
 whenMemoryOpen(card,()=>{
  if(!facts.length){note(card,'Подтверждённых сведений для профиля пока нет.');return}
  const groups=new Map();
  for(const f of facts){const facet=typeof f.facet==='string'&&f.facet.trim()?f.facet:'other';if(!groups.has(facet))groups.set(facet,[]);groups.get(facet).push(f)}
  const content=el('div','npc-profile-content');card.append(content);
  for(const [facet,records] of groups){
   const group=el('section','npc-profile-facet'),heading=el('h4','npc-profile-facet-title',npcFacetLabels[facet]??facet);group.append(heading);content.append(group);
   // Current and uncertain observations must not be blended into historical facts.
   for(const f of [...records].sort((a,b)=>(npcStatusOrder[a.status]??4)-(npcStatusOrder[b.status]??4))){
    const row=el('article','npc-profile-row'),rowHead=el('div','npc-profile-row-meta');row.dataset.profileStatus=Object.hasOwn(npcStatusLabels,f.status)?f.status:'uncertain';
    rowHead.append(el('span','npc-profile-status',npcStatusLabels[f.status]??npcStatusLabels.uncertain));
    if(f.basis)rowHead.append(el('span','npc-profile-source-label',({observed:'Увидено',learned:'Узнано',impression:'Впечатление'})[f.basis]??f.basis));
    if(Number.isSafeInteger(f.message)&&f.message>0)rowHead.append(el('span','npc-profile-source-label','#'+f.message));
    row.append(rowHead,el('p','npc-profile-text',f.text));
    if(f.hidden===true){
     const audience=f.status==='unreviewed'?f.declaredKnows??f.knows:f.knows;
     const names=Array.isArray(audience)?audience.filter(n=>typeof n==='string'&&n.trim()):[];
     const checked=f.status==='current'||f.status==='historical';
     const privacy=el('p','npc-profile-privacy');
     privacy.append(el('span','npc-profile-privacy-label','◌ Закрыто · '),el('span','',checked?(names.length?(f.status==='historical'?'Знающие на момент источника: ':'Подтверждённые знающие: ')+names.join(', '):'Нет подтверждённых знающих'):(names.length?'Заявленные знающие (не проверено): '+names.join(', '):'Круг знающих не подтверждён')));
     row.append(privacy);
    }
    if(typeof f.quote==='string'&&f.quote.trim()||typeof onSource==='function'&&Number.isSafeInteger(f.message)&&f.message>0){
     const source=el('details','npc-profile-proof');source.append(el('summary','','Источник'+(Number.isSafeInteger(f.message)&&f.message>0?' · #'+f.message:'')));row.append(source);
     whenMemoryOpen(source,()=>{if(typeof f.quote==='string'&&f.quote.trim())source.append(el('blockquote','npc-profile-quote',f.quote));if(typeof onSource==='function'&&Number.isSafeInteger(f.message)&&f.message>0){const go=button(source,'К сообщению',()=>onSource(f.message));go.classList.add('npc-profile-jump')}});
    }
    group.append(row);
   }
  }
  if(count>facts.length)note(card,'Показаны доступные записи: '+facts.length+' из '+count+'.');
 });
}
export function mountNpcProfiles(host,data,{current=()=>true,read,onSource}={}){
 const key='npc-profiles',title='✧ Personae · Профили NPC';
 const count=data.npcProfilesCount??(typeof data.pagedCollections?.npcProfiles==='number'?data.pagedCollections.npcProfiles:data.pagedCollections?.npcProfiles?.count);
 const panel=details(host,Number.isSafeInteger(count)&&count>=0?title+' · '+count:title,key);panel.classList.add('npc-profiles');
 note(panel,'Взгляд персонажа игрока: узнанные сведения, прошлые состояния и наблюдения на проверке. Закрытые записи не становятся знаниями других NPC.');
 const scope={story:data.story,revision:data.revision,collection:'npcProfiles'},isCurrent=()=>panel.isConnected&&current();
 const pageReader=read??(async offset=>{const r=await fetch('/api/stories/'+encodeURIComponent(scope.story)+'/memory-page?revision='+encodeURIComponent(scope.revision)+'&collection=npcProfiles&offset='+offset+'&limit=40',{headers:{'X-Starlight-Import':'1'}});if(!r.ok)throw Error('HTTP '+r.status);return r.json()});
 const mount=(n,first)=>{
  panel.querySelector(':scope > summary').textContent=title+' · '+n;
  if(!n){note(panel,'Пока нет NPC с сохранёнными сведениями.');return}
  mountRemoteMemoryPages(panel,{...scope,count:n},offset=>offset===0&&first?Promise.resolve(first):pageReader(offset),(profile,page)=>renderNpcProfileCard(profile,page,{onSource}),{current:isCurrent});
 };
 // Use advertised count when available; otherwise fetch the first page only
 // after opening the section and reuse it, avoiding a duplicate request.
 if(Number.isSafeInteger(count)&&count>=0){mount(count);return panel}
 const status=el('p','panel-note');status.setAttribute('aria-live','polite');panel.append(status);
 const retry=button(panel,'Повторить загрузку',()=>load());retry.hidden=true;
 let loading=false,loaded=false;
 async function load(){
  if(loading||loaded||!isCurrent())return;loading=true;retry.hidden=true;status.textContent='✧ Загрузка профилей…';
  try{const first=await pageReader(0);if(!isCurrent())return;if(first?.story!==scope.story||first.revision!==scope.revision||first.collection!==scope.collection||first.offset!==0||!Number.isSafeInteger(first.count)||first.count<0||!Array.isArray(first.records)||first.records.length>40||first.records.length>first.count)throw Error('Несогласованная страница памяти');loaded=true;status.remove();retry.remove();mount(first.count,first)}
  catch(e){if(isCurrent()){status.textContent='Профили не загружены: '+e.message;retry.hidden=false}}
  finally{loading=false}
 }
 whenMemoryOpen(panel,load);return panel;
}
