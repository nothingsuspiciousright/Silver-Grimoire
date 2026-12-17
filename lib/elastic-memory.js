// Compilation-local elastic ceiling. The existing configured budget remains
// the hard maximum. No persisted state, provider calls or archive mutations.
const BASE=16000,STEP=2000,HEADROOM=2000,MIN_CHANGE=4000;
export function planElasticMemory(memory,contextTarget){
 const a=memory.budgetAllocation,p=memory.evidence?.composer?.pressure;
 const ceiling=Math.max(0,Math.min(a.configured,a.effective,Math.floor(contextTarget)));
 const base=Math.min(BASE,ceiling),projected=a.balance.projected;
 const pressure={directFacts:p?.directFacts??0,recalls:p?.recalls??0,protectedOverflow:p?.protectedOverflow??0,maxShortfall:p?.maxShortfall??0};
 const plan={base,ceiling,projected,pressure,target:ceiling,reason:'ceiling'};
 if(!Number.isFinite(projected)||!p||memory.blocked)return {...plan,reason:'unverified-demand'};
 if(pressure.directFacts||pressure.recalls||pressure.protectedOverflow||projected>ceiling)return {...plan,reason:'scene-pressure'};
 const target=Math.min(ceiling,Math.max(base,Math.ceil((projected+HEADROOM)/STEP)*STEP));
 if(ceiling-target<MIN_CHANGE)return {...plan,reason:'headroom'};
 return {...plan,target,reason:'quiet-trial'};
}
// Counts alone are insufficient for audience, lifecycle or source integrity.
// Compare actual blocks, including exact order, to protect cache stability.
export function equivalentElasticProjection(before,after,target){
 const a=after.budgetAllocation;
 if(after.blocked||!a?.balance||a.effective!==target||a.balance.projected>target)return false;
 const pressure=after.evidence?.composer?.pressure;
 if(!pressure||pressure.directFacts||pressure.recalls||pressure.protectedOverflow)return false;
 return ['blocks','optional','covered','fallbackIds','summaryText','summaryConfig','protectedRecent','reservePercent'].every(k=>JSON.stringify(before[k])===JSON.stringify(after[k]));
}
