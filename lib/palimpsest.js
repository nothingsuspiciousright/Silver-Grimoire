// Palimpsest: source-bound associations between Psyche and existing object slots.
// The key is a narrator's declared reference, never a canonical identity proof.
// No fuzzy joining, mutation of facts, or transfer of knowledge permissions.
import {objectSlot} from './relicarium.js';
export function linkPalimpsest(history,facts,rowMap,{blockedSlots=[]}={}){
 const index=new Map(),blocked=new Set();
 for(const slot of blockedSlots){const parsed=objectSlot(slot);if(parsed)blocked.add(parsed.key)}
 for(const f of facts){
  if(f.kind!=='anima'||f.category!=='object'||f.scope!=='current'||f.sourceMode||f.sourceBasis&&f.sourceBasis!=='original'||typeof f.quote!=='string'||!f.quote.trim())continue;
  const parsed=objectSlot(f.slot),ref=rowMap.get(f.source?.id);
  if(!parsed||blocked.has(parsed.key)||!ref||ref.hash!==f.source.hash||!Number.isInteger(ref.index)||ref.index<0)continue;
  const old=index.get(parsed.key);
  if(old===undefined||ref.index+1<old)index.set(parsed.key,ref.index+1);
 }
 const diagnostics={declared:0,anchored:0,deferred:0};
 const episodes=history.episodes.map(e=>{
  if(e.kind!=='residue'||typeof e.itemKey!=='string')return e;
  diagnostics.declared++;
  const first=index.get(e.itemKey);
  if(first===undefined||first>e.message){diagnostics.deferred++;return {...e,itemLink:{status:'unresolved'}}}
  diagnostics.anchored++;
  // A historical anchor can survive destruction or later unknown whereabouts.
  // It does not prove that a recap meant the same object or any present state.
  return {...e,itemLink:{status:'declared-reference',key:e.itemKey,firstSourceMessage:first}};
 });
 return {...history,episodes,palimpsest:diagnostics};
}
