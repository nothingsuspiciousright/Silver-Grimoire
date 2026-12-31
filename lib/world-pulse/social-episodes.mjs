// Display-only: observed emotional conduct is a dated episode, not an
// evergreen instruction to perform it again. Never synthesize a psyche trait,
// infer forgiveness/escalation, alter a journal operation, or widen knowledge.
import {sourceBody} from './aeterna.mjs';
import {normalize} from './core.mjs';
import {lexicalTerms,lexicalForms} from '../linguistic-precision.js';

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
