// Silver Constellations: narrow, revision-aware extension context.
// Trusted local modules only. Not a drop-in SillyTavern DOM runtime.
import {createExtensionRegistry} from './constellations-core.js';
import {eventSource,event_types,nexus_events} from './nexus.js';
let readStory=()=>null,readBusy=()=>false;
export function bindExtensionContext({currentStory,isBusy}){readStory=currentStory;readBusy=isBusy}
export function getContext(){
 const story=readStory();
 return Object.freeze({apiVersion:1,chatId:story?.id??null,characterId:story?.identity?.character??null,
  name1:null,name2:null,maxContext:story?.spectrum?.context??null,revision:story?.revision??null,
  messageCount:story?.messages??0,isBusy:readBusy(),eventSource,eventTypes:event_types,event_types,nexusEvents:nexus_events,
  getCurrentChatId:()=>readStory()?.id??null,
  // An explicit async read avoids retaining the full chat in the browser.
  async getChatSnapshot(){
   if(!story)return null;
   const res=await fetch('/api/stories/'+encodeURIComponent(story.id)+'/jsonl?revision='+encodeURIComponent(story.revision));
   if(!res.ok)throw Error('Chat snapshot unavailable');
   const reader=res.body?.getReader();if(!reader)throw Error('Chat snapshot body unavailable');
   const decoder=new TextDecoder(),chunks=[];let bytes=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>16*1024*1024)throw Error('Chat snapshot exceeds extension read limit');if(readStory()?.id!==story.id||readStory()?.revision!==story.revision)throw Error('Story changed');chunks.push(decoder.decode(value,{stream:true}))}chunks.push(decoder.decode())}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
   if(readStory()?.id!==story.id||readStory()?.revision!==story.revision)throw Error('Story changed');
   return Object.freeze({story:story.id,revision:story.revision,jsonl:chunks.join('')});
  }});
}
let storage=null;try{storage=globalThis.localStorage}catch{}
export const extensionRegistry=createExtensionRegistry({storage,bus:eventSource,context:getContext,onError:(id,phase)=>console.warn('[Silver Constellations]',id,phase)});
export const registerExtension=(manifest,activate)=>extensionRegistry.register(manifest,activate);
export const initializeExtensions=()=>extensionRegistry.initialize();
export const runGenerationInterceptors=(snapshot,contextSize,type,signal)=>extensionRegistry.runInterceptors(snapshot,contextSize,type,signal);
export function mountConstellations(parent){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
 const panel=el('section');panel.className='panel-card';
 panel.append(el('h3','✧ Silver Constellations'),el('p','Локальные доверенные модули · порядок загрузки · зависимости. Внешние скрипты не загружаются автоматически.'));
 const list=el('div');panel.append(list);parent.append(panel);
 function render(){
  list.replaceChildren();
  for(const item of extensionRegistry.list()){
   const row=el('div'),label=el('label',item.display_name+' · '+item.version),toggle=el('input');toggle.type='checkbox';toggle.checked=item.enabled;
   label.className='setting-toggle';label.append(toggle);row.append(label,el('p',item.description+' · '+(item.active?'Активен':item.error??'Отключён')+' · '+item.loading_order));
   toggle.onchange=async()=>{toggle.disabled=true;try{await extensionRegistry.setEnabled(item.id,toggle.checked)}catch{row.append(el('p','Не удалось сохранить настройку'));toggle.checked=item.enabled;toggle.disabled=false;return}if(panel.isConnected)render()};
   list.append(row);
  }
 }
 render();
}
