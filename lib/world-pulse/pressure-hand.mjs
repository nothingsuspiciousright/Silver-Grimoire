import {sceneResidency} from './scene-residency.mjs';
// A constrained projection, never a journal mutation. Old independent
// knowledge and reviewed historical versions may rotate out of the prompt.
// The full replay still controls operations, restrictions and awareness.
import {dormantDayObservation} from './anima.mjs';
import {lexicalTerms,lexicalForms,localTerms,numericKeys} from '../linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from '../nomina-search.js';
import {linguisticHits} from '../linguistic-local.js';
import {negativeOutcomeCompanions} from './negative-outcomes.mjs';
const versionKey=(r,branch)=>JSON.stringify([branch,r.id,r.source,r.text,r.status,r.known,r.result]);
export function worldPulseHand(state,{budget,handTarget=null,coveredAt,projectAudience,query='',primary='',sceneText='',delegatedOutcomeRecall=false,sourceHighWater=null,playerName='',journalMatch=()=>null,journalRank=null,journalLinguistic=null,rank,measure,render,original,pinnedClosureIds=new Set(),continuityIds=new Set(),datedOutcomeIds=new Set(),occurrences=null,sharedAllocator=false}){
 const nominal=Math.floor(budget*.55),target=Number.isFinite(handTarget)?Math.max(0,Math.min(nominal,Math.floor(handTarget))):nominal;
 if(!Number.isFinite(target)||typeof coveredAt!=='function'||!sharedAllocator&&measure(original)<=target)return null;
 const changes=new Map();
 for(const e of state.history)if(e.before&&e.after)changes.set(versionKey(e.before,e.branch),e.source);
 const active=new Map(state.active.map(r=>[r.id,r]));
 // A scene-classified background thread is not an instruction to replay
 // the same motif. Only unscheduled, independently covered threads with
 // no explicit duty/constraint can enter the contextual hand. A relevant
 // scene makes them foreground again before budget selection.
 const duty=/\b(?:promis[a-z]*|owe[sd]?|must|obligat[a-z]*|deadline|due|agreed|scheduled|appointment|ordered|forbid[a-z]*|required|restrain[a-z]*|until|every|tomorrow|next (?:week|month|year|day)|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b|(?:обеща[а-я]*|долж[а-я]*|обязан[а-я]*|запрет[а-я]*|назначен[а-я]*|срок[а-я]*|до завтра|каждый день|до понедельника)/iu;
 // Legacy model journals sometimes store a completed scene event as an
 // active state. A very small positive grammar admits old, covered,
 // never-updated snapshots to contextual retrieval, not to closed history.
 // All current conditions, explicit lifetimes, commitments, custody,
 // injuries, legal restrictions and uncertain/ongoing claims stay mandatory.
 const episode=/\b(?:photographed|contacted|called|delivered|brought home|made (?:a|an) (?:[a-z-]+ ){0,4}(?:remark|comment|joke)|published|attended|visited)\b|(?:сфотографировал[а-я]*|позвонил[а-я]*|доставил[а-я]*|прин[её]с[а-я]* домой|опубликовал[а-я]*|посетил[а-я]*|пошутил[а-я]*|сказал[а-я]* реплику)/iu;
 const ongoing=/\b(?:currently|still|remains?|ongoing|continues?|keeps?|has|have|holds?|retains?|awaits?|waiting|pending|will|would|could|may|might|needs?|plans?| intends?|expects?|should|must|hurt|injur[a-z]*|wound[a-z]*|bruis[a-z]*|bandag[a-z]*|damage[a-z]*|heal[a-z]*|illness|medical|prescri[a-z]*|diagnos[a-z]*|custody|owns?|belongs?|possession|missing|keys?|locked|evidence|prosecut[a-z]*|arrest[a-z]*|court|legal|restrain[a-z]*|threat[a-z]*|restrict[a-z]*|forbid[a-z]*|schedules?|assign[a-z]*|permanent|until|since|always|never|each|every)\b|(?:по-прежнему|до сих пор|сейчас|оста[её]тся|сохраня[её]тся|зажив[а-я]*|травм[а-я]*|ран[а-я]*|бинт[а-я]*|судебн[а-я]*|запрет[а-я]*|доказательств[а-я]*|обязан[а-я]*|будет|долж[а-я]*|принадлеж[а-я]*|хранит|продолжа[её]т)/iu;
 const highWater=state.history.at(-1)?.source??0;
 const explicitCue=String(primary??'').slice(0,2000),cueTerms=[...new Set(lexicalTerms(explicitCue))].slice(0,100);
 const cueForms=new Set(cueTerms.flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const episodeCue=r=>{
  if(explicitCue.toLowerCase().includes(r.id.toLowerCase()))return true;
  const holderTerms=new Set(lexicalTerms(r.known.join(' ')).flatMap(lexicalForms));
  const terms=[...new Set(lexicalTerms(r.text+' '+r.id.replace(/_/g,' ')))].filter(w=>w.length>=4&&!lexicalForms(w).some(k=>holderTerms.has(k)));
  return terms.filter(w=>lexicalForms(w).some(k=>cueForms.has(k))).length>=2;
 };
 const episodicState=r=>r.kind==='state'&&!r.lifetime&&r.source===r.created&&r.source<=highWater-32&&episode.test(r.text)&&!ongoing.test(r.text)&&!duty.test(r.text)&&!episodeCue(r);
 const sourceEpisode=r=>(state.completedEpisodeIds?.has(r.id)||state.socialOptionalIds?.has(r.id))&&!episodeCue(r);
 const backgroundThread=r=>r.kind==='thread'&&state.backgroundIds?.has(r.id)&&!r.lifetime&&!duty.test(r.text);
 const residency=sceneResidency(state,{sceneText,playerName,primary,coveredAt,projectAudience,measure,budget,journalMatch,sharedAllocator});
 // A semantic hit is a retrieval signal, not a mandatory classification.
 // Only previously eligible, covered older independent knowledge/personal
 // detail may compete. Keep current/nearby states, explicit duties, slots,
 // health, carried objects and ambiguous audiences on their existing path.
 const directOptional=r=>sharedAllocator&&r.source<=highWater-32&&!duty.test(r.text)&&(r.kind==='knowledge'||residency.contextual.has(r.id)||['item','relationship','trait','preference','belief'].includes(r.kind)&&residency.remote.has(r.id));
 const coldActive=new Set(state.active.filter(r=>(!residency.direct.has(r.id)||directOptional(r))&&(r.kind==='knowledge'||backgroundThread(r)||episodicState(r)||sourceEpisode(r)||residency.remote.has(r.id)||residency.contextual.has(r.id))&&r.status==='active'&&!r.due&&!r.slot&&coveredAt(r.source,state.branch)&&coveredAt(r.created,state.branch)&&!projectAudience(r).audienceWarning));
 const coldHistory=new Set(state.protectedHistory.filter(r=>{
  if(r.branch===state.branch&&!r.superseded&&['done','cancelled'].includes(r.status)&&pinnedClosureIds.has(r.id))return false;
  if(dormantDayObservation(r)||!coveredAt(r.source,r.branch)||!coveredAt(r.created??r.source,r.branch)||projectAudience(r).audienceWarning)return false;
  // Preserve recent transitions even if the preceding text was old.
  if(r.superseded&&!coveredAt(changes.get(versionKey(r,r.branch)),r.branch))return false;
  if(Number.isInteger(r.archivedAt)&&!coveredAt(r.archivedAt,r.branch))return false;
  return r.branch!==state.branch||r.superseded||r.archived===true;
 }));
 if(!coldActive.size&&!coldHistory.size)return null;
 const candidates=[...coldActive].map((r,i)=>({key:'a:'+i,row:r,history:false}));
 // Other branches remain in the complete replay, but not in the current hand.
 for(const [i,r] of [...coldHistory].entries())if(r.branch===state.branch)candidates.push({key:'h:'+i,row:r,history:true});
 const byActive=new Map(candidates.filter(c=>!c.history).map(c=>[c.row.id,c]));
 // A historical request is never an independent recall if this exact
 // occurrence has a committed terminal result. Couple the old annotation
 // to that result by the journal's ADD/REOPEN and DONE/CANCEL boundaries,
 // not topic similarity. Never borrow a later occurrence or its audience.
 const terminal=r=>r&&['done','cancelled'].includes(r.status)&&typeof r.result==='string'&&r.result.trim();
 const intervals=new Map(),addInterval=(id,start,end,row)=>{if(!Number.isInteger(start)||!Number.isInteger(end)||start>=end||!terminal(row))return;const a=intervals.get(id)??[];a.push({start,end,row});intervals.set(id,a)};
 if(occurrences){
  const final=new Map([...state.archived,...state.active].filter(terminal).map(r=>[r.id,r]));
  for(const [id,p] of occurrences.current)if(!p.invalid)addInterval(id,p.start,p.closedAt,final.get(id));
  for(const r of occurrences.past)addInterval(r.id,r.occurrenceStart,r.occurrenceClosedAt,r);
 }
 const terminalKey=r=>JSON.stringify([r.id,r.source,r.status,r.result,r.scope,r.known]);
 const ambiguousIntervals=new Set();for(const [id,a] of intervals){a.sort((x,y)=>x.start-y.start);if(a.some((x,i)=>i>0&&x.start<=a[i-1].end)){intervals.delete(id);ambiguousIntervals.add(id);}}
 const byTerminal=new Map();for(const r of state.protectedHistory)if(terminal(r)&&r.branch===state.branch){const k=terminalKey(r),a=byTerminal.get(k)??[];a.push(r);byTerminal.set(k,a)}
 const visibleTerminals=new Set([...state.active,...(state.lifecycleRecall??[])].filter(terminal).map(terminalKey));
 const coldByRow=new Map(candidates.filter(c=>c.history).map(c=>[c.row,c]));
 for(const c of candidates){const r=c.row;if(!c.history||r.status!=='active'||!['task','thread'].includes(r.kind))continue;
  if(ambiguousIntervals.has(r.id)){c.closureUnavailable=true;continue;}
  const a=intervals.get(r.id);if(!a?.length)continue;let lo=0,hi=a.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(a[mid].start<=r.source)lo=mid+1;else hi=mid;}
  const found=a[lo-1];if(!found||r.source>=found.end)continue;
  const k=terminalKey(found.row),history=byTerminal.get(k)??[];
  c.closedOccurrence=true;
  if(history.length===1){const dep=coldByRow.get(history[0]);if(dep)c.closureDependency=dep;}
  else if(history.length>1||!visibleTerminals.has(k))c.closureUnavailable=true;
 }
 const depOf=c=>c.closureDependency??(!c.closedOccurrence&&c.history?byActive.get(c.row.id):null);

 const words=[...new Set(lexicalTerms(String(query).slice(-12000)))].slice(-180);
 const exact=new Set(words.flatMap(lexicalForms)),semantic=new Set(words.flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const cards=candidates.map(c=>({id:c.key,title:'',text:projectAudience(c.row).text+' '+(projectAudience(c.row).result??'')+' '+c.row.id.replace(/_/g,' ')+' '+c.row.known.join(' ')}));
 const hits=typeof rank==='function'?rank(cards):[];
 const ranked=new Map(hits.map(x=>[x.volume,x.score]));
 // The newest explicit cue is not a background fact hint. Never let a long
 // recent scene, recurring names or a hundred similar ledger records drown it.
 const primaryWords=[...new Set(lexicalTerms(String(primary??'').slice(0,2000)))].slice(0,100);
 const primaryExact=new Set(primaryWords.flatMap(lexicalForms)),primarySemantic=new Set(primaryWords.flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const primaryRank=new Map(primaryWords.length&&typeof rank==='function'?rank(cards,primary).map(x=>[x.volume,x.score]):[]);
 // Distinctive primary terms (including bilingual concept matches) must
 // outrank ubiquitous scene vocabulary. Weight by this actual candidate pool.
 const termForms=candidates.map(c=>new Set(lexicalTerms(projectAudience(c.row).text+' '+c.row.id.replace(/_/g,' ')).flatMap(lexicalForms)));
 const distinctive=new Map(candidates.map(c=>[c.key,0]));
 for(const w of primaryWords){
  const literal=lexicalForms(w),concept=[...new Set([...literal,...localTerms(w).flatMap(lexicalForms)])];
  const matches=termForms.flatMap((forms,i)=>concept.some(k=>forms.has(k))?[i]:[]);
  const rarity=Math.log1p(candidates.length/Math.max(1,matches.length));
  for(const i of matches)distinctive.set(candidates[i].key,distinctive.get(candidates[i].key)+rarity*(literal.some(k=>termForms[i].has(k))?24:20));
 }
 // Names in a scene (or in a synthesized profile hint) alone do not
 // make all old private notebook entries, beliefs or offscreen motives
 // relevant. For optional, source-covered old rows require a topic from
 // the actual observed scene or primary cue. This gate never changes
 // stored knowledge, mandatory states or the direct-pinned selection.
 const actualScene=String(sceneText||query)+' '+String(primary??'');
 const names=[...new Set([playerName,...state.active.flatMap(r=>r.known??[])].filter(Boolean))];
 const nameForms=new Set(names.flatMap(n=>(nominaSearchNames([{id:n,en:n,ru:n}]).get(n)??[]).flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const broad=new Set('scene story fact item detail source current world state name person player character knowledge known knows recorded told learned heard saw watched thought felt said asked remembered discussed mentioned completely ordinary old new time day evening morning night place moment always still really previous future now scene facts things история факт сцена запись текущий персонаж имя вещи деталь сказал сказала знает узнал узнала вспомнил вспомнила подумал подумала теперь потом раньше снова всегда сегодня завтра вчера время'.split(' '));
 const topical=w=>w.length>=4&&!broad.has(w)&&!lexicalForms(w).some(x=>nameForms.has(x));
 const sceneTopics=[...new Set(lexicalTerms(actualScene).filter(topical))].slice(-140);
 const sceneTopicExact=new Set(sceneTopics);
 const topicForms=new Set(sceneTopics.flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const topicFrequency=new Map();for(const c of candidates)for(const w of new Set(lexicalTerms(projectAudience(c.row).text).filter(topical)))topicFrequency.set(w,(topicFrequency.get(w)??0)+1);
 const sceneNumeric=numericKeys(actualScene);
 const gated=r=>r.source<=highWater-32&&(['knowledge','trait','preference','belief','thread'].includes(r.kind)||state.socialOptionalIds?.has(r.id))&&!duty.test(r.text);
 const hasActualTopic=(r,semanticHit)=>{
  const typed=numericKeys(r.text);if([...sceneNumeric.typed].some(k=>typed.typed.has(k))||[...sceneNumeric.all].some(k=>k.startsWith('number:')&&typed.all.has(k)))return true;
  if(actualScene.toLowerCase().includes(r.id.toLowerCase()))return true;
  if(semanticHit?.foreground===true&&semanticHit.score>=6&&Number.isFinite(semanticHit.contrast)&&semanticHit.contrast>=.012)return true;
  const terms=[...new Set(lexicalTerms(r.text+' '+(r.result??'')).filter(topical))];
  const hits=terms.filter(w=>lexicalForms(w).some(x=>topicForms.has(x)));
  return hits.length>=2||hits.some(w=>w.length>=5&&sceneTopicExact.has(w)&&(topicFrequency.get(w)??0)<=Math.max(3,Math.ceil(candidates.length*.08)));
 };
 // A low-contrast dense ranking can be drowned by dozens of repeated
 // same-character facts. Re-rank at most one candidate only within an
 // independently matched topic and participant. Use actual scene words,
 // not profile/name hints appended to the synthesized query. The full
 // exact source fingerprint is still required by journalRank.
 let rescued=null;
 if(typeof journalRank==='function'){
  const aliasIndex=nominaSearchNames(names.map(n=>({id:n,en:n,ru:n}))),participants=matchedSearchNames(actualScene,aliasIndex);
  const topical3=w=>w.length>=3&&!broad.has(w)&&!lexicalForms(w).some(x=>nameForms.has(x));
  const rawTopics=[...new Set(lexicalTerms(actualScene).filter(topical3))].slice(-140);
  const sceneForms=new Set(rawTopics.flatMap(lexicalForms));
  const topicAnchors=new Map();for(const w of rawTopics){for(const k of [...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]){const list=topicAnchors.get(k)??new Set();list.add(w);topicAnchors.set(k,list)}}
  const actualLinguistic={anchors:(journalLinguistic?.anchors??[]).filter(a=>lexicalTerms(a.word).some(w=>sceneForms.has(w))&&topical3(a.word))};
  for(const a of actualLinguistic.anchors)for(const v of a.variants??[])if(v.weight>=.65&&topical3(v.term)){for(const k of lexicalForms(v.term)){const list=topicAnchors.get(k)??new Set();list.add(a.word);topicAnchors.set(k,list)}}
  const support=new Map(),frequency3=new Map();
  for(const c of candidates){if(c.history)continue;const r=projectAudience(c.row),found=new Set();for(const w of new Set(lexicalTerms(r.text).filter(topical3)))if(lexicalForms(w).some(k=>topicAnchors.has(k)))found.add(w);
   for(const h of linguisticHits(actualLinguistic,r.text))if(topical3(h.term))found.add(h.term);
   support.set(c,found);for(const w of found)frequency3.set(w,(frequency3.get(w)??0)+1);
  }
  const subjectMatches=r=>{const named=matchedSearchNames(String(r.subject??'')+' '+r.text.slice(0,70),aliasIndex);return r.known.some(n=>participants.has(n)&&named.has(n));};
  const corridor=[];
  for(const c of candidates){const r=projectAudience(c.row);if(c.history||!gated(r)||!subjectMatches(r)||hasActualTopic(r,journalMatch(c.row)))continue;
   const h=journalRank(c.row);if(!h)continue;
   const tokens=[...(support.get(c)??[])].filter(w=>(frequency3.get(w)??0)<=Math.max(3,Math.ceil(candidates.length*.08))&&(w.length>=5||h.rank<=8));if(!tokens.length)continue;
   const rivals=candidates.filter(other=>other!==c&&!other.history&&subjectMatches(other.row)&&tokens.some(w=>support.get(other)?.has(w))).map(other=>journalRank(other.row)).filter(Boolean);
   if(rivals.some(other=>other.similarity>=h.similarity-.005))continue;
   if(measure(JSON.stringify(r))>300)continue;
   corridor.push({c,h,topics:tokens.length});
  }
  corridor.sort((a,b)=>b.topics-a.topics||a.h.rank-b.h.rank||a.c.key.localeCompare(b.c.key));
  rescued=corridor[0]?.c;
 }
 const normQuery=String(query).toLowerCase();
 for(const c of candidates){
  const r=projectAudience(c.row),terms=[...new Set(lexicalTerms(r.text+' '+(r.result??'')+' '+r.id.replace(/_/g,' ')))];
  const literal=terms.filter(w=>lexicalForms(w).some(x=>exact.has(x))).length;
  const conceptual=terms.filter(w=>lexicalForms(w).some(x=>semantic.has(x))).length;
  const holder=lexicalTerms(r.known.join(' ')).some(w=>lexicalForms(w).some(x=>semantic.has(x)));
  const directLiteral=terms.filter(w=>lexicalForms(w).some(x=>primaryExact.has(x))).length;
  const directConcept=terms.filter(w=>lexicalForms(w).some(x=>primarySemantic.has(x))).length;
  c.score=Math.min(40,ranked.get(c.key)??0)+literal*3+conceptual+Number(holder)*2+directLiteral*18+directConcept*10+Math.min(40,primaryRank.get(c.key)??0)*3+(distinctive.get(c.key)??0)+((normQuery+' '+String(primary).toLowerCase()).includes(r.id.toLowerCase())?100:0);
  const semanticHit=!c.history?journalMatch(c.row):null;if(semanticHit)c.score+=semanticHit.score*(semanticHit.foreground?18:5);
  if(c===rescued)c.score+=40;else if(!c.history&&gated(r)&&actualScene.trim()&&!hasActualTopic(r,semanticHit))c.topicDeferred=true;
  if(c.history)c.score*=.8;
  // A recalled prior version must never stand in for its latest active state.
  const current=c.history?byActive.get(r.id):null;
  if(current&&c.score>0)current.historyScore=Math.max(current.historyScore??0,c.score+1);
 }
 // A matching earlier closure is already in the mandatory projection. Two
 // bounded companions may compete before ordinary cold recall. They are
 // still optional, measured against the same hand, and individually scoped.
 const continuity=candidates.filter(c=>!c.history&&continuityIds.has(c.row.id)&&measure(JSON.stringify(projectAudience(c.row)))<=300).sort((a,b)=>b.row.source-a.row.source||a.key.localeCompare(b.key)).slice(0,2);
 for(const c of continuity){c.continuity=true;c.topicDeferred=false;c.score=Math.max(c.score,1);}
 // A just-relevant unresolved condition can explain why a prior attempt
 // failed. Include that dated outcome, not a new prohibition or duty.
 const outcomeRows=negativeOutcomeCompanions(state,candidates.filter(c=>!c.history).map(c=>c.row),{highWater:Number.isInteger(sourceHighWater)?sourceHighWater:highWater,primary,delegated:delegatedOutcomeRecall,projectAudience,measure});
 const outcomes=candidates.filter(c=>!c.history&&outcomeRows.has(c.row.id));
 for(const c of outcomes){c.continuity=true;c.topicDeferred=false;c.score=Math.max(c.score,1);}

 // Keep at most one dated state result in the optional budget. Never
 // promote superseded versions or borrow the reviewed assertion's holders.
 const dated=candidates.filter(c=>c.history&&!c.row.superseded&&datedOutcomeIds.has(c.row.id)&&
  measure(JSON.stringify(projectAudience(c.row)))<=400).sort((a,b)=>b.row.source-a.row.source)[0];
 if(dated){dated.continuity=true;dated.score=Math.max(dated.score,1);}
 for(const c of candidates)c.score=Math.max(c.score,c.historyScore??0);
 candidates.sort((a,b)=>Number(!!b.continuity)-Number(!!a.continuity)||b.score-a.score||Number(a.history)-Number(b.history)||b.row.source-a.row.source||a.key.localeCompare(b.key));
 const selectedActive=new Set(),selectedHistory=new Set(),admitted=[];
 const view=()=>({...state,negativeOutcomeIds:outcomeRows,active:state.active.filter(r=>!coldActive.has(r)||selectedActive.has(r)),protectedHistory:state.protectedHistory.filter(r=>!coldHistory.has(r)||selectedHistory.has(r))});
 const note=()=>{const a=coldActive.size-selectedActive.size,h=coldHistory.size-selectedHistory.size;
  const threads=[...coldActive].filter(r=>backgroundThread(r)&&!selectedActive.has(r)).length,episodes=[...coldActive].filter(r=>(episodicState(r)||sourceEpisode(r))&&!selectedActive.has(r)).length;
  const remote=[...coldActive].filter(r=>residency.remote.has(r.id)&&!selectedActive.has(r)).length,personal=[...coldActive].filter(r=>residency.contextual.has(r.id)&&!selectedActive.has(r)).length;
  return a||h?'World Pulse contextual hand: '+a+' older independent knowledge/background records'+(threads||episodes||remote||personal?' (incl. '+threads+' background threads, '+episodes+' old episodic observations, '+remote+' scene-remote active records, '+personal+' context-dependent personal details)':'')+' and '+h+' historical private versions deferred to the original journal. Selected rows keep exact original IDs, chronology, scope and holders. Deferred live states remain active; never invent their contents. Omission is NOT loss, resolution, publicity or disclosure. Do not invent missing contents, infer knowledge from absence, or create a duplicate merely because an existing row is not shown. Use only delivered exact IDs for operations; newly disclosed information needs original evidence. Historical holders never establish current access.':''};
 const base=()=>render(view(),note());
 const mandatoryView=view(),mandatoryNote=note();
 const mandatory=measure(render(mandatoryView,mandatoryNote));
 let room=target-mandatory;
 for(const c of candidates){
  if(c.closureUnavailable||c.topicDeferred||c.score<=0&&words.length)continue;
  const r=c.row,selected=c.history?selectedHistory:selectedActive;
  if(selected.has(r))continue;
  const dep=depOf(c);
  if(dep&&!(dep.history?selectedHistory:selectedActive).has(dep.row))continue;
  // Conservative per-record cost, final projection measured below.
  const cost=measure(JSON.stringify(projectAudience(r)));
  if(cost>room)continue;
  room-=cost;selected.add(r);admitted.push(c);
 }
 let content=base();
 while(measure(content)>target&&admitted.length){
  const c=admitted.pop();(c.history?selectedHistory:selectedActive).delete(c.row);
  for(const v of candidates)if(v.history&&depOf(v)===c)selectedHistory.delete(v.row);
  content=base();
 }
 if(!sharedAllocator&&measure(content)>=measure(original))return null;
 const snapshot=()=>{const content=base(),tokens=measure(content),originalTokens=measure(original);return {view:view(),note:note(),mandatoryView,mandatoryNote,topicDeferredRows:candidates.filter(c=>!c.history&&c.topicDeferred&&!selectedActive.has(c.row)).map(c=>projectAudience(c.row)),content,diagnostics:{target,mandatory,originalTokens,tokens,saved:originalTokens-tokens,activeDeferred:coldActive.size-selectedActive.size,historicalDeferred:coldHistory.size-selectedHistory.size,activeRecalled:selectedActive.size,historicalRecalled:selectedHistory.size,activeCandidates:coldActive.size,topicDeferred:candidates.filter(c=>c.topicDeferred).length,topicRescued:rescued&&selectedActive.has(rescued.row)?1:0,continuityRecalled:continuity.filter(c=>selectedActive.has(c.row)).length,continuityRecalledIds:continuity.filter(c=>selectedActive.has(c.row)).map(c=>c.row.id),negativeOutcomeRecalledIds:outcomes.filter(c=>selectedActive.has(c.row)).map(c=>c.row.id),datedOutcomeRecalled:dated&&selectedHistory.has(dated.row)?1:0,datedOutcomeRecalledIds:dated&&selectedHistory.has(dated.row)?[dated.row.id]:[],remoteActiveCandidates:residency.remote.size,remoteActiveDeferred:[...coldActive].filter(r=>residency.remote.has(r.id)&&!selectedActive.has(r)).length,directActivePinned:[...residency.direct].filter(id=>!coldActive.has(active.get(id))).length,...(sharedAllocator?{directActiveCandidates:residency.direct.size,directActiveContextual:[...residency.direct].filter(id=>coldActive.has(active.get(id))).length}:{}),contextualActiveCandidates:residency.contextual.size,contextualActiveDeferred:[...coldActive].filter(r=>residency.contextual.has(r.id)&&!selectedActive.has(r)).length,backgroundThreadCandidates:[...coldActive].filter(backgroundThread).length,backgroundThreadDeferred:[...coldActive].filter(r=>backgroundThread(r)&&!selectedActive.has(r)).length,episodicStateCandidates:[...coldActive].filter(r=>episodicState(r)||sourceEpisode(r)).length,completedEpisodeCandidates:[...coldActive].filter(sourceEpisode).length,completedEpisodeDeferred:[...coldActive].filter(r=>sourceEpisode(r)&&!selectedActive.has(r)).length,episodicStateDeferred:[...coldActive].filter(r=>(episodicState(r)||sourceEpisode(r))&&!selectedActive.has(r)).length,historicalCandidates:coldHistory.size,mandatoryOverflow:Math.max(0,mandatory-target)}}};
 if(!sharedAllocator)return snapshot();
 // The common allocator uses the exact same source-validated journal
 // renderer. A selection is a disposable view, never a replay mutation.
 const key=c=>'wp:'+c.key,byKey=new Map(candidates.map(c=>[key(c),c]));
 const dependency=depOf;
 const eligibleCandidates=candidates.filter(c=>!c.closureUnavailable&&(c.continuity||!c.topicDeferred&&!(c.score<=0&&words.length))),included=new Set(eligibleCandidates.map(key)),required=new Set();
 function include(c,hard=false){const id=key(c);included.add(id);if(hard)required.add(id);const d=dependency(c);if(d)include(d,hard)}
 for(const c of eligibleCandidates)include(c,!!c.continuity);
 const dependencies=new Set(candidates.filter(c=>included.has(key(c))).map(dependency).filter(Boolean));
 const items=candidates.filter(c=>included.has(key(c))).map(c=>{
  const hit=!c.history?journalMatch(c.row):null,dep=dependency(c);
  return {id:key(c),score:c.score,tier:c.continuity?4:hit?.foreground&&hit.score>=6?3:primaryRank.get(c.key)>0||distinctive.get(c.key)>0?2:1,required:required.has(key(c)),dependencyOnly:c.topicDeferred||c.score<=0||dependencies.has(c),semanticForeground:hit?.foreground===true&&hit.score>=6&&Number.isFinite(hit.contrast)&&hit.contrast>=.012,requires:dep?[key(dep)]:[],text:projectAudience(c.row).text};
 });
 function withSelection(ids,fn){
  const a=[...selectedActive],h=[...selectedHistory];selectedActive.clear();selectedHistory.clear();
  try{
   for(const id of ids){const c=byKey.get(id);if(!c||!included.has(id))throw Error('Unknown journal candidate');(c.history?selectedHistory:selectedActive).add(c.row)}
   for(const id of required)if(!ids.has(id))throw Error('Missing required journal outcome');
   for(const id of ids){const dep=dependency(byKey.get(id));if(dep&&!ids.has(key(dep)))throw Error('Journal selection lacks current version')}
   return fn();
  }finally{selectedActive.clear();selectedHistory.clear();for(const x of a)selectedActive.add(x);for(const x of h)selectedHistory.add(x)}
 }
 const offer={layer:'world-pulse',items,required,render:ids=>withSelection(ids,base),select:ids=>withSelection(ids,()=>{const selected=snapshot();const mandatory=measure(render(mandatoryView,mandatoryNote));selected.diagnostics={...selected.diagnostics,shared:true,target:budget,mandatory,mandatoryOverflow:Math.max(0,mandatory-budget)};return selected})};
 return {...snapshot(),sharedOffer:offer};

}
