// Astral Relevance: projection-only ranking of optional reviewed history.
// Existing Astral Focus supplies bounded current-scene cues. Never change
// evidence, audience, lifecycle, graph membership or the protected core.
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
import {obligationDay} from './narrative-calendar.js';
const words=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)??[];
const generic=new Set('said says asked answered looked look voice eyes hand hands face moment time day morning evening today yesterday tomorrow little thing things story scene chapter event history current later previous had has have was were would could should there their them this that then with from into also again said продолжай дальше сейчас снова сказал сказала спросил спросила ответил ответила глаза голос руки руку лицо момент сегодня вчера завтра утром вечером день время сцена история'.split(' '));
const stable=(a,b)=>b.score-a.score||b.index-a.index||String(a.id).localeCompare(String(b.id));
export function sceneRankHistory(records,hits,mnemonics,entities=[],{query='',latestIndex=0}={}){
 const names=new Set([...nominaSearchNames(entities).values()].flatMap(xs=>xs.flatMap(words)));
 // Document frequency is computed over the candidate pool, not inferred
 // character awareness. Repeated generic words/names are weaker cues.
 const frequencies=new Map();
 for(const r of records)for(const w of new Set(words(r.f?.text)))frequencies.set(w,(frequencies.get(w)??0)+1);
 const useful=w=>typeof w==='string'&&w.length>=3&&!generic.has(w)&&!names.has(w)&&!/^[0-9]+$/u.test(w)&&!((frequencies.get(w)??0)>=3&&(frequencies.get(w)??0)>records.length/3);
 const strong=[],weak=[],none=[];
 const enabled=String(query??'').trim().length>0;
 for(const r of records){
  const h=hits.get(r.id),m=mnemonics.get(r.id);
  const original=Math.max(0,h?.score??0)+Math.max(0,m?.score??0);
  const direct=(h?.direct??[]).filter(useful),concept=(h?.concept??[]).filter(useful);
  const semantic=(h?.linguistic??[]).filter(x=>useful(x.word)&&useful(x.term));
  const meaningful=direct.length+concept.length+semantic.length;
  const exactNumber=(h?.numeric?.exact?.length??0)>0;
  const carryOnly=h?.carryOnly===true&&!m;
  const current=!carryOnly&&(meaningful>0||exactNumber||(m?.score??0)>0||!!h?.dense);
  const tier=!enabled?'unfocused':current?'direct':original>0?'weak':'unmatched';
  const freshness=current&&Number.isFinite(r.index)&&latestIndex>=r.index?Math.max(0,1-(latestIndex-r.index)/80):0;
  const score=!enabled?original:current?original+Math.min(6,meaningful*1.5)+freshness:Math.min(2,original*.25);
  const item={...r,score,denseForeground:h?.dense?.foreground===true,denseRank:h?.dense?.rank??null,continuity:h?.continuity??0,carryOnly,sceneTier:tier,sceneEligible:!enabled||current};
  if(current)strong.push(item);else if(original>0)weak.push(item);else none.push(item);
 }
 // A name-only or carryover query remains useful, but a weak association
 // cannot turn all spare context into a full unrelated historical ledger.
 // Keep a small fallback rather than claiming weak matches are false.
 const weakLimit=strong.length?2:3;
 if(enabled)for(const r of weak.sort(stable).slice(0,weakLimit))r.sceneEligible=true;
 const byId=new Map([...strong,...weak,...none].map(r=>[r.id,r]));
 const ranked=records.map(r=>byId.get(r.id));
 return {records:ranked,diagnostics:{enabled,candidates:records.length,direct:strong.length,weak:weak.length,unmatched:none.length,weakLimit,eligible:ranked.filter(r=>r.sceneEligible).length,filtered:ranked.filter(r=>!r.sceneEligible).length}};
}

