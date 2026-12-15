// Astral Continuum: transient exact-cue memoization, never a second memory ledger.
// A session is bound to one verified index and model generation. Only cues
// supplied by the current Focus are eligible; cached old cues cannot vote.
import {prepareDense} from './semantic-resonance.js';
export function createContinuum({index,preparePrimary=prepareDense,prepareBackground=prepareDense,maxEntries=48}={}){
 if(!Array.isArray(index)||!Number.isInteger(maxEntries)||maxEntries<1||maxEntries>128)throw Error('Invalid Continuum session');
 let scope=null,generation=0;const memo=new Map();
 const stats={hits:0,misses:0,resets:0,primaryCalls:0,backgroundCalls:0};
 function reset(){generation++;memo.clear();scope=null;stats.resets++}
 async function lookup(lane,cue){
  const key=JSON.stringify([lane,cue]),epoch=generation;
  if(memo.has(key)){const p=memo.get(key);memo.delete(key);memo.set(key,p);stats.hits++;return p;}
  stats.misses++;stats[lane==='primary'?'primaryCalls':'backgroundCalls']++;
  const fn=lane==='primary'?preparePrimary:prepareBackground;
  const p=Promise.resolve().then(()=>fn(cue,index)).then(v=>{
   if(!v||v.query!==cue||!Array.isArray(v.hits))throw Error('Invalid Continuum cue result');
   return v;
  });
  memo.set(key,p);
  while(memo.size>maxEntries)memo.delete(memo.keys().next().value);
  try{return await p}catch(e){if(epoch===generation&&memo.get(key)===p)memo.delete(key);throw e}
 }
 async function prepare(query,{primary='',background=[],sceneKey='',discontinuity=false}={}){
  // No stable scene key: no persistent session reuse. Explicit scene/branch
  // changes clear the transient cache, including outstanding old results.
  const next=typeof sceneKey==='string'&&sceneKey.trim()?sceneKey:null;
  if(discontinuity||!next||scope!==next){reset();scope=next;}
  const epoch=generation,cue=String(primary).trim();
  const contexts=[...new Set(background.map(s=>String(s).trim()).filter(s=>s&&s!==cue))].slice(0,3);
  const foreground=cue?await lookup('primary',cue):null;
  if(epoch!==generation)throw Error('Continuum scope changed');
  const other=[];
  // Each background cue is independently reusable, even when the newest
  // prose changes. Use the inexpensive E5 lane, never a second BGE scan.
  for(const c of contexts){
   other.push(await lookup('background',c));
   if(epoch!==generation)throw Error('Continuum scope changed');
  }
  const hits=new Map(),backgroundHits=new Map();
  for(const h of foreground?.hits??[])hits.set(h.id,{...h,foreground:true});
  for(const res of other)for(const h of res.hits.slice(0,3)){
   if(hits.has(h.id))continue;
   const old=backgroundHits.get(h.id);
   if(!old||h.similarity>old.similarity)backgroundHits.set(h.id,{...h,foreground:false,score:Math.min(4,h.score)});
  }
  const selected=[...backgroundHits.values()].sort((a,b)=>b.similarity-a.similarity||a.id.localeCompare(b.id)).slice(0,3);
  for(const h of selected)hits.set(h.id,h);
  return {query,hits:[...hits.values()],ranked:foreground?.ranked??[],sourceRanked:foreground?.sourceRanked??[],foregroundIds:(foreground?.hits??[]).map(h=>h.id),backgroundIds:selected.map(h=>h.id),foregroundCount:foreground?.hits.length??0,backgroundCount:selected.length};
 }
 return {prepare,reset,stats:()=>({...stats,entries:memo.size})};
}
