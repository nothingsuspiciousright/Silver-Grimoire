import {prepareResonance,resonanceMatch,psycheContextConflict} from './psyche-resonance.js';
import {groupRepeatedRecall,recallSignature,repeatedObservationIndex} from './psyche-homeostasis.js';
import {validPsycheSemanticHit} from './psyche-semantic.js';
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
const header='[PSYCHE · historical narrator annotations, recap-only]\nAttributed past observations, not independently reviewed facts, not established current states or proof of knowledge. Time, scope, identity and secrecy remain unverified; reader visibility is not NPC knowledge. Preserve actual permissions. No invented motives, identities, diagnoses, disclosures, healing, deterioration or flashbacks; impulses are not actions, beliefs are not facts, associations are not compulsory reactions. Use only when relevant; original evidence prevails. Do not infer current state or force callbacks.';
const guidance=selected=>{
 const rules=[];
 if(selected.some(e=>e.kind==='residue'))rules.push('Associations are personal and optional; an item reference is not proof of identity, ownership, existence or disclosure.');
 if(selected.some(e=>e.kind==='unresolved'||e.lacuna))rules.push('Lacuna: uncertainty as of source; later declarations are unreviewed and may be incomplete. No verified answer, closure or knowledge grant.');
 if(selected.some(e=>e.evolution))rules.push('Evolution: attributed observations, possibly incomplete; retain each reader visibility. No verified transition or inferred continuous state.');
 return rules;
};
function compactEvolution(e){
 const evolution=e.evolution;if(!Array.isArray(evolution?.related))return evolution;
 // Identical observations add frequency, not a new experience. Keep the
 // chronological endpoints/numbers and every different visibility or
 // material change. Suppress only exact repeated observed text on the wire.
 const equalKey=x=>JSON.stringify([x.kind??e.kind,x.readerVisibility??'unspecified',x.visibilityBasis??'unspecified',String(x.text??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').trim()]);
 const seen=new Set(e.declaredChange==='observed'?[equalKey(e)]:[]);
 const related=evolution.related.filter(x=>{if(x.change!=='observed')return true;const key=equalKey(x);if(seen.has(key))return false;seen.add(key);return true});
 return related.length===evolution.related.length?evolution:{...evolution,related};
}
export function renderPsycheEpisode(e){
 // JSON string quoting retains text as data, including brackets and newlines.
 return '[m'+e.message+' · '+labels[e.kind]+'] '+JSON.stringify({owner:e.owner??null,subject:e.subject??null,privateToCharacters:e.hidden===true,readerVisibility:e.readerVisibility??'unspecified',visibilityBasis:e.visibilityBasis??'unspecified',declaredAudience:e.declaredAudience??[],confirmedKnows:[],...(e.itemLink?.status==='declared-reference'?{objectAssociation:e.itemLink}:{}),...(e.lacuna?{lacuna:e.lacuna}:{}),...(e.evolution?{evolution:compactEvolution(e)}:{}),...(e.recurrence?{recurrence:e.recurrence}:{}),text:e.text});
}
const render=selected=>selected.length?[header,...guidance(selected),...selected.slice().sort(order).map(renderPsycheEpisode),'[/PSYCHE]'].join('\n'):'';
// Bilingual recall uses the existing local dictionaries and reviewed name registry.
// All identity expansion is retrieval-only; no automatic identity merge or state inference.
export function selectPsyche(history,query,{measure,budget=0,maxRecords=6,already=[],entities=[],linguistic=null,semanticLimit=192,exactNamesOnly=false,sceneText='',sceneCues=[],primaryCue='',sharedAllocator=false}={}){
 const present=already.map(norm),ranked=[],pending=[];
 const diagnostics={literal:0,semantic:0,bilingualNames:0,ambiguousOwners:0,duplicates:0,semanticScanned:0,semanticDeferred:0,repeatedObservations:0,repeatedArcs:0,recurrenceDelivered:0,budgetDeferred:0};
 if(budget<=0||maxRecords<=0)return {content:'',selected:[],eligible:0,deferred:0,tokens:0,resonance:diagnostics};
 const prepared=prepareResonance(query,entities,linguistic,{exactNamesOnly});
 const scene=sceneText?prepareResonance(sceneText,entities,linguistic,{exactNamesOnly}):null;
 // Keep actual current cues independent of the expanded retrieval query.
 // Its reverse-window limit must not discard the original scene. Never
 // concatenate distant cues or allow a topic without its own owner anchor.
 const directScenes=(Array.isArray(sceneCues)?sceneCues:[]).filter(x=>typeof x==='string'&&x.trim()).slice(0,4).map(x=>prepareResonance(x.slice(0,1400),entities,linguistic,{exactNamesOnly}));
 const currentCue=primaryCue&&primaryCue!==sceneCues[0]?prepareResonance(primaryCue.slice(0,1400),entities,linguistic,{exactNamesOnly}):directScenes[0]??(!scene?prepared:null);
 const sources=[prepared,...directScenes];
 const bestMatch=(e,semantic)=>{
  let best={score:0};
  for(const source of sources){
   const m=resonanceMatch(source,e,{semantic});
   if(m.ambiguous)return m;
   if(m.score>best.score||m.participant&&!best.participant)best=m;
  }
  return best;
 };
 for(const e of history.episodes){
  if(e.kind==='update'||e.kind==='unresolved'&&['resolved','obsolete'].includes(e.lacuna?.status))continue;
  if(present.some(p=>e.quote&&p.includes(norm(e.quote)))){diagnostics.duplicates++;continue}
  if(psycheContextConflict(currentCue,scene,e,{semantic:semanticLimit>0}))continue;
  const match=bestMatch(e,false);
  if(match.ambiguous){diagnostics.ambiguousOwners++;continue}
  // Historical belief stays attributed, never promoted to current truth.
  // Observed owner mentions can recover a belief even without topic words.
  const owner=e.kind==='belief'&&e.owner?[scene,...directScenes].filter(Boolean).map(s=>s.participant(e.owner)).find(p=>!p.ambiguous&&p.windows.length):null;
  if(owner&&!owner.ambiguous&&owner.windows.length){
   ranked.push({e,...match,score:Math.max(2,match.score)+2,method:'literal',participant:true,translated:owner.translated||match.translated});continue;
  }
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
  const match=bestMatch(e,true);
  if(match.score)ranked.push({e,...match});
 }
 diagnostics.semanticDeferred=Math.max(0,right-left+1);
 if(semanticLimit>0&&primaryCue&&linguistic?.psycheDense?.hits?.length===1){
  const h=linguistic.psycheDense.hits[0],e=history.episodes.find(e=>e.id===h.id);
  if(e&&!present.some(p=>e.quote&&p.includes(norm(e.quote)))&&validPsycheSemanticHit(linguistic.psycheDense,primaryCue,e,entities,linguistic)&&!psycheContextConflict(currentCue,scene,e)){
   const ordinary=ranked.find(r=>r.e.id===e.id);
   if(ordinary){ordinary.score=Math.max(ordinary.score,8);ordinary.semanticForeground=true;}
   else ranked.push({e,score:8,method:'dense',semanticForeground:true,participant:true});
  }
 }
 for(const r of ranked){if(r.semanticForeground)diagnostics.dense=(diagnostics.dense??0)+1;else diagnostics[r.method==='semantic'?'semantic':'literal']++;if(r.translated)diagnostics.bilingualNames++}
 ranked.sort((a,b)=>b.score-a.score||order(b.e,a.e));
 const grouped=groupRepeatedRecall(ranked);diagnostics.repeatedObservations=grouped.repeated;
 if(sharedAllocator){
  const byId=new Map(grouped.ranked.map(({e})=>['psy:'+e.id,e])),recurrence=repeatedObservationIndex(history.episodes);
  const items=grouped.ranked.map(({e,score,semanticForeground})=>{
   const primary=directScenes[0]?resonanceMatch(directScenes[0],e,{semantic:true}):{score:0};
   const current=scene?resonanceMatch(scene,e,{semantic:true}):{score:0};
   // Keep an exact owner + literal topic anchor from the current cue. The
   // common layer still checks that the topic is distinctive; a bare name,
   // an inferred belief, or an expanded-query association cannot qualify.
   const ownerTopicPrimary=primary.participant===true&&primary.method==='literal'&&primary.score>=1;
   const ownerTopicScene=current.participant===true&&current.method==='literal'&&current.score>=1;
   return {id:'psy:'+e.id,score,tier:primary.score>=2?3:current.score>=2||semanticForeground?2:1,eligible:primary.score>=2||current.score>=2||score>=2||ownerTopicPrimary||ownerTopicScene,...(semanticForeground?{semanticForeground:true,semanticRank:1}:{}),ownerTopicPrimary,ownerTopicScene,mutex:e.evolution?.status==='attributed-sequence'?'psy-arc:'+e.evolution.arcKey:null,text:e.text};
  });
  const episodes=ids=>[...ids].map(id=>{const e=byId.get(id);if(!e)throw Error('Unknown Psyche episode');const meta=recurrence.get(recallSignature(e));return meta?{...e,recurrence:meta}:e});
  const offer={layer:'psyche',items,maxRecords,maxTokens:budget,render:ids=>render(episodes(ids)),select:ids=>{
   const selected=episodes(ids),content=render(selected);
   return {content,selected:selected.map(e=>e.id),eligible:ranked.length,deferred:ranked.length-selected.length,tokens:content?measure(content):0,resonance:{...diagnostics,recurrenceDelivered:selected.filter(e=>e.recurrence).length}};
  }};
  return {content:'',selected:[],eligible:ranked.length,deferred:ranked.length,tokens:0,resonance:diagnostics,offer};
 }
 const selected=[],arcs=new Set();
 for(const {e} of grouped.ranked){
  const arc=e.evolution?.status==='attributed-sequence'?e.evolution.arcKey:null;
  if(arc&&arcs.has(arc)){diagnostics.repeatedArcs++;continue}
  if(selected.length>=maxRecords||measure(render([...selected,e]))>budget){diagnostics.budgetDeferred++;continue}
  selected.push(e);if(arc)arcs.add(arc);
 }
 // Preserve the already selected episodes; recurrence enriches only the
 // residual Psyche budget and never displaces distinct observations.
 const recurrence=selected.length?repeatedObservationIndex(history.episodes):new Map();
 for(let i=0;i<selected.length;i++){
  const e=selected[i],meta=recurrence.get(recallSignature(e));
  if(!meta)continue;
  const candidate=[...selected];candidate[i]={...e,recurrence:meta};
  if(measure(render(candidate))>budget)continue;
  selected[i]=candidate[i];diagnostics.recurrenceDelivered++;
 }
 const content=render(selected);
 return {content,selected:selected.map(e=>e.id),eligible:ranked.length,deferred:ranked.length-selected.length,tokens:content?measure(content):0,resonance:diagnostics};
}
