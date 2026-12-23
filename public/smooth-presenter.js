// Browser-global presentation only. Provider frames, save ACK and cancellation
// must never wait for animation. No synthetic completion and no text rewriting.
const KEY='starlight-smooth-streaming-v1';
export function smoothStreamingEnabled(){try{return localStorage.getItem(KEY)!=='off'}catch{return true}}
export function setSmoothStreaming(enabled){try{localStorage.setItem(KEY,enabled?'on':'off');return true}catch{return false}}
const POETIC_KEY='starlight-poetic-streaming-v1';
export function poeticStreamingEnabled(){try{return localStorage.getItem(POETIC_KEY)==='on'}catch{return false}}
export function setPoeticStreaming(enabled){try{localStorage.setItem(POETIC_KEY,enabled?'on':'off');return true}catch{return false}}
// Transport still streams, regardless of whether the reader shows its deltas.
export function presentProviderStream(stream,poetic=poeticStreamingEnabled()){return stream!==false&&!poetic}
export function createSmoothPresenter({paint,frameMs=1000/30,maxLagMs=660,now=()=>performance.now(),schedule=fn=>setTimeout(fn,frameMs),cancel=clearTimeout}={}){
 let target='',shown=0,deadline=0,timer=null,disposed=false;
 function tick(){
  timer=null;if(disposed||shown>=target.length)return;
  const frames=Math.max(1,Math.ceil((deadline-now())/frameMs));
  let end=Math.min(target.length,shown+Math.max(1,Math.ceil((target.length-shown)/frames)));
  if(end<target.length&&/[\uD800-\uDBFF]/.test(target[end-1])&&/[\uDC00-\uDFFF]/.test(target[end]))end++;
  shown=end;paint(target.slice(0,shown));if(shown<target.length)timer=schedule(tick);
 }
 return {
  offer(text){if(disposed||typeof text!=='string'||text===target)return;if(!text.startsWith(target)){if(timer!==null)cancel(timer);timer=null;shown=0}const idle=shown>=target.length;target=text;if(idle||timer===null){deadline=now()+maxLagMs;tick()}},
  flush(){if(disposed)return;if(timer!==null)cancel(timer);timer=null;shown=target.length;paint(target)},
  dispose(){if(timer!==null)cancel(timer);timer=null;disposed=true}
 };
}
