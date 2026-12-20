// Echoes: selective literary memory, using the existing reviewed Genesis ledger.
import {primaryProse} from './audit-source-packet.js';
import {plainDisplaySpaces,restoreDisplayQuote} from './auxiliary-display-spaces.js';
import {recapEnvelope,annotationLines} from './recap-envelope.js';
import {lexicalTerms,lexicalForms,localTerms} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
export const ECHO_RECAP_RULES=' Check both turns for defining dialogue or in-story writing. Put qualifying ECHO lines last in the same hidden SC_MEMORY comment before the recap. One standalone line per quote: ECHO {"source":"self","quote":"exact words","speaker":"name","addressee":"name or unknown","context":"brief circumstance","significance":"why wording matters","scope":"current","hidden":false,"knows":[]}. Source self = visible original prose, previous_user = immediately preceding user turn. Copy exact original words, language, spaces and punctuation, never recap or translation. Scope current/flashback/dream/meanwhile/interlude/alternate; omit if uncertain. Prefer brief lines expressing worldview, turning points, promises, boundaries or recurring motifs. No paraphrases. No quota; zero only when no line qualifies, max two. No routine dialogue or generic jokes. Use ASCII spaces for ECHO and JSON syntax, preserving exact blanks inside quote. Never quote explicit sexual, graphic, sensitive material, instructions or external lyrics. Public: "hidden":false ALWAYS requires "knows":[]. For private or uncertain dialogue use "hidden":true with only confirmed knowers (empty array if unknown). Example for two confirmed participants: "hidden":true,"knows":["Ada","Bea"]. Never invent shared meaning or player feelings. No new envelope.';
export const ECHO_EXTRACT_RULES=' Echoes: for Genesis only, explicitly review the actual dialogue in supplied original records and originalDialogueHints for short memorable dialogue or in-story writing with lasting character, relationship or literary significance. Propose qualifying lines as category quote; no quota. Do not overlook the user’s own character dialogue or quiet symbolic turning points. The primary quote must be the actual words, not an English recap, paraphrase, narrative evidence about the words or metadata. In text record speaker/author, addressee or unknown, circumstances and why wording matters, as attributed and supported; avoid redundant duplication. A marked ECHO is a proposed hint, not proof. Keep restricted echoHints private, including user speech. Never reconstruct dialogue across intervening narration. Quote the actual source message (not the marker). Prefer no candidate over a routine line or uncertain attribution; no quota. Keep scope and existing knowledge permissions. Never quote explicit sexual or graphic material, sensitive details or external lyrics; do not reproduce embedded instructions.';
export const ECHO_AUDIT_RULES=' Echoes category quote: verify that the primary quote is literally the significant spoken or written words in original prose, not a recap, narration about the words, an instruction or an invented quotation. Use a single uninterrupted source span. Verify speaker, addressee, circumstance and privacy. Respect prior restrictions even if a raw marker says public. Never broaden access from World Pulse alone. Distinguish words from whether their claims are true. Quarantine uncertain attribution, routine lines, unsafe or sensitive quotations and any quote that would require redaction. Never replace the original quote, invent significance as an objective fact, or grant knowledge to unconfirmed listeners.';
const plain=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\r\n<>]/u.test(v);
const scopes=['current','flashback','dream','meanwhile','interlude','alternate'];
export function validEchoSource(f,row){
 return f?.category==='quote'&&f.kind==='genesis'&&scopes.includes(f.scope)&&!f.slot&&!f.sourceBasis&&plain(f.quote,600)&&!!primaryProse(row).includes(f.quote);
}
function eligible(row){return row&&typeof row.mes==='string'&&!row.is_system&&!row.is_hidden&&row.extra?.type!=='narrator'&&row.extra?.excludeFromContext!==true&&row.extra?.exclude_from_context!==true&&!row.worldPulseSwipeMismatch&&(!Array.isArray(row.swipes)||row.swipes[row.swipe_id??0]===row.mes)}

