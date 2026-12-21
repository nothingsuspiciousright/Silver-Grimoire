import {readFile,stat,open,rename,rm} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
const fingerprint=async path=>{const s=await stat(path);return [s.size,s.mtimeMs,s.ctimeMs,s.ino].join(':')};
// Derived cache only. Never authoritative, never required for a successful list.
export function createCatalogSummaryCache(path){
 const entries=new Map();let loading,dirty=false,queue=Promise.resolve();
 async function load(){
  if(!loading)loading=(async()=>{try{
   const raw=await readFile(path,'utf8');if(raw.length>64*1024*1024)return;
   const envelope=JSON.parse(raw);
   if(envelope.schema!==1||typeof envelope.payload!=='string'||digest(envelope.payload)!==envelope.hash)return;
   const data=JSON.parse(envelope.payload);if(!Array.isArray(data)||data.length>20000)return;
   for(const pair of data){if(!Array.isArray(pair)||pair.length!==2)continue;const [id,e]=pair;if(/^[a-f0-9]{32}$/.test(id)&&typeof e?.fingerprint==='string'&&typeof e?.file==='string'&&e.value&&typeof e.value==='object')entries.set(id,e)}
  }catch{}})();
  await loading;
 }
 async function get(id,file,source,build){
  await load();
  const before=await fingerprint(source),old=entries.get(id);
  if(old?.file===file&&old.fingerprint===before)return structuredClone(old.value);
  const value=await build();
  if(await fingerprint(source)===before){
   entries.set(id,{file,fingerprint:before,value:structuredClone(value)});dirty=true;
   if(entries.size>20000)entries.delete(entries.keys().next().value);
  }
  return value;
 }
 async function flush(present){
  await load();
  for(const id of entries.keys())if(!present.has(id)){entries.delete(id);dirty=true}
  queue=queue.catch(()=>{}).then(async()=>{
   if(!dirty)return;dirty=false;
   const tmp=path+'.'+randomUUID()+'.tmp';
   try{
    const payload=JSON.stringify([...entries]);if(payload.length>64*1024*1024)return;
    const h=await open(tmp,'wx',0o600);try{await h.writeFile(JSON.stringify({schema:1,payload,hash:digest(payload)}));await h.sync()}finally{await h.close()}
    await rename(tmp,path);
   }catch{dirty=true}finally{await rm(tmp,{force:true}).catch(()=>{})}
  });
  await queue;
 }
 return {get,flush};
}
