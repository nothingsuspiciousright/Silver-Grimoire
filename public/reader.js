import {createPostTokenCounter,localPostTokenLabel,providerPostTokenUsage,postTokenTexts} from './reader-token-counts.js';
import {selectedConnection} from './connections.js';
import {syncSoundscapeScene} from './soundscape.js';
import {syncOriginalWeather,syncStillWeather,enabledWeatherKinds} from './original-weather.js';
import {composerFrostScene,syncComposerFrost,clearComposerFrost} from './composer-frost.js';
import {HeightIndex,recentStart,rowAt,windowFor,trimCache,captureAnchor,anchorTop,measurementAnchor,measuredAnchorTop,scrollSegment,readerRow,eraseRange,swipeAxis,swipeDirection,diagnosticCopy} from './reader-core.js';
import {fingerprint,anchorMatches,sourceSelection,formattedSourceSelection,multiBlockSourceSelection,localProjectionSourceSelection,selectionProjectionSafe,selectionSpaces} from './margin-core.js';
import {renderManuscript,reconcileStream} from './manuscript.js';
import {streamProjection,cleanCopy,displaySpaces} from './manuscript-core.js';
import {createDisplayPipeline} from './display-regex.js';
import {createVerseSequence,showPoeticWait,mountPoeticWait} from './poetic-wait.js';
import {decorateHerbarium} from './gentle-wonders.js';
import {createStatusBanner} from './status-banner.js';
const $=id=>document.getElementById(id);
const view=$('viewport'),canvas=$('canvas'),status=$('status'),mode=$('mode');
let worker,epoch=0,count=0,heights=[],prefix=new HeightIndex([]),frame=0,request=0,pending=new Map(),cache=new Map(),nodes=new Map(),selected=new Map(),pendingSizes=new Map(),sizeFrame=0;
const EPIGRAPH=72,ESTIMATE=520,KEY='starlight-position-v1',RECENT_KEY='starlight-recent-message-limit';
let recentLimit=0,expandedHistory=false;
try{const n=Number(localStorage.getItem(RECENT_KEY));if(Number.isSafeInteger(n)&&n>=0)recentLimit=n}catch{}
const firstVisible=()=>expandedHistory?0:recentStart(count,recentLimit);
const floorTop=()=>prefix.at(firstVisible())||0;
export function recentMessageLimit(){return recentLimit}
export function setRecentMessageLimit(n){
 if(!Number.isSafeInteger(n)||n<0)return false;
 try{localStorage.setItem(RECENT_KEY,String(n))}catch{return false}
 if(n===recentLimit&&!expandedHistory)return true;
 const follow=nearTail(),anchor=logicalTop();recentLimit=n;expandedHistory=false;restore=null;
 if(count){syncRecentControl();place(follow?tailTop():anchor);positionNodes();schedule()}
 return true;
}
const recentControl=document.createElement('button');recentControl.type='button';recentControl.className='recent-history-control';recentControl.hidden=true;view.before(recentControl);
function syncRecentControl(){
 const first=firstVisible();recentControl.hidden=!count||!first;
 if(first){const title='✧ Показать предыдущие сообщения ('+first+')';if(recentControl.textContent!==title)recentControl.textContent=title}
}
function expandRecent(){if(!firstVisible())return;readingIntent++;const anchor=logicalTop();expandedHistory=true;syncRecentControl();place(anchor);positionNodes();schedule()}
recentControl.onclick=expandRecent;
let working=null,initialAnchor=null,sourceCount=0,live=null,patchBytes=0,tailHold=false,readingIntent=0;
// One transient reveal per acknowledged non-streamed answer, never stored.
const ANSWER_FADE_MS=780;let savedReveal=null;
function startSavedReveal(id){savedReveal=Number.isInteger(id)&&id>=0?{id,at:performance.now()}:null}
function revealSavedAnswer(node,row){
 if(!savedReveal||savedReveal.id!==row.id||row.temporary||row.role!=='assistant')return;
 const elapsed=performance.now()-savedReveal.at;
 if(elapsed>=ANSWER_FADE_MS)return;
 if(document.body.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 node.style.setProperty('--saved-answer-delay',(-elapsed)+'ms');node.classList.add('saved-answer-reveal');
}
let scrollIdle=0,liveFrame=0,readingWindow=null,messageGap=12,homeMotion=null,closingToHome=false;
const measuredRows=new Set();let lastUserTop=0,scrollUp=false,internalScrollTop=null;

function cancelHomeMotion(){homeMotion?.cancel();homeMotion=null;closingToHome=false}
const folds=new Set();
const inlineDrafts=new Map();let eraseSelection=null,marginTarget=null,marginTimer=0;
const selectionBox=textEl('div','selection-tools',''),marginBox=textEl('div','margin-popover','');selectionBox.hidden=marginBox.hidden=true;document.body.append(selectionBox,marginBox);
const currentEdit=()=>working&&inlineDrafts.get(working.id);
function editFor(row){const e=currentEdit(),t=working?.editTicket?.(row);return e&&t?.message===e.ticket.message?e:null}
const statusBanner=createStatusBanner(status),readerIndexOwner=Symbol('reader-index');
export const showStatus=(text,options)=>statusBanner.show(text,options);
export const clearStatus=owner=>statusBanner.clear(owner);
function note(message){showStatus(message,{ttl:12000})}
const emptySendHint='Напиши сообщение или выбери повтор/продолжение ответа.';
export function showEmptySendHint(){showStatus(emptySendHint)}
export function clearEmptySendHint(){statusBanner.clearText(emptySendHint)}
function showCopyNotice(message){statusBanner.copy(message)}
function clearErase(){if(eraseSelection?.quote)eraseSelection.quote.hidden=true;eraseSelection=null;selectionBox.hidden=true;selectionBox.replaceChildren()}
function closeMargin(){clearTimeout(marginTimer);marginTarget=null;marginBox.hidden=true;marginBox.replaceChildren()}
function placePopup(box,r){box.hidden=false;const w=box.offsetWidth,h=box.offsetHeight,x=Math.max(6,Math.min(innerWidth-w-6,r.left)),y=r.bottom+5+h<=innerHeight-8?r.bottom+5:Math.max(6,r.top-h-5);box.style.left=x+'px';box.style.top=y+'px'}
function startEdit(row,selection=null){
 const ticket=working?.editTicket?.(row);if(!ticket||working?.swipeState?.(row)?.busy)return;
 const existing=currentEdit();if(existing&&existing.ticket.message!==ticket.message){note('Сначала сохрани или отмени открытый редактор сообщения #'+(existing.ticket.index+1));return}
 const e=existing??{ticket,text:row.text,start:0,end:0,focus:true,saving:false,note:''};
 if(selection&&!existing){const source=selectionSpaces(row.text),selected=selectionSpaces(selection),at=source.indexOf(selected);if(at>=0&&source.indexOf(selected,at+1)<0){e.start=at;e.end=at+selection.length}e.note='Выделение не имеет однозначного соответствия исходнику. Проверь текст и удали нужный фрагмент вручную.'}
 if(!existing){if(inlineDrafts.size>=12){note('Открыто 12 редакторов. Сохрани или отмени один из них перед новым редактированием.');return}inlineDrafts.set(ticket.story,e)}
 clearErase();replaceRow(row.id,row,true);
}
function renderInline(article,row,e){
 article.classList.add('is-editing');const form=textEl('form','inline-editor',''),area=document.createElement('textarea');area.value=e.text;area.setAttribute('aria-label','Исходный текст сообщения');area.spellcheck=false;area.rows=4;
 const hint=textEl('p','inline-editor-note',e.note||'Исходный текст · разметка сохраняется');hint.setAttribute('role','status');
 const actions=textEl('div','post-actions inline-editor-actions',''),save=textEl('button','post-icon inline-edit-save',''),cancel=textEl('button','post-icon inline-edit-cancel','');
 for(const [b,label,glyph] of [[cancel,'Отмена','cross'],[save,'Сохранить','check']]){b.type='button';b.title=label;b.setAttribute('aria-label',label);postGlyph(b,glyph)}
 actions.append(cancel,save);const top=article.querySelector('.post-top'),previous=top.querySelector('.post-actions');if(previous)previous.replaceWith(actions);else top.append(actions);
 save.onclick=()=>form.requestSubmit();form.append(hint,area);article.append(form);
 function fit(){area.style.height='auto';area.style.height=Math.min(Math.max(100,area.scrollHeight+2),Math.max(120,view.clientHeight*.65))+'px'}
 function capture(){e.text=area.value;e.start=area.selectionStart;e.end=area.selectionEnd}
 area.addEventListener('input',()=>{capture();fit()});area.addEventListener('select',capture);area.addEventListener('blur',capture);area.addEventListener('keyup',capture);
 const t=working?.editTicket?.(row),stale=t?.revision!==e.ticket.revision||row.chosen!==e.chosen&&e.chosen!==undefined;
 if(e.chosen===undefined)e.chosen=row.chosen;
 if(stale){e.note='Версия сообщения изменилась. Черновик сохранён здесь; скопируй его перед отменой.';hint.textContent=e.note}
 article.refreshEdit=()=>{
  const busy=working?.swipeState?.(row)?.busy;
  save.disabled=e.saving||stale||busy;
  hint.textContent=busy&&!e.saving?'Сохрани правки после завершения текущей операции.':e.note||'Исходный текст · разметка сохраняется';
 };
 article.refreshEdit();area.readOnly=e.saving;cancel.disabled=e.saving;
 cancel.onclick=()=>{inlineDrafts.delete(e.ticket.story);replaceRow(row.id,cache.get(row.id)??row,true);schedule()};
 form.onsubmit=async ev=>{ev.preventDefault();if(e.saving||stale||working?.swipeState?.(row)?.busy)return;capture();if(!e.text.trim()){hint.textContent='Сообщение не может быть пустым.';return}e.saving=true;save.disabled=cancel.disabled=true;area.readOnly=true;
  try{const ok=await working?.action('inline-save',row,{ticket:e.ticket,text:e.text});if(!ok)throw Error('Не удалось сохранить. Черновик остался в редакторе.');inlineDrafts.delete(e.ticket.story);if(working?.id===e.ticket.story){const fresh=cache.get(row.id);if(fresh)replaceRow(row.id,fresh,true);else remove(row.id);schedule()}}
  catch(err){e.note=err.message;hint.textContent=e.note}finally{e.saving=false;article.refreshEdit();cancel.disabled=false;area.readOnly=false}
 };
 area.addEventListener('keydown',ev=>{if((ev.ctrlKey||ev.metaKey)&&ev.key==='Enter'){ev.preventDefault();form.requestSubmit()}if(ev.key==='Escape'){ev.stopPropagation();if(!e.saving)cancel.click()}});
 requestAnimationFrame(()=>{if(!area.isConnected)return;fit();area.setSelectionRange(Math.min(e.start,area.value.length),Math.min(e.end,area.value.length));if(e.focus){e.focus=false;area.focus({preventScroll:true})}});
}
function selectionOffset(host,node,offset){const before=document.createRange();before.selectNodeContents(host);before.setEnd(node,offset);return before.toString().length}
function popupButton(label,cls,fn){const b=textEl('button',cls,label);b.type='button';b.onclick=fn;return b}
function selectionUI(picked,rect){
 selectionBox.replaceChildren();const form=textEl('form','selection-note',''),input=document.createElement('input');input.type='text';input.placeholder='Маргиналия…';input.maxLength=4000;input.setAttribute('aria-label','Маргиналия к выделению');const save=popupButton('↵','selection-save',()=>form.requestSubmit());save.title='Сохранить маргиналию';save.setAttribute('aria-label',save.title);form.append(input,save);
 const del=popupButton('Delete','selection-delete',()=>quickErase(picked));del.setAttribute('aria-label','Удалить выделенный фрагмент');del.onpointerdown=e=>e.preventDefault();
 form.onsubmit=async e=>{e.preventDefault();if(!input.value.trim()||eraseSelection!==picked)return;save.disabled=del.disabled=true;const ok=await working?.action('luminance',picked.row,{kind:'note',text:input.value,anchor:picked.anchor,ticket:picked.ticket});if(ok){clearErase();document.getSelection()?.removeAllRanges()}else{save.disabled=del.disabled=false}};
 selectionBox.append(form,del);placePopup(selectionBox,rect)
}
function updateEraseSelection(){
 if(!selectionBox.hidden&&selectionBox.contains(document.activeElement))return;
 const sel=document.getSelection();if(!sel||sel.isCollapsed||sel.rangeCount!==1){clearErase();return}
 if(!working||mode.value==='book'||currentEdit()){clearErase();return}
 const r=sel.getRangeAt(0),start=r.startContainer,end=r.endContainer,host=start.parentElement?.closest('.body');if(!host||!host.contains(end)){clearErase();return}
 const article=host.closest('.message'),id=Number(article?.dataset.id),row=cache.get(id);if(!row||row.temporary||row.error||row.assistantWelcome||working.swipeState?.(row)?.busy){clearErase();return}
 const text=r.toString(),bodyText=host.textContent,from=selectionOffset(host,start,r.startOffset),to=selectionOffset(host,end,r.endOffset),body=[...article.querySelectorAll('.body')].indexOf(host),ticket=working.editTicket?.(row);
 if(!ticket||!text.trim()||text.length>4000||bodyText.slice(from,to)!==text||body<0){clearErase();return}
 const anchor={body,start:from,end:to,quote:text,display:fingerprint(bodyText),source:fingerprint(row.text),mode:mode.value==='raw'?'raw':'reader'};
 const key=ticket.story+':'+ticket.revision+':'+ticket.message+':'+row.chosen+':'+body+':'+from+':'+to;
 if(eraseSelection?.key===key)return;
 clearErase();closeMargin();
 let match=null;
 if(mode.value==='raw'&&bodyText===row.text)match=eraseRange(row.text,text,bodyText,from,true);
 else{
  const projection=row.displayText??row.text,globalSafe=selectionProjectionSafe(row.text,projection,{assistant:!!row.assistant,userDirections:row.role==='user'}),dialogue=display.features().dialogue!==false&&['assistant','user'].includes(row.role);
  const protectedMarkup='.scene-transition,.manuscript-paper,.list-marker,.drop-cap,.corvus-secret';
  const startEl=start.nodeType===Node.ELEMENT_NODE?start:start.parentElement,endEl=end.nodeType===Node.ELEMENT_NODE?end:end.parentElement;
  if(!startEl?.closest(protectedMarkup)&&!endEl?.closest(protectedMarkup)&&!r.cloneContents().querySelector(protectedMarkup)){
   // Native dialogue and paragraph elements are separate blocks; their
   // textContent has no separators even when the source has blank lines.
   let pos=0,first=-1,last=-1,firstAt=0,lastAt=0;
   const children=[...host.children];
   for(const [i,child] of children.entries()){
    const end=pos+child.textContent.length;
    if(first<0&&from<end){first=i;firstAt=pos}
    if(to>pos&&to<=end){last=i;lastAt=pos;break}
    pos=end;
   }
   const across=first>=0&&last>first;
   const pieces=first>=0&&last>=first?children.slice(first,last+1):[],provenance=pieces[0]?.eraseProjection;
   const native=!row.assistant&&provenance&&pieces.every((p,i)=>p.eraseProjection?.ordinal===provenance.ordinal&&p.eraseProjection?.unit===provenance.unit+i&&p.matches('p:not(.native-plain):not(.manuscript-list),div.celestial-whisper')&&!p.querySelector('.legacy-inline,br,.corvus-secret,.list-marker'));
   const mapped=()=>pieces.map(p=>({kind:p.matches('div.celestial-whisper')?'speech':'paragraph',text:p.textContent}));
   const options={provenance,dialogue,userDirections:row.role==='user'};
   if(globalSafe&&across&&native)match=multiBlockSourceSelection(row.text,mapped(),from-firstAt,to-lastAt,options);
   const paragraph=startEl?.closest('p'),styled=paragraph&&host.contains(paragraph)&&paragraph.querySelector('em,strong,del,code');
   if(!globalSafe||across){/* Global or local structured proof only. */}
   else if(styled){
    const at=selectionOffset(host,paragraph,0);
    if(from>=at&&to<=at+paragraph.textContent.length)match=formattedSourceSelection(row.text,text,paragraph.textContent,from-at,{userDirections:row.role==='user'});
   }else{
    if(start===end&&start.nodeType===Node.TEXT_NODE)match=sourceSelection(row.text,text,start.nodeValue,r.startOffset);
    // A repeated word or split inline node can still be identified by its
    // enclosing paragraph. Only accept a unique, contiguous normalized source.
    for(let parent=startEl;!match&&parent&&host.contains(parent);parent=parent.parentElement){
     if(parent.contains(end))match=sourceSelection(row.text,text,parent.textContent,selectionOffset(parent,start,r.startOffset));
     if(parent===host)break;
    }
   }
   // A change to unrelated prose must not prevent a uniquely verified
   // native paragraph from being removed. Keep all original safety gates
   // for imported/ambiguous markup and for changed selected contents.
   if(!match&&native)match=localProjectionSourceSelection(row.text,projection,mapped(),from-firstAt,to-lastAt,options);
  }
 }
 const quote=article.querySelector('.quick-quote');const rects=r.getClientRects(),rect=rects[rects.length-1]??r.getBoundingClientRect();
 const picked={key,row,text,match,ticket,anchor,quote,host};eraseSelection=picked;if(quote)quote.hidden=false;selectionUI(picked,rect)
}
document.addEventListener('selectionchange',updateEraseSelection);
document.addEventListener('pointerdown',e=>{if(!selectionBox.hidden&&!selectionBox.contains(e.target)&&!e.target.closest?.('.quick-quote')&&!eraseSelection?.host.contains(e.target))clearErase();if(!marginBox.hidden&&!marginBox.contains(e.target)&&!e.target.closest?.('.margin-anchor'))closeMargin()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){clearErase();closeMargin()}});
async function quickErase(picked){if(eraseSelection!==picked)return;const {row,text,match,ticket}=picked,position=readerPosition();clearErase();document.getSelection()?.removeAllRanges();if(!ticket)return;
 if(!match){startEdit(row,text);return}
 const next=row.text.slice(0,match.start)+(match.replacement??'')+row.text.slice(match.end);
 try{if(!await working?.action('inline-save',row,{ticket,text:next,position,erase:{start:match.start,end:match.end,replacement:match.replacement??''}}))note('Фрагмент не удалён. История не изменена.')}catch(err){note(err.message)}
}
async function saveQuote(button){const picked=eraseSelection;if(!picked||picked.quote!==button)return;clearErase();document.getSelection()?.removeAllRanges();await working?.action('luminance',picked.row,{kind:'quote',text:picked.text,ticket:picked.ticket})}
function openMargin(span,item,row){if(!span.isConnected||!selectionBox.hidden)return;clearTimeout(marginTimer);if(marginTarget?.id===item.id&&!marginBox.hidden)return;closeMargin();const ticket=working?.editTicket?.(row);if(!ticket)return;marginTarget={id:item.id,row:row.id,span};const content=textEl('div','margin-popover-text',item.text),area=document.createElement('textarea');area.value=item.text;area.maxLength=4000;area.hidden=true;area.setAttribute('aria-label','Править маргиналию');
 const actions=textEl('div','margin-popover-actions',''),edit=popupButton('Править','',()=>{content.hidden=true;area.hidden=false;edit.hidden=true;save.hidden=false;area.focus()}),save=popupButton('Сохранить','',async()=>{if(!area.value.trim())return;save.disabled=true;if(await working?.action('luminance',row,{kind:'note',noteId:item.id,text:area.value,ticket}))closeMargin();else save.disabled=false}),del=popupButton('Удалить','',async()=>{del.disabled=true;if(await working?.action('luminance',row,{kind:'note',noteId:item.id,remove:true,ticket}))closeMargin();else del.disabled=false});save.hidden=true;actions.append(edit,save,del);marginBox.append(content,area,actions);placePopup(marginBox,span.getBoundingClientRect())
}
function deferMarginClose(){clearTimeout(marginTimer);marginTimer=setTimeout(()=>{if(!marginBox.matches(':hover')&&!marginBox.contains(document.activeElement))closeMargin()},220)}
marginBox.onpointerenter=()=>clearTimeout(marginTimer);marginBox.onpointerleave=deferMarginClose;
function decorateAnchors(article,row,items){
 for(const span of article.querySelectorAll('.margin-anchor')){const p=span.parentNode;span.replaceWith(...span.childNodes);p?.normalize()}
 if(mode.value==='book'||article.classList.contains('is-editing'))return;
 const bodies=[...article.querySelectorAll('.body')],kind=mode.value==='raw'?'raw':'reader';
 for(const item of items){const a=item.anchor,host=bodies[a?.body];if(!host||item.variant!==row.chosen||!anchorMatches(a,row.text,host.textContent,kind))continue;
  const walk=document.createTreeWalker(host,NodeFilter.SHOW_TEXT),chunks=[];let n,pos=0;while(n=walk.nextNode()){const end=pos+n.length;if(a.start<end&&a.end>pos)chunks.push({n,start:Math.max(0,a.start-pos),end:Math.min(n.length,a.end-pos)});pos=end}
  if(chunks.some(c=>c.n.parentElement?.closest('.margin-anchor')))continue;
  for(const c of chunks.reverse()){const r=document.createRange();r.setStart(c.n,c.start);r.setEnd(c.n,c.end);const span=textEl('span','margin-anchor','');span.tabIndex=0;span.setAttribute('role','button');span.setAttribute('aria-label','Открыть маргиналию');r.surroundContents(span);span.onpointerenter=()=>openMargin(span,item,row);span.onpointerleave=deferMarginClose;span.onclick=()=>openMargin(span,item,row);span.onfocus=()=>openMargin(span,item,row);span.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openMargin(span,item,row)}}}
 }
}
const postGlyphs={moon:'M20 15.1A8.5 8.5 0 0 1 8.9 4 8.5 8.5 0 1 0 20 15.1Z',feather:'M20 4C13 2 5 7 6 15L3 21 9 18C17 19 22 11 20 4ZM6 18L15 9M9 15H15',ribbon:'M6 3H18V21L12 17 6 21Z',copy:'M8 7H20V21H8ZM16 7V3H4V17H8',cleanCopy:'M5 3H19V21H5ZM8 8H16M8 12H16M8 16H14',check:'M5 12l4 4L19 6',cross:'M6 6L18 18M18 6L6 18',continue:'M4 12H20M14 6L20 12 14 18',edit:'M4 20L5 15 16 4 20 8 9 19 4 20ZM14 6L18 10',more:'M5 12H5.1M12 12H12.1M19 12H19.1',quote:'M5 7H10V12L7 17M14 7H19V12L16 17',erase:'M4 14L13 5 20 12 13 19H9ZM9 9L17 17M13 19H21',undo:'M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-2'};
function postGlyph(button,key){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',postGlyphs[key]);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width',key==='more'?'2.5':'1.45');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p);button.replaceChildren(svg);return button}
// The latest copy click owns the confirmation and reset timer.
const copyStates=new WeakMap();
async function copyWithFeedback(button,value,success,glyph='copy'){
 if(typeof value!=='string')return;
 const previous=copyStates.get(button);clearTimeout(previous?.timer);
 const label=previous?.label??button.getAttribute('aria-label'),title=previous?.title??button.title;
 const state={label,title,timer:0};copyStates.set(button,state);
 const resetIcon=()=>{postGlyph(button,glyph);button.title=title;button.setAttribute('aria-label',label);delete button.dataset.copied};
 const restore=()=>{if(copyStates.get(button)!==state)return;resetIcon();copyStates.delete(button)};
 resetIcon();
 try{await navigator.clipboard.writeText(value);if(copyStates.get(button)!==state)return;if(!button.isConnected){copyStates.delete(button);return}postGlyph(button,'check');button.dataset.copied='true';button.title='Скопировано';button.setAttribute('aria-label','Скопировано');showCopyNotice(success);state.timer=setTimeout(restore,2200)}
 catch{if(copyStates.get(button)!==state)return;restore();note('Не удалось скопировать: разреши доступ к буферу обмена')}
}
let openPostMenu=null;
function closePostMenu(){if(!openPostMenu)return;const {menu,more}=openPostMenu;menu.hidden=true;more.hidden=false;more.setAttribute('aria-expanded','false');openPostMenu=null}
document.addEventListener('click',e=>{if(openPostMenu&&!openPostMenu.menu.contains(e.target)&&!openPostMenu.more.contains(e.target))closePostMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&openPostMenu){const {more}=openPostMenu;closePostMenu();if(more.isConnected)more.focus({preventScroll:true})}});
function rawCopyButton(getText){
 const b=textEl('button','post-icon raw-message-copy','');b.type='button';b.title='Копировать сообщение целиком';b.setAttribute('aria-label',b.title);postGlyph(b,'copy');
 b.onclick=()=>copyWithFeedback(b,getText(),'✧ Полный исходный текст скопирован');
 return b;
}
function markButton(label,glyph,kind,row,cls='post-icon',text=''){const b=textEl('button',cls,glyph);b.type='button';b.title=label;b.setAttribute('aria-label',label);b.onclick=async()=>{b.disabled=true;try{await working?.action('luminance',row,{kind,text})}finally{b.disabled=false}};return b}
function decorateMarks(article,row){
 article.querySelector(':scope > .lunar-bookmark')?.remove();const menu=article.querySelector('.post-menu');menu?.querySelectorAll('.luminance-mark').forEach(n=>n.remove());article.querySelector(':scope > .margin-note')?.remove();article.querySelector(':scope > .reading-ribbon')?.remove();
 if(!working||row.temporary||row.error||row.assistantWelcome)return;
 const items=working.marksFor?.(row)??[],moon=items.some(x=>x.kind==='moon'),memo=items.find(x=>x.kind==='note'&&!x.anchor),ribbon=items.find(x=>x.kind==='ribbon');article.classList.toggle('has-lunar-bookmark',moon);
 if(moon){const ribbon=markButton('Снять лунную закладку','','moon',row,'lunar-bookmark');ribbon.innerHTML='<svg viewBox="0 0 32 48" aria-hidden="true"><path class="lunar-ribbon" d="M2 1H30V45L16 36L2 45Z"/><path class="lunar-seam" d="M5 4H27V39L16 32L5 39Z"/><path class="lunar-shield" d="M8 9H24V19C24 25 20 29 16 31C12 29 8 25 8 19Z"/><path class="lunar-crescent" d="M17.5 12.5A7.5 7.5 0 1 0 21 24A7 7 0 0 1 17.5 12.5Z"/><path class="lunar-star" d="M21 12L21.8 14.2L24 15L21.8 15.8L21 18L20.2 15.8L18 15L20.2 14.2Z"/></svg>';article.append(ribbon)}
 if(menu){const mark=markButton(moon?'Убрать закладку':'Лунная закладка','☾','moon',row,'post-icon luminance-mark');mark.setAttribute('aria-pressed',String(moon));postGlyph(mark,'moon');const feather=markButton('Заметка на полях','','note',row,'post-icon luminance-mark');postGlyph(feather,'feather');const copy=textEl('button','post-icon luminance-mark','');copy.type='button';copy.title='Копировать чистый текст';copy.setAttribute('aria-label',copy.title);postGlyph(copy,'cleanCopy');copy.onclick=()=>copyWithFeedback(copy,cleanCopy(row.text),'✧ Повествование скопировано','cleanCopy');menu.append(mark,copy)}
 if(mode.value==='book'){
  // Book mode deliberately has no ordinary message action tray. A quiet,
  // standalone control marks exactly one reading position per story.
  const reading=markButton(ribbon?'Убрать ленту чтения':'Оставить ленту чтения','','ribbon',row,'reading-ribbon book-ribbon-control');
  reading.setAttribute('aria-pressed',String(!!ribbon));postGlyph(reading,'ribbon');article.append(reading);
 }
 decorateAnchors(article,row,items.filter(x=>x.kind==='note'&&x.anchor));
 if(memo&&mode.value!=='book'&&!article.classList.contains('is-editing')){const note=textEl('button','margin-note','❦  '+memo.text);note.type='button';note.title='Править заметку на полях';note.onclick=()=>working?.action('luminance',row,{kind:'note'});article.append(note)}
}
document.addEventListener('starlight:luminance',()=>{for(const [id,node] of nodes){const row=cache.get(id);if(row&&node.dataset.temporary!=='true')decorateMarks(node,row)}});
const regexNotice=document.createElement('button');regexNotice.type='button';regexNotice.className='regex-compat-notice';regexNotice.hidden=true;status.after(regexNotice);let regexNoticeRefs=[];
function clearRegexNotice(){regexNoticeRefs=[];regexNotice.hidden=true;regexNotice.textContent=''}
function showRegexNotice(refs){const seen=new Set(regexNoticeRefs.map(x=>JSON.stringify(x)));for(const ref of refs){const key=JSON.stringify(ref);if(!seen.has(key)){seen.add(key);regexNoticeRefs.push(ref)}}regexNotice.textContent='Совместимость встроенного отображения · пропущен HTML: '+[...new Set(regexNoticeRefs.map(x=>x.name))].join(', ')+' ↗';regexNotice.title='Открыть и подсветить эти регексы';regexNotice.hidden=false;}
regexNotice.onclick=()=>{const refs=regexNoticeRefs.slice();clearRegexNotice();document.dispatchEvent(new CustomEvent('starlight:regex-diagnostic',{detail:{refs}}))};
const display=createDisplayPipeline((row,value)=>{if(cache.get(row.id)!==row)return;row.displayText=value;if(!liveRow(row.id)&&value!==row.text)replaceRow(row.id,row);schedule()},(message,refs)=>{if(refs?.length){showRegexNotice(refs);return}showStatus(message,{ttl:12000})});
let signature='',identity='',saveTimer=0,started=0,firstText=false,origin=0,segment=null,restore=null,width=0,resizeFrame=0;
const freshMetrics=()=>({indexMs:null,firstMs:null,firstAfterIndexMs:null,maxDom:0,maxCache:0,maxBytes:0,requests:0,heightUpdates:0,longTasks:0,maxLongTask:0});
let metrics=freshMetrics();
let perfObserver;
try{perfObserver=new PerformanceObserver(list=>{if(!count&&!worker)return;for(const e of list.getEntries()){if(e.startTime<started)continue;metrics.longTasks++;metrics.maxLongTask=Math.max(metrics.maxLongTask,e.duration)}});perfObserver.observe({type:'longtask',buffered:false})}catch{}
// Prefix heights are integers; mobile scroll positions can be subpixel-quantized.
const logicalTop=()=>origin+view.scrollTop;
// Save the logical reading position before selection teardown or a revision
// request. Explicit navigation during the request supersedes the snapshot.
export function readerPosition(){return {...(restore??captureAnchor(prefix,logicalTop())),intent:readingIntent}}
function resolveReaderPosition(position){return position?.intent===readingIntent?position:readerPosition()}
function save(){
 if(!identity||!count||live)return;
 try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');delete v[identity];v[identity]=restore??captureAnchor(prefix,logicalTop());const keys=Object.keys(v);while(keys.length>64)delete v[keys.shift()];localStorage.setItem(KEY,JSON.stringify(v))}catch{}
}
function replaceRow(id,row,force=false){const old=nodes.get(id);if(!old)return;if(!force&&old.classList.contains('is-editing')&&editFor(row))return;if(eraseSelection?.row.id===id)clearErase();if(marginTarget?.row===id)closeMargin();const next=makeRow(row);next.style.top=old.style.top;
 const oldRail=old.querySelector(':scope > .tarot-rail'),newRail=next.querySelector(':scope > .tarot-rail');
 if(oldRail&&newRail&&oldRail.dataset.hash===newRail.dataset.hash&&old.classList.contains(row.role)){
  const card=oldRail.querySelector('.tarot-card');if(card){card.setAttribute('aria-label','Открыть портрет '+row.name);card.onclick=()=>openPortrait(oldRail.dataset.hash,row.name)}
  const label=newRail.querySelector('.cartographer-meta');oldRail.querySelector('.cartographer-meta')?.remove();if(label)oldRail.querySelector('.tarot-card').after(label);
  // The live rail has only a decorative constellation. Keep the decoded
  // portrait, but adopt the new row's control and its current variant binding.
  const oldConstellation=oldRail.querySelector('.tarot-constellation'),newConstellation=newRail.querySelector('.tarot-constellation');
  if(newConstellation){if(oldConstellation)oldConstellation.replaceWith(newConstellation);else oldRail.querySelector('.tarot-stick')?.append(newConstellation)}else oldConstellation?.remove();
  newRail.replaceWith(oldRail);
 }
 if(old.dataset.temporary!=='true'&&old.dataset.chosen!==next.dataset.chosen){for(const x of next.children)if(!x.matches('.heading,.tarot-rail,.swipes'))x.classList.add('velvet-swipe-ink')}
 const a=old.querySelector(':scope > .live-content');if(a&&old.dataset.temporary==='true'){const parts=[...next.children].filter(x=>!x.matches('.heading,.tarot-rail,.swipes'));const temp=textEl('div','live-content','');temp.append(...parts);reconcileStream(a,temp,{final:true});for(const x of [...a.children])next.insertBefore(x,next.querySelector('.swipes'));}observer.unobserve(old);pendingSizes.delete(id);old.replaceWith(next);nodes.set(id,next);observer.observe(next);revealSavedAnswer(next,row)}
