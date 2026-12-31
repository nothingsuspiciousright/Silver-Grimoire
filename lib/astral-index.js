import {bm25QueryGroups} from './bm25-query.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
// Private rebuildable disk index, used inside compiler/navigator workers.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {astralTerms,buildAstralVolume,validAstralVolume,astralRank} from '../public/astral-index-core.js';
import {lexicalTerms,lexicalForms,precisionPrepare,numericKeys} from './linguistic-precision.js';
import {conceptHits,expandConcepts,cognitionTags} from './navigator-concepts.js';
const VERSION=5,MAX_FILE=4*1024*1024;
const sessions=new WeakMap(),SESSION_BYTES=16*1024*1024,SESSION_ITEMS=512;
// A session lives only for one compiler request, including its budget retry.
// Do not retain entire story indexes across requests or trust stale disk data.
export function astralSession(storage){
 if(!storage||typeof storage!=='object'||sessions.has(storage))return storage;
 const session={...storage};sessions.set(session,{entries:new Map(),bytes:0,artifacts:new Map()});return session;
}
// Remember only the most recent successful version of each derived file
// within this specific compiler request. A changed snapshot must be
// revalidated/written; another request always checks the real disk again.
export function memoizedAstralArtifact(storage,path,signature,load){
 const session=sessions.get(storage);
 if(!session)return load();
 const cached=session.artifacts.get(path);
 if(cached?.signature===signature)return {...cached.result};
 const result=load();
 if(result?.state==='updated'||result?.state==='current'){
  session.artifacts.delete(path);session.artifacts.set(path,{signature,result:{...result,state:'current'}});
  while(session.artifacts.size>4)session.artifacts.delete(session.artifacts.keys().next().value);
 }else session.artifacts.delete(path);
 return result;
}
function memoIndex(session,signature,index,size){
 if(!session||size>SESSION_BYTES)return;
 while(session.entries.size&&(session.bytes+size>SESSION_BYTES||session.entries.size>=SESSION_ITEMS)){
  const key=session.entries.keys().next().value;session.bytes-=session.entries.get(key).size;session.entries.delete(key);
 }
 session.entries.set(signature,{index,size});session.bytes+=size;
}
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const safeStory=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
export function indexKeys(text){
 const keys=new Set(astralTerms(text).map(w=>'w:'+w));
 for(const w of lexicalTerms(text))for(const form of lexicalForms(w))if(form.length>=3)keys.add('m:'+form);
 for(const c of conceptHits(text))keys.add('c:'+c);
 for(const c of cognitionTags(text))keys.add('t:'+c);
 for(const k of numericKeys(text).typed)keys.add('n:'+k);
 return keys;
}
export function astralQuery(query,linguistic,entities=[]){
 const weights=new Map(),put=(k,w)=>weights.set(k,Math.max(weights.get(k)??0,w));
 for(const w of astralTerms(query))put('w:'+w,3);
 for(const w of lexicalTerms(query))for(const form of lexicalForms(w))if(form.length>=3)put('m:'+form,1.7);
 const prep=precisionPrepare(query,linguistic);
 for(const window of prep.windows)for(const a of window.anchors)for(const v of a.variants)for(const w of astralTerms(v.term))for(const form of lexicalForms(w))if(form.length>=3)put('m:'+form,0.8);
 const concepts=conceptHits(query);for(const k of concepts)put('c:'+k,2);
 for(const [k,v] of expandConcepts(concepts))put('c:'+k,v.weight);
 for(const k of cognitionTags(query))put('t:'+k,2.5);
 for(const k of numericKeys(query).typed)put('n:'+k,3);
 const nameIndex=nominaSearchNames(entities);
 for(const id of matchedSearchNames(query,nameIndex))for(const n of nameIndex.get(id))for(const w of astralTerms(n))put('w:'+w,2);
 return weights;
}
function loadVolume(v,storage,stats){
 const signature=digest([VERSION,v.id,v.title,v.text,v.source]);let path=null;
 const session=sessions.get(storage),memo=session?.entries.get(signature);
 if(memo){session.entries.delete(signature);session.entries.set(signature,memo);stats.sessionReused++;return memo.index;}
 if(storage?.root&&safeStory(storage.story))path=join(storage.root,'astral-index',storage.story,digest(v.id)+'.json');
 if(path)try{
  if(statSync(path).size>MAX_FILE)throw Error('Index file too large');
  const item=JSON.parse(readFileSync(path,'utf8'));
  if(item.signature===signature&&validAstralVolume(item.index,v.text.length)&&item.checksum===digest(item.index)){stats.reused++;memoIndex(session,signature,item.index,Buffer.byteLength(JSON.stringify(item.index)));return item.index}
 }catch{}
 const index=buildAstralVolume(v.text,indexKeys,v.title);stats.built++;
 if(path){let tmp;try{
  mkdirSync(join(storage.root,'astral-index',storage.story),{recursive:true,mode:0o700});
  const body=JSON.stringify({signature,checksum:digest(index),index});
  if(Buffer.byteLength(body)<=MAX_FILE){tmp=path+'.'+randomUUID()+'.tmp';writeFileSync(tmp,body,{mode:0o600,flag:'wx'});renameSync(tmp,path)}
  else stats.uncached++;
 }catch{stats.uncached++}finally{if(tmp)try{rmSync(tmp,{force:true})}catch{}}}
 memoIndex(session,signature,index,Buffer.byteLength(JSON.stringify(index)));
 return index;
}
export function astralCandidates(accepted,query,linguistic,entities,storage,{manual=true}={}){
 const stats={built:0,reused:0,uncached:0,sessionReused:0},entries=accepted.map(({v})=>({id:v.id,index:loadVolume(v,storage,stats)}));
 const limit=manual?480:220,ranked=astralRank(entries,astralQuery(query,linguistic,entities),limit,{queryGroups:bm25QueryGroups(query,linguistic,entities)});
 const chosen=new Map(ranked.hits.map(h=>[h.id+':'+h.span[0],h]));let fallback=0;
 for(let i=0;i<3&&fallback<(manual?96:48);i++)for(const e of entries){const span=e.index.spans[i];if(!span||chosen.has(e.id+':'+span[0]))continue;chosen.set(e.id+':'+span[0],{id:e.id,span,score:0});if(++fallback>=(manual?96:48))break}
 return {hits:[...chosen.values()],stats:{...stats,total:ranked.total,matched:ranked.matched,shortlisted:chosen.size,partial:chosen.size<ranked.total}};
}
