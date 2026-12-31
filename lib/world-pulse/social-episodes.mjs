// Display-only: observed emotional conduct is a dated episode, not an
// evergreen instruction to perform it again. Never synthesize a psyche trait,
// infer forgiveness/escalation, alter a journal operation, or widen knowledge.
import {sourceBody} from './aeterna.mjs';
import {normalize} from './core.mjs';
import {lexicalTerms,lexicalForms,localTerms} from '../linguistic-precision.js';
import {linguisticHits} from '../linguistic-local.js';

const families=[
 [/\b(?:stared|glared|looked)\s+(?:leeringly|angrily|resentfully|bitterly|coldly)\b/iu,/\b(?:star\w*|gl[ae]r\w*|look\w*)\b.{0,60}\b(?:leer\w*|ang\w*|resent\w*|bitter\w*|cold\w*)\b/iu],
 [/\b(?:muttered|made|uttered)\s+(?:a|an)\s+(?:leering|bitter|angry|resentful|mocking|sarcastic|scornful)\s+(?:remark|comment|joke)\b/iu,/\b(?:leer\w*|bitter\w*|ang\w*|resent\w*|mock\w*|sarcas\w*|scorn\w*)\s+(?:remark|comment|joke)\b/iu],
 [/\bexpressed\s+(?:\w+\s+){0,3}(?:resentment|anger|jealousy|disappointment|frustration|contempt|gratitude|delight)\b/iu,/\b(?:resentment|anger|jealousy|disappointment|frustration|contempt|gratitude|delight)\b/iu],
 [/\b(?:grumbled|complained|scoffed|mocked|snapped)\b/iu,/\b(?:grumbl\w*|complain\w*|scoff\w*|mock\w*|snap\w*)\b/iu],
 [/(?<!\p{L})(?:буркнул[аи]?|проворчал[аи]?|негодовал[аи]?|пожаловался|пожаловалась|насмехался|насмехалась|раздраж[её]нно ответил[аи]?)(?!\p{L})/iu,/(?<!\p{L})(?:бурк\p{L}*|ворч\p{L}*|негодова\p{L}*|жалова\p{L}*|насмеш\p{L}*|раздраж\p{L}*)(?!\p{L})/iu]
];
// A claim of enduring or repeated conduct is not a dated reaction. Negation,
// conditions, reported uncertainty and concurrent live claims stay untouched.
const ambiguous=/\b(?:always|habitually|usually|every|continues?|remains?|keeps?|ongoing|currently|still|permanently|never|not|no|if|unless|might|would|could|seems?|apparently|allegedly|suspect\w*|believ\w*|imagined|dreamed|pretended|promis\w*|must|plans?|intends?|vowed|swore|will)\b|(?<!\p{L})(?:всегда|обычно|до сих пор|по-прежнему|ежедневно|продолжа\p{L}*|оста[её]тся|никогда|не|если|якобы|кажется|обеща\p{L}*|собирается|намерен\p{L}*|долж\p{L}*)(?!\p{L})/iu;
// Only pure reaction snapshots may rotate out. Mixed reports, actual
// instructions, disclosures, threats, harm, transfers and material events
// are retained even when the emotional conduct itself is history.
const mixed=/\b(?:and|but|then|while|until|after|before|because|heard|overheard|learned|saw|noticed|smelled|told|said|reported|revealed|confessed|admitted|warn\w*|threat\w*|order\w*|assign\w*|attack\w*|hit|hurt|injur\w*|damage\w*|took|gave|handed|brought|carried|carrying|stole|lost|broke|locked|closed|sent|evidence|clue|secret|due|duty|rule|law|medic\w*|health)\b|[;:!?]|(?<!\p{L})(?:и|но|затем|пока|после|перед|потому|услыш\p{L}*|узна\p{L}*|увиде\p{L}*|сообщ\p{L}*|предупред\p{L}*|угроз\p{L}*|приказ\p{L}*|травм\p{L}*|рани\p{L}*|отдал\p{L}*|передал\p{L}*|секрет\p{L}*|улика\p{L}*)(?!\p{L})/iu;
const pureGesture=/^[\p{Lu}][\p{L}.-]*(?:\s+[\p{Lu}][\p{L}.-]*){0,3}\s+(?:stared|glared|looked)\s+(?:leeringly|angrily|resentfully|bitterly|coldly)\s+at\s+[\p{Lu}][\p{L}.-]*(?:\s+[\p{Lu}][\p{L}.-]*){0,3}\.?$/u;
const deniedSource=/\b(?:denied|falsely|imagined|pretended|dreamed|might|would|could|never|not|if|unless|allegedly)\b|(?<!\p{L})(?:не|никогда|если|якобы|притвор\p{L}*|отриц\p{L}*)(?!\p{L})/iu;
const words=text=>[...new Set(lexicalTerms(text).filter(w=>w.length>=4))];
const forms=text=>new Set(words(text).flatMap(lexicalForms));
// A later warning about what might happen is not a denial of an earlier
// directly observed reaction. Admit only an independently named past-tense
// clause preceding an explicit, bounded trailing warning. Do not ignore
// uncertainty/negation inside the reaction itself or infer the warning came
// true. The entire original mixed annotation stays delivered.
const trailingWarning=/(?:,|;)\s*(?:(?:going|falling|becoming)\s+(?:quiet|silent)(?:\s+only)?\s+when\s+|(?:and\s+)?then\s+)(?:[\p{Lu}][\p{L}.'-]*(?:\s+[\p{Lu}][\p{L}.'-]*){0,3}|he|she|they)\s+(?:had\s+)?warned\b[^.!?]*\b(?:would|could|might|will|must)\b[^.!?]*[.!?]?$/u;
const bareReaction=/^([\p{Lu}][\p{L}.'-]*(?:\s+[\p{Lu}][\p{L}.'-]*){0,3})\s+(?:\p{L}+ly\s+){0,2}(?:grumbled|complained|scoffed|mocked|snapped|stared|glared|muttered|expressed)\b/u;
function reactionClause(sentence,text){
 if(!deniedSource.test(sentence))return sentence;
 const tail=trailingWarning.exec(sentence);if(!tail||/["«»“”]/u.test(sentence))return null;
 const prefix=sentence.slice(0,tail.index).trim();
 if(deniedSource.test(prefix))return null;
 const clause=prefix.split(';').at(-1).trim(),actor=bareReaction.exec(clause)?.[1];
 if(!actor)return null;
 // Require the same explicit spelling in the annotation itself, before
 // its reaction verb. This is a display check, not a new identity link.
 const name=actor.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),at=new RegExp('(?:^|[^\\p{L}])'+name+'(?=$|[^\\p{L}])','iu').exec(text);
 if(!at)return null;
 const hit=families.map(([pattern])=>pattern.exec(text)?.index).filter(Number.isInteger);
 if(!hit.length||at.index>=Math.min(...hit))return null;
 return clause;
}
function sourceMatches(row,chat){
 const text=normalize(row.text),matched=families.filter(([pattern])=>pattern.test(text));
 if(!matched.length||ambiguous.test(text))return false;
 // No fuzzy identity/permission inference. Require the conduct family
 // and several shared concrete words in one independent source sentence.
 // This merely establishes a dated rendering category for the whole row.
 const terms=words(text);
 for(const mode of ['recap','original']){
  const body=sourceBody(chat[row.source],mode);
  if(!body)continue;
  for(const sentence of body.split(/(?<=[.!?])\s+/u)){
   const clause=reactionClause(sentence,text);
   if(!clause||!matched.some(([,pattern])=>pattern.test(clause)))continue;
   if(normalize(clause)===text)return true;
   const source=forms(clause);
   if(terms.filter(w=>lexicalForms(w).some(f=>source.has(f))).length>=4)return true;
  }
 }
 return false;
}
export function socialEpisodeIds(state,chat,{sourceOK=()=>false,coveredAt=()=>false,projectAudience=r=>r}={}){
 const dated=new Set(),optional=new Set(),latest=Math.max(state.history.at(-1)?.source??0,chat.length-1);
 const changed=new Set(state.history.filter(e=>e.branch===state.branch&&e.id&&e.op!=='ADD').map(e=>e.id));
 const historical=new Set((state.protectedHistory??[]).filter(r=>r.branch===state.branch).map(r=>r.id));
 for(const r of state.active){
  if(r.kind!=='state'||r.status!=='active'||r.archived||r.due||r.slot||r.result||r.created!==r.source||latest-r.source<8||changed.has(r.id)||historical.has(r.id)||!sourceOK(r.source)||projectAudience(r).audienceWarning)continue;
  if(!sourceMatches(r,chat))continue;
  dated.add(r.id);
  if(latest-r.source>=32&&coveredAt(r.source,state.branch)&&pureGesture.test(r.text)&&!mixed.test(r.text)&&['recap','original'].some(mode=>sourceBody(chat[r.source],mode).split(/(?<=[.!?])\s+/u).some(sentence=>normalize(sentence)===normalize(r.text))))optional.add(r.id);
 }
 return {dated,optional};
}


// The original row remains the authority. Only positively bounded social
// wording can be deferred from the narrator's ordinary view. Keep the exact
// surrounding observation, speaker, listener, material report and outcome;
// no paraphrased claim, new holder, closure, or journal edit is produced.
const reactionGap='[…]';
const gestureClause=/\b(?:stared|glared|looked)\s+(?:leeringly|angrily|resentfully|bitterly|coldly)\s+at\s+[\p{Lu}][\p{L}.'-]*(?:\s+[\p{Lu}][\p{L}.'-]*){0,3}(?=\s+while\b|\s+until\b)/u;
const appraisalClause=/\band\s+(?:the\s+)?(?:officers|colleagues|superiors|friends|peers|coworkers|elders|adults|boys|girls|men|women)\s+(?:lining up for|fawning over|competing for|flattering)\s+(?:her|him|them)(?=\s*;)/iu;
const complaintComparison=/\bcomparing\s+((?:the\s+)?[\p{L}']+(?:\s+[\p{L}']+){0,3}\s+(?:pampering of|favoritism toward|favouritism toward|fawning over|preferential treatment of)\s+[\p{Lu}][\p{L}.'-]*(?:\s+[\p{Lu}][\p{L}.'-]*){0,3})(?=\s+with\b)/u;
const grievanceMotive=/\b(?:expressed|voiced)\s+(?:\p{L}+\s+){0,3}(?:resentment|jealousy|frustration|anger|contempt)\s+to\s+[^,;.!?]{2,60}\s+about\s+((?:the\s+)?(?:officers|colleagues|superiors|friends|peers|coworkers|elders|adults|boys|girls|men|women)\s+(?:guarding|protecting|pampering|favoring|favouring|flattering)\s+[\p{Lu}][\p{L}.'-]*(?:\s+[\p{Lu}][\p{L}.'-]*){0,3})(?=,\s*(?:muttering|adding|saying|remarking)\s+that\b)/u;
const afterGesture=/\buntil\s+(?:[\p{Lu}][\p{L}.'-]*\s+){1,5}(?:\w+ly\s+)?(?:ordered|sent|reassigned)\b/u;
const afterRemark=/;\s*(?:[\p{Lu}][\p{L}.'-]*\s+){1,5}overheard\s+(?:the\s+)?(?:tail end|remark|comment)\s+and\s+(?:\w+ly\s+)?(?:ordered|reassigned|sent)\b/u;
const compareWitness=/\b(?:smelled|saw|noticed|heard|overheard)\b[^;.!?]+\band\s+(?:\w+ly\s+)?(?:grumbled|complained)\b[^;.!?]+\bto\b[^;.!?]+\bcomparing\b/u;
const originalCueTerms=text=>[...new Set(lexicalTerms(text))].filter(w=>w.length>=3);
const explicitSubject=/\b((?:[\p{Lu}][\p{L}.'-]*\s+){0,3}[\p{Lu}][\p{L}.'-]*)\s+(?:\p{Ll}+ly\s+){0,2}(?:stared|glared|looked|muttered|made|uttered|expressed|voiced|smelled|saw|noticed|heard|overheard|grumbled|complained)\b/u;
const rolePrefix=/^(?:the\s+)?(?:Dr\.?|Mr\.?|Ms\.?|Mrs\.?|Commander|Captain|Lieutenant|Officer|Deckhand|Stoker|Doctor|Nurse|Teacher|Professor|Steward|Sergeant)\s+/iu;
const canonName=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{M}]+/gu,' ').trim();
const nameTokens=s=>Array.from(String(s??'').matchAll(/(?<![\p{L}])([\p{Lu}][\p{L}.’'-]{2,})(?![\p{L}])/gu),m=>canonName(m[1].replace(/['’]s$/u,'')));
function uniqueNames(entities,rows){
 const map=new Map(),components=new Set(),add=(name,id)=>{name=canonName(name);if(!name)return;const set=map.get(name)??new Set();set.add(id);map.set(name,set)};
 for(const e of entities??[]){
  if(!e?.id||!e.en||!e.ru)continue;
  for(const name of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){add(name,e.id);for(const component of canonName(name).split(' '))if(component)components.add(component);add(canonName(name).split(' ')[0],e.id);}
 }
 // For rows with no declared bilingual identity, require the exact holder
 // spelling. This is only a recurrence detector, never identity evidence.
 for(const row of rows)for(const h of row.known??[])if(!map.has(canonName(h)))add(h,'holder:'+canonName(h));
 const resolve=name=>{const x=map.get(canonName(name));return x?.size===1?[...x][0]:null};resolve.ambiguous=name=>(map.get(canonName(name))?.size??0)>1;resolve.declaredComponent=name=>components.has(canonName(name));return resolve;
}
function socialDetailCue(row,detail,primary,resolve,linguistic,actor){
 const cue=String(primary??'').slice(0,2000);
 if(!cue.trim())return false;
 if(cue.toLowerCase().includes(row.id.toLowerCase()))return true;
 const holderForms=new Set(lexicalTerms(row.known.join(' ')).flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const cueWords=originalCueTerms(cue),primaryForms=new Set(cueWords.flatMap(lexicalForms));
 const forms=new Set(cueWords.flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const named=actor&&cueWords.some(w=>lexicalForms(w).some(f=>resolve(f)===actor));
 if(named&&/\b(?:remember|previously|earlier|originally|at the time|last time)\b|(?<!\p{L})(?:вспомни\p{L}*|раньше|прежде|тогда|в прошлый раз|при первой встрече)(?!\p{L})/iu.test(cue))return true;
 // Reuse only dictionary anchors actually present in the player's latest
 // words; exclude synthetic scene/name hints. No additional dictionary calls.
 const scoped={anchors:(linguistic?.anchors??[]).filter(a=>originalCueTerms(a.word).length&&originalCueTerms(a.word).every(w=>lexicalForms(w).some(f=>primaryForms.has(f)))).map(a=>({...a,variants:(a.variants??[]).filter(v=>v.weight>=.65)}))};
 const meaningful=w=>!resolve(w)&&!lexicalForms(w).some(f=>holderForms.has(f));
 // The user may ask about the concrete cause or consequence of that
 // historical reaction. Two actual topic matches restore the full row.
 // A name alone, including the same recipient's name, never suffices.
 const matches=text=>[...new Set([...originalCueTerms(text).filter(w=>meaningful(w)&&lexicalForms(w).some(f=>forms.has(f))),...linguisticHits(scoped,text).filter(h=>originalCueTerms(h.word).every(meaningful)).map(h=>h.word)])];
 return matches(detail).length>=1&&matches(row.text).length>=2||matches(row.text).length>=3;
}
export function socialEpisodeExcerpts(state,dated,{coveredAt=()=>false,primary='',entities=[],linguistic=null,latestSource=0}={}){
 const excerpts=new Map(),latest=Math.max(state.history.at(-1)?.source??0,latestSource);
 const candidates=[];
 for(const row of state.active){
  if(!dated.has(row.id)||latest-row.source<32||!coveredAt(row.source,state.branch))continue;
  const text=row.text;
  let match=gestureClause.exec(text),start,end,possessiveTopic=false;
  if(match&&afterGesture.test(text.slice(match.index+match[0].length))){
   start=match.index;end=start+match[0].length;
  }else if((match=appraisalClause.exec(text))&&afterRemark.test(text.slice(match.index+match[0].length))){
   start=match.index;end=start+match[0].length;possessiveTopic=true;
  }else if((match=complaintComparison.exec(text))&&compareWitness.test(text)){
   const inner=match[0].indexOf(match[1]);start=match.index+inner;end=start+match[1].length;
  }else if((match=grievanceMotive.exec(text))){
   const inner=match[0].lastIndexOf(match[1]);start=match.index+inner;end=start+match[1].length;
  }else continue;
  const actor=explicitSubject.exec(text)?.[1]?.replace(rolePrefix,'');
  if(actor)candidates.push({row,actor,start,end,possessiveTopic});
 }
 if(candidates.length<3)return {excerpts,recurring:0};
 const resolve=uniqueNames(entities,candidates.map(x=>x.row)),arcs=new Map();
 for(const x of candidates){
  const actor=resolve(x.actor);if(!actor||!x.row.known.some(h=>resolve(h)===actor))continue;
  // The target may be the player, who deliberately has no public Nomina
  // row. Use only a repeated exact capitalized label inside the bounded
  // appraisal or immediately adjacent to it, never a guessed identity.
  const local=x.row.text.slice(x.start,x.end);
  const prior=x.possessiveTopic?x.row.text.slice(Math.max(0,x.start-65),x.start).split(/[;.!?]/u).at(-1):'';
  const adjacent=Array.from(prior.matchAll(/([\p{Lu}][\p{L}.’'-]{2,})['’]s\s+\p{Ll}+/gu),m=>canonName(m[1]));
  const generic=new Set('the near while after before on in at with because commander captain lieutenant officer deckhand stoker doctor nurse professor steward mr dr ms mrs monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december'.split(' '));
  const topics=new Set([...nameTokens(local),...adjacent].filter(n=>n.length>=4&&!generic.has(n)&&!resolve.ambiguous(n)).map(n=>resolve(n)??(resolve.declaredComponent(n)?null:'literal-topic:'+n)).filter(id=>id&&id!==actor));
  for(const topic of topics){const key=JSON.stringify([actor,topic]),items=arcs.get(key)??[];items.push(x);arcs.set(key,items);}
 }
 const repeating=new Set();let recurring=0;
 for(const items of arcs.values()){
  if(new Set(items.map(x=>x.row.source)).size<3)continue;
  recurring++;for(const x of items)repeating.add(x);
 }
 for(const {row,start,end,actor} of repeating){
  const detail=row.text.slice(start,end);
  if(socialDetailCue(row,detail,primary,resolve,linguistic,resolve(actor)))continue;
  // No destructive operation or reconstruction: both sides of this exact
  // span are untouched, and the complete row remains searchable and auditable.
  excerpts.set(row.id,row.text.slice(0,start)+reactionGap+row.text.slice(end));
 }
 return {excerpts,recurring};
}
