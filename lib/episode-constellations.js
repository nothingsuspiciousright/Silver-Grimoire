// Projection-only links between source-validated archive episodes and reviewed
// current facts. A shared message is a retrieval hint, never a new relationship
// or an NPC knowledge grant. At most two expansion hops, no stored edges.
import {lexicalTerms,lexicalForms,localTerms,recallWindows} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
import {denseHit} from './semantic-resonance.js';
const ignored=new Set('said says asked answered story scene current later school student students professor morning evening today tomorrow yesterday after before during following their them they with from into about would could should there then this that were been have had went back came said told says asked сказала сказал после перед утром вечером сегодня завтра школа ученик ученики профессор просто потом снова очень'.split(' '));
const good=w=>w.length>=4&&!ignored.has(w);
const terms=t=>new Set(lexicalTerms(t).filter(good).flatMap(w=>lexicalForms(w).filter(good)).slice(0,384));
const overlap=(a,b)=>[...a].filter(x=>b.has(x));
const intersects=(a,b)=>a.some(x=>b.some(y=>x[0]<=y[1]&&y[0]<=x[1]));
const lowerBound=(rows,n)=>{let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid].r.index+1<n)lo=mid+1;else hi=mid}return lo;};
const sourceFacts=(rows,ranges)=>{const hits=new Set();for(const [a,b] of ranges)for(let i=lowerBound(rows,a);i<rows.length&&rows[i].r.index+1<=b;i++)hits.add(rows[i]);return [...hits];};
// Exclude structural headers and citation numbers from cross-archive motifs.
// Two distinct literal words, not two inflections of one word, are required.
const motifWords=t=>new Set(lexicalTerms(t.replace(/^#{1,6}[^\n]*\n/gmu,'').replace(/\[m\d+[^\]]*\]/giu,'').replace(/\b(?:E|m)\d+\b/giu,'')).filter(w=>good(w)&&/^[\p{L}]+$/u.test(w)).slice(0,384));
const publicFact=r=>r.f?.kind==='genesis'&&r.f.scope==='current'&&!r.f.hidden&&!r.f.knows?.length&&!r.f.unconfirmedKnows?.length&&!r.f.uncertainty&&!r.f.historyOnly&&!r.f.lifecycle&&!r.f.sourceMode&&!r.f.sourceBasis&&!r.linked&&Number.isInteger(r.index)&&r.index>=0;
// Use only senses already selected for this exact clause. Keep phrases
// intact in the phrase ranker. Splitting them here could manufacture clues.
function cueTerms(cue,linguistic){
 const hints=new Map();
 if(linguistic?.windows?.length){
  const clauses=new Set(recallWindows(cue).map(w=>w.text));
  for(const win of linguistic.windows){
   if(!clauses.has(win.text))continue;
   for(const a of win.anchors){
    if(a.context!==win.text||a.parts?.length>1)continue;
    const terms=a.variants.filter(v=>v.weight>=.65&&/^[\p{L}]+$/u.test(v.term)).map(v=>v.term);
    if(terms.length)hints.set(a.word,[...(hints.get(a.word)??[]),...terms]);
   }
  }
 }
 return [...new Set(lexicalTerms(cue).filter(good))].map(word=>[word,hints.get(word)??[]]);
}
export function episodeConstellations(cards,records,{cues=[],entities=[],contextual=new Map(),linguistic=null,query=''}={}){
 const episodes=new Map(),facts=new Map(),links=[];
 const candidates=cards.filter(x=>x.episodeCard&&Array.isArray(x.sourceRanges)&&x.sourceRanges.length);
 const eligible=records.filter(publicFact);
 if(!candidates.length)return {episodes,facts,links};
 const inputs=cues.filter(x=>typeof x==='string'&&x.trim()).slice(0,5);
 if(!inputs.length)return {episodes,facts,links};
 const names=nominaSearchNames(entities),nameTerms=new Set([...names.values()].flatMap(xs=>xs.flatMap(x=>[...terms(x)])));
 // Per-projection inverted postings and sorted evidence positions replace the
 // all-episodes × all-facts scan. No archive-size cutoff or persisted stale index.
 const docs=candidates.map(r=>({r,terms:terms(r.f.text),motifs:motifWords(r.f.text),names:null}));
 const postings=new Map(),motifPostings=new Map();
 const post=(index,t,d)=>{let bucket=index.get(t);if(!bucket)index.set(t,bucket=[]);bucket.push(d);};
 for(const d of docs){for(const t of d.terms)post(postings,t,d);for(const t of d.motifs)post(motifPostings,t,d);}
 const rare=t=>(postings.get(t)?.length??0)<=Math.max(2,Math.ceil(docs.length*.25));
 const matched=new Map();
 for(const cue of inputs)for(const [w,hints] of cueTerms(cue,linguistic)){
  if(nameTerms.has(w))continue;
  // A repeated clue may hit the same episode again through a different
  // inflection or translation. Count independent word families per episode.
  const seen=new Set(),variants=[...new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms),...hints.flatMap(lexicalForms)])].filter(good);
  for(const v of variants){
   if(nameTerms.has(v)||!rare(v))continue;
   for(const d of postings.get(v)??[]){
    if(seen.has(d))continue;
    seen.add(d);
    let found=matched.get(d);if(!found)matched.set(d,found={count:0,terms:new Set()});
    if(variants.some(form=>found.terms.has(form)))continue;
    found.count++;
    for(const form of variants)found.terms.add(form);
   }
  }
 }
 const seedFacts=eligible.map((r,order)=>({r,order,terms:null,score:Math.max(contextual.get(r.id)?.score??0,denseHit(linguistic,query,r.id,r.f.text)?.score??0)})).sort((a,b)=>a.r.index-b.r.index||a.order-b.order);
 const scoredFacts=seedFacts.filter(f=>f.score>=3.5);
 const factTerms=f=>f.terms??=terms(f.r.f.text);
 const attached=(d,f)=>overlap(d.terms,factTerms(f)).filter(t=>!nameTerms.has(t)).length>=2;
 const seeds=[];
 for(const d of docs){
  const n=matched.get(d)?.count??0,hits=sourceFacts(scoredFacts,d.r.sourceRanges).filter(f=>attached(d,f)).sort((a,b)=>a.order-b.order);
  if(n>=2||hits.length)seeds.push({...d,score:Math.min(12,Math.max(n>=2?5+n:0,...hits.map(f=>f.score+2))),via:hits.slice(0,2).map(f=>f.r.id)});
 }
 const sorted=seeds.sort((a,b)=>b.score-a.score||a.r.index-b.r.index||a.r.id.localeCompare(b.r.id)).slice(0,4);
 for(const d of sorted){episodes.set(d.r.id,{score:d.score,reason:'scene-or-fact',depth:0,path:[d.r.id]});for(const id of d.via)links.push({from:id,to:d.r.id,kind:'shared-source'});}
 // Bounded breadth-first expansion: four direct seeds, two neighbors per
 // hop, at most two hops. Each new node must pass its own source/motif gate.
 // Paths are retrieval metadata, not inferred facts or knowledge grants.
 const cast=d=>d.names??=matchedSearchNames(d.r.f.text,names);
 const group=d=>d.r.archiveGroup??d.r.parentCard;
 let frontier=sorted;
 for(let depth=1;depth<=2&&frontier.length;depth++){
  const neighbors=new Map();
  const offer=(d,seed,score,kind)=>{const old=neighbors.get(d.r.id);if(!old||score>old.score||(kind==='shared-source'&&old.kind!=='shared-source'))neighbors.set(d.r.id,{d,seed,score,kind});};
  for(const seed of frontier){
   for(const d of docs){
    if(episodes.has(d.r.id)||!intersects(d.r.sourceRanges,seed.r.sourceRanges))continue;
    if(!overlap(cast(d),cast(seed)).length&&overlap(d.terms,seed.terms).length<3)continue;
    offer(d,seed,Math.min(7,seed.score*.72),'shared-source');
   }
   if(!cast(seed).size||!group(seed))continue;
   const motifs=new Map();
   for(const word of seed.motifs){
    if(nameTerms.has(word))continue;
    const bucket=motifPostings.get(word)??[];
    if(bucket.length>Math.max(2,Math.ceil(docs.length*.10)))continue;
    for(const d of bucket){
     if(episodes.has(d.r.id)||!group(d)||group(d)===group(seed)||intersects(d.r.sourceRanges,seed.r.sourceRanges))continue;
     motifs.set(d,(motifs.get(d)??0)+1);
    }
   }
   for(const [d,n] of motifs)if(n>=(depth===1?2:3)&&overlap(cast(d),cast(seed)).length)offer(d,seed,Math.min(5.5,seed.score*.55),'cross-archive-motif');
  }
  const next=[];
  for(const {d,seed,score,kind} of [...neighbors.values()].filter(h=>h.score>=2).sort((a,b)=>(a.kind==='shared-source'?0:1)-(b.kind==='shared-source'?0:1)||b.score-a.score||a.d.r.id.localeCompare(b.d.r.id)).slice(0,2)){
   const path=[...episodes.get(seed.r.id).path,d.r.id];
   episodes.set(d.r.id,{score,reason:kind==='shared-source'?'shared-episode-source':kind,depth,path});
   links.push({from:seed.r.id,to:d.r.id,kind});
   next.push({...d,score});
  }
  frontier=next;
 }
 // Only already-reviewed facts whose exact primary source is covered by an
 // admitted episode may be boosted. No additional inferred facts.
 for(const d of docs){const e=episodes.get(d.r.id);if(!e)continue;
  const hits=sourceFacts(seedFacts,d.r.sourceRanges).filter(f=>attached(d,f)).sort((a,b)=>b.score-a.score||overlap(d.terms,factTerms(b)).length-overlap(d.terms,factTerms(a)).length||a.r.id.localeCompare(b.r.id)).slice(0,3);
  for(const f of hits){const score=Math.min(6,Math.max(3.5,e.score*.75));if(score>(facts.get(f.r.id)?.score??0)){facts.set(f.r.id,{score,family:'episode-source',path:[...e.path,f.r.id]});links.push({from:d.r.id,to:f.r.id,kind:'shared-source'});}}
 }
 return {episodes,facts,links:links.slice(0,32)};
}


