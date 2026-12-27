// Source-covered scene residency is a retrieval policy only. Deferring a
// record never ends its state, changes its source, or supplies knowledge.
import {nominaSearchNames,searchNameKey} from '../nomina-search.js';
import {lexicalTerms,lexicalForms,localTerms} from '../linguistic-precision.js';
const ownKinds=new Set(['state','item','relationship','health','trait','preference','belief','location']);
const optionalKinds=new Set(['item','relationship','trait','preference','belief']);
const liveDuty=/\b(?:promis[a-z]*|owe[sd]?|must|obligat[a-z]*|deadline|due|appointment|required|forbid[a-z]*|ordered|until|will|waiting|pending|schedule[a-z]*|consent|boundary|boundaries|restriction[s]?)\b|(?:обеща[а-я]*|долж[а-я]*|обязан[а-я]*|запрет[а-я]*|срок[а-я]*|согласие|границ[а-я]*)/iu;
const hardDuty=/\b(?:promis[a-z]*|owe[sd]?|must|obligat[a-z]*|deadline|due|appointment|required|forbid[a-z]*|ordered|will|waiting|pending|schedule[a-z]*)\b|(?:обеща[а-я]*|долж[а-я]*|обязан[а-я]*|запрет[а-я]*|срок[а-я]*|назнач[а-я]* встреч)/iu;
const urgentHealth=/\b(?:acute|emergency|unconscious|critical|life-threatening|urgent|severe|bleeding|in shock|dying|unable to breathe)\b|(?:остр[а-я]*|неотлож[а-я]*|без сознания|критическ[а-я]*|срочн[а-я]*|тяжел[а-я]*|кровотеч[а-я]*|умира[а-я]*)/iu;
const carried=/\b(?:currently (?:holds?|carries?|wears?|has)|in (?:her|his|their) (?:hand|pocket|satchel|bag)|wearing|carrying|wears?|carries?|on (?:her|his|their) person)\b|(?:держит в руке|носит с собой|надет[а-я]*|сейчас в кармане|при себе)/iu;
const globalRule=/\b(?:law|laws|court|judge|legal|restrain[a-z]*|ban(?:ned|s)?|world rules?|universal|public rule|curfew|emergency|evacuat[a-z]*|quarantine|all (?:people|residents|characters|students|citizens)|everyone|no one|nobody|anyone|each (?:person|student|citizen))\b|(?:судебн[а-я]*|закон[а-я]*|комендантск[а-я]*|карантин[а-я]*|эвакуац[а-я]*|все жители|всем запрещено|никому нельзя)/iu;
const phrase=s=>' '+searchNameKey(s)+' ';
const stop=new Set('current scene story remains still ongoing established explicit actual confirmed already original related different distinct evidence source detail marked known found learned said told private knows information event action fact state player person character world subject owner named claims knows said asks about old previous future now today tomorrow yesterday current location active place time date day each evening morning night точный прежний нынешний текущий история факт сцена персонаж известно узнал сказала говорит сказал теперь потом раньше сегодня завтра вчера тогда'.split(' '));
function subjectAliases(name){
 const parts=searchNameKey(name).split(' '),all=nominaSearchNames([{id:name,en:name,ru:name}]).get(name)??[];
 // For absence, be deliberately conservative: shared or ambiguous short
 // forms keep records resident rather than grant any identity or permission.
 for(const word of parts)if(word.length>=4)all.push(...(nominaSearchNames([{id:name,en:word,ru:word}]).get(name)??[]));
 return [...new Set(all)];
}
const matches=(body,aliases)=>aliases.some(a=>body.includes(' '+a+' '));
export function sceneResidency(state,{sceneText='',playerName='',primary='',coveredAt,projectAudience=r=>r,measure,budget,journalMatch=()=>null,sharedAllocator=false}={}){
 const remote=new Set(),direct=new Set(),contextual=new Set();
 if(typeof coveredAt!=='function'||!String(sceneText).trim()||!String(playerName).trim())return {remote,direct,contextual};
 const active=state.active,known=[...new Set([playerName,...active.flatMap(r=>r.known??[])])],aliases=new Map(known.map(n=>[n,subjectAliases(n)]));
 const scene=phrase(sceneText+' '+primary+' '+playerName),scenePeople=known.filter(n=>matches(scene,aliases.get(n)));
 const observedPeople=known.filter(n=>matches(phrase(sceneText+' '+primary),aliases.get(n)));
 if(!scenePeople.length)return {remote,direct,contextual};
 const allNames=new Set(known.flatMap(n=>aliases.get(n).flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const terms=new Map(),frequency=new Map();
 for(const r of active){
  const words=[...new Set(lexicalTerms(r.text+' '+r.id.replace(/_/g,' ')))].filter(w=>w.length>=3&&!stop.has(w)&&!lexicalForms(w).some(k=>allNames.has(k)));
  const forms=new Set(words.flatMap(lexicalForms));terms.set(r,forms);for(const k of forms)frequency.set(k,(frequency.get(k)??0)+1);
 }
 const cue=String(primary??'').slice(0,2000),cueWords=[...new Set(lexicalTerms(cue))].filter(w=>w.length>=3&&!stop.has(w)&&!lexicalForms(w).some(k=>allNames.has(k))).slice(0,100);
 const rareMatches=r=>{
  const set=terms.get(r),matched=[];
  for(const w of cueWords){const forms=[...new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)])];const matching=forms.filter(k=>set.has(k));if(!matching.length)continue;
   const count=Math.max(...matching.map(k=>frequency.get(k)??0));
   if(count<=Math.max(3,Math.ceil(active.length*.08)))matched.push({w,count});}
  return matched;
 };
 const candidates=[];
 for(const r of active){
  if(r.status!=='active'||!coveredAt(r.source,state.branch)||!coveredAt(r.created,state.branch)||projectAudience(r).audienceWarning)continue;
  const exact=cue.toLowerCase().includes(r.id.toLowerCase()),hits=rareMatches(r);
  const dense=journalMatch(r),semantic=!!dense?.foreground&&dense.score>=6&&Number.isFinite(dense.contrast)&&dense.contrast>=.012;
  const weak=!semantic&&dense?.weak===true&&r.known.some(n=>scenePeople.includes(n));
  if(exact||hits.length>=2||semantic||weak)candidates.push({r,weak:weak&&!exact&&hits.length<2,rank:(exact?1000:0)+hits.reduce((n,x)=>n+Math.log1p(active.length/Math.max(1,x.count)),0)+(semantic?dense.score*3:0)+(weak?1:0)});
 }
 candidates.sort((a,b)=>b.rank-a.rank||b.r.source-a.r.source||a.r.id.localeCompare(b.r.id));
 let room=Math.min(1600,Math.floor((budget??24000)*.08));
 let weakPinned=false;for(const {r,weak} of candidates){const cost=measure?measure(JSON.stringify(projectAudience(r))):0;if(cost>room||direct.size>=4||weak&&(weakPinned||cost>300))continue;room-=cost;direct.add(r.id);if(weak)weakPinned=true;}
 const high=state.history.at(-1)?.source??0;
 if(!observedPeople.length)return {remote,direct,contextual};
 for(const r of active){
  if(!ownKinds.has(r.kind)||r.status!=='active'||r.due||r.slot||r.source>high-32||!coveredAt(r.source,state.branch)||!coveredAt(r.created,state.branch)||!['HIDDEN','KNOWN'].includes(r.scope)||!r.known?.length||projectAudience(r).audienceWarning||direct.has(r.id)&&!(sharedAllocator&&optionalKinds.has(r.kind)))continue;
  if(globalRule.test(r.text)||hardDuty.test(r.text))continue;
  const body=phrase(r.text+' '+(r.subject??'')+' '+r.id.replace(/_/g,' '));
  const resident=r.known.some(n=>scenePeople.includes(n))||scenePeople.some(n=>matches(body,aliases.get(n)));
  // A named holder must also be the actual subject/participant in this
  // claim. Do not rotate broad world observations or anonymous rules.
  const subject=phrase((r.subject??'')+' '+r.text.slice(0,100));
  if(!r.known.some(n=>matches(subject,aliases.get(n)??subjectAliases(n))))continue;
  if(rareMatches(r).length>=2&&!(sharedAllocator&&optionalKinds.has(r.kind)))continue;
  if(!resident){if(r.kind!=='health'||!urgentHealth.test(r.text))remote.add(r.id);continue}
  // A participant's entire accumulated inventory/personality is not the
  // current scene. Retain current constraints, location, health, duty,
  // carried objects, and explicit focus. Only older source-covered
  // personal details compete for contextual recall.
  if(!optionalKinds.has(r.kind)||r.kind!=='item'&&liveDuty.test(r.text)||r.kind==='item'&&(carried.test(r.text)||matches(subject,aliases.get(playerName))))continue;
  contextual.add(r.id);
 }
 return {remote,direct,contextual};
}
