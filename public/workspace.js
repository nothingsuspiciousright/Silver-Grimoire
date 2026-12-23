// Native workspace preferences. Presentation only; no library or provider mutations.
const KEY='starlight-workspace-v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{return {}}};
const raw=read();let state={incognito:raw.incognito===true,chat:raw.chat===true,orders:raw.orders&&typeof raw.orders==='object'&&!Array.isArray(raw.orders)?raw.orders:{}};
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n};
const button=(t,fn)=>{const b=el('button','',t);b.type='button';b.onclick=fn;return b};

const eye='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const eyeOff='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10 5.2a10 10 0 0 1 2-.2c6.5 0 10 7 10 7a16 16 0 0 1-3 3.8M6 7C3.5 9 2 12 2 12s3.5 7 10 7a11 11 0 0 0 4-.8M9.8 9.8a3.1 3.1 0 0 0 4.4 4.4"/></svg>';
function updateEyes(){for(const b of document.querySelectorAll('.incognito-toggle')){b.innerHTML=state.incognito?eyeOff:eye;b.setAttribute('aria-pressed',String(state.incognito));b.title=state.incognito?'Выключить Incognito':'Включить Incognito';b.setAttribute('aria-label',b.title)}for(const b of document.querySelectorAll('[data-incognito-option]'))b.checked=state[b.dataset.incognitoOption]}
function applyPrivacy(){document.body.dataset.incognito=state.incognito?'on':'off';document.body.dataset.incognitoChat=state.chat?'on':'off';updateEyes()}
function save(){let ok=true;try{localStorage.setItem(KEY,JSON.stringify(state))}catch{ok=false}applyPrivacy();return ok}
export function makeIncognitoButton(){const b=button('',()=>{state.incognito=!state.incognito;save()});b.className='incognito-toggle icon-button';b.innerHTML=state.incognito?eyeOff:eye;b.setAttribute('aria-pressed',String(state.incognito));b.title=state.incognito?'Выключить Incognito':'Включить Incognito';b.setAttribute('aria-label',b.title);return b}

