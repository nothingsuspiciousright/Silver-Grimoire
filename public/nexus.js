// Silver Nexus: Starlight lifecycle adapter around the original SillyTavern event bus.
import {eventSource,event_types} from './silly-events.js';
export {eventSource,event_types};

// These names are deliberately separate from upstream hooks whose argument
// contracts permit prompt mutation or use SillyTavern-specific chat objects.
export const nexus_events=Object.freeze({
 PROMPT_PREPARED:'starlight:prompt-prepared',
 GENERATION_COMMITTED:'starlight:generation-committed',
 GENERATION_SETTLED:'starlight:generation-settled',
 REVISION_COMMITTED:'starlight:revision-committed',
 REVISION_ADOPTED:'starlight:revision-adopted',
 HISTORY_CHANGED:'starlight:history-changed',
 MEMORY_CHANGED:'starlight:memory-changed',
 STORY_VIEW_CHANGED:'starlight:story-view-changed',
 STORY_IDLE:'starlight:story-idle',
 SETTINGS_CHANGED:'starlight:settings-changed',
 RECOVERY_CHANGED:'starlight:recovery-changed',
});

// Each generation owns its lifecycle; no global "current run" mutable state.
// Events are awaited in order, as in the upstream StreamingProcessor.
export function createGenerationLifecycle({story,revision,mode,model,stream,swipe},bus=eventSource){
 const base=Object.freeze({story,revision,mode,model,stream:stream!==false,swipe:swipe===true});
 let started=false,committed=false,settled=false;
 return {
  async start(){
   if(started||settled)return;
   started=true;
   await bus.emit(event_types.GENERATION_STARTED,mode,base,false);
  },
  async prepared(metadata){
   if(!started||settled)return;
   await bus.emit(nexus_events.PROMPT_PREPARED,Object.freeze({...base,...metadata}));
  },
  async token(text){
   if(!started||settled||!base.stream)return;
   await bus.emit(event_types.STREAM_TOKEN_RECEIVED,text);
  },
  async commit(saved){
   if(!started||settled||committed)return;
   committed=true;
   await bus.emit(nexus_events.GENERATION_COMMITTED,Object.freeze({...base,savedRevision:saved.revision,model:saved.model??base.model}));
  },
  async finish({stopped=false,adopted=false,savedRevision=null,messageCount=null}={}){
   if(!started||settled)return;
   settled=true;
   const outcome=committed?'committed':stopped?'stopped':'failed';
   const detail=Object.freeze({...base,outcome,adopted:adopted===true,savedRevision});
   if(stopped&&!committed)await bus.emit(event_types.GENERATION_STOPPED);
   // Upstream GENERATION_ENDED reports completion of the generation UI.
   await bus.emit(event_types.GENERATION_ENDED,messageCount);
   await bus.emit(nexus_events.GENERATION_SETTLED,detail);
  },
 };
}

