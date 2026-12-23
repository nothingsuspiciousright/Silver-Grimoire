// Resonance: retrieval-only identity and lexical cues, never evidence promotion.
import {precisionPrepare,precisionRecall,lexicalTerms} from './linguistic-precision.js';
import {nominaSearchNames,searchNameKey,matchedSearchNames} from './nomina-search.js';
const words=s=>searchNameKey(s).split(' ').filter(Boolean);
const hasPhrase=(hay,needle)=>!!needle&&(' '+searchNameKey(hay)+' ').includes(' '+needle+' ');
const stop=new Set('about after before there their which would could should still while these those under where through current state owner known knows felt thought suspected remembers recalled because something someone other never again had been that this with from have were them what when then said into more very только когда потом снова тогда хотел могла после этого такой очень своей чтобы словно через будет'.split(' '));
const content=s=>new Set(lexicalTerms(s).filter(w=>w.length>=4&&!stop.has(w)));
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
 const prepared=precisionPrepare(query,linguistic);
 const windows=prepared.windows.map(w=>({...w,participants:matchedSearchNames(w.text,aliases),terms:content(w.text)}));
 const participant=label=>{
  const key=searchNameKey(label),ids=declared.get(key);
  if(ids?.size>1)return {ambiguous:true,windows:[]};
  const id=ids?.size===1?[...ids][0]:null;
  const matched=windows.filter(w=>id&&!exactNamesOnly?w.participants.has(id):hasPhrase(w.text,key));
  return {ambiguous:false,windows:matched,translated:!!id&&matched.some(w=>!hasPhrase(w.text,key))};
 };
 return {windows,participant,nameWords,status:prepared.status};
}
// An owner/subject anchor is mandatory; semantic matches require two
// independent non-name local cues (or an established multiword phrase).
// A dictionary suggestion never proves the identity or truth of the memory.
export function resonanceMatch(prepared,episode,{semantic=true}={}){
 const anchor=episode.owner??episode.subject;
 if(!anchor)return {score:0};
 const p=prepared.participant(anchor);
 if(p.ambiguous)return {score:0,ambiguous:true};
 if(!p.windows.length)return {score:0};
 const exclude=new Set([...prepared.nameWords,...words(anchor)]);
 const distinct=s=>[...content(s)].filter(w=>!exclude.has(w));
 const terms=distinct(episode.text);
 let best={score:0,participant:true,translated:p.translated};
 for(const w of p.windows){
  const literal=terms.filter(t=>w.terms.has(t)).length;
  if(literal>best.score)best={...best,score:literal,method:'literal'};
 }
 if(!semantic)return best;
 const windows=p.windows.map(({participants,terms,...w})=>({...w,anchors:w.anchors.filter(a=>(a.parts??words(a.word)).every(t=>!exclude.has(t)))})).filter(w=>w.anchors.length);
 const hit=precisionRecall({windows},episode.text);
 if(!hit||hit.polarity||hit.numbers?.competing?.length)return best;
 const matched=(hit.matchedAnchors??[]).filter(h=>words(h.term).every(t=>!exclude.has(t)));
 const fixed=matched.some(h=>h.why.includes('phrase')&&words(h.word).length>=2);
 const strong=matched.some(h=>h.why!=='literal')&&(matched.length>=2||fixed);
 if(strong){const score=Math.max(best.score,matched.length+.25+Math.min(2,hit.score*.15));return {...best,score,method:'semantic'}}
 return best;
}
