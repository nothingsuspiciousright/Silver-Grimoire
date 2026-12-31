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

// Standalone guidance only. Mixed data blocks (e.g. provisional profiles,
// timeline metadata, verified facts) remain memory, not instruction tokens.
const memoryInstructionSources=new Set(['memory:recap-instruction','memory:profile-instruction','memory:nomina-instruction','memory:echoes-instruction','memory:psyche-instruction','memory:divergence-instruction','memory:narrative-instruction','memory:incidental-loop-instruction','memory:social-loop-instruction','memory:layer-identity-instruction']);
export const isMemoryInstructionSource=source=>memoryInstructionSources.has(source);
export const isMemoryHintSource=source=>source==='memory:profile-hints'||source==='memory:psyche-marker-hints';

// Compact totals use the same disjoint layers as Spectrum. Old snapshots may
// predate World Pulse; an absent optional layer is zero, not a second estimate.
export function contextLayerTotals(layers,budget){
 if(!layers)return null;
 const required=['archive','verified','summary','recall','history','other'];
 if(required.some(k=>!Number.isFinite(layers[k])))return null;
 const optional=['worldPulse','psyche','noteChest','fallback','draft'];
 if(optional.some(k=>layers[k]!==undefined&&!Number.isFinite(layers[k])))return null;
 const guidance=budget?.memoryInstructionTokens,hints=budget?.memoryHintTokens??0;
 const split=Number.isFinite(guidance)&&guidance>=0&&Number.isFinite(hints)&&hints>=0&&guidance+hints<=layers.other;
 return {instructions:layers.other-(split?guidance+hints:0),history:layers.history+(layers.fallback??0),memory:layers.archive+layers.verified+layers.summary+layers.recall+(layers.worldPulse??0)+(layers.psyche??0)+(layers.noteChest??0)+(split?hints:0),draft:layers.draft??0,...(split?{memoryInstructions:guidance}:{})};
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

// Inventory is a separate snapshot of persisted archive records, regardless
// of recall selection. Raw volumes remain present when represented by epochs.
export function archiveInventory(state){
 if(!Array.isArray(state?.volumes)||!Array.isArray(state?.epochs))return null;
 const volumes=new Set(state.volumes.map(v=>v?.id).filter(Boolean));
 const epochs=new Map(state.epochs.filter(e=>e?.id).map(e=>[e.id,e]));
 return {volumes:volumes.size,epochs:epochs.size,distilled:[...epochs.values()].filter(e=>!!e.distillation).length};
}
// Keep known storage and request-local assembly independent. Older snapshots
// do not imply a zero inventory just because these metadata are absent.
export function archiveOverviewRows(budget,{blocked=false}={}){
 const rows=[],i=budget?.archiveInventory,valid=n=>Number.isSafeInteger(n)&&n>=0,fmt=n=>n.toLocaleString('ru-RU');
 if(i&&[i.volumes,i.epochs,i.distilled].every(valid)&&i.distilled<=i.epochs){
  rows.push({label:'Тома · сохранено',value:fmt(i.volumes),title:'Исходные утверждённые тома, включая тома внутри эпох.'});
  rows.push({label:'Эпохи · сжато / собрано',value:fmt(i.distilled)+' / '+fmt(i.epochs),title:'Утверждённые сжатия / все собранные эпохи. Неприменённый черновик не считается сжатой эпохой.'});
 }
 if(!blocked){
  const applied=appliedArchiveLabel(budget?.archiveApplied);
  if(applied!==null)rows.push({label:'Архивные блоки в контексте',value:applied,title:'Целые представления эпох и самостоятельных томов, без повторного подсчёта томов внутри эпох и извлечённых карточек.'});
  const hand=budget?.memoryHand;
  const chest=budget?.noteChest;
  if(chest&&[chest.selected,chest.parsed,chest.tokens].every(valid))rows.push({label:'Шкатулка · выбрано / записей',value:fmt(chest.selected)+' / '+fmt(chest.parsed)+' · '+fmt(chest.tokens)+' t',title:'Предварительные аннотации по исходным сообщениям, не утверждённые факты.'});
  if(chest&&valid(chest.retained)&&valid(chest.retentionDeferred)&&chest.retained+chest.retentionDeferred>0)rows.push({label:'Шкатулка · до первого тома',value:fmt(chest.retained)+' / '+fmt(chest.retained+chest.retentionDeferred),title:'Временно сохранённые устойчивые наблюдения о персонажах; при нехватке бюджета остаются в источнике. Не являются утверждёнными фактами.'});
  if(memoryHandLabel(hand))rows.push({label:'Карточки · вошло / доступно',value:fmt(hand.archiveSelected)+' / '+fmt(hand.archiveCandidates),title:'Отобранные карточки текущей сборки; остальные записи остаются в архиве.'});
 }
 return rows;
}

// Text-only counts are computed from the compiler's actual allocated blocks.
// This is not a provider bill: transport may merge messages and add wrappers.
// Summary is separate only when the budgeted Chronicle hand is active.
export function orbitTokenLayers(tokenization,budget){
 const t=tokenization?.layers;
 if(!t)return null;
 const blocks=tokenization.blocks??[];
 if(!blocks.length)return t;
 const count=predicate=>blocks.filter(b=>b.group==='memory'&&predicate(b.source)&&Number.isFinite(b.tokens)).reduce((n,b)=>n+b.tokens,0);
 const guidance=count(isMemoryInstructionSource);
 const summary=budget?.memoryBudget?count(s=>s==='memory:summary'):0;
 if(guidance+summary>t.memory)return t;
 return {...t,memoryInstructions:guidance,memory:t.memory-guidance-summary,...(budget?.memoryBudget?{summary}:{})};
}
export function memoryHandLabel(hand){
 if(!hand||![hand.archiveSelected,hand.archiveCandidates,hand.protectedSelected,hand.protectedCandidates].every(Number.isSafeInteger))return null;
 if(hand.archiveSelected<0||hand.archiveSelected>hand.archiveCandidates||hand.protectedSelected<0||hand.protectedSelected>hand.protectedCandidates)return null;
 return 'Карточки архива: '+hand.archiveSelected+' / '+hand.archiveCandidates;
}
