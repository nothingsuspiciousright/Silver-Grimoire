import {getGuardian,guardianCorrespondenceTitle} from './home-guardian.js';
import {letters,letterForGuardian,letterIdentity,recentCorrespondence,LETTER_MAX_INPUT,LETTER_HISTORY_PAIRS} from './v-letters-core.js';
import {collected,letterRecord,patchLetter} from './v-letter-storage.js';
import {paper} from './gentle-wonders.js';
import {selectedConnection} from './connections.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(text,fn,cls)=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b};
let pending=null;const outcomes=new Map();
function stamp(value){if(!value)return '';const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleString()}
function folded(letter,guardian){const e=el('span','v-envelope-mini');e.setAttribute('aria-hidden','true');e.append(el('span','v-mini-fold'),el('span','v-mini-seal',letterIdentity(guardian).seal));return e}
function reveal(letter,guardian){
 const name=guardian==='doll'?'Кукла':'V.',replyLabel=guardian==='doll'?'Ответ Кукле':'Ответ Ви',key=guardian+':'+letter.id;
 const record=()=>letterRecord(letter.id,guardian),d=record(),root=el('section','v-letter-open'),sheet=paper(letter,guardian),meta=el('p','v-letter-meta',stamp(d.received)||'Дата получения не записана');
 const favorite=button(d.favorite?'✦ Избранное':'✧ В избранное',()=>{const next=!letterRecord(letter.id).favorite;if(patchLetter(letter.id,{favorite:next})){favorite.textContent=next?'✦ Избранное':'✧ В избранное';favorite.setAttribute('aria-pressed',String(next))}else status.textContent='Не удалось сохранить отметку'},'v-letter-favorite');
 favorite.setAttribute('aria-pressed',String(d.favorite));
 const history=el('div','v-correspondence-history'),form=el('div','v-letter-compose'),status=el('p','panel-note'),profile=el('p','v-letter-meta'),area=el('textarea','v-letter-draft');area.maxLength=LETTER_MAX_INPUT;area.placeholder='Несколько строк в ответ…';area.setAttribute('aria-label',replyLabel);area.value=d.draft;status.setAttribute('role','status');
 const writeBack=button('Ответить',()=>{form.hidden=false;writeBack.hidden=true;area.focus()},'v-letter-reply');
 const send=button('Отправить письмо',()=>void deliver(),'v-letter-send'),stop=button('Остановить',()=>{if(pending?.key===key)pending.controller.abort()},'v-letter-stop');stop.hidden=true;
 const actions=el('div','library-bar');actions.append(send,stop);form.append(profile,area,actions,status,el('p','v-letter-meta','Отдельный запрос к текущей модели. Исходное письмо и до '+LETTER_HISTORY_PAIRS+' последних пар ответов; игровой чат не отправляется.'));
 form.hidden=!d.draft&&!d.turns.length&&pending?.key!==key&&!outcomes.has(key);writeBack.hidden=!form.hidden;
 root.append(meta,sheet,favorite,el('p','v-letter-meta','✧ Переписка: '+name),history,writeBack,form);
 function paint(){
  history.replaceChildren();const data=record();
  for(const item of data.turns){const itemBox=el('article','v-correspondence-turn '+(item.role==='assistant'?'from-v':'from-user'));const label=el('small','v-letter-meta',(item.role==='assistant'?name:'Твой ответ')+(stamp(item.date)?' · '+stamp(item.date):''));itemBox.append(label,el('p','',item.text));history.append(itemBox)}
  const active=selectedConnection();profile.textContent=active?'✧ '+(active.name||active.model)+' · '+active.model:'Сейчас выбран ручной режим. Можно сохранить черновик и ответить позже.';
  send.disabled=!!pending||!active||!area.value.trim();stop.hidden=pending?.key!==key;area.disabled=pending?.key===key;
  const outcome=outcomes.get(key);status.textContent=pending?.key===key?'✧ Письмо в пути…':outcome?.message||'';
  if(outcome?.unsaved){const box=el('article','v-correspondence-turn from-v');box.append(el('small','v-letter-meta',name+' · ответ не сохранён'),el('p','',outcome.unsaved));history.append(box)}
 }
 area.oninput=()=>{if(!patchLetter(letter.id,{draft:area.value},guardian))status.textContent='Не удалось сохранить черновик';send.disabled=!!pending||!selectedConnection()||!area.value.trim()};
 async function deliver(){
  const connection=selectedConnection(),text=area.value.trim();if(pending||!connection||!text)return;
  if(!patchLetter(letter.id,{draft:area.value},guardian)){status.textContent='Не удалось сохранить черновик. Запрос не отправлен.';return}
  outcomes.delete(key);
  const controller=new AbortController(),job={key,controller,promise:null};
  pending=job;
  job.promise=(async()=>{
   try{
    const previous=record().turns,history=recentCorrespondence(previous);
    const response=await fetch('/api/luminance/letters/reply',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({consent:true,id:letter.id,guardian,history,text,connection}),signal:controller.signal});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Не удалось получить ответ');
    if(typeof data.text!=='string'||!data.text.trim())throw Error('Получен пустой ответ');
    const date=new Date().toISOString(),turns=[...previous,{role:'user',text,date},{role:'assistant',text:data.text,date,model:data.model}];
    if(!patchLetter(letter.id,{turns,draft:''},guardian)){outcomes.set(key,{message:'Ответ получен, но браузер не смог его сохранить. Скопируй текст; черновик оставлен.',unsaved:data.text});return}
    outcomes.set(key,{message:'✧ Письмо получено'});
   }catch(e){outcomes.set(key,{message:controller.signal.aborted?'Отправка остановлена. Черновик сохранён.':(e.message||'Не удалось получить письмо')+' · черновик сохранён.'})}
   finally{if(pending===job)pending=null}
  })();
  paint();await job.promise;if(root.isConnected){area.value=record().draft;paint()}
 }
 if(pending){const job=pending;job.promise?.finally(()=>{if(root.isConnected){area.value=record().draft;paint()}})}
 paint();return root;
}
export function mountCorrespondence(parent){
 const root=el('section','v-correspondence'),heading=el('div','v-correspondence-heading'),list=el('div','v-envelope-list'),bar=el('div','library-bar'),ids=collected();let onlyFavorite=false,selected=null;const guardian=getGuardian();
 heading.append(el('span','v-correspondence-ornament','✧'),el('h3','',guardianCorrespondenceTitle(guardian)),el('p','',(guardian==='doll'?"Hunter’s Dream":'Winter Garden')+' · '+ids.length+' / '+letters.length+' letters'));
 const filter=button('✧ Избранное',()=>{onlyFavorite=!onlyFavorite;filter.setAttribute('aria-pressed',String(onlyFavorite));draw()},'v-letter-filter');filter.setAttribute('aria-pressed','false');bar.append(filter);
 root.append(heading,bar,list);parent.append(root);
 function draw(){
  selected=null;list.replaceChildren();bar.hidden=!ids.length;
  const visible=ids.slice().reverse().filter(id=>!onlyFavorite||letterRecord(id).favorite);
  if(!visible.length){list.append(el('p','v-letter-empty',ids.length?'Здесь будут любимые письма.':guardian==='doll'?"The correspondence box is still empty.\nSometimes she leaves a letter among the white flowers.":'The correspondence box is still empty.\nSometimes he leaves a letter in the winter garden.'));return}
  for(const id of visible){const letter=letterForGuardian(id,guardian),data=letterRecord(id,guardian),card=el('article','v-letter-card'),open=button('',()=>{if(selected===id){draw();return}selected=id;list.replaceChildren();list.append(button('‹ Все письма',draw,'v-letter-back'),reveal(letter,guardian))},'v-letter-card-open');
   const label=el('span','v-letter-card-label');label.append(el('strong','',(data.favorite?'✦ ':'')+letter.title),el('small','',stamp(data.received)||(guardian==='doll'?"Hunter’s Dream":'Winter Garden')),el('span','v-letter-preview',letter.body));if(data.turns.length)label.append(el('small','',data.turns.length/2+' ответ(ов)'));open.append(folded(letter,guardian),label);card.append(open);list.append(card)
  }
 }
 draw();
}
