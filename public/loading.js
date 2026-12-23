// Delayed, operation-bound loader. No minimum duration and no synthetic progress.
const jobs=new Map();let serial=0,timer=0,shown=false;
const dialog=()=>document.getElementById('starlight-loading');
function paint(){
 const d=dialog();if(!d)return;
 const job=[...jobs.values()].at(-1);
 if(!job){clearTimeout(timer);timer=0;shown=false;delete d.dataset.sky;if(d.open)d.close();return}
 if(!shown)return;
 if(job.sky==='updater')d.dataset.sky='updater';else delete d.dataset.sky;
 d.querySelector('#loading-title').textContent=job.title;
 d.querySelector('#loading-detail').textContent=job.detail??'';
 const p=d.querySelector('#loading-progress');
 p.hidden=!(Number.isFinite(job.total)&&job.total>0);
 if(!p.hidden){p.max=job.total;p.value=Math.min(job.total,Math.max(0,job.done??0))}
 if(!d.open){try{d.showModal()}catch{shown=false}}
}
export function beginLoading(title='Initializing…',options={}){
 const id=++serial,j={title,...options};jobs.set(id,j);
 if(!timer&&!shown)timer=setTimeout(()=>{timer=0;shown=true;paint()},350);
 paint();
 let ended=false;
 return {update(patch){if(ended)return;Object.assign(j,patch);paint()},end(){if(ended)return;ended=true;jobs.delete(id);paint()}};
}
dialog()?.addEventListener('cancel',e=>e.preventDefault());

// Velvet: content-only, bounded reveal. No animated geometry, persistent layers,
// artificial waits or fades on each keystroke. Preserve the user's scroll on
// asynchronous repaint, including back-navigation to an initially empty panel.
const reveals=new WeakMap(),painted=new WeakSet();
export function settleContent(host,{from=.62,duration=180}={}){
 const old=reveals.get(host);if(old){old.cancel();reveals.delete(host)}
 if(!host.isConnected||host.closest('[data-panel-pending]')||host.closest('[hidden]')||host.closest('dialog:not([open])')||document.body.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches||typeof host.animate!=='function')return;
 // Avoid allocating an opacity layer for a very large editor or catalogue.
 const viewport=host.closest('#panel-content,.arcana-inner');
 if(host.offsetHeight>Math.max(1400,3*(viewport?.clientHeight||innerHeight)))return;
 const a=host.animate([{opacity:from},{opacity:1}],{duration,easing:'cubic-bezier(.18,.78,.28,1)'});
 reveals.set(host,a);a.onfinish=()=>{if(reveals.get(host)===a)reveals.delete(host)};
}
export function restorePanelPosition(scroller){
 if(!scroller||!Object.hasOwn(scroller.dataset,'velvetScroll'))return false;
 const target=Number(scroller.dataset.velvetScroll);
 if(Number.isFinite(target)&&target>=0&&target<=scroller.scrollHeight-scroller.clientHeight+2){scroller.scrollTop=target;delete scroller.dataset.velvetScroll}
 return true;
}
export function panelPaint(host,{reveal=false}={}){
 const scroller=host.closest('#panel-content'),top=scroller?.scrollTop??0,first=!painted.has(host);
 return ()=>{if(!host.isConnected)return;if(!restorePanelPosition(scroller)&&scroller&&top>0)scroller.scrollTop=top;if(first||reveal)settleContent(host);painted.add(host)};
}