// Episode Coherence: exact source identity plus distinct shared content words.
// An anchor must independently match the current scene. No recursive recall,
// inferred skills, new facts or disclosure. Only reviewed public assertions.
const episodeStop=new Set('after before during following monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december professor student students class school afternoon morning evening september awarded completed said told asked were was had has have with from into that this their them about would could should through while then each other'.split(' '));
const episodePublic=r=>{const f=r.f;return !!(f?.kind==='genesis'&&f.scope==='current'&&['event','object','relationship','condition','other'].includes(f.category)&&f.hidden===false&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&!f.sourceMode&&!f.sourceBasis&&!r.linked&&!r.members&&!r.archiveCard&&Number.isInteger(r.index)&&r.index>=0&&typeof f.source?.id==='string'&&f.source.id&&typeof f.source.hash==='string'&&f.source.hash);};
export function episodeCompanions(records,entities=[]){
 const names=new Set([...nominaSearchNames(entities).values()].flatMap(xs=>xs.flatMap(words)));
 const buckets=new Map(),postings=new Map(),terms=new Map();
 for(const r of records){
  if(!episodePublic(r))continue;
  const key=JSON.stringify([r.f.source.id,r.f.source.hash,r.index]);
  const bucket=buckets.get(key)??[];bucket.push(r);buckets.set(key,bucket);
  const ts=new Set(words(r.f.text).filter(w=>w.length>=4&&!generic.has(w)&&!episodeStop.has(w)&&!names.has(w)&&!/[0-9]/u.test(w)).slice(0,240));
  terms.set(r.id,ts);for(const w of ts){const sources=postings.get(w)??new Set();sources.add(key);postings.set(w,sources);}
 }
 const anchors=[];
 for(const bucket of buckets.values()){
  if(bucket.length<2||bucket.length>64)continue;
  for(const anchor of bucket){
   if(anchor.sceneTier!=='direct'||anchor.sceneEligible===false||anchor.carryOnly||anchor.temporalPriority||(anchor.score??0)<3.5)continue;
   anchors.push({anchor,bucket});
  }
 }
 const result=new Map(),rare=Math.max(3,Math.ceil(buckets.size*.15));
 for(const {anchor,bucket} of anchors.sort((a,b)=>stable(a.anchor,b.anchor)).slice(0,6)){
  const peers=[];
  for(const r of bucket){
   if(r.id===anchor.id||r.sceneTier==='direct'||r.carryOnly)continue;
   const shared=[...terms.get(r.id)].filter(w=>terms.get(anchor.id).has(w)&&(postings.get(w)?.size??0)<=rare);
   if(shared.length>=2)peers.push({id:r.id,shared:shared.length});
  }
  peers.sort((a,b)=>b.shared-a.shared||a.id.localeCompare(b.id));
  if(peers.length)result.set(anchor.id,peers.slice(0,2).map(p=>p.id));
 }
 return result;
}

