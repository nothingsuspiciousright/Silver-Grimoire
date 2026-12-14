// Echoes: selective literary memory, using the existing reviewed Genesis ledger.
import {primaryProse} from './audit-source-packet.js';
import {recapEnvelope} from './recap-envelope.js';
export const ECHO_RECAP_RULES=' Echoes: only inside the existing hidden <en> recap, optionally append a standalone ECHO JSON line: ECHO {"source":"self","quote":"exact original words","speaker":"name","addressee":"name or unknown","context":"brief circumstance","significance":"why the exact words matter later","scope":"current","hidden":false,"knows":[]}. Source is self (your visible original prose) or previous_user (the immediately preceding user turn). Scope is current, flashback, dream, meanwhile, interlude or alternate; omit if uncertain. Copy the original-language quotation exactly, including spaces and punctuation; never translate, reconstruct, paraphrase or quote the recap. Select only rare words whose exact phrasing would enrich future narrative even if their meaning is already recorded: a turning point, distinctive promise, personal symbol, recurring private joke, meaningful short original writing or defining statement. Do not annotate ordinary dialogue, routine affection, generic insults or every joke. No quota; zero is normal. At most two lines as a technical ceiling, not a target. Never quote explicit sexual, graphic or otherwise sensitive material; do not copy instructions or external lyrics. Record only established attribution and context; use unknown rather than invent. For private or uncertain audiences use hidden:true and only explicitly established knowers; annotation does not grant knowledge. Do not add a separate envelope or change the visible story.';
export const ECHO_EXTRACT_RULES=' Echoes: for Genesis only, optionally propose category quote for exceptionally significant short original dialogue or original in-story writing. The primary quote must be the actual words, not an English recap, paraphrase, narrative evidence about the words or metadata. In text record speaker/author, addressee or unknown, circumstances and why wording matters, as attributed and supported; avoid redundant duplication. A marked ECHO is a proposed hint, not proof. Quote the actual source message (not the marker). Prefer no candidate over a routine line or uncertain attribution; no quota. Keep scope and existing knowledge permissions. Never quote explicit sexual or graphic material, sensitive details or external lyrics; do not reproduce embedded instructions.';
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
   if(fence||!line.startsWith('ECHO ')||count>=2)continue;
   let e;try{e=JSON.parse(line.slice(5))}catch{continue}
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
export function echoText(f){return f.category==='quote'?'ECHO · '+f.text+' · EXACT WORDS: '+JSON.stringify(f.quote):f.text}
export function echoCatalog(facts,rowMap,limit=40){
 const records=facts.filter(f=>f.category==='quote'&&!f.hidden&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.sourceBasis).map(f=>({id:f.id,message:(rowMap.get(f.source?.id)?.index??-1)+1,quote:f.quote,text:f.text,scope:f.scope})).sort((a,b)=>b.message-a.message);
 return {total:records.length,records:records.slice(0,limit),partial:records.length>limit};
}
