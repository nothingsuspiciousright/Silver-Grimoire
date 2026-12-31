// Archive compression is a projection, never an edit of approved source text.
import {evidenceSources,verifyEvidenceBundle,eligibleEvidenceRow,animaStateKey,animaLifecycleEligible,selectedEvidenceRow} from './evidence-sources.js';
import {namedTemporalSegments,potentialNamedTransition,potentialNonLive} from './psyche-marker-hints.js';
export const DISTILLATION_RULES=' Use a single authoritative narrative occurrence of each assertion within the Chronicle prose. A separately requested evidence appendix may encode independently qualifying assertions without repeating their full narrative context; keep original source and knowledge restrictions. Prefer four compact sections: Entities (only newly established enduring identity facts), Narrative Chronicle (dated, source-numbered events and consequences), Hidden Knowledge (all restricted facts, explicit permissions or unknown permissions; place the actual secret only here, not in Entities, public events or Unresolved Threads; refer to event IDs without restating secret details), Unresolved Threads (only concrete still-open questions, decisions, risks or obligations, reference event numbers rather than restating narrative; a repeated feeling or grievance is not itself unfinished business). Preserve actual evolving attitudes in dated characterization, with all original restrictions; never prescribe repetition, forced escalation or reconciliation. Do not add a separate inventory table, duplicate biographies or repeat a full event in another section. Preserve relationship development, emotional turning points, character-specific motives and explicitly attributed subjective perceptions, meaningful gestures, gifts, inside jokes, promises, symbolic details and dramatic irony. Do not reduce characters to mechanical event logs or invent motives. Repeated actions at different times are distinct events: retain their development or an accurate count and pattern, never collapse them as duplicates. Group related actions under one event ID, prefer short sentences and avoid routine minute-by-minute timestamps, repeated gestures with no distinct narrative meaning, full NPC roster and incidental classroom procedure. Preserve distinct emotionally meaningful moments. Retain decisive causal turning points, changed premises and established consequences in the ordinary dated events (restricted causes only in Hidden Knowledge). Do not revert to source-material canon, restore obsolete premises, invent alternate outcomes, fix a future trajectory or confuse earlier intentions with current goals. Preserve explicit outcomes of consequential requests or attempts, including refusal and nonreceipt when established, separately from any related argument; do not infer refusal from silence or make a single refusal permanent. Preserve later changes without erasing their earlier causes; keep reported results and follow-up advice for previously tracked actions, even mundane ones, with their actual recipients and dates. Rare consequential original quotations may stay verbatim in their event; do not turn the Chronicle into a transcript. ECHO recap hints are not verified evidence or permissions; do not invent or translate the quoted words. Give dated context only where it helps interpretation. Keep claims atomic with explicit names and claim-specific audiences: split observable acts from private ownership, identity, motive or cause. Shared presence never proves all details were known; unknown audience is not public. Preserve every consequential change, contradiction, exception, uncertainty, disclosure and knowledge restriction. Use existing-history hints only to avoid repeating unchanged established background, never as new evidence or as a reason to omit a new event. Do not cite an earlier hint as a source of a new claim. The new volume must remain intelligible if earlier archive retrieval is unavailable.';
const publicHistory=f=>f?.kind==='genesis'&&!f.hidden&&!f.knows?.length&&f.scope==='current'&&!f.slot&&!f.due&&!f.uncertainty;
const background=f=>publicHistory(f)&&['condition','world','other'].includes(f.category)&&typeof f.text==='string'&&f.text.length<=300;
export function priorHintCandidates(memory,from,rowIds){
 // Only earlier source IDs; never feed facts from the range being regenerated.
 const positions=new Map(rowIds.slice(0,from).map((id,i)=>[id,i]));
 return (memory.facts??[]).filter(f=>background(f)&&evidenceSources(f).length&&evidenceSources(f).every(x=>positions.has(x.source?.id))).slice(-100);
}
export function priorHistoryHints(candidates,rowMap){
 const hints=[],seen=new Set();let chars=0;
 for(const f of [...candidates].reverse()){
  const proof=verifyEvidenceBundle(f,rowMap);
  if(!proof||seen.has(f.text)||chars+f.text.length>1800||hints.length>=12)continue;
  seen.add(f.text);chars+=f.text.length;
  hints.push({message:proof[0].number,text:f.text});
 }
 return hints.reverse();
}
const normalize=s=>String(s??'').replace(/[\s\u2800]+/gu,' ').trim();
// A full exact standalone bullet with one explicit matching source number is
// sufficient for ordinary historical assertions. Never use fuzzy matching or
// substring matches, or suppress secrets, uncertainty, temporal state or links.
function exactPublicLines(volume){
 const entries=new Set();let section='';
 for(const raw of String(volume.text??'').split('\n')){
  const line=raw.replaceAll('\u2800',' ').trim();
  const heading=/^#{1,6}\s+(.+)$/.exec(line);
  if(heading){section=heading[1].toLowerCase();continue}
  // Restrict to explicitly named public narrative sections. Dates and subheadings
  // within the narrative keep the same section; unknown headings fail closed.
  if(!/^(?:narrative chronicle|chronicle)$/.test(section))continue;
  const m=/^-\s+(.+?)\s*\[(\d+)\]\s*$/.exec(line);
  if(!m||/\b(?:HIDDEN|KNOWS|NOBODY|unknown|uncertain|rumou?r|allegedly|recounted)\b/i.test(m[1])||/\[|\]|[<>]/.test(m[1]))continue;
  entries.add(Number(m[2])+'\0'+normalize(m[1]));
 }
 return entries;
}
export function duplicateArchiveFacts(facts,accepted,blocks,rowMap,linkedIds){
 const bySource=new Map(),dedup=new Set(),blockBySource=new Map();
 for(const b of blocks)if(!blockBySource.has(b.source))blockBySource.set(b.source,b);
 for(const {v,start,end} of accepted){
  // Only actual full volume blocks; distilled epochs/capsules may omit the fact.
  const block=blockBySource.get('memory:'+v.id);
  if(!block||!block.content.startsWith('[CHRONICLE · ')||!block.content.includes('\n'+v.text+'\n[/CHRONICLE]'))continue;
  const lines=exactPublicLines(v);if(!lines.size)continue;
  for(const r of v.source??[])bySource.set(r.id,{lines,start,end});
 }
 for(const f of facts){
  if(!publicHistory(f)||f.category!=='event'||f.support?.length||linkedIds.has(f.id))continue;
  const v=bySource.get(f.source?.id),hit=rowMap.get(f.source?.id);
  if(!v||!hit||hit.hash!==f.source.hash||hit.index<v.start||hit.index>=v.end||!v.lines.has((hit.index+1)+'\0'+normalize(f.text)))continue;
  dedup.add(f.id);
 }
 return dedup;
}

