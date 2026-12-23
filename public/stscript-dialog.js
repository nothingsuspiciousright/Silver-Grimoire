// Oracle UI and streaming client. All question/answer text remains local.
const headers={'Content-Type':'application/json','X-Starlight-Import':'1'};
export function showScriptDialog(d,signal){
 if(signal?.aborted)return Promise.resolve({cancelled:true,value:''});
 return new Promise(resolve=>{
  const dlg=document.createElement('dialog'),body=document.createElement('div'),title=document.createElement('h3'),text=document.createElement('p'),actions=document.createElement('div');
  dlg.className='panel-card';dlg.style.maxWidth='min(90vw, 34rem)';dlg.style.maxHeight='80vh';dlg.style.overflow='auto';title.textContent='✧ Oracle';text.textContent=d.text;text.style.whiteSpace='pre-wrap';actions.className='backup-controls';body.append(title,text);let settled=false;
  const finish=(cancelled,value='')=>{if(settled)return;settled=true;signal?.removeEventListener('abort',cancel);clearTimeout(timer);dlg.close();dlg.remove();resolve({cancelled,value})};
  const cancel=()=>finish(true);
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;actions.append(b);return b}
  let area=null;
  if(d.kind==='input'){area=document.createElement('textarea');area.rows=3;area.maxLength=16384;area.value=d.initial??'';area.placeholder=d.placeholder??'';area.setAttribute('aria-label','Ответ Oracle');body.append(area);button(d.ok??'OK',()=>finish(false,area.value))}
  else if(d.kind==='buttons')for(const label of d.labels??[])button(label,()=>finish(false,label));
  button('Отмена',cancel);body.append(actions);dlg.append(body);document.body.append(dlg);
  dlg.addEventListener('cancel',e=>{e.preventDefault();cancel()});dlg.addEventListener('close',cancel);
  const timer=setTimeout(cancel,115000);signal?.addEventListener('abort',cancel,{once:true});
  try{dlg.showModal();area?.focus()}catch{cancel()}
 });
}
export async function runInteractiveScript(path,body,{signal,ask=showScriptDialog}={}){
 const controller=new AbortController(),cancel=()=>controller.abort();
 signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
 let reader;
 try{
  const response=await fetch(path,{method:'POST',headers,body:JSON.stringify({...body,stream:true}),signal:controller.signal});
  if(!response.ok||!response.body){let v;try{v=await response.json()}catch{}throw Error(v?.error??'STscript unavailable')}
  reader=response.body.getReader();const decoder=new TextDecoder();let buf='',result;
  const event=async line=>{
   if(!line.trim())return;const e=JSON.parse(line);
   if(e.type==='error')throw Error(e.message);
   if(e.type==='result'){result=e.result;return}
   if(e.type==='dialog'){
    const answer=await ask(e.dialog,controller.signal);
    const r=await fetch('/api/stscript/respond',{method:'POST',headers,body:JSON.stringify({id:e.id,...answer}),signal:controller.signal});
    if(!r.ok)throw Error('Oracle: диалог закрыт или ответ не принят');
   }
  };
  for(;;){const {done,value}=await reader.read();buf+=done?decoder.decode():decoder.decode(value,{stream:true});if(buf.length>4*1024*1024)throw Error('Script response limit');let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i);buf=buf.slice(i+1);await event(line)}if(done){await event(buf);break}}
  if(result===undefined)throw Error('Script ended without result');return result;
 }finally{controller.abort();signal?.removeEventListener('abort',cancel);if(reader){await reader.cancel().catch(()=>{});reader.releaseLock()}}
}