// Experience continuity links independently verified past performances, not
// a new skill level or state. Topic aliases are retrieval cues only.
const experienceAction=/\b(?:practi[cs](?:ed|ing)|trained|learned|learnt|mastered|performed|demonstrated|successfully|cast|executed|accepted|completed|repaired|mended|brewed|played|sewed|embroidered|solved|translated|cooked|swam|rode|halted|suspended|lowered)\b/iu;
const experienceUncertain=/\b(?:planned|intended|hoped|wanted|promised|proposed|attempted|failed|unable|could not|couldn't|did not|didn't|never|would|will|might|hypothetical)\b/iu;
const motionAction=/\b(?:halt\w*|suspend\w*|lower\w*|stopp\w*|slow\w*|catch\w*|brak\w*|decelerat\w*)\b/iu;
const motionObject=/\b(?:momentum|inertia|midair|mid-air|moving|flying|falling|tossed|thrown|book|cushion|ball|projectile)\b/iu;
const experienceGeneric=new Set('successfully practiced practised practicing practising trained learned learnt mastered performed demonstrated cast executed accepted completed precise precision skill technique exercise lesson training practice followed advice used using wand magic spell custom successfully without carefully gently silently first second third made took could able'.split(' '));
function experienceDescriptor(r,registry,ambiguous,nameWords){
 if(!episodePublic(r)||!['event','object','condition','other'].includes(r.f.category)||r.f.slot)return null;
 const text=r.f.text,action=experienceAction.exec(text);
 if(!action||experienceUncertain.test(text)||/\b(?:awarded|instructed|ordered|advised|asked)\b/iu.test(text.slice(0,action.index)))return null;
 // Require an identifiable participant before the performance verb. With no
 // registry hit, use a literal two-part proper name; never guess an alias.
 const prefix=text.slice(0,action.index),normalized=' '+prefix.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
 const matches=[];
 for(const [id,aliases] of registry)for(const alias of aliases){
  const pos=normalized.indexOf(' '+alias+' ');if(pos>=0)matches.push({id:'entity:'+id,pos});
 }
 matches.sort((a,b)=>a.pos-b.pos||a.id.localeCompare(b.id));
 const first=[...prefix.matchAll(/\b[A-Z][a-z]{2,} [A-Z][a-z]{2,}\b/g)].find(x=>x[0].split(' ').every(w=>!episodeStop.has(w.toLowerCase())&&!['On','At','In','The','During','After','Before','While','When','Professor','Madam','Mister','Miss'].includes(w)));
 const literal=first?.[0].toLowerCase(),literalPos=literal?normalized.indexOf(' '+literal+' '):-1;
 // A later registered observer must not replace an earlier unregistered
 // participant. Ambiguous literal identities cannot open a retrieval link.
 const actor=literalPos>=0&&(!matches.length||literalPos<matches[0].pos)?(ambiguous.has(literal)?null:'literal:'+literal):matches[0]?.id;
 if(!actor||/\b(?:watched|observed|heard|saw|taught|helped|allowed|ordered|asked|told)\b/iu.test(prefix))return null;
 const family=motionAction.test(text)&&motionObject.test(text)||/\barresto momentum\b/iu.test(text)&&motionAction.test(text)?'controlled-motion':null;
 const names=new Set(nameWords);
 if(actor.startsWith('literal:'))for(const w of words(actor.slice(8)))names.add(w);
 const topic=new Set(words(text).filter(w=>w.length>=4&&!episodeStop.has(w)&&!generic.has(w)&&!experienceGeneric.has(w)&&!names.has(w)&&!/[0-9]/u.test(w)).slice(0,160));
 return {r,actor,family,topic};
}
export function experienceContinuity(records,entities=[],episodeLinks=new Map()){
 const registry=nominaSearchNames(entities),docs=[],df=new Map(),byId=new Map(),nameWords=new Set([...registry.values()].flatMap(xs=>xs.flatMap(words))),counts=new Map();
 for(const entity of entities)for(const name of new Set([entity.en,entity.ru].filter(x=>typeof x==='string').map(x=>x.toLowerCase().trim())))counts.set(name,(counts.get(name)??0)+1);
 const ambiguous=new Set([...counts].filter(([,n])=>n>1).map(([name])=>name));
 for(const r of records){
  const d=experienceDescriptor(r,registry,ambiguous,nameWords);if(!d)continue;
  docs.push(d);byId.set(r.id,d);
  for(const w of d.topic)df.set(w,(df.get(w)??0)+1);
 }
 // Rank independently relevant anchors first, then consider only actual
 // performance descriptors (or their source-bound episode companions).
 // Archives, quotes and unrelated facts must not consume the experience
 // quota. Count successful proposals, not inspected raw ranking positions.
 const direct=records.filter(r=>r.sceneEligible!==false&&r.sceneTier==='direct'&&!r.carryOnly&&(r.score??0)>=3.5&&(byId.has(r.id)||(episodeLinks.get(r.id)??[]).some(id=>byId.has(id)))).sort(stable);
 const seeds=new Set(direct.flatMap(r=>[r.id,...(episodeLinks.get(r.id)??[])]).filter(id=>byId.has(id)));
 const links=new Map(),rare=Math.max(3,Math.ceil(docs.length*.1));
 // Inverted postings avoid scanning the whole historical ledger for every
 // seed. Identity is part of the key, and topic frequency remains global.
 const postings=new Map(),key=(actor,kind,value)=>JSON.stringify([actor,kind,value]);
 const add=(k,d)=>{const bucket=postings.get(k)??[];bucket.push(d);postings.set(k,bucket);};
 for(const d of docs){
  if(d.family)add(key(d.actor,'family',d.family),d);
  for(const w of d.topic)if((df.get(w)??0)<=rare)add(key(d.actor,'word',w),d);
 }
 for(const id of seeds){
  if(links.size>=8)break;
  const seed=byId.get(id),pool=new Set(),candidates=[];
  if(seed.family)for(const d of postings.get(key(seed.actor,'family',seed.family))??[])pool.add(d);
  for(const w of seed.topic)if((df.get(w)??0)<=rare)for(const d of postings.get(key(seed.actor,'word',w))??[])pool.add(d);
  for(const d of pool){
   if(d.r.id===id||d.r.f.source.id===seed.r.f.source.id||d.r.index>=seed.r.index||d.r.sceneTier==='direct'||d.r.carryOnly)continue;
   const common=[...d.topic].filter(w=>seed.topic.has(w)&&(df.get(w)??0)<=rare).length;
   const family=!!seed.family&&d.family===seed.family;
   if(!family&&common<2)continue;
   candidates.push({id:d.r.id,score:(family?4:0)+Math.min(4,common),index:d.r.index});
  }
  candidates.sort((a,b)=>b.score-a.score||b.index-a.index||a.id.localeCompare(b.id));
  if(candidates.length)links.set(id,candidates.slice(0,2).map(x=>x.id));
 }
 return links;
}

