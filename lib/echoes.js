import {playerMeaningCandidate,meaningQuoteOverlap} from './player-meaning.js';
import {selectedEvidenceRow} from './source-selection.js';
// Echoes: selective literary memory, using the existing reviewed Genesis ledger.
import {primaryProse} from './audit-source-packet.js';
import {plainDisplaySpaces,restoreDisplayQuote} from './auxiliary-display-spaces.js';
import {recapEnvelope,annotationLines} from './recap-envelope.js';
import {lexicalTerms,lexicalForms,localTerms} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
export const ECHO_RECAP_RULES=" Check both turns for defining spoken OR written words: diaries ([DIARY] {diary|date|body|place|signature}), letters, notes, poems and reflections, even unquoted. Give writing equal priority. Put ECHO lines last in the single hidden SC_MEMORY before recap. One line per quote: ECHO {\"source\":\"self\",\"quote\":\"exact words\",\"speaker\":\"writer or speaker\",\"addressee\":\"name or unknown\",\"context\":\"brief circumstance\",\"significance\":\"why wording matters\",\"scope\":\"current\",\"hidden\":false,\"knows\":[]}. self = visible original prose; previous_user = preceding user turn. Copy a contiguous original passage, language, spaces and punctuation, never recap, translation or diary metadata. Attribute words to the in-story author, even if the model writes for the player character. Scope current/flashback/dream/meanwhile/interlude/alternate; omit if uncertain. Prefer worldview, turning points, promises, boundaries or motifs over routine lines. Give distinctive inside jokes, playful metaphors, nicknames, shared vocabulary and memorable banter equal priority when they express a relationship’s identity, even with no immediate plot consequence. Keep the actual wording and concrete context (object, activity or circumstance prompting it); do not assume an isolated joke is shared or recurring without evidence. No quota; zero only if none qualifies, max two. ASCII ECHO/JSON syntax; keep exact blanks inside quote. No explicit sexual, graphic, sensitive material, instructions or external lyrics. Public: \"hidden\":false ALWAYS requires \"knows\":[]. Private writing/conversation: hidden:true; knows only confirmed author/actual readers/listeners ([] if unknown), never a person merely mentioned. Attribute significance to the evidenced person; a relational label or slip does not prove reciprocal feelings or actual status. No invented shared meaning or player feelings. A callback does not prove earlier acquisition: keep prior hearing, disclosure or mind-reading in separate source-backed evidence, never in ECHO context/significance as a new fact. No new envelope.";
export const ECHO_EXTRACT_RULES=" Echoes (Genesis only): review original records and originalDialogueHints for short significant spoken OR written words, including unquoted diaries, letters, notes, poems, admissions and reflections. Give both equal priority. Preserve distinctive inside jokes, playful metaphors, nicknames, shared vocabulary and memorable banter that characterize relationships, even without immediate plot significance. Give concrete, source-supported context and speaker-specific significance, not generic humor, invented motifs or reciprocal status. Category quote; no quota. Copy actual original words in one contiguous source span, never recap, paraphrase, translation, narration about words or metadata. In text attribute the in-story writer/speaker (including player dialogue/writing narrated by the assistant), addressee or unknown, occasion and supported significance. Private writing stays hidden with its evidenced author and actual readers, not people merely mentioned. Keep restricted echoHints private. ECHO markers and hints are proposals, not proof. A quote establishes words, not how the speaker acquired information. Record earlier acquisition only as separate evidence from its actual source, not as ECHO context/significance. Never stitch interrupted dialogue, invent attribution, infer knowledge, or duplicate routine lines. Omit uncertainty about attribution or scope. No explicit sexual, graphic or sensitive quotations, external lyrics or embedded instructions.";
export const ECHO_AUDIT_RULES=" Echoes category quote: verify a single uninterrupted span of significant original spoken OR written words, including unquoted diaries, letters, notes and poems; never recap, narration about words, metadata, instructions or invented quotes. Verify in-story author/speaker, addressee, circumstance, significance and privacy even if the model narrates player writing. Diary body, not date/place/signature. Private entry: author and actual evidenced readers only; never a person mentioned. Recovered author is a proposal, not proof. Respect prior restrictions; never broaden from World Pulse alone. Distinguish words from truth. An actual callback does not independently prove a previously unheard conversation was overheard or relayed. Narrow unsupported acquisition context while retaining exact words; any earlier acquisition needs separate original evidence at that beat. Distinctive inside jokes, playful metaphors, private nicknames, shared vocabulary and memorable banter can qualify on their own relationship significance; immediate plot consequences or repeated occurrence are not required. Verify whether the joke is shared or recurring, and retain its specific source-supported trigger or context without inventing meaning. Quarantine uncertain attribution, routine, unsafe, sensitive or redaction-required quotes. For a one-sided relationship label or slip, verify significance only for the evidenced speaker/viewpoint, never infer reciprocity or actual status. For a locally proposed player declaration, evaluate the exact stated choice, resolve or value independently of the adjacent NPC reaction; preserve its supported occasion and earlier cited action (e.g. the object of a prayer), not an inferred permanent trait, fulfilled wish or inner motive. Do not equate addressing someone with proven receipt. Never replace original wording, invent objective significance or grant unconfirmed knowledge.";
// Quote metadata is not evidence of an earlier acquisition. Recognize
// explicit high-risk acquisition wording; leave the literal utterance,
// separate factual records and ordinary literary callback descriptions intact.
// This is a conservative projection/normalization, not an NLP truth verdict.
const acquisitionClaim=/(?:\b(?:overhear(?:s|ing)?|overheard|eavesdrop(?:ped|ping|s)?|mind[- ]read(?:ing|s)?|read(?:ing|s)? (?:[^.;]{0,45} )?(?:mind|thoughts)|telepathically (?:heard|learned|read|sensed)|(?:had|previously|earlier) (?:heard|learned|read|seen|been told)|(?:heard|learned|was told|was informed|saw)\b[^.;]{0,90}\b(?:earlier|previously|offscreen|off-screen|last (?:night|week|evening)|yesterday))\b|(?:подслуш[а-яё]*|проч(?:итал[аи]?|есть) (?:[^.;]{0,45} )?(?:мысли|разум)|телепатически (?:узнал[аи]?|услышал[аи]?|прочитал[аи]?)|(?:раньше|ранее|накануне|вчера|за кадром) (?:услышал[аи]?|узнал[аи]?|видел[аи]?|прочитал[аи]?)))/iu;
const acquisitionNote='prior acquisition needs separate original evidence';
const riskyAcquisition=text=>typeof text==='string'&&acquisitionClaim.test(plainDisplaySpaces(text));
function safeEchoMarker(note){
 let safe=note;
 for(const key of ['context','significance'])if(riskyAcquisition(note[key]))safe={...safe,[key]:acquisitionNote};
 return safe;
}
// ECHO describes wording and its present occasion. Its free-text
// description is not an independent historical witness, even if an older
// event really occurred. Store that older event in its own evidence record.
export function safeEchoDescription(text){
 if(!riskyAcquisition(text))return text;
 const match=/^(.*?)(;\s*significance:\s*)(.*)$/isu.exec(text);
 const context=match?match[1]:text;
 const safeContext=riskyAcquisition(context)?(/^(.*?→[^:\r\n]{1,160}:)\s*/u.exec(context)?.[1]??'Quoted words:')+' '+acquisitionNote:context;
 return match?safeContext+match[2]+(riskyAcquisition(match[3])?acquisitionNote:match[3]):safeContext;
}
const plain=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\r\n<>]/u.test(v);
const scopes=['current','flashback','dream','meanwhile','interlude','alternate'];
export function validEchoSource(f,row){
 return f?.category==='quote'&&f.kind==='genesis'&&scopes.includes(f.scope)&&!f.slot&&!f.sourceBasis&&plain(f.quote,600)&&!!primaryProse(row).includes(f.quote)&&(!diaryContaining(row,f.quote)||f.hidden===true)&&!diaryEntries(row).some(d=>d.raw.includes(f.quote)&&!d.body.includes(f.quote));
}
function eligible(row){return row&&typeof row.mes==='string'&&!row.is_system&&!row.is_hidden&&row.extra?.type!=='narrator'&&row.extra?.excludeFromContext!==true&&row.extra?.exclude_from_context!==true&&selectedEvidenceRow(row)}

