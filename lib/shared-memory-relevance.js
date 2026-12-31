import {recallRank} from './stable-memory.js';
import {nominaSearchNames,matchedSearchNames,searchNameKey} from './nomina-search.js';
import {lexicalTerms,lexicalForms} from './linguistic-precision.js';
// An explicitly addressed receipt-status question is narrower than a
// question about the whole episode. Use only a unique already-rendered,
// verified fulfilled obligation that identifies this recipient. The quote
// is retrieval evidence only; never inject it here or change permissions.
function answeredReceipt(primary,closures,otherObligations,index,entities,linguistic,topics){
 const q=String(primary??'').trim();
 if(q.length>320||/[\n;!]|\?.+|(?:^|[^\p{L}])(?:и|или|но|не|ещ[её]|друг(?:ой|ая|ое|ие)|нов(?:ый|ая|ое|ые)|перв\p{L}*|втор\p{L}*|трет\p{L}*|котор\p{L}*|како\p{L}*|какую|когда|где|почему|зачем|сколько|and|or|but|not|another|other|new|first|second|third|which|when|where|why|how|lost|missing|stolen|replacement|extra|duplicate|copy|потерян\p{L}*|утерян\p{L}*|украден\p{L}*|замен\p{L}*|дополнительн\p{L}*|копи\p{L}*|red|blue|green|black|white|yellow|ч[её]рн\p{L}*|бел\p{L}*|син\p{L}*|красн\p{L}*|зел[её]н\p{L}*|ж[её]лт\p{L}*)(?=[^\p{L}]|$)|\d/iu.test(q))return null;
 const parsed=/^([^,?]{2,100}),\s*(?:(?:ты|вы)\s+(?:уже\s+)?(?:получил[аи]?|забрал[аи]?|принял[аи]?)|did you\s+(?:already\s+)?(?:receive|get|collect|pick up)|have you\s+(?:already\s+)?(?:received|got|collected|picked up))\s+[^?]+\?$/iu.exec(q);
 if(!parsed)return null;
 const addressee=matchedSearchNames(parsed[1],index),allPeople=matchedSearchNames(q,index);
 if(addressee.size!==1||allPeople.size!==1)return null;
 const id=[...addressee][0],person=entities.find(e=>e.id===id),canonical=new Set([person?.en,person?.ru].filter(Boolean).map(searchNameKey)),aliases=index.get(id)??[];
 if(!canonical.size||!aliases.some(n=>n===searchNameKey(parsed[1])))return null;
 const eligible=closures.filter(f=>{
  if(f.kind!=='anima'||f.category!=='obligation'||f.lifecycle!=='fulfilled'||f.scope!=='current'||!f.historyOnly||!f.source?.id||!f.source?.hash||!f.quote||f.uncertainty||f.sourceMode||f.sourceBasis||f.unconfirmedKnows?.length)return false;
  if(f.hidden||f.knows?.length){if(!f.knows?.some(n=>canonical.has(searchNameKey(n))))return false}
  const text=searchNameKey(f.text);
  // A sender is not automatically a recipient; require the explicit
  // receiving subject or a delivered object's named recipient at the end.
  return aliases.some(n=>text.startsWith(n+' received ')||text.startsWith(n+' collected ')||text.startsWith(n+' picked up ')||text.startsWith(n+' получил ')||text.startsWith(n+' получила ')||/\b(?:deliver(?:ed|ing)|hand(?:ed|ing)|gave|given|sent)\b/u.test(text)&&(text.endsWith(' to '+n)||text.endsWith(' for '+n)));
 });
 if(!eligible.length||eligible.length>32)return null;
 const hits=recallRank(q,eligible.map(f=>({id:f.id,title:'',text:f.text+'\n'+f.quote})),entities,linguistic).filter(h=>h.entities?.includes(id)&&topics(h).size>=2);
 // Multiple possible occurrences must remain distinguishable.
 if(hits.length!==1)return null;
 const chosen=eligible.find(f=>f.id===hits[0].volume);
 const assertion=recallRank(q,[{id:chosen.id,title:'',text:chosen.text}],entities,linguistic)[0];
 // A corroborating quote can resolve morphology, but it cannot supply
 // the entire topic of a different assertion.
 if(!topics(assertion).size)return null;
 const covered=topics(hits[0]);
 // An open or uncertain obligation for the same recipient and same
 // distinguishing topic is a competing occurrence, not answered by this
 // closed record. Do not cool broad context in that ambiguous case.
 if(otherObligations.some(f=>f.id!==chosen.id&&f.slot&&f.slot===chosen.slot))return null;
 const competitors=otherObligations.filter(f=>f.id!==chosen.id&&f.slot!==chosen.slot&&f.kind==='anima'&&f.category==='obligation'&&f.scope==='current'&&matchedSearchNames(f.text,index).has(id));
 if(competitors.length>32)return null;
 if(competitors.length&&recallRank(q,competitors.map(f=>({id:f.id,title:'',text:f.text})),entities,linguistic).some(h=>h.entities?.includes(id)&&[...topics(h)].filter(w=>covered.has(w)).length>=2))return null;
 return {actor:id,topics:covered};
}
// Common evidence test. Search the same actual cues for every offer;
// local scores from different modules alone cannot establish comparability.
export function assess(offers,{primary,scene,entities,linguistic,discontinuity,closed=[],otherObligations=[]}){
 const all=offers.flatMap(o=>o.items.map(c=>({...c,layer:o.layer})));
 // Keep common scoring bounded on very long histories. Source rankers
 // already searched the complete validated catalogs. Retain every hard,
 // independently validated compact/explicit hit, and semantic foreground;
 // take the strongest ordinary offers per source tier and their dependencies.
 const byId=new Map(all.map(c=>[c.id,c])),shortlist=new Set();
 function include(id){if(shortlist.has(id)||!byId.has(id))return;shortlist.add(id);for(const dep of byId.get(id).requires??[])include(dep)}
 for(const o of offers){
  for(const c of o.items)if(c.required||c.validatedFragment||c.exactRecall||c.semanticForeground||o.layer==='verified'&&['echo-source-context','echo-shared-source'].includes(c.echoSourceResonance))include(c.id);
  for(const tier of new Set(o.items.map(c=>c.tier))){
   for(const c of o.items.filter(c=>c.tier===tier&&c.eligible!==false).sort((a,b)=>(b.score??0)-(a.score??0)||a.id.localeCompare(b.id)).slice(0,96))include(c.id);
  }
 }

 const index=nominaSearchNames(entities),names=new Set([...index.values()].flatMap(v=>v.flatMap(lexicalTerms).flatMap(lexicalForms)));
 const stop=new Set('said asked would could should story scene fact source current prior old new day time morning evening today tomorrow eyes hand hands looked face voice moment school little again quiet still name place home room spring february march then this that with from after before but only there their them about when was were has have into while just really уже снова сейчас тогда очень потом когда сказал сказала спросил спросила глаза руку руки лицо взгляд момент тихо время день утро школа дом комната'.split(' '));
 const useful=w=>w.length>=4&&!stop.has(w)&&!lexicalForms(w).some(x=>names.has(x));
 const corpus=all.filter(c=>shortlist.has(c.id)&&!c.required&&c.text).map(c=>({id:c.id,title:'',text:c.text}));
 const df=new Map();
 for(const c of corpus)for(const w of new Set(lexicalTerms(c.text).filter(useful)))df.set(w,(df.get(w)??0)+1);
 const rarity=Math.max(4,Math.ceil(corpus.length*.18));
 const map=q=>new Map(recallRank(q,corpus,entities,linguistic).map(h=>[h.volume,h]));
 const P=map(String(primary??'').slice(0,1600)),S=discontinuity?new Map():map(String(scene??'').slice(0,12000));
 const topics=h=>new Set([...(h?.direct??[]),...(h?.concept??[]),...(h?.linguistic??[]).map(a=>a.word)].flatMap(lexicalTerms).filter(useful).filter(w=>!/^(?:получ\p{L}*|забрал\p{L}*|принял\p{L}*|receiv\p{L}*|collect\p{L}*|picked|get|got)$/iu.test(w)));
 const answered=!discontinuity&&closed.length?answeredReceipt(primary,closed,otherObligations,index,entities??[],linguistic,topics):null;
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
  // Whole chronology/pin offers are optional projections. Keep the
  // original indivisible on disk; defer it only if the confirmed receipt
  // already answers every independent cue matched by this broad block.
  // Never suppress a compact excerpt, a dependency or a protected seed.
  if(answered&&whole&&c.wideArchive===true&&c.text.length>=800&&!c.dependencyOnly&&!c.derivedSupport&&!c.compactEpochSeed&&p.strong&&P.get(c.id)?.entities?.includes(answered.actor)){
   const anchors=topics(P.get(c.id));
   if(anchors.size>=2&&[...anchors].every(x=>answered.topics.has(x)))return {...c,tier:0,eligible:false,answeredArchiveDeferred:true,common:{primary:p,scene:s}};
  }
  // Fingerprint-validated local semantic foreground remains a legitimate
  // indirect cue even without literal overlap. It competes as optional,
  // never as a hard state, and cannot carry a no-topic mixed archive block.
  const semanticCurrent=c.semanticForeground&&!whole&&!discontinuity;
  if(semanticCurrent)tier=Math.max(2,tier);
  // The ECHO source verifier matched the actual original context, not
  // necessarily the short significance label exposed to this second pass.
  // Keep the bounded independent match optional and below explicit recall;
  // never upgrade a broad archive, stale carry or unrelated scene.
  const echoCurrent=o.layer==='verified'&&!whole&&!discontinuity&&c.eligible!==false?c.echoSourceResonance:null;
  if(echoCurrent==='echo-source-context')tier=Math.max(2,tier);
  if(echoCurrent==='echo-shared-source')tier=Math.max(1,tier);
  // The bounded pre-archive shelf preserves attributed durable traits only
  // while no verified volume covers their source. It is optional and is
  // not free, mandatory, or a semantic match.
  if(o.layer==='note-chest'&&c.continuityRetained===true&&!discontinuity)tier=Math.max(2,tier);
  if(c.derivedSupport&&!discontinuity)tier=Math.max(1,tier);
  if(o.layer==='verified'&&c.reviewedSeed===true&&!discontinuity)tier=Math.max(1,tier);
  if(o.layer==='verified'&&c.compactEpochSeed===true&&/^verified:archive-card:(?:epoch|pin):/.test(c.id)&&!discontinuity)tier=Math.max(1,tier);
  if(o.layer==='psyche'&&!discontinuity&&(c.ownerTopicPrimary===true&&p.n>=1||c.ownerTopicScene===true&&s.n>=1))tier=Math.max(1,tier);
  return {...c,tier,semanticRank:semanticCurrent&&Number.isInteger(c.semanticRank)&&c.semanticRank>=1&&c.semanticRank<=8?c.semanticRank:null,eligible:c.eligible!==false&&(tier>0||c.dependencyOnly===true),score:(Math.max(p.score,s.score*.6,echoCurrent==='echo-source-context'?3:echoCurrent==='echo-shared-source'?2:0)+(explicit||exactFragment?18:0))/(whole?Math.max(1,Math.sqrt(c.text.length/800)):1),common:{primary:p,scene:s}};
 })}));
}