// Anima Priorities is a presentation of already projected, verified states.
// It is deliberately NOT a new filter on mandatory memory. Only independent
// public current slots can move; every original serialized line survives.
export function animaPriorityPool(records,{pinnedSlots=new Set()}={}){
 const peers=new Map();
 for(const r of records){const slot=r.f?.slot;if(slot)peers.set(slot,(peers.get(slot)??0)+1)}
 return records.filter(r=>{
  const f=r.f;
  return f?.kind==='anima'&&f.scope==='current'&&f.hidden===false&&Array.isArray(f.knows)&&!f.knows.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.sourceMode&&!f.sourceBasis&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&!r.linked&&Number.isInteger(r.index)&&r.index>=0&&typeof f.slot==='string'&&f.slot.length>0&&peers.get(f.slot)===1&&!pinnedSlots.has(f.slot)&&['object','condition','relationship','obligation'].includes(f.category)&&typeof r.line==='string'&&r.line.startsWith('ANIMA · '+f.category+' · ')&&!/[\r\n]/u.test(r.line);
 });
}
// A calendar changes presentation only. The date and participants come from
// the bounded scene, never from recalled facts or a guessed calendar year.
export function temporalAnticipation(pool,entities=[],calendar=null){
 const day=calendar?.day,known=Number.isSafeInteger(day);
 const names=nominaSearchNames(entities),present=known?matchedSearchNames(calendar.anchor??'',names):new Set();
 const due=[],upcoming=[],past=[],unparsed=[];
 for(const r of pool){
  if(r.f.category!=='obligation'||!r.f.due)continue;
  if(r.f.kind!=='anima'||r.f.scope!=='current'||r.f.historyOnly||r.f.lifecycle||r.f.hidden||r.f.knows?.length||r.f.uncertainty)continue;
  const date=obligationDay(r.f);
  if(date===null){unparsed.push(r.id);continue}
  if(!known)continue;
  const delta=date-day;
  // Exact same-day commitments are eligible even with an incomplete name registry.
  // Upcoming and past diagnostics still require a verified participant cue.
  const participants=matchedSearchNames(r.f.text,names),shared=[...participants].some(id=>present.has(id));
  // A known disjoint cast is not a current-scene reminder. Incomplete
  // identity coverage does not suppress exact same-day obligations.
  if(delta===0?present.size&&participants.size&&!shared:!shared)continue;
  if(delta===0)due.push(r);else if(delta>0&&delta<=2)upcoming.push({...r,delta});else if(delta<0)past.push(r.id);
 }
 upcoming.sort((a,b)=>a.delta-b.delta||a.index-b.index||String(a.id).localeCompare(String(b.id)));
 return {due,upcoming,diagnostics:{calendarKnown:known,participants:present.size,dueToday:due.length,upcoming:upcoming.length,pastDateUnresolved:past.length,unparsed:unparsed.length,dueTodayIds:due.map(r=>r.id),upcomingIds:upcoming.map(r=>r.id),pastDateIds:past,unparsedIds:unparsed}};
}
export function prioritizeAnima(records,pool,hits,entities=[],{query='',latestIndex=0,calendar=null}={}){
 const rank=sceneRankHistory(pool,hits,new Map(),entities,{query,latestIndex});
 const timing=temporalAnticipation(pool,entities,calendar);
 const timed=new Set([...timing.due,...timing.upcoming].map(r=>r.id));
 const direct=rank.records.filter(r=>r.sceneTier==='direct'&&!timed.has(r.id)).sort(stable);
 const ids=new Set([...timed,...direct.map(r=>r.id)]);
 // Preserve chronological order of the background. Never demote a state to
 // optional recall just because it lacks a match. No confidence => no regroup.
 const background=pool.filter(r=>!ids.has(r.id));
 const grouped=timed.size>0||direct.length>0&&background.length>0;
 const moved=new Set(grouped?pool.map(r=>r.id):[]);
 const ordinary=records.filter(r=>!moved.has(r.id));
 const lines=grouped?[
  ...(timing.due.length?['[ANIMA · DUE TODAY · story calendar; last-reviewed commitments only; time of day and fulfillment not inferred; no new disclosure or obligation to force the scene]',...timing.due.map(r=>r.line),'[/ANIMA · DUE TODAY]']:[]),
  ...(timing.upcoming.length?['[ANIMA · UPCOMING · within next two story days; not yet due; no inferred outcome or disclosure]',...timing.upcoming.map(r=>r.line),'[/ANIMA · UPCOMING]']:[]),
  ...(direct.length?['[ANIMA · SCENE PRIORITIES · relevant last-reviewed states; not a new event, disclosure, or instruction to force a topic]',...direct.map(r=>r.line),'[/ANIMA · SCENE PRIORITIES]']:[]),
  ...(background.length?['[ANIMA · BACKGROUND STATES · equally valid last-reviewed states; retain continuity when relevant; not a current-scene checklist]',...background.map(r=>r.line),'[/ANIMA · BACKGROUND STATES]']:[])
 ]:[];
 return {ordinary,lines,diagnostics:{eligible:pool.length,foreground:ids.size,background:background.length,grouped,foregroundIds:[...ids],backgroundIds:background.map(r=>r.id),pinned:records.length-pool.length,retained:records.length,omitted:0,temporal:timing.diagnostics}};
}