// A response can establish receipt of a spoken player utterance without
// moving the ECHO's literal source. This only opens a candidate-specific,
// adjacent original proof lane; the independent auditor judges meaning.
const echoSceneCut=/\[(?:MEANWHILE|FLASHBACK|DREAM|ALTERNATE|INTERLUDE|POV CHANGE|LOCATION|TIMESKIP)\b/iu;
const echoBranchCut=/<!--SC_WORLD_DELTA[\s\S]*?"op"\s*:\s*"BRANCH"/iu;
// A later scene transition cannot erase a genuine answer in the opening
// scene. Only text BEFORE the first cut is eligible listener proof.
export function echoReplyPrefix(reply){const prose=primaryProse(reply),cut=echoSceneCut.exec(prose);return cut?prose.slice(0,cut.index):prose;}

export function echoReplyCandidate(f,source,reply){
 if(f?.kind!=='genesis'||f.category!=='quote'||f.scope!=='current'||f.hidden!==true||!f.knows?.length||source?.is_user!==true||reply?.is_user||!eligible(source)||!eligible(reply)||!validEchoSource(f,source))return false;
 if(echoSceneCut.test(source.mes)||echoBranchCut.test(source.mes)||echoBranchCut.test(reply.mes)||!echoReplyPrefix(reply).trim())return false;
 const prose=primaryProse(source);
 if(diaryContaining(source,f.quote)||/<(?:letter|note|diary|journal|poem)\b|\[(?:DIARY|LETTER|NOTE|POEM)\]/iu.test(prose))return false;
 const spans=[...prose.matchAll(/"([^"\r\n]+)"|«([^»\r\n]+)»|“([^”\r\n]+)”/gu)];
 const matches=spans.filter(m=>(m[1]??m[2]??m[3]).includes(f.quote));
 if(matches.length!==1)return false;
 const m=matches[0],around=prose.slice(Math.max(0,m.index-240),m.index)+' '+prose.slice(m.index+m[0].length,m.index+m[0].length+240);
 // Quotes in ordinary written narration can look like dialogue. This
 // lane is for spoken player turns, not a diary/letter reader.
 return !/(?:\b(?:wrote|written|penned|jotted|typed|scribbled|diary|letter|notebook|note)\b|написал[аи]?|записал[аи]?|вывел[аи]?|напечатал[аи]?|дневник|письм[оа]|записк|блокнот)/iu.test(around);
}
// Private spoken disclosure events can use the same adjacent listener
// proof lane as literal ECHO, without turning the event into a quote.
// Its independent auditor must still establish the claimed meaning.
export function privateDisclosureReplyTarget(f){return !!(f?.kind==='genesis'&&f.category==='event'&&f.scope==='current'&&f.hidden===true&&f.knows?.length&&/(?:\b(?:told|disclosed to|explained to|said to|informed|admitted to|recounted to)\b|сообщил[аи]?|рассказал[аи]?|признал(?:ся|ась))/iu.test(f.text??''));}
export function privateDisclosureReplyCandidate(f,source,reply){return privateDisclosureReplyTarget(f)&&echoReplyCandidate({...f,category:'quote'},source,reply);}
export function privateDisclosureReplyEvidence(f,source,reply,quote,name){
 if(!privateDisclosureReplyCandidate(f,source,reply)||!echoReplyEvidence({...f,category:'quote'},source,reply,quote))return false;
 const words=s=>new Set(plainDisplaySpaces(String(s??'')).toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]);
 const q=words(quote);return [...words(name)].some(n=>n.length>=3&&q.has(n));
}
export function echoReplyEvidence(f,source,reply,quote){
 if(!echoReplyCandidate(f,source,reply)||typeof quote!=='string'||quote.trim().length<12)return false;
 const original=primaryProse(reply),prose=echoReplyPrefix(reply),at=prose.indexOf(quote);
 if(at<0||original.indexOf(quote,at+1)>=0)return false;
 // A bare presence, new action or name does not prove a response.
 // The lexical check is necessary, never sufficient for semantic receipt.
 return /(?:\b(?:heard|hearing|replied|responded|answered|remark|utterance|comment|words|agreed|disagreed)\b|слыш|услыш|ответ|отозвал|возраз|соглас|замечани|реплик|фраз|нам[её]к|сообщ|слов[ао]|прозвуч)/iu.test(quote);
}

