// Explicit psychological chronology, not current-state replay.
// Keys are narrator declarations, not independently verified identities.
const kinds=new Set(['private','belief','residue']);
const changes=new Set(['observed','reconsidered','withdrawn','changed','uncertain']);
const signature=e=>JSON.stringify([e.owner,e.scope??'unknown',e.hidden===true,[...new Set(e.declaredAudience??[])].sort(),e.itemKey??null]);
const canTransition=(before,after)=>before.kind===after.kind||['belief','private'].includes(before.kind)&&['belief','private'].includes(after.kind)&&['reconsidered','withdrawn','changed'].includes(after.declaredChange);
const observation=e=>({message:e.message,kind:e.kind,change:e.declaredChange,readerVisibility:e.readerVisibility??'unspecified',visibilityBasis:e.visibilityBasis??'unspecified',text:e.text});
export function linkMetamorphosis(history,{segments=null}={}){
 const groups=new Map(),links=new Map();
 const diagnostics={declared:0,arcs:0,linked:0,ambiguous:0,isolated:0,ambiguousTimeline:0,attributedSequences:0,reviewedTransitions:0};
 for(const e of history.episodes){
  if(!kinds.has(e.kind)||!e.arcKey||!e.owner||!changes.has(e.declaredChange))continue;
  diagnostics.declared++;
  let g=groups.get(e.arcKey);if(!g){g=[];groups.set(e.arcKey,g)}g.push(e);
 }
 for(const [key,g] of groups){
  const sig=signature(g[0]),segment=segments?.[g[0].message-1];
  const temporal=segments&&(segment==null||g.some(e=>segments[e.message-1]!==segment));
  if(temporal){diagnostics.ambiguous++;diagnostics.ambiguousTimeline++;for(const e of g)links.set(e.id,{arcKey:key,status:'ambiguous-timeline'});continue}
  // A narrator can explicitly withdraw a belief as a private emotional
  // realization. Keep that correction with the earlier belief only on the
  // same declared arc, owner, scope and audience, with an explicit later
  // change. An observed new type or a residue never proves a transition.
  if(g.some(e=>signature(e)!==sig)||new Set(g.map(e=>e.message)).size!==g.length||g.some((e,i)=>i>0&&!canTransition(g[i-1],e))){
   diagnostics.ambiguous++;
   for(const e of g)links.set(e.id,{arcKey:key,status:'ambiguous-key'});
   continue;
  }
  diagnostics.arcs++;
  if(g.length===1)diagnostics.isolated++;else {diagnostics.linked+=g.length;diagnostics.attributedSequences++;}
  const first=g[0],last=g.at(-1);
  for(const e of g){
   // Preserve both ends of a long arc, even when recall selects a middle
   // observation. Fill the remaining slot with the most recent distinct one.
   const related=[...new Map([first,last,...g.slice(-3).reverse()].filter(x=>x.id!==e.id).map(x=>[x.id,x])).values()].slice(0,2).sort((a,b)=>a.message-b.message).map(observation);
   links.set(e.id,{arcKey:key,status:g.length===1?'single-observation':'attributed-sequence',declaredChange:e.declaredChange,firstMessage:g[0].message,lastMessage:last.message,observations:g.length,related});
  }
 }
 return {...history,episodes:history.episodes.map(e=>links.has(e.id)?{...e,evolution:links.get(e.id)}:e),metamorphosis:diagnostics};
}
export const METAMORPHOSIS_AUDIT=' For condition:psyche: slots, require original evidence for a durable NPC psychological state, not a momentary feeling, inferred diagnosis, suppressed impulse, rumor or recap arc label. Preserve subjectivity and separate knowledge permissions. Never assign unexpressed player interiority. Changes require explicit evidence about the same person and state; silence, repetition and contradictory feelings do not prove a transition. Quarantine ambiguous identity, permanence or scope. Never promote a belief to objective fact.';
