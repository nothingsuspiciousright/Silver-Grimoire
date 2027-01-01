// Volatile browser-side markers, no user text, IDs, URLs or storage writes.
// Export on demand, even if the local server fails to respond.
const events=[],allowed=new Set(['connection:flush','connection:persist','connection:render','connection:done','connection:error','connection:key-check','connection:key-done','connection:health','connection:health-done','generation:click','generation:preflight','generation:preflight-done','generation:dispatch','generation:headers','generation:first-delta','generation:saved','generation:error']);
export function stabilityMark(phase){
 if(!allowed.has(phase))return;
 events.push({phase,at:Date.now(),monotonicMs:Math.round(performance.now()),hidden:typeof document!=='undefined'&&document.hidden===true});
 if(events.length>96)events.shift();
}
export function browserStabilityReport(){return {schema:1,observedAt:Date.now(),events:events.slice(),pulse:localPulse?.report()??{enabled:false}}}
export async function collectStabilityReport(fetcher=fetch){
 const browser=browserStabilityReport();let server=null,status='unavailable';
 try{const r=await fetcher('/api/diagnostics/stability',{headers:{'X-Starlight-Import':'1'},cache:'no-store',signal:AbortSignal.timeout(4000)});if(r.ok){server=await r.json();status='ok'}else status='http-error'}catch{}
 return {browser,server,status};
}
export async function downloadStabilityReport(){
 const data=await collectStabilityReport(),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');
 a.href=url;a.download='starlight-stability.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// Explicit, tab-local experiment. No catch-up bursts, overlapping fetches,
// hidden-page activity, request bodies, or retry of story/provider requests.
export function createLocalPulse({fetcher=(...args)=>fetch(...args),visible=()=>!document.hidden,now=Date.now,schedule=setTimeout,cancel=clearTimeout,interval=10000,deadline=4000}={}){
 let enabled=false,paused=false,stale=false,timer=null,inflight=null;
 const stats={sent:0,ok:0,failed:0,cancelled:0,lastSentAt:null,lastOkAt:null,lastOutcome:null},failures=[];
 const eligible=()=>enabled&&!paused&&!stale&&visible();
 function clear(){if(timer!==null)cancel(timer);timer=null}
 function queue(delay){
  clear();if(!eligible()||inflight)return;
  timer=schedule(()=>{timer=null;void tick()},delay);
 }
 async function tick(){
  if(!eligible()||inflight)return;
  const controller=new AbortController();inflight=controller;
  stats.sent++;stats.lastSentAt=now();let outcome='unavailable';
  try{
   const r=await fetcher('/api/diagnostics/pulse',{headers:{'X-Starlight-Import':'1'},cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(deadline)])});
   outcome=r.status===204?'ok':r.status===409?'stale':'http-error';
  }catch{}
  finally{
   if(controller.signal.aborted)outcome='cancelled';
   stats.lastOutcome=outcome;
   if(outcome==='ok'){stats.ok++;stats.lastOkAt=now()}
   else if(outcome==='cancelled')stats.cancelled++;
   else{stats.failed++;if(outcome==='stale')stale=true;failures.push({sentAt:stats.lastSentAt,at:now(),outcome});if(failures.length>12)failures.shift()}
   inflight=null;queue(interval);
  }
 }
 function reconcile(){clear();if(!eligible()){inflight?.abort();return}queue(0)}
 return {
  setEnabled(value){value=!!value;if(enabled===value)return;enabled=value;stale=false;reconcile()},
  visibilityChanged:reconcile,
  setPaused(value){paused=!!value;reconcile()},
  report(){return {enabled,stale,...stats,failures:failures.slice()}}
 };
}
let localPulse=null;
const pulseKey='starlight-local-pulse-v1';
export function initLocalPulse(){
 if(localPulse)return;
 localPulse=createLocalPulse();
 document.addEventListener('visibilitychange',()=>localPulse.visibilityChanged());
 window.addEventListener('pagehide',()=>localPulse.setPaused(true));
 window.addEventListener('pageshow',()=>localPulse.setPaused(false));
 try{localPulse.setEnabled(sessionStorage.getItem(pulseKey)==='1')}catch{}
}
export function localPulseEnabled(){return localPulse?.report().enabled===true}
export function setLocalPulseEnabled(enabled){
 initLocalPulse();localPulse.setEnabled(enabled);
 try{sessionStorage.setItem(pulseKey,enabled?'1':'0')}catch{}
}