// Historical diagnostics only. Never copy hidden assertion contents (including
// dormant seals) into a new metadata channel. Public previews are bounded.
export function relevanceSnapshot({records=[],selectedIds=[],protectedRecords=[],foundationIds=[],foundationRecords=[],anima=null,closed=[],unresolved=[],episodeAdmissions=[],experienceAdmissions=[]}={}){
 const selected=new Set(selectedIds),foundation=new Set(foundationIds),a=anima??{},temporal=a.temporal??{};
 const due=new Set(temporal.dueTodayIds??[]),soon=new Set(temporal.upcomingIds??[]),foreground=new Set(a.foregroundIds??[]),background=new Set(a.backgroundIds??[]),past=new Set(temporal.pastDateIds??[]);
 const rows=[],counts={},companions=new Map(episodeAdmissions.map(x=>[x.id,x.anchor])),experience=new Map(experienceAdmissions.map(x=>[x.id,x.anchor]));
 const add=(r,reason,chosen)=>{
  const fact=r.f??r,restricted=!!(fact.hidden||fact.knows?.length||fact.unconfirmedKnows?.length);
  const item={id:r.id??fact.id,category:fact.category??'event',kind:fact.kind??(r.members?'chain':'genesis'),message:Number.isInteger(r.index)&&r.index>=0?r.index+1:Number.isSafeInteger(fact.message)?fact.message:null,reason,chosen,restricted};
  if(!restricted&&typeof fact.text==='string')item.preview=fact.text.replace(/[\s\u2800]+/gu,' ').slice(0,180);
  if(past.has(item.id))item.pastDate=true;
  if(Number.isFinite(r.score))item.score=Math.round(r.score*100)/100;
  if(r.members)item.members=r.members.length;
  if(chosen&&companions.has(item.id))item.episodeAnchor=companions.get(item.id);
  if(chosen&&experience.has(item.id))item.experienceAnchor=experience.get(item.id);
  rows.push(item);counts[reason]=(counts[reason]??0)+1;
 };
 for(const r of protectedRecords)add(r,due.has(r.id)?'due-today':soon.has(r.id)?'upcoming':foreground.has(r.id)?'scene-state':background.has(r.id)?'background-state':'protected',true);
 for(const r of foundationRecords)if(foundation.has(r.id))add(r,'foundation',true);
 for(const r of closed)add(r,'closure',true);
 for(const r of unresolved)add(r,'uncertainty',true);
 for(const r of records)add(r,selected.has(r.id)?r.temporalPriority===2?'due-today':r.temporalPriority===1?'upcoming':companions.has(r.id)?'episode-companion':experience.has(r.id)?'experience-history':r.sceneTier==='direct'?'direct-history':r.sceneTier==='weak'?'weak-history':'unfocused-history':r.sceneEligible===false?'not-relevant':'budget',selected.has(r.id));
 // Keep the most actionable rows visible first; totals remain complete.
 const order=['due-today','upcoming','scene-state','direct-history','episode-companion','experience-history','weak-history','not-relevant','budget','background-state','closure','uncertainty','foundation','protected','unfocused-history'];
 rows.sort((x,y)=>order.indexOf(x.reason)-order.indexOf(y.reason)||(y.score??0)-(x.score??0)||(y.message??0)-(x.message??0));
 return {version:1,counts,total:rows.length,items:rows.slice(0,240),truncated:rows.length>240};
}
