// Estimates of disjoint transformations in the assembled prompt.
// Covered rows are absent from allocated recap/regex totals. Unknown archive
// savings must never be presented as zero or silently added as a known value.
export function contextSavings(s){
 if(!s)return null;
 const a=s.allocated;
 if(!Number.isFinite(a?.recap)||!Number.isFinite(a?.regex))return null;
 if(s.archive&&!Number.isFinite(s.archive.estimated))return null;
 return a.recap+a.regex+(s.archive?.estimated??0);
}

// Compact totals use the same disjoint layers as Spectrum. Old snapshots may
// predate World Pulse; an absent optional layer is zero, not a second estimate.
export function contextLayerTotals(layers){
 if(!layers)return null;
 const required=['archive','verified','summary','recall','history','other'];
 if(required.some(k=>!Number.isFinite(layers[k])))return null;
 const optional=['worldPulse','fallback','draft'];
 if(optional.some(k=>layers[k]!==undefined&&!Number.isFinite(layers[k])))return null;
 return {instructions:layers.other,history:layers.history+(layers.fallback??0),memory:layers.archive+layers.verified+layers.summary+layers.recall+(layers.worldPulse??0),draft:layers.draft??0};
}

// Only the latest narrative request, not an auxiliary job or an earlier hit.
export function latestNarrativeCache(rows){
 const row=rows?.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));
 const n=row?.usage?.cached_tokens;
 return Number.isSafeInteger(n)&&n>0?{tokens:n,model:row.model,startedAt:row.startedAt}:null;
}
