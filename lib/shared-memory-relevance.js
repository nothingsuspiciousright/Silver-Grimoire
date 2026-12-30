import {recallRank} from './stable-memory.js';
import {nominaSearchNames} from './nomina-search.js';
import {lexicalTerms,lexicalForms} from './linguistic-precision.js';
// Common evidence test. Search the same actual cues for every offer;
// local scores from different modules alone cannot establish comparability.
export function assess(offers,{primary,scene,entities,linguistic,discontinuity}){
 const all=offers.flatMap(o=>o.items.map(c=>({...c,layer:o.layer})));
 // Keep common scoring bounded on very long histories. Source rankers
 // already searched the complete validated catalogs. Retain every hard,
 // independently validated compact/explicit hit, and semantic foreground;
 // take the strongest ordinary offers per source tier and their dependencies.
 const byId=new Map(all.map(c=>[c.id,c])),shortlist=new Set();
 function include(id){if(shortlist.has(id)||!byId.has(id))return;shortlist.add(id);for(const dep of byId.get(id).requires??[])include(dep)}
 for(const o of offers){
  for(const c of o.items)if(c.required||c.validatedFragment||c.exactRecall||c.semanticForeground)include(c.id);
  for(const tier of new Set(o.items.map(c=>c.tier))){
   for(const c of o.items.filter(c=>c.tier===tier&&c.eligible!==false).sort((a,b)=>(b.score??0)-(a.score??0)||a.id.localeCompare(b.id)).slice(0,96))include(c.id);
  }
 }

 const names=new Set([...nominaSearchNames(entities).values()].flatMap(v=>v.flatMap(lexicalTerms).flatMap(lexicalForms)));
 const stop=new Set('said asked would could should story scene fact source current prior old new day time morning evening today tomorrow eyes hand hands looked face voice moment school little again quiet still name place home room spring february march then this that with from after before but only there their them about when was were has have into while just really уже снова сейчас тогда очень потом когда сказал сказала спросил спросила глаза руку руки лицо взгляд момент тихо время день утро школа дом комната'.split(' '));
 const useful=w=>w.length>=4&&!stop.has(w)&&!lexicalForms(w).some(x=>names.has(x));
 const corpus=all.filter(c=>shortlist.has(c.id)&&!c.required&&c.text).map(c=>({id:c.id,title:'',text:c.text}));
 const df=new Map();
 for(const c of corpus)for(const w of new Set(lexicalTerms(c.text).filter(useful)))df.set(w,(df.get(w)??0)+1);
 const rarity=Math.max(4,Math.ceil(corpus.length*.18));
 const map=q=>new Map(recallRank(q,corpus,entities,linguistic).map(h=>[h.volume,h]));
 const P=map(String(primary??'').slice(0,1600)),S=discontinuity?new Map():map(String(scene??'').slice(0,12000));
 const evidence=h=>{
  if(!h)return {n:0,strong:false,exact:false,score:0,people:0};
  const terms=new Set([...h.direct,...h.concept,...(h.linguistic??[]).map(a=>a.word)].flatMap(lexicalTerms).filter(useful));
  const distinct=[...terms].filter(w=>(df.get(w)??0)<=rarity);
  const exact=(h.numeric?.exact?.length??0)>0;
  const people=h.entities?.length??0;
  return {n:distinct.length,strong:distinct.length>=2||exact,exact,people,score:h.score};
 };
 return offers.map(o=>({...o,items:o.items.map(c=>{
  if(c.required)return c;
  if(!shortlist.has(c.id))return {...c,tier:0,eligible:false};
  const p=evidence(P.get(c.id)),s=evidence(S.get(c.id));
  const explicit=o.layer==='verified'&&c.validatedFragment&&c.id.includes(':plan:')||c.exactRecall===true;
  const exactFragment=o.layer==='verified'&&c.validatedFragment&&c.id.includes(':fragment:');
  // A source-validated compact passage has its own independently checked
  // contextual topic link. Other independent hits must be confirmed against
  // the actual current cue rather than the expanded profile/history query.
  let tier=p.strong&&(p.people||p.n>=3)?3:explicit||exactFragment?3:s.strong&&(s.people||s.n>=3)?2:c.tier>=2&&(p.n>=1&&p.people||s.n>=1&&s.people)?1:0;
  // Mixed long blocks are broad recall; don't reward their length as if
  // all matching terms describe one concise fact. Require an independent
  // fragment for top priority; broad blocks compete by actual measured cost.
  const whole=(c.broadArchive||c.id.includes('archive-card:'))&&!explicit&&!exactFragment;
  if(whole)tier=p.strong&&(p.people||p.n>=3)?2:0;
  // Fingerprint-validated local semantic foreground remains a legitimate
  // indirect cue even without literal overlap. It competes as optional,
  // never as a hard state, and cannot carry a no-topic mixed archive block.
  const semanticCurrent=c.semanticForeground&&!whole&&!discontinuity;
  if(semanticCurrent)tier=Math.max(2,tier);
  // The bounded pre-archive shelf preserves attributed durable traits only
  // while no verified volume covers their source. It is optional and is
  // not free, mandatory, or a semantic match.
  if(o.layer==='note-chest'&&c.continuityRetained===true&&!discontinuity)tier=Math.max(2,tier);
  if(c.derivedSupport&&!discontinuity)tier=Math.max(1,tier);
  if(o.layer==='verified'&&c.reviewedSeed===true&&!discontinuity)tier=Math.max(1,tier);
  if(o.layer==='verified'&&c.compactEpochSeed===true&&/^verified:archive-card:(?:epoch|pin):/.test(c.id)&&!discontinuity)tier=Math.max(1,tier);
  if(o.layer==='psyche'&&!discontinuity&&(c.ownerTopicPrimary===true&&p.n>=1||c.ownerTopicScene===true&&s.n>=1))tier=Math.max(1,tier);
  return {...c,tier,semanticRank:semanticCurrent&&Number.isInteger(c.semanticRank)&&c.semanticRank>=1&&c.semanticRank<=8?c.semanticRank:null,eligible:c.eligible!==false&&(tier>0||c.dependencyOnly===true),score:(Math.max(p.score,s.score*.6)+(explicit||exactFragment?18:0))/(whole?Math.max(1,Math.sqrt(c.text.length/800)):1),common:{primary:p,scene:s}};
 })}));
}
