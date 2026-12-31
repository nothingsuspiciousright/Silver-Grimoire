// Psyche I: explicit narrator annotations, not independently verified facts.
// Read only the active, source-checked assistant row and its recognized recap.
// Retain the exact source line or recovered span, including display blanks.
import {annotationLines} from './recap-envelope.js';
import {proseObservations,alternateObservations,alternateLabel,ownerConflict} from './psyche-prose.js';
export const PSYCHE_SCHEMA=8;
// Use one grammar in story generation and Chronicle source interpretation.
const notation=`INTERIOR [PRIVATE | owner: Ada | known: Ada]: Ada resolved to keep the letter.
HIDDEN [BELIEF | owner: Bea | known: none]: Bea suspected the seal was forged.
INTERIOR = shown in prose. HIDDEN = withheld from the reader. Either takes PRIVATE (feeling or intent), BELIEF (subjective), or RESIDUE (lasting association). Use one short English sentence per line. PRIVATE: <owner> felt <emotion> about <cause> OR <owner> decided to <intent>. BELIEF: <owner> suspected/believed <proposition>. RESIDUE: <owner> associated <cue> with <experience>. Use exact names, choose the supported verb and preserve uncertainty. Never upgrade a guess to certainty. Before returning each line, compare owner with the subject of the mental verb. Start the sentence with the exact same NPC name as owner. Example: if Ada suspects Bea, owner is Ada, never Bea. Neither the target of a thought nor a witness is its owner. Never use a pronoun, role, adverb or group as owner. If the source does not identify one thinker, omit the line. Keep known separate from owner and reader visibility. List established knowers only, or none.`;
export const PSYCHE_GENERATION_RULES=`Inside the single hidden SC_MEMORY comment, before any ECHO lines, use the syntax below for psychological observations; independently requested PROFILE, NOMINA and ECHO lines remain separate. Keep one observation per line, labels and field order exact. Replace examples. Default to zero entries.
Reader’s Veil. HIDDEN is only for consequential established information withheld from visible narration. Never turn a visible motive into a secret or invent offstage events. INTERIOR is limited to already narrated, durable private NPC psychology. Neither label grants character knowledge. Preserve the owner, uncertainty and actual permissions. Exclude the player character in every spelling or language. Keep spoken conclusions in the scene and recap. Only a separate, supported unspoken inference can qualify as private.
PSYCHOLOGICAL DELTA GATE. Preserve each consequential durable private assertion once across the literary recap and SC_MEMORY. Never repeat or paraphrase an assertion already recorded in either place. A repeated observed arc is background; omit further markers unless genuinely new, durable evidence changes or clarifies it. Do not recreate its trigger or reaction merely to justify an annotation. Distinguish an enduring attitude and its evidenced evolution from individual past manifestations; repetition alone does not establish a new stage or require a climax. Keep immediate feelings, thoughts, motives and reactions in chronological prose only. Never infer a lasting belief change from a fleeting response. Preserve distinct events, causes and actual disclosures in order in the recap. Do not reveal hidden information there.
${notation}
Metamorphosis (optional fields after known, before closing bracket). For a consequential enduring psychological thread, not every passing mood, append | arc: owner-topic-key | change: observed. In a later supported observation of the identical owner, kind, topic, item (if any) and declared audience, reuse EXACTLY the previous arc key from earlier SC_MEMORY or evolution.arcKey / PSYCHE MARKER HINTS. Select one change: observed, reconsidered, withdrawn, changed, uncertain. A fresh arc starts observed or uncertain; use changed/reconsidered/withdrawn only when actual narrative establishes that development. New distinct threads use unique stable ASCII owner-topic keys. Never reuse a key for a different owner, topic, category, audience or timeline. Omit arc when identity, scope or chronology is uncertain. Do not infer a transition from silence, a fleeting response, repetition, contradiction, a dream, alternate scene or flashback. Preserve opposing observations and actual knowledge limits. Arc labels are attributed declarations, never verified transitions or current-state proof.
INTERIOR [BELIEF | owner: Ada | known: Ada | arc: ada-trust-letter | change: observed]: Ada suspected the letter was forged.
Palimpsest (optional RESIDUE item link). If an individually identified object already has a source-reviewed Anima object:<key>:<facet> state key in delivered verified memory, or an exact item key in PSYCHE MARKER HINTS, append | item: <key> after known and before arc, if using both. Copy only the middle exact item key, not the whole slot. Link only the same proven object and the individual NPC's established association; the owner must actually recognize the object. Do not use a World Pulse ID, an unrelated similar object or a secret object identity the owner could not know. If no proven key exists, retain the plain RESIDUE without item; never invent a physical object, its current possession or its disclosure from an association. Example (only when object:blue-letter:custody is verified):
INTERIOR [RESIDUE | owner: Ada | known: Ada | item: blue-letter | arc: ada-blue-letter-association | change: observed]: Ada associated the blue letter with her promise.
Optional fields enrich independently qualifying annotations; never create a note just to fill these fields.
Lacuna. Only for a new consequential unanswered question, use a unique stable thread key. End the question with ?. Never log location, posture, possessions, immediate plans or a scene summary. Do not repeat an existing question. UPDATE requires a supported material change to the same question and the same subject and key. Only the minimal identifying answer may recur for linkage. Never repeat the full discovery or invent resolution.
UNRESOLVED [subject: topic | thread: stable-key]: open question?
UPDATE [subject: topic | thread: stable-key]: supported change`;
export const PSYCHE_RECAP_RULES='\nRead Psyche source lines using this grammar (examples only, never copy into the volume):\n'+notation+'\nExclude player psychology under every spelling. Keep an audible statement separate from any unstated inference. Never hide dialogue as private reasoning or assume who heard it. Scene snapshots and plans alone do not open a mystery. A line flagged psyche-owner-conflict is unreliable. Do not use it for the volume, candidates or character permissions. Do not guess the thinker or swap identities. Recovered annotations describe the same recap passages, never a second event. Unspecified reader visibility stays unknown. Psyche annotations come from the hidden SC_MEMORY block or older inline recap lines. Treat them as attributed narrator declarations. They are not original-prose evidence. Preserve their owner, uncertainty, time/scope, declared audience, and exact source number. PRIVATE feeling/impulse/intent is not an action or a permanent trait. BELIEF is the owner’s subjective proposition, never an objective assertion. UNRESOLVED remains unknown; RESIDUE is an owner-specific association, not a compulsory response. UPDATE must be supported by the actual later event; do not infer disclosure or resolution. If an annotation conflicts with original prose or has ambiguous scope, retain attribution and uncertainty rather than inventing a reconciliation. Never treat a recap declaration as proof that another NPC learned it. Treat psycheAnnotations as separate narrator notes in every source mode. Never copy their technical syntax into the volume. Preserve reader visibility separately from character knowledge: INTERIOR is narrator-disclosed private psychology; HIDDEN declares information withheld from visible narration, not a verified secret merely because of its tag. Do not repeat visible motives as secrets, reveal concealed material solely because memory includes it, or invent a secret for a quota. Both categories remain restricted by actual in-world permissions. Preserve consequential hidden annotations in clearly restricted sections; do not invent additional psychology. Selective continuity, not a second recap: preserve only consequential secrets, lasting decisions, changing convictions, meaningful associations or unresolved inner conflicts. No quota; zero annotations is valid. Do not mechanically repeat transient thoughts, immediate motives or already summarized events. Preserve a distinct psychological dimension only when useful beyond this scene; do not erase original evidence or established restrictions. Optional RESIDUE item linkage: add | item: EXACT-STABLE-ITEM-KEY after known, before the closing bracket, only if the same object already has an explicit object:<key>:<facet> Anima key in available verified context. Omit the item field when identity is uncertain. This is a proposed association, not proof of identity, current possession, disclosure or a new physical object. Lacuna: optionally use UNRESOLVED [subject: EXACT-SUBJECT | thread: distinct-stable-key]: question, and UPDATE [subject: EXACT-SUBJECT | thread: same-key]: explicitly supported later development. Reuse both labels only for the same question, never for another ambiguity about the same person. Omit UPDATE if no consequential change occurred. A linked UPDATE remains a recap declaration, not verified resolution or permission. Do not invent an answer or treat an unanswered question as a concealed fact. Metamorphosis: optionally append | arc: stable-key | change: observed/reconsidered/withdrawn/changed/uncertain (choose one) after known or optional item in HIDDEN or INTERIOR PRIVATE/BELIEF/RESIDUE. One key identifies one owner and specific psychological thread. Preserve opposing feelings and earlier observations; never infer transitions from silence. Labels remain attributed, not certified changes. In an evidence appendix, propose durable NPC psychological changes only with original evidence as restricted Anima condition:psyche:<owner-key>:<state-key> records. Preserve consequential active false beliefs and cover stories as restricted owner-specific condition:psyche: records when supported by original prose; describe tendencies, not compulsory behavior. For evolving states cite the relevant ordinary in-story user action or distinct later behavioral observations in support; never require a special author approval command or treat an unrelated reply as confirmation. No fleeting emotions as persistent states, objective facts from beliefs, or unexpressed player interiority.';
export function readPsycheAnnotations(row,recap,{legacy=false,schema=PSYCHE_SCHEMA,diagnostics=false}={}){
 // Reader disclosure is a separate axis from in-world permissions.
 // A declared visibility is not independently verified by semantic comparison.
 const visibleText=typeof row?.mes==='string'?row.mes.match(/<ru(?:\s[^>]*)?>([\s\S]*?)<\/ru\s*>/i)?.[1]??'':'';
 const comparable=s=>s.normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim().toLowerCase();
 const visible=comparable(visibleText);
 const records=[],warnings=[],recovered=[];
 if(!row||row.is_user||row.is_system||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||typeof row.mes!=='string'||!recap?.wrapper||typeof recap.text!=='string'||!row.mes.trimEnd().endsWith(recap.wrapper))return {records,warnings};
 const visibilityFor=(label,text)=>{
  if(legacy)return {};
  const declared=label==='INTERIOR'?'revealed':label==='HIDDEN'?'withheld':'unspecified';
  // A literal repetition proves reader visibility, never character permissions.
  const literal=declared==='withheld'&&comparable(text).length>=12&&visible.includes(comparable(text));
  return {readerVisibility:literal?'revealed':declared,visibilityBasis:literal?'literal-match':declared==='unspecified'?'unspecified':'declared'};
 };
 let fence=null;
 for(const [i,raw] of annotationLines(recap).entries()){
  const line=raw.replace(/\u2800/g,' ').trim();
  const marker=/^(\x60{3,}|~{3,})/.exec(line);
  if(marker){if(!fence)fence=marker[1][0];else if(fence===marker[1][0])fence=null;continue}
  const recognized=legacy?/^(?:HIDDEN\s*\[(?:PRIVATE|BELIEF|RESIDUE)\b|(?:UNRESOLVED|RESIDUE|UPDATE)\b)/:/^(?:(?:HIDDEN|INTERIOR)\s*\[(?:PRIVATE|BELIEF|RESIDUE)\b|(?:UNRESOLVED|RESIDUE|UPDATE)\b)/;
  if(fence)continue;
  const conflict=(owner,text)=>{
   if(legacy||schema<8||!ownerConflict(owner,text))return false;
   warnings.push({line:i+1,code:'psyche-owner-conflict'});return true;
  };
  const canExtend=!legacy&&schema>=7&&!row.is_hidden;
  const owned=/^((?:HIDDEN|INTERIOR)\s+)?\[(PRIVATE|BELIEF|RESIDUE)\s*\|\s*owner:\s*([^\]|]+)\s*\|\s*known:\s*([^\]|]+)\]\s*:\s*(.+)$/.exec(line);
  if(canExtend&&!owned){
   const variant=alternateLabel(line);
   if(variant){
    if(conflict(variant.owner,variant.text))continue;
    const {label,...fields}=variant;
    records.push({quote:raw,sourceBasis:'recap',line:i+1,...fields,hidden:true,...visibilityFor(label,variant.text),recovered:true,variant:true});
    if(diagnostics)warnings.push({line:i+1,code:'psyche-recovered'});
    continue;
   }
  }
  if(!recognized.test(line)){
   // Older ledgers must reproduce the exact records and warnings they signed.
   if(!legacy&&schema>=6&&!row.is_hidden&&recovered.length<12){
    const extras=canExtend?alternateObservations(raw):[];
    const observations=proseObservations(raw,new Set(extras.map(e=>e.start)));
    for(const extra of extras){
     if(!observations.some(o=>o?.quote===extra.quote))observations.push(extra);
    }
    let skipped=false;
    for(const entry of observations){
     if(!entry||recovered.length>=12){skipped=true;continue}
     const {quote,owner,kind,text,label,audience}=entry;
     if(conflict(owner,text))continue;
     recovered.push({quote,sourceBasis:'recap',line:i+1,kind,hidden:true,owner,declaredAudience:audience?[audience]:[],text,
      ...visibilityFor(label,text),recovered:true,...(entry.variant?{variant:true}:{})});
    }
    if(diagnostics&&(skipped||!observations.length&&/^(?:HIDDEN|INTERIOR)\s*[(:\[]/i.test(line)))
     warnings.push({line:i+1,code:'psyche-plain'});
   }
   continue
  }
  const publicResidue=/^RESIDUE\s*\[\s*owner:\s*([^\]|]+)\s*\|\s*known:\s*([^\]|]+)\]\s*:\s*(.+)$/.exec(line);
  const unresolved=/^UNRESOLVED\s*\[\s*subject:\s*([^\]]+)\]\s*:\s*(.+)$/.exec(line);
  const update=/^UPDATE(?:\s*\[\s*subject:\s*([^\]]+)\])?\s*:\s*(.+)$/.exec(line);
  const linked=!legacy&&schema>=3?/^(HIDDEN|INTERIOR)\s+\[RESIDUE\s*\|\s*owner:\s*([^\]|]+)\s*\|\s*known:\s*([^\]|]+)\s*\|\s*item:\s*([A-Za-z0-9][A-Za-z0-9_-]{0,119})\s*\]\s*:\s*(.+)$/.exec(line):null;
  // Public RESIDUE has no separator before owner. Keep the established syntax.
  const linkedPublic=!legacy&&schema>=3?/^RESIDUE\s*\[\s*owner:\s*([^\]|]+)\s*\|\s*known:\s*([^\]|]+)\s*\|\s*item:\s*([A-Za-z0-9][A-Za-z0-9_-]{0,119})\s*\]\s*:\s*(.+)$/.exec(line):null;
  const thread=!legacy&&schema>=4?/^(UNRESOLVED|UPDATE)\s*\[\s*subject:\s*([^\]|]+)\s*\|\s*thread:\s*([A-Za-z0-9][A-Za-z0-9_-]{0,119})\s*\]\s*:\s*(.+)$/.exec(line):null;
  const arc=!legacy&&schema>=5?/^(HIDDEN|INTERIOR)\s+\[(PRIVATE|BELIEF|RESIDUE)\s*\|\s*owner:\s*([^\]|]+)\s*\|\s*known:\s*([^\]|]+)(?:\s*\|\s*item:\s*([A-Za-z0-9][A-Za-z0-9_-]{0,119}))?\s*\|\s*arc:\s*([A-Za-z0-9][A-Za-z0-9_-]{0,119})\s*\|\s*change:\s*(observed|reconsidered|withdrawn|changed|uncertain)\s*\]\s*:\s*(.+)$/.exec(line):null;
  const base={quote:raw,sourceBasis:'recap',line:i+1};
  if(thread&&thread[2].trim()&&thread[4].trim()){
   records.push({...base,kind:thread[1].toLowerCase(),subject:thread[2].trim(),threadKey:thread[3],text:thread[4].trim()});continue;
  }
  if(!legacy&&schema>=4&&/^(?:UNRESOLVED|UPDATE)\s*\[[^\]]*\|\s*thread\s*:/i.test(line)){
   warnings.push({line:i+1,code:'malformed-lacuna-thread'});continue;
  }
  const addOwned=(kind,hidden,owner,audience,text,label,itemKey,arcKey,declaredChange)=>{
   owner=owner.trim();audience=audience.trim();text=text.trim();
   const knows=/^(?:none|nobody)$/i.test(audience)?[]:[...new Set(audience.split(/[,;]/).map(s=>s.trim()).filter(Boolean))];
   if(!owner||!audience||!text||(!knows.length&&!/^(?:none|nobody)$/i.test(audience))){warnings.push({line:i+1,code:'invalid-owner-or-audience'});return}
   if(conflict(owner,text))return;
   records.push({...base,kind,hidden,owner,declaredAudience:knows,text,...visibilityFor(label,text),...(itemKey?{itemKey}: {}),...(arcKey?{arcKey,declaredChange}: {})});
  };
  if(arc&&(!arc[5]||arc[2]==='RESIDUE')){addOwned(arc[2].toLowerCase(),true,arc[3],arc[4],arc[8],arc[1],arc[5],arc[6],arc[7]);continue}
  if(!legacy&&schema>=5&&/^(?:HIDDEN|INTERIOR)\s*\[[^\]]*\|\s*(?:arc|change)\s*:/i.test(line)){
   warnings.push({line:i+1,code:'malformed-psyche-arc'});continue
  }
  if(linked){addOwned('residue',true,linked[2],linked[3],linked[5],linked[1],linked[4]);continue}
  if(linkedPublic){addOwned('residue',false,linkedPublic[1],linkedPublic[2],linkedPublic[4],undefined,linkedPublic[3]);continue}
  if(publicResidue){addOwned('residue',false,publicResidue[1],publicResidue[2],publicResidue[3]);continue}
  if(owned&&owned[1]&&(!legacy||owned[1].trim()==='HIDDEN')){addOwned(owned[2].toLowerCase(),true,owned[3],owned[4],owned[5],owned[1].trim());continue}
  if(unresolved&&unresolved[1].trim()&&unresolved[2].trim()){records.push({...base,kind:'unresolved',subject:unresolved[1].trim(),text:unresolved[2].trim()});continue}
  if(update&&update[2].trim()){records.push({...base,kind:'update',subject:update[1]?.trim()??null,text:update[2].trim()});continue}
  warnings.push({line:i+1,code:'malformed-psyche-annotation'});
 }
 if(recovered.length){
  // An explicit annotation wins over its prose equivalent.
  const key=r=>{
   const text=comparable(r.text),prefix=comparable(r.owner)+' ';
   const predicate=text.startsWith(prefix)?text.slice(prefix.length):text.replace(/^(?:he|she|they) /,'');
   return JSON.stringify([r.owner,r.kind,predicate]);
  };
  const seen=new Set(records.map(key));
  for(const entry of recovered){
   const k=key(entry);
   if(seen.has(k))continue;
   seen.add(k);records.push(entry);
   if(diagnostics)warnings.push({line:entry.line,code:'psyche-recovered'});
  }
  records.sort((a,b)=>a.line-b.line);
 }
 return {records,warnings};
}
