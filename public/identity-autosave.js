// Serial, debounced identity writes. The server revision is supplied by the
// caller and advanced only after acknowledgement. Never discard a failed edit.
const pending=new Set();
export function hasPendingIdentityEdits(){return pending.size>0}
export async function flushIdentityEdits(){while(pending.size)await Promise.all([...pending].map(editor=>editor.flush()))}
// A one-shot write (such as a preset selection) must finish before closing
// the panel or generating. Propagate its failure to anyone already waiting.
export function trackIdentityWrite(task){
 const entry={flush:()=>task},release=()=>pending.delete(entry);
 pending.add(entry);task.then(release,release);
 return task;
}
export function createIdentityAutosave({snapshot,write,onState=()=>{},delay=650,initial=null,schedule=setTimeout,cancel=clearTimeout}){
 let version=0,committed=0,last=initial,timer=null,running=null;
 const holds=new Set();
 const dirty=()=>version!==committed||holds.size>0;
 const update=()=>{if(dirty())pending.add(editor);else pending.delete(editor)};
 function stop(){if(timer!==null){cancel(timer);timer=null}}
 function changed(){version++;update();onState('pending');stop();timer=schedule(()=>{timer=null;void flush().catch(()=>{})},delay)}
 function hold(task){holds.add(task);update();onState('pending');const release=()=>{holds.delete(task);update()};task.then(release,release)}
 function flush(){
  stop();if(running)return running;
  if(!dirty())return Promise.resolve();
  running=Promise.resolve().then(async()=>{
   while(dirty()){
    if(holds.size)await Promise.allSettled([...holds]);
    if(version===committed)continue;
    const target=version,value=JSON.stringify(snapshot());
    if(value!==last){onState('saving');await write(JSON.parse(value));last=value}
    committed=target;update();
   }
   onState('saved');
  }).catch(error=>{onState('error',error);throw error}).finally(()=>{running=null;update()});
  return running;
 }
 const editor={changed,hold,flush,get dirty(){return dirty()}};return editor;
}
if(typeof window!=='undefined'){
 window.addEventListener('beforeunload',e=>{if(hasPendingIdentityEdits()){e.preventDefault();e.returnValue=''}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')void flushIdentityEdits().catch(()=>{})});
}

 // A chat-scoped selection uses the latest revision of that same chat.
 // Never apply a pending selection to another chat or overwrite unrelated links.
 export function createChatLoreAutosave({story,readStory,bindStory,selection,onState,schedule,cancel}){
  return createIdentityAutosave({snapshot:()=>({lorebooks:[...new Set(selection())]}),initial:JSON.stringify({lorebooks:[...new Set(story.identity?.lorebooks??[])]}),delay:150,schedule,cancel,onState,write:async({lorebooks})=>{
   const current=readStory();
   if(!current||current.id!==story.id||current.assistant)throw Error('Открой исходную историю, чтобы сохранить лорбуки.');
   await bindStory(current,{...current.identity,lorebooks});
  }});
 }

 // Binding a persona is a chat revision, not an edit of the persona record.
 // Use the current revision on every queued change; never carry old lore/media
 // or the old lock flag across an intervening save.
 export function createPersonaBindingAutosave({story,personaId,readStory,bindStory,selection,onState,schedule,cancel}){
  return createIdentityAutosave({snapshot:selection,initial:JSON.stringify(selection()),delay:150,schedule,cancel,onState,write:async fields=>{
   const current=readStory();
   if(!current||current.id!==story.id||current.assistant)throw Error('Открой исходную историю, чтобы сохранить персону.');
   const b=current.identity??{};
   if(b.locked&&b.persona!==personaId)throw Error('Другая персона закреплена.');
   if(b.locked&&fields.locked&&(b.persona!==fields.persona||b.facet!==fields.facet))throw Error('Сними Persona Lock перед сменой персоны.');
   await bindStory(current,{...b,...fields,unlock:!!b.locked&&!fields.locked},{rememberPersona:true});
  }});
 }
