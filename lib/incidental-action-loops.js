// Read-only scene-local recurrence detector for optional narrative pacing.
// It does not assert a physical state, change chronology, remove prose, or
// prohibit a genuine action. Only actual reset + completed adjustment patterns
// in selected original narration qualify; summaries and private notes do not.
import {sceneMarkerMatches} from '../public/scene-markers.js';
import {primaryProse} from './audit-source-packet.js';
import {eligibleEvidenceRow} from './evidence-sources.js';
import {namedTemporalSegments} from './psyche-marker-hints.js';

const WINDOW=48,MAX_NPC=16,MIN_RESET=3,MIN_COMPLETED=2,NEAR=48;
const patterns=[
 {id:'garment',label:'clothing readjustment',
  object:/(?:(?<!\p{L})(?:ворот(?:ник)?|бретел|кофт|свитер|рубашк|рубах|фланел|сорочк)\p{L}*|\b(?:collar|neckline|strap|sweater|shirt|cardigan|blouse)\b)/giu,
  reset:/(?:съех|сполз|сбил[а-яё]*с[ья]|соскольз|\b(?:slipped|slid|sliding|slipping|shifted|fallen)\b)/giu,
  done:/(?:поправил[а-яё]*|подтянул[а-яё]*|подтягивая|заправил[а-яё]*|заправляя|заст[её]гнул[а-яё]*|запахнул[а-яё]*|укутал[а-яё]*|укрыл[а-яё]*|\b(?:adjusted|readjusted|straightened|pulled|tucked|buttoned|wrapped)\b)/giu},
 {id:'eyewear',label:'eyeglass readjustment',
  object:/(?:(?<!\p{L})(?:очк[аиоуеё]|дужк[аиоуеё])\p{L}*|\b(?:eyeglasses|glasses|spectacles)\b)/giu,
  reset:/(?:съех|сполз|сбил[а-яё]*с[ья]|сдвин[а-яё]*с[ья]|перекосил[а-яё]*с[ья]|\b(?:slipped|slid|sliding|slipping|shifted|askew)\b)/giu,
  done:/(?:поправил[а-яё]*|выправил[а-яё]*|подвинул[а-яё]*|\b(?:adjusted|readjusted|straightened|repositioned|pushed)\b)/giu},
 {id:'covering',label:'blanket readjustment',
  object:/(?:(?<!\p{L})(?:одеял[а-яё]*|покрывал[а-яё]*)|\b(?:blanket|coverlet|comforter)\b)/giu,
  reset:/(?:съех|сполз|сбил[а-яё]*с[ья]|сдвин[а-яё]*с[ья]|\b(?:slipped|slid|sliding|slipping|shifted|fallen)\b)/giu,
  done:/(?:поправил[а-яё]*|подтянул[а-яё]*|подтягивая|укутал[а-яё]*|укрыл[а-яё]*|\b(?:adjusted|readjusted|straightened|pulled|tucked|wrapped)\b)/giu},
];
const acute=/(?:стетоскоп|перевяз(?:ал|ывал|к)|обработал[а-яё]* рану|антисептик|сорвал[а-яё]*|разорвал[а-яё]*|стянул[а-яё]* силой|\b(?:stethoscope|redressed the wound|treated the wound|forcibly|tore off|ripped off)\b)/iu;
const neg=/\b(?:not|never|didn['’]t|would|might|could|almost|tried to|wanted to|about to)\b|(?<!\p{L})(?:не|едва|почти|хотел[а-яё]*|пытал[а-яё]*|собирал[а-яё]*|было)(?!\p{L})/iu;
const parallel=/^\s*\[(MEANWHILE|FLASHBACK|DREAM|INTERLUDE|MEMORY|POV CHANGE|ALTERNATE|SPECULATION|FORESHADOWING|HIDDEN|PRIVATE)(?:\s*[-:–—]\s*([^\]\r\n]+))?\]\s*$/gimu;
const acuteTurn=/(?:насильно|изнасиловал[а-яё]*|насиловал[а-яё]*|заломил[а-яё]*|удерживал[а-яё]* силой|сорвал[а-яё]* с (?:не[её]|него)|разорвал[а-яё]* (?:рубаш|одеж)|\b(?:raped|assaulted|forcibly restrained|forcibly undressed|tore (?:her|his) clothes)\b)/iu;
// Ignore parallel cutaways, quoted speech, and crossed-out or italic thoughts.
// Source is inspected, never modified. Whitespace normalization is search-only.
function foreground(row){
 let text=primaryProse(row).replaceAll('\u2800',' ');
 const parts=[];let at=0,live=true;
 for(const m of sceneMarkerMatches(text,parallel)){
  if(live)parts.push(text.slice(at,m.index));
  live=/^END$/iu.test(m[2]?.trim()??'');
  at=m.index+m[0].length;
 }
 if(live)parts.push(text.slice(at));text=parts.join('\n');
 return text.replace(/~~[\s\S]*?~~|\*[^*\n]+\*|«[^»\n]*»|"[^"\n]*"|“[^”\n]*”/gu,' ');
}
function pairs(text,pattern,verb,complete=false){
 const nouns=[...text.matchAll(pattern.object)],words=[...text.matchAll(verb)];
 for(const m of words){
  if(!nouns.some(n=>{
   if(Math.abs(n.index-m.index)>NEAR)return false;
   const a=Math.min(n.index,m.index),b=Math.max(n.index,m.index);
   return !/[.;:!?]/u.test(text.slice(a,b));
  }))continue;
  if(complete&&neg.test(text.slice(Math.max(0,m.index-35),m.index)))continue;
  return true;
 }
 return false;
}
const segments=new Intl.Segmenter('und',{granularity:'sentence'});
// A newly recorded consequential physical event is a conservative
// barrier for that turn. These provisional IDs cannot establish any new
// fact, trigger a cue or alter permissions; they may only prevent us from
// classifying a possibly necessary adjustment as an incidental repeat.
function acuteJournalTurn(row){
 const blocks=[...row.mes.matchAll(/<!--SC_WORLD_DELTA\s+([\s\S]*?)-->/gu)];
 if(blocks.length!==1||blocks[0][1].length>12000)return false;
 try{
  const ops=JSON.parse(blocks[0][1]);
  return Array.isArray(ops)&&ops.some(o=>o&&['ADD','UPDATE','CORRECT'].includes(o.op)&&(o.kind==='health'||/(?:^|[_:-])(?:assault[s]?|attack[s]?|trauma|injur(?:y|ies|ed)|wound|frostbite|bleeding|fracture)(?:[_:-]|$)/iu.test(String(o.id??''))));
 }catch{return false}
}
function evidence(text,pattern){
 if(acuteTurn.test(text))return {reset:false,done:false};
 let reset=false,done=false;
 for(const {segment} of segments.segment(text)){
  if(acute.test(segment))continue;
  reset ||= pairs(segment,pattern,pattern.reset);
  done ||= pairs(segment,pattern,pattern.done,true);
 }
 return {reset,done};
}
// A player explicitly asking for/interacting with the recurring object has
// a new established reason. Do not impose a recurrence hint on that turn.
function playerCue(rows,draft,pattern){
 const last=rows.at(-1),text=[last?.is_user?primaryProse(last):'',draft??''].join('\n').replaceAll('\u2800',' ');
 if(!text.trim()||!text.match(pattern.object)?.length)return false;
 return pairs(text,pattern,pattern.reset)||pairs(text,pattern,pattern.done)||/\b(?:please|help|could|can|want|need|remove|take off|put on|change)\b|(?:пожалуйста|помоги|помогите|можешь|можете|хочу|нужно|сним|снял|надел|наде[лт]|переоде|поправ|подтян)/iu.test(text);
}
export function incidentalActionLoops(rows,{covered=new Set(),draft=''}={}){
 const diag={incidentalArcs:0,incidentalEvidence:[]};
 if(!Array.isArray(rows)||rows.length<MIN_RESET)return {text:'',diag};
 const at=Math.max(0,rows.length-WINDOW),tail=rows.slice(at),time=namedTemporalSegments(tail),live=time.at(-1);
 if(live==null)return {text:'',diag};
 const npc=[];
 for(let i=at;i<rows.length;i++){
  const r=rows[i];if(r.is_user||!eligibleEvidenceRow(r)||r.is_hidden||r.extra?.type==='narrator'||!r._memoryRef||covered.has(r._memoryRef.id)||time[i-at]!==live)continue;
  if(typeof r.mes!=='string'||!/<ru(?:\s[^>]*)?>[\s\S]*?<\/ru\s*>/iu.test(r.mes))continue;
  npc.push({i,text:acuteJournalTurn(r)?'':foreground(r)});
 }
 const recent=npc.slice(-MAX_NPC);
 for(const p of patterns){
  if(playerCue(rows,draft,p))continue;
  const ev=recent.map(x=>({...evidence(x.text,p),i:x.i})),resets=ev.filter(e=>e.reset),completions=ev.filter(e=>e.done);
  if(resets.length<MIN_RESET||completions.length<MIN_COMPLETED||ev.filter(e=>e.reset&&e.done).length<MIN_COMPLETED||!ev.slice(-3).some(e=>e.reset))continue;
  // No claim that every repeated gesture is unwanted: identify a recurrent
  // narrative beat, not one immutable item of clothing or current possession.
  const refs=[...new Set([...resets,...completions].map(x=>x.i+1))].sort((a,b)=>a-b);
  diag.incidentalEvidence.push({kind:p.id,resetTurns:resets.length,completedTurns:completions.length,cycleTurns:ev.filter(e=>e.reset&&e.done).length,sourceMessages:refs});
 }
 diag.incidentalArcs=diag.incidentalEvidence.length;
 if(!diag.incidentalArcs)return {text:'',diag};
 const labels=diag.incidentalEvidence.map(x=>patterns.find(p=>p.id===x.kind).label);
 // This short scene-local instruction is not a memory record or a new fact.
 const text=' RECURRENT BEAT: repeated '+labels.join('; ')+'. Do not invent another slip or displacement solely to replay the gesture. Preserve genuine new causes, user choices and established routines; continue the actual scene.';
 return {text,diag};
}
