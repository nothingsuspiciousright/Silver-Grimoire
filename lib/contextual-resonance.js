// Local retrieval-only context index. Never creates facts or disclosure.
import {createHash} from 'node:crypto';
import {lexicalTerms,lexicalForms,localTerms} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
import {primaryProse} from './audit-source-packet.js';
const MAX_DOCS=4000,MAX_CACHE=5000,MAX_FEATURES=384;
const cache=new Map();
const ignored=new Set('said says asked answered looked look voice eyes hands hand face moment time day morning evening today tomorrow yesterday story scene current later previous school professor student people person thing things очень сказал сказала спросил спросила ответил ответила глаза голос руки руку лицо момент сегодня завтра вчера утро вечер день время сцена история профессор ученик школа'.split(' '));
const useful=w=>w.length>=4&&!ignored.has(w);
const features=text=>{
 const out=new Set();
 for(const w of lexicalTerms(text))for(const f of lexicalForms(w))if(useful(f)&&out.size<MAX_FEATURES)out.add(f);
 return out;
};
function contribution(f,quote){
 const key=createHash('sha256').update(JSON.stringify([f.text,quote])).digest('hex');
 if(cache.has(key))return {terms:cache.get(key),reused:true};
 const terms=features(f.text+' '+quote);
 if(cache.size>=MAX_CACHE)cache.delete(cache.keys().next().value);
 cache.set(key,terms);return {terms,reused:false};
}
function eligible(f){return f&&['genesis','anima'].includes(f.kind)&&f.scope==='current'&&f.hidden===false&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&!f.sourceBasis&&!f.sourceMode;}
export function contextualResonance(records,entities,sourceMap,cues,{targetIds=null}={}){
 const scores=new Map(),diagnostics={indexed:0,reused:0,matched:0,bridged:0,partial:false};
 const list=records.filter(r=>eligible(r.f)&&!r.members&&!r.archiveCard);
 if(list.length>MAX_DOCS){diagnostics.partial=true;return {scores,diagnostics};}
 const input=(Array.isArray(cues)?cues:[]).filter(x=>typeof x==='string'&&x.trim()).slice(0,4).map(x=>x.slice(0,1400));
 if(!input.length)return {scores,diagnostics};
 const names=nominaSearchNames(entities),nameTerms=new Set([...names.values()].flatMap(xs=>xs.flatMap(x=>[...features(x)])));
 const present=matchedSearchNames(input.join(' '),names);
 const query=new Map();
 for(const s of input)for(const w of lexicalTerms(s).slice(0,160)){
  if(!useful(w)||nameTerms.has(w))continue;
  const variants=new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)].filter(t=>useful(t)&&!nameTerms.has(t)));
  if(variants.size)query.set(w,variants);
 }
 const docs=[],df=new Map();
 for(const r of list){
  const f=r.f,hit=sourceMap?.get(f.source?.id);
  // Only original visible quotation, not a recap or auditor annotation.
  const quote=hit&&hit.hash===f.source.hash&&typeof f.quote==='string'&&primaryProse(hit.row).includes(f.quote)?f.quote:'';
  const c=contribution(f,quote);if(c.reused)diagnostics.reused++;
  const terms=new Set([...c.terms].filter(t=>!nameTerms.has(t)));
  for(const t of terms)df.set(t,(df.get(t)??0)+1);
  docs.push({r,terms,names:matchedSearchNames(f.text,names)});
 }
 diagnostics.indexed=docs.length;
 const rare=t=>(df.get(t)??0)<=Math.max(2,Math.min(8,Math.ceil(docs.length*.08)));
 const hits=d=>{
  const found=new Set();
  for(const variants of query.values()){
   const t=[...variants].find(t=>d.terms.has(t)&&rare(t)&&!found.has(t));
   if(t)found.add(t);
  }
  return found;
 };
 const seeds=[];
 const target=d=>!targetIds||targetIds.has(d.r.id);
 for(const d of docs){
  d.hits=hits(d);
  const identity=[...d.names].some(n=>present.has(n));
  if(d.hits.size>=2||identity&&d.hits.size>=1){
   const score=Math.min(5,2+d.hits.size*.8+(identity?1:0));
   seeds.push({...d,score});
   if(target(d))scores.set(d.r.id,{score,family:'contextual-direct'});
  }
 }
 // One hop: a scene-grounded seed, shared unambiguous identity and a rare
 // content cue on both independent records. Never feed recalled text back
 // into the scene, merge identities, or recursively expand inferred edges.
 const top=seeds.sort((a,b)=>b.score-a.score||String(a.r.id).localeCompare(String(b.r.id))).slice(0,6);
 const bridge=[];
 for(const d of docs){
  if(!target(d)||scores.has(d.r.id))continue;
  for(const seed of top){
   if(seed.r.id===d.r.id||seed.r.f.source?.id===d.r.f.source?.id||![...d.names].some(n=>seed.names.has(n)))continue;
   const shared=[...seed.terms].filter(t=>rare(t)&&d.terms.has(t));
   if(shared.length<2)continue;
   bridge.push({id:d.r.id,score:Math.min(3,1.5+shared.length*.35)});break;
  }
 }
 for(const h of bridge.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,4)){scores.set(h.id,{score:h.score,family:'contextual-bridge'});diagnostics.bridged++}
 diagnostics.matched=scores.size;
 return {scores,diagnostics};
}
