import {candidateRules,candidatePacket,NAME_SHAPE} from './candidate-contract.js';
// Optional evidence appendix: never included in the applied Chronicle prose.
import {EVIDENCE_LAYER_RULES,ANIMA_CONTINUITY_RULES} from './memory-layers.js';
import {MNEMONIC_INSTRUCTION} from './mnemonic-constellations.js';
import {LACUNA_REVIEW_RULES} from './lacuna.js';
export const EVIDENCE_START='<<<STARLIGHT_EVIDENCE_JSON>>>';
export const EVIDENCE_END='<<<END_STARLIGHT_EVIDENCE_JSON>>>';
export function combinedInstruction(kind,{questionReview=false}={}){
 return '\nWrite the complete Chronicle first, then '+EVIDENCE_START+' on its own line, JSON {"items":[],"questions":[],"names":[],"questionUpdates":[]}, and '+EVIDENCE_END+' on its own line. Propose at most 40 distinct '+kind+' items and 10 questions; no minimum. Keyed unresolved Psyche annotations already become Lacuna questions automatically; do not repeat them in questions. Prioritize complete Chronicle prose if output is tight. '+candidateRules(kind)+' Do not place entities inside items. Records marked sourceKind recap contain only recap text. Use exact words actually present there as a source locator for the independent auditor, never translate or reconstruct absent original prose. The auditor will inspect the original message before independent approval. Echoes require actual original words: for recap records use originalDialogueHints (literal excerpts of the same numbered original, not translations); for original records scan the text itself, including user turns. A short qualifying spoken or written excerpt can be used as the primary exact quote, including unquoted diary passages in originalDialogueHints. Check character-defining lines, turning points, meaningful promises and symbolic motifs explicitly before moving to names. These hints are not pre-approved facts; infer neither attribution nor public knowledge from the hint alone. If the context establishes a private conversation or private writing, use hidden:true with only explicitly established knowers. Omit uncertain or routine lines. Divergence still requires original narrative evidence. Scan for Genesis and Anima before optional name pairs; names are not a substitute for factual extraction. No artificial minimum or invented claims. This appendix proposes records, not audit verdicts. Preserve proven historical events separately from uncertain later states; omit unsupported items or ask a question. Only propose new facts from this numbered volume, not unchanged prior hints.'+EVIDENCE_LAYER_RULES+VOLUME_EVIDENCE_POLICY+(kind==='genesis'?'':ANIMA_CONTINUITY_RULES)+'\nOptional resonance metadata on eligible Genesis items only; never add extra factual items just for hints. '+MNEMONIC_INSTRUCTION+'\nNomina: separately propose at most 40 new PUBLIC spelling pairs in names:['+NAME_SHAPE+']. Only use pairs for the same established character whose English and exact nominative Russian names (both full or both independently used single names) are in the same record nameHints.en and nameHints.ru. Single hints can be ordinary words or inflected forms; skip unless independently established canonical names. quote and ruQuote must copy the exact corresponding hints, using the supplied ordinary spaces. The application restores original display blanks. en and ru are their ordinary-space spellings. Do not invent or transliterate, use inflected forms as canonical names, link secret identities or aliases, merge same-name characters, or guess uncertain pairs. Prioritize recurring not-yet-registered names, including main characters, ahead of incidental names. nameHints.registeredPairs are already recorded spelling pairs, not identity proof; skip those exact pairs but do not reject a different character merely because a first name overlaps. If no paired hints, names:[]; this is optional after the required Chronicle and factual items.'+(questionReview?LACUNA_REVIEW_RULES:'');
}
export function splitCombined(text){
 const at=text.indexOf(EVIDENCE_START);if(at<0)return {text:text.trim(),evidence:null,warning:'Evidence appendix missing'};
 const volume=text.slice(0,at).trim(),tail=text.slice(at+EVIDENCE_START.length),end=tail.indexOf(EVIDENCE_END);
 if(end<0||tail.slice(end+EVIDENCE_END.length).trim()||tail.indexOf(EVIDENCE_START)>=0)return {text:volume,evidence:null,warning:'Incomplete or ambiguous evidence appendix'};
 try{
  const raw=JSON.parse(tail.slice(0,end).trim().replace(/^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i,'$1'));
  return {text:volume,evidence:candidatePacket(raw,{combined:true}),warning:null};
 }
 catch{return {text:volume,evidence:null,warning:'Invalid evidence JSON; Chronicle preserved'}}
}

export const volumeEnd=(from,to)=>'<<<CHRONICLE_COMPLETE_'+from+'_'+to+'>>>';
export function checkVolumeCoverage(text,from,to){
 const marker=volumeEnd(from,to),at=text.lastIndexOf(marker),prose=at<0?text.trim():text.slice(0,at).trimEnd();
 // Require a real source citation. Dates, headings, chapter numbers and
 // quoted completion markers cannot substitute for the final message.
 const cited=[...prose.matchAll(/\[(?:m|#)([1-9]\d*)(?:\s*[-–—]\s*(?:m|#)([1-9]\d*))?\]/gi)]
  .some(([,first,last])=>Number(first)>=from&&Number(first)<=to&&Number(last??first)===to);
 const standalone=at>0&&/\n[ \t]*$/.test(text.slice(0,at))&&text.indexOf(marker)===at;
 return {text:prose,complete:standalone&&text.slice(at+marker.length).trim()===''&&!!prose.trim()&&cited};
}
export const VOLUME_EVIDENCE_POLICY=' For automated volume memory, propose only durable character/world constraints, explicit hidden knowledge, and consequential mutable states or obligations, significant objects, rare Echoes quotations and decisive Divergence turning points as defined above. No entity records inside items, inventories of trivial objects, routine actions, or second event-by-event Chronicle. No minimum candidate count, but deliberately check meaningful constraints, relationship changes, obligations, significant objects and restricted knowledge before returning an empty items list. For public facts hidden:false and knows:[]; the knows list is ONLY for explicitly restricted knowledge, not witnesses. Separate private clauses. Prefer a few atomic records with short exact source quotations. Never infer present possession from a past action.';
