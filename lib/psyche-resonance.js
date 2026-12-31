// Resonance: retrieval-only identity and lexical cues, never evidence promotion.
import {precisionPrepare,precisionRecall,lexicalTerms} from './linguistic-precision.js';
import {nominaSearchNames,searchNameKey,matchedSearchNames} from './nomina-search.js';
const words=s=>searchNameKey(s).split(' ').filter(Boolean);
const hasPhrase=(hay,needle)=>!!needle&&(' '+searchNameKey(hay)+' ').includes(' '+needle+' ');
const stop=new Set('about after before there their which would could should still while these those under where through current state owner known knows felt thought suspected remembers recalled because something someone other never again had been that this with from have were them what when then said into more very только когда потом снова тогда хотел могла после этого такой очень своей чтобы словно через будет'.split(' '));
const content=s=>new Set(lexicalTerms(s).filter(w=>w.length>=4&&!stop.has(w)));
// These are explicit role cues, not a general presence classifier. A name
// printed on a document or explicitly described as absent is not itself an
// actor anchor. An independent mention (including a question) still counts.
const absentAfter=/^(?:(?:is|was|were|has been) (?:away|absent|not (?:here|present|in the room))|отсутств\p{L}*|не присутств\p{L}*|в отъезде)(?: |$)/u;
const absentBefore=/(?:^| )(?:in the absence of|in absence of|в отсутствие|в отсутствии|без присутствия)$/u;
const nameBefore=/(?:^| )(?:the name(?: of)?|name(?: of)?|имя|фамилия)$/u;
const documentAfter=/^(?:(?:(?:is|was|were|был[аои]?|было) )?(?:printed|written|listed|recorded|inscribed|напечатан\p{L}*|написан\p{L}*|указан\p{L}*) (?:on|in|в|на) (?:the |a )?|(?:s name (?:(?:is|was) )?(?:printed|written|listed|recorded|inscribed) (?:on|in) (?:the |a )?))(?:stationery|letterhead|paper|roster|register|guest list|list|label|envelope|бланк\p{L}*|бумаг\p{L}*|конверт\p{L}*|спис\p{L}*|таблич\p{L}*)(?: |$)/u;
const nameOnDocument=/^(?:(?:on|in) (?:the |a )?|(?:в|на) )(?:stationery|letterhead|paper|roster|register|guest list|list|label|envelope|бланк\p{L}*|бумаг\p{L}*|конверт\p{L}*|спис\p{L}*|таблич\p{L}*)(?: |$)/u;
const incidental=(before,after)=>absentAfter.test(after)||absentBefore.test(before)||documentAfter.test(after)||nameBefore.test(before)&&nameOnDocument.test(after);
function nameMentions(text,names){
 const ts=words(text),byFirst=new Map();
 for(const name of names){const bits=words(name);if(!bits.length)continue;if(!byFirst.has(bits[0]))byFirst.set(bits[0],[]);byFirst.get(bits[0]).push(bits)}
 let active=false,passive=false;
 for(let i=0;i<ts.length;i++){
  const match=(byFirst.get(ts[i])??[]).filter(ns=>ns.every((t,j)=>ts[i+j]===t)).sort((a,b)=>b.length-a.length)[0];
  if(!match)continue;
  const before=ts.slice(Math.max(0,i-5),i).join(' '),after=ts.slice(i+match.length,i+match.length+12).join(' ');
  if(incidental(before,after))passive=true;else active=true;
  i+=match.length-1;
 }
 return {active,passive};
}
const genericRelationTopic=new Set('room place location hall house school morning evening day night time same still back again комната зал место дом школа утро вечер день ночь время'.split(' '));
export function prepareResonance(query,entities=[],linguistic=null,{exactNamesOnly=false}={}){
 const aliases=nominaSearchNames(entities),declared=new Map(),nameWords=new Set();
 // Detect collisions even when Nomina has already removed an ambiguous alias.
 for(const e of entities){
  if(!e?.id)continue;
  for(const raw of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
   const label=searchNameKey(raw);if(!label)continue;
   for(const word of words(label))nameWords.add(word);
   for(const n of new Set([label,label.split(' ')[0]])){
    if(!declared.has(n))declared.set(n,new Set());declared.get(n).add(e.id);
   }
  }
 }
 for(const names of aliases.values())for(const name of names)for(const word of words(name))nameWords.add(word);
 const prepared=precisionPrepare(query,linguistic),cache=new Map(),inverse=new Map();
 let maxNameWords=1;
 for(const [id,names] of aliases)for(const n of names){const len=words(n).length;if(len>8)continue;inverse.set(n,id);maxNameWords=Math.max(maxNameWords,len)}
 const identities=text=>{const ts=words(text),ids=new Set();for(let i=0;i<ts.length;i++)for(let n=1;n<=maxNameWords&&i+n<=ts.length;n++){const id=inverse.get(ts.slice(i,i+n).join(' '));if(id)ids.add(id)}return ids};
 const windows=prepared.windows.map(w=>{
  const participants=matchedSearchNames(w.text,aliases);
  const mentions=new Map();for(const id of participants)mentions.set(id,nameMentions(w.text,aliases.get(id)??[]));
  return {...w,participants,activeParticipants:new Set([...mentions].filter(([,m])=>m.active).map(([id])=>id)),mentions,terms:content(w.text)};
 });
 const participant=label=>{
  const key=searchNameKey(label);if(cache.has(key))return cache.get(key);
  const ids=declared.get(key);if(ids?.size>1)return {ambiguous:true,windows:[]};
  const id=ids?.size===1?[...ids][0]:null;
  const results=windows.map(w=>({w,m:id&&!exactNamesOnly?w.mentions.get(id):nameMentions(w.text,[key])}));
  const matched=windows.filter(w=>id&&!exactNamesOnly?w.participants.has(id):hasPhrase(w.text,key));
  const activeWindows=results.filter(({m})=>m?.active).map(({w})=>w);
  const value={ambiguous:false,id,windows:matched,activeWindows,incidentalOnly:!activeWindows.length&&results.some(({m})=>m?.passive),translated:!!id&&matched.some(w=>!hasPhrase(w.text,key))};cache.set(key,value);return value;
 };
 return {windows,participant,identities,nameWords,status:prepared.status};
}
// An owner/subject anchor is mandatory; semantic matches require two
// independent non-name local cues (or an established multiword phrase).
// A dictionary suggestion never proves the identity or truth of the memory.
export function resonanceMatch(prepared,episode,{semantic=true,contextual=false}={}){
 const anchor=episode.owner??episode.subject;
 if(!anchor)return {score:0};
 const p=prepared.participant(anchor);
 if(p.ambiguous)return {score:0,ambiguous:true};
 const eligibleWindows=contextual?p.activeWindows:p.windows;
 if(!eligibleWindows?.length)return {score:0};
 const exclude=new Set([...prepared.nameWords,...words(anchor)]);
 const distinct=s=>[...content(s)].filter(w=>!exclude.has(w));
 const terms=distinct(episode.text);
 const counterparts=contextual&&p.id?prepared.identities(episode.text):new Set();if(p.id)counterparts.delete(p.id);
 const different=w=>contextual&&!!p.id&&counterparts.size>0&&[...w.activeParticipants].some(id=>id!==p.id)&&![...counterparts].some(id=>w.activeParticipants.has(id));
 const conflict=contextual&&eligibleWindows.every(different);
 let best={score:0,participant:true,translated:p.translated,counterpartConflict:conflict};
 for(const w of eligibleWindows){
  const matched=terms.filter(t=>w.terms.has(t));
  if(different(w)&&matched.filter(t=>!genericRelationTopic.has(t)).length<2)continue;
  const literal=matched.length;
  if(literal>best.score)best={...best,score:literal,method:'literal',counterpartConflict:false};
 }
 if(!semantic)return best;
 const windows=eligibleWindows.map(w=>({...w,anchors:w.anchors.filter(a=>(a.parts??words(a.word)).every(t=>!exclude.has(t)&&(!different(w)||!genericRelationTopic.has(t))))})).filter(w=>w.anchors.length);
 const hit=precisionRecall({windows},episode.text);
 if(!hit||hit.polarity||hit.numbers?.competing?.length)return best;
 const matched=(hit.matchedAnchors??[]).filter(h=>words(h.term).every(t=>!exclude.has(t)));
 const fixed=matched.some(h=>h.why.includes('phrase')&&words(h.word).length>=2);
 const strong=matched.some(h=>h.why!=='literal')&&(matched.length>=2||fixed);
 if(strong){const score=Math.max(best.score,matched.length+.25+Math.min(2,hit.score*.15));return {...best,score,method:'semantic',counterpartConflict:false}}
 return best;
}

// The unexpanded current cue can explicitly rule out an incidental owner
// or a weak same-location match to a different relationship. Do not let an
// expanded historical query override that evidence. No inference of actual
// presence or absence is made from merely missing names.
export function psycheContextConflict(primary,scene,episode,{semantic=true}={}){
 const owner=episode.owner??episode.subject;if(!owner)return false;
 const p=primary?.participant(owner),s=scene?.participant(owner);
 if(p?.incidentalOnly||!p?.activeWindows?.length&&s?.incidentalOnly)return true;
 // A meaningful current cue can narrow an explicitly named relationship.
 // Do not reorder unrelated background offers from an older scene.
 const source=p?.activeWindows?.length?primary:!primary&&s?.activeWindows?.length?scene:null;if(!source)return false;
 const literal=resonanceMatch(source,episode,{semantic:false,contextual:true});
 if(literal.counterpartConflict!==true)return false;
 return !semantic||resonanceMatch(source,episode,{semantic:true,contextual:true}).counterpartConflict===true;
}
