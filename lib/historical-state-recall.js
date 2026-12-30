// Context-only retrieval of strictly verified superseded public object states.
// Never promote an old value, grant character knowledge, or modify storage.
import {continuityRank} from './stable-memory.js';
import {denseHit} from './semantic-resonance.js';
import {nominaSearchNames} from './nomina-search.js';
import {lexicalTerms,lexicalForms} from './linguistic-precision.js';

const pastCue=/(?<![\p{L}\p{N}])(?:originally|initially|previously|earlier|formerly|before|at first|used to|prior to|former|изначально|первоначально|раньше|прежде|ранее|до этого|до того|вначале|сначала|предыдущ[\p{L}]*|прежн[\p{L}]*)(?![\p{L}\p{N}])/iu;
const futureCue=/(?<![\p{L}])(?:will|should|going to|буд[уе][\p{L}]*|долж[еа][\p{L}]*|нужно)(?![\p{L}])/iu;
const explicitPast=/(?<![\p{L}])(?:originally|initially|previously|earlier|formerly|at first|used to|изначально|первоначально|раньше|прежде|ранее|вначале|сначала|прошл[\p{L}]*|предыдущ[\p{L}]*|прежн[\p{L}]*)(?![\p{L}])/iu;
const retrospective=s=>typeof s==='string'&&pastCue.test(s)&&(!futureCue.test(s)||explicitPast.test(s))&&(/\?/u.test(s)||/(?<![\p{L}])(?:recall|remember|remind|вспомни[\p{L}]*|напомни[\p{L}]*)(?![\p{L}])/iu.test(s));
const publicObject=f=>f?.kind==='anima'&&f.category==='object'&&f.scope==='current'&&typeof f.slot==='string'&&f.slot.startsWith('object:')&&typeof f.text==='string'&&f.text.trim()&&!/[\r\n]/u.test(f.text)&&f.hidden===false&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&!f.sourceMode&&!f.sourceBasis&&!f.audienceProjection;

export function recallHistoricalObjectStates(historical,active,{primary='',query='',entities=[],linguistic=null,rowMap,blockedSlots=[],successorIds=new Map(),measure,budget=0}={}){
 if(!retrospective(primary)||!rowMap||!Number.isFinite(budget)||budget<=0)return [];
 const blocked=new Set(blockedSlots),current=new Map(),activeById=new Map(active.map(f=>[f.id,f])),pairs=[];
 for(const f of active){if(!f.slot)continue;const list=current.get(f.slot)??[];list.push(f);current.set(f.slot,list);}
 for(const f of historical){
  if(!publicObject(f)||blocked.has(f.slot))continue;
  const linked=successorIds.get(f.id);
  const peers=linked?[activeById.get(linked)].filter(Boolean):current.get(f.slot)??[],now=peers[0];
  if(peers.length!==1||!publicObject(now)||blocked.has(now.slot)||now.text===f.text)continue;
  const old=rowMap.get(f.source?.id),latest=rowMap.get(now.source?.id);
  if(!old||!latest||old.hash!==f.source.hash||latest.hash!==now.source.hash||old.index>=latest.index)continue;
  pairs.push({f,now,index:old.index,latest:latest.index});
 }
 if(!pairs.length)return [];
 // Topic matching is independent of names and temporal trigger words.
 // A fingerprint-bound foreground E5 hit is also accepted.
 const names=new Set([...nominaSearchNames(entities).values()].flatMap(xs=>xs.flatMap(lexicalTerms).flatMap(lexicalForms)));
 const topic=w=>!pastCue.test(w)&&!lexicalForms(w).some(x=>names.has(x));
 const temporalFree=primary.replace(new RegExp(pastCue.source,'giu'),' ');
 const hits=new Map(continuityRank(temporalFree,pairs.map(({f})=>({id:f.id,title:'',text:f.text})),entities,null,[]).map(h=>[h.volume,h]));
 const selected=[];
 for(const {f,now,index,latest} of pairs){
  const dense=denseHit(linguistic,query,f.id,f.text),hit=hits.get(f.id);
  const words=new Set([...(hit?.direct??[]),...(hit?.concept??[])].filter(topic));
  if(words.size<2&&dense?.foreground!==true)continue;
  const line='HISTORICAL ANIMA · '+f.slot+' · as of m'+(index+1)+' · '+f.text+' · LATER VERIFIED PUBLIC STATE m'+(latest+1)+' · '+now.text+' (earlier value is historical, not current; no character knowledge is established by this comparison).';
  if(measure(line)>Math.min(360,Math.floor(budget*.08)))continue;
  selected.push({id:f.id,f:{...f,historyOnly:true},line,index,score:Math.min(40,20+(hit?.score??0)+(dense?.score??0)),sceneTier:'direct',sceneEligible:true,historicalStateForeground:true,denseForeground:dense?.foreground===true,denseRank:dense?.rank??null});
 }
 // Distinct old values stay chronological; bounded admission through the
 // existing shared composer, never a mandatory new block.
 return selected.sort((a,b)=>b.score-a.score||a.index-b.index||a.id.localeCompare(b.id)).slice(0,3);
}