// Browser notifications of authoritative server acknowledgements, not a
// persistent server event log. Only compact metadata crosses this boundary.
const knownOperations=new Set(['create','clone','branch','generated','recover-partial','append','edit','select','alternate','delete','rename-user-history','regex-reapply-recent','undo','redo','memory','variables','spectrum','identity','rename','story-favorite','story-trash','story-restore','script','materialize']);
const historyOps=new Set(['generated','recover-partial','append','edit','select','alternate','delete','rename-user-history','regex-reapply-recent','undo','redo','script','materialize']);
const memoryOps=new Set([...historyOps,'memory','identity']);
const settingOps=new Set(['variables','spectrum','identity','memory','undo','redo','script']);
const validRevision=v=>Number.isSafeInteger(v)&&v>=0;
export function revisionNotice(before,after,operation={}){
 if(!after||typeof after.id!=='string'||!validRevision(after.revision))return null;
 const op=operation.op;if(!knownOperations.has(op))return null;
 const created=['create','clone','branch'].includes(op);
 if(!created&&(!before||before.id!==after.id||!validRevision(before.revision)||after.revision<=before.revision))return null;
 if(created&&before?.id===after.id)return null;
 const mode=['opening','send','reply','regenerate','continue'].includes(operation.mode)?operation.mode:null;
 const index=Array.isArray(before?.rowIds)&&typeof operation.message==='string'?before.rowIds.indexOf(operation.message):-1;
 const oldCount=Number.isSafeInteger(before?.messages)?before.messages:null;
 const count=Number.isSafeInteger(after.messages)?after.messages:null;
 return Object.freeze({story:after.id,revision:after.revision,previousRevision:created?null:before.revision,operation:op,mode,
  messageIndex:index>=0?index:null,previousCount:oldCount,messageCount:count,
  role:['user','assistant'].includes(operation.role)?operation.role:null,
  parentStory:created&&before?.id?before.id:null,
  historyChanged:created||historyOps.has(op),memoryMayChange:created||memoryOps.has(op),settingsMayChange:settingOps.has(op)});
}
export function createRevisionPublisher(bus=eventSource){
 let tail=Promise.resolve();const seen=new Map();
 function enqueue(events){const next=tail.then(async()=>{for(const [name,...args] of events){try{await bus.emit(name,...args)}catch{/* notification failure must not change commit outcome */}}});tail=next.catch(()=>{});return tail}
 function committed(before,after,operation){
  const d=revisionNotice(before,after,operation);if(!d)return Promise.resolve(false);
  if((seen.get(d.story)??-1)>=d.revision)return Promise.resolve(false);
  seen.delete(d.story);seen.set(d.story,d.revision);while(seen.size>128)seen.delete(seen.keys().next().value);
  const events=[[nexus_events.REVISION_COMMITTED,d]];
  const emit=(type,index)=>{if(Number.isSafeInteger(index)&&index>=0)events.push([type,index,d])};
  if(['create','clone','branch'].includes(d.operation))events.push([event_types.CHAT_CREATED,d.story,d]);
  if(d.operation==='rename')events.push([event_types.CHAT_RENAMED,d.story,d]);
  if(d.operation==='story-trash')events.push([event_types.CHAT_DELETED,d.story,d]);
  if(d.operation==='append')emit(d.role==='user'?event_types.MESSAGE_SENT:event_types.MESSAGE_RECEIVED,d.previousCount);
  if(d.operation==='edit'){emit(event_types.MESSAGE_EDITED,d.messageIndex);emit(event_types.MESSAGE_UPDATED,d.messageIndex)}
  if(d.operation==='select'||d.operation==='alternate')emit(event_types.MESSAGE_SWIPED,d.messageIndex);
  if(d.operation==='delete')emit(event_types.MESSAGE_DELETED,d.messageIndex);
  if(['generated','recover-partial'].includes(d.operation)&&d.previousCount!==null){
   if(d.mode==='send'){emit(event_types.MESSAGE_SENT,d.previousCount);emit(event_types.MESSAGE_RECEIVED,d.previousCount+1)}
   else if(d.mode==='reply'||d.mode==='opening')emit(event_types.MESSAGE_RECEIVED,d.previousCount);
   else if(d.mode==='regenerate'||d.mode==='continue'){emit(event_types.MESSAGE_SWIPED,d.previousCount-1);emit(event_types.MESSAGE_UPDATED,d.previousCount-1)}
  }
  if(d.historyChanged)events.push([nexus_events.HISTORY_CHANGED,d]);
  if(d.memoryMayChange)events.push([nexus_events.MEMORY_CHANGED,d]);
  if(d.settingsMayChange)events.push([nexus_events.SETTINGS_CHANGED,d]);
  if(d.operation==='recover-partial')events.push([nexus_events.RECOVERY_CHANGED,d]);
  return enqueue(events).then(()=>true);
 }
 function adopted(story,previousRevision=null){if(!story||!validRevision(story.revision))return Promise.resolve();return enqueue([[nexus_events.REVISION_ADOPTED,Object.freeze({story:story.id,revision:story.revision,previousRevision,messageCount:story.messages??null})]])}
 function view(story){return enqueue([[nexus_events.STORY_VIEW_CHANGED,story?Object.freeze({story:story.id,revision:story.revision,messageCount:story.messages??null}):null]])}
 function idle(story){return enqueue([[nexus_events.STORY_IDLE,story?Object.freeze({story:story.id,revision:story.revision}):null]])}
 return Object.freeze({committed,adopted,view,idle,drain:()=>tail});
}
export const revisionEvents=createRevisionPublisher();
