import {lineageContains} from './world-pulse/fork-lineage.mjs';
// Chronos: source-bound evidence of awareness, never inferred acquisition dates.
import {createHash} from 'node:crypto';
import {evidenceRefIndex,evidenceRefsValid,verifyEvidenceBundle,eligibleEvidenceRow} from './evidence-sources.js';
import {primaryProse} from './audit-source-packet.js';
import {awarenessAuditLocators} from './world-pulse/anima.mjs';
export const CHRONOS_RULES='Historical narrator context only: no heading (including Entities), ordinary narrative, recalled excerpt or unresolved thread grants character knowledge. Preserve who knew what at each cited event; do not backdate later disclosures. Explicit original permission evidence takes precedence. A proof message establishes awareness by that source, not necessarily first acquisition. Unknown permissions remain unknown; never infer publicity from missing secret labels. In close relationships, distinguish what a character explicitly learned from what they only observed, believed or suspected. A relationship, shared experience or narrator access alone does not establish knowledge of a partner’s unstated preferences.';
export const CHRONOS_PROJECTION='Narrator history, not disclosure. No section grants knowledge. Do not backdate later awareness; uncertain permissions stay unknown.';
export const CHRONOS_SYNTHESIS=' '+CHRONOS_RULES+' In Entities include only nonrestricted identity details. Even if an ordinary source repeats a restricted claim, do not present it as public. Omit restricted contents retained separately; describe the disclosure event without restating the secret. If permissions are unclear, use a neutral source reference, not a new assertion of knowledge.';
// Provenance floor shared by original awareness intake and replay. A source
// hash only identifies the selected message; it does not prove that the
// message is eligible in-world prose or that its alternate matches.
export function eligibleAwarenessRow(row){
 return !!(eligibleEvidenceRow(row)&&!row.is_hidden&&row.extra?.type!=='narrator'&&row.worldPulseSwipeMismatch!==true&&typeof row.mes==='string'&&(!Array.isArray(row.swipes)||!row.swipes.length||row.swipes[row.swipe_id??0]===row.mes));
}
const proseWords=text=>String(text??'').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
// Chronos follows the living, verified-history path (epochs OR Deep Archive),
// not the optional external archive retrieval switch alone.
export const chronosEnabled=s=>s?.mode==='chronicle'&&s.memoryPaused!==true&&s.stableConfig?.living===true&&(s.stableConfig?.enabled===true||s.epochConfig?.enabled===true)&&s.worldPulseEnabled!==false&&s.evidenceConfig?.anima!==false;
const namedIn=(text,name)=>{
 const words=proseWords(name).join(' ');
 return !!words&&(' '+proseWords(text).join(' ')+' ').includes(' '+words+' ');
};
// The public candidate's knows array must stay empty. Offer at most two
// canonical subjects traceable to a single exact original quotation and the
// candidate assertion. Registry names are only proposed subjects, not proof.
export function originAwarenessSubjects(candidate,row,registry=[]){
 if(!awarenessAuditTarget(candidate)||candidate.knows?.length||!eligibleAwarenessRow(row)||typeof candidate.quote!=='string'||candidate.quote.length<12||candidate.quote.length>480||!primaryProse(row).includes(candidate.quote))return [];
 if(/\[(?:MEANWHILE|FLASHBACK|DREAM|ALTERNATE|INTERLUDE|POV CHANGE)\b/iu.test(primaryProse(row))||/<!--SC_WORLD_DELTA[\s\S]*?"op"\s*:\s*"BRANCH"/u.test(row.mes))return [];
 const all=registry.filter(e=>e&&typeof e.id==='string'&&e.id).map(e=>({id:e.id,names:[...new Set([e.en,e.ru].filter(n=>typeof n==='string'&&n.trim()===n&&n.length>=3&&n.length<=120))]}));
 const owners=new Map();
 for(const e of all)for(const n of e.names){const k=proseWords(n).join(' ');if(!owners.has(k))owners.set(k,new Set());owners.get(k).add(e.id);}
 const out=[],seen=new Set();
 for(const e of all){
  if(seen.has(e.id)||!e.names.some(n=>owners.get(proseWords(n).join(' '))?.size===1&&namedIn(candidate.text,n)))continue;
  const n=e.names.find(n=>owners.get(proseWords(n).join(' '))?.size===1&&namedIn(candidate.quote,n)&&originalAwarenessProof(row,n,candidate.quote));
  if(n){seen.add(e.id);out.push(n);if(out.length===2)break;}
 }
 return out;
}

// This is deliberately not a semantic classifier. Reject a bare name (or
// a name with punctuation), or an ambiguous repeated passage. An actual
// disclosure, observation, reading or belief still needs the existing audit.
export function originalAwarenessProof(row,subject,quote){
 if(!eligibleAwarenessRow(row)||typeof quote!=='string'||!quote.trim()||quote.length>16000)return false;
 const terms=proseWords(quote),name=proseWords(subject);
 if(terms.length<2||name.length&&terms.every(t=>name.includes(t)))return false;
 // Narrow presence-only locators are not proof of perception. Do not try
 // to infer semantics from arbitrary surrounding narrative or alias sets.
 const literal=terms.join(' '),actor=name.join(' ');
 if(actor&&literal.startsWith(actor+' ')&&/^(?:(?:was|is) (?:there|present|nearby|in the room|in the hallway)|(?:stood|sat) (?:there|nearby)|(?:был|была|находился|находилась|стоял|стояла|сидел|сидела) (?:там|рядом|поблизости|в комнате|в коридоре))$/u.test(literal.slice(actor.length+1)))return false;
 // Legacy untagged messages can contain bracketed pose telemetry or
 // incomplete technical blocks. Never mistake these for story evidence.
 const prose=primaryProse(row);
 const at=prose.indexOf(quote);
 if(at<0||prose.indexOf(quote,at+1)>=0)return false;
 const pose=/\[CURRENT[\s\u2800]+POSES[\s\u2800]+AND[\s\u2800]+PHYSICAL[\s\u2800]+CONTACT\][\s\S]*?(?:\[\/CURRENT[\s\u2800]+POSES[\s\u2800]+AND[\s\u2800]+PHYSICAL[\s\u2800]+CONTACT\]|$)/giu;
 for(const m of prose.matchAll(pose))if(at<m.index+m[0].length&&at+quote.length>m.index)return false;
 return !/<!--[\s\S]*?SC_(?:WORLD_DELTA|MEMORY)\b/iu.test(prose);
}
export function knowledgeEvidence(f,rowMap){
 if(!f?.hidden)return '';
 const names=Array.isArray(f.knows)?f.knows:[];
 if(!names.length)return '';
 const proofs=Array.isArray(f.permissionProof)?f.permissionProof:[];
 const dates=names.flatMap(name=>{
  const p=proofs.find(x=>x.name===name),r=rowMap.get(p?.source?.id);
  return r&&r.hash===p.source.hash&&Number.isSafeInteger(r.index)&&originalAwarenessProof(r.row,name,p.quote)?[name+' by m'+(r.index+1)]:[];
 });
 // Missing dates have the same explicit meaning in the shared verified-memory
 // header; repeating that sentence for every historical secret wastes budget.
 return dates.length?' · AWARENESS EVIDENCE: '+dates.join('; '):'';
}
// Narrow lexical warning, not a semantic privacy classifier. No automatic
// rewriting, declassification, permission grants, or paid review.
const words=s=>String(s??'').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
function windows(s,n=6){
 const w=words(s),out=new Set();for(let i=0;i+n<=w.length;i++)out.add(w.slice(i,i+n).join(' '));return out;
}
export function epochKnowledgeReview(snapshot,synthesis,facts=[],refs=[]){
 const phrases=new Set(),ids=new Set((snapshot?.source??[]).map(r=>r.id)),index=evidenceRefIndex(refs);
 for(const p of snapshot?.partitions??[])for(const pin of p.pins??[])for(const w of windows(pin.text))phrases.add(w);
 for(const f of facts){
  if(!f.hidden||!ids.has(f.source?.id)||!evidenceRefsValid(f,index))continue;
  for(const w of windows(f.text))phrases.add(w);
 }
 const lines=String(synthesis??'').split(/\r?\n/),matches=[];
 for(let i=0;i<lines.length;i++){
  if([...windows(lines[i])].some(w=>phrases.has(w)))matches.push(i+1);
 }
 return {version:1,matchedLines:matches.slice(0,40),matches:matches.length,method:'exact-six-word-overlap',semanticReview:false};
}

// Individual Awareness, stage 1: replay independently reviewed, version-bound
// observations. This is a pure projection, not an extractor, semantic auditor,
// or permission grant. Existing HIDDEN/KNOWS and all stored records are untouched.
// A later source can establish awareness of an earlier claim without moving
// that claim's primary source. A changed claim has a different version key.
export function awarenessVersion(f){
 if(!f||!['genesis','anima'].includes(f.kind)||!['current','meanwhile'].includes(f.scope)||f.sourceBasis==='recap'||typeof f.id!=='string'||!f.id.trim()||typeof f.text!=='string'||!f.text.trim()||typeof f.source?.id!=='string'||!f.source.id||typeof f.source?.hash!=='string'||!f.source.hash)return null;
 return createHash('sha256').update(JSON.stringify([f.id,f.kind,f.category??null,f.scope,f.text,f.slot??null,f.sourceMode??null,f.source.id,f.source.hash])).digest('hex');
}
const awarenessBases=new Map([
 ['known',new Set(['experienced','observed','told','overheard','read','confirmed-unspecified'])],
 ['belief',new Set(['told','overheard','read','inferred','explicit-belief'])],
 ['suspicion',new Set(['inferred','explicit-suspicion'])],
 ['unavailable',new Set(['explicit-memory-loss','explicit-forgetting'])]
]);
// Events must have been semantically reviewed upstream against original prose.
// Exact quotation here proves provenance only, not the meaning of a passage.
// Subject is an exact, upstream-resolved identifier; never merge aliases here.
// A missing observation means unknown, not ignorance; same-message conflicting
// observations are ambiguous, not resolved by input array order.
export function replayIndividualAwareness(records,events,rowMap,{through=Infinity}={}){
 const targets=new Map(),ambiguous=new Set(),histories=new Map(),rejected=[],deferred=[];
 for(const f of records??[]){
  const version=awarenessVersion(f);
  if(!version||!verifyEvidenceBundle(f,rowMap)||!eligibleAwarenessRow(rowMap.get(f.source.id)?.row))continue;
  if(targets.has(version))ambiguous.add(version);
  else targets.set(version,{record:f,index:rowMap.get(f.source.id).index});
 }
 for(const version of ambiguous)targets.delete(version);
 const seen=new Set();
 for(const [i,e] of (events??[]).entries()){
  const target=targets.get(e?.version),hit=rowMap.get(e?.source?.id);
  let reason=null;
  if(!target)reason='unverified-or-ambiguous-record-version';
  else if(typeof e.subject!=='string'||!e.subject.trim()||e.subject!==e.subject.trim()||e.subject.length>200||!awarenessBases.get(e.state)?.has(e.basis))reason='invalid-observation';
  else if(!hit||hit.hash!==e.source.hash||!Number.isSafeInteger(hit.index)||!originalAwarenessProof(hit.row,e.subject,e.quote))reason='invalid-original-source';
  else if(hit.index<target.index)reason='before-claim-source';
  if(reason){rejected.push({index:i,reason});continue;}
  if(hit.index>through){deferred.push(i);continue;}
  const key=JSON.stringify([e.version,e.subject]),identity=JSON.stringify([key,e.state,e.basis,e.source.id,e.source.hash,e.quote]);
  if(seen.has(identity))continue;
  seen.add(identity);
  const history=histories.get(key)??{version:e.version,recordId:target.record.id,subject:e.subject,observations:[]};
  history.observations.push({state:e.state,basis:e.basis,source:{id:e.source.id,hash:e.source.hash},message:hit.index+1,quote:e.quote});
  histories.set(key,history);
 }
 const result=[...histories.values()].sort((a,b)=>a.version.localeCompare(b.version)||a.subject.localeCompare(b.subject));
 for(const h of result){
  h.observations.sort((a,b)=>a.message-b.message||a.state.localeCompare(b.state)||a.basis.localeCompare(b.basis)||a.quote.localeCompare(b.quote));
  const last=h.observations.at(-1),atLast=h.observations.filter(o=>o.message===last.message);
  h.current={state:atLast.every(o=>o.state===last.state)?last.state:'uncertain',message:last.message,bases:[...new Set(atLast.map(o=>o.basis))].sort()};
 }
 return {histories:result,rejected,deferred};
}

// Stage 2: optional individual-awareness evidence accompanies a normal
// factual audit. A bad observation is not a bad fact verdict.
export function parseAwarenessProofs(value){
 if(!Array.isArray(value)||value.length>12)return [];
 return value.filter(p=>p&&typeof p.subject==='string'&&p.subject.trim()&&p.subject===p.subject.trim()&&p.subject.length<=200&&awarenessBases.get(p.state)?.has(p.basis)&&Number.isSafeInteger(p.message)&&p.message>=1&&typeof p.quote==='string'&&p.quote.trim()&&p.quote.length<=16000).map(({subject,state,basis,message,quote})=>({subject,state,basis,message,quote}));
}
// Persist only observations for an unchanged, approved nonsecret claim.
// Privacy review remains completely separate. Newly disclosed secrets,
// different claim versions and retrospective updates use a later stage.
// Recheck exact active sources on the server, after the packet-level check.
export async function bindAuditedAwareness(candidate,approved,value,refs,read,registry=[]){
 const version=awarenessVersion(approved);
 if(!version||candidate.hidden||approved.hidden||approved.scope!=='current'||approved.sourceMode||approved.sourceBasis||approved.uncertainty||approved.historyOnly||approved.lifecycle||awarenessVersion(candidate)!==version)return [];
 const legacy=!!candidate.knows?.length;
 const primary=refs.findIndex(r=>r.id===approved.source.id&&r.hash===approved.source.hash);
 if(primary<0)return [];
 const index=evidenceRefIndex(refs),primaryRow=await read(refs[primary]);
 if(!eligibleAwarenessRow(primaryRow)||typeof approved.quote!=='string'||!approved.quote.trim()||!primaryProse(primaryRow).includes(approved.quote))return [];
 const subjects=new Set(legacy?candidate.knows:originAwarenessSubjects(candidate,primaryRow,registry.filter(e=>!e.source||evidenceRefsValid(e,index))));
 if(!subjects.size)return [];
 const out=[],seen=new Set(),reviewedSubjects=new Set();
 for(const p of parseAwarenessProofs(value)){
  if(!subjects.has(p.subject)||p.message<primary+1||p.message>refs.length||!legacy&&(p.message!==primary+1||reviewedSubjects.has(p.subject)||!namedIn(p.quote,p.subject)||p.quote.length>480))continue;
  const ref=refs[p.message-1],unique=index.get(ref?.id);
  if(!unique||unique.hash!==ref.hash)continue;
  const row=await read(ref);
  if(!originalAwarenessProof(row,p.subject,p.quote))continue;
  const event={version,subject:p.subject,state:p.state,basis:p.basis,source:{id:ref.id,hash:ref.hash},quote:p.quote};
  const key=JSON.stringify(event);
  if(!seen.has(key)){seen.add(key);out.push(event);reviewedSubjects.add(p.subject)}
 }
 return out;
}

// Stage 3: collect provisional annotations from committed World Pulse journal
// transactions. The active selected text, not a delta or recap, supplies proof.
// Never promote these to the independently audited awareness ledger.
export function collectLivingAwareness(records,rows,state,rowMap){
 const empty={events:[],histories:[],reviewedHistories:[],versions:[],rejected:0,deferred:0};
 if(!Array.isArray(state?.history))return empty;
 const transitions=state.history.filter(e=>e.op==='BRANCH'&&Number.isSafeInteger(e.source)).sort((a,b)=>a.source-b.source);
 const branchAt=index=>{
  let lo=0,hi=transitions.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(transitions[mid].source<=index)lo=mid+1;else hi=mid;}
  if(lo&&transitions[lo-1].source===index)return null;
  return lo?transitions[lo-1].branch:'main';
 };
 const sameBranch=hit=>hit&&lineageContains(state.forks,state.branch,branchAt(hit.index),hit.index);
 const selected=hit=>eligibleAwarenessRow(hit?.row);
 const targets=records.filter(f=>{
  const hit=rowMap.get(f.source?.id);
  return f.hidden===false&&f.scope==='current'&&!f.sourceMode&&!f.sourceBasis&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&awarenessVersion(f)&&sameBranch(hit)&&selected(hit)&&typeof f.quote==='string'&&f.quote.trim()&&primaryProse(hit.row).includes(f.quote)&&verifyEvidenceBundle(f,rowMap)?.every(p=>lineageContains(state.forks,state.branch,branchAt(p.number-1),p.number-1));
 });
 const counts=new Map();
 for(const f of targets){const version=awarenessVersion(f);counts.set(version,(counts.get(version)??0)+1);}
 const versions=[...counts].filter(([,n])=>n===1).map(([v])=>v);
 const audited=targets.flatMap(f=>Array.isArray(f.individualAwareness)?f.individualAwareness.filter(e=>e?.version===awarenessVersion(f)&&sameBranch(rowMap.get(e.source?.id))&&selected(rowMap.get(e.source?.id))):[]);
 // Empty ledgers need no second full pass over verified sources.
 const reviewed=audited.length?replayIndividualAwareness(targets,audited,rowMap):{histories:[],rejected:[],deferred:[]};
 const events=[];let rejected=0,deferred=0;
 for(const j of state.history){
  if(j.op!=='AWARENESS')continue;
  if(!lineageContains(state.forks,state.branch,branchAt(j.source),j.source)){deferred++;continue;}
  const o=j.observation,source=rows[j.source]?._memoryRef,hit=rowMap.get(source?.id);
  if(!o||!source||!hit||hit.index!==j.source||hit.hash!==source.hash||branchAt(j.source)!==state.branch||rows[j.source].is_user||rows[j.source].worldPulseSwipeMismatch===true||!parseAwarenessProofs([{...o,message:j.source+1}]).length){rejected++;continue;}
  events.push({version:o.version,subject:o.subject,state:o.state,basis:o.basis,source:{id:source.id,hash:source.hash},quote:o.quote});
 }
 const replay=events.length?replayIndividualAwareness(targets,events,rowMap):{histories:[],rejected:[],deferred:[]};
 const invalid=new Set(replay.rejected.map(r=>r.index));
 return {events:events.filter((_,i)=>!invalid.has(i)),histories:replay.histories,reviewedHistories:reviewed.histories,versions,rejected:rejected+invalid.size,deferred:deferred+replay.deferred.length,reviewedRejected:reviewed.rejected.length};
}

