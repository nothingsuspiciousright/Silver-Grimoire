import {ASTRAL_SCHEMA,astralTerms,buildAstralVolume,validAstralVolume,astralRank} from './astral-index-core.js';
const DB='starlight-astral-index',STORE='volumes',MAX_RECORDS=1500;
const openDb=()=>new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const s=r.result.createObjectStore(STORE,{keyPath:'key'});s.createIndex('story','story')};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('IndexedDB upgrade blocked'))});
function tx(db,mode,fn){return new Promise((resolve,reject)=>{const t=db.transaction(STORE,mode);let value;try{value=fn(t.objectStore(STORE))}catch(e){t.abort();reject(e);return}t.oncomplete=()=>resolve(value?.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error??Error('Index transaction aborted'))})}
async function syncSearch({story,volumes,query}){
 if(!/^[a-f0-9]{32}$/.test(story))throw Error('Invalid story');
 const db=await openDb();try{
  const old=await tx(db,'readonly',s=>s.index('story').getAll(story)),byKey=new Map(old.map(x=>[x.key,x])),entries=[],writes=[],keep=new Set();let reused=0,built=0;
  for(const v of volumes){if(typeof v.text!=='string'||typeof v.signature!=='string'||!v.signature)continue;const key=story+':'+v.id;keep.add(key);const prior=byKey.get(key);
   let index;if(prior?.signature===v.signature&&validAstralVolume(prior.index,v.text.length)){index=prior.index;reused++}else{index=buildAstralVolume(v.text,astralTerms,v.title??'');writes.push({key,story,signature:v.signature,index,updated:Date.now()});built++}entries.push({id:v.id,index});
  }
  await tx(db,'readwrite',s=>{for(const record of old)if(!keep.has(record.key))s.delete(record.key);for(const record of writes)s.put(record)});
  const count=await tx(db,'readonly',s=>s.count());if(count>MAX_RECORDS){const all=await tx(db,'readonly',s=>s.getAllKeys());await tx(db,'readwrite',s=>{for(const key of all.filter(k=>!keep.has(k)).slice(0,count-MAX_RECORDS))s.delete(key)})}
  const result=astralRank(entries,new Map(astralTerms(query).map(w=>[w,1])),60);
  return {schema:ASTRAL_SCHEMA,reused,built,total:result.total,matched:result.matched,candidates:[...new Set(result.hits.map(h=>h.id))]};
 }finally{db.close()}
}
self.onmessage=async({data})=>{try{self.postMessage({result:await syncSearch(data)})}catch(e){self.postMessage({error:String(e.message??e)})}};
