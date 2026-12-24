// Local, derived search-index maintenance. Only revisions reported by native
// publications enter this queue; opening the application never crawls the
// existing library. Foreground requests may cancel any pending slice.
import {readFile,writeFile,rename,rm,stat,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {LIBRARY_BLOCK} from './astral-library-index.js';

const MAX_JOBS=256,MAX_MESSAGES=20000,MAX_BLOCKS=Math.ceil(MAX_MESSAGES/LIBRARY_BLOCK);
const validStory=s=>/^[a-f0-9]{32}$/.test(s?.id??'')&&Number.isSafeInteger(s.revision)&&s.revision>=0&&Number.isSafeInteger(s.messages)&&s.messages>=0&&s.messages<=MAX_MESSAGES;
function blockSet(values,messages){return new Set((Array.isArray(values)?values:[]).filter(i=>Number.isSafeInteger(i)&&i>=0&&i<Math.ceil(messages/LIBRARY_BLOCK)))}
export function createSceneIndexBackground(root,narrative,index,{canRun=()=>true,idleMs=1250,tickMs=350}={}){
 const dir=root&&join(root,'astral-library-index'),path=dir&&join(dir,'pending.json'),jobs=new Map();
 let timer=null,controller=null,running=null,paused=false,closed=false,loaded=false,dirty=false,serial=0;
 if(!dir||!index?.buildBlock||!narrative?.searchIndexStory)return {enqueue(){},pause(){},resume(){},close(){},waitForIdle:async()=>{},flushPending:async()=>{}};
 function permitted(){return !closed&&!paused&&canRun()}
 function schedule(delay=idleMs){
  if(closed||paused||timer||running||(!jobs.size&&!dirty))return;
  timer=setTimeout(()=>{timer=null;if(!permitted()){schedule();return}running=tick().finally(()=>{running=null;schedule(tickMs)})},delay);timer.unref?.();
 }
 function put(story,blocks,fromDisk=false){
  if(!validStory(story))return;
  const old=jobs.get(story.id);
  if(old&&old.story.revision>story.revision)return;
  const next=blockSet([...old?.blocks??[],...blocks??[]],story.messages);
  jobs.delete(story.id);
  if(!story.trashed&&next.size)jobs.set(story.id,{story:{id:story.id,revision:story.revision,messages:story.messages},blocks:next});
  while(jobs.size>MAX_JOBS)jobs.delete(jobs.keys().next().value);
  if(!fromDisk){dirty=true;serial++}
 }
 function enqueue(story,blocks){if(closed||!validStory(story))return;if(!jobs.has(story.id)&&!blocks?.length)return;put(story,blocks);schedule()}
 async function load(){
  try{
   if((await stat(path)).size>512*1024)return;
   const data=JSON.parse(await readFile(path,'utf8'));
   if(data.schema!==1||!Array.isArray(data.jobs))return;
   for(const j of data.jobs.slice(0,MAX_JOBS)){if(validStory(j?.story)&&Array.isArray(j.blocks)&&j.blocks.length<=MAX_BLOCKS){const old=jobs.get(j.story.id);if(old){for(const b of blockSet(j.blocks,old.story.messages))old.blocks.add(b)}else put(j.story,j.blocks,true)}}
  }catch{}finally{loaded=true}
 }
 const loading=load().finally(()=>schedule());
 async function persist(signal){
  if(!dirty)return;
  const version=serial;
  const body=JSON.stringify({schema:1,jobs:[...jobs.values()].map(j=>({story:j.story,blocks:[...j.blocks]}))});
  signal.throwIfAborted();await mkdir(dir,{recursive:true,mode:0o700});signal.throwIfAborted();
  const tmp=path+'.'+randomUUID()+'.tmp';
  try{await writeFile(tmp,body,{flag:'wx',mode:0o600});signal.throwIfAborted();await rename(tmp,path);if(serial===version)dirty=false}finally{await rm(tmp,{force:true})}
 }
 async function tick(){
  controller=new AbortController();const signal=controller.signal;
  try{
   if(!loaded)await loading;
   signal.throwIfAborted();
   // Checkpoint before reading original rows so a clean stop or restart can
   // resume the remaining targets. No raw text, names, or paths persist.
   await persist(signal);
   if(!permitted())return;
   const entry=jobs.values().next().value;if(!entry)return;
   const id=entry.story.id,block=entry.blocks.values().next().value;
   let latest;
   try{latest=await narrative.searchIndexStory(id)}catch{signal.throwIfAborted();if(jobs.get(id)===entry){jobs.delete(id);dirty=true;serial++}return}
   signal.throwIfAborted();
   if(!validStory(latest)||latest.trashed||block*LIBRARY_BLOCK>=latest.messages){
    if(jobs.get(id)===entry){entry.blocks.delete(block);if(!entry.blocks.size||latest?.trashed)jobs.delete(id);dirty=true;serial++}return;
   }
   // One bounded shard per tick. If a newer save happens during this work,
   // leave its replacement job alone; the next slice resolves the new head.
   try{await index.buildBlock(latest,block,signal)}catch{signal.throwIfAborted();/* a damaged/oversized shard stays exact-searchable */}
   signal.throwIfAborted();
   if(jobs.get(id)===entry){jobs.delete(id);entry.blocks.delete(block);if(entry.blocks.size)jobs.set(id,entry);dirty=true;serial++}
   await persist(signal);
  }catch{/* derived index is opportunistic; foreground cancellation is normal */}
  finally{controller=null}
 }
 function pause(){paused=true;if(timer){clearTimeout(timer);timer=null}controller?.abort()}
 function resume(){if(!closed){paused=false;schedule()}}
 function close(){closed=true;pause()}
 async function waitForIdle(){await running}
 // Graceful shutdown checkpoints metadata even before the very first idle
 // slice. No source reads and no new shard construction are done here.
 async function flushPending(){
  pause();await waitForIdle();await loading;
  try{for(let i=0;i<2&&dirty;i++)await persist(new AbortController().signal)}catch{/* derived queue is optional */}
 }
 return {enqueue,pause,resume,close,waitForIdle,flushPending};
}
