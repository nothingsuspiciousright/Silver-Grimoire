// Palimpsest: source-bound associations between Psyche and existing object slots.
// The key is a narrator's declared reference, never a canonical identity proof.
// No fuzzy joining, mutation of facts, or transfer of knowledge permissions.
import {objectSlot} from './relicarium.js';
import {primaryProse} from './audit-source-packet.js';
export function linkPalimpsest(history,facts,rowMap,{blockedSlots=[],sourceMap=null,segments=null}={}){
 const index=new Map(),blocked=new Set();
 for(const slot of blockedSlots){const parsed=objectSlot(slot);if(parsed)blocked.add(parsed.key)}
 for(const f of facts){
  if(f.kind!=='anima'||f.category!=='object'||f.scope!=='current'||f.sourceMode||f.sourceBasis&&f.sourceBasis!=='original'||typeof f.quote!=='string'||!f.quote.trim())continue;
  const parsed=objectSlot(f.slot),ref=rowMap.get(f.source?.id);
  if(!parsed||blocked.has(parsed.key)||!ref||ref.hash!==f.source.hash||!Number.isInteger(ref.index)||ref.index<0)continue;
  if(segments&&segments[ref.index]==null)continue;
  if(sourceMap){const hit=sourceMap.get(f.source.id);if(!hit||hit.hash!==f.source.hash||!primaryProse(hit.row).includes(f.quote))continue}
  // A private object facet can establish only a reference available to the
  // actual NPC owner. A narrator note's declared audience is not evidence.
  const audience=f.hidden===true?[...(f.knows??[])]:f.knows?.length?[]:null;
  if(audience&&audience.length===0)continue;
  const anchors=index.get(parsed.key)??[];
  anchors.push({message:ref.index+1,segment:segments?.[ref.index],audience});
  index.set(parsed.key,anchors);
 }
 const diagnostics={declared:0,anchored:0,deferred:0};
 const episodes=history.episodes.map(e=>{
  if(e.kind!=='residue'||typeof e.itemKey!=='string')return e;
  diagnostics.declared++;
  const segment=segments?.[e.message-1];
  const first=(index.get(e.itemKey)??[]).filter(a=>a.message<=e.message&&(!segments||segment!=null&&a.segment===segment)&&(!a.audience||a.audience.includes(e.owner))).reduce((n,a)=>Math.min(n,a.message),Infinity);
  if(!Number.isFinite(first)){diagnostics.deferred++;return {...e,itemLink:{status:'unresolved'}}}
  diagnostics.anchored++;
  // A historical anchor can survive destruction or later unknown whereabouts.
  // It does not prove that a recap meant the same object or any present state.
  return {...e,itemLink:{status:'declared-reference',key:e.itemKey,firstSourceMessage:first}};
 });
 return {...history,episodes,palimpsest:diagnostics};
}