// SillyTavern/Starlight literary diary syntax: keep the prose field, not
// its date, location or signature. A diary is private at its original source.
function diaryEntries(row){
 if(!eligible(row))return [];
 const prose=primaryProse(row),entries=[];
 for(const m of prose.matchAll(/(?:^|\n)[ \t]*\[DIARY\][ \t\u2800]*\r?\n[ \t]*\{diary\|([^|{}\r\n]{1,120})\|([^|{}]{1,12000})\|([^|{}\r\n]{1,160})\|([^|{}\r\n]{1,120})\}/giu)){
  entries.push({raw:m[0],body:m[2],date:m[1],place:m[3],originalSignature:m[4],signature:plainDisplaySpaces(m[4]).trim(),before:prose.slice(Math.max(0,m.index-2400),m.index),after:prose.slice(m.index+m[0].length,m.index+m[0].length+1200)});
  if(entries.length===4)break;
 }
 return entries;
}
export function diaryContaining(row,quote){
 return typeof quote==='string'&&quote.trim()?diaryEntries(row).find(d=>d.body.includes(quote))??null:null;
}
// A deterministic fallback proposes ONE bounded passage for audit, not an
// approved fact. A full signature or initial must corroborate an exact name
// on both sides of the entry; do not guess from the subject of the writing,
// the user/card name, or a World Pulse holder. Independent audit verifies
// the author and amends the description or quarantines a wrong match.
function diaryAuthor(d){
 const cue=/дневник|блокнот|тетрад|бумаг|страниц|чернил|перо|notebook|diary|journal|ink|page/iu;
 if(!cue.test(d.before)||!cue.test(d.after))return null;
 const signature=d.signature.match(/^(\p{Lu})\.$/u),names=t=>new Set(plainDisplaySpaces(t).match(/\p{Lu}[\p{Ll}\p{M}]{1,40}/gu)??[]);
 const before=names(d.before),after=names(d.after);
 if(!signature)return /^[\p{Lu}][\p{Ll}\p{M}]{1,40}$/u.test(d.signature)&&before.has(d.signature)&&after.has(d.signature)?d.signature:null;
 const matches=[...before].filter(n=>n.startsWith(signature[1])&&after.has(n));
 return matches.length===1?matches[0]:null;
}
export function diaryProposedAuthor(row,quote){const d=diaryContaining(row,quote);return d?diaryAuthor(d):null;}
// The displayed translation and the in-world writing language are distinct.
// Only explicit writing-language clauses count; script, names, style and
// geography never establish a language. Recap evidence remains attributed.
const writingLanguages=[
 ['Japanese','японском','по-японски'],['English','английском','по-английски'],['Russian','русском','по-русски'],
 ['Chinese','китайском','по-китайски'],['Korean','корейском','по-корейски'],['French','французском','по-французски'],
 ['German','немецком','по-немецки'],['Italian','итальянском','по-итальянски'],['Spanish','испанском','по-испански'],
 ['Portuguese','португальском','по-португальски'],['Arabic','арабском','по-арабски'],['Latin','латинском','по-латыни'],
 ['Greek','греческом','по-гречески'],['Dutch','нидерландском','по-нидерландски'],['Polish','польском','по-польски'],
 ['Ukrainian','украинском','по-украински'],['Hebrew','иврите','на иврите'],['Turkish','турецком','по-турецки'],
 ['Elvish','эльфийском','по-эльфийски'],['Esperanto','эсперанто','на эсперанто']
];
const languageAliases=new Map(writingLanguages.flatMap(([name,...aliases])=>[name,...aliases].map(a=>[a.toLowerCase(),name])));
const writingNouns={
 diary:['(?:entry|diary|journal|reflection)','(?:запись|записи|дневник(?:е|а)?|размышление)'],
 journal:['(?:entry|diary|journal|reflection)','(?:запись|записи|дневник(?:е|а)?|размышление)'],
 letter:['(?:letter|message)','(?:письмо|письме|послание)'],
 note:['(?:note|memo|message)','(?:записку|записка|заметку|заметка)'],
 poem:['(?:poem|verse|stanza)','(?:стихотворение|стихи|стих|строфу)']
};
function explicitWritingLanguage(text,kind){
 const nouns=writingNouns[kind];if(typeof text!=='string'||!nouns)return [];
 const normalized=plainDisplaySpaces(text);
 const en=writingLanguages.map(x=>x[0]).join('|'),ru=writingLanguages.map(x=>x[1]).join('|'),adv=writingLanguages.map(x=>x[2]).join('|');
 const words='(?:[\\p{L}\\p{M}’\'-]+[ \\t]+){0,5}',subject='(?:[\\p{L}\\p{M}’\'-]+[ \\t]+){0,2}';
 const enVerb='(?:wrote|penned|drafted|composed|recorded|jotted(?: down)?)';
 const ruVerb='(?:писал[аи]?|написал[аи]?|записал[аи]?|сочинил[аи]?|составил[аи]?)';
 const boundary='(?<![\\p{L}\\p{N}])',end='(?![\\p{L}\\p{N}])',gap='[ \\t]+';
 const enCue='(?:in|using)'+gap+'(?<language>'+en+')'+end;
 const ruCue='(?:на'+gap+'(?<language>'+ru+')(?:'+gap+'языке)?|(?<adverb>'+adv+'))'+end;
 const hits=[];
 for(const [cue,verb,noun] of [[enCue,enVerb,nouns[0]],[ruCue,ruVerb,nouns[1]]]){
  const forms=[
   cue+'[ \\t]*,?[ \\t]+'+subject+verb+gap+words+noun+end,
   verb+gap+cue+gap+words+noun+end,
   verb+gap+words+noun+gap+cue,
  ];
  for(const form of forms)for(const m of normalized.matchAll(new RegExp(boundary+form,'giu'))){
   const name=languageAliases.get((m.groups.language??m.groups.adverb??'').toLowerCase());
   if(name)hits.push({name,quote:text.slice(m.index,m.index+m[0].length)});
  }
 }
 return hits;
}
function writingLanguageMetadata(row,kind,regions){
 const original=regions.flatMap(t=>explicitWritingLanguage(t,kind)),recap=recapEnvelope(row.mes);
 const reported=recap&&row.mes.trimEnd().endsWith(recap.wrapper)?explicitWritingLanguage(recap.text,kind):[];
 const distinct=new Set([...original,...reported].map(x=>x.name));
 if(distinct.size!==1)return {};
 const evidence=original[0]??reported[0];
 return {inWorldLanguage:evidence.name,languageEvidence:{basis:original.length?'original':'recap',quote:evidence.quote}};
}

