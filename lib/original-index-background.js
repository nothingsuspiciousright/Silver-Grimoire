// One low-priority live-story snapshot, no library crawl. The server pauses
// the separate worker before foreground HTTP activity; completed vector
// batches survive cancellation, while raw source rows remain ephemeral.
import {isolatedTask} from './isolated-runtime.js';
const MAX_BYTES=24*1024*1024;
export function createOriginalIndexBackground({canRun=()=>true,idleMs=1800,tickMs=600,retryMs=30000,run=(data,signal)=>isolatedTask('original-index',data,{component:'original-index',timeout:12000,signal})}={}){
 let job=null,timer=null,controller=null,running=null,paused=false,closed=false;
 function permitted(){return !closed&&!paused&&canRun()}
 function schedule(delay=idleMs){
  if(closed||paused||timer||running||!job)return;
  timer=setTimeout(()=>{timer=null;if(!permitted()){schedule();return}const item=job;controller=new AbortController();const signal=controller.signal;let next=tickMs;
   running=Promise.resolve().then(()=>run(item.data,signal)).then(result=>{
    if(signal.aborted||job!==item)return;
    if(result?.state==='complete'||result?.state==='unavailable'||result?.indexed>=result?.rows)job=null;
    else if(!result||!Number.isFinite(result.added)||result.added===0&&result.indexed===item.lastIndexed)next=retryMs;
    if(result&&Number.isFinite(result.indexed))item.lastIndexed=result.indexed;
   }).catch(()=>{if(!signal.aborted)next=retryMs}).finally(()=>{controller=null;running=null;schedule(next)});
  },delay);timer.unref?.();
 }
 function enqueue(data,bytes){
  if(closed||!data||!(/^[a-f0-9]{32}$/u.test(data.semanticStory??''))||!Number.isFinite(bytes)||bytes<0||bytes>MAX_BYTES)return false;
  if(job?.data.semanticStory===data.semanticStory&&job.data.revision===data.revision)return true;
  job={data,lastIndexed:-1};controller?.abort();if(timer){clearTimeout(timer);timer=null}schedule();return true;
 }
 function pause(){paused=true;if(timer){clearTimeout(timer);timer=null}controller?.abort()}
 function resume(){if(!closed){paused=false;schedule()}}
 function clear(){job=null;if(timer){clearTimeout(timer);timer=null}controller?.abort()}
 function clearOther(story){if(job&&job.data.semanticStory!==story)clear()}
 function close(){closed=true;clear();pause()}
 async function waitForIdle(){await running}
 return {enqueue,pause,resume,clear,clearOther,close,waitForIdle};
}
