// Volatile browser-side markers, no user text, IDs, URLs or storage writes.
// Export on demand, even if the local server fails to respond.
const events=[],allowed=new Set(['connection:flush','connection:persist','connection:render','connection:done','connection:error','connection:key-check','connection:key-done','connection:health','connection:health-done','generation:click','generation:preflight','generation:preflight-done','generation:dispatch','generation:headers','generation:first-delta','generation:saved','generation:error']);
export function stabilityMark(phase){
 if(!allowed.has(phase))return;
 events.push({phase,at:Date.now(),monotonicMs:Math.round(performance.now()),hidden:typeof document!=='undefined'&&document.hidden===true});
 if(events.length>96)events.shift();
}
export function browserStabilityReport(){return {schema:1,observedAt:Date.now(),events:events.slice()}}
export async function collectStabilityReport(fetcher=fetch){
 const browser=browserStabilityReport();let server=null,status='unavailable';
 try{const r=await fetcher('/api/diagnostics/stability',{headers:{'X-Starlight-Import':'1'},cache:'no-store',signal:AbortSignal.timeout(4000)});if(r.ok){server=await r.json();status='ok'}else status='http-error'}catch{}
 return {browser,server,status};
}
export async function downloadStabilityReport(){
 const data=await collectStabilityReport(),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');
 a.href=url;a.download='starlight-stability.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
