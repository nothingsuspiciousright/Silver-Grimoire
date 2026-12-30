// The deadline covers both the response headers and reading its body.
export async function fetchDiagnostic(url,{signal,timeout=15000,request=fetch}={}){
 const controller=new AbortController();let expired=false;
 const abort=()=>controller.abort(signal?.reason);
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>{expired=true;controller.abort()},timeout);
 try{
  const r=await request(url,{headers:{'X-Starlight-Import':'1'},signal:controller.signal});
  if(!r.ok)throw Error('Observatory · HTTP '+r.status);
  return await r.json();
 }catch(error){if(expired)throw Error('Журнал не ответил за '+Math.round(timeout/1000)+' с. Нажми «Обновить».');throw error}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
