// One top-of-reader status with an independently timed copy overlay. A
// completed operation can clear only its own message, never a newer one.
export function createStatusBanner(node,{schedule=setTimeout,cancel=clearTimeout}={}){
 const empty=()=>({text:'',quiet:true,owner:null,timer:null});
 let base={...empty(),text:node.textContent??'',quiet:node.classList.contains('quiet-status')},overlay=null;
 function render(){
  const value=overlay??base,quiet=value.quiet||!value.text;
  if(node.textContent!==value.text)node.textContent=value.text;
  node.classList.toggle('quiet-status',quiet);
 }
 function stop(entry){if(entry?.timer!==null&&entry?.timer!==undefined)cancel(entry.timer)}
 function clearOverlay(){stop(overlay);overlay=null;render()}
 function show(text,{owner=null,ttl=8000,quiet=false}={}){
  stop(base);stop(overlay);overlay=null;
  const entry={text:String(text??''),quiet,owner,timer:null};base=entry;
  if(Number.isFinite(ttl)&&ttl>0&&!quiet&&entry.text)entry.timer=schedule(()=>{if(base!==entry)return;base=empty();render()},ttl);
  render();
 }
 function clear(owner){
  if(owner!==undefined&&base.owner!==owner)return false;
  stop(base);base=empty();
  if(owner===undefined){stop(overlay);overlay=null}
  render();return true;
 }
 function clearText(text){if(base.text!==text)return false;stop(base);base=empty();render();return true}
 function append(owner,text){if(base.owner!==owner)return false;base.text+=String(text);render();return true}
 function owned(owner,text,{quiet=false,ttl=null}={}){
  if(base.owner!==owner)return false;
  stop(base);const entry={text:String(text),quiet,owner,timer:null};base=entry;
  if(Number.isFinite(ttl)&&ttl>0&&!quiet&&entry.text)entry.timer=schedule(()=>{if(base!==entry)return;base=empty();render()},ttl);
  render();return true;
 }
 function copy(text,{ttl=5000}={}){
  stop(overlay);const entry={text:String(text),quiet:false,owner:null,timer:null};overlay=entry;
  entry.timer=schedule(()=>{if(overlay!==entry)return;overlay=null;render()},ttl);render();
 }
 return {show,clear,clearText,append,owned,copy,clearOverlay};
}
