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
 const optional=['worldPulse','psyche','fallback','draft'];
 if(optional.some(k=>layers[k]!==undefined&&!Number.isFinite(layers[k])))return null;
 return {instructions:layers.other,history:layers.history+(layers.fallback??0),memory:layers.archive+layers.verified+layers.summary+layers.recall+(layers.worldPulse??0)+(layers.psyche??0),draft:layers.draft??0};
}

// Only the latest narrative request, not an auxiliary job or an earlier hit.
export function latestNarrativeCache(rows){
 const row=rows?.find(r=>['send','reply','regenerate','continue','opening'].includes(r.mode));
 const n=row?.usage?.cached_tokens;
 return Number.isSafeInteger(n)&&n>0?{tokens:n,model:row.model,startedAt:row.startedAt}:null;
}

// Count only whole archive representations actually assembled by Spectrum.
// Recalled excerpts, verified facts and volumes already represented by epochs
// are not additional archive units. No count is invented for older snapshots.
export function appliedArchiveUnits(trace,state){
 const sources=new Set((trace??[]).map(t=>t.source));
 return {epochs:new Set((state?.epochs??[]).filter(e=>sources.has('memory:epoch:'+e.id)).map(e=>e.id)).size,volumes:new Set((state?.volumes??[]).filter(v=>sources.has('memory:'+v.id)).map(v=>v.id)).size};
}
export function appliedArchiveLabel(value){
 const n=value?.epochs,v=value?.volumes;
 if(![n,v].every(x=>Number.isSafeInteger(x)&&x>=0))return null;
 const form=(x,forms)=>x%100>=11&&x%100<=14?forms[2]:x%10===1?forms[0]:x%10>=2&&x%10<=4?forms[1]:forms[2];
 return n.toLocaleString('ru-RU')+' '+form(n,['эпоха','эпохи','эпох'])+' · '+v.toLocaleString('ru-RU')+' '+form(v,['том','тома','томов']);
}

// Text-only tokenizer groups and compiler budget counts serve different
// purposes. Keep static memory guidance in instructions, and a separately
// configured Summary outside the Chronicle hand. Never subtract guessed costs.
export function orbitTokenLayers(tokenization,budget){
 const t=tokenization?.layers;
 if(!t)return null;
 const blocks=tokenization.blocks??[];
 if(!blocks.length||!budget?.memoryBudget)return t;
 const moved=blocks.filter(b=>b.group==='memory'&&['memory:recap-instruction','memory:echoes-instruction','memory:psyche-instruction','memory:divergence-instruction','memory:narrative-instruction','memory:layer-identity-instruction'].includes(b.source)&&Number.isFinite(b.tokens)).reduce((n,b)=>n+b.tokens,0);
 const summary=blocks.filter(b=>b.group==='memory'&&b.source==='memory:summary'&&Number.isFinite(b.tokens)).reduce((n,b)=>n+b.tokens,0);
 return {...t,instructions:t.instructions+moved,memory:t.memory-moved-summary,summary};
}
export function memoryHandLabel(hand){
 if(!hand||![hand.archiveSelected,hand.archiveCandidates,hand.protectedSelected,hand.protectedCandidates].every(Number.isSafeInteger))return null;
 if(hand.archiveSelected<0||hand.archiveSelected>hand.archiveCandidates||hand.protectedSelected<0||hand.protectedSelected>hand.protectedCandidates)return null;
 return 'Карточки архива: '+hand.archiveSelected+' / '+hand.archiveCandidates;
}
