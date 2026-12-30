// The reader never tokenizes an entire history or a live stream. The local
// server uses the same model-family tokenizer as the context compiler.
export function postTokenTexts(text){
 const raw=String(text??'');
 const recap=raw.length<=256000?[...raw.matchAll(/<en(?:\s[^>]*)?>([\s\S]*?)<\/en>/gi)].map(x=>x[1]).join('\n').replace(/<[^>]*>/g,''):'';
 return {raw,recap};
}
export function localPostTokenLabel(result){
 return '≈'+result.total+'t'+(result.recap!==null?' (recap: ≈'+result.recap+'t)':'');
}
export function providerPostTokenUsage(row){
 const n=row?.usage?.completion_tokens,r=row?.usage?.reasoning_tokens;
 if(row?.temporary||row?.error||!Number.isSafeInteger(n)||n<0)return null;
 return {label:'API: '+n+'t',title:'Данные исходной генерации от провайдера: completion_tokens = '+n+'; reasoning_tokens = '+(Number.isSafeInteger(r)&&r>=0?r:'не сообщено')+'. Не количество токенов сохранённого текста.'};
}
const keyFor=(row,model)=>typeof model==='string'&&model.trim()&&model.length<=200&&typeof row?.text==='string'&&row.text.length<=64000&&!row.temporary&&!row.error&&!row.assistantWelcome?model+'\0'+row.text:null;
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
export function createPostTokenCounter({collect,measure,onUpdate=()=>{},onSettled=()=>{},delay=400,deadline=8000,maxRows=4,maxChars=64000,maxEntries=96,maxCacheBytes=2*1024*1024}={}){
 const cache=new Map(),failed=new Set();let bytes=0,failedBytes=0,timer=null,flight=null,revision=0;
 const read=(row,model)=>{const key=keyFor(row,model);if(key===null||!cache.has(key))return null;const item=cache.get(key);cache.delete(key);cache.set(key,item);return item};
 const save=(key,result)=>{
  if(cache.has(key)){cache.delete(key);bytes-=key.length*2}cache.set(key,result);bytes+=key.length*2;
  while(cache.size>maxEntries||bytes>maxCacheBytes){const oldest=cache.keys().next().value;cache.delete(oldest);bytes-=oldest.length*2}
 };
 const fail=key=>{if(failed.has(key))return;failed.add(key);failedBytes+=key.length*2;while(failed.size>maxEntries||failedBytes>maxCacheBytes){const oldest=failed.values().next().value;failed.delete(oldest);failedBytes-=oldest.length*2}};
 const pending=()=>{const out=[],seen=new Set();let model=null,chars=0;
  for(const entry of collect()??[]){const key=keyFor(entry.row,entry.model);if(key===null||failed.has(key)||cache.has(key)||seen.has(key))continue;
   if(model!==null&&entry.model!==model)continue;
   const {raw,recap}=postTokenTexts(entry.row.text),size=raw.length+recap.length;
   if(size>maxChars||chars+size>maxChars)continue;
   model=entry.model;chars+=size;seen.add(key);out.push({key,model,raw,recap});if(out.length>=maxRows)break;
  }return out};
 function schedule(){if(timer!==null||flight||!pending().length)return;timer=setTimeout(()=>{timer=null;void run()},delay)}
 async function run(){
  if(flight)return;const batch=pending();if(!batch.length)return;
  const controller=new AbortController(),stamp=revision,job={controller};flight=job;
  const texts=batch.flatMap(x=>x.recap?[x.raw,x.recap]:[x.raw]);
  let expired=false;const timeout=setTimeout(()=>{expired=true;controller.abort()},deadline);
  try{
   const r=await measure(batch[0].model,texts,controller.signal);
   if(stamp!==revision)return;if(controller.signal.aborted){if(expired)for(const x of batch)fail(x.key);return}
   if(r?.status!=='local-text'||typeof r.engine!=='string'||r.counts?.length!==texts.length||!r.counts.every(validCount)){for(const x of batch)fail(x.key);return}
   let at=0;for(const x of batch)save(x.key,{total:r.counts[at++],recap:x.recap?r.counts[at++]:null,engine:r.engine,approximate:r.approximate===true});
   onUpdate();
  }catch{if(stamp===revision&&(!controller.signal.aborted||expired))for(const x of batch)fail(x.key)}
  finally{clearTimeout(timeout);if(flight===job)flight=null;if(stamp===revision)onSettled();schedule()}
 }
 function cancel({retryFailures=false}={}){revision++;clearTimeout(timer);timer=null;if(retryFailures){failed.clear();failedBytes=0}flight?.controller.abort()}
 return {read,schedule,cancel};
}
