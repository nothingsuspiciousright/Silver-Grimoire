// Projection-only links between source-validated archive episodes and reviewed
// current facts. A shared message is a retrieval hint, never a new relationship
// or an NPC knowledge grant. No recursion, no stored edges.
import {lexicalTerms,lexicalForms,localTerms} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
import {denseHit} from './semantic-resonance.js';
const ignored=new Set('said says asked answered story scene current later school student students professor morning evening today tomorrow yesterday after before during following their them they with from into about would could should there then this that were been have had went back came said told says asked сказала сказал после перед утром вечером сегодня завтра школа ученик ученики профессор просто потом снова очень'.split(' '));
const good=w=>w.length>=4&&!ignored.has(w);
const terms=t=>new Set(lexicalTerms(t).filter(good).flatMap(w=>lexicalForms(w).filter(good)).slice(0,384));
const overlap=(a,b)=>[...a].filter(x=>b.has(x));
const intersects=(a,b)=>a.some(x=>b.some(y=>x[0]<=y[1]&&y[0]<=x[1]));
const publicFact=r=>r.f?.kind==='genesis'&&r.f.scope==='current'&&!r.f.hidden&&!r.f.knows?.length&&!r.f.unconfirmedKnows?.length&&!r.f.uncertainty&&!r.f.historyOnly&&!r.f.lifecycle&&!r.f.sourceMode&&!r.f.sourceBasis&&!r.linked&&Number.isInteger(r.index)&&r.index>=0;
export function episodeConstellations(cards,records,{cues=[],entities=[],contextual=new Map(),linguistic=null,query=''}={}){
 const episodes=new Map(),facts=new Map(),links=[];
 const candidates=cards.filter(x=>x.episodeCard&&Array.isArray(x.sourceRanges)&&x.sourceRanges.length);
 const eligible=records.filter(publicFact);
 if(!candidates.length||candidates.length>2000||eligible.length>4000)return {episodes,facts,links};
 const inputs=cues.filter(x=>typeof x==='string'&&x.trim()).slice(0,5);
 if(!inputs.length)return {episodes,facts,links};
 const names=nominaSearchNames(entities),nameTerms=new Set([...names.values()].flatMap(xs=>xs.flatMap(x=>[...terms(x)])));
 const docs=candidates.map(r=>({r,terms:terms(r.f.text),names:matchedSearchNames(r.f.text,names)}));
 const df=new Map();for(const d of docs)for(const t of d.terms)df.set(t,(df.get(t)??0)+1);
 const matches=d=>{
  const found=new Set();
  for(const cue of inputs)for(const w of new Set(lexicalTerms(cue).filter(good))){
   if(nameTerms.has(w))continue;
   const v=[...new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)])].find(t=>d.terms.has(t)&&!nameTerms.has(t)&&!found.has(t)&&(df.get(t)??0)<=Math.max(2,Math.ceil(docs.length*.25)));
   if(v)found.add(v);
  }
  return found.size;
 };
 const seedFacts=eligible.map(r=>({r,terms:terms(r.f.text),score:Math.max(contextual.get(r.id)?.score??0,denseHit(linguistic,query,r.id,r.f.text)?.score??0)}));
 const attached=(d,f)=>d.r.sourceRanges.some(([a,b])=>f.r.index+1>=a&&f.r.index+1<=b)&&overlap(d.terms,f.terms).filter(t=>!nameTerms.has(t)).length>=2;
 const seeds=[];
 for(const d of docs){
  const n=matches(d),hits=seedFacts.filter(f=>f.score>=3.5&&attached(d,f));
  if(n>=2||hits.length)seeds.push({...d,score:Math.min(12,Math.max(n>=2?5+n:0,...hits.map(f=>f.score+2))),via:hits.slice(0,2).map(f=>f.r.id)});
 }
 const sorted=seeds.sort((a,b)=>b.score-a.score||a.r.index-b.r.index||a.r.id.localeCompare(b.r.id)).slice(0,4);
 for(const d of sorted){episodes.set(d.r.id,{score:d.score,reason:'scene-or-fact'});for(const id of d.via)links.push({from:id,to:d.r.id,kind:'shared-source'});}
 // One bounded hop between independently cited episodes that actually share
 // a message and participants/content. Mere adjacency or name-only matches
 // cannot expand a constellation.
 const neighbors=[];
 for(const d of docs)if(!episodes.has(d.r.id))for(const seed of sorted){
  if(d.r.parentCard!==seed.r.parentCard||!intersects(d.r.sourceRanges,seed.r.sourceRanges))continue;
  const shared=overlap(d.terms,seed.terms),sameCast=overlap(d.names,seed.names).length>0;
  if(!sameCast&&shared.length<3)continue;
  neighbors.push({d,seed,score:Math.min(7,seed.score*.72)});break;
 }
 for(const {d,seed,score} of neighbors.sort((a,b)=>b.score-a.score||a.d.r.id.localeCompare(b.d.r.id)).slice(0,2)){
  episodes.set(d.r.id,{score,reason:'shared-episode-source'});links.push({from:seed.r.id,to:d.r.id,kind:'shared-source'});
 }
 // Only already-reviewed facts whose exact primary source is covered by an
 // admitted episode may be boosted. No additional inferred facts.
 for(const d of docs){const e=episodes.get(d.r.id);if(!e)continue;
  const hits=seedFacts.filter(f=>attached(d,f)).sort((a,b)=>b.score-a.score||overlap(d.terms,b.terms).length-overlap(d.terms,a.terms).length||a.r.id.localeCompare(b.r.id)).slice(0,3);
  for(const f of hits){const score=Math.min(6,Math.max(3.5,e.score*.75));if(score>(facts.get(f.r.id)?.score??0)){facts.set(f.r.id,{score,family:'episode-source'});links.push({from:d.r.id,to:f.r.id,kind:'shared-source'});}}
 }
 return {episodes,facts,links:links.slice(0,32)};
}
