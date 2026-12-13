// Relicarium: a derived view of existing verified Genesis/Anima records.
// Never mint a physical object from an emotional association, infer an identity
// from a label, or turn a historical gift into a current possession.
export const RELICARIUM_RULES=' Core Items: identify consequential, individually distinguishable physical objects, such as a keepsake, significant gift, letter, key, heirloom, unique tool or evidence. Do not inventory routine props. Preserve the object’s origin, giver/recipient, identifying features and consequential transfers, discoveries, damage, loss or destruction as dated Genesis category object when supported by original evidence. For explicit mutable Anima category object use independent stable slots object:<stable-item-key>:ownership, :custody, :location, :condition or :existence, only when that facet is established. Reuse a key only for the same proven object; do not merge similar objects or rename an existing slot. Ownership, custody, location, condition and existence are distinct; a borrowed item is not a gift, a new location is not a transfer of ownership, and an absent object is not proven destroyed. A container and its contents are separate objects. Keep restricted facts and their permissions separate, including a secret location or origin. Memories of a lost object remain historical after loss. Emotional associations belong to their individual owner, not to the physical state or universal meaning of an item. Unknown fate is not evidence of continued possession. Preserve exact original evidence; do not infer an item’s identity or a state from a psychological annotation.';
export const RELICARIUM_AUDIT=' For Core Items, check the exact object identity and independent facet of every object slot. Preserve older legacy slots; a similarly named item is not the same object. Do not certify ownership from custody, custody from location, existence from memory, or present state from an earlier gift. Quarantine ambiguous identity or mismatched facets instead of guessing a transfer. Keep hidden locations, motives and provenance restricted. Do not conflate a character’s association with a physical fact. No extra verdict fields.';
export function protectedObjectHistory(f){
 return f?.kind==='genesis'&&f.category==='object'&&f.scope==='current'&&!f.sourceMode&&!f.sourceBasis;
}
const facets=new Set(['ownership','custody','location','condition','existence']);
export function objectSlot(slot){
 if(typeof slot!=='string'||!slot.startsWith('object:'))return null;
 const parts=slot.split(':');
 if(parts.length!==3||!parts[1].trim()||!facets.has(parts[2]))return null;
 return {key:parts[1],facet:parts[2]};
}
// Diagnostics only. No keys, names, text, audiences or secret facts exposed.
// Do not resolve identities or create duplicate prompt blocks.
export function relicariumProjection(projected,psyche=null){
 const active=(projected.active??[]).filter(f=>f.category==='object');
 const historical=(projected.historical??[]).filter(f=>f.category==='object');
 const state=active.filter(f=>f.kind==='anima');
 const counts={ownership:0,custody:0,location:0,condition:0,existence:0,legacy:0};
 for(const f of state){const parsed=objectSlot(f.slot);counts[parsed?.facet??'legacy']++}
 return {protectedHistory:active.filter(protectedObjectHistory).length,activeStates:state.length,historicalStates:historical.filter(f=>f.kind==='anima').length,unknownStates:(projected.unresolved??[]).filter(f=>f.category==='object').length,closedStates:(projected.closed??[]).filter(f=>f.category==='object').length,conflictingSlots:(projected.conflicts??[]).filter(x=>typeof x==='string'&&x.startsWith('object:')).length,facets:counts,attributedAssociations:psyche?.counts?.residue??0,objectAssociations:psyche?.palimpsest??{declared:0,anchored:0,deferred:0},unresolvedNarrativeQuestions:psyche?.counts?.unresolved??0};
}
