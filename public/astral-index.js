// Browser index is disposable; server verifies actual search results.
export function browserAstralIndex(story,volumes,signatures,query){
 return new Promise((resolve,reject)=>{
  let worker;try{worker=new Worker(new URL('./astral-index-worker.js',import.meta.url),{type:'module'})}catch(e){reject(e);return}
  const done=(fn,value)=>{clearTimeout(timer);worker.terminate();fn(value)},timer=setTimeout(()=>done(reject,Error('Истёк лимит времени локального индекса')),10000);
  worker.onmessage=e=>e.data.error?done(reject,Error(e.data.error)):done(resolve,e.data.result);
  worker.onerror=e=>done(reject,Error(e.message||'Ошибка локального индекса'));
  worker.postMessage({story,query,volumes:volumes.map(v=>({id:v.id,text:v.text,title:v.title??'',signature:signatures?.[v.id]}))});
 });
}