// Stage 4: decorate only an exact, already-selected fact line. No fact text,
// quotation, audience or association path is rewritten. Observations travel
// with the assertion version, never with a different, similar proposition.
export const AWARENESS_PROJECTION_RULES='[CHRONOS · individual awareness] Reviewed observations establish a character’s awareness as of the cited source, not first acquisition or permanent knowledge. Missing names mean unknown, not ignorance or universal knowledge. Distinguish knowledge, belief, suspicion and unavailable memory; do not confuse them with objective fact. Later original story evidence takes precedence. Provisional observations are unreviewed hints, not permission; require original story evidence and do not infer disclosure. Preserve HIDDEN rules. Knowing a partner well does not establish awareness of their unstated wishes; private disclosures remain limited to their evidenced audience. For a tracked version, only if this reply actually establishes a material change of awareness, optionally include {"op":"AWARENESS","version":"exact supplied version","subject":"exact character name","state":"known","basis":"told","quote":"short exact contiguous original prose from this reply"} in the existing SC_WORLD_DELTA array, even if no other state changes. Up to four; no invented names, quotes, reactions or changes. Allowed state/basis pairs: known/experienced,observed,told,overheard,read,confirmed-unspecified; belief/told,overheard,read,inferred,explicit-belief; suspicion/inferred,explicit-suspicion; unavailable/explicit-memory-loss,explicit-forgetting. Omit if uncertain.';
// Exact character-name cues are retrieval hints, never evidence of presence,
// identity, shared experience or ignorance. No alias guessing.
export function awarenessSceneScores(records,awareness,sceneText){
 const out=new Map(),text=String(sceneText??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 if(!text||!awareness?.reviewedHistories?.length)return out;
 const byVersion=new Map(records.map(r=>[awarenessVersion(r.f),r.id]));
 for(const h of awareness.reviewedHistories){
  const name=String(h.subject??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim(),id=byVersion.get(h.version);
  if(id&&name.length>=2&&(' '+text+' ').includes(' '+name+' ')&&['known','belief','suspicion'].includes(h.current.state))out.set(id,{score:1.25,family:'individual-awareness'});
 }
 return out;
}
// Recall an older, verified mutable proposition only alongside the exact
// later public state. Do not resurrect closed, conflicting, restricted or
// stale slots, or infer that someone has not learned the new state.
export function historicalAwarenessRecords(historical,activeRecords,awareness,sceneText,{blockedSlots=[],rowMap=new Map()}={}){
 const blocked=new Set(blockedSlots),bySlot=new Map(),reviewed=new Map(),allowed=new Set(awareness?.versions??[]),lineCounts=new Map();
 for(const r of activeRecords){
  lineCounts.set(r.line,(lineCounts.get(r.line)??0)+1);
  if(r.f.kind==='anima'&&r.f.slot){const list=bySlot.get(r.f.slot)??[];list.push(r);bySlot.set(r.f.slot,list);}
 }
 for(const h of awareness?.reviewedHistories??[]){const list=reviewed.get(h.version)??[];list.push(h);reviewed.set(h.version,list);}
 const fold=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const scene=' '+fold(sceneText)+' ',mentioned=h=>{const name=fold(h.subject);return name.length>=2&&scene.includes(' '+name+' ');};
 if(!scene.trim())return [];
 const candidates=[];
 for(const f of historical){
  const version=awarenessVersion(f);
  if(f.kind!=='anima'||!f.slot||blocked.has(f.slot)||!awarenessAuditTarget(f)||!allowed.has(version)||!reviewed.has(version))continue;
  const peers=bySlot.get(f.slot)??[],current=peers[0],oldIndex=rowMap.get(f.source?.id)?.index;
  if(peers.length!==1||!awarenessAuditTarget(current.f)||!allowed.has(awarenessVersion(current.f))||!Number.isInteger(oldIndex)||current.index<=oldIndex||current.f.text===f.text||lineCounts.get(current.line)!==1)continue;
  const previous=reviewed.get(version).filter(h=>mentioned(h)&&['known','belief','suspicion'].includes(h.current.state));
  if(!previous.length)continue;
  const latest=reviewed.get(awarenessVersion(current.f))??[];
  const relevant=previous.filter(h=>!latest.some(n=>n.subject===h.subject&&n.current.state==='known'&&n.current.message>=h.current.message));
  if(!relevant.length)continue;
  const line='HISTORICAL ANIMA · '+f.slot+' · as of m'+(oldIndex+1)+' · '+f.text;
  if(/[\r\n]/u.test(line))continue;
  candidates.push({id:f.id,f,line,requiresLine:current.line,last:relevant.reduce((n,h)=>Math.max(n,h.current.message),0)});
 }
 return candidates.sort((a,b)=>b.last-a.last||a.id.localeCompare(b.id)).slice(0,8);
}
export function prepareAwarenessProjection(records,awareness,{scores=new Map(),maxCandidates=32}={}){
 if(!awareness?.versions?.length)return [];
 const allowed=new Set(awareness.versions),reviewed=new Map(),provisional=new Map(),lineCounts=new Map();
 for(const [items,map] of [[awareness.reviewedHistories??[],reviewed],[awareness.histories??[],provisional]])for(const h of items){if(!map.has(h.version))map.set(h.version,[]);map.get(h.version).push(h);}
 for(const r of records)lineCounts.set(r.line,(lineCounts.get(r.line)??0)+1);
 const compact=h=>[h.subject,h.current.state,'m'+h.current.message,h.current.bases.join('/')];
 const result=[];
 for(const r of records){
  const version=awarenessVersion(r.f);
  if(!allowed.has(version)||r.f.hidden||typeof r.line!=='string'||!r.line||/[\r\n]/u.test(r.line)||lineCounts.get(r.line)!==1)continue;
  const known=reviewed.get(version)??[],pending=provisional.get(version)??[],score=scores.get(r.id)??0;
  if(!known.length&&!pending.length&&score<3.5)continue;
  const bySubject=new Map(known.map(h=>[h.subject,h.current.message]));
  const newer=pending.filter(h=>h.current.message>(bySubject.get(h.subject)??0));
  // Never silently send a partial audience list: if a whole entry is too
  // expensive the bounded renderer defers it and retains original records.
  const suffix=' · CHRONOS '+JSON.stringify({version,reviewed:known.map(compact),...(newer.length?{provisional:newer.map(compact)}:{})});
  result.push({id:r.id,line:r.line,suffix,version,reviewed:known.length,provisional:newer.length,score,...(r.requiresLine?{requiresLine:r.requiresLine}:{})});
 }
 return result.sort((a,b)=>Number(!!(b.reviewed||b.provisional))-Number(!!(a.reviewed||a.provisional))||b.score-a.score||a.id.localeCompare(b.id)).slice(0,maxCandidates);
}
export function renderAwarenessProjection(content,candidates,{measure,budget=0,maxExtra=Infinity,maxRecords=8}={}){
 const cap=Math.max(0,Math.min(800,Math.floor(budget*.04),Math.floor(maxExtra)));
 if(!cap||!candidates.length||typeof measure!=='function')return {content,ids:[],tokens:0};
 const lines=content.split('\n'),present=new Map();
 for(const [i,line] of lines.entries())if(!present.has(line))present.set(line,i);
 const start=measure(AWARENESS_PROJECTION_RULES+'\n[/CHRONOS]\n'),ids=[],historical=[];let cost=start;
 if(cost>cap)return {content,ids,tokens:0};
 for(const r of candidates){
  if(ids.length>=maxRecords||(r.requiresLine?!present.has(r.requiresLine):!present.has(r.line)))continue;
  const historicalLine=r.requiresLine?'\n'+r.line+r.suffix:'';
  const size=measure(r.requiresLine?historicalLine:r.suffix)+(r.requiresLine&&!historical.length?measure('[CHRONOS HISTORICAL · superseded states, not current truth; knowledge of a later version is unknown unless established]\n[/CHRONOS HISTORICAL]\n'):0);
  if(cost+size>cap)continue;
  if(r.requiresLine)historical.push(r.line+r.suffix);else lines[present.get(r.line)]+=r.suffix;
  cost+=size;ids.push(r.id);
 }
 if(!ids.length)return {content,ids,tokens:0};
 // Keep the instruction in the verified block, before its closing marker.
 const close=lines.lastIndexOf('[/VERIFIED MEMORY]');
 if(close<0)return {content,ids:[],tokens:0};
 lines.splice(close,0,AWARENESS_PROJECTION_RULES,...(historical.length?['[CHRONOS HISTORICAL · superseded states, not current truth; knowledge of a later version is unknown unless established]',...historical,'[/CHRONOS HISTORICAL]']:[]),'[/CHRONOS]');
 const text=lines.join('\n'),tokens=Math.max(0,measure(text)-measure(content));
 return tokens<=cap?{content:text,ids,tokens}:{content,ids:[],tokens:0};
}

// Derive observability from the final serialized wire block, not a trial
// render or a selection score. Only exact appended annotations count.
export function awarenessDelivery(content,candidates,measure){
 const lines=content.split('\n'),byLine=new Map(candidates.map(r=>[r.line+r.suffix,r])),ids=[];
 let reviewed=0,provisional=0;
 const original=lines.filter(line=>line!==AWARENESS_PROJECTION_RULES&&line!=='[/CHRONOS]'&&line!=='[/CHRONOS HISTORICAL]'&&!line.startsWith('[CHRONOS HISTORICAL ·')).map(line=>{
  const r=byLine.get(line);
  if(!r)return line;
  ids.push(r.id);reviewed+=r.reviewed;provisional+=r.provisional;return r.requiresLine?null:r.line;
 }).filter(line=>line!==null).join('\n');
 return {ids,reviewed,provisional,tokens:ids.length?Math.max(0,measure(content)-measure(original)):0};
}

// Later audit confirms a specific, immutable journal observation. It never
// confirms other observations of the same person or mutates the target claim.
export const awarenessAuditTarget=f=>!!(f?.hidden===false&&f.scope==='current'&&!f.sourceMode&&!f.sourceBasis&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&awarenessVersion(f));
export function awarenessEventKey(e){
 return createHash('sha256').update(JSON.stringify([e.version,e.subject,e.state,e.basis,e.source?.id,e.source?.hash,e.quote])).digest('hex');
}
export function sourceAwarenessOptions(row,versionMap,{limit=4}={}){
 if(!eligibleAwarenessRow(row)||row.is_user||!row._memoryRef?.id||!row._memoryRef.hash)return [];
 const out=[],seen=new Set();
 for(const o of awarenessAuditLocators(row)){
  const f=versionMap.get(o.version);
  if(!awarenessAuditTarget(f)||!parseAwarenessProofs([{...o,message:1}]).length||!originalAwarenessProof(row,o.subject,o.quote))continue;
  const e={version:o.version,subject:o.subject,state:o.state,basis:o.basis,source:{id:row._memoryRef.id,hash:row._memoryRef.hash},quote:o.quote};
  const key=awarenessEventKey(e);
  if(seen.has(key)||(f.individualAwareness??[]).some(p=>awarenessEventKey(p)===key))continue;
  seen.add(key);out.push({key,target:f.id,event:e});
  if(out.length>=limit)break;
 }
 return out;
}