// Existing auxiliary callers stream the selected prefix. Keep at most
// 16 MiB of single selected texts (not all swipes) for local named replay.
// Ordinary histories retain their existing behavior beyond this bound;
// marked or disputed timelines beyond the bound cannot safely offer hints.
export function priorTimelineCollector(enabled=true,{maxBytes=16*1024*1024}={}){
 let rows=[],refs=[],bytes=0,overflow=false,ambiguous=false,previousTo=0,segments=null;
 return {
  visit(row){
   if(!enabled)return;
   const selected=selectedEvidenceRow(row);
   refs.push(row._memoryRef??{id:'',hash:''});
   ambiguous||=potentialNamedTransition(row)||!selected||potentialNonLive(row);
   if(overflow)return;
   bytes+=Buffer.byteLength(row.mes??'');
   if(bytes>maxBytes){rows=[];overflow=true;return}
   rows.push({_memoryRef:row._memoryRef,mes:row.mes,is_user:row.is_user,is_system:row.is_system,is_hidden:row.is_hidden,worldPulseSwipeMismatch:!selected,extra:{type:row.extra?.type,excludeFromContext:row.extra?.excludeFromContext,exclude_from_context:row.extra?.exclude_from_context}});
  },
  // Lacuna review must see effective statuses and eligible same-world
  // history before ranking. Expose only this collector's immutable projection.
  review(){
   if(!enabled)return null;
   if(overflow)return {ambiguous,overflow,refs,rows:[],segments:null};
   if(previousTo!==rows.length||!segments){segments=namedTemporalSegments(rows);previousTo=rows.length}
   return {ambiguous,overflow,refs,rows,segments};
  },
  route(candidates,rowIds,from,to){
   if(!candidates.length)return candidates;
   if(overflow)return ambiguous?[]:candidates;
   if(to>rows.length||from<0||to<=from)return [];
   if(previousTo!==to||!segments){segments=namedTemporalSegments(rows.slice(0,to));previousTo=to}
   const target=segments[from];
   // Never inject a last-known state into a multi-world, transition, or
   // ambiguous target batch. All source rows and support must route together.
   if(target==null||segments.slice(from,to).some(s=>s!==target))return [];
   const positions=new Map(rowIds.slice(0,from).map((id,i)=>[id,i]));
   return candidates.filter(f=>evidenceSources(f).every(x=>segments[positions.get(x.source?.id)]===target));
  }
 };
}

