// Interiora / Parallax: preserve attributed episodes, not inferred current states.
// Labels are exact source spellings, not canonical entity IDs.
const order=(a,b)=>a.message-b.message||a.line-b.line||a.id.localeCompare(b.id);
const kinds=['private','belief','unresolved','residue','update'];
const norm=s=>String(s??'').normalize('NFKC').replace(/\u2800/gu,' ').toLowerCase();
const words=s=>norm(s).match(/[\p{L}\p{N}]+/gu)??[];
const stop=new Set('about after before there their which would could should still while these those under where through current state owner known knows felt thought suspected remembers recalled because something someone other never again had been that this with from have were them what when then said into more very только когда потом снова тогда хотел могла после этого такой очень своей чтобы словно через будет'.split(' '));
const terms=s=>new Set(words(s).filter(w=>w.length>=4&&!stop.has(w)));
const phrase=(hay,needle)=>{const n=words(needle);if(!n.length)return false;return hay.some((_,i)=>n.every((w,j)=>hay[i+j]===w))};
export function psycheHistory(records){
 const episodes=records.filter(r=>r?.status==='attributed'&&kinds.includes(r.kind)).map(r=>({...r,temporalStatus:'historical-observation',...(r.kind==='update'?{transitionStatus:'unlinked'}:{})})).sort(order);
 const counts=Object.fromEntries(kinds.map(k=>[k,0]));
 for(const e of episodes)counts[e.kind]++;
 return {episodes,counts,unlinkedUpdates:counts.update};
}
const labels={private:'PRIVATE EXPERIENCE / IMPULSE / INTENT (not action or trait)',belief:'SUBJECTIVE BELIEF (not objective fact)',unresolved:'UNRESOLVED AS OF SOURCE (no answer established there)',residue:'PERSONAL ASSOCIATION (not compulsory reaction)',update:'UNLINKED UPDATE (no verified replacement or closure)'};
const header='[PSYCHE · historical narrator annotations, recap-only]\nThese are past attributed declarations, not independently reviewed facts, not established current states and not proof of character knowledge. Time/scope is unverified. Owner labels are not resolved entity identities. Reader visibility is separate from NPC knowledge: revealed means the narrator has disclosed it to the reader; withheld is a declaration, not verified secrecy; unspecified is unknown. Do not disclose withheld material merely because it is available here. No automatic disclosure, character identification, diagnosis, healing, deterioration, flashback, motif recurrence, or resolution. Follow later original evidence. Do not make an impulse into an action or a belief into truth. Use only if causally relevant. An object association is a declared reference to an existing historical item key, not proof of identity, ownership, current state or disclosure. Never require a reaction because the item appears. Lacuna questions are historical uncertainties, never evidence that an answer exists or remains unknown today. A linked later declaration is unreviewed, not a verified answer, closure or knowledge grant; consider actual later prose. Recent updates may be a truncated list; never infer missing developments or reveal answers from this record alone. Evolution sequences are attributed and may omit episodes; related observations retain their own reader visibility. Do not infer current state, identity, disclosure or a verified transition.';
export function renderPsycheEpisode(e){
 // JSON string quoting retains text as data, including brackets and newlines.
 return '[m'+e.message+' · '+labels[e.kind]+'] '+JSON.stringify({owner:e.owner??null,subject:e.subject??null,privateToCharacters:e.hidden===true,readerVisibility:e.readerVisibility??'unspecified',visibilityBasis:e.visibilityBasis??'unspecified',declaredAudience:e.declaredAudience??[],confirmedKnows:[],...(e.itemLink?.status==='declared-reference'?{objectAssociation:e.itemLink}:{}),...(e.lacuna?{lacuna:e.lacuna}:{}),...(e.evolution?{evolution:e.evolution}:{}),text:e.text});
}
const render=selected=>selected.length?[header,...selected.slice().sort(order).map(renderPsycheEpisode),'[/PSYCHE]'].join('\n'):'';
// Conservative first-pass recall: the owner/subject and a distinct meaningful
// content word must be present. An owner name alone is not psychological relevance.
// No automatic aliases, fuzzy identity merge, translation or state inference.
export function selectPsyche(history,query,{measure,budget=0,maxRecords=6,already=[]}={}){
 const q=words(query),qt=terms(query),present=already.map(norm),ranked=[];
 for(const e of history.episodes){
  if(e.kind==='update')continue; // unlinked changes remain archived until reconciliation
  const anchor=e.owner??e.subject;
  if(!anchor||!phrase(q,anchor))continue;
  const excluded=new Set(words(anchor)),matches=[...terms(e.text)].filter(t=>qt.has(t)&&!excluded.has(t));
  if(!matches.length||present.some(p=>p.includes(norm(e.quote))))continue;
  ranked.push({e,score:matches.length});
 }
 ranked.sort((a,b)=>b.score-a.score||order(b.e,a.e));
 const selected=[];
 for(const {e} of ranked){
  if(selected.length>=maxRecords)break;
  if(measure(render([...selected,e]))<=budget)selected.push(e);
 }
 const content=render(selected);
 return {content,selected:selected.map(e=>e.id),eligible:ranked.length,deferred:ranked.length-selected.length,tokens:content?measure(content):0};
}