// Native long-press reorder: normal taps/scrolls remain normal, no permanent editor.
const bindings=new WeakMap();let editing=null,gesture=null,suppressUntil=0;
const keyOf=n=>n.dataset.sectionKey||n.dataset.shortcut||n.dataset.panel;
const groupOf=n=>n.dataset.shortcutGroup||'';
const children=b=>[...b.parent.children].filter(n=>n.matches(b.selector)&&keyOf(n));
function scoped(b,group){return children(b).filter(n=>groupOf(n)===group)}
function orderKey(b,group){return b.name+(group?':'+group:'')}
function applyOrder(b){const groups=new Set(children(b).map(groupOf));for(const group of groups){const nodes=scoped(b,group),saved=state.orders[orderKey(b,group)];if(!Array.isArray(saved))continue;const rank=new Map(saved.filter(x=>typeof x==='string').map((id,i)=>[id,i]));const sorted=[...nodes].sort((a,c)=>(rank.get(keyOf(a))??999)-(rank.get(keyOf(c))??999));if(sorted.every((n,i)=>n===nodes[i]))continue;const slots=nodes.map(n=>{const marker=document.createComment('shortcut');n.before(marker);return marker});sorted.forEach((n,i)=>slots[i].replaceWith(n))}}
function persistOrder(b,group){state.orders={...state.orders,[orderKey(b,group)]:scoped(b,group).map(keyOf)};const ok=save();if(editing?.b===b)editing.note.textContent=ok?'Перетаскивай · Готово':'Порядок действует до перезагрузки'}
function clearGesture(){if(!gesture)return;clearTimeout(gesture.timer);gesture.item.classList.remove('panel-dragging');gesture.target?.classList.remove('panel-drop-before','panel-drop-after');try{if(gesture.b.parent.hasPointerCapture(gesture.id))gesture.b.parent.releasePointerCapture(gesture.id)}catch{}gesture=null}
export function finishPanelReorder(){clearGesture();if(!editing)return;const {b,toolbar}=editing;b.parent.classList.remove('panel-reordering');toolbar.remove();editing=null;suppressUntil=performance.now()+450}
function startMode(b){if(editing?.b===b)return;finishPanelReorder();const toolbar=el('div','panel-reorder-toolbar'),note=el('span','','Перетаскивай · Готово'),done=button('Готово',finishPanelReorder),reset=button('↺',()=>{clearGesture();const next={...state.orders};for(const k of Object.keys(next))if(k===b.name||k.startsWith(b.name+':'))delete next[k];state.orders=next;for(const [group,ids] of b.defaults){const nodes=scoped(b,group),rank=new Map(ids.map((id,i)=>[id,i]));const slots=nodes.map(n=>{const m=document.createComment('shortcut');n.before(m);return m});nodes.sort((a,c)=>(rank.get(keyOf(a))??999)-(rank.get(keyOf(c))??999)).forEach((n,i)=>slots[i].replaceWith(n))}save()});reset.title='Исходный порядок';reset.setAttribute('aria-label',reset.title);toolbar.append(note,reset,done);b.parent.classList.add('panel-reordering');b.parent.insertBefore(toolbar,children(b)[0]??null);editing={b,toolbar,note}}
function findTarget(g,x,y){const item=document.elementFromPoint(x,y)?.closest(g.b.selector);if(!item||item.parentElement!==g.b.parent||item===g.item||groupOf(item)!==groupOf(g.item))return null;const r=item.getBoundingClientRect(),horizontal=g.b.name==='horizon'||g.b.name==='atlas'&&Math.abs(y-(r.top+r.height/2))<r.height*.34;return {item,after:horizontal?x>r.left+r.width/2:y>r.top+r.height/2}}
function updateTarget(g,x,y){const next=findTarget(g,x,y);g.target?.classList.remove('panel-drop-before','panel-drop-after');g.target=next?.item??null;g.after=next?.after??false;if(g.target)g.target.classList.add(g.after?'panel-drop-after':'panel-drop-before')}
function arm(b,item,e){clearGesture();if(editing&&editing.b!==b)finishPanelReorder();const g={b,item,id:e.pointerId,x:e.clientX,y:e.clientY,target:null,after:false,drag:false,timer:0};gesture=g;
 if(editing?.b===b){g.drag=true;item.classList.add('panel-dragging');try{b.parent.setPointerCapture(g.id)}catch{}e.preventDefault();return}
 g.timer=setTimeout(()=>{if(gesture!==g||!item.isConnected)return;gesture=null;startMode(b);gesture=g;g.drag=true;item.classList.add('panel-dragging');try{b.parent.setPointerCapture(g.id)}catch{}suppressUntil=performance.now()+650},800)
}
document.addEventListener('pointermove',e=>{const g=gesture;if(!g||g.id!==e.pointerId)return;if(!g.drag){if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>9)clearGesture();return}updateTarget(g,e.clientX,e.clientY);if(e.cancelable)e.preventDefault()},{capture:true,passive:false});
document.addEventListener('pointerup',e=>{const g=gesture;if(!g||g.id!==e.pointerId)return;if(g.drag){updateTarget(g,e.clientX,e.clientY);const target=g.target,after=g.after,b=g.b,item=g.item;clearGesture();if(target){target[after?'after':'before'](item);persistOrder(b,groupOf(item))}suppressUntil=performance.now()+450;if(e.cancelable)e.preventDefault()}else clearGesture()},true);
document.addEventListener('pointercancel',e=>{if(gesture?.id===e.pointerId){if(gesture.drag)suppressUntil=performance.now()+450;clearGesture()}},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishPanelReorder()});
window.addEventListener('blur',()=>finishPanelReorder());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&editing){e.preventDefault();e.stopImmediatePropagation();finishPanelReorder()}},true);
export function bindPanelReorder(parent,name,selector){if(!parent)return;let b=bindings.get(parent);if(b){applyOrder(b);return}b={parent,name,selector,defaults:new Map()};bindings.set(parent,b);for(const n of children(b)){const group=groupOf(n);if(!b.defaults.has(group))b.defaults.set(group,[]);b.defaults.get(group).push(keyOf(n));n.draggable=false}applyOrder(b);
 parent.addEventListener('pointerdown',e=>{const item=e.target.closest(selector);if(item?.parentElement!==parent||!e.isPrimary||e.button!==0)return;arm(b,item,e)});
 parent.addEventListener('contextmenu',e=>{if(e.target.closest(selector)?.parentElement===parent)e.preventDefault()});
 parent.addEventListener('click',e=>{const item=e.target.closest(selector);if(item?.parentElement===parent&&(editing?.b===b||performance.now()<suppressUntil)){e.preventDefault();e.stopImmediatePropagation()}},true);
 parent.addEventListener('keydown',e=>{const item=e.target.closest(selector);if(item?.parentElement!==parent)return;if(e.altKey&&e.key==='Enter'){e.preventDefault();startMode(b);return}if(editing?.b!==b||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const nodes=scoped(b,groupOf(item)),i=nodes.indexOf(item),d=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1,target=nodes[i+d];if(target){target[d<0?'before':'after'](item);persistOrder(b,groupOf(item));item.focus()}})
}
export function initWorkspace(){applyPrivacy();bindPanelReorder(document.querySelector('.horizon-nav'),'horizon','button[data-panel]');bindPanelReorder(document.querySelector('#orbit-menu .arcana-inner'),'orbit','button[data-panel]');bindPanelReorder(document.getElementById('desktop-nav'),'desktop','button[data-shortcut]')}
export function mountWorkspace(parent){
 const root=el('section','workspace-privacy-compact'),row=el('div','workspace-privacy-row'),label=el('label','workspace-incognito-label','Incognito'),i=el('input');
 i.type='checkbox';i.dataset.incognitoOption='incognito';i.checked=state.incognito;i.setAttribute('aria-label','Включить Incognito');
 // Keep the previously saved chat-masking preference; this is a UI simplification, not a privacy-scope migration.
 i.onchange=()=>{state.incognito=i.checked;save()};label.append(i);row.append(label);root.append(row);parent.append(root);
}