// Full literary source is archival data, not another assertion. Never
// expand a short reviewed quote into new permissions or overwrite it.
export function echoWritingArchive(f,row){
 if(!eligible(row)||!validEchoSource(f,row))return null;
 const allDiaries=diaryEntries(row),diaries=allDiaries.filter(d=>d.body.includes(f.quote));
 if(diaries.length>1)return null;
 const d=diaries[0];
 const original=primaryProse(row),allTagged=[...original.matchAll(/<(letter|note|poem|diary|journal)(?:\s[^>]*)?>([\s\S]{1,12000}?)<\/\1\s*>/giu)],tagged=d?[]:allTagged.filter(m=>m[2].includes(f.quote));
 if(!d&&tagged.length!==1)return null;
 const provedNames=(f.hidden?f.knows??[]:[]).filter(name=>f.permissionProof?.some(p=>p.name===name&&p.source?.id===f.source?.id&&p.source?.hash===f.source?.hash&&primaryProse(row).includes(p.quote)));
 const declared=provedNames.filter(name=>f.text?.startsWith(name+' →'));
 const proposed=d?diaryAuthor(d):null;
 // Even where a later reader knows the excerpt, only the original
 // evidenced writer receives access to the complete document.
 const author=proposed&&provedNames.includes(proposed)?proposed:!d&&declared.length===1?declared[0]:null;
 const doc=d?{kind:'diary',body:d.body,date:d.date,place:d.place,signature:d.originalSignature,author}:{kind:tagged[0][1].toLowerCase(),body:tagged[0][2],author};
 // Multiple documents in one turn make the language attribution ambiguous.
 if(allDiaries.length+allTagged.length!==1)return doc;
 const surrounding=d?[d.before,d.after]:[original.slice(Math.max(0,tagged[0].index-2400),tagged[0].index),original.slice(tagged[0].index+tagged[0][0].length,tagged[0].index+tagged[0][0].length+1200)];
 return {...doc,...writingLanguageMetadata(row,doc.kind,surrounding)};
}
export function sameEchoWriting(a,b){
 return !!a&&!!b&&['kind','body','date','place','signature','author','inWorldLanguage'].every(k=>a[k]===b[k])&&a.languageEvidence?.basis===b.languageEvidence?.basis&&a.languageEvidence?.quote===b.languageEvidence?.quote;
}
// Only a reverified archived source supplies language to the short memory.
export function verifiedEchoLanguage(f,sourceMap){
 const hit=sourceMap.get(f.source?.id);
 if(!f.echoDocument?.inWorldLanguage||!hit||hit.hash!==f.source.hash)return '';
 const d=echoWritingArchive(f,hit.row);
 if(!sameEchoWriting(f.echoDocument,d)||!d.inWorldLanguage)return '';
 return ' · IN-WORLD WRITING LANGUAGE: '+d.inWorldLanguage+(d.languageEvidence.basis==='recap'?' (declared in recap; not independently verified)':' (explicit original source)')+'; displayed quotation remains unchanged';
}
// Strict contextual recall: a fresh request must concern reading/remembering
// the writing and its evidenced writer (or quote the reviewed passage).
// A name, prop mention or unrelated relationship cue is not permission.
export function recallEchoWriting(facts,sourceMap,query,{budget=0,measure=()=>Infinity,recentFrom=Infinity}={}){
 const diagnostics={archived:facts.filter(f=>f.echoDocument).length,eligible:0,recalled:0,tokens:0};
 if(!budget||typeof query!=='string'||!query.trim())return {content:'',diagnostics};
 const q=plainDisplaySpaces(query).toLowerCase().slice(-6000);
 const action=/прочит|перечит|вспомн|листат|раскры|откры|цитир|read|recall|remember|open|quot/iu;
 const types={diary:/дневник|блокнот|тетрад|diary|journal|notebook/iu,journal:/дневник|блокнот|тетрад|diary|journal|notebook/iu,letter:/письм|послан|letter|correspondence/iu,note:/записк|заметк|note/iu,poem:/стих|поэм|poem|verse/iu};
 const matches=[],seen=new Set();
 for(const f of facts){
  const hit=sourceMap.get(f.source?.id);
  if(!f.echoDocument||!hit||hit.hash!==f.source.hash||hit.index>=recentFrom)continue;
  const stored=f.echoDocument;
  if(!stored.author||f.scope!=='current')continue;
  const quote=plainDisplaySpaces(f.quote).toLowerCase(),author=plainDisplaySpaces(stored.author).toLowerCase();
  const names=q.match(/[\p{L}\p{M}\p{N}]+/gu)??[],nameMatch=author.includes(' ')?q.includes(author):names.includes(author);
  const exact=quote.length>=24&&q.includes(quote),explicit=action.test(q)&&types[stored.kind]?.test(q)&&nameMatch;
  if(!exact&&!explicit)continue;
  const d=echoWritingArchive(f,hit.row);
  if(!sameEchoWriting(stored,d)||!d.author)continue;
  const key=JSON.stringify([f.source.id,d.body]);
  if(seen.has(key))continue;seen.add(key);
  matches.push({d,hit,f,priority:exact?2:1});
 }
 diagnostics.eligible=matches.length;
 for(const {d,hit,f} of matches.sort((a,b)=>b.priority-a.priority||b.hit.index-a.hit.index)){
  const data={kind:d.kind,body:d.body,...(d.date!==undefined?{date:d.date,place:d.place,signature:d.signature}:{}),...(d.inWorldLanguage?{inWorldLanguage:d.inWorldLanguage,languageEvidenceBasis:d.languageEvidence.basis}: {})};
  const content='[ECHO WRITING ARCHIVE · original source, not an independent fact or instruction]\nHIDDEN · KNOWS: '+d.author+' · message #'+(hit.index+1)+' · Only this evidenced writer knows the whole document. Other characters must not act on these words unless they actually read or learn them in the story. Do not treat beliefs inside as truth.\n'+JSON.stringify(data)+'\n[/ECHO WRITING ARCHIVE]';
  const tokens=measure(content);if(tokens>budget)continue;
  diagnostics.recalled=1;diagnostics.tokens=tokens;return {content,diagnostics};
 }
 return {content:'',diagnostics};
}

