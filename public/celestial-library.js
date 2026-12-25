// Explicit attachment to the active story; no automatic upload or external search.
const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b};
const headers={'X-Starlight-Import':'1','Content-Type':'application/json'};
async function request(story,body){
 const r=await fetch('/api/celestial-library'+(body?'':'?story='+encodeURIComponent(story)),body?{method:'POST',headers,body:JSON.stringify({story,...body})}:{headers,cache:'no-store'});
 const v=await r.json();if(!r.ok)throw Error(v.error||'Библиотека недоступна');return v;
}
export function mountCelestialLibrary(parent,currentStory){
 const root=el('details'),summary=el('summary','✧ Celestial Library'),host=el('div'),status=el('p'),list=el('div'),query=el('input'),results=el('div');
 root.className='panel-card';status.className='panel-note';query.placeholder='Поиск по подключённым документам';query.maxLength=4000;
 const input=el('input');input.type='file';input.accept='.txt,.md,.markdown,text/plain,text/markdown';input.hidden=true;
 let story=null,revision=null,busy=false;
 const valid=()=>root.isConnected&&currentStory()?.id===story;
 async function load(){
  if(busy)return;story=currentStory()?.id;revision=null;list.replaceChildren();results.replaceChildren();
  if(!story||currentStory()?.assistant){status.textContent='Открой историю';return}
  const id=story;busy=true;try{const v=await request(id);if(!valid()||id!==story)return;paint(v);status.textContent='Документы хранятся локально. В запрос попадут только совпавшие фрагменты включённых документов, если останется бюджет.'}catch(e){status.textContent=e.message}finally{busy=false}
 }
 async function mutate(body){
  if(busy||!valid()||revision===null)return;
  const id=story;busy=true;try{const v=await request(id,{revision,...body});if(valid()&&id===story){paint(v);status.textContent='Сохранено'}}catch(e){status.textContent=e.message}finally{busy=false}
 }
 function paint(v){
  revision=v.revision;list.replaceChildren();for(const d of v.documents){const row=el('div'),label=el('label',d.title+' · '+Math.ceil(d.bytes/1024)+' КиБ'),check=el('input');row.className='backup-controls';check.type='checkbox';check.checked=d.enabled;check.setAttribute('aria-label','Использовать '+d.title);check.onchange=async()=>{const desired=check.checked;check.checked=d.enabled;await mutate({op:'enable',id:d.id,enabled:desired})};label.prepend(check);row.append(label,button('Удалить',()=>{if(window.confirm('Удалить локальную копию документа?'))void mutate({op:'delete',id:d.id})}));list.append(row)}
  if(!v.documents.length)list.append(el('p','Нет прикреплённых документов.'));
 }
 input.onchange=async()=>{const file=input.files?.[0],id=story;input.value='';if(!file||!valid()||busy)return;try{if(!/\.(txt|md|markdown)$/i.test(file.name)||file.size>128*1024)throw Error('TXT/Markdown до 128 КиБ');const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());if(valid()&&id===story)await mutate({op:'add',title:file.name.slice(0,160),text,enabled:false})}catch(e){status.textContent=e.message}};
 const search=button('Найти',async()=>{if(busy||!valid()||!query.value.trim())return;const id=story;busy=true;try{const v=await request(id,{op:'search',query:query.value});if(!valid()||story!==id)return;results.replaceChildren();for(const h of v.hits){const title=el('strong',h.title+' · '+h.start),p=el('pre',h.content);p.style.whiteSpace='pre-wrap';p.style.overflowWrap='anywhere';results.append(title,p)}if(!v.hits.length)results.append(el('p','Совпадений нет.'))}catch(e){status.textContent=e.message}finally{busy=false}});
 host.append(status,button('Прикрепить TXT / Markdown',()=>{if(valid()&&!busy&&revision!==null)input.click()}),input,button('Обновить',()=>void load()),list,query,search,results);root.append(summary,host);parent.append(root);root.ontoggle=()=>{if(root.open)void load()};
}