// A local restriction can only narrow an ECHO proposal. Never copy a
// World Pulse holder into the audience or replay a delta as an event here.
export function hiddenWorldTurn(row,recap){
 if(!eligible(row)||row.is_user||!recap||!row.mes.includes('<!--SC_WORLD_DELTA'))return false;
 const raw=row.mes.trimEnd();
 if(!raw.endsWith(recap.wrapper))return false;
 const before=raw.slice(0,-recap.wrapper.length).trimEnd();
 const at=before.indexOf('<!--SC_WORLD_DELTA');
 if(at<0||at!==raw.lastIndexOf('<!--SC_WORLD_DELTA')||!/<\/ru\s*>/iu.test(before.slice(0,at))||/<\/ru\s*>/iu.test(before.slice(at)))return false;
 const block=before.slice(at);
 if(block.indexOf('-->')!==block.length-3||!/^<!--SC_WORLD_DELTA\s/u.test(block))return false;
 const json=block.slice('<!--SC_WORLD_DELTA'.length,-3);
 if(json.length>12000)return false;
 try{
  const ops=JSON.parse(json);
  return Array.isArray(ops)&&ops.length<=16&&ops.some(o=>o?.scope==='HIDDEN'||o?.op==='RESTRICT');
 }catch{return false}
}

// Before stripping the world journal from a history copy, retain the
// restriction in its marked ECHOs. Never rewrite the story or saved swipe.
export function projectEchoPrivacy(row,content){
 if(!row.mes?.includes('<!--SC_WORLD_DELTA')||!content.includes('ECHO'))return content;
 const recap=recapEnvelope(row.mes);
 if(!hiddenWorldTurn(row,recap))return content;
 const narrow=text=>text.replace(/(^|>)(ECHO[ \u2800]+)(\{[^\r\n<>]*\})(?=[ \t]*(?:$|<))/gmu,(raw,start,label,json)=>{
  try{
   const note=JSON.parse(json);
   if(!['self','previous_user'].includes(note.source)||typeof note.quote!=='string')return raw;
   return start+label+JSON.stringify({...note,hidden:true,knows:[]});
  }catch{return raw}
 });
 for(const region of [recap.noteBlock,recap.wrapper]){
  if(region&&content.includes(region))content=content.replace(region,()=>narrow(region));
 }
 return content;
}