// Earlier state ledger for continuity. Do not revive an older public assertion when
// the newest slot is restricted, conflicting, stale, or explicitly historical.
export function priorAnimaCandidates(memory,from,rowIds){
 const positions=new Map(rowIds.slice(0,from).map((id,i)=>[id,i]));
 return (memory.facts??[]).filter(f=>animaLifecycleEligible(f)&&/^(?:condition|relationship|world|object|obligation):.+$/.test(f.slot??'')&&positions.has(f.source?.id));
}
export function priorAnimaHints(candidates,rowMap,rowIds,from){
 const positions=new Map(rowIds.slice(0,from).map((id,i)=>[id,i])),groups=new Map();
 for(const f of candidates){const at=positions.get(f.source?.id);if(at===undefined)continue;const key=animaStateKey(f);if(!key)continue;const old=groups.get(key);if(!old||at>old.at)groups.set(key,{at,items:[f]});else if(at===old.at)old.items.push(f)}
 const hints=[];let chars=0;
 const privateLatest=new Map();for(const g of groups.values())for(const f of g.items)if(f.hidden)privateLatest.set(f.slot,Math.max(privateLatest.get(f.slot)??-1,g.at));
 for(const [,g] of [...groups].sort((a,b)=>b[1].at-a[1].at)){
  if(g.items.length!==1)continue;
  const f=g.items[0],proof=verifyEvidenceBundle(f,rowMap);
  if(!proof||proof.some(p=>p.number>from)||!f.hidden&&(f.knows?.length||privateLatest.has(f.slot)&&privateLatest.get(f.slot)>=g.at)||!f.text||f.text.length>900)continue;
  const hint={slot:f.slot,text:f.text,message:proof[0].number,...(f.scope==='meanwhile'?{scope:'meanwhile'}:{}),...(f.hidden?{hidden:true,knows:f.knows??[],permissions:'Narrator-only except explicitly confirmed names; never infer disclosure'}:{}),...(f.lifecycle?{lifecycle:f.lifecycle}:{}),...(f.due?{due:f.due}:{}),...(f.historyOnly?{historyOnly:true}:{}),...(f.uncertainty?{uncertainty:f.uncertainty}:{})};
  const size=JSON.stringify(hint).length;if(chars+size>6500||hints.length>=40)continue;chars+=size;hints.push(hint);
 }
 return hints.reverse();
}
