// Compilation-local elastic ceiling. The existing configured budget remains
// the hard maximum. Runtime hints never contain story text or alter archives.
const BASE=16000,STEP=2000,HEADROOM=2000,MIN_CHANGE=4000;
export function normalizeElasticState(value){
 if(value?.version!==1||!Number.isSafeInteger(value.configured)||value.configured<256||value.configured>200000||!Number.isSafeInteger(value.ceiling)||value.ceiling<0||value.ceiling>value.configured||!Number.isSafeInteger(value.effective)||value.effective<0||value.effective>value.ceiling||!Number.isSafeInteger(value.quietTurns)||value.quietTurns<0||value.quietTurns>2)return null;
 return {version:1,configured:value.configured,ceiling:value.ceiling,effective:value.effective,quietTurns:value.quietTurns};
}
export function planElasticMemory(memory,contextTarget,previous=null){
 const a=memory.budgetAllocation,p=memory.evidence?.composer?.pressure;
 const ceiling=Math.max(0,Math.min(a.configured,a.effective,Math.floor(contextTarget)));
 const base=Math.min(BASE,ceiling),projected=a.balance.projected;
 const pressure={directFacts:p?.directFacts??0,episodeCompanions:p?.episodeCompanions??0,experience:p?.experience??0,recalls:p?.recalls??0,protectedOverflow:p?.protectedOverflow??0,maxShortfall:p?.maxShortfall??0};
 const prior=normalizeElasticState(previous),compatible=prior?.configured===a.configured&&prior.ceiling===ceiling;
 const plan={base,ceiling,projected,pressure,target:ceiling,reason:'ceiling',quietTurns:0};
 if(!Number.isFinite(projected)||!p||memory.blocked)return {...plan,reason:'unverified-demand'};
 if(pressure.directFacts||pressure.episodeCompanions||pressure.experience||pressure.recalls||pressure.protectedOverflow||projected>ceiling)return {...plan,reason:'scene-pressure'};
 const target=Math.min(ceiling,Math.max(base,Math.ceil((projected+HEADROOM)/STEP)*STEP));
 if(ceiling-target<MIN_CHANGE)return {...plan,reason:'headroom'};
 // Expansion is immediate. Contraction from a previously accepted larger
 // hand needs two consecutive quiet successful generations. The initial
 // stateless path keeps its existing conservative trial behaviour.
 const quietTurns=compatible?Math.min(2,prior.quietTurns+1):1;
 if(compatible&&prior.effective>target&&quietTurns<2)return {...plan,target:Math.min(ceiling,prior.effective),reason:'hysteresis-hold',quietTurns};
 return {...plan,target,reason:'quiet-trial',quietTurns};
}
export function elasticStateAfter(plan,configured,effective,status){
 return normalizeElasticState({version:1,configured,ceiling:plan.ceiling,effective,quietTurns:status==='projection-changed'?0:plan.quietTurns});
}
// Counts alone are insufficient for audience, lifecycle or source integrity.
// Compare actual blocks, including exact order, to protect cache stability.
export function equivalentElasticProjection(before,after,target){
 const a=after.budgetAllocation;
 if(after.blocked||!a?.balance||a.effective!==target||a.balance.projected>target)return false;
 const pressure=after.evidence?.composer?.pressure;
 if(!pressure||pressure.directFacts||pressure.episodeCompanions||pressure.experience||pressure.recalls||pressure.protectedOverflow)return false;
 return ['blocks','optional','covered','fallbackIds','summaryText','summaryConfig','protectedRecent','reservePercent'].every(k=>JSON.stringify(before[k])===JSON.stringify(after[k]));
}
