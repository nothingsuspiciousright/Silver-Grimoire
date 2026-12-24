// Lacuna: question threads are attributed historical observations, never facts.
// Derived from already source-validated active-volume episodes. No provider
// calls, no persistent secondary ledger, no automatic closure or disclosure.
const normalize=s=>String(s??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim();
export function linkLacuna(history,questions=[],{segments=null}={}){
 const groups=new Map(),links=new Map();
 const diagnostics={questions:0,keyedQuestions:0,linkedUpdates:0,unlinkedUpdates:0,ambiguousThreads:0,unverifiedThreads:0,verifiedClosures:0,reviewedClosures:0};
 for(const e of history.episodes){
  if(e.kind==='unresolved')diagnostics.questions++;
  if(!['unresolved','update'].includes(e.kind)||!e.threadKey)continue;
  const segment=segments?.[e.message-1],key=segments?JSON.stringify([e.threadKey,segment??'uncertain:'+e.message]):e.threadKey;
  let g=groups.get(key);
  if(!g){g={key:e.threadKey,questions:[],updates:[]};groups.set(key,g)}
  g[e.kind==='unresolved'?'questions':'updates'].push(e);
 }
 for(const g of groups.values()){
  const key=g.key;
  if(!g.questions.length)continue;
  diagnostics.keyedQuestions++;
  const first=g.questions[0];
  // Reusing a key for another wording/subject is ambiguous: no guessed merge.
  if(g.questions.some(q=>q.subject!==first.subject||normalize(q.text)!==normalize(first.text))){
   diagnostics.ambiguousThreads++;
   for(const q of g.questions)links.set(q.id,{threadKey:key,status:'ambiguous-key',updateCount:0});
   continue;
  }
  const segment=segments?.[first.message-1];
  const sameSegment=message=>!segments||segment!=null&&segments[message-1]===segment;
  const updates=g.updates.filter(u=>u.subject===first.subject&&u.message>first.message&&sameSegment(u.message));
  const info={threadKey:key,status:updates.length?'later-declarations-unreviewed':'last-declared-unanswered',firstMessage:first.message,updateCount:updates.length,
   // Bound the prompt payload. Full declarations remain in verified history.
   recentUpdates:updates.slice(-3).map(u=>({message:u.message,text:u.text,status:'attributed-unreviewed',confirmedKnows:[]}))};
  const matching=questions.filter(q=>['resolved','obsolete'].includes(q.status)&&g.questions.some(e=>sameEvidenceRef(q.source,e.source)&&normalize(q.text).toLowerCase()===normalize(e.text).toLowerCase())&&sameSegment(q.resolution?.message));
  if(matching.length===1){info.status=matching[0].status;info.reviewedAtMessage=matching[0].resolution.message;diagnostics.reviewedClosures++}
  else diagnostics.unverifiedThreads++;
  for(const q of g.questions)links.set(q.id,info);
  for(const u of updates){links.set(u.id,{threadKey:key,status:'linked-proposal',firstMessage:first.message});diagnostics.linkedUpdates++}
 }
 const episodes=history.episodes.map(e=>{
  const link=links.get(e.id);
  if(e.kind==='update'){if(!link)diagnostics.unlinkedUpdates++;return link?{...e,lacuna:link,transitionStatus:'linked-proposal'}:e}
  if(e.kind!=='unresolved')return e;
  return {...e,lacuna:link??{status:'last-declared-unanswered',updateCount:0}};
 });
 return {...history,episodes,unlinkedUpdates:diagnostics.unlinkedUpdates,lacuna:diagnostics};
}

// ASK is the reviewable question ledger of Lacuna. An answer is a narrator
// thread disposition, NOT an approved Genesis/Anima fact or NPC permission.
import {sameEvidenceRef,evidenceRefIndex} from './evidence-sources.js';
import {primaryProse} from './audit-source-packet.js';
import {recapSource} from './recap-source.js';
import {literaryRecap} from '../public/recap-notes.js';
import {restoreDisplayQuote,plainDisplaySpaces} from './auxiliary-display-spaces.js';
import {namedTemporalSegments,potentialNamedTransition} from './psyche-marker-hints.js';

export function lacunaQuestionStatus(q,index,positions=null,segments=null){
 if(!sameEvidenceRef(index.get(q.source?.id),q.source))return 'stale';
 if(q.status==='dismissed')return 'dismissed';
 if(['resolved','obsolete'].includes(q.status)&&sameEvidenceRef(index.get(q.resolution?.source?.id),q.resolution?.source)&&(!positions||positions.get(q.resolution.source.id)>positions.get(q.source.id))&&(!segments||positions&&segments[positions.get(q.source.id)-1]!=null&&segments[positions.get(q.source.id)-1]===segments[positions.get(q.resolution.source.id)-1]))return q.status;
 return 'open';
}
export function projectLacunaQuestions(questions,refs,segments=null){
 const index=evidenceRefIndex(refs),positions=new Map(refs.map((r,i)=>[r.id,i+1]));
 return (questions??[]).map(q=>({...q,status:lacunaQuestionStatus(q,index,positions,segments),message:positions.get(q.source?.id)??q.message,...(q.resolution?{resolution:{...q.resolution,message:positions.get(q.resolution.source?.id)??q.resolution.message}}:{})}));
}
export function collectLacunaQuestions(s,records,refs,volumeId,createdAt=new Date().toISOString(),prepared=null){
 const {index,positions}=prepared??{index:evidenceRefIndex(refs),positions:new Map(refs.map((r,i)=>[r.id,i+1]))};
 for(const r of records??[]){
  if(r.kind!=='unresolved'||r.status!=='attributed'||typeof r.id!=='string'||!r.threadKey||!sameEvidenceRef(index.get(r.source?.id),r.source)||typeof r.text!=='string'||!r.text.trim())continue;
  const existing=s.questions.find(q=>sameEvidenceRef(q.source,r.source)&&normalize(q.text).toLowerCase()===normalize(r.text).toLowerCase());
  if(existing){if(!existing.threadKey)existing.threadKey=r.threadKey;continue}
  if(s.questions.some(q=>q.threadKey===r.threadKey&&normalize(q.text).toLowerCase()===normalize(r.text).toLowerCase()&&lacunaQuestionStatus(q,index)!=='stale'))continue;
  s.questions.push({id:r.id,text:r.text,source:r.source,message:positions.get(r.source.id),origin:'model',volumeId,threadKey:r.threadKey,createdAt,status:'open'});
 }
}
// Older volumes may already have source-bound keyed Psyche questions.
 // Surface them in the same ledger without recompressing or modifying prose.
export function backfillLacunaQuestions(s,refs){
 let prepared;
 for(const v of s.volumes??[]){
  const records=(v.psyche?.records??[]).filter(r=>r.kind==='unresolved'&&r.threadKey&&v.source?.some(x=>sameEvidenceRef(x,r.source)));
  if(records.length){prepared??={index:evidenceRefIndex(refs),positions:new Map(refs.map((r,i)=>[r.id,i+1]))};collectLacunaQuestions(s,records,refs,v.id,v.approvedAt??v.createdAt??'',prepared);}
 }
 return s;
}
const questionStop=new Set(['the','what','when','where','will','would','could','does','did','has','have','and','for','with','from','about','again','how','whether','her','his','their','she','him','that','this','after','before','into','who','why','which','was','were','can','not','but','are','they','their']);
const questionWords=s=>new Set(normalize(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(w=>!questionStop.has(w))??[]);
const eligible=row=>row&&!row.is_system&&!row.is_hidden&&row.extra?.type!=='narrator'&&row.extra?.excludeFromContext!==true&&row.extra?.exclude_from_context!==true&&row.worldPulseSwipeMismatch!==true&&(!Array.isArray(row.swipes)||!row.swipes.length||row.swipes[row.swipe_id??0]===row.mes);
function questionEvidenceText(row,kind){
 if(!eligible(row))return '';
 if(kind==='original')return primaryProse(row);
 const r=recapSource(row);return row.is_user||r.fallback?'':literaryRecap(r.text).trim();
}
// Bounded local retrieval for legacy questions already answered in previous
// volumes. Scores are only source-selection hints; no local semantic closure.
export function createQuestionReview(questions,from,rowIds,cycle=0,{segments=null}={}){
 const positions=new Map(rowIds.map((id,i)=>[id,i+1]));
 const open=(questions??[]).filter(q=>(q.status??'open')==='open'&&positions.has(q.source?.id)&&positions.get(q.source.id)<=from&&(!segments||segments[positions.get(q.source.id)-1]!=null));
 const offset=open.length>60?(Math.max(0,cycle)*60)%open.length:0;
 const selected=[...open.slice(offset),...open.slice(0,offset)].slice(0,60);
 const entries=selected.map(q=>({id:q.id,message:positions.get(q.source.id),text:q.text,words:questionWords(q.text),hits:[]}));
 return {
  visit(message,row){
   if(!entries.length||!eligible(row))return;
   const rough=questionWords(row.mes);
   const relevant=entries.filter(q=>message>q.message&&(!segments||segments[message-1]!=null&&segments[message-1]===segments[q.message-1])&&[...q.words].filter(w=>rough.has(w)).length>=2);
   if(!relevant.length)return;
   const recap=questionEvidenceText(row,'recap'),sourceKind=recap?'recap':'original',text=recap||questionEvidenceText(row,'original');
   if(!text)return;
   const words=questionWords(text);
   for(const q of relevant){
    const matched=[...q.words].filter(w=>words.has(w));if(matched.length<2)continue;
    const score=matched.length;
    if(q.hits.length>=2&&score<q.hits.at(-1).score)continue;
    const lower=text.toLowerCase(),anchor=matched.sort((a,b)=>b.length-a.length)[0],at=lower.indexOf(anchor);
    const begin=Math.max(0,Math.min(Math.max(0,text.length-1500),at-450));
    q.hits.push({score,message,source:{id:row._memoryRef.id,hash:row._memoryRef.hash},sourceKind,text:text.slice(begin,begin+1500)});
    q.hits.sort((a,b)=>b.score-a.score||b.message-a.message);q.hits=q.hits.slice(0,2);
   }
  },
  packet(){
   const history=new Map();let bytes=0;
   for(const q of entries)for(const hit of q.hits){
    if(history.has(hit.message)||bytes+hit.text.length>24000)continue;
    const {score,...record}=hit;history.set(hit.message,record);bytes+=hit.text.length;
   }
   return {openQuestions:entries.map(({id,message,text})=>({id,message,text})),questionHistory:[...history.values()].sort((a,b)=>a.message-b.message)};
  }
 };
}
// Bind only to the exact frozen packet supplied in the existing volume call.
// Current records use the draft's own ref list; historical hints include refs.
export function bindQuestionUpdates(messages,from,refs,updates){
 let packet;try{packet=JSON.parse(messages?.[1]?.content??'null')}catch{return []}
 if(!Array.isArray(packet?.openQuestions)||!Array.isArray(updates))return [];
 const ids=new Set(packet.openQuestions.map(q=>q.id)),out=[];
 for(const u of updates){
  if(!ids.has(u?.id)||typeof u.quote!=='string'||!u.quote.trim()||!['resolved','obsolete'].includes(u.status))continue;
  const record=packet.records?.find(r=>r.message===u.message);
  const historic=packet.questionHistory?.find(r=>r.message===u.message);
  const found=record??historic,source=record?refs[u.message-from]:historic?.source;
  if(!source||!found?.text||!plainDisplaySpaces(found.text).includes(plainDisplaySpaces(u.quote)))continue;
  out.push({...u,source:{id:source.id,hash:source.hash},sourceKind:found.sourceKind});
 }
 return out;
}
// Validate both origin and later closure against active refs. A model may
// classify the thread but never make a claim solely from a recap annotation.
export async function applyQuestionUpdates(s,updates,refs,read,volumeId){
 const index=evidenceRefIndex(refs),positions=new Map(refs.map((r,i)=>[r.id,i+1])),seen=new Set(),results=[];
 if(!Array.isArray(updates)||!updates.length)return results;
 // Frozen active sources are read at most once, only while a volume's
 // existing question verdicts are being applied (not on each RP turn).
 // A branch switch or ambiguous source gap cannot resolve a prior question.
 const cache=new Map();
 const load=async i=>{if(!cache.has(i))cache.set(i,await read(refs[i]));return cache.get(i)};
 const requested=updates.slice(0,60).flatMap(u=>{const q=s.questions.find(q=>q.id===u?.id);return q?[{u,q}]:[]});
 const highest=Math.min(refs.length,Math.max(0,...requested.flatMap(({u,q})=>[Number.isSafeInteger(u?.message)?u.message:0,positions.get(q.resolution?.source?.id)??0])));
 const earliest=Math.min(highest,...requested.map(({q})=>positions.get(q.source?.id)??highest));
 if(!highest||earliest<1)return results;
 let rows=[];
 try{
  for(let i=earliest-1;i<highest;i++)rows.push(await load(i));
  // A named switch must be validated in the whole selected prefix: the
  // opening branch and exact World Pulse evidence can predate this question.
  if(earliest>1&&rows.some(potentialNamedTransition)){
   const prefix=[];for(let i=0;i<earliest-1;i++)prefix.push(await load(i));
   rows=prefix.concat(rows);
  }
 }catch{return results}
 const segments=Array(highest-rows.length).fill(null).concat(namedTemporalSegments(rows));
 for(const u of Array.isArray(updates)?updates.slice(0,60):[]){
  const q=s.questions.find(x=>x.id===u?.id);
  if(!q||seen.has(q.id)||lacunaQuestionStatus(q,index,positions,segments)!=='open'||!['resolved','obsolete'].includes(u.status)||typeof u.answer!=='string'||!u.answer.trim()||u.answer.length>1000||typeof u.quote!=='string'||!u.quote.trim()||u.quote.length>16000||!['original','recap'].includes(u.sourceKind)||!sameEvidenceRef(index.get(u.source?.id),u.source)||positions.get(u.source.id)!==u.message||u.message<=positions.get(q.source.id)||segments[positions.get(q.source.id)-1]==null||segments[positions.get(q.source.id)-1]!==segments[u.message-1])continue;
  let quote;try{const row=await load(u.message-1),text=questionEvidenceText(row,u.sourceKind);quote=restoreDisplayQuote(text,u.quote,{normalized:true})}catch{continue}
  if(!quote)continue;
  seen.add(q.id);
  q.status=u.status;q.resolution={answer:u.answer.trim(),quote,message:u.message,source:u.source,sourceKind:u.sourceKind,volumeId,closedAt:new Date().toISOString()};
  results.push({id:q.id,status:u.status,reason:'Lacuna thread disposition from later source #'+u.message});
 }
 return results;
}
export const LACUNA_REVIEW_RULES='\nLacuna review: openQuestions lists existing open narrative questions with exact IDs and origin message numbers. Review them against genuinely later played events in records and optional questionHistory (older relevant source excerpts). Do not copy existing questions into questions again, including those answered in this volume. For each explicitly answered or genuinely obsolete question, add questionUpdates:[{"id":"exact supplied question ID","status":"resolved or obsolete","answer":"concise English answer or concrete reason the premise no longer matters","message":123,"quote":"short exact sufficient contiguous words from the later supplied source text"}]. Omit still-open or uncertain questions. Resolved requires actual answer, obsolete requires an explicit event invalidating the premise, not elapsed time, silence, speculation, prediction or recency. Never treat an unrelated event, another timeline, hidden annotation or mere rumor as resolution. Only choose supplied message numbers later than the question; quote from records.text or questionHistory.text (not an earlier archive summary or a technical annotation). Keep answers narrator-only, not independent facts or knowledge grants. Question review is auxiliary; do not invent an answer for coverage. Keep new questions consequential and unresolved; omit routine anticipation or already answered questions. A keyed unresolved Psyche annotation in the new volume is already tracked by Lacuna, so do not duplicate it in questions. If no qualifying updates, questionUpdates:[] is valid.';