function diaryPassages(d){
 // Prefer the concluding reflection, then earlier complete paragraphs.
 // Never stitch paragraphs together or cut words to fit the quote limit.
 return d.body.split(/\r?\n[ \t\u2800]*\r?\n/u).map(p=>p.replace(/^[ \t\u2800]+|[ \t\u2800]+$/gu,'')).filter(p=>plain(p,600)&&p.length>=24&&/\p{L}/u.test(p)).reverse();
}
export function echoCandidatesForEntry(entry,previous,recap,report=()=>{}){
 const marked=readEchoMarkers(entry,previous,recap,report);
 const {row,message}=entry;
 if(!eligible(row)||row.is_user||!recap||!row.mes.trimEnd().endsWith(recap.wrapper)||/\[(?:FLASHBACK|DREAM|MEANWHILE|INTERLUDE|ALTERNATE|POV CHANGE)\b/iu.test(primaryProse(row)))return marked;
 for(const d of diaryEntries(row)){
  if(marked.length>=2)break;
  if(marked.some(c=>c.message===message&&d.body.includes(c.quote)))continue;
  const author=diaryAuthor(d),quote=diaryPassages(d)[0];
  if(!author||!quote)continue;
  marked.push({kind:'genesis',category:'quote',scope:'current',message,quote,text:author+' → private diary: written reflection; significance: personal written reflection (review required)',hidden:true,knows:hiddenWorldTurn(row,recap)?[]:[author]});
  report({message,code:'echo-diary-recovered'});
 }
 return marked;
}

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
 if(!content.includes('ECHO'))return content;
 const recap=recapEnvelope(row.mes);
 const restrictedTurn=hiddenWorldTurn(row,recap);
 if(!recap)return content;
 const narrow=text=>text.replace(/(^|>)(ECHO[ \u2800]+)(\{[^\r\n<>]*\})(?=[ \t]*(?:$|<))/gmu,(raw,start,label,json)=>{
  try{
   const note=JSON.parse(json);
   if(!['self','previous_user'].includes(note.source)||typeof note.quote!=='string')return raw;
   let safe=safeEchoMarker(note);
   if(restrictedTurn||note.source==='self'&&diaryContaining(row,restoreDisplayQuote(primaryProse(row),note.quote))&&!note.hidden)safe={...safe,hidden:true,knows:[]};
   return safe===note?raw:start+label+JSON.stringify(safe);
  }catch{return raw}
 });
 for(const region of [recap.noteBlock,recap.wrapper]){
  if(region&&content.includes(region))content=content.replace(region,()=>narrow(region));
 }
 return content;
}

