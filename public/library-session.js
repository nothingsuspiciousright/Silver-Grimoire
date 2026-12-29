// Pin requests to the instance that served this document, never to the latest
// instance discovered in another tab. Only explicit reload changes the pin.
(()=>{
 const instance=document.querySelector('meta[name="starlight-instance"]')?.content;
 const original=window.fetch.bind(window);
 let notified=false;
 function stale(){
  if(notified)return;notified=true;
  const show=()=>{
   const notice=document.createElement('div');notice.className='library-session-notice';notice.setAttribute('role','alert');
   const message=document.createElement('span');message.textContent='Starlight перезапущена или библиотека изменена. Скопируй несохранённый черновик перед обновлением.';
   const button=document.createElement('button');button.type='button';button.textContent='Обновить';button.onclick=()=>location.reload();
   notice.append(message,button);document.body.append(notice);
  };
  if(document.body)show();else document.addEventListener('DOMContentLoaded',show,{once:true});
 }
 // Local-only performance metadata; never capture URLs, story IDs, keys,
 // text, stack traces or provider bodies. Report only uncommon stalls and
 // explicit model-catalog phases. Background/suspended tabs are not stalls.
 let lastVisible=performance.now(),lastReport=-Infinity;
 const report=(kind,ms,outcome,phase)=>{
  if(!Number.isFinite(ms)||ms<0)return;
  const gap=kind==='browser-gap'||kind==='browser-long-task';
  if(gap&&(document.visibilityState!=='visible'||performance.now()-lastReport<1200))return;
  if(gap)lastReport=performance.now();
  try{void original('/api/runtime-watch',{method:'POST',headers:{'Content-Type':'application/json','X-Starlight-Import':'1','X-Starlight-Instance':instance??'unavailable'},body:JSON.stringify({kind,ms:Math.round(ms),...(outcome?{outcome}:{}),...(phase?{phase}:{})}),signal:AbortSignal.timeout(3000)}).catch(()=>{})}catch{}
 };
 globalThis.starlightRuntimeWatch=report;
 document.addEventListener('visibilitychange',()=>{lastVisible=performance.now()});
 setInterval(()=>{const t=performance.now(),gap=t-lastVisible-1000;lastVisible=t;if(document.visibilityState==='visible'&&gap>1500)report('browser-gap',gap)},1000);
 try{
  if(typeof PerformanceObserver==='function'&&PerformanceObserver.supportedEntryTypes?.includes('longtask')){
   const watcher=new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.duration>=500)report('browser-long-task',e.duration)});
   watcher.observe({type:'longtask',buffered:false});
  }
 }catch{}
 window.fetch=async(input,init)=>{
  const url=new URL(input instanceof Request?input.url:input,location.href);
  if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return original(input,init);
  const headers=new Headers(init?.headers??(input instanceof Request?input.headers:undefined));
  headers.set('X-Starlight-Instance',instance??'unavailable');
  const response=await original(input,{...init,headers});
  if(response.status===409){try{if((await response.clone().json()).code==='STALE_LIBRARY_SESSION')stale()}catch{}}
  return response;
 };
})();
// A restored snapshot may contain browser-local settings. Apply them before
// any module reads localStorage; acknowledge only after saved checkpoints commit.
(()=>{
 if(document.querySelector('meta[name="starbridge-pending"]')?.content!=='1')return;
 const instance=document.querySelector('meta[name="starlight-instance"]')?.content;
 const report=()=>{const show=()=>{const n=document.createElement('div');n.className='library-session-notice';n.setAttribute('role','alert');n.textContent='Данные Звёздочки перенесены, но настройки браузера не восстановлены полностью. Освободи место и обнови страницу; снимок сохранён.';document.body.append(n)};if(document.body)show();else document.addEventListener('DOMContentLoaded',show,{once:true})};
 const appKey=k=>/^starlight[-_]/.test(k),current=()=>{const out=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(appKey(k))out.push([k,localStorage.getItem(k)])}return out};
 let value,before;
 try{
  // Only on the first load after migration, not on ordinary startup.
  const xhr=new XMLHttpRequest();xhr.open('GET','/api/starbridge/pending',false);xhr.setRequestHeader('X-Starlight-Import','1');xhr.setRequestHeader('X-Starlight-Instance',instance);xhr.send();if(xhr.status!==200)throw Error('Pending snapshot unavailable');value=JSON.parse(xhr.responseText);if(!value)return;
  before=current();const replace=entries=>{for(const [k] of current())localStorage.removeItem(k);for(const [k,v] of entries)localStorage.setItem(k,v)};
  try{replace(value.local)}catch(e){replace(before);throw e}
  if(value.story)sessionStorage.setItem('starbridge-open-story',value.story);
 }catch{report();return}
 void (async()=>{let db;try{
  db=await new Promise((resolve,reject)=>{const q=indexedDB.open('starlight-settings-checkpoints',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('checkpoints'))q.result.createObjectStore('checkpoints')};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('Checkpoint store blocked'))});
  await new Promise((resolve,reject)=>{const t=db.transaction('checkpoints','readwrite'),store=t.objectStore('checkpoints');store.clear();for(const [k,v] of value.checkpoints)store.put(v,k);t.oncomplete=resolve;t.onabort=()=>reject(t.error);t.onerror=()=>reject(t.error)});
  const r=await fetch('/api/starbridge/ack',{method:'POST',headers:{'X-Starlight-Import':'1','Content-Type':'application/json'},body:JSON.stringify({id:value.id})});if(!r.ok)throw Error('Acknowledgement unavailable');
 }catch{report()}finally{db?.close()}})();
})();
