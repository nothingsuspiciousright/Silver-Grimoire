import {sceneResidency} from './scene-residency.mjs';
// A constrained projection, never a journal mutation. Old independent
// knowledge and reviewed historical versions may rotate out of the prompt.
// The full replay still controls operations, restrictions and awareness.
import {dormantDayObservation} from './anima.mjs';
import {lexicalTerms,lexicalForms,localTerms} from '../linguistic-precision.js';
const versionKey=(r,branch)=>JSON.stringify([branch,r.id,r.source,r.text,r.status,r.known,r.result]);
export function worldPulseHand(state,{budget,coveredAt,projectAudience,query='',primary='',sceneText='',playerName='',journalMatch=()=>null,rank,measure,render,original,pinnedClosureIds=new Set()}){
 const target=Math.floor(budget*.55);
 if(!Number.isFinite(target)||typeof coveredAt!=='function'||measure(original)<=target)return null;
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
 const sourceEpisode=r=>state.completedEpisodeIds?.has(r.id)&&!episodeCue(r);
 const backgroundThread=r=>r.kind==='thread'&&state.backgroundIds?.has(r.id)&&!r.lifetime&&!duty.test(r.text);
 const residency=sceneResidency(state,{sceneText,playerName,primary,coveredAt,projectAudience,measure,budget,journalMatch});
 const coldActive=new Set(state.active.filter(r=>!residency.direct.has(r.id)&&(r.kind==='knowledge'||backgroundThread(r)||episodicState(r)||sourceEpisode(r)||residency.remote.has(r.id)||residency.contextual.has(r.id))&&r.status==='active'&&!r.due&&!r.slot&&coveredAt(r.source,state.branch)&&coveredAt(r.created,state.branch)&&!projectAudience(r).audienceWarning));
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
  if(c.history)c.score*=.8;
  // A recalled prior version must never stand in for its latest active state.
  const current=c.history?byActive.get(r.id):null;
  if(current&&c.score>0)current.historyScore=Math.max(current.historyScore??0,c.score+1);
 }
 for(const c of candidates)c.score=Math.max(c.score,c.historyScore??0);
 candidates.sort((a,b)=>b.score-a.score||Number(a.history)-Number(b.history)||b.row.source-a.row.source||a.key.localeCompare(b.key));
 const selectedActive=new Set(),selectedHistory=new Set(),admitted=[];
 const view=()=>({...state,active:state.active.filter(r=>!coldActive.has(r)||selectedActive.has(r)),protectedHistory:state.protectedHistory.filter(r=>!coldHistory.has(r)||selectedHistory.has(r))});
 const note=()=>{const a=coldActive.size-selectedActive.size,h=coldHistory.size-selectedHistory.size;
  const threads=[...coldActive].filter(r=>backgroundThread(r)&&!selectedActive.has(r)).length,episodes=[...coldActive].filter(r=>(episodicState(r)||sourceEpisode(r))&&!selectedActive.has(r)).length;
  const remote=[...coldActive].filter(r=>residency.remote.has(r.id)&&!selectedActive.has(r)).length,personal=[...coldActive].filter(r=>residency.contextual.has(r.id)&&!selectedActive.has(r)).length;
  return a||h?'World Pulse contextual hand: '+a+' older independent knowledge/background records'+(threads||episodes||remote||personal?' (incl. '+threads+' background threads, '+episodes+' old episodic observations, '+remote+' scene-remote active records, '+personal+' context-dependent personal details)':'')+' and '+h+' historical private versions deferred to the original journal. Selected rows keep exact original IDs, chronology, scope and holders. Deferred live states remain active; never invent their contents. Omission is NOT loss, resolution, publicity or disclosure. Do not invent missing contents, infer knowledge from absence, or create a duplicate merely because an existing row is not shown. Use only delivered exact IDs for operations; newly disclosed information needs original evidence. Historical holders never establish current access.':''};
 const base=()=>render(view(),note());
 const mandatoryView=view(),mandatoryNote=note();
 const mandatory=measure(render(mandatoryView,mandatoryNote));
 let room=target-mandatory;
 for(const c of candidates){
  if(c.score<=0&&words.length)continue;
  const r=c.row,selected=c.history?selectedHistory:selectedActive;
  if(selected.has(r))continue;
  const dependent=c.history?active.get(r.id):null;
  if(dependent&&coldActive.has(dependent)&&!selectedActive.has(dependent))continue;
  // Conservative per-record cost, final projection measured below.
  const cost=measure(JSON.stringify(projectAudience(r)));
  if(cost>room)continue;
  room-=cost;selected.add(r);admitted.push(c);
 }
 let content=base();
 while(measure(content)>target&&admitted.length){
  const c=admitted.pop();(c.history?selectedHistory:selectedActive).delete(c.row);
  if(!c.history)for(const r of selectedHistory)if(r.id===c.row.id)selectedHistory.delete(r);
  content=base();
 }
 if(measure(content)>=measure(original))return null;
 return {view:view(),note:note(),mandatoryView,mandatoryNote,content,diagnostics:{target,mandatory,originalTokens:measure(original),tokens:measure(content),saved:measure(original)-measure(content),activeDeferred:coldActive.size-selectedActive.size,historicalDeferred:coldHistory.size-selectedHistory.size,activeRecalled:selectedActive.size,historicalRecalled:selectedHistory.size,activeCandidates:coldActive.size,remoteActiveCandidates:residency.remote.size,remoteActiveDeferred:[...coldActive].filter(r=>residency.remote.has(r.id)&&!selectedActive.has(r)).length,directActivePinned:residency.direct.size,contextualActiveCandidates:residency.contextual.size,contextualActiveDeferred:[...coldActive].filter(r=>residency.contextual.has(r.id)&&!selectedActive.has(r)).length,backgroundThreadCandidates:[...coldActive].filter(backgroundThread).length,backgroundThreadDeferred:[...coldActive].filter(r=>backgroundThread(r)&&!selectedActive.has(r)).length,episodicStateCandidates:[...coldActive].filter(r=>episodicState(r)||sourceEpisode(r)).length,completedEpisodeCandidates:[...coldActive].filter(sourceEpisode).length,completedEpisodeDeferred:[...coldActive].filter(r=>sourceEpisode(r)&&!selectedActive.has(r)).length,episodicStateDeferred:[...coldActive].filter(r=>(episodicState(r)||sourceEpisode(r))&&!selectedActive.has(r)).length,historicalCandidates:coldHistory.size,mandatoryOverflow:Math.max(0,mandatory-target)}};
}