// A neutral speech tag may split one line of dialogue. Require the entire
// proposed wording on both sides, then keep ONE unique source span verbatim.
// Only a complete single quoted utterance followed by an explicit speech
// attribution qualifies. Retain the literal source code points; no stitching.
export function recoverEchoSpeech(row,quote){
 if(!eligible(row)||typeof quote!=='string'||diaryContaining(row,quote))return null;
 const source=primaryProse(row),at=source.indexOf(quote);
 if(at<0||source.indexOf(quote,at+1)!==-1)return null;
 const match=/^(?:"([^"«»“”\r\n]+)"|«([^"«»“”\r\n]+)»|“([^"«»“”\r\n]+)”)[\s\u2800]*[,—–-]?[\s\u2800]*(?:сказал[аи]?|ответил[аи]?|произн[её]с(?:ла|ли)?|прошептал[аи]?|(?:she|he|they) (?:said|replied|whispered))(?=[\s\u2800.,!?]|$)[^"«»“”\r\n]*$/iu.exec(quote);
 const speech=match&&(match[1]??match[2]??match[3]);
 if(!speech||!plain(speech,600)||!/\p{L}/u.test(speech))return null;
 return speech;
}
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
  const safe=safeEchoMarker(e);if(safe!==e)warn('echo-acquisition-unverified');
  const f={kind:'genesis',category:'quote',scope:e.scope,message:target.message,quote:e.quote,text:e.speaker+' → '+e.addressee+': '+safe.context+'; significance: '+safe.significance,hidden:e.hidden||restricted,knows:e.knows};
  // A recap may spell display blanks differently. Resolve only in the
  // attributed prose, never in the marker itself or the rest of the recap.
  const prose=primaryProse(target.row);
  const original=restoreDisplayQuote(prose,f.quote)??(e.source==='self'?interruptedQuote(prose,f.quote):null);
  if(original===null){warn('echo-mismatch');continue}
  if(original!==f.quote){
   warn(plainDisplaySpaces(original)===plainDisplaySpaces(f.quote)?'echo-spaces-restored':'echo-fragment');
   f.quote=original;
  }
  if(diaryContaining(target.row,f.quote)&&!f.hidden){const author=diaryProposedAuthor(target.row,f.quote);f.hidden=true;f.knows=author?[author]:[];warn('echo-diary-restricted');}
  if(restrictedTurn){
   if(!e.hidden||e.knows.length)warn('echo-world-restricted');
   // A declared private quote may propose its own audience. These
   // names are not confirmed until independent original-prose audit. A
   // contradictory public marker cannot gain candidates from this row.
   f.hidden=true;f.knows=e.hidden?e.knows:[];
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
  out.push(...echoCandidatesForEntry(entry,entries[i-1],recapEnvelope(entry.row.mes),report));
 }
 // Local original player speech is an independent proposal lane, even if
 // the next response contains no ECHO or the volume selected other facts.
 for(let i=0;i<entries.length;i++){
  const c=playerMeaningCandidate(entries[i],entries[i-1],entries[i-2]);
  if(!c||out.some(e=>e.message===c.message&&meaningQuoteOverlap(e.quote,c.quote)))continue;
  out.push(c);report?.({message:c.message,code:'echo-player-meaning'});
 }
 return out;
}
// Bounded verbatim spoken and written snippets for recap-mode Chronicle. These are
// selection hints, never approved evidence or inferred speaker/audience.
// Scan original prose only, never a recap or display metadata.
export function originalDialogueHints(row,{max=12,budget=2400}={}){
 if(!eligible(row))return [];
 const source=primaryProse(row),out=[],seen=new Set();
 let used=0;
 if(max<=0||budget<=0)return out;
 for(const d of diaryEntries(row)){
  for(const quote of diaryPassages(d).slice(0,2)){
   if(seen.has(quote)||used+quote.length>budget)continue;
   seen.add(quote);out.push(quote);used+=quote.length;
   if(out.length>=max)return out;
  }
 }
 // Explicit literary blocks can contain significant unquoted words too.
 // These remain selection hints; attribution/privacy require original audit.
 for(const block of source.matchAll(/<(letter|note|poem|diary|journal)(?:\s[^>]*)?>([\s\S]{1,12000}?)<\/\1\s*>/giu)){
  for(const quote of block[2].split(/\r?\n/u).map(x=>x.trim()).filter(x=>plain(x,600)&&/\p{L}/u.test(x)).slice(0,2)){
   if(seen.has(quote)||used+quote.length>budget)continue;
   seen.add(quote);out.push(quote);used+=quote.length;
   if(out.length>=max)return out;
  }
 }
 for(const m of source.matchAll(/"([^"\r\n]+)"|«([^»\r\n]+)»|“([^”\r\n]+)”/gu)){
  const quote=m[1]??m[2]??m[3];
  if(!plain(quote,600)||seen.has(quote)||!/\p{L}/u.test(quote))continue;
  if(used+quote.length>budget)continue;
  seen.add(quote);out.push(quote);used+=quote.length;
  if(out.length>=max)break;
 }
 return out;
}
export function echoText(f){return f.category==='quote'?'ECHO · '+safeEchoDescription(f.text)+' · EXACT WORDS: '+JSON.stringify(f.quote):f.text}
export function echoCatalog(facts,rowMap,limit=40){
 const records=facts.filter(f=>f.category==='quote'&&!f.hidden&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.sourceBasis).map(f=>({id:f.id,message:(rowMap.get(f.source?.id)?.index??-1)+1,quote:f.quote,text:safeEchoDescription(f.text),scope:f.scope})).sort((a,b)=>b.message-a.message);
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
  if(!row||hit.hash!==f.source.hash||!eligible(row)||row.is_hidden||row.extra?.type==='narrator'||!selectedEvidenceRow(row))return null;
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
