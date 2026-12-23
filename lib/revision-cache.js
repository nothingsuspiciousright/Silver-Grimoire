// Bounded process-local cache of parsed immutable revision files.
// No history objects, prompt payloads, credentials or provider results are cached.
// A file fingerprint is rechecked on every lookup; message hashes are still
// verified independently by narrative-store. Cache weights are estimates, not heap measurements.
import {stat,readFile} from 'node:fs/promises';
const fingerprint=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':');
export function createRevisionCache({maxWeight=8*1024*1024,maxEntries=4}={}){
 const entries=new Map();let weight=0,hits=0,misses=0,evictions=0;
 function drop(path){const e=entries.get(path);if(e){weight-=e.weight;entries.delete(path)}}
 async function get(path){
  let before;
  try{before=await stat(path,{bigint:true})}catch(e){drop(path);throw e}
  const stamp=fingerprint(before),old=entries.get(path);
  if(old&&old.stamp===stamp){hits++;entries.delete(path);entries.set(path,old);return structuredClone(old.value)}
  drop(path);misses++;
  const text=await readFile(path,'utf8'),value=JSON.parse(text);
  const after=await stat(path,{bigint:true});
  if(fingerprint(after)!==stamp)throw Error('Revision changed while reading; retry');
  const cost=Number(before.size)*6+512;
  if(cost<=maxWeight&&maxEntries>0){
   // The caller never receives the cached object itself.
   const stored={stamp,weight:cost,value:structuredClone(value)};
   drop(path);
   while(entries.size&&(entries.size>=maxEntries||weight+cost>maxWeight)){drop(entries.keys().next().value);evictions++}
   entries.set(path,stored);weight+=cost;
  }
  return value;
 }
 return {get,clear(){entries.clear();weight=0},stats(){return {entries:entries.size,estimatedWeight:weight,maxWeight,maxEntries,hits,misses,evictions}}};
}