function remove(id){if(eraseSelection?.row.id===id)clearErase();if(marginTarget?.row===id)closeMargin();const n=nodes.get(id);if(n){observer.unobserve(n);n.remove();nodes.delete(id)}pendingSizes.delete(id)}
const rowTop=id=>prefix.at(id)-origin+(id===0?EPIGRAPH:0);
let epigraph=null;
function positionNodes(){for(const [id,n] of nodes){const top=rowTop(id)+'px';if(n.style.top!==top)n.style.top=top}if(epigraph){const top=-origin+'px';if(epigraph.style.top!==top)epigraph.style.top=top}}
function showEpigraph(show){
 if(!show){epigraph?.remove();epigraph=null;return}
 if(!epigraph){epigraph=textEl('div','story-epigraph','');epigraph.setAttribute('role','note');epigraph.append(textEl('span','epigraph-stars','✧ · ✦ · ✧'),textEl('span','epigraph-quote','Omnis fabula sub stella incipit'));canvas.append(epigraph)}
 epigraph.style.top=-origin+'px';
}
function place(top){
 if(!count)return;
 segment=scrollSegment(prefix,view.clientHeight,top,origin,2000000,floorTop());
 const changed=origin!==segment.origin;
 origin=segment.origin;
 const h=segment.height+'px';if(canvas.style.height!==h)canvas.style.height=h;
 if(changed)positionNodes();
 if(Math.abs(view.scrollTop-segment.local)>.5){view.scrollTop=segment.local;internalScrollTop=logicalTop();lastUserTop=internalScrollTop;}
}
function restoreAnchor(a){
 if(!count)return;
 const id=Math.min(count-1,Math.max(firstVisible(),Math.trunc(a.id)||0));
 restore={id,offset:Math.max(0,Number(a.offset)||0)};
 place(anchorTop(prefix,restore));schedule();
}
const observer=new ResizeObserver(entries=>{
 for(const e of entries){const id=Number(e.target.dataset.id);if(nodes.get(id)!==e.target)continue;const box=e.borderBoxSize?.[0]??e.borderBoxSize;const h=box?.blockSize??e.target.getBoundingClientRect().height;pendingSizes.set(id,Math.max(56,Math.ceil(h)+messageGap+(id===0?EPIGRAPH:0)))}
 if(!sizeFrame)sizeFrame=requestAnimationFrame(applySizes);
});
function applySizes(){
 sizeFrame=0;if(!count||!pendingSizes.size)return;
 const a=measurementAnchor(prefix,logicalTop(),view.clientHeight,measuredRows,nodes.keys(),pendingSizes,scrollUp),follow=!restore&&((!!live||tailHold)&&nearTail()||tailTop()>0&&logicalTop()>=tailTop()-2);let changed=false;
 const restored=restore&&pendingSizes.has(restore.id)?restore:null;
 for(const [id,h] of pendingSizes){if(id>=0&&id<count){measuredRows.add(id);if(heights[id]!==h){prefix.add(id,h-heights[id]);heights[id]=h;metrics.heightUpdates++;changed=true}}}
 pendingSizes.clear();
 if(restored)restore=null;
 if(changed||restored){place(follow?tailTop():restored?anchorTop(prefix,restored):measuredAnchorTop(prefix,a));positionNodes();schedule()}
}
function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;render()})}
function textEl(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;e.textContent=text;return e}
const portraitDialog=$('portrait-dialog'),portraitFull=$('portrait-full'),portraitTitle=$('portrait-title');
function openPortrait(hash,name){if(!/^[a-f0-9]{64}$/.test(hash))return;portraitTitle.textContent=name;portraitFull.alt='Портрет '+name;portraitFull.src='/api/identity/asset/'+hash;$('portrait-original').href=portraitFull.src;if(!portraitDialog.open)portraitDialog.showModal()}
$('portrait-close').onclick=()=>portraitDialog.close();
portraitDialog.addEventListener('click',e=>{if(e.target===portraitDialog||e.target===portraitFull||e.target.classList.contains('portrait-stage'))portraitDialog.close()});
portraitDialog.addEventListener('close',()=>{portraitFull.removeAttribute('src');$('portrait-original').removeAttribute('href')});
function cartographerMeta(row){const note=textEl('div','cartographer-meta','');note.append(textEl('span','cartographer-number','#'+(row.id+1)));if(row.role==='assistant'&&Number.isFinite(row.generationMs)&&row.generationMs>=0){const seconds=Math.round(row.generationMs/1000);const t=textEl('span','cartographer-time',seconds+'с');t.title='Время ответа API: '+(row.generationMs/1000).toFixed(2)+' с';note.append(t)}return note}
function updatePortrait(el,row){if(!el)return;const portrait=working?.portraits?.[row.role];const old=el.querySelector(':scope > .tarot-rail');if(old&&old.dataset.hash===portrait||!old&&!portrait)return;
 if(old&&portrait&&/^[a-f0-9]{64}$/.test(portrait)){
  const card=old.querySelector('.tarot-card'),prior=card?.querySelector('img');
  if(prior){
   old.dataset.hash=portrait;card.setAttribute('aria-label','Открыть портрет '+row.name);card.onclick=()=>openPortrait(portrait,row.name);
   const img=new Image();img.className='message-portrait velvet-portrait';img.alt='';img.decoding='async';img.src='/api/identity/asset/'+portrait;
   const swap=()=>{if(old.dataset.hash!==portrait||!old.isConnected)return;const current=card.querySelector('img');if(current)current.replaceWith(img);else card.append(img)};
   if(typeof img.decode==='function')img.decode().then(swap,swap);else{img.onload=swap;img.onerror=swap;if(img.complete)swap()}return;
  }
 }
 old?.remove();el.classList.remove('has-portrait');const meta=el.querySelector('.post-meta');meta?.querySelector('.cartographer-meta')?.remove();if(portrait&&/^[a-f0-9]{64}$/.test(portrait)){
 const rail=textEl('div','tarot-rail',''),card=textEl('button','tarot-card',''),image=document.createElement('img');image.className='message-portrait';image.alt='';image.src='/api/identity/asset/'+portrait;image.loading='lazy';image.decoding='async';card.type='button';card.setAttribute('aria-label','Открыть портрет '+row.name);card.title='Открыть оригинал портрета';card.onclick=()=>openPortrait(portrait,row.name);card.append(image);const stick=textEl('div','tarot-stick','');stick.append(card,cartographerMeta(row));if(row.role==='assistant'){
  const constellation=textEl('div','tarot-constellation celestial-thread','');
  if(working&&!row.temporary&&!row.error&&!row.assistantWelcome){
   constellation.classList.add('memory-delivery-trigger');constellation.setAttribute('role','button');constellation.tabIndex=0;constellation.setAttribute('aria-label','Воспоминания этого сообщения');
   const open=()=>working?.action('memory-delivery',cache.get(row.id)??row);
   constellation.onclick=open;constellation.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}};
  }
  stick.append(constellation);
 }rail.append(stick);rail.dataset.hash=portrait;el.prepend(rail);el.classList.add('has-portrait');
 }else if(meta)meta.prepend(cartographerMeta(row));

}
export function refreshIdentityPortrait(storyId,role,portrait){
 if(!working||working.id!==storyId||!['user','assistant'].includes(role))return false;
 working.portraits={...working.portraits,[role]:portrait??null};
 for(const [id,node] of nodes){const row=liveRow(id)||cache.get(id);if(row?.role===role)updatePortrait(node,row)}
 return true;
}
// Local token counting is explicit. Never start a tokenizer because the
// reader scrolled, opened a story, switched a model or finished a generation.
const tokenModel=row=>row.model||(working?.id?selectedConnection(working.id)?.model:'')||'';
function tokenReaderBusy(){return !!live||!!working?.swipeState?.({id:Math.max(0,sourceCount-1),role:'assistant'})?.busy}
let requestedPost=null;
function tokenRows(){
 if(!requestedPost||!count||document.hidden||mode.value==='book'||tokenReaderBusy())return [];
 const row=cache.get(requestedPost.id);
 return row&&nodes.has(row.id)&&row.text===requestedPost.text&&tokenModel(row)===requestedPost.model?[{row,model:requestedPost.model}]:[];
}
function paintPostTokens(node,row){
 const value=postTokenCounter.read(row,tokenModel(row)),eligible=!!tokenModel(row)&&typeof row.text==='string'&&row.text.length<=64000&&!row.temporary&&!row.error&&!row.assistantWelcome;
 node.textContent=value?localPostTokenLabel(value):row.tokenLabel||'≈ t';
 node.title=value?value.engine+' · локальный подсчёт исходного текста (рекап уже включён в итог); не серверный usage.':'Оценка по длине текста, не токенизатор модели'+(eligible?' · нажми для локального подсчёта':'');
 if(eligible){node.setAttribute('role','button');node.tabIndex=0;node.setAttribute('aria-label',node.textContent+' · посчитать токены локально')}
}
function refreshPostTokens(){for(const [id,node] of nodes){const row=cache.get(id),label=node.querySelector('.post-tokens');if(row&&label&&node.dataset.temporary!=='true')paintPostTokens(label,row)}}
const postTokenCounter=createPostTokenCounter({collect:tokenRows,maxRows:1,delay:0,onSettled:()=>{requestedPost=null;refreshPostTokens()},measure:async(model,texts,signal)=>{
 const r=await fetch('/api/spectrum/tokens',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1'},body:JSON.stringify({model,texts}),signal});
 if(!r.ok)throw Error('Local tokenizer unavailable');return r.json();
}});
function cancelPostTokens(options){requestedPost=null;postTokenCounter.cancel(options)}
function requestPostTokens(row){
 if(tokenReaderBusy()||document.hidden||mode.value==='book'||row.temporary||row.error||row.assistantWelcome||!tokenModel(row)||postTokenCounter.read(row,tokenModel(row)))return;
 const {raw,recap}=postTokenTexts(row.text);if(raw.length+recap.length>64000)return;
 if(requestedPost?.id===row.id&&requestedPost.text===row.text&&requestedPost.model===tokenModel(row))return;
 cancelPostTokens({retryFailures:true});requestedPost={id:row.id,text:row.text,model:tokenModel(row)};postTokenCounter.schedule();
}
document.addEventListener('starlight:connections',()=>{cancelPostTokens({retryFailures:true});refreshPostTokens()});
document.addEventListener('starlight:swipe-state',()=>{if(tokenReaderBusy())cancelPostTokens()});
function makeRow(row){
 const el=document.createElement('article');el.className='message '+row.role;el.dataset.id=row.id;el.dataset.chosen=String(row.chosen??0);if(working?.assistant)row={...row,assistant:true};
 const heading=textEl('div','heading',''),top=textEl('div','post-top',''),name=textEl('span','post-name',row.name);top.append(name);
 const meta=textEl('div','post-meta','');
 const date=row.date?new Date(row.date):null;const dateLabel=date&&!Number.isNaN(date.getTime())?date.toLocaleString():row.date;
 if(dateLabel)meta.append(textEl('span','post-date','✧ '+dateLabel));
 const tokens=textEl('span','post-tokens','');paintPostTokens(tokens,row);tokens.onclick=()=>requestPostTokens(row);tokens.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();requestPostTokens(row)}};meta.append(tokens);const usage=providerPostTokenUsage(row);if(usage){const provider=textEl('span','post-provider-tokens',usage.label);provider.title=usage.title;meta.append(provider)}
 if(row.model){const label=textEl('span','post-model',row.model);if(row.impersonate)label.title=row.impersonateEdited?'Имперсонейт · отредактированная реплика':'Модель Имперсонейта';meta.append(label)}else if(row.role==='assistant')meta.append(textEl('span','post-model','Модель неизвестна'));
 if(working&&row.role==='assistant'&&!row.assistantWelcome&&!row.temporary&&!row.error&&mode.value!=='book'){
  const star=textEl('button','post-itemization','✧');star.type='button';star.title='Состав запроса · сообщение #'+(row.id+1);star.setAttribute('aria-label','Статистика запроса');star.onclick=()=>working?.action('itemization',row);meta.querySelector('.post-model').append('\u00a0',star);
 }
 if(working&&!row.assistantWelcome&&!row.temporary&&!row.error&&mode.value!=='book'){
 const actions=textEl('div','post-actions',''),more=textEl('button','post-icon','⋯'),edit=textEl('button','post-icon','✎'),menu=textEl('div','post-menu','');
 postGlyph(more,'more');postGlyph(edit,'edit');more.type=edit.type='button';more.title='Действия сообщения';edit.title='Править текст';more.setAttribute('aria-label','Действия сообщения');more.setAttribute('aria-expanded','false');edit.setAttribute('aria-label','Править текст');edit.onclick=()=>startEdit(row);const undo=textEl('button','post-icon quick-erase-undo','');undo.type='button';undo.hidden=true;postGlyph(undo,'undo');undo.setAttribute('aria-label','Отменить последнее удаление');undo.onclick=()=>working?.action('undo-erase',row);el.refreshEdit=()=>{edit.disabled=!!working?.swipeState?.(row)?.busy;const count=working?.eraseUndoCount?.(row)??0;undo.hidden=!count;undo.disabled=edit.disabled;undo.title='Вернуть последний удалённый фрагмент'+(count>1?' · осталось '+count:'')};el.refreshEdit();menu.hidden=true;
 const erase=textEl('button','post-icon quick-erase','⌫');postGlyph(erase,'erase');erase.type='button';erase.hidden=true;erase.title='Удалить выделенный фрагмент';erase.setAttribute('aria-label',erase.title);erase.onpointerdown=e=>e.preventDefault();erase.onclick=()=>{};
 const quote=textEl('button','post-icon quick-quote','❦');postGlyph(quote,'quote');quote.type='button';quote.hidden=true;quote.title='Сохранить выделенную цитату';quote.setAttribute('aria-label',quote.title);quote.onpointerdown=e=>e.preventDefault();quote.onclick=()=>saveQuote(quote);
 more.onclick=e=>{const wasOpen=!menu.hidden;closePostMenu();if(!wasOpen){menu.hidden=false;more.hidden=true;more.setAttribute('aria-expanded','true');openPostMenu={menu,more};if(e.detail===0)menu.querySelector('button:not([disabled])')?.focus({preventScroll:true})}};
 for(const [op,label,path] of [['prompt-view','Промпт / Payload','M8 3H17L21 7V21H3V3H8M17 3V7H21M8 10L5 13L8 16M16 10L19 13L16 16M13 9L11 17'],['alternate','＋ Вариант','M12 5v14M5 12h14'],['branch','Ветка','M6 4v16m0-7c0-5 12-1 12-7M15 5l3-3 3 3'],['delete','Удалить','M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7m4-7v7']]){const b=textEl('button','post-icon','');b.type='button';b.title=label;b.setAttribute('aria-label',label);const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const line=document.createElementNS('http://www.w3.org/2000/svg','path');line.setAttribute('d',path);line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width','1.5');line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round');svg.append(line);b.append(svg);b.onclick=()=>{closePostMenu();working?.action(op,row)};menu.append(b)}
 if(row.role==='assistant'){const memory=textEl('button','post-icon memory-delivery-fallback','✧');memory.type='button';memory.title='Воспоминания этого сообщения';memory.setAttribute('aria-label',memory.title);memory.onclick=()=>{closePostMenu();working?.action('memory-delivery',row)};menu.append(memory)}
 if(row.role==='assistant'){const resume=textEl('button','post-icon','');resume.type='button';resume.title='Продолжить сообщение';resume.setAttribute('aria-label',resume.title);postGlyph(resume,'continue');resume.classList.add('saved-continue-action');resume.onclick=()=>{closePostMenu();working?.action('continue',row)};const state=working?.swipeState?.(row);resume.disabled=!state?.canContinue||state.busy;menu.append(resume)}
 actions.append(undo,edit,rawCopyButton(()=>diagnosticCopy(row)),more,quote,menu);top.append(actions);heading.append(top,meta)}else heading.append(top,meta);
 updatePortrait(el,row);
 if(!el.classList.contains('has-portrait'))meta.prepend(cartographerMeta(row));
 el.append(heading);
 if(row.temporary){
  el.classList.add('live-message');el.dataset.temporary='true';
  const content=textEl('div','live-content',''),state=textEl('div','live-error','');state.hidden=true;
  const message=textEl('span','',''),dismiss=textEl('button','live-error-dismiss','');dismiss.type='button';dismiss.title='Закрыть ошибку';dismiss.setAttribute('aria-label','Закрыть ошибку');const cross=document.createElementNS('http://www.w3.org/2000/svg','svg'),stroke=document.createElementNS('http://www.w3.org/2000/svg','path');cross.setAttribute('viewBox','0 0 24 24');cross.setAttribute('aria-hidden','true');stroke.setAttribute('d','M7 7l10 10M17 7 7 17');stroke.setAttribute('fill','none');stroke.setAttribute('stroke','currentColor');stroke.setAttribute('stroke-width','1.5');stroke.setAttribute('stroke-linecap','round');cross.append(stroke);dismiss.append(cross);dismiss.onclick=()=>discardLive();state.setAttribute('role','status');state.append(message,dismiss);el.append(content,state);
  const poetry=row.role==='assistant'&&live?.poetry?mountPoeticWait(live.poetry):null;if(poetry)content.after(poetry);
  const streamDots=poetry?textEl('span','poetic-stream-dots',''):null;
  if(streamDots){streamDots.hidden=true;streamDots.setAttribute('role','status');streamDots.setAttribute('aria-label','Текст уже поступает');streamDots.title='Текст уже поступает';for(let i=0;i<3;i++){const dot=textEl('span','','');dot.setAttribute('aria-hidden','true');streamDots.append(dot)}name.append(streamDots)}
  el.updateHiddenStream=next=>{if(streamDots)streamDots.hidden=!(next?.hiddenStreamActive&&showPoeticWait(next))};
  const recovery=textEl('div','post-actions live-recovery-actions',''),rawCopy=rawCopyButton(()=>liveRow(row.id)?.text);
  const editPartial=textEl('button','post-icon',''),resume=textEl('button','post-icon','');editPartial.type=resume.type='button';
  editPartial.title='Править и сохранить полученный фрагмент';resume.title='Сохранить и продолжить сообщение';
  for(const [b,key] of [[editPartial,'edit'],[resume,'continue']]){b.setAttribute('aria-label',b.title);postGlyph(b,key)}
  const recover=(edit,continuation)=>{const s=live,next=liveRow(row.id);if(!s||!next?.recoverable||!next.failure||!s.text.trim())return;void working?.action('recover-partial',next,{mode:s.kind,draft:s.draft,text:s.text,edit,continue:continuation})};
  editPartial.onclick=()=>recover(true,false);resume.onclick=()=>recover(false,true);recovery.append(rawCopy,editPartial,resume);recovery.hidden=true;top.append(recovery);
  let renderedText=null,renderedMode=null;
  el.updateLive=next=>{
   const viewMode=mode.value,projected=viewMode==='raw'||next.role==='user'||working?.assistant?next.text:streamProjection(next.text);
   if(projected!==renderedText||viewMode!==renderedMode){const nextContent=textEl('div','live-content','');renderManuscript(nextContent,{...next,assistant:working?.assistant,text:projected},viewMode,live?.folds??new Set(),display.features());reconcileStream(content,nextContent);renderedText=projected;renderedMode=viewMode}
   if(poetry)poetry.hidden=!showPoeticWait(next);el.updateHiddenStream(next);
   const failure=next.failure??'',busy=String(next.role==='assistant'&&!failure),label=next.text?'≈'+Math.ceil(next.text.length/3.5)+'t':'≈ t';
   recovery.hidden=!failure||!next.text;editPartial.hidden=resume.hidden=!next.recoverable;
   if(state.hidden!==!failure)state.hidden=!failure;if(message.textContent!==failure)message.textContent=failure;el.classList.toggle('live-failed',!!failure);if(el.getAttribute('aria-busy')!==busy)el.setAttribute('aria-busy',busy);if(tokens.textContent!==label)tokens.textContent=label;
   const modelLabel=meta.querySelector('.post-model');if(modelLabel&&next.model&&modelLabel.textContent!==next.model)modelLabel.textContent=next.model;
  };
  el.updateLive(row);return el;
 }
 const editing=editFor(row);if(editing&&mode.value!=='book'){renderInline(el,row,editing);decorateMarks(el,row);return el}
 renderManuscript(el,mode.value==='raw'?row:{...row,text:row.displayText??row.text,sourceText:row.text,richProjection:row.displayText!==undefined&&row.displayText!==row.text},mode.value,folds,display.features());
 const terminal=!!working&&!row.assistantWelcome&&!row.error&&row.role==='assistant'&&row.id===count-1;
 if(row.swipeCount>1||terminal){
  const controls=document.createElement('div');controls.className='swipes';
  const chosen=Math.max(0,row.valid.indexOf(row.chosen)),total=Math.max(1,row.valid.length),hasNext=chosen<total-1;
  const prev=textEl('button','','☾'),next=textEl('button','','☽'),label=textEl('span','',(chosen+1)+' / '+total);
  const generateNext=terminal&&!hasNext;
  prev.setAttribute('aria-label','Предыдущий вариант');next.setAttribute('aria-label',generateNext?'Сгенерировать новый вариант':'Следующий вариант');
  const refresh=()=>{
   const state=working?.swipeState?.(row)??{busy:false,connected:false};
   prev.disabled=chosen<=0||state.busy;
   next.disabled=state.busy||(!hasNext&&(!generateNext||!state.connected));
   next.title=generateNext?(state.busy?'Выполняется запрос':state.connected?'Сгенерировать новый вариант':'Выбери подключение в настройках'):'Следующий вариант';
  };
  el.refreshSwipes=refresh;refresh();
  const select=i=>{restore=null;selected.set(row.id,row.valid[i]);pending.delete(row.id);cache.delete(row.id);readingWindow=null;pending.clear();signature='';if(row.id>=sourceCount-32)requestComposerScene();schedule()};
  prev.onclick=()=>working?working.action('select',row,row.valid[chosen-1]):select(chosen-1);
  next.onclick=()=>generateNext?working?.action('regenerate',row):working?working.action('select',row,row.valid[chosen+1]):select(chosen+1);
  controls.append(prev,label,next);el.append(controls);
  if(total>1||terminal){el.dataset.gestureSwipes='true';el.selectGesture=direction=>{if(!el.isConnected||editFor(row)||working?.swipeState?.(row)?.busy)return;const i=chosen+direction;if(i<0)return;if(i>=total){if(direction===1&&generateNext&&working?.swipeState?.(row)?.connected)void working.action('regenerate',row);return}if(working)void working.action('select',row,row.valid[i]);else select(i)}}
 }
 decorateMarks(el,row);if(!working?.assistant&&!row.error&&!row.assistantWelcome)decorateHerbarium(el,working?.id||identity,row.id);return el;
}
// Transient rows share the virtual reader's height index, never the source cache.
function tailTop(){return Math.max(floorTop(),(prefix.at(count)||0)-view.clientHeight)}
function nearTail(){return logicalTop()>=tailTop()-100}
function liveRow(id){
 if(!live)return null;
 const s=live,base=s.base??cache.get(s.target??sourceCount-1);
 if(s.kind==='send'&&id===sourceCount)return {id,role:'user',name:working?.names?.user||'You',text:s.draft,date:s.date,model:'',valid:[],chosen:0,temporary:true};
 const target=s.target??(s.kind==='opening'?0:s.kind==='send'?sourceCount+1:s.kind==='reply'?sourceCount:sourceCount-1);if(id!==target)return null;
 const text=(s.kind==='continue'?(base?.text??''):'')+s.text;
 return {id,role:'assistant',name:s.target!==undefined&&base?.name?base.name:working?.names?.assistant||(base?.role==='assistant'?base.name:'Narrator'),text,date:s.date,model:s.model,valid:[],chosen:(base?.chosen??0)+1,temporary:true,poeticWaiting:!!s.poetry&&!s.text&&!s.failure&&!s.stopping,hiddenStreamActive:s.hiddenStreamActive===true,failure:s.failure,recoverable:s.recoverable===true};
}
export function beginLive(kind,draft,model,stream=true,targetRow=null){
 if(!working||!worker||(!sourceCount&&!['opening','send'].includes(kind)))return false;
 if(targetRow&&(kind!=='continue'||!Number.isInteger(targetRow.id)||targetRow.id<0||targetRow.id>=sourceCount||targetRow.role!=='assistant'))return false;
 canvas.querySelector('.character-empty-state')?.remove();
 cancelPostTokens();discardLive(false);
 const anchor=captureAnchor(prefix,logicalTop()),oldHeights=heights;
 live={kind,draft,model,poetry:stream===false?createVerseSequence():null,text:'',failure:'',date:new Date().toISOString(),base:targetRow??cache.get(sourceCount-1),...(targetRow?{target:targetRow.id}:{}),anchor,originalHeights:oldHeights.slice(),folds:new Set()};
 count=sourceCount+(kind==='opening'||kind==='reply'?1:kind==='send'?2:0);heights=new Float64Array(count);heights.set(oldHeights);if(kind==='send'){heights[sourceCount]=140+(sourceCount===0?EPIGRAPH:0);heights[sourceCount+1]=160}else if(kind==='opening'){heights[0]=160+EPIGRAPH}else if(kind==='reply'){heights[sourceCount]=160}else{const at=live.target??count-1;heights[at]=targetRow?oldHeights[at]:160;remove(at)}
 prefix=new HeightIndex(heights);restore=null;signature='';$('number').max=count;place(targetRow?anchorTop(prefix,anchor):tailTop());positionNodes();schedule();return true;
}
// The buffered stream has received content; never render or store that content here.
export function setHiddenStreamActive(active){
 if(!live?.poetry||!!live.hiddenStreamActive===!!active)return;
 live.hiddenStreamActive=!!active;
 const id=live.target??(live.kind==='opening'?0:live.kind==='send'?sourceCount+1:live.kind==='reply'?sourceCount:sourceCount-1);
 nodes.get(id)?.updateHiddenStream?.(liveRow(id));
}
export function setLiveStopping(stopping){
 if(!live||!!live.stopping===!!stopping)return;
 live.stopping=!!stopping;
 const id=live.target??(live.kind==='opening'?0:live.kind==='send'?sourceCount+1:live.kind==='reply'?sourceCount:sourceCount-1);
 nodes.get(id)?.updateLive?.(liveRow(id));
}
export function updateLive(text,model,failure='',recoverable=false){
 if(!live)return;const nextModel=model||live.model;if(live.text===text&&live.model===nextModel&&live.failure===failure&&live.recoverable===recoverable)return;live.text=text;live.model=nextModel;live.failure=failure;live.recoverable=recoverable;updateComposerScene();
 const id=live.target??(live.kind==='opening'?0:live.kind==='send'?sourceCount+1:live.kind==='reply'?sourceCount:sourceCount-1),node=nodes.get(id);
 if(!liveFrame)liveFrame=requestAnimationFrame(()=>{liveFrame=0;if(!live)return;const target=live.target??(live.kind==='opening'?0:live.kind==='send'?sourceCount+1:live.kind==='reply'?sourceCount:sourceCount-1),n=nodes.get(target);if(n?.updateLive)n.updateLive(liveRow(target));else if(n)remove(target);schedule()});
 if(!node)schedule();
}
export function patchHistory(delta,{preservePosition=null,...options}={}){
 if(!working||!worker||delta.reload||working.id!==delta.story.id||!Array.isArray(delta.rows))return false;
 const added=delta.rows.reduce((s,x)=>s+x.raw.length*2,0);if(patchBytes+added>16*1024*1024)return false;patchBytes+=added;const anchor=preservePosition?resolveReaderPosition(preservePosition):captureAnchor(prefix,logicalTop()),follow=!preservePosition&&nearTail(),old=heights,wasLive=live;const parsed=delta.rows.map(x=>[x.index,readerRow(x.raw,x.index)]);
 const oldCount=sourceCount,edit=currentEdit();
 // A generation may finish while an earlier message has unsaved edits.
 // Only carry the edit ticket forward when that exact row was unchanged.
 if(wasLive&&edit&&edit.ticket.revision+1===delta.story.revision&&
    delta.story.rowIds[edit.ticket.index]===edit.ticket.message&&!parsed.some(([id])=>id===edit.ticket.index)){
  edit.ticket.revision=delta.story.revision;
 }
 cancelAnimationFrame(liveFrame);liveFrame=0;live=null;tailHold=follow;sourceCount=count=delta.story.messages;if(options.revealNonstream)startSavedReveal(count-1);else savedReveal=null;const previousPreset=working.preset,previousCharacter=working.character;working={...working,...options};if(previousPreset!==working.preset||previousCharacter!==working.character)configureDisplay();else if(old.length!==count&&display.depthSensitive()){display.reset();for(const row of cache.values())delete row.displayText;}request++;pending.clear();readingWindow=null;signature='';worker.postMessage({type:'patch',epoch,request,count,rows:delta.rows});
 if(oldCount!==count){
  clearSwipe();swipeClick=null;
  for(let i=count;i<oldCount;i++){cache.delete(i);selected.delete(i);measuredRows.delete(i);remove(i)}
  // Both the swipe gear and the touch handler capture terminal status at render.
  // Refresh the former and new last rows even when their content did not change.
  for(const i of [oldCount-1,count-1]){
   if(i<0||i>=count||parsed.some(([id])=>id===i)||!nodes.has(i))continue;
   if(cache.has(i))replaceRow(i,cache.get(i));else remove(i);
  }
 }
 heights=new Float64Array(count).fill(ESTIMATE);heights.set(old.subarray(0,Math.min(old.length,count)));if(count&&!old.length)heights[0]+=EPIGRAPH;if(count)canvas.querySelector('.character-empty-state')?.remove();for(const id of ['first','last','number','jump'])$(id).disabled=!count;prefix=new HeightIndex(heights);restore=null;$('number').max=count;
 for(const [id,row] of parsed){selected.delete(id);cache.set(id,row);replaceRow(id,row)}
 // Apply a newly saved current header immediately rather than waiting for the worker.
 const tail=parsed.filter(([i,row])=>i===sourceCount-1&&row.role==='assistant').at(-1);
 if(tail){const cold=composerFrostScene(tail[1].text);if(cold!==null)savedComposerCold=cold}
 requestComposerScene();updateComposerScene();
 for(const [id,node] of nodes){if(id>=count){remove(id);continue}if(node.dataset.temporary==='true'&&cache.has(id))replaceRow(id,cache.get(id));if(options.portraits){const row=cache.get(id);if(row&&node.dataset.temporary!=='true')updatePortrait(nodes.get(id),row)}}
 if(wasLive&&wasLive.kind==='send'&&count>=2){for(const id of [count-2,count-1])if(cache.has(id)&&nodes.has(id)&&nodes.get(id).dataset.temporary==='true')replaceRow(id,cache.get(id))}
 syncRecentControl();if(preservePosition&&count&&parsed.some(([id])=>id===anchor.id)){restoreAnchor(anchor)}else place(follow?tailTop():anchorTop(prefix,{...anchor,id:Math.min(anchor.id,count-1)}));positionNodes();schedule();return true;
}
export function macroDisplayedIndex(){const ids=[...nodes.keys()].filter(i=>Number.isInteger(i)&&i>=0&&i<sourceCount);return ids.length?Math.min(...ids):null}
export function liveAnchor(fallback){return live&&sourceCount>0&&!nearTail()?Math.min(sourceCount-1,rowAt(prefix,logicalTop())):fallback}
export function discardLive(restorePosition=true){
 if(!live)return;cancelAnimationFrame(liveFrame);liveFrame=0;const s=live;live=null;for(const id of nodes.keys())if(id>=sourceCount||id===(s.target??sourceCount-1)&&!['send','reply'].includes(s.kind))remove(id);
 count=sourceCount;const next=heights.slice(0,count);if(count&&!['send','opening','reply'].includes(s.kind))next[s.target??count-1]=s.originalHeights[s.target??count-1];heights=next;prefix=new HeightIndex(heights);signature='';restore=null;$('number').max=count;
 if(!count){showEpigraph(false);document.dispatchEvent(new Event('starlight:empty-story'));return}place(restorePosition||s.target!==undefined?anchorTop(prefix,s.anchor):tailTop());positionNodes();schedule();
}
// Left advances (or regenerates at the terminal row); right goes back.
// Track the native touch sequence, not the pointer sequence: Android may
// cancel pointer events while a finger is still down. Preserve native pan-y.
let swipeGesture=null,swipeClick=null;
const swipeExcluded='button,[role=button],a,input,textarea,select,label,summary,[contenteditable],.post-menu,.inline-editor,.margin-anchor,.memory-ending-panel';
const hasSelection=()=>{const s=document.getSelection();return !!s&&!s.isCollapsed};
function clearSwipe(){if(swipeGesture)swipeGesture.node.removeAttribute('data-swipe-intent');swipeGesture=null}
function swipeNode(g){
 const node=nodes.get(g.row);
 return g.epoch===epoch&&node?.isConnected&&node.dataset.gestureSwipes==='true'&&node.dataset.chosen===g.chosen?node:null;
}
function swipeValid(g){return swipeNode(g)&&!hasSelection()&&Math.abs(view.scrollTop-g.scrollTop)<=8&&mode.value!=='book'}
view.addEventListener('touchstart',e=>{
 swipeClick=null;clearSwipe();
 if(e.touches.length!==1||mode.value==='book'||hasSelection())return;
 const t=e.changedTouches[0],node=e.target.closest?.('.message[data-gesture-swipes]');
 if(!t||!node||e.target.closest(swipeExcluded)||t.clientX<12||t.clientX>innerWidth-12)return;
 swipeGesture={node,row:Number(node.dataset.id),chosen:node.dataset.chosen,id:t.identifier,x:t.clientX,y:t.clientY,t:performance.now(),axis:'pending',scrollTop:view.scrollTop,epoch};
},{passive:true});
window.addEventListener('touchstart',e=>{if(e.touches.length!==1)clearSwipe()},{passive:true,capture:true});
view.addEventListener('touchmove',e=>{
 const g=swipeGesture;if(!g)return;
 if(e.touches.length!==1||!swipeValid(g)){clearSwipe();return}
 const t=Array.from(e.touches).find(t=>t.identifier===g.id);if(!t){clearSwipe();return}
 g.axis=swipeAxis(g.axis,t.clientX-g.x,t.clientY-g.y);
 if(g.axis==='vertical'){clearSwipe();return}
 if(g.axis==='horizontal'){
  if(e.cancelable)e.preventDefault();
  const node=swipeNode(g);if(node!==g.node){g.node.removeAttribute('data-swipe-intent');g.node=node}
  node.setAttribute('data-swipe-intent','horizontal');
 }
},{passive:false,capture:true});
window.addEventListener('touchcancel',clearSwipe,true);
window.addEventListener('blur',clearSwipe);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearSwipe()});
window.addEventListener('touchend',e=>{
 const g=swipeGesture;if(!g)return;
 const t=Array.from(e.changedTouches).find(t=>t.identifier===g.id);if(!t)return;
 clearSwipe();if(e.touches.length||!swipeValid(g))return;
 const direction=swipeDirection(g.axis,t.clientX-g.x,t.clientY-g.y,performance.now()-g.t);
 if(!direction)return;
 if(e.cancelable)e.preventDefault();
 const node=swipeNode(g);swipeClick={node,until:performance.now()+450};node.selectGesture?.(direction);
},{passive:false,capture:true});
view.addEventListener('click',e=>{
 const g=swipeClick;if(!g||performance.now()>g.until){swipeClick=null;return}
 if(g.node.contains(e.target)||!g.node.isConnected&&e.pointerType==='touch'){e.preventDefault();e.stopImmediatePropagation();swipeClick=null}
},true);
document.addEventListener('starlight:swipe-state',()=>{for(const [id,node] of nodes){node.refreshSwipes?.();node.refreshEdit?.();const resume=node.querySelector('.saved-continue-action');if(resume){const state=working?.swipeState?.(cache.get(id)??{id,role:'assistant'});resume.disabled=!state?.canContinue||state.busy}}});
let activeWeather=null,activeHeader=null;
let savedComposerCold=false,composerSceneTicket=0,liveSceneText=null,liveSceneCold=null;
function requestComposerScene(){
 if(!worker||!working||working.assistant)return;
 worker.postMessage({type:'composer-scene',epoch,ticket:++composerSceneTicket,count:sourceCount,variants:[...selected].filter(([i])=>i>=sourceCount-32)});
}
function updateComposerScene(){
 if(!working||working.assistant){syncComposerFrost(false);return}
 // Historical Continue must not change the present scene; a new generation
 // can change it as soon as its complete header arrives.
 const text=live&&(live.target===undefined||live.target===sourceCount-1)?live.text:null;
 if(text!==liveSceneText){liveSceneText=text;liveSceneCold=composerFrostScene(text)}
 syncComposerFrost(liveSceneCold??savedComposerCold);
}
export function refreshHeaderWeather(){schedule()}
function syncHeaderWeather(){
 updateComposerScene();
 const bounds=view.getBoundingClientRect(),visible=[];
 // The welcome scene shares the same bounded weather lifecycle as chat.
 const demo=!count?canvas.querySelector('.demo-winter-header'):null;
 if(demo&&demo.isConnected&&getComputedStyle(demo).visibility==='visible'){
  const r=demo.getBoundingClientRect();if(r.bottom>bounds.top&&r.top<bounds.bottom&&r.width>0&&r.height>0)visible.push({id:-1,h:demo});
 }
 for(const [id,node] of [...nodes].sort((a,b)=>b[0]-a[0]))for(const h of [...node.querySelectorAll('.manuscript-header')].reverse()){
  const r=h.getBoundingClientRect();if(r.bottom>bounds.top&&r.top<bounds.bottom&&r.width>0&&r.height>0)visible.push({id,h});
 }
 const current=visible[0]?.h??null;if(activeHeader!==current){activeHeader?.removeAttribute('data-header-current');activeHeader=current;activeHeader?.setAttribute('data-header-current','true')}
 const weatherMode=document.body.dataset.weatherMode||'living',scrolling=view.dataset.scrolling==='true';
 const available=h=>enabledWeatherKinds(h).length>0;
 // In living mode never revive an old scene just because it scrolls into view.
 // A trailing user turn may leave the immediately preceding scene current.
 let tail=count-1;
 while(tail>=0&&(liveRow(tail)||cache.get(tail))?.role==='user')tail--;
 let next=weatherMode==='still'?null:weatherMode==='visible'?(available(current)?current:null):visible.find(v=>v.id===tail&&available(v.h))?.h??null;
 if(document.hidden)next=null;
 if(scrolling&&activeWeather!==next)next=null;
 if(activeWeather!==next){activeWeather?.removeAttribute('data-weather-active');activeWeather=next;activeWeather?.setAttribute('data-weather-active','true')}
 syncOriginalWeather(next);
 syncStillWeather(visible.map(v=>v.h),next,{scrolling});
}
new MutationObserver(schedule).observe(document.body,{attributes:true,attributeFilter:['data-weather-mode','data-weather-effects','data-disabled-weather-effects','data-motion','data-reading','data-theme']});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelPostTokens();activeWeather?.removeAttribute('data-weather-active');activeWeather=null;syncOriginalWeather(null);syncStillWeather([],null)}else schedule()});
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',schedule);