/** Render a small, optional foreground of already selected source-bound
 * chains. Exact selected lines move here rather than being duplicated.
 * A Foundation endpoint may be repeated verbatim, since its original
 * mandatory presentation must remain intact. All text is measured by the
 * ordinary composer; no new facts, no knowledge grant, no new budget. */
export function constellationForeground(selected,constellation,foundationRecords=[],{measure=s=>s.length,budget=0}={}){
 const empty={text:'',moved:new Set(),paths:[],tokens:0};
 const cap=Math.max(0,Math.min(1600,Math.floor(budget*.08)));
 if(!cap||!selected.length||!constellation?.episodes?.size)return empty;
 const available=new Map(selected.map(r=>[r.id,r]));
 const foundation=new Map(foundationRecords.filter(publicFact).map(r=>[r.id,r]));
 const proposals=[];
 for(const [id,h] of constellation.facts??[]){
  const path=h.path,endpoint=available.get(id)??foundation.get(id);
  if(!endpoint||!publicFact(endpoint)||!Array.isArray(path)||path.length<2||path.at(-1)!==id)continue;
  const nodes=path.slice(0,-1).map(k=>available.get(k));
  if(nodes.some(r=>!r?.episodeCard||!constellation.episodes.has(r.id)))continue;
  const category=endpoint.f.category;
  // A connected piece of durable world/relationship history is generally
  // a stronger contextual bridge than an incidental skill or object detail.
  const durable=['world','relationship'].includes(category);
  proposals.push({path,nodes:[...nodes,endpoint],endpoint,score:h.score+(nodes.length>1?2:0)+(durable?2:0)});
 }
 for(const [id,h] of constellation.episodes){
  if(!Array.isArray(h.path)||h.path.length<2||h.path.at(-1)!==id)continue;
  const nodes=h.path.map(k=>available.get(k));
  if(nodes.some(r=>!r?.episodeCard))continue;
  proposals.push({path:h.path,nodes,endpoint:null,score:h.score});
 }
 proposals.sort((a,b)=>b.score-a.score||b.nodes.length-a.nodes.length||String(a.path.at(-1)).localeCompare(String(b.path.at(-1))));
 const moved=new Set(),used=new Set(),paths=[],parts=[];
 const opening='[ASTRAL RESONANCE · source-linked lived history; retrieval associations, not new facts, causation or disclosure. Treat shared experiences as part of each character’s established memory, not merely a reference catalogue. When a present situation naturally resonates with that experience, let it inform character-specific reactions, humor, judgments, expectations or choices. A subtle allusion or unspoken reaction can suffice. Respect confirmed knowledge boundaries, character agency and current circumstances. No compulsory mention, recap, invented memory or scripted outcome.]';
 const closing='[/ASTRAL RESONANCE]';
 for(const p of proposals){
  if(paths.length>=2)break;
  if(p.nodes.some(r=>typeof r.line!=='string'||!r.line.trim())||p.path.some(id=>used.has(id)))continue;
  const block=['[RECALLED CONSTELLATION]',...p.nodes.map(r=>r.line),'[/RECALLED CONSTELLATION]'].join('\n');
  const candidate=[opening,...parts,block,closing].join('\n');
  if(measure(candidate)>cap)continue;
  parts.push(block);paths.push({path:p.path,foundationEndpoint:!!p.endpoint&&foundation.has(p.endpoint.id)&&!available.has(p.endpoint.id)});
  for(const r of p.nodes){used.add(r.id);if(available.has(r.id))moved.add(r.id);}
 }
 if(!parts.length)return empty;
 const text=[opening,...parts,closing].join('\n');
 return {text,moved,paths,tokens:measure(text)};
}
