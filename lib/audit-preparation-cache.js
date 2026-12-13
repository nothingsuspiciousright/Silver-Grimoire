import {createHash} from 'node:crypto';
// Ephemeral, bounded, server-local cache. Never cache provider responses,
// connection secrets, or authorization to send another paid request.
export const auditCacheKey=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function createAuditPreparationCache({maxBytes=32*1024*1024,maxEntries=12}={}){
 const entries=new Map();let bytes=0,hits=0,misses=0;
 const drop=key=>{const old=entries.get(key);if(old){bytes-=old.bytes;entries.delete(key)}};
 return {
  get(key){const e=entries.get(key);if(!e){misses++;return null}hits++;entries.delete(key);entries.set(key,e);return e.value},
  set(key,value,weight){drop(key);if(!Number.isFinite(weight)||weight<=0||weight>maxBytes||maxEntries<1)return;while(entries.size&&(entries.size>=maxEntries||bytes+weight>maxBytes))drop(entries.keys().next().value);entries.set(key,{value,bytes:weight});bytes+=weight},
  delete:drop,
  stats(){return {entries:entries.size,bytes,hits,misses,maxBytes,maxEntries}}
 };
}
export function preparationWeight(value){return Buffer.byteLength(JSON.stringify(value,(_,v)=>v instanceof Map?[...v]:v),'utf8')*3+1024}