function render(){
 syncRecentControl();if(!count){syncHeaderWeather();syncSoundscapeScene([]);return}
 place(logicalTop());
 const top=logicalTop(),overscan=scrollUp?{before:2400,after:900}:{before:900,after:1800};view.dataset.fadeTop=top>floorTop()+2?'on':'off';view.dataset.fadeBottom=top+view.clientHeight<prefix.at(count)-2?'on':'off';const [start,b]=windowFor(prefix,top,view.clientHeight,overscan),a=Math.max(firstVisible(),start),anchor=rowAt(prefix,top);
 // The navigation indicator may show the last row at the true bottom even
 // when several short messages fit on screen. The physical anchor stays real.
 const position=top>=tailTop()-2&&(tailTop()>0||tailHold)?count-1:anchor;
 for(const id of nodes.keys())if(id<a||id>=b)remove(id);
 showEpigraph(a===0);
 const ids=Array.from({length:b-a},(_,i)=>a+i),needed=[],visibleEnd=Math.min(count,rowAt(prefix,top+view.clientHeight)+1);
 const priority=id=>id>=anchor&&id<visibleEnd?0:1;
 const order=[...ids].sort((x,y)=>priority(x)-priority(y)||Math.abs(x-anchor)-Math.abs(y-anchor));
 const began=performance.now(),fresh=[];let built=0,more=false;
 for(const id of order){
  const temporary=liveRow(id),row=temporary??cache.get(id);
  if(id<sourceCount&&!cache.has(id)&&(!temporary||live?.kind==='continue'&&!live.base))needed.push({id,variant:selected.get(id)});
  if(!row)continue;
  if(!nodes.has(id)){
   if(built&&(performance.now()-began>=6||built>=4)){more=true;continue}
   const node=makeRow(row);node.style.top=rowTop(id)+'px';revealSavedAnswer(node,row);canvas.append(node);nodes.set(id,node);observer.observe(node);fresh.push([id,node]);built++;
  }
  if(!temporary&&!working?.assistant&&mode.value!=='raw'){row.displayDepth=count-id-1;row.displayEnv={char:working?.names?.assistant??row.name,user:working?.names?.user??'You'};display.enqueue(row)}
 }
 syncHeaderWeather();
 if(!working?.assistant&&sourceCount){const at=Math.min(sourceCount-1,anchor),row=cache.get(at);if(row)syncSoundscapeScene([cache.get(at-1)?.text,row.text]);}else syncSoundscapeScene([]);
 if(more)schedule();
 // Keep the DOM in logical reading order, including after reverse scrolling.
 if(epigraph&&canvas.firstElementChild!==epigraph)canvas.prepend(epigraph);
 let nextNode=canvas.firstElementChild;if(epigraph&&nextNode===epigraph)nextNode=epigraph.nextElementSibling;
 for(const id of ids){const n=nodes.get(id);if(!n)continue;if(n!==nextNode)canvas.insertBefore(n,nextNode);nextNode=n.nextElementSibling}
 // Measure new DOM rows as one batch before painting. Do not show a frame
 // with stale estimated positions and then move everything on the next frame.
 if(fresh.length){for(const [id,node] of fresh)pendingSizes.set(id,Math.max(56,Math.ceil(node.getBoundingClientRect().height)+messageGap+(id===0?EPIGRAPH:0)));if(sizeFrame){cancelAnimationFrame(sizeFrame);sizeFrame=0}applySizes()}
 // Keep useful in-flight reads during ordinary scroll. Cancel only if a
 // jump leaves the requested window behind, or an explicit swipe/patch invalidates it.
 const overlap=readingWindow&&needed.some(x=>pending.has(x.id));
 if(needed.length&&(!readingWindow||!overlap)){
  needed.sort((x,y)=>priority(x.id)-priority(y.id)||Math.abs(x.id-anchor)-Math.abs(y.id-anchor));
  pending.clear();const rid=++request;readingWindow=rid;
  for(const x of needed)pending.set(x.id,rid);
  metrics.requests++;worker.postMessage({type:'window',epoch,request:rid,items:needed});
 }
 const keep=new Set(ids);if(live&&live.kind!=='send')keep.add(sourceCount-1);const bytes=trimCache(cache,keep);
 metrics.maxDom=Math.max(metrics.maxDom,nodes.size);metrics.maxCache=Math.max(metrics.maxCache,cache.size);metrics.maxBytes=Math.max(metrics.maxBytes,bytes);
 const label=(position+1)+' / '+count;if($('position').textContent!==label)$('position').textContent=label;
 const diag=nodes.size+' DOM · '+cache.size+' cached · '+(bytes/1048576).toFixed(1)+' MiB'+(pending.size?' · loading':'')+(segment?.segmented?' · segmented':'');if($('diagnostic').textContent!==diag)$('diagnostic').textContent=diag;
 if(!firstText&&cache.has(anchor)){firstText=true;metrics.firstMs=Math.round(performance.now()-started);metrics.firstAfterIndexMs=Math.max(0,metrics.firstMs-metrics.indexMs);statusBanner.append(readerIndexOwner,' · first text '+metrics.firstMs+' ms')}
 if(document.activeElement!==$('number')&&Number($('number').value)!==position+1)$('number').value=position+1;
 clearTimeout(saveTimer);saveTimer=setTimeout(save,300);
}
function reset(){
 cancelPostTokens({retryFailures:true});
 clearComposerFrost();savedComposerCold=false;composerSceneTicket++;liveSceneText=null;liveSceneCold=null;
 clearStatus();
 expandedHistory=false;recentControl.hidden=true;clearErase();closeMargin();closePostMenu();
 activeWeather?.removeAttribute('data-weather-active');activeWeather=null;syncOriginalWeather(null);syncStillWeather([],null);syncSoundscapeScene([]);activeHeader?.removeAttribute('data-header-current');activeHeader=null;
 clearTimeout(saveTimer);clearTimeout(scrollIdle);scrollIdle=0;delete view.dataset.scrolling;cancelAnimationFrame(liveFrame);liveFrame=0;readingWindow=null;cancelAnimationFrame(frame);frame=0;cancelAnimationFrame(sizeFrame);sizeFrame=0;cancelAnimationFrame(resizeFrame);resizeFrame=0;
 live=null;tailHold=false;patchBytes=0;sourceCount=0;identity='';signature='';firstText=false;origin=0;restore=null;segment=null;folds.clear();clearRegexNotice();display.close();clearSwipe();swipeClick=null;
 for(const node of nodes.values())observer.unobserve(node);
 nodes.clear();cache.clear();pending.clear();selected.clear();pendingSizes.clear();measuredRows.clear();savedReveal=null;scrollUp=false;lastUserTop=0;internalScrollTop=null;
 epigraph=null;view.dataset.fadeTop=view.dataset.fadeBottom='off';count=0;heights=[];prefix=new HeightIndex([]);canvas.replaceChildren();canvas.style.height='0px';view.scrollTop=0;document.body.dataset.reader='closed';
 for(const id of ['first','last','number','jump'])$(id).disabled=true;
 $('position').textContent='0 / 0';$('diagnostic').textContent='Чтение не активно';
}
function jump(id){
 if(!count)return;readingIntent++;restore=null;id=Math.max(0,Math.min(count-1,id));if(id<firstVisible())expandRecent();tailHold=id===count-1;place(tailHold?tailTop():prefix.at(id)+1);schedule();
}
export function openHistory(f,options=null){
 if(!(f instanceof File))return;
 const preserving=!!options?.id&&options.id===working?.id&&options.anchor&&typeof options.anchor==='object';
 const anchor=preserving?resolveReaderPosition(options.anchor):options?.anchor??null,keepExpanded=preserving&&expandedHistory;
 cancelHomeMotion();save();epoch++;worker?.terminate();reset();expandedHistory=!!keepExpanded;working=options;configureDisplay();initialAnchor=anchor;document.dispatchEvent(new CustomEvent('starlight:opening',{detail:{working:!!options,id:options?.id??null}}));started=performance.now();metrics=freshMetrics();$('file').value='';$('cancel').hidden=false;$('cancel').disabled=false;
 worker=new Worker('/reader-worker.js',{type:'module'});
 worker.onerror=e=>{showStatus('Ошибка чтения: '+e.message,{ttl:15000});pending.clear();readingWindow=null};
 worker.onmessage=({data:m})=>{
  if(m.epoch!==epoch)return;
  if(m.type==='progress'){statusBanner.owned(readerIndexOwner,'Индексирование файла: '+m.percent+'%');return}
  if(m.type==='opened'){
   sourceCount=count=m.count;requestComposerScene();if(working?.revealNonstream){startSavedReveal(count-1);delete working.revealNonstream}document.body.dataset.reader='open';identity=working?'story:'+working.id:m.identity;document.dispatchEvent(new CustomEvent('starlight:opened',{detail:{name:m.name,working:!!working}}));heights=new Float64Array(count).fill(ESTIMATE);if(count)heights[0]+=EPIGRAPH;prefix=new HeightIndex(heights);width=view.clientWidth;messageGap=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--message-gap'))||12;metrics.indexMs=Math.round(performance.now()-started);
   statusBanner.owned(readerIndexOwner,m.name+' · '+count+' сообщений · '+(working?'история':'только чтение')+' · index '+metrics.indexMs+' ms',{quiet:true});$('number').max=count;
   for(const id of ['first','last','number','jump'])$(id).disabled=!count;
   if(!count){document.dispatchEvent(new Event('starlight:empty-story'));return}
   let saved;try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')[identity]}catch{}
   syncRecentControl();if(initialAnchor!==null){const a=typeof initialAnchor==='object'?initialAnchor:{id:initialAnchor,offset:0};if(a.id<firstVisible())expandRecent();restoreAnchor(a);initialAnchor=null}else if(saved&&(!firstVisible()||saved.id>=firstVisible()))restoreAnchor(saved);else{tailHold=firstVisible()>0;place(tailHold?tailTop():0);schedule()}return;
  }
  if(m.type==='composer-scene'){if(m.ticket===composerSceneTicket){savedComposerCold=m.cold===true;updateComposerScene()}return}
  if(m.type==='row'&&m.request===request){const row=m.row;if(pending.get(row.id)!==m.request)return;pending.delete(row.id);cache.delete(row.id);cache.set(row.id,row);if(live&&row.id===sourceCount-1)live.base=row;if(!liveRow(row.id))replaceRow(row.id,row);schedule();return}
  if(m.type==='done'&&m.request===request){pending.clear();readingWindow=null;schedule();return}
  if(m.type==='error'){showStatus(m.text,{ttl:15000})}
 };
 showStatus('Индексирование…',{owner:readerIndexOwner,ttl:null});worker.postMessage({type:'open',epoch,file:f,allowEmpty:!!options});
}
$('file').addEventListener('change',()=>openHistory($('file').files?.[0]));
view.addEventListener('scroll',()=>{const y=logicalTop();if(internalScrollTop!==null&&Math.abs(y-internalScrollTop)<1){internalScrollTop=null}else if(Math.abs(y-lastUserTop)>1){scrollUp=y<lastUserTop;internalScrollTop=null}lastUserTop=y;if(!selectionBox.contains(document.activeElement))clearErase();if(!marginBox.contains(document.activeElement))closeMargin();if(!view.dataset.scrolling)view.dataset.scrolling='true';clearTimeout(scrollIdle);scrollIdle=setTimeout(()=>{delete view.dataset.scrolling;scrollIdle=0;schedule()},140);schedule()},{passive:true});
for(const event of ['wheel','touchstart','pointerdown','keydown'])view.addEventListener(event,()=>{readingIntent++;restore=null;tailHold=false},{passive:true});
function reflow(){
 clearErase();closeMargin();
 messageGap=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--message-gap'))||12;
 if(!count)return;const follow=!restore&&(tailHold&&nearTail()||tailTop()>0&&logicalTop()>=tailTop()-2),a=restore??captureAnchor(prefix,logicalTop());
 for(const id of nodes.keys())remove(id);
 pendingSizes.clear();measuredRows.clear();heights.fill(ESTIMATE);heights[0]+=EPIGRAPH;prefix=new HeightIndex(heights);if(follow){tailHold=true;place(tailTop());schedule()}else restoreAnchor(a);
}
window.addEventListener('resize',()=>{if(resizeFrame)return;resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;if(!count){schedule();return}if(view.clientWidth!==width){width=view.clientWidth;reflow()}else{place(tailHold?tailTop():logicalTop());schedule()}})});
$('first').onclick=()=>jump(0);$('last').onclick=()=>jump(count-1);
$('jump').onclick=()=>{const n=Number($('number').value);if(Number.isFinite(n))jump(Math.trunc(n)-1)};
$('number').addEventListener('keydown',e=>{if(e.key==='Enter')$('jump').click()});
function setMode(){document.body.dataset.reading=mode.value==='book'?'book':'normal';$('book-toggle').setAttribute('aria-pressed',String(mode.value==='book'));$('book-toggle').title=mode.value==='book'?'Выйти из книжного режима':'Книжный режим';$('book-toggle').setAttribute('aria-label',$('book-toggle').title);try{localStorage.setItem('starlight-reading-mode',mode.value)}catch{}reflow()}
mode.addEventListener('change',setMode);$('book-toggle').onclick=()=>{mode.value=mode.value==='book'?'story':'book';setMode()};
try{const saved=localStorage.getItem('starlight-reading-mode');if(['story','raw','book'].includes(saved))mode.value=saved}catch{}setMode();
function configureDisplay(){clearRegexNotice();const target=epoch;display.configure(working?.preset??null,!!working?.id&&!working?.assistant,working?.assistant?null:working?.character??null).then(ok=>{if(ok&&target===epoch){for(const row of cache.values())delete row.displayText;for(const [id,node] of nodes){const row=liveRow(id)||cache.get(id);if(row&&node.dataset.temporary!=='true')replaceRow(id,row)}schedule()}})}
document.addEventListener('starlight:display-rules',configureDisplay);
export function closeHistory(character=null){cancelHomeMotion();save();epoch++;worker?.terminate();worker=null;reset();working=null;initialAnchor=null;$('cancel').hidden=true;$('cancel').disabled=true;showStatus(character?'Новая история · '+character.name:'История закрыта. Исходный файл не изменён.',{quiet:true,ttl:null});document.dispatchEvent(new CustomEvent('starlight:closed',{detail:{character}}))}
$('cancel').onclick=()=>{
 if(closingToHome)return;
 // Closing Assistant invalidates the current reader and pending story requests
 // immediately; animation completion must never decide whether it exits.
 if(working?.assistant){closeHistory();return}
 if(document.body.dataset.reader!=='open'||document.body.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches||typeof view.animate!=='function'){closeHistory();return}
 // Fade only the existing reading surface, never animate its scroll geometry.
 closingToHome=true;$('cancel').disabled=true;const ticket=epoch;
 homeMotion?.cancel();const outgoing=view.animate([{opacity:1},{opacity:.08}],{duration:115,easing:'ease-in',fill:'forwards'});homeMotion=outgoing;
 outgoing.finished.then(()=>{
  if(homeMotion!==outgoing||ticket!==epoch)return;
  closeHistory();
  const incoming=view.animate([{opacity:.08},{opacity:1}],{duration:210,easing:'cubic-bezier(.18,.78,.28,1)'});
  homeMotion=incoming;incoming.onfinish=()=>{if(homeMotion===incoming)homeMotion=null};
 }).catch(()=>{if(homeMotion===outgoing){homeMotion=null;closingToHome=false;if(ticket===epoch)$('cancel').disabled=false}});
};
window.addEventListener('pagehide',save);
function diagnosticReport(){return {version:'0.4.0-dev.4',messages:count,viewport:{width:view.clientWidth,height:view.clientHeight},logicalHeight:prefix.at(count)||0,physicalHeight:canvas.offsetHeight,segmented:!!segment?.segmented,...metrics,heapBytes:performance.memory?.usedJSHeapSize??null,userAgent:navigator.userAgent}}
$('report').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(diagnosticReport(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='starlight-reader-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};

// Local diagnostic surface, read-only snapshot; no story text or file identity.
Object.defineProperty(window,'starlightReaderDiagnostics',{value:()=>diagnosticReport(),writable:false,configurable:false});

document.addEventListener('starlight:appearance',reflow);
