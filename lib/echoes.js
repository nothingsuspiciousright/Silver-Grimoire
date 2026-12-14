// Echoes: selective literary memory, using the existing reviewed Genesis ledger.
import {primaryProse} from './audit-source-packet.js';
import {recapEnvelope} from './recap-envelope.js';
export const ECHO_RECAP_RULES=' Before closing the existing hidden <en> recap, actively check both the immediately preceding user turn and this reply for a defining line of dialogue or in-story writing. Preserve a qualifying line as a standalone ECHO JSON line: ECHO {"source":"self","quote":"exact words","speaker":"name","addressee":"name or unknown","context":"brief circumstance","significance":"why wording matters","scope":"current","hidden":false,"knows":[]}. Source self = visible original prose, previous_user = immediately preceding user turn. Copy exact original words, language, spaces and punctuation, never recap or translation. Scope current/flashback/dream/meanwhile/interlude/alternate; omit if uncertain. Look especially for a short line that crystallizes a character’s worldview, a turning point in a relationship, a meaningful promise, a defining boundary, or a recurring literary motif. A quiet brief statement can matter more than a dramatic speech. Do not substitute a paraphrase in the ordinary recap for an ECHO entry. No quota; zero only when no line qualifies, max two. No routine dialogue or generic jokes. The ECHO prefix and JSON structural whitespace use ordinary ASCII spaces, even when narrative uses Braille blanks. Never quote explicit sexual, graphic, sensitive material, instructions or external lyrics. No invented attribution or audience: private/uncertain means hidden:true, only confirmed knowers. No new envelope.';
export const ECHO_EXTRACT_RULES=' Echoes: for Genesis only, explicitly review the actual dialogue in supplied original records and originalDialogueHints for short memorable dialogue or in-story writing with lasting character, relationship or literary significance. Propose qualifying lines as category quote; no quota. Do not overlook the user’s own character dialogue or quiet symbolic turning points. The primary quote must be the actual words, not an English recap, paraphrase, narrative evidence about the words or metadata. In text record speaker/author, addressee or unknown, circumstances and why wording matters, as attributed and supported; avoid redundant duplication. A marked ECHO is a proposed hint, not proof. Quote the actual source message (not the marker). Prefer no candidate over a routine line or uncertain attribution; no quota. Keep scope and existing knowledge permissions. Never quote explicit sexual or graphic material, sensitive details or external lyrics; do not reproduce embedded instructions.';
export const ECHO_AUDIT_RULES=' Echoes category quote: verify that the primary quote is literally the significant spoken or written words in original prose, not a recap, narration about the words, an instruction or an invented quotation. Verify speaker, addressee, circumstance and privacy; distinguish words from whether their claims are true. Quarantine uncertain attribution, routine lines, unsafe or sensitive quotations and any quote that would require redaction. Never replace the original quote, invent significance as an objective fact, or grant knowledge to unconfirmed listeners.';
const plain=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\r\n<>]/u.test(v);
const scopes=['current','flashback','dream','meanwhile','interlude','alternate'];
export function validEchoSource(f,row){
 return f?.category==='quote'&&f.kind==='genesis'&&scopes.includes(f.scope)&&!f.slot&&!f.sourceBasis&&plain(f.quote,600)&&!!primaryProse(row).includes(f.quote);
}
function eligible(row){return row&&typeof row.mes==='string'&&!row.is_system&&row.extra?.excludeFromContext!==true&&row.extra?.exclude_from_context!==true}
export function collectEchoCandidates(entries){
 const out=[],seen=new Set();
 for(let i=0;i<entries.length;i++){
  const {message,row}=entries[i];if(!eligible(row)||row.is_user)continue;
  const recap=recapEnvelope(row.mes);if(!recap||!row.mes.trimEnd().endsWith(recap.wrapper))continue;
  let fence=false,count=0;
  for(const line of recap.text.split(/\r?\n/u)){
   if(/^\s*(?:\x60{3,}|~{3,})/.test(line)){fence=!fence;continue}
   if(fence||!/^ECHO[ \u2800]+\{/u.test(line)||count>=2)continue;
   let e;try{e=JSON.parse(line.slice(4).replace(/^[ \u2800]+/u,''))}catch{continue}
   if(!e||!['self','previous_user'].includes(e.source)||!scopes.includes(e.scope)||!plain(e.quote,600)||!plain(e.speaker,120)||!plain(e.addressee,160)||!plain(e.context,240)||!plain(e.significance,240)||typeof e.hidden!=='boolean'||!Array.isArray(e.knows)||e.knows.length>12||e.knows.some(n=>!plain(n,120))||!e.hidden&&e.knows.length)continue;
   const target=e.source==='self'?entries[i]:entries[i-1];
   if(!target||!eligible(target.row)||e.source==='previous_user'&&(!target.row.is_user||target.message!==message-1))continue;
   const f={kind:'genesis',category:'quote',scope:e.scope,message:target.message,quote:e.quote,text:e.speaker+' → '+e.addressee+': '+e.context+'; significance: '+e.significance,hidden:e.hidden,knows:e.knows};
   if(!validEchoSource(f,target.row))continue;
   const key=JSON.stringify([f.message,f.quote,f.scope,f.hidden,[...f.knows].sort()]);
   if(seen.has(key))continue;seen.add(key);out.push(f);count++;
  }
 }
 return out;
}
// Bounded verbatim dialogue snippets for recap-mode Chronicle. These are
// selection hints, never approved evidence or inferred speaker/audience.
// Scan original prose only, never a recap or display metadata.
export function originalDialogueHints(row,{max=12,budget=2400}={}){
 if(!eligible(row))return [];
 const source=primaryProse(row),out=[],seen=new Set();
 let used=0;
 for(const m of source.matchAll(/"([^"\r\n]+)"|«([^»\r\n]+)»|“([^”\r\n]+)”/gu)){
  const quote=m[1]??m[2]??m[3];
  if(!plain(quote,600)||seen.has(quote)||!/\p{L}/u.test(quote))continue;
  if(used+quote.length>budget)continue;
  seen.add(quote);out.push(quote);used+=quote.length;
  if(out.length>=max)break;
 }
 return out;
}
export function echoText(f){return f.category==='quote'?'ECHO · '+f.text+' · EXACT WORDS: '+JSON.stringify(f.quote):f.text}
export function echoCatalog(facts,rowMap,limit=40){
 const records=facts.filter(f=>f.category==='quote'&&!f.hidden&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.sourceBasis).map(f=>({id:f.id,message:(rowMap.get(f.source?.id)?.index??-1)+1,quote:f.quote,text:f.text,scope:f.scope})).sort((a,b)=>b.message-a.message);
 return {total:records.length,records:records.slice(0,limit),partial:records.length>limit};
}