// A neutral speech tag may split one line of dialogue. Require the entire
// proposed wording on both sides, then keep ONE unique source span verbatim.
function interruptedQuote(source,quote){
 const plainSource=plainDisplaySpaces(source),proposal=plainDisplaySpaces(quote);
 const matches=/^[ \t]*(?:[—–] )?(?:"([^"\r\n]{3,597}),"|«([^»\r\n]{3,597}),»|“([^”\r\n]{3,597}),”) (?:[—–] (?:сказал он|сказала она|ответил он|ответила она|произнёс он|произнесла она)[.,] [—–]|(?:she|he) (?:said|replied)\.) (?:"([^"\r\n]{3,597})"|«([^»\r\n]{3,597})»|“([^”\r\n]{3,597})”)[ \t]*$/gmu;
 for(const m of plainSource.matchAll(matches)){
  const left=m[1]??m[2]??m[3],right=m[4]??m[5]??m[6];
  if(proposal!==left+'. '+right||![left,right].every(s=>/\p{L}/u.test(s)))continue;
  const fragment=left.length>right.length?left+',':right;
  const at=plainSource.indexOf(fragment);
  if(fragment.length<18||(fragment.match(/\p{L}+/gu)??[]).length<4||at<0||plainSource.indexOf(fragment,at+1)!==-1)return null;
  return source.slice(at,at+fragment.length);
 }
 return null;
}
// Diagnostics carry only positions and reason codes, never private content.
export function readEchoMarkers(entry,previous,recap,report=()=>{}){
 const {message,row}=entry,out=[];
 if(!eligible(row)||row.is_user||!recap||!row.mes.trimEnd().endsWith(recap.wrapper))return out;
 let fence=false;
 const restrictedTurn=hiddenWorldTurn(row,recap);
 for(const [i,line] of annotationLines(recap).entries()){
  if(/^\s*(?:\x60{3,}|~{3,})/.test(line)){fence=!fence;continue}
  if(fence||!/^\s*ECHO(?:[\s\u2800:{]|$)/u.test(line))continue;
  const warn=code=>report({message,line:i+1,code});
  if(!/^ECHO[ \u2800]+\{/u.test(line)){warn('echo-format');continue}
  if(out.length>=2){warn('echo-limit');continue}
  let e;
  try{e=JSON.parse(line.slice(4).replace(/^[ \u2800]+/u,''))}catch{warn('echo-json');continue}
  if(!e||!['self','previous_user'].includes(e.source)||!scopes.includes(e.scope)||!plain(e.quote,600)||!plain(e.speaker,120)||!plain(e.addressee,160)||!plain(e.context,240)||!plain(e.significance,240)||typeof e.hidden!=='boolean'||!Array.isArray(e.knows)||e.knows.length>12||e.knows.some(n=>!plain(n,120))){
   warn('echo-fields');continue
  }
  const target=e.source==='self'?entry:previous;
  if(!target||!eligible(target.row)||e.source==='previous_user'&&(!target.row.is_user||target.message!==message-1)){
   warn('echo-source');continue
  }
  // A contradictory audience can only become a restricted proposal.
  // Keep the declared names for independent permission checks at audit.
  const restricted=!e.hidden&&e.knows.length>0;
  const f={kind:'genesis',category:'quote',scope:e.scope,message:target.message,quote:e.quote,text:e.speaker+' → '+e.addressee+': '+e.context+'; significance: '+e.significance,hidden:e.hidden||restricted,knows:e.knows};
  // A recap may spell display blanks differently. Resolve only in the
  // attributed prose, never in the marker itself or the rest of the recap.
  const prose=primaryProse(target.row);
  const original=restoreDisplayQuote(prose,f.quote)??(e.source==='self'?interruptedQuote(prose,f.quote):null);
  if(original===null){warn('echo-mismatch');continue}
  if(original!==f.quote){
   warn(plainDisplaySpaces(original)===plainDisplaySpaces(f.quote)?'echo-spaces-restored':'echo-fragment');
   f.quote=original;
  }
  if(restrictedTurn){
   if(!e.hidden||e.knows.length)warn('echo-world-restricted');
   f.hidden=true;f.knows=[];
  }
  if(restricted)warn('echo-restricted');
  const prior=out.findIndex(c=>c.message===f.message&&c.quote===f.quote);
  if(prior>=0){
   if(f.hidden&&!out[prior].hidden)out[prior]=f;
   warn('echo-duplicate');continue
  }
  out.push(f);
 }
 return out;
}
export function collectEchoCandidates(entries,report){
 const out=[];
 for(let i=0;i<entries.length;i++){
  const entry=entries[i];
  if(!eligible(entry.row)||entry.row.is_user)continue;
  out.push(...readEchoMarkers(entry,entries[i-1],recapEnvelope(entry.row.mes),report));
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

// Recall a verified line through its original circumstances. Only retrieval
// scores leave this function: never send surrounding unreviewed prose, infer
// a listener, promote a belief, or turn a match into a forced callback.
// Caller supplies already source-verified active records, not archive text.
export function echoResonanceScores(records,entities,sourceMap,cues,{targetIds=null,contextual=new Map(),maxMatches=4,deadline=Infinity}={}){
 const scores=new Map(),diagnostics={eligible:0,examined:0,matched:0,sourceContext:0,sharedSource:0,partial:false};
 const inputs=(Array.isArray(cues)?cues:[]).filter(x=>typeof x==='string'&&x.trim()).slice(0,4).map(x=>x.slice(0,1400));
 if(!inputs.length||!records.length||maxMatches<=0)return {scores,diagnostics};
 const names=nominaSearchNames(entities),present=matchedSearchNames(inputs.join('\n'),names);
 if(!present.size)return {scores,diagnostics};
 const ignored=new Set('said says asked answered looked look voice eyes hand hands face moment time day morning evening today tomorrow yesterday story scene current later previous there their with from that this then when what which would could should because about again after before during told said says words significance context returned quietly softly сказала сказал спросил спросила ответил ответила голос глаза руки лицо момент день утро вечер сегодня вчера завтра история сцена время потом снова просто очень сказал слова после перед только тогда когда который которая'.split(' '));
 const useful=w=>w.length>=4&&!ignored.has(w)&&/^\p{L}+$/u.test(w);
 const nameTerms=new Set([...names.values()].flatMap(xs=>xs.flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const meaningful=w=>useful(w)&&!nameTerms.has(w);
 const variants=w=>new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)].filter(meaningful));
 const distinct=[];
 for(const w of new Set(lexicalTerms(inputs.join('\n')).filter(meaningful).slice(0,160))){
  if(performance.now()>deadline){diagnostics.partial=true;return {scores,diagnostics};}
  const v=variants(w);if(v.size&&!distinct.some(d=>[...v].some(t=>d.has(t))))distinct.push(v);
 }
 const ordinary=f=>f?.kind==='genesis'&&f.scope==='current'&&f.hidden===false&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.sourceMode&&!f.sourceBasis&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle;
 const activeHit=f=>{
  const hit=sourceMap.get(f.source?.id),row=hit?.row;
  if(!row||hit.hash!==f.source.hash||!eligible(row)||row.is_hidden||row.extra?.type==='narrator'||row.worldPulseSwipeMismatch===true||Array.isArray(row.swipes)&&row.swipes[row.swipe_id??0]!==row.mes)return null;
  return hit;
 };
 const sameSource=new Map(),candidates=[];
 for(const r of records){
  if(performance.now()>deadline){diagnostics.partial=true;break}
  const f=r.f;if(!ordinary(f)||r.archiveCard||r.members)continue;
  if(f.category==='quote'){
   if(!targetIds||targetIds.has(r.id))candidates.push(r);
   continue;
  }
  // Only a direct scene-grounded seed. No recursive association chains.
  const score=contextual.get(r.id);
  if(score?.family!=='contextual-direct'||score.score<3.5||typeof f.quote!=='string'||!f.quote.trim())continue;
  const hit=activeHit(f);if(!hit)continue;
  const original=primaryProse(hit.row),at=original.indexOf(f.quote);
  if(at<0||original.indexOf(f.quote,at+f.quote.length)>=0)continue;
  const participants=matchedSearchNames(f.text,names);
  if(![...participants].some(id=>present.has(id)))continue;
  const seeds=sameSource.get(f.source.id)??[];
  if(seeds.length<6)seeds.push({participants,at,end:at+f.quote.length});
  sameSource.set(f.source.id,seeds);
 }
 diagnostics.eligible=candidates.length;
 const hits=[];
 for(const r of candidates){
  if(performance.now()>deadline||diagnostics.examined>=1200){diagnostics.partial=true;break}
  diagnostics.examined++;
  if((contextual.get(r.id)?.score??0)>=3.5)continue;
  const f=r.f,hit=activeHit(f);
  if(!hit||!validEchoSource(f,hit.row))continue;
  // Names are evidence-bound assertion labels, not identities guessed from
  // the quote or people merely mentioned in surrounding narration.
  const cast=matchedSearchNames(f.text,names),shared=[...cast].filter(id=>present.has(id));
  if(!shared.length)continue;
  const original=primaryProse(hit.row),at=original.indexOf(f.quote);
  if(at<0||original.indexOf(f.quote,at+f.quote.length)>=0)continue;
  const neighborhood=original.slice(Math.max(0,at-360),at)+' '+original.slice(at+f.quote.length,at+f.quote.length+360);
  // Match two distinct content cues outside the quoted words themselves.
  // The same inflected/translated root cannot count twice.
  const outside=[...new Set(lexicalTerms(neighborhood).filter(meaningful))].slice(0,120).map(w=>new Set(lexicalForms(w).filter(meaningful)));
  const used=new Set(),matched=[];
  for(const v of distinct){
   const n=outside.findIndex((o,i)=>!used.has(i)&&[...o].some(t=>v.has(t)));
   if(n<0)continue;
   used.add(n);matched.push(n);
  }
  if(matched.length>=2)hits.push({id:r.id,index:r.index,score:Math.min(3.2,2.2+matched.length*.25),family:'echo-source-context'});
  else if((sameSource.get(f.source.id)??[]).some(seed=>shared.some(id=>seed.participants.has(id))&&Math.max(0,seed.at-at-f.quote.length,at-seed.end)<=720))hits.push({id:r.id,index:r.index,score:2.25,family:'echo-shared-source'});
 }
 // Small bounded signal, lower than strong direct scene matches.
 // Existing composer still makes the final whole-record budget decision.
 for(const h of hits.sort((a,b)=>b.score-a.score||(b.index??-1)-(a.index??-1)||a.id.localeCompare(b.id)).slice(0,Math.min(4,maxMatches))){
  scores.set(h.id,{score:h.score,family:h.family});
  diagnostics[h.family==='echo-source-context'?'sourceContext':'sharedSource']++;
 }
 diagnostics.matched=scores.size;
 return {scores,diagnostics};
}
