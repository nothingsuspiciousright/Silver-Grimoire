import {prepareResonance,resonanceMatch} from './psyche-resonance.js';
// Interiora / Parallax: preserve attributed episodes, not inferred current states.
// Labels are exact source spellings, not canonical entity IDs.
const order=(a,b)=>a.message-b.message||a.line-b.line||a.id.localeCompare(b.id);
const kinds=['private','belief','unresolved','residue','update'];
const norm=s=>String(s??'').normalize('NFKC').replace(/\u2800/gu,' ').toLowerCase();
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
// Bilingual recall uses the existing local dictionaries and reviewed name registry.
// All identity expansion is retrieval-only; no automatic identity merge or state inference.
export function selectPsyche(history,query,{measure,budget=0,maxRecords=6,already=[],entities=[],linguistic=null,semanticLimit=192,exactNamesOnly=false}={}){
 const present=already.map(norm),ranked=[],pending=[];
 const diagnostics={literal:0,semantic:0,bilingualNames:0,ambiguousOwners:0,duplicates:0,semanticScanned:0,semanticDeferred:0};
 if(budget<=0||maxRecords<=0)return {content:'',selected:[],eligible:0,deferred:0,tokens:0,resonance:diagnostics};
 const prepared=prepareResonance(query,entities,linguistic,{exactNamesOnly});
 for(const e of history.episodes){
  if(e.kind==='update')continue;
  if(present.some(p=>e.quote&&p.includes(norm(e.quote)))){diagnostics.duplicates++;continue}
  const match=resonanceMatch(prepared,e,{semantic:false});
  if(match.ambiguous){diagnostics.ambiguousOwners++;continue}
  if(!match.participant)continue;
  if(match.score)ranked.push({e,...match});
  else pending.push(e);
 }
 // Full literal pass; bounded dictionary work for otherwise unmatched owner-
 // gated candidates, alternating oldest/newest rather than newest-only.
 const limit=Math.max(0,Math.min(512,Math.floor(semanticLimit)||0));
 const deadline=performance.now()+160;
 let left=0,right=pending.length-1;
 while(left<=right&&diagnostics.semanticScanned<limit&&performance.now()<deadline){
  const e=diagnostics.semanticScanned%2===0?pending[left++]:pending[right--];
  diagnostics.semanticScanned++;
  const match=resonanceMatch(prepared,e);
  if(match.score)ranked.push({e,...match});
 }
 diagnostics.semanticDeferred=Math.max(0,right-left+1);
 for(const r of ranked){diagnostics[r.method==='semantic'?'semantic':'literal']++;if(r.translated)diagnostics.bilingualNames++}
 ranked.sort((a,b)=>b.score-a.score||order(b.e,a.e));
 const selected=[],arcs=new Set();
 for(const {e} of ranked){
  if(selected.length>=maxRecords)break;
  const arc=e.evolution?.status==='attributed-sequence'?e.evolution.arcKey:null;
  if(arc&&arcs.has(arc))continue;
  if(measure(render([...selected,e]))<=budget){selected.push(e);if(arc)arcs.add(arc)}
 }
 const content=render(selected);
 return {content,selected:selected.map(e=>e.id),eligible:ranked.length,deferred:ranked.length-selected.length,tokens:content?measure(content):0,resonance:diagnostics};
}
