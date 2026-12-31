import {obligationDay,storyDay} from '../narrative-calendar.js';
import {completedEpisodeIds} from './completed-episodes.mjs';
import {socialEpisodeIds,socialEpisodeExcerpts} from './social-episodes.mjs';
import {obligationOccurrences} from './occurrences.mjs';
import {journalDenseHit,journalRankedHit} from './journal-resonance.mjs';
import {compoundAudienceGuard} from './compound-audience.mjs';
import {sceneBackground} from './scene-background.mjs';
import {isPhysicalRecoverySlot} from '../physical-recovery.js';
import {selectedEvidenceRow} from '../source-selection.js';
import {sourceTimeline,journalRows,journalEligible} from './source-timeline.mjs';
// Starlight adapter: original Anima journal + native revision-bound Evidence records.
import {replayAnima,animaPrompt,dormantDayObservation,audienceGuard} from './anima.mjs';
import {worldPulseHand} from './pressure-hand.mjs';
import {createAnimaReplayCache} from './replay-cache.mjs';
import {chapterHints,reviewCheckpoint,reviewedExcerpt,duplicateCandidates} from './aeterna.mjs';
import {fingerprint} from './core.mjs';
import {evidenceRowMap,verifyEvidenceBundle} from '../evidence-sources.js';
import {lexicalTerms,lexicalForms,localTerms} from '../linguistic-precision.js';
import {collectLivingAwareness,originalAwarenessProof,chronosEnabled} from '../chronos.js';
import {primaryProse} from '../audit-source-packet.js';
import {nominaProof} from '../nomina.js';
const eligible=journalEligible;
const same=(a,b)=>a&&b&&a.id===b.id&&a.hash===b.hash;
const audienceKey=(hidden,known)=>JSON.stringify([hidden===true,[...new Set(known??[])].sort()]);
const slotKey=(slot,hidden,known)=>JSON.stringify([slot,audienceKey(hidden,known)]);
// Invariant: only an explicit, unambiguous identical obligation slot with
// the identical known audience may receive a native reviewed closure. A text
// similarity, a deadline or a recap annotation cannot close anything.
function nativeClosureCheckpoints(chat,state,verified,allFacts,branches,current){
 const indexed=new Map(),world=new Map();
 for(const f of allFacts){
  if(f?.kind!=='anima'||f.category!=='obligation'||f.scope!=='current'||!f.slot?.startsWith('obligation:'))continue;
  const key=slotKey(f.slot,f.hidden,f.knows),list=indexed.get(key)??[];list.push(f);indexed.set(key,list);
 }
 for(const r of state.active){
  if(!['task','thread'].includes(r.kind)||r.status!=='active'||!r.slot?.startsWith('obligation:'))continue;
  const key=slotKey(r.slot,r.scope==='HIDDEN',r.known),list=world.get(key)??[];list.push(r);world.set(key,list);
 }
 const result=[];
 for(const [key,rows] of world){
  if(rows.length!==1)continue;
  const r=rows[0],facts=indexed.get(key)??[];
  // KNOWN cannot be mapped to a native public record (knowners lost),
  // nor HIDDEN to public. UNSPECIFIED keeps its original empty audience.
  if(r.scope==='KNOWN'||!facts.length||facts.some(f=>!verified.has(f)))continue;
  const onBranch=facts.filter(f=>verified.get(f).every(p=>current?.[p.number-1]??branches[p.number-1]===state.branch));
  if(!onBranch.length)continue;
  onBranch.sort((a,b)=>verified.get(b)[0].number-verified.get(a)[0].number);
  const fact=onBranch[0],at=verified.get(fact)[0].number-1;
  if(onBranch.length>1&&verified.get(onBranch[1])[0].number===at+1)continue;
  // The exact final state proof is a separate original passage accepted
  // by the Auditor. Never auto-close on a legacy bare lifecycle field.
  const proof=fact.auditRevision?.stateProof;
  if(fact.hidden===true&&!Array.isArray(fact.permissionProof)||at<=r.source||branches[at]!==state.branch||!(current?.[r.source]??branches[r.source]===state.branch)||!fact.historyOnly||fact.uncertainty||fact.sourceMode||fact.sourceBasis==='recap'||!['fulfilled','cancelled'].includes(fact.lifecycle)||!proof||!same(proof.source,fact.source)||proof.quote!==fact.quote)continue;
  if(!fact.text?.trim()||fact.text.length>400||/[<>\r\n\u0000-\u001f]/.test(fact.text)||fact.text.includes('--')||fact.text.includes('{{'))continue;
  const evidence=reviewedExcerpt(chat,at,proof.quote,{allowRecap:false,shorten:false});
  if(!evidence)continue;
  const op={op:fact.lifecycle==='fulfilled'?'DONE':'CANCEL',id:r.id,expectedText:r.text,text:fact.text,evidence:[evidence]};
  try{
   result.push(reviewCheckpoint(chat,[op],{at:at+1,branch:state.branch,allowedRefs:[at],partialReview:true,sourceCoverage:{original:[],archive:[]}}));
  }catch{/* don't change the journal if this source or prefix is invalid */}
  if(result.length>=24)break;
 }
 return result;
}
// Retrieval only. The journal, not a lexical match, establishes the exact
// ID's provisional closure. An explicit same-slot match or complete distinct
// duty-key match can keep that historical outcome beside an earlier reminder.
// Never merge the two records, change their status, or grant knowledge.
const dutyStop=new Set('task thread request promise obligation duty plan pending completed done cancelled reminder to for the of and'.split(' '));
const dutyWords=value=>[...new Set(String(value??'').normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)??[])];
const dutyTerms=value=>dutyWords(value).filter(w=>/^\d+$/u.test(w)||w.length>=3&&!dutyStop.has(w));
const enoughTerms=(terms,n)=>terms.filter(w=>!/^\d+$/u.test(w)).length>=n;
const dutyNear=(created,at)=>Math.abs(created-at)<=32;
const occurrenceStart=r=>Number.isInteger(r.occurrenceStart)?r.occurrenceStart:r.created;
const occurrenceKey=r=>JSON.stringify([r.id,occurrenceStart(r)]);
// Source citations are exact closed intervals, never a nearest-message guess.
function citationRanges(line){
 return [...line.matchAll(/\[(m\d+(?:\s*[-–—,]\s*m?\d+)*)\]/giu)].flatMap(m=>m[1].split(',').map(piece=>{
  const v=/^m?(\d+)(?:\s*[-–—]\s*m?(\d+))?$/iu.exec(piece.trim());
  return v?[Number(v[1]),Number(v[2]??v[1])]:null;
 }).filter(v=>v&&v[0]>0&&v[0]<=v[1]&&v.every(Number.isSafeInteger)));
}
const citedAt=(ranges,at)=>ranges.some(([a,b])=>a<=at+1&&at+1<=b);
const matchingOrigin=(r,at)=>r.occurrenceStrict?occurrenceStart(r)===at:dutyNear(occurrenceStart(r),at);
const requestCue=/\b(?:asked|request(?:ed|s)?|promis(?:ed|es)|offered|owes?|must|agreed|will|needs? to|commit(?:ment|ted))\b/iu;
// A source-bound fallback for a literal original request in another language.
// A single explicit request paragraph and a single committed journal origin
// on that exact source are retrieval constraints only, never semantic proof.
const originalRequestCue=/(?<!\p{L})(?:asked|requested|promised|offered|попросил[аи]?|пообещал[аи]?|обещал[аи]?|предложил[аи]?)(?!\p{L})/giu;
const originalRequestUncertain=/(?<!\p{L})(?:not|never|might|would|could|не|никогда|может быть|если бы)(?!\p{L})/iu;
const originalPlain=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').trim();
function exactRequestAnchors(chat,rows,state,coveredAt,catalog){
 const eligible=new Set(catalog.filter(r=>!r.occurrenceAnchorOnly&&r.result&&!r.occurrenceUnresolved).map(r=>occurrenceStart(r)));if(!eligible.size)return new Map();
 const counts=new Map();for(const e of state.history){if(!eligible.has(e.source)||!['ADD','REOPEN'].includes(e.op)||!['task','thread'].includes(e.after?.kind)||e.after?.status!=='active'||e.branch!==state.branch||!coveredAt(e.source,state.branch))continue;const a=counts.get(e.source)??[];a.push(e);counts.set(e.source,a)}
 const anchors=new Map();for(const [at,events] of counts){if(events.length!==1)continue;const prose=primaryProse(chat[at]);if(!prose||prose.length>32000||/\[(?:MEANWHILE|FLASHBACK|DREAM|ALTERNATE|INTERLUDE)\b/iu.test(prose))continue;
  const paragraphs=prose.split(/\r?\n\s*\r?\n/u).map(originalPlain).filter(Boolean),found=paragraphs.flatMap(p=>[...p.matchAll(originalRequestCue)].map(()=>p));
  if(found.length!==1||found[0].length<24||found[0].length>600||originalRequestUncertain.test(found[0]))continue;
  const ref=rows[at]?._memoryRef;if(!ref?.id||!ref.hash)continue;anchors.set(JSON.stringify([events[0].id,at]),{source:{id:ref.id,hash:ref.hash},paragraph:found[0]});
 }
 return anchors;
}

// A delivered closure is already a retrieval cue. Recall a later, independently
// source-covered observation only with the complete distinctive duty-key terms
// and an exact shared holder. This is co-retrieval, never a causal/identity
// verdict, task transition, new annotation or audience union.
function laterContinuityObservations(state,closures,{coveredAt,projectAudience}){
 const result=new Map(),matches=new Map(),byTerm=new Map();
 // This is a conservative retrieval filter, not a truth classifier. Explicit
 // questions, plans and hypothetical reports may remain ordinary recall
 // candidates; do not let their recency replace a distinct observed result.
 // Do not reject a factual negation or date/name just because it is negative.
 const prospective=/\b(?:wonder(?:ed|s)?\s+(?:whether|if)|ask(?:ed|s)?\s+(?:whether|if)|might|would|could|plans?\s+to|planned\s+to|intends?\s+to|intended\s+to|hopes?\s+to|hoped\s+to|(?:is|was)\s+going\s+to|asked\s+for|requested\s+(?:another|a new)|suppos(?:e|ed|es)|hypothetical|suspect(?:ed|s)?\s+that|speculat(?:ed|es|ion))\b|(?:сомнева[а-яё]*|интересовал[а-яё]*|предполага[а-яё]*|возможно|может быть|планиру[а-яё]*|намерева[а-яё]*|собира(?:ется|лись|лся|лась|ются)|попросил[а-яё]*|не факт)/iu;
 const futureModal=/\b(?:may|will)\b/u;
 const eligible=closures.filter(r=>r.status==='done'&&r.result&&coveredAt(r.source,state.branch)&&coveredAt(r.created,state.branch)&&!projectAudience(r).audienceWarning);
 const keys=eligible.map(r=>({r,terms:dutyTerms(r.id),holders:new Set(projectAudience(r).known)})).filter(x=>enoughTerms(x.terms,3));
 if(!keys.length)return result;
 for(const key of keys){const group=byTerm.get(key.terms[0])??[];group.push(key);byTerm.set(key.terms[0],group);}
 for(const raw of state.active){
  if(raw.kind!=='knowledge'||raw.status!=='active'||!coveredAt(raw.source,state.branch)||!coveredAt(raw.created,state.branch))continue;
  const row=projectAudience(raw);if(row.audienceWarning||!row.known.length||prospective.test(row.text)||futureModal.test(row.text)||/[?？]/u.test(row.text))continue;
  const words=new Set(dutyWords(row.text));
  const found=[...words].flatMap(w=>byTerm.get(w)??[]).filter(({r,terms,holders})=>raw.created>r.source&&row.known.some(n=>holders.has(n))&&terms.every(w=>words.has(w)));
  if(found.length!==1)continue; // never choose between ambiguous duties
  const id=found[0].r.id,old=matches.get(id);
  if(!old||row.source>old.source)matches.set(id,row);
  else if(row.source===old.source&&row.id!==old.id)matches.set(id,{...old,ambiguous:true});
 }
 for(const [id,row] of matches)if(!row.ambiguous)result.set(id,row);
 return result;
}
// Optional archive cards are admitted as a measured unit. If a card recalls
// an earlier request, carry a unique matching later journal outcome WITH it.
// Explicit citations and exact topic words are retrieval constraints only.
export function archiveObligationCompanion(card,catalog){
 if(!card?.archiveCard||!catalog?.length||typeof card.f?.text!=='string')return card;
 const matches=new Map();
 if(card.independentOriginal===true&&card.archiveFragment===true&&card.originalExcerpt===true&&Number.isSafeInteger(card.originalMessage)&&card.originalSource?.id&&card.originalSource.hash&&card.sourceRanges?.length===1&&card.sourceRanges[0][0]===card.originalMessage&&card.sourceRanges[0][1]===card.originalMessage){
  const exact=catalog.filter(r=>!r.occurrenceUnresolved&&occurrenceStart(r)===card.originalMessage-1);
  const row=exact.length===1?exact[0]:null,a=row?.originalRequestAnchor;
  if(row&&!row.occurrenceAnchorOnly&&row.source+1>card.originalMessage&&row.result&&a&&same(card.originalSource,a.source)&&originalPlain(card.f.text).includes(a.paragraph))matches.set(occurrenceKey(row),row);
 }
 for(const line of card.f.text.split(/\r?\n/u)){
  if(!requestCue.test(line))continue;
  const inline=citationRanges(line);
  // Exact independent-original excerpts carry source coordinates outside
  // prose. Use that validated single-message coordinate without requiring
  // an artificial citation inside the original sentence; never use a
  // broad chapter range as a fallback or infer an adjacent occurrence.
  const direct=card.originalExcerpt===true&&card.archiveFragment===true&&Number.isSafeInteger(card.originalMessage)&&card.originalMessage>0&&card.sourceRanges?.some(([a,b])=>a===card.originalMessage&&b===card.originalMessage)?[[card.originalMessage,card.originalMessage]]:[];
  const refs=card.independentOriginal===true?direct:inline.length?inline:direct;
  if(!refs.length)continue;
  const latest=Math.max(...refs.map(r=>r[1])),words=new Set(dutyWords(line));
  const relevant=catalog.filter(r=>!r.occurrenceUnresolved&&enoughTerms(dutyTerms(r.id),3)&&dutyTerms(r.id).every(w=>words.has(w)));
  // Prefer the exact original request. For reopens, a nearby source is
  // never sufficient, even if the duty ID and actor/topic words match.
  const exact=relevant.filter(r=>citedAt(refs,occurrenceStart(r)));
  const found=exact.length?exact:card.independentOriginal!==true&&inline.length?relevant.filter(r=>!r.occurrenceStrict&&dutyNear(occurrenceStart(r),latest-1)):[];
  // An exact active/previously delivered occurrence is a blocker, not a
  // reason to take another nearby closure. These anchors are search-only.
  if(found.length===1&&!found[0].occurrenceAnchorOnly&&found[0].source+1>latest&&found[0].result)matches.set(occurrenceKey(found[0]),found[0]);
  if(matches.size>=2)break;
 }
 if(!matches.size)return card;
 const lines=[...matches.values()].flatMap(r=>{
  const closed=JSON.stringify({id:r.id,status:r.status,sourceMessage:r.source+1,...(Number.isInteger(r.occurrenceStart)?{requestMessage:r.occurrenceStart+1}:{}),...(Number.isInteger(r.occurrenceClosedAt)?{closureMessage:r.occurrenceClosedAt+1}:{}),outcome:r.result,scope:r.scope,known:r.known,outcomeKnown:[]});
  const later=r.laterObservation;
  return later?[closed,JSON.stringify({id:later.id,sourceMessage:later.source+1,text:later.text,scope:later.scope,known:later.known})]:[closed];
 });
 return {...card,line:card.line+'\n[LATER JOURNAL OUTCOME · provisional narrator context; do not infer identity, disclosure or an outstanding duty from an older request; known lists the original task holders; an empty outcomeKnown list means no recipients established by this closure alone; separate later observations keep their own audiences and source time, not a new scene instruction]\n'+lines.join('\n')+'\n[/LATER JOURNAL OUTCOME]'};
}
// A legacy journal may encode a conditional permission as a state, while
// the reviewed obligation uses a longer key. Rank only an existing, dated
// closure from that exact original turn. No new duty status or permissions.
function datedStateOutcomes(state,verified,coveredAt,projectAudience){
 const bySource=new Map(),ids=new Set();
 for(const r of state.archived){
  if(r.kind!=='state'||r.scope!=='HIDDEN'||r.slot||!r.result||!['done','cancelled'].includes(r.status)||
     r.source<=r.created||!coveredAt(r.created,state.branch)||!coveredAt(r.source,state.branch))continue;
  const row=projectAudience(r);
  if(row.audienceWarning||!row.known.length)continue;
  const group=bySource.get(row.created)??[];
  group.push(row);bySource.set(row.created,group);
 }
 if(!bySource.size)return ids;
 for(const [f,proof] of verified){
  if(f.kind!=='anima'||f.category!=='obligation'||!f.hidden||!f.historyOnly||
     f.lifecycle!=='unknown'||!Array.isArray(f.knows)||typeof f.slot!=='string'||!f.slot.startsWith('obligation:')||proof.length!==1)continue;
  const candidates=bySource.get(proof[0].number-1);
  if(!candidates)continue;
  const day=obligationDay(f);if(day===null)continue;
  const terms=new Set(dutyTerms(f.slot.split(':').at(-1)));
  const matches=candidates.filter(r=>storyDay(r.closedDay)===day&&r.known.some(n=>f.knows.includes(n))&&
   enoughTerms(dutyTerms(r.id).filter(w=>terms.has(w)),3));
  if(matches.length===1)ids.add(matches[0].id);
 }
 return ids;
}
function matchedClosures(state,verified,timeline,rows,occurrences){
 const sourceOK=at=>Number.isInteger(at)&&timeline.current[at]===true&&eligible(rows[at])&&selectedEvidenceRow(rows[at]);
 const closed=state.archived.filter(r=>['task','thread'].includes(r.kind)&&['done','cancelled'].includes(r.status)&&sourceOK(r.created)&&sourceOK(r.source)&&r.source>=r.created).map(r=>occurrences.decorate(r)).filter(r=>!r.occurrenceUnresolved);
 const active=state.active.filter(r=>['task','thread'].includes(r.kind)&&r.status==='active'&&sourceOK(r.source)).map(r=>({...occurrences.anchor(r),occurrenceAnchorOnly:true})).filter(r=>!r.occurrenceUnresolved);
 const byTerm=new Map(),bySlot=new Map();
 for(const r of [...closed,...active]){
  for(const w of dutyTerms(r.id)){const a=byTerm.get(w)??[];a.push(r);byTerm.set(w,a)}
  if(r.slot){const a=bySlot.get(r.slot)??[];a.push(r);bySlot.set(r.slot,a)}
 }
 const retained=new Set();
 for(const [f,proof] of verified){
  if(f.kind!=='anima'||f.category!=='obligation'||!f.slot?.startsWith('obligation:')||['fulfilled','cancelled'].includes(f.lifecycle)||!proof.every(p=>timeline.current[p.number-1]))continue;
  const at=proof[0].number-1,terms=dutyTerms(f.slot.split(':').at(-1));
  const slot=(bySlot.get(f.slot)??[]),semantic=enoughTerms(terms,2)?(byTerm.get(terms[0])??[]).filter(r=>terms.every(t=>dutyTerms(r.id).includes(t))):[];
  const exact=[...new Set([...slot,...semantic])].filter(r=>proof.some(p=>p.number-1===occurrenceStart(r)));
  const direct=slot.filter(r=>!r.occurrenceStrict&&(r.occurrenceAnchorOnly||r.source>at));
  const matches=exact.length?exact:direct.length?direct:semantic.filter(r=>matchingOrigin(r,at)&&(r.occurrenceAnchorOnly||r.source>at));
  if(matches.length===1&&!matches[0].occurrenceAnchorOnly&&matches[0].source>at)retained.add(matches[0]);
 }
 // An older still-delivered relationship/knowledge row may narrate a request
 // even if Anima failed to extract one. Use complete distinctive ID terms
 // inside that earlier request as a retrieval cue, not an identity verdict.
 for(const earlier of state.active){
  if(!requestCue.test(earlier.text)||!sourceOK(earlier.source))continue;
  const words=new Set(dutyWords(earlier.text)),candidates=new Set([...words].flatMap(w=>byTerm.get(w)??[]));
  const relevant=[...candidates].filter(r=>enoughTerms(dutyTerms(r.id),3)&&dutyTerms(r.id).every(w=>words.has(w)));
  const exact=relevant.filter(r=>occurrenceStart(r)===earlier.source);
  const matches=exact.length?exact:relevant.filter(r=>matchingOrigin(r,earlier.source)&&(r.occurrenceAnchorOnly||r.source>earlier.source));
  if(matches.length===1&&!matches[0].occurrenceAnchorOnly&&matches[0].source>earlier.source)retained.add(matches[0]);
 }
 return [...retained];
}
// Only a separately audited, later exact original transition in the SAME
// physical condition/aid slot and audience may correct a stale live journal.
// Raw recap prose, elapsed dates, semantic similarity and undisclosed recovery
// are never enough. This is projection-only, not a rewrite of story records.
function physicalCheckpoints(chat,state,verified,allFacts,branches,current){
 const index=new Map(),world=new Map();
 for(const f of allFacts){
  if(f?.kind!=='anima'||f.category!=='condition'||f.scope!=='current'||!isPhysicalRecoverySlot(f.slot))continue;
  const key=slotKey(f.slot,f.hidden,f.knows),group=index.get(key)??[];group.push(f);index.set(key,group);
 }
 for(const r of state.active){
  if(!['health','state'].includes(r.kind)||r.status!=='active'||!isPhysicalRecoverySlot(r.slot))continue;
  const key=slotKey(r.slot,r.scope==='HIDDEN',r.known),group=world.get(key)??[];group.push(r);world.set(key,group);
 }
 const result=[];
 for(const [key,rows] of world){
  if(rows.length!==1)continue;
  const r=rows[0],facts=index.get(key)??[];
  if(r.scope==='KNOWN'||!facts.length||facts.some(f=>!verified.has(f)))continue;
  const onBranch=facts.filter(f=>verified.get(f).every(p=>current?.[p.number-1]??branches[p.number-1]===state.branch));
  onBranch.sort((a,b)=>verified.get(b)[0].number-verified.get(a)[0].number);
  if(!onBranch.length)continue;
  const fact=onBranch[0],at=verified.get(fact)[0].number-1,proof=fact.auditRevision?.stateProof;
  if(onBranch.length>1&&verified.get(onBranch[1])[0].number===at+1)continue;
  if(at<=r.source||branches[at]!==state.branch||!(current?.[r.source]??branches[r.source]===state.branch)||fact.historyOnly||fact.lifecycle||fact.uncertainty||fact.sourceMode||fact.sourceBasis||!proof||!same(proof.source,fact.source)||proof.quote!==fact.quote)continue;
  if(r.scope==='HIDDEN'&&(!r.known.length||!Array.isArray(fact.permissionProof)||fact.permissionProof.length!==r.known.length||fact.permissionProof.some(p=>!same(p.source,fact.source)||!originalAwarenessProof(chat[at],p.name,p.quote))))continue;
  if(!fact.text?.trim()||fact.text===r.text||fact.text.length>400||/[<>\r\n\u0000-\u001f]/.test(fact.text)||fact.text.includes('--')||fact.text.includes('{{'))continue;
  const evidence=reviewedExcerpt(chat,at,proof.quote,{allowRecap:false,shorten:false});if(!evidence)continue;
  try{result.push(reviewCheckpoint(chat,[{op:'UPDATE',id:r.id,expectedText:r.text,text:fact.text,evidence:[evidence]}],{at:at+1,branch:state.branch,allowedRefs:[at],partialReview:true,sourceCoverage:{original:[],archive:[]}}))}catch{/* preserve original journal */}
  if(result.length>=24)break;
 }
 return result;
}
// Derived checkpoints must not invalidate OR enable a later original
// journal operation. If this would change the selected journal itself,
// defer the closure instead of rewriting the played history.
const originalTrace=s=>s.history.filter(e=>!e.reviewed).map(({source,swipe,branch,op,id})=>[source,swipe,branch,op,id]);
// Optional local retrieval of expired private snapshots. Require meaningful
// source-content overlap, not owner name alone, and retain original holders.
function recallDormantObservations(state,query){
 const words=[...new Set(lexicalTerms(String(query??'').slice(-6000)))].slice(-120);
 if(!words.length)return [];
 const exact=new Set(words.flatMap(w=>lexicalForms(w))),semantic=new Set(words.flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const temporal=new Set(['today','tonight','morning','afternoon','evening','night','сегодня','утром','днем','вечером','ночью']);
 const candidates=[];
 for(const row of state.protectedHistory){
  if(!dormantDayObservation(row)||row.branch!==state.branch)continue;
  const holders=new Set(lexicalTerms((row.known??[]).join(' ')).flatMap(lexicalForms));
  const terms=[...new Set(lexicalTerms(row.text))].filter(w=>!temporal.has(w)&&!lexicalForms(w).some(x=>holders.has(x)));
  const hits=terms.filter(w=>lexicalForms(w).some(x=>semantic.has(x))),literal=hits.filter(w=>lexicalForms(w).some(x=>exact.has(x)));
  if(!hits.length||hits.length<2&&!literal.some(w=>w.length>=6))continue;
  candidates.push({row,score:hits.length+literal.length});
 }
 candidates.sort((a,b)=>b.score-a.score||b.row.source-a.row.source);
 const picked=[];let chars=0;
 for(const {row} of candidates){const size=JSON.stringify(row).length;if(chars+size>2400||picked.length===4)break;chars+=size;picked.push(row);}
 return picked;
}
const categories={obligation:'OBLIGATION',relationship:'RELATIONSHIP',object:'OWNERSHIP',secret:'HIDDEN',event:'STORYLINE',condition:'CONSEQUENCE',location:'STORYLINE',identity:'MILESTONE',other:'STORYLINE'};
export function worldPulseEnabled(memory){return memory?.memoryPaused!==true&&memory?.mode==='chronicle'&&memory?.evidenceConfig?.anima!==false&&memory?.worldPulseEnabled!==false;}
function plainWorldPulseReplay(rows,storage){
 // Keep positions, including excluded rows, so legacy ACK numbers stay stable.
 const chat=journalRows(rows),cache=createAnimaReplayCache(storage),state=replayAnima(chat,{cache});
 const index=new Map(),duplicates=new Set();
 rows.forEach((r,i)=>{const id=r._memoryRef?.id;if(!id)return;if(index.has(id))duplicates.add(id);else index.set(id,i)});
 return {chat,state,index,duplicates,proofMap:evidenceRowMap(rows),timeline:sourceTimeline(chat,state),incremental:cache?.stats??{status:'disabled',reusedRows:0,replayedRows:chat.length}};
}
// Only the deterministic plain replay of the current immutable history.
// Reviewed closures, physical recovery, audiences and budget selections are
// still derived and validated independently for each projection.
export function createWorldPulseReplaySession(boundRows){
 let latest=null;
 return (rows,storage)=>{
  if(rows!==boundRows)return plainWorldPulseReplay(rows,storage);
  const root=storage?.root,story=storage?.story;
  if(latest&&latest.root===root&&latest.story===story){const snap=latest.snapshot;return {...snap,incremental:{status:'session',reusedRows:snap.chat.length,replayedRows:0,written:false}}}
  const snapshot=plainWorldPulseReplay(rows,storage);latest={root,story,snapshot};return snapshot;
 };
}
export function projectWorldPulse(rows,memory,{generationType='normal',measure=null,storage=null,query='',primary='',sceneText='',delegatedOutcomeRecall=false,playerName='',projectionBudget=null,projectionHandTarget=null,coveredSources=null,rank=null,journalDense=null,journalQuery='',journalLinguistic=null,sharedAllocator=false,replayFor=plainWorldPulseReplay}={}){
 const {chat,state:plainState,index,duplicates,proofMap,timeline,incremental}=replayFor(rows,storage);
 let state=plainState;
 const byVolume=new Map(),verified=new Map(),branches=timeline.branches;
 for(const f of memory.facts??[]){
  if(!['anima','genesis'].includes(f.kind)||f.scope!=='current'||typeof f.quote!=='string')continue;
  const at=index.get(f.source?.id);if(at===undefined||duplicates.has(f.source.id)||!eligible(chat[at])||!same(rows[at]._memoryRef,f.source))continue;
  const proof=verifyEvidenceBundle(f,proofMap);
  if(proof&&!proof.some(p=>!eligible(chat[p.number-1])||!selectedEvidenceRow(chat[p.number-1])))verified.set(f,proof);
 }
 const checkpoints=nativeClosureCheckpoints(chat,state,verified,memory.facts??[],branches,timeline.current);
 let reviewedClosures=0,reviewDeferred=checkpoints.length;
 if(checkpoints.length){
  const revised=replayAnima(chat,{checkpoints});
  if(revised.acceptedCheckpoints.length===checkpoints.length&&JSON.stringify(originalTrace(revised))===JSON.stringify(originalTrace(state))&&JSON.stringify(revised.errors)===JSON.stringify(state.errors)){
   state=revised;reviewedClosures=checkpoints.length;reviewDeferred=0;
  }
 }
 const recovery=physicalCheckpoints(chat,state,verified,memory.facts??[],branches,timeline.current);
 let reviewedPhysicalStates=0,physicalReviewDeferred=recovery.length;
 if(recovery.length){
  const combined=[...(reviewedClosures?checkpoints:[]),...recovery];
  const revised=replayAnima(chat,{checkpoints:combined});
  if(revised.acceptedCheckpoints.length===combined.length&&JSON.stringify(originalTrace(revised))===JSON.stringify(originalTrace(state))&&JSON.stringify(revised.errors)===JSON.stringify(state.errors)){
   state=revised;reviewedPhysicalStates=recovery.length;physicalReviewDeferred=0;
  }
 }
 const awareness=chronosEnabled(memory)?collectLivingAwareness(memory.facts??[],rows,state,proofMap):null;
 for(const [f,proof] of verified){
  if(!f.volumeId||typeof f.text!=='string'||f.text.length>400||proof.some(p=>!timeline.current[p.number-1]))continue;
  const at=proof[0].number-1,sourceProof=reviewedExcerpt(chat,at,f.quote);if(!sourceProof)continue;
  // Hints are advisory, never reviewed facts or proof of knowledge permissions.
  const entry={kind:f.hidden?'HIDDEN':categories[f.category]??'STORYLINE',fact:f.text,refs:[at],sourceProof,scope:f.hidden?'HIDDEN':'UNSPECIFIED',holders:f.hidden?(f.knows??[]):[],state:f.lifecycle==='fulfilled'?'fulfilled':f.lifecycle==='cancelled'?'cancelled':f.kind==='anima'&&!f.historyOnly&&!f.uncertainty?'open':'unknown'};
  if(!byVolume.has(f.volumeId))byVolume.set(f.volumeId,[]);
  byVolume.get(f.volumeId).push(entry);
 }
 const volumes=[];
 for(const v of memory.volumes??[]){
  if(!v.approvedAt||!v.source?.length||!byVolume.has(v.id))continue;
  const start=index.get(v.source[0].id),end=start+v.source.length-1;
  if(!Number.isInteger(start)||end>=rows.length-(memory.recent??14)||v.source.some((ref,i)=>duplicates.has(ref.id)||!same(rows[start+i]?._memoryRef,ref)||!eligible(chat[start+i])))continue;
  // Native volumes validate their frozen active source refs, including an
  // original-prose fallback. The legacy Tavern helper required every recap.
  volumes.push({start,end,active:true,signatures:chat.slice(start,end+1).map(fingerprint),ledger:byVolume.get(v.id)});
 }
 const hints=chapterHints(volumes,chat,memory.recent??14,state,{validatedNative:true});
 // Permit a guarded row's original audience only when the exact entire
 // proposition AND identical holder set were reviewed with primary-prose
 // permission proof for every holder. Never transfer a proof across branches,
 // sources, time, or claim/identity variants. Provisional rows alone cannot
 // establish that somebody knows an item's owner.
 const audienceProofs=new Map();
 for(const [f,proof] of verified){
  if(!f.hidden||!f.knows?.length||!Array.isArray(f.permissionProof)||f.permissionProof.length!==f.knows.length||f.sourceBasis||f.sourceMode||f.uncertainty||f.historyOnly||f.lifecycle||proof.some(p=>!timeline.current[p.number-1])||f.permissionProof.some(p=>!originalAwarenessProof(proofMap.get(p.source?.id)?.row,p.name,p.quote)))continue;
  const at=proof[0].number-1;
  if(!reviewedExcerpt(chat,at,f.quote,{allowRecap:false,shorten:false}))continue;
  const key=JSON.stringify([at,f.text,[...new Set(f.knows)].sort()]);
  audienceProofs.set(key,true);
 }
 const restrictionSourceOK=at=>Number.isInteger(at)&&at>=0&&at<chat.length&&timeline.current[at]===true&&eligible(chat[at])&&selectedEvidenceRow(chat[at]);
 const compoundGuard=compoundAudienceGuard([...state.active,...state.protectedHistory.filter(r=>r.branch===state.branch)],{sourceOK:restrictionSourceOK});
 const audienceViews=new WeakMap();
 // Resolve bilingual names for an explicit late-arrival clause only.
 // Never infer identity from spelling, transliteration, or an ambiguous
 // alias; the registry is used to narrow a grant, not create one.
 let witnessNames=null;
 const witnessAliases=name=>{
  const norm=s=>String(s??'').normalize('NFKC').toLowerCase().trim();
  if(!witnessNames){
   witnessNames=new Map();
   for(const e of memory.entities??[]){
    if(!e.en||!e.ru)continue;
    const hit=proofMap.get(e.source?.id);
    if(!(e.canonicalByUser===true&&!e.source)&&(!hit||hit.hash!==e.source?.hash||!restrictionSourceOK(hit.index)||!e.nominaProof||!nominaProof(hit.row,{en:e.en,ru:e.ru,quote:e.quote,ruQuote:e.nominaProof.ruQuote})))continue;
    for(const n of [e.en,e.ru]){const k=norm(n),list=witnessNames.get(k)??[];list.push(e);witnessNames.set(k,list);}
   }
  }
  const matches=witnessNames.get(norm(name))??[];
  if(matches.length!==1)return [];
  const e=matches[0];return [e.en,e.ru].filter(n=>(witnessNames.get(norm(n))??[]).length===1);
 };
 const projectAudience=row=>{
  if(audienceViews.has(row))return audienceViews.get(row);
  const guarded=compoundGuard(audienceGuard(row,{aliases:witnessAliases}));
  if(guarded===row){audienceViews.set(row,row);return row}
  const weakened=guarded.known.length!==row.known.length||guarded.scope!==row.scope;
  const keys=[row.text,...(row.result&&(weakened||row.result!==guarded.result)?[row.result]:[])].filter((t,i)=>weakened||i>0||row.text!==guarded.text).map(t=>JSON.stringify([row.source,t,[...new Set(row.known)].sort()]));
  const result=keys.length&&keys.every(key=>audienceProofs.has(key))?row:guarded;
  audienceViews.set(row,result);return result;
 };
 const extra='World Pulse journal rows are provisional narrator annotations, not independently audited facts. Exact later story evidence takes precedence over earlier annotations and reviewed historical records. Never infer disclosure from an annotation or review hint; require explicit story evidence for changed knowledge. Do not add technical blocks to a continuation of a message that already contains a complete recap.';
 const occurrenceSourceOK=(at,branch)=>restrictionSourceOK(at)&&!duplicates.has(rows[at]._memoryRef?.id)&&(branch===undefined||timeline.branches[at]===branch);
 const occurrences=obligationOccurrences(state,{sourceOK:occurrenceSourceOK,onLineage:(at,branch)=>timeline.current[at]===true&&timeline.branches[at]===branch});
 const lifecycleRecall=matchedClosures(state,verified,timeline,rows,occurrences);
 // HIDDEN already has an exact historical row; non-HIDDEN archived
 // closures need a separate, explicitly historical projection.
 state={...state,lifecycleRecall:lifecycleRecall.filter(r=>r.scope!=='HIDDEN').map(r=>({...r,branch:state.branch}))};
 const pinnedClosureIds=new Set(lifecycleRecall.filter(r=>r.scope==='HIDDEN').map(r=>r.id));
 const recalledIds=new Set(lifecycleRecall.map(r=>r.id));
 const lifecycleCatalog=state.archived.filter(r=>!pinnedClosureIds.has(r.id)&&!recalledIds.has(r.id)&&['task','thread'].includes(r.kind)&&['done','cancelled'].includes(r.status)&&timeline.current[r.source]===true&&timeline.current[r.created]===true&&selectedEvidenceRow(rows[r.source])&&selectedEvidenceRow(rows[r.created])).map(r=>occurrences.decorate(r)).filter(r=>!r.occurrenceUnresolved).map(r=>projectAudience(r));

 const coveredAt=(at,branch)=>Number.isInteger(at)&&at>=0&&at<chat.length&&(branch===state.branch?timeline.current[at]:branches[at]===branch)&&selectedEvidenceRow(chat[at])&&eligible(chat[at])&&!duplicates.has(rows[at]._memoryRef?.id)&&coveredSources?.has(rows[at]._memoryRef?.id);
 const datedOutcomeIds=coveredSources?.size?datedStateOutcomes(state,verified,coveredAt,projectAudience):new Set();
 const laterObservations=laterContinuityObservations(state,[...lifecycleRecall,...lifecycleCatalog],{coveredAt,projectAudience});
 const continuityIds=new Set(lifecycleRecall.map(r=>laterObservations.get(r.id)?.id).filter(Boolean));
 const journalMatch=r=>journalDenseHit(journalDense,journalQuery,r,rows[r.source],state.branch,journalLinguistic);
 const journalRank=journalDense?.foregroundRanked===true?r=>journalRankedHit(journalDense,journalQuery,r,rows[r.source],state.branch):null;
 const scene=sceneBackground(state,chat,{sceneText,playerName,recent:memory.recent,sourceOK:at=>Number.isInteger(at)&&timeline.current[at]===true&&eligible(chat[at])&&selectedEvidenceRow(chat[at]),coveredAt,projectAudience,journalMatch});
 const completed=completedEpisodeIds(state,chat,{coveredAt,sourceOK:restrictionSourceOK,projectAudience});
 const social=socialEpisodeIds(state,chat,{coveredAt,sourceOK:restrictionSourceOK,projectAudience});
 const {excerpts:socialExcerpts,recurring:socialRecurring}=socialEpisodeExcerpts(state,social.dated,{coveredAt,primary,entities:memory.entities,linguistic:journalLinguistic,latestSource:chat.length-1});
 const quietView={...state,socialExcerpts,completedEpisodeIds:completed,socialEpisodeIds:social.dated,socialOptionalIds:social.optional,active:state.active.filter(r=>!scene.deferredIds.has(r.id)),backgroundIds:scene.backgroundIds,backgroundDeferred:scene.deferredIds.size};
 const normalBase=animaPrompt(quietView,{projectAudience,temporalTravel:memory.temporalTravelEnabled===true})+'\n'+extra;
 let base=normalBase,compactActive=false,compactHistory=false;
 // Use the actual compiler's measure; no model calls, no state mutation.
 if(memory.stableConfig?.living===true&&typeof measure==='function'&&state.active.length>=4){
  const packed=animaPrompt(quietView,{compactActive:true,projectAudience,temporalTravel:memory.temporalTravelEnabled===true})+'\n'+extra;
  if(measure(packed)<measure(normalBase)){base=packed;compactActive=true}
 }
 const beforeHistory=base;
 if(memory.stableConfig?.living===true&&typeof measure==='function'&&state.protectedHistory.length>=4){
  const packed=animaPrompt(quietView,{compactActive,compactHistory:true,projectAudience,temporalTravel:memory.temporalTravelEnabled===true})+'\n'+extra;
  if(measure(packed)<measure(base)){base=packed;compactHistory=true}
 }
 // This is a rendering-only view; audience anchors and replay below still use
 // ALL selected source records, including deferred knowledge and other branches.
 const packedBase=base;
 let compactAudience=false,paletteSaved=0,groupActiveSchemas=false,schemaSavings=0;
 const render=(view,note,opts={})=>animaPrompt(view,{compactActive,compactHistory,compactAudience,groupActiveSchemas,projectAudience,temporalTravel:memory.temporalTravelEnabled===true,...opts})+'\n'+extra+(note?'\n'+note:'');
 let hand=memory.stableConfig?.living===true&&Number.isFinite(projectionBudget)&&typeof measure==='function'&&coveredSources?.size?worldPulseHand(quietView,{budget:projectionBudget,handTarget:projectionHandTarget,coveredAt,projectAudience,query,primary,sceneText,delegatedOutcomeRecall,sourceHighWater:chat.length-1,playerName,journalMatch,journalRank,journalLinguistic,rank,measure,render,original:base,pinnedClosureIds,continuityIds,datedOutcomeIds,occurrences,sharedAllocator}):null;
 if(hand&&compactActive&&projectionBudget>=12000&&hand.diagnostics.mandatory>Math.floor(projectionBudget*.55)+256){
  compactAudience=true;
  const packed=render(hand.view,hand.note);
  if(measure(packed)+128<measure(hand.content)){
   paletteSaved=measure(hand.content)-measure(packed);
   const paletteOriginal=render(quietView,'');
   const revised=worldPulseHand(quietView,{budget:projectionBudget,handTarget:projectionHandTarget,coveredAt,projectAudience,query,primary,sceneText,delegatedOutcomeRecall,sourceHighWater:chat.length-1,playerName,journalMatch,journalRank,journalLinguistic,rank,measure,render,original:paletteOriginal,pinnedClosureIds,continuityIds,datedOutcomeIds,occurrences,sharedAllocator});
   if(revised&&measure(revised.content)<=measure(packed))hand=revised;
   else hand={...hand,content:packed,diagnostics:{...hand.diagnostics,tokens:measure(packed),saved:hand.diagnostics.originalTokens-measure(packed),mandatory:Math.min(hand.diagnostics.mandatory,measure(packed)),mandatoryOverflow:Math.max(0,Math.min(hand.diagnostics.mandatory,measure(packed))-hand.diagnostics.target)}};
  }else compactAudience=false;
 }
 // The same lossless palette encoding is useful BEFORE the first tome.
 // There is no archive hand to reallocate here: test the entire live journal
 // and keep every row, audience, status and source in the compact projection.
 if(!hand&&compactActive&&projectionBudget>=12000){
  compactAudience=true;
  const packed=render(quietView,'');
  const before=measure(base),cost=measure(packed);
  if(cost+128<before){paletteSaved=before-cost;base=packed;}
  else compactAudience=false;
 }
 // Group active rows by their exact field layout only when it materially
 // reduces the already-selected hand. This removes repeated FIELDS headers,
 // never a source, text, status, ID or audience. Historic ordering stays intact.
 if(compactActive&&projectionBudget>=12000){
  groupActiveSchemas=true;
  const packed=render(hand?.view??quietView,hand?.note??''),previous=hand?.content??base;
  const cost=measure(packed),before=measure(previous);
  if(cost+256<before){
   schemaSavings=before-cost;
   // Do not spend the released space on more journal rows. Preserve the
   // exact selected hand and let other memory layers compete for the savings.
   if(hand){const mandatory=measure(render(hand.mandatoryView,hand.mandatoryNote));hand={...hand,content:packed,diagnostics:{...hand.diagnostics,tokens:cost,saved:hand.diagnostics.originalTokens-cost,mandatory,mandatoryOverflow:Math.max(0,mandatory-hand.diagnostics.target)}};}
   else base=packed;
  }else groupActiveSchemas=false;
 }
 // In shared mode the journal first exposes its hard state and the
 // proven lifecycle companions. Optional rows are not pre-reserved.
 const sharedOffer=hand?.sharedOffer??null;
 if(sharedOffer)hand={...sharedOffer.select(sharedOffer.required),sharedOffer};
 const view=hand?.view??quietView;
 if(hand)base=hand.content;
 const dormant=state.protectedHistory.filter(dormantDayObservation),recalledObservations=recallDormantObservations(state,query);
 // Internal only: source/claim anchors let downstream projection avoid
 // accidentally reclassifying restricted claims as public duplicates.
 // The effective audience is used, never the suspect declared list.
 // These provisional anchors prohibit over-disclosure; they grant no rights.
 const anchorMap=new Map(),archiveOutcomeAnchors=[],sourceOK=at=>Number.isInteger(at)&&at>=0&&at<chat.length&&eligible(chat[at])&&timeline.current[at]&&selectedEvidenceRow(chat[at]);
 for(const raw of [...state.active,...state.protectedHistory.filter(r=>r.branch===state.branch)]){
  if(!sourceOK(raw.source))continue;
  const row=projectAudience(raw),created=sourceOK(raw.created)?raw.created:undefined;
  if(row.scope==='UNSPECIFIED'&&!row.audienceWarning)continue;
  // Preserve the full raw proposition as a restriction-only anchor; the
  // redacted view's holders must never become holders of the original.
  const anchor={id:row.id,text:row.audienceWarning?raw.text:row.text,scope:row.audienceWarning?(raw.scope==='HIDDEN'?'HIDDEN':'UNSPECIFIED'):row.scope,known:row.audienceWarning?[]:[...row.known],source:row.source,...(created!==undefined?{created}:{}),...(row.audienceWarning?{audienceDeferred:true}:{})};
  if(row.audienceWarning&&raw.result&&raw.result!==row.result)anchorMap.set(JSON.stringify({...anchor,text:raw.result}),{...anchor,text:raw.result});
  anchorMap.set(JSON.stringify(anchor),anchor);
  // A closure has its own source-time proposition, not the original
  // request text. The archive-copy guard independently checks exact prose.
  if(typeof raw.result==='string'&&raw.result.trim()&&raw.result!==raw.text)
   archiveOutcomeAnchors.push({...anchor,text:raw.result,known:[],requestKnown:row.audienceWarning?[]:[...row.known],outcomeOnly:true,audienceDeferred:true});
 }
 const audienceAnchors=[...anchorMap.values()];
 const audienceDeferred=state.active.filter(r=>projectAudience(r)!==r).length;

 const full=render(view,hand?.note??'',{hints:hints.rows,recalledObservations});
 const metabolism=typeof measure==='function'?{format:compactActive?'columnar':'objects',audienceRefs:compactAudience,audienceRefSavings:paletteSaved,groupActiveSchemas,groupSchemaSavings:schemaSavings,originalTokens:measure(normalBase),tokens:measure(packedBase),saved:Math.max(0,measure(normalBase)-measure(packedBase)),activeRetained:quietView.active.length,protectedHistoryRetained:state.protectedHistory.length-dormant.length,...(hand?{projectedTokens:measure(base)}:{})}:null;
 const veil=typeof measure==='function'?{historyFormat:compactHistory?'columnar':'objects',saved:Math.max(0,measure(beforeHistory)-measure(packedBase)),historicalRetained:state.protectedHistory.length-dormant.length,historicalDeferred:dormant.length,historicalRecallCandidates:recalledObservations.length}:null;
 const deliveredIds=new Set(view.active.map(r=>r.id));
 const archiveLifecycleCatalog=lifecycleCatalog.map(r=>{
  const later=laterObservations.get(r.id);
  return later&&!deliveredIds.has(later.id)&&(!measure||measure(JSON.stringify(later))<=300)?{...r,laterObservation:later}:r;
 });
 // Old closed occurrences remain optional source-cited history. They do
 // not compete by name, become new live duties, or inherit a later result.
 for(const past of occurrences.past){
  const row=projectAudience(past);
  if(!row.audienceWarning&&coveredAt(row.occurrenceStart,state.branch)&&coveredAt(row.occurrenceClosedAt,state.branch)&&coveredAt(row.source,state.branch))archiveLifecycleCatalog.push(row);
 }
 // Current active requests and already delivered closures are origin
 // blockers only. They cannot themselves enter an archive companion.
 for(const raw of [...state.active.filter(r=>['task','thread'].includes(r.kind)&&r.status==='active'),...lifecycleRecall]){
  const row=occurrences.anchor(raw);
  if(!row.occurrenceUnresolved&&occurrenceSourceOK(row.source)&&coveredAt(occurrenceStart(row),state.branch))archiveLifecycleCatalog.push({id:row.id,created:row.created,source:row.source,occurrenceStart:occurrenceStart(row),occurrenceStrict:row.occurrenceStrict===true,occurrenceAnchorOnly:true});
 }
 const requestAnchors=exactRequestAnchors(chat,rows,state,coveredAt,archiveLifecycleCatalog);
 const anchoredCatalog=archiveLifecycleCatalog.map(r=>{const a=requestAnchors.get(occurrenceKey(r));return a?{...r,originalRequestAnchor:a}:r});
 const output={base,full,audienceAnchors,archiveOutcomeAnchors,timeline,lifecycleCatalog:anchoredCatalog,topicDeferredRows:hand?.topicDeferredRows??[],...(awareness?{awareness}:{}),diagnostics:{metabolism,veil,sceneBackground:{classified:scene.backgroundIds.size,deferred:scene.deferredIds.size,delivered:view.active.filter(r=>scene.backgroundIds.has(r.id)).length},coldHand:hand?.diagnostics??null,completedEpisodes:{classified:completed.size,delivered:view.active.filter(r=>completed.has(r.id)).length},socialEpisodes:{classified:social.dated.size,optional:social.optional.size,recurring:socialRecurring,excerpts:view.active.filter(r=>socialExcerpts.has(r.id)).length,delivered:view.active.filter(r=>social.dated.has(r.id)).length},audienceDeferred,lifecycleRecall:{retained:lifecycleRecall.length,ids:lifecycleRecall.map(r=>r.id)},...(awareness?{chronos:{observations:awareness.events.length,subjects:awareness.histories.length,rejected:awareness.rejected,deferred:awareness.deferred,provisional:true}}:{}),incremental,active:state.active.length,archived:state.archived.length,retiredObservations:state.archived.filter(r=>r.archivedReason==='day-observation').length,reviewedClosures,reviewDeferred,reviewedPhysicalStates,physicalReviewDeferred,privateObservationsDeferred:dormant.length,privateObservationRecallCandidates:recalledObservations.length,duplicateSlots:duplicateCandidates(state.active).length,operations:state.applied,errors:state.errors.length,rejectedBlocks:state.errors.filter(e=>!e.partial).length,deferredOperations:state.errors.filter(e=>e.partial).length,recoveredBlocks:state.recoveredBlocks,rejectedAcks:state.rejectedAcks.length,ignoredBranches:state.ignoredBranches?.length??0,eligibleHints:hints.eligible,hints:hints.rows.length,branch:state.branch,day:state.day,time:state.time}};
 if(sharedAllocator){
  if(sharedOffer)output.sharedOffer=sharedOffer;
  const hintIds=new Map(hints.rows.map((h,i)=>['wp-hint:'+i,h])),observationIds=new Map(recalledObservations.map((r,i)=>['wp-observation:'+i,r]));
  const auxItems=[...hintIds].map(([id,h])=>({id,tier:2,score:1,text:h.fact})).concat([...observationIds].map(([id,r])=>({id,tier:2,score:1,text:r.text})));
  output.sharedAuxOffer={layer:'world-pulse-aux',items:auxItems,render:()=>''};
  const selectedAux=ids=>({hints:[...ids].filter(id=>hintIds.has(id)).map(id=>hintIds.get(id)),recalledObservations:[...ids].filter(id=>observationIds.has(id)).map(id=>observationIds.get(id))});
  output.renderShared=(ids,aux)=>{
   const selection=sharedOffer?sharedOffer.select(ids):null;
   return render(selection?.view??view,selection?.note??hand?.note??'',selectedAux(aux));
  };
  output.applyShared=(ids,aux=new Set())=>{
   const selection=sharedOffer?sharedOffer.select(ids):null,v=selection?.view??view,extra=selectedAux(aux);
   output.base=render(v,selection?.note??hand?.note??'',extra);output.full=output.base;
   if(selection)output.topicDeferredRows=selection.topicDeferredRows;
   const cold=selection?{...selection.diagnostics,tokens:measure(output.base),saved:selection.diagnostics.originalTokens-measure(output.base)}:null;
   output.diagnostics={...output.diagnostics,coldHand:cold,metabolism:metabolism?{...metabolism,projectedTokens:measure(output.base)}:null,sceneBackground:{...output.diagnostics.sceneBackground,delivered:v.active.filter(r=>scene.backgroundIds.has(r.id)).length},completedEpisodes:{...output.diagnostics.completedEpisodes,delivered:v.active.filter(r=>completed.has(r.id)).length},socialEpisodes:{...output.diagnostics.socialEpisodes,excerpts:v.active.filter(r=>socialExcerpts.has(r.id)).length,delivered:v.active.filter(r=>social.dated.has(r.id)).length},hints:extra.hints.length,privateObservationRecallCandidates:extra.recalledObservations.length};
  };
 }
 return output;
}
