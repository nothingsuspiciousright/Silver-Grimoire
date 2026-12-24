import {guardianLettersTitle,guardianCorrespondenceTitle} from './home-guardian.js';
import {settleContent,restorePanelPosition} from './loading.js';
import {mountCorrespondence} from './v-correspondence.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(text,fn)=>{const b=el('button','',text);b.type='button';b.onclick=fn;return b};
export async function luminanceRequest(query={},body){const r=await fetch('/api/luminance?'+new URLSearchParams(query),{headers:{'X-Starlight-Import':'1',...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Error(data.error||'Ошибка коллекции');return data}
const names={moon:'Lunar Bookmarks',quote:'Quote Garden',note:'Margin Notes',ribbon:'Reading Ribbon',letters:'Letters'};
const icons={moon:'☾',quote:'❦',note:'❦',ribbon:'⌑',letters:'✉'};
export function mountLuminance(parent,{current,locate,changed}){
 const root=el('section','luminance-view'),tabs=el('div','library-bar'),filters=el('div','library-bar'),search=el('input','library-search'),scope=el('select','library-select'),status=el('p','library-status'),list=el('div','luminance-list'),pager=el('div','library-bar');let kind='moon',seq=0,offset=0,timer;
 status.setAttribute('role','status');status.setAttribute('aria-atomic','true');const tell=(text,state='ready')=>{status.textContent=text;status.dataset.state=state};
 search.type='search';search.placeholder='Поиск по коллекции…';search.setAttribute('aria-label','Поиск в Luminance');
 const story=current();for(const [v,t] of [['','Вся библиотека'],...(story?[[story.id,'Текущий чат']]:[])]){const o=el('option','',t);o.value=v;scope.append(o)}scope.setAttribute('aria-label','Область коллекции');if(story)scope.value=story.id;
 const buttons=new Map();for(const k of Object.keys(names)){const b=button(icons[k]+' '+(k==='letters'?guardianLettersTitle():names[k]),()=>{kind=k;load(0)});if(k==='moon')b.title='Любимые эпизоды · не ограничено одной закладкой на чат';if(k==='ribbon')b.title='Одно место чтения на чат · книжный режим';buttons.set(k,b);tabs.append(b)}
 filters.append(scope,search);root.append(tabs,filters,status,list,pager);parent.append(root);
 async function load(at=0){const ticket=++seq;offset=at;for(const [k,b] of buttons)b.setAttribute('aria-pressed',String(k===kind));list.inert=pager.inert=true;tell('Загрузка…','loading');
  filters.hidden=kind==='letters';
  if(kind==='letters'){list.replaceChildren();pager.replaceChildren();tell('✧ '+guardianCorrespondenceTitle());mountCorrespondence(list);list.inert=pager.inert=false;settleContent(list);restorePanelPosition(root.closest('#panel-content'));return}
  try{const data=await luminanceRequest({kind,story:scope.value,query:search.value,offset:at});if(ticket!==seq||!root.isConnected)return;list.replaceChildren();pager.replaceChildren();tell(data.total+' записей');
   for(const item of data.items){const card=el('article','panel-card luminance-card'),title=el('h3','',icons[item.kind]+' '+item.title),text=el('p','luminance-text',item.text||item.excerpt),meta=el('p','panel-note',item.kind==='gold'?'Вариант '+(item.variant+1):item.kind==='quote'&&item.quoteType==='display'?'Цитата из отображённого текста':item.kind==='moon'?'Любимый эпизод':item.kind==='ribbon'?'Место чтения · одно на историю':'Сохранённый фрагмент'),actions=el('div','library-bar');
    const go=button(item.kind==='gold'?'Открыть вариант':'К сообщению',async()=>{go.disabled=true;try{const target=await luminanceRequest({locate:item.id});await locate(target,()=>root.isConnected)}catch(e){tell(e.message,'error')}finally{go.disabled=false}});
    const del=button('Убрать',async()=>{del.disabled=true;try{await luminanceRequest({}, {op:'remove',id:item.id});changed(item.story);await load(offset)}catch(e){tell(e.message,'error')}finally{del.disabled=false}});actions.append(go,del);
    if(item.kind==='note'){actions.append(button('Править заметку',()=>{if(card.querySelector('textarea'))return;const area=el('textarea','');area.value=item.text;area.maxLength=4000;area.setAttribute('aria-label','Заметка на полях');const save=button('Сохранить заметку',async()=>{save.disabled=true;try{await luminanceRequest({}, {op:'update',id:item.id,text:area.value});changed(item.story);await load(offset)}catch(e){tell(e.message,'error');save.disabled=false}});card.append(area,save)}))}
    card.append(title,meta);if(item.anchor)card.append(el('p','luminance-anchor','«'+item.anchor.quote+'»'));card.append(text,actions);list.append(card)}
   if(!data.total){const empty={moon:'Отмечай любимые моменты закладками в истории.',quote:'Выдели фразу в истории, чтобы сохранить её в Quote Garden.',note:'Здесь будут твои заметки на полях.',ribbon:'В книжном режиме оставь ленту на месте, где остановилась. В каждом чате сохраняется одна лента.'};list.append(el('p','panel-empty',search.value.trim()?'Ничего не найдено.':empty[kind]??'Пока ничего не сохранено.'))}
   if(at>0)pager.append(button('‹ Назад',()=>load(Math.max(0,at-40))));if(data.next!==null)pager.append(button('Дальше ›',()=>load(data.next)));settleContent(list);restorePanelPosition(root.closest('#panel-content'));
  }catch(e){if(ticket===seq&&root.isConnected){tell(e.message,'error');list.replaceChildren();pager.replaceChildren();pager.append(button('Повторить',()=>load(at)))}}finally{if(ticket===seq){list.inert=pager.inert=false}}
 }
 scope.onchange=()=>load(0);search.oninput=()=>{clearTimeout(timer);seq++;list.inert=pager.inert=true;timer=setTimeout(()=>{if(root.isConnected)load(0)},180)};load();
}
