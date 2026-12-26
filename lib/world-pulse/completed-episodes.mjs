// Rendering-only temporal classification. The source journal still has the
// original active ID and its exact audience. No completion of a duty, no
// expiry of a state, and no audience/branch transition is inferred here.
import {normalize} from './core.mjs';
import {sourceBody} from './aeterna.mjs';

// Narrow positive grammar: a bounded, concrete action in the simple past.
// Do not classify reports, mental states, object transfers, medical states,
// rules, plans or ongoing actions as completed episodes based on tense.
const eventVerb=/^(?:photographed|visited|attended|published|performed|baked|cooked|painted|sketched|wrote|recorded|played|сфотографировал(?:а|и)?|посетил(?:а|и)?|опубликовал(?:а|и)?|исполнил(?:а|и)?|исп[её]к(?:ла|ли)?|приготовил(?:а|и)?|нарисовал(?:а|и)?|написал(?:а|и)?|записал(?:а|и)?|сыграл(?:а|и)?)\s+\p{L}/iu;
const uncertain=/\b(?:not|never|no|neither|if|unless|whether|may|might|would|could|should|must|will|still|yet|already|only|since|until|during|while|because|although|however|continues?|remains?|keeps?|ongoing|always|each|every|habit(?:ual)?|daily|tomorrow|next|seems?|apparently|possibly|allegedly|rumou?r|imagined|dreamed|pretended|thought|suspect(?:s|ed)?|believ(?:es|ed)|claimed|reported|said|told|promis[a-z]*|owe[sd]?|obligat[a-z]*|deadline|due|scheduled|appointment|agreed|ordered|require[a-z]*|restrain[a-z]*|restrict[a-z]*|forbid[a-z]*|law|laws|rule[s]?|polic(?:y|ies)|court|evidence|schedule[s]?|calendar|password[s]?|combination[s]?|injur[a-z]*|wound[a-z]*|hurt|pain|heal[a-z]*|broken|damage[a-z]*|missing|health|sick|medic[a-z]*|hospital|doctor[s]?|clinic|bandag[a-z]*|bruis[a-z]*|ownership|custody|owns?|belongs?|possession|keys?|locked|threat[a-z]*|secret|permission|consent|boundary|boundaries)\b|(?<!\p{L})(?:не|ни|если|пока|хотя|либо|возможно|якобы|словно|кажется|думал[а-я]*|говорил[а-я]*|сказал[а-я]*|план[а-я]*|обеща[а-я]*|долж[а-я]*|обязан[а-я]*|запрет[а-я]*|срок[а-я]*|судебн[а-я]*|закон[а-я]*|правил[а-я]*|парол[а-я]*|расписани[а-я]*|врач[а-я]*|больниц[а-я]*|травм[а-я]*|ран[а-я]*|зажив[а-я]*|бинт[а-я]*|боль[а-я]*|владел[а-я]*|принадлеж[а-я]*|хранит[а-я]*|ключ[а-я]*|угроз[а-я]*|секрет[а-я]*|тайн[а-я]*|разреш[а-я]*|согласие|границ[а-я]*|сегодня|завтра|снова|всегда|ещё|еще|до сих пор|по-прежнему|оста[её]тся|продолжа[её]т)(?!\p{L})/iu;
// No semicolon, quotation, parenthetical, compound or subordinate clauses.
// This is intentionally incomplete: uncertain assertions stay resident.
const singleClause=/^[\p{L}\p{M}\p{N}\s'’\-.,]+$/u;
const compounds=/\b(?:and|or|but|that|which|who|whose|where|when|with(?:in|out)?|as|for|to)\b|(?<!\p{L})(?:и|или|но|что|чтобы|котор[а-я]*|когда|где|для|чем)(?!\p{L})/iu;
const canonical=s=>normalize(s).replace(/[.]$/u,'').trim();
function purePastEpisode(row){
 const text=canonical(row.text);
 if(!singleClause.test(text)||text.includes('.')||text.includes(',')||uncertain.test(text))return false;
 const actors=[...new Set([row.subject,...(row.known??[])].map(normalize).filter(Boolean))].sort((a,b)=>b.length-a.length);
 // Explicit actor identity, not guessing from a person's surname or alias.
 for(const name of actors){
  if(!text.startsWith(name+' '))continue;
  const rest=text.slice(name.length+1);
  if(eventVerb.test(rest)&&!compounds.test(rest))return true;
 }
 return false;
}
function exactIndependentStatement(row,chat){
 const text=canonical(row.text);
 // A partial phrase inside reported speech, conditions or another assertion
 // is not enough. Full source statement match only. Recaps can support this
 // retrieval classification, never new reviewed facts or permissions.
 for(const mode of ['original','recap']){
  const body=sourceBody(chat[row.source],mode);
  if(!body)continue;
  if(body.split(/(?<=[.!?])\s+/u).some(sentence=>canonical(sentence)===text&&!/[!?]$/u.test(sentence)))return true;
 }
 return false;
}
export function completedEpisodeIds(state,chat,{coveredAt=()=>false,sourceOK=()=>false,projectAudience=r=>r}={}){
 const ids=new Set();
 const recent=Math.max(state.history.at(-1)?.source??0,chat.length-1);
 const historicalIds=new Set((state.protectedHistory??[]).filter(r=>r.branch===state.branch).map(r=>r.id));
 // A source may be evidence of a changed assertion. Do not treat a row
 // with journal history beyond its original ADD as a standalone episode.
 const changed=new Set(state.history.filter(e=>e.branch===state.branch&&e.id&&e.op!=='ADD').map(e=>e.id));
 for(const r of state.active){
  if(r.kind!=='state'||r.status!=='active'||r.archived||r.due||r.slot||r.result||r.source!==r.created||recent-r.source<32||historicalIds.has(r.id)||changed.has(r.id))continue;
  if(!coveredAt(r.source,state.branch)||!sourceOK(r.source)||projectAudience(r).audienceWarning)continue;
  if(purePastEpisode(r)&&exactIndependentStatement(r,chat))ids.add(r.id);
 }
 return ids;
}
