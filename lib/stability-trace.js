// Local, volatile flight recorder. Neither input, output, URLs, profile names,
// IDs from requests, nor credentials enter the report. No files/provider calls.
const maxEvents=96,maxActive=32,maxGaps=8;
const phases=new Set(['request','receipt','token-retirement','credentials','health-lookup','snapshot','compiler','prepare-request','audit','provider-receipt','provider-wait','provider-headers','first-delta','save','saved','finished','error']);
function kind(path){
 if(path==='/api/generate')return 'generation';
 if(path==='/api/credentials')return 'credentials';
 if(path==='/api/models/health')return 'model-health';
 if(path==='/api/models/sync')return 'model-catalog';
 if(path==='/api/spectrum/shared')return 'shared-preset';
 if(path.startsWith('/api/spectrum/'))return 'spectrum';
 if(path.startsWith('/api/stories'))return 'story';
 if(path.startsWith('/api/identity'))return 'identity';
 if(path.startsWith('/api/observatory'))return 'observatory';
 if(path.startsWith('/api/chronicle'))return 'chronicle';
 return 'other-api';
}
export function createStabilityTrace({wall=Date.now,mono=()=>performance.now(),cpu=()=>process.cpuUsage(),rss=()=>process.memoryUsage.rss(),schedule=setInterval,cancel=clearInterval,interval=1000,threshold=2500,tail=5000}={}){
 const active=new Map(),events=[],gaps=[];let serial=0,timer=null,last=null,until=0,omitted=0,pulses=0,lastPulseAt=null;
 const round=n=>Math.max(0,Math.round(n));
 const bounded=(a,e,n)=>{a.push(e);if(a.length>n)a.shift()};
 const clock=()=>({at:wall(),monotonic:mono(),cpu:cpu()});
 const snapshot=()=>[...active.values()].map(({id,operation,phase,started})=>({id,operation,phase,started}));
 function sample(){
  const next=clock(),prior=last;last=next;
  if(!prior)return;
  const elapsed=next.monotonic-prior.monotonic,wallElapsed=next.at-prior.at;
  if(elapsed>=threshold||wallElapsed>=threshold){
   bounded(gaps,{at:next.at,previousAt:prior.at,monotonicMs:round(elapsed),wallMs:round(wallElapsed),cpuMs:round((next.cpu.user+next.cpu.system-prior.cpu.user-prior.cpu.system)/1000),rssMiB:round(rss()/1048576),active:snapshot(),recent:events.slice(-12)},maxGaps);
  }
 }
 function stop(){if(timer!==null)cancel(timer);timer=null;last=null}
 function tick(){sample();if(!active.size&&mono()>=until)stop()}
 function start(){if(timer!==null){sample();return}last=clock();timer=schedule(tick,interval);timer?.unref?.()}
 function begin(path){
  if(typeof path!=='string'||!path.startsWith('/api/'))return {phase(){},finish(){}};
  if(active.size>=maxActive){omitted++;return {phase(){},finish(){}}}
  start();const id=++serial,entry={id,operation:kind(path),phase:'request',started:wall()};active.set(id,entry);
  const mark=p=>{sample();entry.phase=p;bounded(events,{id,operation:entry.operation,phase:p,at:wall()},maxEvents)};
  mark('request');
  return {phase(p){if(active.has(id)&&phases.has(p)&&entry.phase!==p)mark(p)},finish(){if(!active.has(id))return;mark('finished');active.delete(id);until=mono()+tail}};
 }
 function pulse(){pulses++;lastPulseAt=wall();if(timer!==null)sample()}
 function report(){if(timer!==null)sample();return {schema:1,observedAt:wall(),sampling:timer!==null,omitted,pulse:{received:pulses,lastAt:lastPulseAt},active:snapshot(),events:events.slice(),gaps:gaps.slice()}}
 return {begin,pulse,report,close:stop};
}
