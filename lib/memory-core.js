import {composeSharedMemory} from './shared-memory-compose.js';
import {originalArchiveRecall,originalDenseRows,originalSourceContextAnchors} from './original-archive-recall.js';
import {crossLayerRecall,annotateArchivedSecretDuplicates} from './cross-layer-recall.js';
import {recallHistoricalObjectStates} from './historical-state-recall.js';
import {compactAudienceHistory,reviewedRevealHistory} from './secret-routing.js';
import {sealColdSecrets} from './eternal-deck.js';
import {deepVeilProjection} from './deep-veil.js';
import {foldEpochSecretCopies} from './aegis-cross-layer.js';
import {knowledgeEvidence,awarenessVersion,awarenessSceneScores,historicalAwarenessRecords,prepareAwarenessProjection,renderAwarenessProjection,awarenessDelivery} from './chronos.js';
// Review-first native memory; no provider calls.
import {projectWorldPulse,worldPulseEnabled,archiveObligationCompanion,createWorldPulseReplaySession} from './world-pulse/adapter.mjs';
import {sourceTimeline} from './world-pulse/source-timeline.mjs';
import {temporalAnchor} from './temporal-anchor.js';
import {creativeContinuityMatches,CREATIVE_NARRATIVE_RULE} from './creative-continuity.js';
import {isProfileSlot,profileParts,currentProfileFacts,profileSceneMatches,verifiedProfileEntities,provisionalProfileRecall} from './npc-profiles.js';
import {prevolumeCatalog,selectPrevolumeNotes,prevolumeNoteOffer} from './prevolume-note-chest.js';
import {audienceProjection,AUDIENCE_NARRATIVE_RULES} from './knowledge-projection.js';
import {randomUUID,createHash} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {evidenceAction, evidenceProjection, evidenceEnabled} from './evidence-core.js';
import {duplicateArchiveFacts} from './narrative-distillation.js';
import {removeVolumeEvidence,clearOrphanVolumeEvidence} from './volume-evidence.js';
import {astralFactIndex} from './astral-fact-index.js';
import {astralSession} from './astral-index.js';
import {memoryGraph,planGraphRecall,renderReviewedLink,focusedChainAdmission} from './memory-graph.js';
import {composerMnemonicScores} from './mnemonic-constellations.js';
import {contextualResonance} from './contextual-resonance.js';
import {episodeConstellations,constellationForeground} from './episode-constellations.js';
import {denseHit} from './semantic-resonance.js';
import {sceneRankHistory,animaPriorityPool,prioritizeAnima,relevanceSnapshot,temporalAnticipation,episodeCompanions,experienceContinuity} from './astral-relevance.js';
import {eternalCore,ledgerSnapshot,persistLedgerIndex,balanceLivingMemory,placeSceneRecall,livingFoundation,focusFoundation,homeostaticRecords,compactLifecycle,unknownLifecycleLine,unknownLifecycleGuidance,scheduledUnknown,compactVeilRecords} from './eternal-memory.js';
import {stableAction,archiveProjection,activeLinks,defaultStable,volumeSignature,epochSnapshot,epochSourceValid,continuityRank,foregroundArchiveRank,verifiedDenseText} from './stable-memory.js';
import {searchNavigator,verifiedNavigatorFacts} from './semantic-navigator.js';
import {evidenceRefsValid,evidenceRowMap,verifyEvidenceBundle,reconcileHistoricalSupport,animaLifecycleEligible,selectedEvidenceRow,narrowEchoReplyPermissions} from './evidence-sources.js';
import {importNomina,nominaProjection,validatedNominaAliases,validStoredNominaProjection,timelineNominaEntities} from './nomina.js';
import {speechContext} from './chronicle-observations.js';
import {collectVolumePsyche,verifiedVolumePsyche,createPsycheScanSession} from './psyche-ledger.js';
import {psycheHistory,selectPsyche} from './psyche-history.js';
import {psycheSemanticPool,psycheVolumeCandidates} from './psyche-semantic.js';
import {relicariumProjection,relicariumCatalog,protectedObjectHistory} from './relicarium.js';
import {recentRelicariumTrails} from './relicarium-trails.js';
import {echoCatalog,echoText,echoResonanceScores,recallEchoWriting,echoWritingArchive,verifiedEchoLanguage} from './echoes.js';
import {divergenceCatalog} from './divergence.js';
import {psychePreferences} from './psyche-settings.js';
import {linkPalimpsest} from './palimpsest.js';
import {linkLacuna,projectLacunaQuestions,collectLacunaQuestions,backfillLacunaQuestions} from './lacuna.js';
import {linkMetamorphosis} from './metamorphosis.js';
import {psycheTemporalSegments,psycheMarkerHints,potentialNamedTransition,namedTemporalSegments} from './psyche-marker-hints.js';
import {recapEnvelope} from './recap-envelope.js';
import {recapSource} from './recap-source.js';
export {recapSource,AUDIENCE_NARRATIVE_RULES};
export {recapEnvelope};
// Positive literary guidance, not an additional evidence layer or retrieval rule.
export const LIVING_NARRATIVE_DOCTRINE='LIVING NARRATIVE: Memory is lived experience, not a checklist. A genre is a palette, not a per-turn quota. Keep completed incidental actions and physical adjustments resolved until a new established cause changes them; do not reset a situation merely to reproduce the same reaction. Let each NPC’s own established experiences and knowledge naturally inform perception, initiative, humor, habits, judgments and choices without waiting for a reminder. Show continuity through action, subtext or subtle allusion; no compulsory callback. Unresolved threads and persistent intentions are background, not scene requirements. Do not cut away just to repeat unchanged motives, threats, suspicions or plans; return when relevant, without forcing developments. Established adult relationship preferences and boundaries inform character-consistent choices, but never prescribe a repeated scene, imply present consent, or freeze a character against evidenced development. Build on demonstrated growth in confidence, trust and communication rather than resetting a character to early shyness or inexperience. Vary circumstances and responses naturally without resetting established temperament. NPC INITIATIVE: Let NPCs initiate conversations, proposals and shared activities from their own established interests, values and curiosity, rather than simply reacting to player requests. Allow new interests or reconsidered preferences to emerge through played experience and growing trust, without automatic escalation or forced novelty. A proposal leaves the player free to accept, decline or redirect; remember only what actually happens or is explicitly established. Preserve familiar habits when natural, including the pair’s established private language and rituals. Let each character use only what they actually know about the other; distinguish their guesses from confirmed preferences. RELATIONSHIP DIRECTION: A calling B a sister, friend, rival or lover establishes neither B’s reciprocal viewpoint nor actual kinship/status. Let a new NPC viewpoint develop naturally as an attributed current perception, not an unqualified narrator label or established shared history. Unfulfilled wishes and proposals may be remembered when relevant, never treated as completed events, obligations or consent. Let situational moods affect choices without overwriting enduring temperament. Honor individual knowledge, player agency, temporal scope and later development. Build on demonstrated skills and prior training; distinguish practice from mastery. NARRATIVE PROGRESSION: When returning to an established activity, use its completed stages and unresolved challenges as the starting point. Advance the actual task, understanding, constraints or consequences, not merely the props or wording of an earlier scene. Review, routine, setbacks and deliberate repetition remain natural when justified by the situation; make their purpose apparent rather than treating established experiences or possessions as new. Past possession does not prove current possession or exclude another instance. Do not invent prior milestones, force advancement, assume success or choose the player character’s actions. Honor the established story calendar, scheduled events and existing commitments, including source-supported changes or cancellations. Never invent past events, assign unexpressed player interiority or predetermine event outcomes or character decisions.'+CREATIVE_NARRATIVE_RULE;
// Distinct literary roles; no new record type, priority override or permission.
export const LIVING_LAYER_IDENTITY='[LAYER IDENTITY · visible labels] GENESIS = reviewed history; CHRONICLE / ARCHIVED CARD / DEEP ARCHIVE = historical narrator synthesis; ANIMA = last-reviewed mutable state; CHRONOS / CHRONOS HISTORICAL = individual awareness, not world truth; PSYCHE = attributed inner experience; ECHO = Echoes, exact words, not their truth; GENESIS · object / ANIMA · object = Relicarium, object history/state, distinct from associations; GENESIS · divergence = Divergence, played consequences; ASTRAL RESONANCE = retrieval connections, not causation; SOLA ANIMA | CURRENT WORLD STATE = World Pulse, provisional annotations; its day/time/due/reminder = Aeterna, story timing. Historical context is not present state; narrator access is not character access; relevance is not proof. [/LAYER IDENTITY]';
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const uid=()=>randomUUID().replaceAll('-','');
const str=(v,max=200000)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail('Некорректный текст памяти');return v.trim()};
const integer=(v,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)fail('Некорректный диапазон памяти');return v};
// Request-local proof, never persisted or serialized in diagnostics.
const psychePressureProof=Symbol('psyche-pressure-proof');
const defaultTokenCost=s=>Math.ceil(Buffer.byteLength(s,'utf8')/3)+6;
const eligible=r=>selectedEvidenceRow(r)&&!r.is_system&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true;
const key=r=>r?._memoryRef;
const equal=(a,b)=>!!a&&!!b&&a.id===b.id&&a.hash===b.hash;
export const defaultSummarySettings=()=>({position:'before-history',template:'[Summary: {{summary}}]',role:'system',depth:2,scan:false,budget:32000});
export function summarySettings(value={}){
 const d=defaultSummarySettings();if(!value||typeof value!=='object')return d;
 return {position:['none','before-main','after-main','before-history','depth'].includes(value.position)?value.position:d.position,template:typeof value.template==='string'&&value.template.length<=16000?value.template:d.template,role:['system','user','assistant'].includes(value.role)?value.role:d.role,depth:Number.isInteger(value.depth)&&value.depth>=0&&value.depth<=1000?value.depth:d.depth,scan:value.scan===true,budget:Number.isInteger(value.budget)&&value.budget>=256&&value.budget<=200000?value.budget:d.budget};
}
export function prefixDigest(refs,end){return createHash('sha256').update(JSON.stringify(refs.slice(0,end).map(r=>[r?.id,r?.hash]))).digest('hex')}
export function validSummaryCoverage(c,refs){return !!c&&Number.isInteger(c.end)&&c.end>=0&&c.end<=refs.length&&c.signature===prefixDigest(refs,c.end)}
export const defaultChronicleConfig=()=>({autoPrepare:false,recapsPerVolume:20,autoEpoch:false,volumesPerEpoch:5,reservePercent:0});
export const emptyMemory=()=>({schema:1,mode:'off',memoryPaused:false,temporalTravelEnabled:false,sharedAllocatorEnabled:false,prevolumeNotesEnabled:false,shadowRecallKeysEnabled:false,recent:14,budget:16000,chronicleConfig:defaultChronicleConfig(),chronicleStatus:null,chronicleHold:false,volumes:[],epochs:[],draft:null,bookDraft:null,book:null,bookVersions:[],summaryEnabled:false,summaryConfig:defaultSummarySettings(),summaryDraft:null,summary:null,summaryVersions:[],facts:[],candidates:[],entities:[],evidenceConfig:null,evidenceReport:null,evidenceChecks:[],questions:[],evidenceQuarantine:[],evidenceAuditLog:[],stableConfig:defaultStable(),capsules:[],memoryLinks:[]});
export function isMemoryPaused(v){
 return v?.memoryPaused===true||typeof v?.memoryPaused!=='boolean'&&v?.mode==='off'&&v.evidencePausedForSummary!==true&&!!(v.volumes?.length||v.draft||v.epochs?.length);
}
export function memoryState(v){return v?.schema===1?{...emptyMemory(),...structuredClone(v),memoryPaused:isMemoryPaused(v),temporalTravelEnabled:v.temporalTravelEnabled===true,sharedAllocatorEnabled:v.sharedAllocatorEnabled===true,prevolumeNotesEnabled:v.prevolumeNotesEnabled===true,shadowRecallKeysEnabled:v.shadowRecallKeysEnabled===true}:emptyMemory()}
export function memoryRowKind(row){
 if(!eligible(row)||typeof row.mes!=='string'||!row.mes.trim())return 'skip';
 if(row.is_user)return 'user';
 return recapSource(row).fallback?'fallback':'recap';
}
function chronicleConfig(v){
 const d=defaultChronicleConfig(),n=(k,min,max)=>Number.isInteger(v?.[k])&&v[k]>=min&&v[k]<=max?v[k]:d[k];
 return {autoPrepare:v?.autoPrepare===true,recapsPerVolume:n('recapsPerVolume',1,200),autoEpoch:v?.autoEpoch===true,volumesPerEpoch:n('volumesPerEpoch',2,100),reservePercent:n('reservePercent',0,90)};
}
export function currentDraftSource(d,refs,recent){if(!d?.source?.length)return false;const at=refs.findIndex(r=>equal(r,d.source[0]));return at>=0&&at+d.source.length<=refs.length-recent&&d.source.every((r,i)=>equal(r,refs[at+i]))}
export function draftStatus(s,refs){if(!s.draft)return null;return {state:currentDraftSource(s.draft,refs,s.recent)?'draft':'stale-draft',target:chronicleConfig(s.chronicleConfig).recapsPerVolume,from:s.draft.from,to:s.draft.to}}
function sourcePositions(s,refs){
 const pos=new Map(refs.map((r,i)=>[r.id,i])),end=Math.max(0,refs.length-s.recent),covered=new Set(),valid=[],stale=[];
 for(const v of s.volumes){
  const at=pos.get(v.source?.[0]?.id);
  if(at===undefined||!v.source?.length||at+v.source.length>end||v.source.some((r,i)=>!equal(r,refs[at+i])||covered.has(at+i))){stale.push(v.id);continue}
  for(let i=at;i<at+v.source.length;i++)covered.add(i);
  valid.push({v,at,end:at+v.source.length});
 }
 valid.sort((a,b)=>a.at-b.at);return {end,covered,valid,stale};
}
export async function planChronicle(old,refs,read){
 const s=memoryState(old),cfg=chronicleConfig(s.chronicleConfig),target=cfg.recapsPerVolume;
 if(s.mode!=='chronicle')return {state:'off',target};
 if(s.draft)return draftStatus(s,refs);
 const {end,covered,stale}=sourcePositions(s,refs);
 if(stale.length)return {state:'stale',target,stale:stale.length};
 let from=-1,count=0,recaps=0,fallbacks=0,users=0,scanned=0;
 const ready=(to,partial=false)=>({state:'ready',from:from+1,to,count,recaps,fallbacks,users,target,partial});
 for(let i=0;i<end;i++){
  const ref=refs[i];
  const kind=covered.has(i)?'skip':['user','recap','fallback','skip'].includes(ref.memoryKind)?ref.memoryKind:memoryRowKind(await read(ref));
  if(kind==='skip'){
   if(count>0)return ready(i,true);
   from=-1;users=0;continue;
  }
  if(from<0)from=i;
  if(++scanned>4000||i-from>=2000)return {state:'limit',target,count};
  if(kind==='user')users++;else{count++;if(kind==='recap')recaps++;else fallbacks++}
  if(count>=target)return ready(i+1);
 }
 return {state:'waiting',target,count,recaps,fallbacks,users,protected:s.recent};
}
function groupChronicleEpochs(s,refs){
 const cfg=chronicleConfig(s.chronicleConfig);if(!cfg.autoEpoch)return;
 const {valid,stale}=sourcePositions(s,refs);if(stale.length)return;
 const assigned=new Set(s.epochs.flatMap(e=>e.volumes));let batch=[];
 for(const item of valid){
  if(assigned.has(item.v.id)){batch=[];continue}
  if(batch.length&&batch.at(-1).end!==item.at)batch=[];
  batch.push(item);
  if(batch.length===cfg.volumesPerEpoch){
   // Epoch count is stored in segmented memory; source range remains bounded.
   const e={id:uid(),title:'Эпоха '+(s.epochs.length+1),volumes:batch.map(x=>x.v.id),automatic:true,partitionVersion:2};
   s.epochs.push(e);
   if(epochSourceValid(epochSnapshot(s,e.id),refs,s.recent))batch=[];
   else{s.epochs.pop();batch.shift()}
  }
 }
}
export function needsVolumeResize(s){
 const d=s.draft;
 return s.mode==='chronicle'&&!s.chronicleHold&&!!d?.automatic&&!d.edited&&!d.generationJob&&
  d.target!==undefined&&d.target!==chronicleConfig(s.chronicleConfig).recapsPerVolume;
}
// A bounded, local operation only. Any failure leaves the RP save and active memory intact.
export async function tickChronicle(old,refs,read,{force=false,frozen=false}={}){
 const s=memoryState(old),cfg=chronicleConfig(s.chronicleConfig);
 const resize=needsVolumeResize(s)&&!frozen&&currentDraftSource(s.draft,refs,s.recent);
 if(s.mode!=='chronicle'||!force&&!cfg.autoPrepare&&!resize)return s;
 if(s.chronicleHold&&!force){s.chronicleStatus={state:'paused',target:cfg.recapsPerVolume};return s}
 if(force)s.chronicleHold=false;
 try{
  let base=s;
  if(resize){
   // Older clients did not mark hand edits. Compare with the original source
   // before replacing any such draft. A stale or interrupted job stays frozen.
   const d=s.draft;
   if(d.edited===undefined){
    const original=await memoryAction({...s,draft:null},{type:'volume-draft',from:d.from,to:d.to},refs,read);
    if(original.draft.text!==d.text){d.edited=true;s.chronicleStatus=draftStatus(s,refs);return s}
   }
   base={...s,draft:null};
  }
  const p=await planChronicle(base,refs,read);s.chronicleStatus=p;
  if(resize&&p.state==='waiting')return {...base,chronicleStatus:p};
  if(p.state!=='ready')return s;
  
  const next=await memoryAction(base,{type:'volume-draft',from:p.from,to:p.to,title:'Том '+(s.volumes.length+1)},refs,read);
  next.draft.automatic=true;next.draft.target=cfg.recapsPerVolume;next.draft.edited=false;next.chronicleStatus={...p,state:'draft'};
  
  return next;
 }catch(e){s.chronicleStatus={state:'error',target:cfg.recapsPerVolume,message:String(e.message||e).slice(0,300)};return s}
}
export async function memoryAction(old,a,refs,read,{legacyImport=false}={}){
 const s=backfillLacunaQuestions(memoryState(old),refs);if(!a||typeof a!=='object'||typeof a.type!=='string')fail('Некорректная операция памяти');
 async function range(from,to){
  from=integer(from,1,refs.length);to=integer(to,from,refs.length);
  if(to-from+1>2000)fail('До 2000 сообщений на один источник');
  if(to>refs.length-s.recent)fail('Последние сообщения защищены');
  const source=refs.slice(from-1,to).map(({id,hash})=>({id,hash}));
  const rows=[];let size=0;for(let i=from-1;i<to;i++){const row=await read(refs[i]);size+=row.mes.length;if(size>8_000_000)fail('Слишком большой источник',413);rows.push(row)}
  if(rows.some(r=>!eligible(r)))fail('Диапазон содержит исключённые сообщения; выбери другой');
  return {source,rows,from,to};
 }
 function valid(source){return currentDraftSource({source},refs,s.recent)}
 function ensureDraft(d){if(!d||!valid(d.source))fail('Источник изменился или вошёл в защищённый хвост',409)}
 if(a.type==='settings'){if(!['off','chronicle','palimpest'].includes(a.mode))fail('Неизвестный режим');s.mode=a.mode;if(a.mode!=='off')s.memoryPaused=false;s.recent=integer(a.recent,1,1000);s.budget=integer(a.budget,256,200000);s.chronicleStatus=null}
 else if(a.type==='temporal-travel'){if(typeof a.enabled!=='boolean')fail('Некорректный переключатель путешествий во времени');s.temporalTravelEnabled=a.enabled}
 else if(a.type==='shared-allocator'){if(typeof a.enabled!=='boolean')fail('Некорректный переключатель общего отбора');s.sharedAllocatorEnabled=a.enabled}
 else if(a.type==='shadow-recall-keys'){if(typeof a.enabled!=='boolean')fail('Некорректный переключатель теневых ключей');s.shadowRecallKeysEnabled=a.enabled}
 else if(a.type==='prevolume-notes'){if(typeof a.enabled!=='boolean')fail('Некорректный переключатель шкатулки');s.prevolumeNotesEnabled=a.enabled}
 else if(a.type==='chronicle-enable'){s.mode=a.enabled===true?'chronicle':'off';s.memoryPaused=a.enabled!==true;if(a.enabled===true)s.evidencePausedForSummary=false;s.chronicleStatus=null}
 else if(a.type==='chronicle-dashboard'){
  const toggled=await memoryAction(s,{type:'chronicle-enable',enabled:a.enabled},refs,read);
  const next=await memoryAction(toggled,{type:'settings',mode:toggled.mode,recent:a.recent,budget:a.budget},refs,read);
  return memoryAction(next,{...a,type:'chronicle-config'},refs,read);
 }
 else if(a.type==='chronicle-config'){if(s.draft?.automatic&&!s.draft.target)s.draft.target=chronicleConfig(s.chronicleConfig).recapsPerVolume;s.chronicleConfig={autoPrepare:a.autoPrepare===true,recapsPerVolume:integer(a.recapsPerVolume,1,200),autoEpoch:a.autoEpoch===true,volumesPerEpoch:integer(a.volumesPerEpoch,2,100),reservePercent:integer(a.reservePercent,0,90)};s.chronicleHold=false;s.chronicleStatus=null;groupChronicleEpochs(s,refs)}
 else if(a.type==='chronicle-prepare'){if(s.mode!=='chronicle')fail('Сначала включи Chronicle');return tickChronicle(s,refs,read,{force:true})}
 else if(a.type==='volume-discard'){if(!s.draft||s.draft.id!==a.id)fail('Черновик изменился',409);s.draft=null;s.chronicleHold=true;s.chronicleStatus={state:'paused',target:chronicleConfig(s.chronicleConfig).recapsPerVolume}}
 else if(a.type==='summary-toggle'){s.summaryEnabled=a.enabled===true}
 else if(a.type==='summary-config'){s.summaryEnabled=a.enabled===true;s.summaryConfig=summarySettings(a.config)}
 else if(a.type==='summary-only'){s.mode='off';s.memoryPaused=false;s.summaryEnabled=true;s.evidencePausedForSummary=true;s.evidenceConfig={genesis:false,anima:false};s.stableConfig={...s.stableConfig,enabled:false}}
 else if(a.type==='summary-current-edit'){
  const text=str(a.text);if(s.summary)s.summaryVersions=[s.summary,...s.summaryVersions].slice(0,20);
  s.summary={id:uid(),title:'Memory Book',text,source:[],from:0,to:0,manual:true,coverage:null,approvedAt:new Date().toISOString()};
 }else if(a.type==='summary-backup'){
  if(!s.summary)fail('Нет активной книги');s.summaryVersions=[{...s.summary,id:uid(),backupOf:s.summary.id,approvedAt:new Date().toISOString()},...s.summaryVersions].slice(0,20);
 }else if(a.type==='summary-job-apply'){
  const coverage=a.coverage;if(!validSummaryCoverage(coverage,refs))fail('Источник книги изменился; обнови Summary',409);
  if((s.summary?.id??null)!==(a.baseId??null))fail('Активная книга изменилась',409);
  if(s.summary)s.summaryVersions=[s.summary,...s.summaryVersions].slice(0,20);
  s.summary={id:uid(),title:'Memory Book',text:str(a.text),source:[],from:1,to:coverage.end,coverage:{end:coverage.end,signature:coverage.signature,reviewed:coverage.reviewed===true},approvedAt:new Date().toISOString(),jobId:a.jobId};s.summaryDraft=null;s.summaryEnabled=true;
 }
 else if(a.type==='summary-draft'||a.type==='volume-draft'||a.type==='book-draft'){
  if(a.type==='volume-draft'&&s.draft)fail('Сначала примени или закрой текущий черновик',409);
  const r=await range(a.from,a.to);const parts=r.rows.map(recapSource);
  const text=parts.map((p,i)=>'#'+(r.from+i)+' · '+(r.rows[i].is_user?'USER':'ASSISTANT')+'\n'+p.text).join('\n\n');
  const d={id:uid(),title:str(a.title||('Том '+(s.volumes.length+1)),200),source:r.source,from:r.from,to:r.to,text:a.type!=='volume-draft'&&typeof a.text==='string'&&a.text.trim()?str(a.text):str(text),fallbacks:parts.filter(p=>p.fallback).length,createdAt:new Date().toISOString()};
  if(a.type==='volume-draft'){s.draft=d;s.chronicleStatus={state:'draft',from:d.from,to:d.to,target:chronicleConfig(s.chronicleConfig).recapsPerVolume}}else if(a.type==='summary-draft')s.summaryDraft=d;else s.bookDraft=d;
 }else if(a.type==='draft-edit'||a.type==='book-edit'||a.type==='summary-edit'){
  const d=a.type==='draft-edit'?s.draft:a.type==='summary-edit'?s.summaryDraft:s.bookDraft;if(!d||d.id!==a.id)fail('Черновик изменился',409);d.text=str(a.text);if(a.type==='draft-edit')d.edited=true;
 }else if(a.type==='volume-generated-apply'){
  if(!['stop','STOP','end_turn','stop_sequence','done'].includes(a.finish))fail('Incomplete Chronicle generation',409);
  const next=await memoryAction(s,{...a,type:'volume-generated-edit'},refs,read);
  return memoryAction(next,{type:'volume-apply',id:a.id},refs,read);
 }else if(a.type==='stable-epoch-generated-apply'){
  if(epochSnapshot(s,a.epoch)?.protectedCount)fail('Protected epoch requires explicit review',409);
  if(!['stop','STOP','end_turn','stop_sequence','done'].includes(a.finish))fail('Incomplete epoch generation',409);
  const next=await memoryAction(s,{...a,type:'stable-epoch-draft'},refs,read);
  return memoryAction(next,{...a,type:'stable-epoch-approve',reviewed:true},refs,read);
 }else if(a.type==='volume-generated-edit'){
  const d=s.draft;ensureDraft(d);if(d.id!==a.id)fail('Черновик изменился',409);const at=refs.findIndex(r=>equal(r,d.source[0]));
  if((a.sourceFrom??d.from)!==at+1)fail('Нумерация источников изменилась. Сожми том заново.',409);
  d.from=at+1;d.to=at+d.source.length;
  if(a.evidenceWarning)d.evidenceWarning=str(a.evidenceWarning,300);else delete d.evidenceWarning;
  d.text=str(a.text);d.generationJob=str(a.jobId,100);d.finish=typeof a.finish==='string'?a.finish.slice(0,80):'unknown';
  if(a.bundledEvidence&&['stop','STOP','end_turn','stop_sequence','done'].includes(d.finish))d.bundledEvidence=a.bundledEvidence;else delete d.bundledEvidence;
 }else if(a.type==='volume-apply'){
  const d=s.draft;ensureDraft(d);if(d.id!==a.id)fail('Черновик изменился',409);
  const ids=new Set(d.source.map(r=>r.id));if(s.volumes.some(v=>v.source.some(r=>ids.has(r.id))))fail('Пересечение томов: сначала отключи старый том');
  const {bundledEvidence,psyche:discardedPsyche,...volume}=d;
  // The draft deliberately stores identity-only references. Object storage reads
  // require the complete current reference (including bytes for checksum validation).
  // ensureDraft above has already verified this contiguous source range.
  const sourceAt=refs.findIndex(ref=>equal(ref,d.source[0]));
  if(sourceAt+1!==d.from||sourceAt+d.source.length!==d.to)fail('Нумерация источников изменилась. Сожми том заново.',409);
  const psyche=await collectVolumePsyche(refs.slice(sourceAt,sourceAt+d.source.length),read,recapEnvelope);
  s.volumes.push({...volume,...(psyche?{psyche}:{}),approvedAt:new Date().toISOString()});if(psyche)collectLacunaQuestions(s,psyche.records,refs,d.id);s.draft=null;s.chronicleStatus=null;s.chronicleHold=false;groupChronicleEpochs(s,refs);
  if(bundledEvidence&&Array.isArray(bundledEvidence.items)&&bundledEvidence.items.length<=40&&Array.isArray(bundledEvidence.questions)&&bundledEvidence.questions.length<=10){
   const working=structuredClone(s),enabled=evidenceEnabled(s),requested=bundledEvidence.kind;
   const genesis=enabled.genesis&&(requested==='both'||requested==='genesis'),anima=enabled.anima&&(requested==='both'||requested==='anima');
   // A draft can outlive a settings change. Certify only layers actually
   // retained at apply time, not the original request's wider coverage.
   if(!genesis&&!anima)return s;
   const kind=genesis&&anima?'both':genesis?'genesis':'anima';
   const items=bundledEvidence.items.filter(x=>x?.kind==='genesis'&&genesis||x?.kind==='anima'&&anima||x?.kind==='unclassified');
   if((enabled.genesis||enabled.anima)&&Array.isArray(bundledEvidence.names)&&bundledEvidence.names.length<=40)for(const n of bundledEvidence.names)if(n&&typeof n==='object')items.push({kind:'entity',nomina:true,message:n.message,en:n.en,ru:n.ru,quote:n.quote,ruQuote:n.ruQuote,variants:n.variants,category:'other',scope:'current',hidden:false,knows:[]});
   try{
    await evidenceAction(working,{type:'evidence-batch',origin:'model',bundled:true,volumeId:d.id,kind,from:d.from,to:d.to,items,questions:bundledEvidence.questions,questionUpdates:bundledEvidence.questionUpdates},refs,read);
    const report=working.evidenceReport;
    // All malformed quotations means extraction failed, not complete coverage.
    if(!items.length||report.results.some(x=>x.status==='candidate')||report.results.length===items.length&&report.results.every(x=>x.status==='ignored')){
     working.volumes.at(-1).bundledEvidenceCount=report.results.filter(x=>x.status==='candidate').length;return working
    }
    // Preserve failed extraction diagnostics without marking its coverage complete.
    working.volumes.at(-1).evidenceWarning='Bundled candidates could not be saved; separate extraction remains available';return working;
   }catch{s.volumes.at(-1).evidenceWarning='Bundled evidence not applied; Chronicle preserved'}
  }
 }else if(a.type==='volume-remove'){
  const volume=s.volumes.find(v=>v.id===a.id);if(!volume)fail('Том не найден');removeVolumeEvidence(s,volume,refs,{resetApproved:a.resetEvidence!==false,includeCoveredOrphans:a.resetEvidence!==false});s.volumes=s.volumes.filter(v=>v.id!==a.id);s.capsules=s.capsules.filter(c=>c.volume!==a.id);s.epochs=s.epochs.map(e=>{if(!e.volumes.includes(a.id))return e;const next={...e,volumes:e.volumes.filter(id=>id!==a.id)};delete next.distillation;delete next.distillationDraft;return next}).filter(e=>e.volumes.length>=2||e.volumes.length===1&&(e.legacyGrouping===true||!e.automatic&&s.epochs.find(old=>old.id===e.id)?.volumes.length===1));
 }else if(a.type==='volume-evidence-reset'){
  const volume=s.volumes.find(v=>v.id===a.id);if(!volume)fail('Том не найден');
  const start=refs.findIndex(r=>r.id===volume.source?.[0]?.id);
  if(start<0||!volume.source?.length||start+volume.source.length>refs.length-s.recent||!volume.source.every((r,i)=>r.id===refs[start+i]?.id&&r.hash===refs[start+i]?.hash))fail('Источник тома изменился или находится в защищённой истории',409);
  // Full reset is a separate explicit opt-in; never remove the volume itself.
  removeVolumeEvidence(s,volume,refs,{resetApproved:a.resetApproved===true});
  delete volume.bundledEvidenceCount;delete volume.evidenceWarning;
  // A deliberate reset opens a manual retry, including previously bundled ranges.
  volume.evidenceRetry=true;
 }else if(a.type==='volume-evidence-cleanup'){
  clearOrphanVolumeEvidence(s,refs,{resetApproved:a.resetEvidence===true});
 }else if(a.type==='epoch'){
  const ids=Array.isArray(a.volumes)?[...new Set(a.volumes)]:[];if(ids.length<(legacyImport?1:2)||ids.some(id=>!s.volumes.some(v=>v.id===id)))fail('Выбери не менее двух существующих томов');
   const e={id:uid(),title:str(a.title,200),volumes:ids,...(!legacyImport?{partitionVersion:2}:{}),...(legacyImport&&ids.length===1?{legacyGrouping:true}:{})};s.epochs.push(e);
   if(!(legacyImport&&ids.length===1)&&!epochSourceValid(epochSnapshot(s,e.id),refs,s.recent))fail('Эпоха должна состоять из последовательных непересекающихся томов с актуальными источниками и однозначной разметкой',409);
  }else if(a.type==='epoch-remove'){
   if(!s.epochs.some(e=>e.id===a.id))fail('Эпоха не найдена',404);s.epochs=s.epochs.filter(e=>e.id!==a.id);
 }else if(a.type==='book-apply'){
  const d=s.bookDraft;ensureDraft(d);if(d.id!==a.id)fail('Черновик изменился',409);if(s.book)s.bookVersions=[s.book,...s.bookVersions].slice(0,20);s.book={...d,approvedAt:new Date().toISOString()};s.bookDraft=null;
 }else if(a.type==='book-restore'){
  const v=s.bookVersions.find(v=>v.id===a.id);ensureDraft(v);s.bookVersions=s.bookVersions.filter(x=>x.id!==a.id);if(s.book)s.bookVersions.unshift(s.book);s.book=v;
 }else if(a.type==='summary-apply'){
  const d=s.summaryDraft;ensureDraft(d);if(d.id!==a.id)fail('Черновик изменился',409);if(s.summary)s.summaryVersions=[s.summary,...s.summaryVersions].slice(0,20);s.summary={...d,approvedAt:new Date().toISOString()};s.summaryDraft=null;
 }else if(a.type==='summary-restore'){
  const v=s.summaryVersions.find(v=>v.id===a.id);if(!v)fail('Версия не найдена');if(s.summary)s.summaryVersions=[s.summary,...s.summaryVersions].slice(0,20);s.summary={...v,id:uid(),restoredFrom:v.id,approvedAt:new Date().toISOString()};
 }else if(a.type==='candidate'){
  
  const index=integer(a.message,1,refs.length),ref=refs[index-1],row=await read(ref);const quote=str(a.quote,16000);
  if(!eligible(row)||!row.mes.includes(quote))fail('Точная цитата отсутствует в выбранном сообщении',422);
  if(!['genesis','anima'].includes(a.kind))fail('Неизвестный тип записи');
  const knows=Array.isArray(a.knows)?[...new Set(a.knows.map(x=>str(x,200)))]:[];if(knows.length>50)fail('Слишком много участников');
  s.candidates.push({id:uid(),kind:a.kind,text:str(a.text,16000),quote,source:{id:ref.id,hash:ref.hash},hidden:a.hidden===true,knows,createdAt:new Date().toISOString()});
 }else if(a.type==='approve'||a.type==='reject'){
  const c=s.candidates.find(x=>x.id===a.id);if(!c)fail('Кандидат не найден');
  if(a.type==='approve'){if(c.echoListenerRecovery)fail('ECHO: слушателя должен проверить аудитор',422);if(c.kind==='unclassified')fail('Тип записи должен определить аудитор',422);if(c.kind==='entity'||c.support?.length)fail('Use evidence review for entity or multi-source candidates');if(!evidenceRefsValid(c,refs))fail('Источник кандидата изменился',409);if(s.facts.some(x=>x.kind===c.kind&&x.text===c.text&&equal(x.source,c.source)))fail('Дубликат записи');const document=c.category==='quote'?echoWritingArchive(c,await read(refs.find(r=>equal(r,c.source)))):null;s.facts.push({...c,...(document?{echoDocument:document}:{}),approvedAt:new Date().toISOString()})}
  s.candidates=s.candidates.filter(x=>x.id!==a.id);
 }else if(a.type==='fact-remove'){s.facts=s.facts.filter(x=>x.id!==a.id);s.memoryLinks=(s.memoryLinks??[]).filter(l=>![l.from,l.to,l.evidence].includes(a.id))}
 else if(a.type.startsWith('stable-')){await stableAction(s,a,refs,read);}
 else if(a.type.startsWith('evidence-')){await evidenceAction(s,a,refs,read);}
 else if(a.type==='nomina-import'){importNomina(s,a.text);}
 else if(a.type==='entity'){
  const aliases=v=>Array.isArray(v)?[...new Set(v.map(x=>str(x,200)))].slice(0,40):[];
  s.entities.push({id:uid(),en:str(a.en,200),ru:str(a.ru,200),aliases_en:aliases(a.aliases_en),aliases_ru:aliases(a.aliases_ru)});
 }else fail('Неизвестная операция памяти');
 return s;
}
// Only derived views of the selected history; no facts, permissions or
// archive verdicts are memoized. Budget trials use the same synchronous
// compiler snapshot, while every independent request creates new views.
const sourceSessionKey=Symbol('memory-source-session');
function memorySourceSession(rows){
 const once=build=>{let done=false,value;return ()=>{if(!done){value=build();done=true}return value}};
 const sourceMap=once(()=>evidenceRowMap(rows));
 const timeline=once(()=>sourceTimeline(rows));
 const named=once(()=>rows.some(potentialNamedTransition)?timeline():null);
 const psyche=once(()=>psycheTemporalSegments(rows,{meanwhileSameTimeline:true,transitionRowsUnknown:true}));
 // Without named transitions the two temporal projections are identical.
 const lacuna=once(()=>named()?namedTemporalSegments(rows,named()):psyche());
 return {rows,sourceMap,timeline,named,psyche,lacuna,worldPulseReplay:createWorldPulseReplaySession(rows),psycheScans:createPsycheScanSession(rows,recapEnvelope)};
}
export const memorySourceOptions=rows=>({[sourceSessionKey]:memorySourceSession(rows)});
function sourcesFor(rows,options){const s=options?.[sourceSessionKey];return s&&s.rows===rows?s:memorySourceSession(rows)}
function verifiedArchiveSources(s,rows,result,options={}){
 const {replacementPending=false}=options,sourceSession=sourcesFor(rows,options);
 // Regeneration omits one existing final assistant response only from the compiled
 // prompt. Its replacement occupies the same physical story slot. Do not mistake
 // that temporary omission for deletion or re-admit a missing source row.
 const protectedBoundary=rows.length-Math.max(1,s.recent)+(replacementPending===true?1:0);
 const entries=s.mode==='chronicle'?s.volumes:s.mode==='palimpest'&&s.book?[s.book]:[],covered=new Set(),accepted=[],fallback=new Set();
 const rowIndex=new Map(),duplicateIds=new Set(),volumeIds=new Set();
 for(let i=0;i<rows.length;i++){const id=key(rows[i])?.id;if(typeof id!=='string')continue;if(rowIndex.has(id))duplicateIds.add(id);else rowIndex.set(id,i)}
 if(entries.length&&duplicateIds.size){result.blocked=true;result.notes.push('Duplicate source IDs: archive substitution cannot be verified.')}
 for(const v of entries){
  const source=Array.isArray(v?.source)?v.source:[],start=rowIndex.get(source[0]?.id)??-1,end=start+source.length;
  let reason=null;
  if(!v?.id||volumeIds.has(v.id)){reason='duplicate-volume-id';result.blocked=true}
  else if(!source.length||start<0)reason='missing-source';
  else if(end>protectedBoundary)reason='protected-tail';
  else if(source.some((x,i)=>!rows[start+i]||!equal(key(rows[start+i]),x)||!eligible(rows[start+i])))reason='changed-source';
  else if(source.some(x=>covered.has(x.id)||duplicateIds.has(x.id)))reason='overlapping-source';
  if(v?.id)volumeIds.add(v.id);
  if(reason){
   result.skipped.push(v?.id??'invalid');let surviving=0,missing=0;
   for(const x of source){const at=rowIndex.get(x?.id);if(at!==undefined&&eligible(rows[at])){fallback.add(x.id);surviving++}else missing++}
   result.archiveIssues.push({volume:v?.id??'invalid',reason,surviving,missing});
   continue;
  }
  for(const x of source)covered.add(x.id);accepted.push({v,start,end});
 }
 result.fallbackIds=[...fallback].filter(id=>!covered.has(id));
 accepted.sort((a,b)=>a.start-b.start);
 const validEntity=e=>{if(!e.source)return true;const at=rowIndex.get(e.source.id);return at!==undefined&&!duplicateIds.has(e.source.id)&&equal(key(rows[at]),e.source)&&eligible(rows[at])&&validStoredNominaProjection(rows[at],e)};

 const entitySourceMap=sourceSession.sourceMap();
 // Reuse the selected named-timeline map for alias retrieval, Lacuna and
 // the later projection. No early journal replay for ordinary histories.
 const nameTimeline=sourceSession.named();
 const currentName=e=>!e.source||!nameTimeline?.changes.size||nameTimeline.current[rowIndex.get(e.source.id)]===true;
 return {entries,covered,accepted,rowIndex,duplicateIds,nameTimeline,entities:timelineNominaEntities(s.entities,entitySourceMap,nameTimeline).filter(e=>validEntity(e)&&currentName(e)).map(e=>validatedNominaAliases(e,entitySourceMap,nameTimeline))};
}
// The optional local semantic pass uses exactly the selected, committed
// archived rows that the compiler itself is allowed to substitute.
export function originalArchiveDenseRows(state,rows,{replacementPending=false,sourceContext=false}={}){
 const s=memoryState(state),result={blocked:false,notes:[],skipped:[],archiveIssues:[],fallbackIds:[]};
 if(s.mode!=='chronicle'||s.stableConfig?.living!==true||isMemoryPaused(s))return {rows:[],partial:false,entities:[]};
 const {accepted,entities,nameTimeline}=verifiedArchiveSources(s,rows,result,{replacementPending});
 if(result.blocked)return {rows:[],partial:false,entities:[]};
 const catalog={...originalDenseRows(s,accepted,{rows,current:nameTimeline?.changes.size?nameTimeline.current:null,segments:namedTemporalSegments(rows,nameTimeline)}),entities};
 if(sourceContext)catalog.sourceAnchors=originalSourceContextAnchors(s,catalog,rows);
 return catalog;
}
export function prevolumeNotesCatalog(state,rows,{replacementPending=false,psychePrimary='',linguistic=null}={}){
 const s=memoryState(state),result={blocked:false,notes:[],skipped:[],archiveIssues:[],fallbackIds:[]};
 if(s.mode!=='chronicle'||s.stableConfig?.living!==true||isMemoryPaused(s))return {entries:[],rows:[]};
 const {covered,accepted,entities}=verifiedArchiveSources(s,rows,result,{replacementPending});
 if(result.blocked)return {entries:[],rows:[]};
 const catalog=prevolumeCatalog(rows,{covered:new Set([...covered,...result.fallbackIds]),recent:Math.max(0,s.recent-(replacementPending?1:0)),searchContext:true});
 // Lazy fallback only: reuse the already verified archive ranges, no second
 // archive read or new background index. The note chest runs first.
 const prefs=psychePreferences(s);
 if(psychePrimary&&accepted.length&&prefs.psycheEnabled&&prefs.psycheResonanceEnabled)catalog.psychePool=()=>{
  const selected=psycheVolumeCandidates(accepted,psychePrimary,entities,linguistic);
  if(!selected.accepted.length)return {query:psychePrimary,entries:[],reason:selected.reason};
  const segments=psycheTemporalSegments(rows,{meanwhileSameTimeline:true,transitionRowsUnknown:true}),live=segments.at(-1);
  if(live==null)return {query:psychePrimary,entries:[],reason:'non-live'};
  const verified=verifiedVolumePsyche(selected.accepted,rows,recapEnvelope);
  const history=linkMetamorphosis(psycheHistory(verified.records),{segments});
  return psycheSemanticPool({...history,episodes:history.episodes.filter(e=>segments[e.message-1]===live&&(prefs.psycheMotifsEnabled||e.kind!=='residue'))},psychePrimary,entities,linguistic);
 };
 return catalog;
}
export function originalArchivePool(state,rows,{primary,sceneText,linguistic,replacementPending=false}={}){
 const s=memoryState(state),result={blocked:false,notes:[],skipped:[],archiveIssues:[],fallbackIds:[]};
 if(s.mode!=='chronicle'||s.stableConfig?.living!==true||isMemoryPaused(s))return [];
 const {accepted,entities,nameTimeline}=verifiedArchiveSources(s,rows,result,{replacementPending});
 if(result.blocked)return [];
 return originalArchiveRecall(s,accepted,{rows,primary,sceneText,entities,linguistic,measure:defaultTokenCost,current:nameTimeline?.changes.size?nameTimeline.current:null,segments:namedTemporalSegments(rows,nameTimeline),returnPool:true}).pool??[];
}
export function inspectNavigator(state,rows,query,linguistic=null,scope='all',astral=null,category='all'){
 const s=memoryState(state),result={blocked:false,notes:[],skipped:[],archiveIssues:[],fallbackIds:[]};
 const {accepted,entities}=verifiedArchiveSources(s,rows,result);
 const facts=verifiedNavigatorFacts(s.facts,rows);
 if(result.blocked)return {hits:[],blocked:true,notes:result.notes,archiveIssues:result.archiveIssues};
 const links=activeLinks(s,facts,evidenceRowMap(rows)),index=astralFactIndex(facts,entities,links,astral),ids=category==='all'?null:new Set(Object.hasOwn(index.categories,category)?index.categories[category]:[]);
 return {...searchNavigator({accepted:ids?[]:accepted,facts:ids?facts.filter(f=>ids.has(f.id)):facts,entities,links,epochs:s.epochs??[],query,linguistic,scope,manual:true,limit:40,astral}),factIndex:{reused:index.reused,incremental:index.incremental,categories:Object.fromEntries(Object.entries(index.categories).map(([k,v])=>[k,v.length])),directions:Object.keys(index.directions).length,participants:Object.keys(index.participants).length,links:index.links.length},archiveIssues:result.archiveIssues,blocked:false};
}
// Owner-only catalog: use the same verified source projection as Psyche
// recall, but do not turn attributed observations into independently reviewed
// facts or insert the catalog into normal generation.
export function inspectPsycheCatalog(state,rows){
 const s=memoryState(state),diagnostics={blocked:false,notes:[],skipped:[],archiveIssues:[],fallbackIds:[]};
 const {accepted}=verifiedArchiveSources(s,rows,diagnostics);
 const verified=verifiedVolumePsyche(accepted,rows,recapEnvelope);
 const records=verified.records.map(r=>({id:r.id,kind:r.kind,message:r.message,owner:r.owner??null,subject:r.subject??null,text:r.text,quote:r.quote,readerVisibility:r.readerVisibility??'unspecified',declaredAudience:r.declaredAudience??[],confirmedKnows:[],threadKey:r.threadKey??null,arcKey:r.arcKey??null,itemKey:r.itemKey??null})).sort((a,b)=>b.message-a.message||a.id.localeCompare(b.id));
 return {records,invalidVolumes:verified.invalidVolumes,archiveIssues:diagnostics.archiveIssues};
}
export function projectMemory(state,rows,legacySummary='',query='',linguistic=null,tokens=defaultTokenCost,astral=null,options={}){
 astral=astralSession(astral);
 const sourceSession=sourcesFor(rows,options);options={...options,[sourceSessionKey]:sourceSession};
 const s=memoryState(state),configuredBudget=s.budget,psycheConfig=psychePreferences(s);
 // Counterfactual archive savings are a diagnostic, never part of allocation.
 // The compiler may supply a cheap, consistent measure for BOTH sides while
 // keeping all actual prompt blocks on the selected tokenizer.
 const archiveSavingsMeasure=options.archiveSavingsMeasure??tokens;let archiveSavingsTokens=0;
 // A compilation-local ceiling, never a mutation of saved memory settings.
 // Only Living projection can safely defer reviewed ordinary history.
 if(s.mode==='chronicle'&&s.stableConfig?.living===true&&Number.isFinite(options.contextTarget))s.budget=Math.min(s.budget,Math.max(0,Math.floor(options.contextTarget)));
 const result={mode:s.mode,blocks:[],optional:[],stable:null,covered:[],skipped:[],fallbackIds:[],archiveIssues:[],facts:0,staleFacts:[],estimatedSavings:0,archiveTokens:0,rawTokens:0,notes:[],budget:s.budget,blocked:false,summaryText:'',summaryTokens:0,summaryConfig:summarySettings(s.summaryConfig),reservePercent:s.mode==='chronicle'?chronicleConfig(s.chronicleConfig).reservePercent:0,protectedRecent:Math.max(0,s.recent-(options.replacementPending===true?1:0))};
 if(s.memoryPaused===true){result.mode='off';result.reservePercent=0;result.protectedRecent=0;result.tokens=0;result.optionalBudget=0;result.notes.push('All memory layers paused for this chat. Stored records are retained.');return result}
 const sharedRequested=options.sharedAllocator===true&&s.mode==='chronicle'&&s.stableConfig?.living===true;
 const enabled=evidenceEnabled(s);if(s.mode==='off'&&!s.summaryEnabled&&!enabled.genesis&&!enabled.anima)return result;
 if(s.mode==='off')result.mode=s.summaryEnabled?'summary':'evidence';
 if(legacySummary.trim()&&(s.mode!=='off'||s.summaryEnabled&&s.summary)){result.blocked=true;result.notes.push('Legacy Summary активен. Выбери один источник памяти; старый текст не удалён.');return result}
 const {entries,covered,accepted,entities,rowIndex,duplicateIds,nameTimeline}=verifiedArchiveSources(s,rows,result,options);
 let psycheTimeline=null,spoken=[];
 // A parallel cutaway is in the same timeline; dreams, flashbacks and
 // transition rows still cannot certify a continuing psychological arc.
 const psycheSegments=s.mode==='chronicle'?sourceSession.psyche():[];
 const lacunaSegments=s.mode==='chronicle'?sourceSession.lacuna():[];
 if(s.mode==='chronicle'&&entries.length){
  const psyche=verifiedVolumePsyche(accepted,rows,recapEnvelope,{scanSession:sourceSession.psycheScans});
  spoken=psyche.spoken??[];
  psycheTimeline=linkMetamorphosis(linkLacuna(psycheHistory(psyche.records),projectLacunaQuestions(s.questions,rows.map(r=>r._memoryRef).filter(Boolean),lacunaSegments),{segments:lacunaSegments}),{segments:psycheSegments});
  result.psyche={settings:psycheConfig,attributed:psyche.records.length,types:psycheTimeline.counts,readerVisibility:Object.fromEntries(['revealed','withheld','unspecified'].map(v=>[v,psyche.records.filter(r=>(r.readerVisibility??'unspecified')===v).length])),unlinkedUpdates:psycheTimeline.unlinkedUpdates,lacuna:psycheTimeline.lacuna,metamorphosis:psycheTimeline.metamorphosis,malformed:psyche.warnings.length,invalidVolumes:psyche.invalidVolumes,recoveredVolumes:psyche.recoveredVolumes??[],staleVolumes:entries.filter(v=>!accepted.some(a=>a.v===v)).map(v=>v.id)};
  if(psyche.invalidVolumes.length)result.notes.push('Psyche: stored annotation metadata failed source validation; excluded from psychological records. Original story and Chronicle retained.');
 }
 const primaryCue=typeof options.contextualCues?.[0]==='string'?options.contextualCues[0]:options.contextualCues?.[0]?.text??'';
 const archive=s.mode==='chronicle'?archiveProjection(s,accepted,query,entities,linguistic,rows,tokens,astral,{balance:true,archiveTarget:options.archiveTarget,continuity:options.continuity,primary:primaryCue,sceneText:options.sceneText,npcCue:options.archiveNpcCue,planAllowed:options.archivePlanAllowed,playerName:options.playerName,sourceCurrent:nameTimeline?.changes.size?nameTimeline.current:null,sourceSegments:lacunaSegments,independentOriginal:sharedRequested&&!result.blocked,deckPressure:sharedRequested||options.deckPressure===true}):null;
 let archiveCards=archive?.cards??[];const pressureHand=archive?.diag?.living?.pressureHand===true;
 if(archive){result.blocks.push(...archive.blocks);result.optional=archive.optional;result.stable=archive.diag;}
 else for(const {v} of accepted)result.blocks.push({role:'system',source:'memory:'+v.id,content:'[PALIMPEST · MEMORY BOOK]\n'+v.text+'\n[/PALIMPEST]',firstSourceId:v.source[0].id});
 for(const {start,end} of accepted)for(let i=start;i<end;i++)result.rawTokens+=archiveSavingsMeasure(rows[i].mes);
 const countArchiveBlocks=blocks=>{
  result.archiveTokens=blocks.reduce((n,b)=>n+tokens(b.content),0);
  archiveSavingsTokens=archiveSavingsMeasure===tokens?result.archiveTokens:blocks.reduce((n,b)=>n+archiveSavingsMeasure(b.content),0);
 };
 countArchiveBlocks(result.blocks);
 if(s.summaryEnabled&&s.summary){
  const d=s.summary,source=d.source??[],start=source.length?rows.findIndex(r=>equal(key(r),source[0])):-1;
  const valid=d.manual===true||(d.coverage?validSummaryCoverage(d.coverage,rows.map(key)):start>=0&&start+source.length<=rows.length&&source.every((x,i)=>equal(key(rows[start+i]),x)&&eligible(rows[start+i])));
  if(!valid){result.blocked=true;result.notes.push('Summary: источник изменился. Обнови или отключи Summary.');}
  else {result.summaryText=d.text;result.summaryTokens=tokens(d.text);if(result.summaryConfig.position!=='none'){
   const pattern=/\{\{\s*(?:summary|palimpest)\s*\}\}/gi,occurrences=[...result.summaryConfig.template.matchAll(pattern)];
   if(occurrences.length!==1){result.blocked=true;result.notes.push('Summary: шаблон должен содержать один {{summary}} или {{palimpest}}.');}
   else {const content=result.summaryConfig.template.replace(pattern,()=>d.text);result.summaryTokens=tokens(content);result.blocks.push({role:result.summaryConfig.role,source:'memory:summary',content,position:result.summaryConfig.position,depth:result.summaryConfig.depth,order:100});}
  }}
 }else if(s.summaryEnabled)result.notes.push('Summary включён, но ещё не применён.');
 const stableOn=s.mode==='chronicle'&&(s.stableConfig?.enabled===true||s.epochConfig?.enabled===true);
 let activeFacts=s.facts.filter(x=>stableOn&&x.hidden|| (x.kind==='genesis'?enabled.genesis:x.kind==='anima'?enabled.anima:false)),activeEntities=enabled.genesis||enabled.anima?(nameTimeline?.changes.size?timelineNominaEntities(s.entities,sourceSession.sourceMap(),nameTimeline):s.entities):[];
 const rowMap=new Map();for(let i=0;i<rows.length;i++){const r=rows[i],k=key(r);if(k&&eligible(r)&&!duplicateIds.has(k.id))rowMap.set(k.id,{hash:k.hash,index:i,row:r})}
 const sourceMap=sourceSession.sourceMap();
 activeFacts=activeFacts.map(f=>narrowEchoReplyPermissions(f,sourceMap));
 const verified=activeFacts.filter(x=>verifyEvidenceBundle(x,sourceMap,{legacyQuoteOptional:true}));
 const verifiedFacts=new Set(verified);
 const pulse=worldPulseEnabled(s)?projectWorldPulse(rows,s,{measure:tokens,storage:astral,replayFor:sourceSession.worldPulseReplay,query:options.sceneText||query,sceneText:options.sceneText??'',delegatedOutcomeRecall:options.delegatedOutcomeRecall===true,playerName:options.playerName??'',primary:typeof options.contextualCues?.[0]==='string'?options.contextualCues[0]:options.contextualCues?.[0]?.text??'',projectionBudget:s.budget,projectionHandTarget:options.worldPulseHandTarget,coveredSources:covered,journalDense:linguistic?.journalDense,journalQuery:query,journalLinguistic:linguistic,sharedAllocator:sharedRequested&&pressureHand,rank:(cards,cue)=>continuityRank(cue??query,cards,entities,linguistic,cue?[]:options.continuity??[])}):null;
 const crossRecall=pressureHand&&pulse?.topicDeferredRows?.length?crossLayerRecall({deferred:pulse.topicDeferredRows,actualScene:[options.sceneText,primaryCue].filter(Boolean).join('\n'),archiveCards,people:[options.playerName,...verified.flatMap(f=>f.knows??[]),...pulse.audienceAnchors.flatMap(r=>r.known??[])]}):null;
 if(crossRecall)archiveCards=crossRecall.cards;
 const timeline=pulse?.timeline??nameTimeline??sourceSession.timeline();
 // Filter before current-state grouping (and before permissions may be
 // narrowed by a conflicting branch). A mixed-source bundle cannot establish
 // current truth in another world. Stored records remain available for review.
 const inBranch=f=>!timeline.changes.size||[f,...(f.support??[])].every(x=>timeline.current[sourceMap.get(x.source?.id)?.index]===true);
 // Archive and Psyche narrative may carry old branch prose. Keep this as
 // historical narrator material, with explicit current source ranges. A
 // mixed volume is never itself a proof of present knowledge or state.
 if(timeline.changes.size){
  const ranges=[];
  for(let i=0;i<timeline.branches.length;i++)if(timeline.current[i]){
   const last=ranges.at(-1);if(last&&last[1]===i)last[1]=i+1;else ranges.push([i+1,i+1]);
  }
  const scope=ranges.length<=64?(ranges.map(([a,b])=>a===b?'m'+a:'m'+a+'–m'+b).join(', ')||'none'):'too many disjoint ranges to enumerate safely';
  result.blocks.push({role:'system',source:'memory:branch-boundary',content:'[NAMED TIMELINE · current branch: '+timeline.branch+' · explicitly routed source ranges: '+scope+'] Chronicle, archive, ordinary history and Psyche may include other timelines or mixed transition rows. Material outside these source ranges is historical narrator context only, not current state, current identity or character permission. Certified complete shared earlier scenes retain source-verified facts and their original audiences. Events after divergence in the abandoned timeline are not established in the active timeline. Mutable states and duties reflect the shared checkpoint and later active-line changes; re-establish anything uncertain from original scenes. Only new original prose proving someone remembers the other timeline establishes their private attributed recollection, never shared or objective current knowledge. Do not switch for flashbacks or dreams. Emit the branch switch alone on a mixed transition turn. Mixed and unrouted sources cannot establish present truth. Use the selected current timeline and source-bound reviewed evidence. [/NAMED TIMELINE]'});
 }
 // A rewind reference is a bounded, read-only projection of the earlier
 // selected source. It cannot create evidence or a timeline/state update.
 if(s.mode==='chronicle'&&s.temporalTravelEnabled===true&&!options.temporalAnchorDisabled&&options.temporalDraft!==undefined){
  const currentCost=result.blocks.reduce((n,b)=>n+tokens(b.content),0)+(pulse?tokens(pulse.base):0);
  const limit=Math.max(0,Math.min(1600,Math.floor(s.budget*.07),s.budget-currentCost));
  const anchor=temporalAnchor(rows,options.temporalDraft,tokens,limit,timeline);
  if(anchor){result.blocks.push({role:'system',source:'memory:temporal-reference',content:anchor.content});result.temporalReference={message:anchor.message??null,source:anchor.source,tokens:anchor.tokens};}
 }
 const routed=verified.filter(inBranch);
 const guarded=audienceProjection(routed,rows,[...(pulse?.audienceAnchors??[]),...(pulse?.archiveOutcomeAnchors??[])]),facts=currentProfileFacts(guarded.facts,rows,options.playerName,timeline);
 // Mark exact, independently cited restricted duplicates on the prompt
 // copies only. Do this before ranking/cost measurement and never modify
 // archived text, source ranges, evidence, or current character knowledge.
 const archivePrivacy=pressureHand&&!result.blocked?annotateArchivedSecretDuplicates(archiveCards,guarded.facts,sourceMap,timeline,[...(pulse?.audienceAnchors??[]),...(pulse?.archiveOutcomeAnchors??[])]):null;
 if(archivePrivacy)archiveCards=archivePrivacy.cards;
 result.staleFacts=activeFacts.filter(x=>!verifiedFacts.has(x)).map(x=>x.id);
 const reconciled=s.mode==='chronicle'&&s.stableConfig?.living===true?reconcileHistoricalSupport(activeFacts.filter(inBranch),routed,sourceMap,s.memoryLinks??[]):[];
 const retired=new Set(reconciled.map(x=>x.id));
 const priorFacts=new Map(activeFacts.map(f=>[f.id,f]));
 const provenOther=f=>timeline.changes.size&&sourceMap.has(f.source?.id)&&timeline.branches[sourceMap.get(f.source.id).index]!=null&&!timeline.current[sourceMap.get(f.source.id).index];
 const blockingStale=result.staleFacts.filter(id=>!retired.has(id)&&!provenOther(priorFacts.get(id)));
 if(blockingStale.length){result.notes.push('Есть утверждённые записи с изменившимся источником; требуется пересмотр.');result.blocked=true}
 if(reconciled.length)result.notes.push('Reconciliation: '+reconciled.length+' superseded public states have stale supporting evidence; excluded from projection, retained for review. Newer verified states remain active.');
 const blockingIds=new Set(blockingStale);
 const staleSlots=new Set(activeFacts.filter(f=>blockingIds.has(f.id)&&animaLifecycleEligible(f)).map(f=>f.slot));
 const profileEntities=verifiedProfileEntities(activeEntities,sourceMap,timeline);
 const projected=evidenceProjection(facts,rowMap,{staleSlots,profileEntities});
 // The auditor's exact supersession graph identifies the later state even
 // when an object changed slots. Follow only a unique, source-verified chain.
 // Public old states can cool and recall with their current public counterpart;
 // restricted snapshots retain separate audiences and their terminal state.
 const activeObjects=new Map(projected.active.filter(f=>f.kind==='anima'&&f.category==='object').map(f=>[f.id,f])),objectLatest=new Map();
 for(const old of projected.objectSuperseded){let id=old.id;const seen=new Set();while(projected.objectSuccessors.get(id)?.size===1&&!seen.has(id)){seen.add(id);id=[...projected.objectSuccessors.get(id)][0];}if(!projected.objectSuccessors.has(id)&&activeObjects.has(id))objectLatest.set(old.id,id);}
 const plainPublic=f=>f&&f.hidden===false&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.uncertainty&&!f.sourceMode&&!f.sourceBasis&&!f.audienceProjection&&!f.historyOnly&&!f.lifecycle;
 const publicHistory=new Map(),pinnedObjectTerminals=new Set();
 for(const old of projected.objectSuperseded){const id=objectLatest.get(old.id),newer=activeObjects.get(id);if(!newer)continue;if(plainPublic(old)&&plainPublic(newer)&&s.stableConfig?.living===true)publicHistory.set(old.id,id);else pinnedObjectTerminals.add(id);}
 result.evidence={genesis:enabled.genesis,anima:enabled.anima,active:projected.active.length,historical:projected.historical.length,stale:result.staleFacts.length,questions:projectLacunaQuestions(s.questions,rows.map(r=>r._memoryRef).filter(Boolean),lacunaSegments).filter(q=>q.status==='open').length,lifecycle:{active:projected.active.filter(f=>f.kind==='anima').length,fulfilled:projected.historical.filter(f=>f.lifecycle==='fulfilled').length,cancelled:projected.historical.filter(f=>f.lifecycle==='cancelled').length,unknown:projected.historical.filter(f=>f.lifecycle==='unknown').length,superseded:projected.historical.filter(f=>f.kind==='anima'&&!f.historyOnly&&!f.lifecycle).length,disputed:projected.conflicts.length}};
 result.evidence.npcProfiles={active:projected.active.filter(isProfileSlot).length,otherTimeline:verified.filter(isProfileSlot).length-facts.filter(isProfileSlot).length};
 result.evidence.otherTimeline=verified.length-routed.length;result.evidence.inherited=timeline.forks.size?routed.filter(f=>timeline.branches[sourceMap.get(f.source.id)?.index]!==timeline.branch).length:0;
 result.evidence.audienceProjection={restricted:guarded.restricted.size,narrowed:guarded.narrowed.size,ids:[...guarded.restricted,...guarded.narrowed]};
 if(archivePrivacy)result.evidence.archiveSecretDuplicates=archivePrivacy.diagnostics;
 if(s.mode==='chronicle'&&s.stableConfig?.living===true)result.evidence.reconciliation={retired:retired.size,retiredRecords:reconciled,blockingStale};
 if(psycheTimeline){
  psycheTimeline=linkPalimpsest(psycheTimeline,facts,rowMap,{blockedSlots:[...staleSlots,...projected.conflicts],sourceMap,segments:psycheSegments});
  result.psyche.palimpsest=psycheTimeline.palimpsest;
 }
 if(s.mode==='chronicle'&&psycheConfig.psycheEnabled&&!result.blocked)result.psycheMarkerHints=psycheMarkerHints(psycheTimeline,facts,rowMap,sourceMap,{rows,covered,segments:psycheSegments,query,primaryCue:options.psycheCue??primaryCue,sceneText:options.sceneText,entities,linguistic,playerName:options.playerName,motifsEnabled:psycheConfig.psycheMotifsEnabled,resonanceEnabled:psycheConfig.psycheResonanceEnabled,blockedSlots:[...staleSlots,...projected.conflicts]});
 if(s.mode==='chronicle'){result.relicarium=relicariumProjection(projected,psycheTimeline);result.relicarium.catalog=relicariumCatalog(projected,rowMap);result.echoes=echoCatalog(facts,rowMap);result.divergence=divergenceCatalog(projected.active,rowMap);}
 const core=eternalCore(projected.active,projected.unresolved);result.evidence.core={protected:core.ids.size,...core.counts};
 const living=s.mode==='chronicle'&&s.stableConfig?.living===true;
 const sourceTrails=living&&!result.blocked?recentRelicariumTrails(rows,{covered,timeline,recent:result.protectedRecent,measure:tokens,budget:Math.min(280,Math.floor(s.budget*.04)),reviewed:projected.active}):[];
 if(sourceTrails.length)result.relicarium.recentSourceTrail={eligible:sourceTrails.length,selected:0,tokens:0};
 const fixedMemoryCost=()=>result.blocks.filter(b=>b.source!=='memory:summary').reduce((n,b)=>n+tokens(b.content),0)+(pulse?tokens(pulse.base):0);
 const chestCatalog=options.prevolumeChest===true&&living&&!result.blocked?prevolumeCatalog(rows,{covered:new Set([...covered,...result.fallbackIds]),recent:result.protectedRecent}):null;
 let psycheReserve=0,echoWritingReserve=0,sceneRecallCandidates=[],sharedResult=null,sharedFailure=null,psycheSelectedIds=[];
 const selectPsycheFor=(room,already,sharedAllocator=false)=>{
  const recallEntities=activeEntities.length?entities:[];
  const recent=rows.filter(r=>eligible(r)).slice(-result.protectedRecent||rows.length).filter(r=>result.protectedRecent>0).map(r=>r.mes);
  const recallHistory=psycheConfig.psycheMotifsEnabled?psycheTimeline:{...psycheTimeline,episodes:psycheTimeline.episodes.filter(e=>e.kind!=='residue')};
  const dialogue=sharedAllocator?{content:'',tokens:0}:speechContext(spoken,already,room,tokens);
  const denseHit=linguistic?.psycheDense?.hits?.[0],liveSegment=psycheSegments.at(-1);
  const recallLinguistic=denseHit&&(liveSegment==null||psycheSegments[denseHit.message-1]!==liveSegment)?{...linguistic,psycheDense:null}:linguistic;
  const selected=selectPsyche(recallHistory,query,{measure:tokens,budget:room-dialogue.tokens,maxRecords:living&&room>768?12:6,sceneText:living?options.sceneText??'':'',sceneCues:living?options.contextualCues??[]:[],primaryCue:living?options.psycheCue??'':'',already:[...already,...recent],entities:recallEntities,linguistic:recallLinguistic,semanticLimit:psycheConfig.psycheResonanceEnabled?192:0,exactNamesOnly:!psycheConfig.psycheResonanceEnabled,sharedAllocator});
  if(!dialogue.tokens)return selected;
  const content=dialogue.content+selected.content;
  return tokens(content)<=room?{...selected,content,tokens:tokens(content)}:selected;
 };
 const balance=(lines,records,render,episodeLinks=new Map(),experienceLinks=new Map())=>{
  const fixed=fixedMemoryCost(),base=render(lines,[]);
  const recallMeta=new Map((result.stable?.recall??[]).filter(r=>r.status==='candidate').map(r=>['memory:recall:'+r.volume+(r.offset?':'+r.offset[0]:''),r]));
  const recalls=result.optional.map(b=>{
   const meta=recallMeta.get(b.source);
   return {id:b.source,cost:tokens(b.content),score:meta?.score??0,carryOnly:meta?.carryOnly===true,moreSpecific:meta?.carryOnly?undefined:archive?.variants?.get(b.source)};
  });
  const finish=composed=>{
   const ids=new Set(composed.recallIds);result.optional=result.optional.filter(b=>ids.has(b.source));
   if(result.stable)for(const r of result.stable.recall)if(r.status==='candidate'&&!ids.has('memory:recall:'+r.volume+(r.offset?':'+r.offset[0]:'')))r.status='living-balance';
   const selectedIds=new Set(composed.diagnostics.selectedIds);
   result.evidence.composer={...composed.diagnostics,psycheReserve,echoWritingReserve,continuity:{cues:(options.continuity??[]).length,retainedFacts:records.filter(r=>r.carryOnly&&selectedIds.has(r.id)).length,retainedRecalls:recalls.filter(r=>r.carryOnly&&ids.has(r.id)).length}};
   return composed;
  };
  if(sharedRequested&&pressureHand&&!result.blocked){
   try{
    const fixedBlocks=result.blocks.filter(b=>b.source!=='memory:summary').map(b=>b.content);
    const psy=psycheTimeline&&psycheConfig.psycheEnabled?selectPsycheFor(Math.min(3072,s.budget),[...fixedBlocks,base,pulse?.base??''],true):null;
    const writing=enabled.genesis&&facts.some(f=>f.echoDocument)?recallEchoWriting(facts,sourceMap,query,{budget:Math.min(4096,s.budget),measure:tokens,recentFrom:Math.max(0,rows.length-s.recent)}):{content:'',diagnostics:{recalled:0,tokens:0,eligible:0}};
    const profile=enabled.anima?provisionalProfileRecall(rows,facts,profileEntities,[options.sceneText,query].filter(Boolean).join('\n'),{playerName:options.playerName,measure:tokens,budget:Math.min(600,s.budget)}):{content:'',count:0};
    const noteChestOffer=chestCatalog?prevolumeNoteOffer(chestCatalog,{primary:primaryCue,sceneText:options.sceneText,entities,measure:tokens,budget:Math.min(3000,s.budget),alreadyProfile:profile.content,semantic:linguistic?.prevolumeNotes,preserveContinuity:accepted.length===0}):null;
    const plan=composeSharedMemory({lines,records,render,recalls,recallBlocks:result.optional,episodeLinks,experienceLinks,recallBudget:s.stableConfig?.recallBudget??4000,maxRecall:s.stableConfig?.maxRecall??3,measure:t=>t?tokens(t):0,target:s.budget,fixedBlocks,fixedPulse:pulse?.sharedOffer?'':pulse?.base??'',pulseOffer:pulse?.sharedOffer,pulseAuxOffer:pulse?.sharedAuxOffer,renderPulse:pulse?.renderShared,psycheOffer:psy?.offer,noteChestOffer,writing,profile,speech:already=>psycheTimeline&&psycheConfig.psycheEnabled?speechContext(spoken,already,Math.min(384,s.budget),tokens):{content:'',tokens:0},primary:primaryCue,scene:options.sceneText??'',discontinuity:options.archivePlanAllowed===false,entities,linguistic,indexedMembership:options.indexedMembership!==false,closed:projected.closed,otherObligations:[...projected.active,...projected.unresolved]});
    if(plan.status==='selected'){
     if(pulse?.applyShared)pulse.applyShared(plan.wpIds,plan.wpAuxIds);
     const selectedPsyche=psy?.offer?psy.offer.select(plan.psycheIds):{selected:[],eligible:0,deferred:0,resonance:{}};
     sharedResult={...plan,noteChestResult:noteChestOffer?.select(plan.noteChestIds),psyche:{...selectedPsyche,content:plan.psycheContent,tokens:plan.psycheContent?tokens(plan.psycheContent):0},echo:plan.writing?writing:{content:'',diagnostics:{...writing.diagnostics,recalled:0,tokens:0}},profileResult:plan.profile?profile:{content:'',count:0}};
     result.evidence.sharedAllocation=plan.diagnostics;
     return finish(plan.composed);
    }
    sharedFailure=plan.status;
   }catch{sharedFailure='candidate-contract'}
  }

  // Reserve only a real relevant attributed episode that fits after mandatory
  // archive, verified facts, foundation and World Pulse. No empty earmark.
  if(psycheTimeline&&psycheConfig.psycheEnabled&&!result.blocked){
   const room=Math.max(0,Math.min(3072,Math.floor(s.budget*.12),s.budget-fixed-(base?tokens(base):0)));
   psycheReserve=selectPsycheFor(room,[...result.blocks.map(b=>b.content),base]).tokens;
  }
  // Full original ECHO writing used to wait until every other optional record
  // had filled the budget. Reserve only an actual independently revalidated
  // match that fits; no allocation for absent or unrelated documents. Keep
  // at least half the remaining hand for other layers, and let due records
  // retain the room they require.
  if(living&&s.budget>=12000&&enabled.genesis&&!result.blocked&&facts.some(f=>f.echoDocument)){
   const dueCost=records.filter(r=>r.temporalPriority).reduce((n,r)=>n+tokens(r.line),0);
   const available=Math.max(0,s.budget-fixed-(base?tokens(base):0)-psycheReserve-dueCost);
   const room=Math.min(2048,Math.floor(s.budget*.08),Math.floor(available*.5));
   echoWritingReserve=recallEchoWriting(facts,sourceMap,query,{budget:room,measure:tokens,recentFrom:Math.max(0,rows.length-s.recent)}).diagnostics.tokens;
  }
  const composed=balanceLivingMemory({protectedLines:lines,optionalRecords:records,recalls,episodeLinks,experienceLinks,indexedMembership:options.indexedMembership!==false,render,measure:t=>t?tokens(t):0,target:s.budget,fixed:fixed+psycheReserve+echoWritingReserve,archiveOpportunity:pressureHand&&s.budget>=12000&&!!pulse,recallBudget:s.stableConfig?.recallBudget??4000,maxRecall:s.stableConfig?.maxRecall??3});
  return finish(composed);
 };
 if(s.mode==='chronicle'&&s.stableConfig?.living===true){result.evidence.ledger=persistLedgerIndex(ledgerSnapshot(s,verified,projected),astral);}
 if(projected.conflicts.length){result.blocked=true;result.notes.push('Anima: conflicting current state needs review: '+projected.conflicts.join(', '))}
 // Track unique reviewed records represented in the verified block, before
 // serialization compaction. Archive prose and dormant seals are not facts.
 const representedFactIds=new Set();
 if(facts.length||activeEntities.length||archiveCards.length||sourceTrails.length){
  const optionalFacts=[],factRecords=[],lines=['[VERIFIED MEMORY · reviewed records; not NPC omniscience]','HIDDEN: narrator-only except listed holders. NONE CONFIRMED means unknown permissions, not universal ignorance. RECAP-ONLY is attributed context. Unmarked history is narrator context, not universal character knowledge. Awareness dates prove knowledge by source, not first acquisition. Never backdate awareness or merge identities. A conflicting audience is not a new permission.'];
  const verifiedEntities=[];for(const e of activeEntities){if(e.source&&(!rowMap.has(e.source.id)||rowMap.get(e.source.id).hash!==e.source.hash)){result.blocked=true;result.notes.push('Entity source changed: '+e.id);continue}if(e.source&&(timeline.changes.size&&!timeline.current[rowMap.get(e.source.id).index]||!validStoredNominaProjection(rowMap.get(e.source.id).row,e)))continue;const validated=validatedNominaAliases(e,rowMap,timeline);verifiedEntities.push(validated);if(!e.nominaProof&&!e.canonicalByUser)lines.push('ENTITY '+e.id+' · '+e.en+' / '+e.ru+' · aliases EN '+validated.aliases_en.join(', ')+' · RU '+validated.aliases_ru.join(', '))}const spelling=nominaProjection(verifiedEntities);if(spelling)lines.push(spelling);
  const links=stableOn?activeLinks(s,projected.active,rowMap):[],linkedIds=new Set(links.flatMap(x=>[x.from,x.to,x.evidence]));
  const observedVersions=new Set([...(pulse?.awareness?.reviewedHistories??[]),...(pulse?.awareness?.histories??[])].map(h=>h.version));
  const observedIds=new Set(living?projected.active.filter(f=>observedVersions.has(awarenessVersion(f))).map(f=>f.id):[]);
  const creative=!result.blocked?creativeContinuityMatches(projected.active,sourceMap,profileEntities,primaryCue,{playerName:options.playerName,timeline,recentFrom:Math.max(0,rows.length-s.recent),firstPerson:!!options.temporalDraft?.trim()||rows.at(-1)?.is_user===true}):new Map();
  result.evidence.creativeContinuity={matched:creative.size};
  const dedup=s.mode==='chronicle'?duplicateArchiveFacts(projected.active,accepted,result.blocks,rowMap,new Set([...linkedIds,...core.ids,...observedIds,...creative.keys(),...projected.active.filter(f=>f.category==='quote').map(f=>f.id)])):new Set();result.evidence.deduplicated=dedup.size;
  for(const f of projected.active){if(dedup.has(f.id))continue;const profile=profileParts(f);const metadata=[f.category,creative.get(f.id),profile?'PERSONAE · PLAYER VIEW: '+profile.observer+' · '+(f.profileBasis??'learned')+' (attributed portrait, not objective inner state)':null,f.scope&&f.scope!=='current'?'NARRATIVE SCOPE: '+f.scope:null,f.sourceMode?'SOURCE MODE: '+f.sourceMode:null,f.slot?'STATE KEY: '+f.slot:null,f.due?'DUE (as stated; not automatically resolved): '+f.due:null].filter(Boolean).join(' · ');const line=(linkedIds.has(f.id)?'RECORD '+f.id+' · ':'')+f.kind.toUpperCase()+' · '+(f.hidden?'HIDDEN · KNOWS: '+(f.knows.join(', ')||'NONE CONFIRMED')+' · '+(f.sourceBasis==='recap'?'RECAP-ONLY · narrator context, not independently verified · ':'')+(f.audienceProjection==='restriction-unconfirmed'?'AUDIENCE CONFLICT · no new permission · ':f.audienceProjection?'AUDIENCE PROOF UNCONFIRMED · ':''):'')+(metadata?metadata+' · ':'')+echoText(f)+verifiedEchoLanguage(f,sourceMap)+(f.uncertainty?' · UNKNOWN AS OF REVIEW: subsequent state is not established by verified evidence (do not assume a resolution; later explicit evidence takes precedence)':'')+knowledgeEvidence(f,rowMap);
   factRecords.push({id:f.id,line,index:rowMap.get(f.source?.id)?.index??-1,f,linked:linkedIds.has(f.id)});
  }
  // An archive duplicate may carry different personal knowledge. Keep
  // version-bearing lines uniquely addressable without rewriting the claim.
  if(observedIds.size){
   const counts=new Map();for(const r of factRecords)counts.set(r.line,(counts.get(r.line)??0)+1);
   for(const r of factRecords)if(observedIds.has(r.id)&&counts.get(r.line)>1)r.line+=' · CHRONOS RECORD '+r.id;
  }
  const homeostasis=living?homeostaticRecords(factRecords):{records:factRecords,duplicates:[]};
  if(living){
   const byId=new Map(factRecords.map(r=>[r.id,r]));
   result.evidence.homeostasis={exactDuplicates:homeostasis.duplicates.length,duplicateIds:homeostasis.duplicates,privateDuplicates:homeostasis.privateDuplicates?.length??0,privateDuplicateIds:homeostasis.privateDuplicates??[],duplicateTokens:homeostasis.duplicates.reduce((n,id)=>n+tokens(byId.get(id).line),0),lifecycleSaved:0};
  }
  if(living&&archive&&!result.blocked&&!pressureHand){
   const deckRecall=[];
   const deck=sealColdSecrets({state:s,accepted,blocks:archive.blocks,records:homeostasis.records,rowMap,snapshot:epochSnapshot,measure:tokens,query,recentBoundary:Math.max(0,rows.length-Math.max(40,s.recent)),recallBudget:result.stable.recallBudget,maxRecall:result.stable.maxRecall,sealBudget:Math.min(1024,Math.floor(s.budget*.05)),sceneText:options.sceneText??'',rawContext:rows.filter(r=>eligible(r)&&!covered.has(key(r)?.id)).map(r=>r.mes),entities:verifiedEntities,weakBudget:Math.min(1536,Math.floor(s.budget*.08)),weakLimit:6,optionalCards:deckRecall,rank:cards=>continuityRank(query,cards,verifiedEntities,linguistic,options.continuity??[])});
   result.optional.push(...deckRecall.map(x=>x.block));result.stable.recall.push(...deckRecall.map(x=>x.recall));
   result.evidence.homeostasis.deck=deck;
   if(deck.sealed||deck.indexedOnly){
    countArchiveBlocks(archive.blocks);
    if(deck.indexedOnly)lines.push('OBSIDIAN: Some unrelated restricted historical cards are indexed outside this context. Missing contents or permissions are unknown, not public, false, or resolved. Never invent their contents or infer knowledge transfer; only explicit source-backed knowledge applies.');
    result.notes.push('Eternal Deck: '+deck.sealed+' dormant seals, '+deck.indexedOnly+' indexed-only restricted cards; full originals retained; direct evidence stays protected, weaker cues compete for recall after Psyche.');
   }
  }
  // Both representations have already passed source validation. Only exact
  // self-contained restricted duplicates may point at a mandatory record.
  if(living&&archive&&!result.blocked&&!pressureHand){
   const folded=foldEpochSecretCopies({state:s,accepted,blocks:result.blocks,records:homeostasis.records,rowMap,snapshot:epochSnapshot,measure:tokens});
   result.evidence.homeostasis.crossLayer=folded;
   if(folded.references){countArchiveBlocks(archive.blocks);result.notes.push('Aegis: '+folded.references+' exact protected archive copies represented by mandatory verified records; originals unchanged.');}
  }
  if(living&&archive&&!result.blocked&&!pressureHand){
   const cooled=deepVeilProjection({state:s,accepted,blocks:archive.blocks,records:homeostasis.records,rowMap,snapshot:epochSnapshot,measure:tokens,query,recallBudget:result.stable.recallBudget,maxRecall:result.stable.maxRecall,rank:cards=>continuityRank(query,cards,verifiedEntities,linguistic,options.continuity??[])});
   result.evidence.homeostasis.deepVeil=cooled.diag;
   if(cooled.diag.cooled){
    countArchiveBlocks(archive.blocks);
    result.optional.push(...cooled.optional);result.stable.recall.push(...cooled.recall);
    result.notes.push('Deep Veil: '+cooled.diag.cooled+' exact restricted proof quotations available for recall; mandatory assertions and audiences retained.');
   }
  }
  // Foundation is a bounded public projection, not an additional mandatory
  // layer. Choose it after measuring the truly protected records and archive.
  let foundation=living?livingFoundation(homeostasis.records,tokens,s.budget):null;
  const foundationPosition=lines.length;
  const graph=living?planGraphRecall(memoryGraph(homeostasis.records,links),{protectedIds:new Set([...core.ids,...pinnedObjectTerminals,...publicHistory.values()])}):null;
  if(graph)result.evidence.graph=graph.diagnostics;
  const protectedRecords=[];
  // Independent protected assertions may rotate out of the prompt, never out
  // of storage. Keep linked records, state histories, disputed/uncertain
  // claims and repeated awareness snapshots together on the mandatory path.
  const assertionPeers=new Map();
  if(pressureHand)for(const r of homeostasis.records){const k=JSON.stringify([r.f.kind,r.f.category,r.f.scope,r.f.text]);assertionPeers.set(k,(assertionPeers.get(k)??0)+1);}
  const pinnedSlots=new Set([...facts.filter(f=>f.slot&&(f.hidden||f.knows?.length||f.unconfirmedKnows?.length||linkedIds.has(f.id))),...projected.closed,...projected.unresolved].map(f=>f.slot));
  const independentStates=new Set(pressureHand?animaPriorityPool(homeostasis.records,{pinnedSlots}).map(r=>r.id):[]);
  // Archive pressure alone must not cool a small verified restricted object history
  // that has no exact assertion in its own approved source volume. Existing
  // contextual rotation of archive-backed records remains unchanged. This
  // does not treat an archive copy as proof of anyone's knowledge.
  const independentRestricted=pressureHand?homeostasis.records.filter(r=>{
   const f=r.f;return protectedObjectHistory(f)&&!f.slot&&!f.due&&(f.hidden||f.knows?.length)&&!graph?.groupedIds.has(f.id);
  }):[];
  const uncoveredRestricted=independentRestricted.filter(r=>!accepted.some(a=>r.index>=a.start&&r.index<a.end&&a.v.source[r.index-a.start]?.id===r.f.source?.id&&a.v.source[r.index-a.start]?.hash===r.f.source?.hash&&a.v.text.includes(r.f.text)));
  // One bounded aggregate, rather than a per-record allowance that grows
  // without limit. Large private ledgers keep the ordinary measured hand.
  const retainedRestricted=new Set(uncoveredRestricted.length&&tokens(uncoveredRestricted.map(r=>r.line).join('\n'))<=Math.min(1024,Math.floor(s.budget*.05))?uncoveredRestricted.map(r=>r.id):[]);
  if(pressureHand)lines.push('BUDGETED HAND: only selected verified assertions and exact historical cards are present. Unselected facts, audience histories and sources remain archived; absence does not imply falsehood, resolution, publicity or permission. Do not invent missing contents or knowledge.');
  for(const rec of homeostasis.records){
   const {f}=rec;
   if(graph?.groupedIds.has(f.id))continue;
   const independent=pressureHand&&!rec.linked&&!f.uncertainty&&!f.sourceMode&&!f.sourceBasis&&!f.historyOnly&&!f.lifecycle&&!f.unconfirmedKnows?.length&&assertionPeers.get(JSON.stringify([f.kind,f.category,f.scope,f.text]))===1&&(f.kind==='genesis'&&f.scope==='current'&&!f.slot&&!f.due||independentStates.has(rec.id));
   if(living&&isProfileSlot(f)&&!f.hidden&&!f.knows?.length&&!f.uncertainty&&!linkedIds.has(f.id)&&!f.historyOnly)optionalFacts.push(rec);
   else if(pinnedObjectTerminals.has(f.id))protectedRecords.push(rec);
   else if(independent&&!retainedRestricted.has(f.id))optionalFacts.push({...rec,protectedCard:core.ids.has(f.id)||f.kind==='anima'||['relationship','obligation'].includes(f.category)});
   else if(living&&(foundation?.eligibleIds.has(f.id)||f.kind==='genesis'&&!core.ids.has(f.id)&&!linkedIds.has(f.id)&&!f.hidden&&!f.knows?.length&&!['relationship','obligation'].includes(f.category)))optionalFacts.push(rec);
   else protectedRecords.push(rec);
  }
  if(graph)optionalFacts.push(...graph.groups);
  const fullIds=new Set(homeostasis.records.filter(r=>r.line&&echoText(r.f)&&r.line.includes(echoText(r.f))).map(r=>r.id));
  const represented=id=>{if(fullIds.has(id))representedFactIds.add(id)};
  for(const r of protectedRecords)represented(r.id);
  for(const f of projected.closed)representedFactIds.add(f.id);
  const deferredUnknown=new Set();
  if(living){
   const eclipse=compactAudienceHistory(protectedRecords,rowMap,tokens),reveals=reviewedRevealHistory(homeostasis.records,links,rowMap);
   lines.push(...reveals.lines);
   result.evidence.homeostasis.eclipse={...eclipse,reviewedPublicAssertions:reveals.reviewedPublicAssertions};
  }
  const visibleProtected=protectedRecords.filter(r=>r.line!=='');
  let animaPriority=null;
  if(living&&!result.blocked){
   // Any restricted, linked, uncertain or historical closure for the same
   // slot keeps that slot in the normal protected serialization.
   const pinnedSlots=new Set([...facts.filter(f=>f.slot&&(f.hidden||f.knows?.length||f.unconfirmedKnows?.length||linkedIds.has(f.id))),...projected.closed,...projected.unresolved].map(f=>f.slot));
   const pool=animaPriorityPool(visibleProtected,{pinnedSlots});
   const hits=new Map(pool.length&&query.trim()?continuityRank(query,pool.map(r=>({id:r.id,title:'',text:r.f.text})),verifiedEntities,linguistic,options.continuity??[]).map(h=>[h.volume,h]):[]);
   animaPriority=prioritizeAnima(visibleProtected,pool,hits,verifiedEntities,{query,latestIndex:rows.length-1,calendar:options.calendar??null});
   result.evidence.animaPriorities=animaPriority.diagnostics;
  }
  const veil=living?compactVeilRecords(animaPriority?.ordinary??visibleProtected,tokens):{lines:protectedRecords.map(r=>r.line)};
  if(animaPriority?.lines.length)lines.push(...animaPriority.lines);
  lines.push(...veil.lines);
  if(living)result.evidence.homeostasis.veil={saved:veil.saved,groups:veil.groups,records:veil.records};
  // Exact lifecycle rows and audience boundaries stay intact; shared guidance
  // is only a serialization optimization, not a new state transition.
  if(living){
   let lifecycle=compactLifecycle({closed:projected.closed,unresolved:projected.unresolved,measure:tokens,calendar:options.calendar});
   // Ordinary projection keeps exact historical values. On the bounded
   // pressure-hand pass only, keep every uncertainty marker mandatory and
   // let full historical values compete through the same measured composer
   // if all values would otherwise produce a hard overflow.
   const pendingLinkLines=stableOn?links.filter(l=>!graph?.groupedLinks.has(l.id)).map(renderReviewedLink):[];
   if(pressureHand&&projected.unresolved.length&&(sharedRequested||fixedMemoryCost()+tokens([...lines,...lifecycle.lines,...pendingLinkLines,'[/VERIFIED MEMORY]'].join('\n'))>s.budget)){
    lifecycle=compactLifecycle({closed:projected.closed,unresolved:projected.unresolved,measure:tokens,includeUnknownAssertions:false,calendar:options.calendar});
    for(const f of projected.unresolved){
     if(scheduledUnknown(f,options.calendar)){representedFactIds.add(f.id);continue}
     if(typeof f.text!=='string'||!f.text.trim())continue;
     deferredUnknown.add(f.id);fullIds.add(f.id);
     optionalFacts.push({id:f.id,index:rowMap.get(f.source?.id)?.index??-1,f,linked:false,line:unknownLifecycleLine(f,{calendar:options.calendar})+' ('+unknownLifecycleGuidance+')'});
    }
    if(deferredUnknown.size)result.notes.push('Anima uncertainty: '+deferredUnknown.size+' historical values moved to contextual selection; all unresolved state markers and exact audiences retained.');
   }else for(const f of projected.unresolved)representedFactIds.add(f.id);
   lines.push(...lifecycle.lines);
   result.evidence.homeostasis.lifecycleSaved=lifecycle.saved;
   result.evidence.homeostasis.closures=lifecycle.closed;
   result.evidence.homeostasis.unresolved=lifecycle.unresolved;
   result.evidence.homeostasis.uncertaintyContextual=deferredUnknown.size;
  }else{
  // Latest verified closures explicitly override older open obligations in archive prose.
  for(const f of projected.closed){lines.push('ANIMA · '+(f.lifecycle==='fulfilled'?'FULFILLED':'CANCELLED')+' · '+(f.hidden?'HIDDEN · KNOWS: '+((f.knows??[]).join(', ')||'NONE CONFIRMED')+' · ':'')+f.slot+' · '+f.text+' (historical closure; supersedes older open states of this key within its knowledge scope; do not treat as an outstanding commitment or infer disclosure)')}
  for(const f of projected.unresolved){lines.push(unknownLifecycleLine(f,{calendar:options.calendar})+' ('+unknownLifecycleGuidance+')');representedFactIds.add(f.id)}
  }
  const alwaysHistoricalObjects=projected.objectSuperseded.filter(f=>!publicHistory.has(f.id));
  if(alwaysHistoricalObjects.length){
   lines.push('[OBJECT STATE HISTORY · historical last-known observations, not current world state. An archive or World Pulse repetition of the same earlier assertion does not establish its current value; require independently verified later evidence of re-establishment. Characters retain only their listed knowledge; never assume they witnessed or learned a subsequent change.]');
   for(const f of alwaysHistoricalObjects){
    const audience=f.hidden?'HIDDEN · KNOWS: '+((f.knows??[]).join(', ')||'NONE CONFIRMED')+' · ':'';
    lines.push('ANIMA · HISTORICAL LAST-KNOWN · '+audience+f.slot+' · '+f.text);
    representedFactIds.add(f.id);
   }
   lines.push('[/OBJECT STATE HISTORY]');
  }
  if(projected.objectSuperseded.length)result.evidence.objectSupersession={historical:projected.objectSuperseded.length,publicContextual:publicHistory.size};
  if(stableOn){for(const l of links)if(!graph?.groupedLinks.has(l.id))lines.push(renderReviewedLink(l));if(result.stable)result.stable.links=links.length;}
  const contextual=living&&!result.blocked?contextualResonance(homeostasis.records,verifiedEntities,sourceMap,options.contextualCues??[]):{scores:new Map(),diagnostics:{indexed:0,reused:0,matched:0,bridged:0,partial:false}};
  const constellation=pressureHand&&!result.blocked?episodeConstellations(archiveCards,homeostasis.records,{cues:options.contextualCues??[],entities:verifiedEntities,contextual:contextual.scores,linguistic,query}):{episodes:new Map(),facts:new Map(),links:[]};
  const foundationScores=new Map();
  if(foundation){
   const fixed=fixedMemoryCost(),nominal=foundation.ids.size;
   const fits=content=>fixed+tokens([...lines.slice(0,foundationPosition),...(content?[content]:[]),...lines.slice(foundationPosition),'[/VERIFIED MEMORY]'].join('\n'))<=s.budget;
   if(foundation.content&&!fits(foundation.content))foundation=livingFoundation(homeostasis.records,tokens,s.budget,{fits});
   for(const r of homeostasis.records)if(foundation.ids.has(r.id)){
    const contextScore=contextual.scores.get(r.id)?.score??0;
    const dense=denseHit(linguistic,query,r.id,r.f.text);
    foundationScores.set(r.id,Math.max(contextScore,dense?.score??0,constellation.facts.get(r.id)?.score??0,creative.has(r.id)?8:0));
   }
   foundation=focusFoundation(foundation,homeostasis.records,foundationScores,tokens,{fits});
   result.evidence.foundation={...foundation.diagnostics,pressureDeferred:Math.max(0,nominal-foundation.ids.size)};
   if(foundation.content)lines.splice(foundationPosition,0,foundation.content);
   for(const id of foundation.ids)represented(id);
   if(foundation.ids.size){const remaining=optionalFacts.filter(r=>!foundation.ids.has(r.id));optionalFacts.length=0;optionalFacts.push(...remaining)}
   if(foundation.diagnostics.deferred)result.notes.push('Living Foundation: '+foundation.diagnostics.deferred+' durable public records moved to contextual selection; source records retained.');
  }
  if(lines.length>2||optionalFacts.length||sourceTrails.length){
   if(living){
    // Reserve the actual mandatory archive and World Pulse base before choosing facts.
    const scores=new Map(continuityRank(query,optionalFacts.map(x=>({id:x.id,title:x.f.category??'',text:echoText(x.f),[verifiedDenseText]:x.f.text})),verifiedEntities,linguistic,options.continuity??[]).map(x=>[x.volume,x]));
    const optionalIds=new Set(optionalFacts.map(x=>x.id));
    // Dense signals are fingerprint-bound to the real fact IDs, never to a
    // concatenated graph-card ID. Rank real members in the same candidate pool
    // and carry the strongest eligible member hit to its indivisible chain.
    if(graph?.groupedIds.size){
     const memberPool=homeostasis.records.filter(r=>graph.groupedIds.has(r.id));
     const memberHits=new Map(continuityRank(query,[...optionalFacts.filter(r=>!r.members),...memberPool].map(x=>({id:x.id,title:x.f.category??'',text:echoText(x.f),[verifiedDenseText]:x.f.text})),verifiedEntities,linguistic,options.continuity??[]).map(h=>[h.volume,h]));
     for(const group of graph.groups){
      const old=scores.get(group.id);
      const hits=group.members.map(id=>memberHits.get(id)).filter(Boolean);
      const best=hits.sort((a,b)=>Number(b.dense?.foreground===true)-Number(a.dense?.foreground===true)||Number(!!b.dense)-Number(!!a.dense)||b.score-a.score)[0];
      if(best&&(best.dense||best.score>(old?.score??0)))scores.set(group.id,{...best,volume:group.id,score:Math.max(best.score,old?.score??0)});
     }
    }
    const mnemonic=composerMnemonicScores(homeostasis.records,graph?.groups??[],verifiedEntities,query,{deadline:performance.now()+180,targetIds:optionalIds});
    const combined=new Map(mnemonic.scores);
    const personalScores=awarenessSceneScores(homeostasis.records,pulse?.awareness,options.sceneText??'');
    for(const [id,h] of contextual.scores)if(optionalIds.has(id)&&(combined.get(id)?.score??0)<h.score)combined.set(id,h);
    for(const [id,h] of constellation.facts)if(optionalIds.has(id)&&(combined.get(id)?.score??0)<h.score)combined.set(id,h);
    for(const group of graph?.groups??[])for(const id of group.members){
     for(const h of [contextual.scores.get(id),constellation.facts.get(id)])if(h&&(combined.get(group.id)?.score??0)<h.score)combined.set(group.id,h);
    }
    const echoResonance=!result.blocked?echoResonanceScores(homeostasis.records,verifiedEntities,sourceMap,options.contextualCues??[],{targetIds:optionalIds,contextual:contextual.scores,deadline:performance.now()+120}):{scores:new Map(),diagnostics:{matched:0}};
    // Compete in the existing history ranking; never stack bonuses.
    for(const [id,h] of echoResonance.scores)if((combined.get(id)?.score??0)<h.score)combined.set(id,h);
    const relevance=sceneRankHistory(optionalFacts,scores,combined,verifiedEntities,{query,latestIndex:rows.length-1});
    const chainAdmission=focusedChainAdmission(graph?.groups??[],homeostasis.records,{query,primary:primaryCue,linguistic,entities:verifiedEntities});
    if(chainAdmission){
     for(const r of relevance.records)if(r.members&&!chainAdmission.has(r.id)){r.sceneEligible=false;r.score=0;r.sceneTier='unmatched';}
     result.evidence.graph.focusedDeferred=(graph?.groups.length??0)-chainAdmission.size;
    }

    const plans=temporalAnticipation(homeostasis.records,verifiedEntities,options.calendar);
    const relevantProfiles=profileSceneMatches(optionalFacts.map(r=>r.f),[options.sceneText,query,...[...plans.due,...plans.upcoming].slice(0,8).map(r=>r.f.text),...(options.contextualCues??[]).map(c=>typeof c==='string'?c:c?.text??'')].filter(Boolean).join('\n'),verifiedEntities);
    for(const r of relevance.records)if(relevantProfiles.has(r.id)||creative.has(r.id)){r.sceneEligible=true;r.score+=7;r.sceneTier='direct';}
    // Personal awareness is a bounded tie-breaker, not a topic match.
    // Do not admit an unrelated fact solely because a name appears.
    for(const r of relevance.records)if(r.sceneEligible&&personalScores.has(r.id))r.score+=personalScores.get(r.id).score;
    // A very small reviewed history should not lose its only facts merely
    // because names are not yet indexed or today's cue has one exact noun.
    // Keep a bounded, optional seed of actual approved records (never raw
    // archive cards, provisional notes, or unknown lifecycle assertions).
    // Larger histories use the strict contextual admission unchanged.
    const seedCandidates=sharedRequested&&accepted.length<=2&&facts.length<=8?relevance.records.filter(r=>!r.members&&!r.f.historyOnly&&['genesis','anima'].includes(r.f.kind)&&!r.archiveCard&&!r.sourceTrail&&facts.some(f=>f.id===r.id)):[];
    const reviewedSeed=new Set(seedCandidates.length&&tokens(seedCandidates.map(r=>r.line).join('\n'))<=800?seedCandidates.map(r=>r.id):[]);
    let duplicateTopicDeferred=0;
    const records=relevance.records.map(r=>{
     const record=pressureHand&&r.protectedCard?{...r,score:r.score+(r.sceneEligible?4:0),sceneEligible:r.sceneEligible||(scores.get(r.id)?.score??0)>0}:r;
     const association=constellation.facts.get(r.id);
     // A reviewed foreground semantic/association hit is independent of
     // World Pulse. Never hide it just because a provisional copy was cold.
     if(crossRecall?.shouldDeferFact(r)&&!scores.get(r.id)?.dense?.foreground&&!association&&!creative.has(r.id)){
      duplicateTopicDeferred++;return {...record,sceneEligible:false,sceneTier:'unmatched',score:0};
     }
     let retained=reviewedSeed.has(r.id)?{...record,reviewedSeed:true,sceneEligible:true}:record;
     // ECHO source resonance already checked the exact active quotation,
     // participants and two contextual cues (or a verified nearby seed).
     // Pass this bounded evidence to the shared hand, not the source prose.
     const echoMatch=echoResonance.scores.get(r.id);
     if(echoMatch&&retained.sceneEligible!==false)retained={...retained,echoSourceResonance:echoMatch.family};
     return association?.path&&retained.sceneEligible!==false?{...retained,associationPath:association.path}:retained;
    });
    if(crossRecall)result.evidence.crossLayerRelevance={...crossRecall.diagnostics,verifiedDuplicatesDeferred:duplicateTopicDeferred};
    // Calendar priority follows verified independent commitments into the
    // dynamic hand. A missing lexical hit cannot exclude a due-today record.
    const calendarPool=records.filter(r=>independentStates.has(r.id));
    const calendarHand=temporalAnticipation(calendarPool,verifiedEntities,options.calendar??null);
    const dueIds=new Set(calendarHand.due.map(r=>r.id)),soonIds=new Set(calendarHand.upcoming.map(r=>r.id));
    for(let i=0;i<records.length;i++){
     const r=records[i],priority=dueIds.has(r.id)?2:soonIds.has(r.id)?1:0;
     if(priority)records[i]={...r,temporalPriority:priority,sceneEligible:true,sceneTier:'direct',score:Math.max(r.score??0,priority===2?100:35)};
    }
    result.evidence.temporalHand=calendarHand.diagnostics;
    if(pressureHand){
     // Pair a selected exact archival old object observation with its reviewed
     // terminal state. The original source coordinate and full quote/text
     // must agree; names, similar objects or broad chapter context cannot link.
     const publicOldByMessage=new Map(),plainObjectText=t=>String(t??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').trim();
     for(const f of projected.objectSuperseded){const latest=publicHistory.get(f.id),index=rowMap.get(f.source?.id)?.index;if(!latest||!Number.isInteger(index))continue;const a=publicOldByMessage.get(index+1)??[];a.push({f,latest});publicOldByMessage.set(index+1,a);}
     const optionalStateIds=new Set(records.map(r=>r.id));
     const objectCompanions=card=>{
      if(!card.archiveFragment||card.archivePlan||!card.sourceRanges?.length)return [];
      const body=plainObjectText(card.f?.text),ids=new Set();
      for(const [a,b] of card.sourceRanges){if(b-a>8)continue;for(let n=a;n<=b;n++)for(const {f,latest} of publicOldByMessage.get(n)??[]){
       if(!optionalStateIds.has(latest)||card.originalMessage!==undefined&&card.originalMessage!==n||card.originalSource&&(card.originalSource.id!==f.source.id||card.originalSource.hash!==f.source.hash))continue;
       const proof=plainObjectText(f.quote),fact=plainObjectText(f.text);if(proof.length>=24&&body.includes(proof)||fact.length>=24&&body.includes(fact))ids.add(latest);
      }}
      return [...ids];
     };
     // A just-created, compact epoch and its original protected passages
     // form the early Chronicle foundation. Larger epochs remain selective.
     // This is a bounded measured offer, not an always-on archive quota.
     const earlyEpochCards=sharedRequested&&accepted.length<=2&&facts.length<=8&&result.stable?.epochs===1?archiveCards.filter(c=>!c.archiveFragment&&!c.episodeCard&&/^archive-card:(?:epoch|pin):/.test(c.id)):[];
     const earlyEpochIds=new Set(earlyEpochCards.length&&tokens(earlyEpochCards.map(c=>c.line).join('\n'))<=1600?earlyEpochCards.map(c=>c.id):[]);
     const hits=new Map(foregroundArchiveRank(query,archiveCards.map(r=>({id:r.id,title:'',text:r.f.text})),verifiedEntities,linguistic,options.continuity??[],primaryCue).map(h=>[h.volume,h]));
     const hasForeground=[...hits.values()].some(h=>h.foreground===true);
     const parentScores=new Map();for(const card of archiveCards){const h=constellation.episodes.get(card.id);if(h&&card.parentCard)parentScores.set(card.parentCard,Math.max(parentScores.get(card.parentCard)??0,h.score));}
     for(const card of archiveCards){const association=constellation.episodes.get(card.id);const hit=hits.get(card.id);let score=hasForeground?(hit?.foreground?8+Math.min(4,hit.score/20):Math.min(8,hit?.score??0)):Math.min(12,hit?.score??0);if(card.archiveFragment){score=Math.max(score,card.fragmentScore);}else if(card.episodeCard){if(!association)continue;score=Math.max(score,association.score+3);}else if(parentScores.has(card.id))score=Math.min(score,parentScores.get(card.id)+2);records.push({...archiveObligationCompanion(card,pulse?.lifecycleCatalog),score,sceneTier:score>0?'direct':'unfocused',sceneEligible:score>0||!query.trim()||earlyEpochIds.has(card.id),compactEpochSeed:earlyEpochIds.has(card.id),archiveForeground:card.archiveFragment===true||!!hit?.foreground&&!hit.carryOnly&&(card.episodeCard?!!association:score>=8&&((hit.direct?.length??0)>=3||(hit.numeric?.exact?.length??0)>0||hit.dense?.foreground===true)),...(association?{constellation:true,association:association.reason,associationPath:association.path??[card.id]}:{})});}
     for(const r of records){const ids=objectCompanions(r);if(ids.length)r.associationPath=[...new Set([...(r.associationPath??[]),...ids])];}
    }
    records.push(...sourceTrails);
    const pastStates=recallHistoricalObjectStates(projected.historical.filter(f=>publicHistory.has(f.id)||!projected.objectSuperseded.some(x=>x.id===f.id)),projected.active,{successorIds:publicHistory,primary:primaryCue,query,entities:verifiedEntities,linguistic,rowMap,blockedSlots:[...staleSlots,...projected.conflicts,...facts.filter(f=>f.hidden&&f.slot).map(f=>f.slot)],measure:tokens,budget:s.budget});
    for(const r of pastStates){fullIds.add(r.id);records.push(r);}
    result.evidence.historicalObjectRecall={eligible:pastStates.length,selected:0};

    result.evidence.relevance={...relevance.diagnostics,protectedRecords:protectedRecords.length};
    const focusRecords=homeostasis.records.filter(r=>foundation?.ids.has(r.id));
    const foreground=selected=>constellationForeground(selected,constellation,focusRecords,{measure:tokens,budget:s.budget});
    const renderPlain=(base,selected)=>{
     const focus=foreground(selected),background=selected.filter(r=>!focus.moved.has(r.id));
     return [...base,...(background.length?['[CONTEXTUAL HISTORY · selected verified records; omission is not evidence of absence]',...background.map(r=>r.line),'[/CONTEXTUAL HISTORY]']:[]),...(focus.text?[focus.text]:[]),'[/VERIFIED MEMORY]'].join('\n');
    };
    // Chronos metadata accompanies only facts actually present in this hand.
    // Charge all annotations and instructions in the same measured composer;
    // never increase mandatory overflow or widen the configured budget.
    const awarenessScores=new Map(homeostasis.records.map(r=>[r.id,Math.max(foundationScores.get(r.id)??0,contextual.scores.get(r.id)?.score??0,constellation.facts.get(r.id)?.score??0)]));
    for(const r of records)if(!r.archiveCard)awarenessScores.set(r.id,Math.max(awarenessScores.get(r.id)??0,r.score??0));
    const historicalRecords=stableOn&&!result.blocked?historicalAwarenessRecords(projected.historical.filter(f=>!projected.objectSuperseded.some(x=>x.id===f.id)),homeostasis.records,pulse?.awareness,options.sceneText??'',{blockedSlots:[...staleSlots,...projected.conflicts,...facts.filter(f=>f.hidden&&f.slot).map(f=>f.slot)],rowMap}):[];
    for(const r of historicalRecords)awarenessScores.set(r.id,4);
    const awarenessCandidates=stableOn&&!result.blocked?prepareAwarenessProjection([...homeostasis.records,...historicalRecords],pulse?.awareness,{scores:awarenessScores}):[];
    const awarenessHeadroom=awarenessCandidates.length?Math.max(0,s.budget-fixedMemoryCost()-tokens(renderPlain(lines,[]))):0;
    const render=(base,selected)=>renderAwarenessProjection(renderPlain(base,selected),awarenessCandidates,{measure:tokens,budget:s.budget,maxExtra:awarenessHeadroom}).content;
    const episodeLinks=result.blocked?new Map():episodeCompanions(records,verifiedEntities);
    const experienceLinks=result.blocked?new Map():experienceContinuity(records,verifiedEntities,episodeLinks);
    const composed=balance(lines,records,render,episodeLinks,experienceLinks);
    if(pulse?.awareness)result.evidence.chronos={...awarenessDelivery(composed.content,awarenessCandidates,tokens),eligible:awarenessCandidates.length,cap:Math.min(800,Math.floor(s.budget*.04),awarenessHeadroom),reviewedAvailable:pulse.awareness.reviewedHistories?.length??0,provisionalAvailable:pulse.awareness.histories?.length??0,personalMatches:personalScores.size,historicalEligible:historicalRecords.length};
    const selectedRelevance=new Set(composed.diagnostics.selectedIds);
    result.evidence.historicalObjectRecall.selected=pastStates.filter(r=>selectedRelevance.has(r.id)).length;
    if(sourceTrails.length){const selected=sourceTrails.filter(r=>selectedRelevance.has(r.id));result.relicarium.recentSourceTrail={eligible:sourceTrails.length,selected:selected.length,tokens:selected.reduce((n,r)=>n+tokens(r.line),0)};}
    if(deferredUnknown.size)result.evidence.homeostasis.uncertaintyContextualSelected=[...deferredUnknown].filter(id=>selectedRelevance.has(id)).length;
    result.evidence.echoResonance={...echoResonance.diagnostics,selected:[...echoResonance.scores.keys()].filter(id=>selectedRelevance.has(id)).length};
    for(const r of records)if(selectedRelevance.has(r.id)&&!r.archiveCard){if(r.members){for(const id of r.members)represented(id);}else represented(r.id);}
    if(pressureHand){
     const archiveSelected=records.filter(r=>r.archiveCard&&!r.objectTrail&&selectedRelevance.has(r.id));
     sceneRecallCandidates=archiveSelected.filter(r=>r.archiveFragment===true);
     const protectedPool=records.filter(r=>r.protectedCard),protectedSelected=protectedPool.filter(r=>selectedRelevance.has(r.id));
     result.evidence.hand={archiveCandidates:archiveCards.length,archiveSelected:archiveSelected.length,fragmentCandidates:archiveCards.filter(r=>r.archiveFragment).length,fragmentSelected:archiveSelected.filter(r=>r.archiveFragment).length,planFragmentCandidates:archiveCards.filter(r=>r.archivePlan).length,planFragmentSelected:archiveSelected.filter(r=>r.archivePlan).length,npcFragmentCandidates:archiveCards.filter(r=>r.fragmentCue==='npc').length,npcFragmentSelected:archiveSelected.filter(r=>r.fragmentCue==='npc').length,originalFragmentCandidates:archiveCards.filter(r=>r.originalExcerpt).length,originalFragmentSelected:archiveSelected.filter(r=>r.originalExcerpt).length,independentOriginalCandidates:archiveCards.filter(r=>r.independentOriginal).length,independentOriginalSelected:archiveSelected.filter(r=>r.independentOriginal).length,denseOriginalCandidates:archiveCards.filter(r=>r.denseOriginal).length,denseOriginalSelected:archiveSelected.filter(r=>r.denseOriginal).length,protectedCandidates:protectedPool.length,protectedSelected:protectedSelected.length,selectedIds:composed.diagnostics.selectedIds,archiveCardTokens:archiveSelected.reduce((n,r)=>n+tokens(r.line),0),deferred:composed.diagnostics.deferred};
     result.notes.push('Budgeted hand: '+archiveSelected.length+'/'+archiveCards.length+' archive cards, '+protectedSelected.length+'/'+protectedPool.length+' independent protected records selected. All source records retained.');
    }
    result.evidence.relevanceSnapshot=relevanceSnapshot({records,selectedIds:composed.diagnostics.selectedIds,protectedRecords:visibleProtected,foundationIds:[...(foundation?.ids??[])],foundationRecords:homeostasis.records.map(r=>foundationScores.has(r.id)?{...r,score:foundationScores.get(r.id)}:r),anima:animaPriority?.diagnostics,closed:projected.closed,unresolved:projected.unresolved.filter(f=>!deferredUnknown.has(f.id)),episodeAdmissions:composed.diagnostics.episodeCoherence.admissions,experienceAdmissions:composed.diagnostics.experienceContinuity.admissions});
    const deliveredFocus=foreground(records.filter(r=>selectedRelevance.has(r.id)));
    if(result.evidence.sharedAllocation)result.evidence.relevanceSnapshot.sharedAllocation=result.evidence.sharedAllocation;
    result.evidence.relevanceSnapshot.constellations={foreground:{tokens:deliveredFocus.tokens,paths:deliveredFocus.paths,movedIds:[...deliveredFocus.moved]},diversity:composed.diagnostics.diversity,groups:composed.diagnostics.constellationGroups,links:constellation.links,episodes:[...constellation.episodes].map(([id,h])=>({id,...h,selected:selectedRelevance.has(id)})),facts:[...constellation.facts].map(([id,h])=>({id,score:h.score,path:h.path,selected:selectedRelevance.has(id)||foundation?.ids.has(id)===true}))};
    Object.assign(result.evidence.relevance,{selectedDirect:records.filter(r=>r.sceneTier==='direct'&&selectedRelevance.has(r.id)).length,selectedWeak:records.filter(r=>r.sceneTier==='weak'&&selectedRelevance.has(r.id)).length,filteredIds:records.filter(r=>!r.sceneEligible).map(r=>r.id)});
    if(relevance.diagnostics.filtered)result.notes.push('Astral Relevance: '+relevance.diagnostics.filtered+' unrelated or weak optional historical records deferred; protected memory unchanged.');
    result.evidence.contextualResonance={...contextual.diagnostics,selected:composed.diagnostics.selectedIds.filter(id=>contextual.scores.has(id)).length,foundationFocused:foundation?.diagnostics.sceneFocusedIds??[]};
    const mnemonicChosen=composed.diagnostics.selectedIds.filter(id=>mnemonic.scores.has(id));
    result.evidence.mnemonic={...mnemonic.diagnostics,selected:mnemonicChosen.length,selectedIds:mnemonicChosen};
    if(graph){const selected=new Set(composed.diagnostics.selectedIds);const chosen=graph.groups.filter(g=>selected.has(g.id));Object.assign(result.evidence.graph,{selectedGroups:chosen.length,deferredGroups:graph.groups.length-chosen.length,selectedFactIds:chosen.flatMap(g=>g.members),selectedLinkIds:chosen.flatMap(g=>g.edgeIds)});}
    result.blocks.push({role:'system',source:'memory:verified',content:composed.content});
    if(composed.diagnostics.deferred)result.notes.push('Living Composer: '+composed.diagnostics.deferred+' historical facts retained on disk, deferred from this scene; '+composed.diagnostics.selected+' selected.');
    if(composed.diagnostics.protectedOverflow)result.notes.push('Living Composer: protected memory alone exceeds target by '+composed.diagnostics.protectedOverflow+' tokens; no protected record removed.');
   }else{lines.push('[/VERIFIED MEMORY]');result.blocks.push({role:'system',source:'memory:verified',content:lines.join('\n')});}
  }
 }
 const storedFacts=new Map(s.facts.filter(f=>['genesis','anima'].includes(f.kind)&&f.id).map(f=>[f.id,f]));
 const factSelection={selected:0,total:storedFacts.size,genesis:{selected:0,total:0},anima:{selected:0,total:0}};
 for(const [id,f] of storedFacts){factSelection[f.kind].total++;if(representedFactIds.has(id)){factSelection.selected++;factSelection[f.kind].selected++;}}
 result.evidence.factSelection=factSelection;
 result.facts=facts.length;result.covered=[...covered];result.estimatedSavings=result.rawTokens-archiveSavingsTokens;
 if(living&&!result.evidence.composer)balance([],[],()=> '');
 if(living&&!result.evidence.foundation)result.evidence.foundation=livingFoundation([],tokens,s.budget).diagnostics;
 if(living&&!result.evidence.homeostasis)result.evidence.homeostasis={exactDuplicates:0,duplicateIds:[],duplicateTokens:0,lifecycleSaved:0,closures:0,unresolved:0};
 if(sharedRequested&&!sharedResult&&!result.blocked){const fallback=projectMemory(state,rows,legacySummary,query,linguistic,tokens,astral,{...options,sharedAllocator:false});fallback.evidence??={};fallback.evidence.sharedAllocation={status:'fallback',reason:sharedFailure??'no-pressure-hand'};if(fallback.evidence.relevanceSnapshot)fallback.evidence.relevanceSnapshot.sharedAllocation=fallback.evidence.sharedAllocation;return fallback;}
 if(living&&!pressureHand&&options.archiveTarget===undefined&&result.evidence.composer.protectedOverflow>0&&result.archiveTokens>0){
  // Recompute once with the real protected-layer pressure, not the nominal 45% share.
  const target=Math.max(0,Math.min(Math.floor(s.budget*.45),result.archiveTokens-result.evidence.composer.protectedOverflow));
  return projectMemory(state,rows,legacySummary,query,linguistic,tokens,astral,{...options,archiveTarget:target});
 }
 // A fixed 55% journal target can starve *every* other contextual
 // candidate even when the journal has independently proven optional rows.
 // Give the shared hand one measured retry, not a mandatory archive quota.
 // Protect all current/pinned states and only lower the journal's optional
 // ceiling; the original source, status, audience and lifecycle remain intact.
 const hand=pulse?.diagnostics.coldHand,composer=result.evidence.composer;
 const contested=!sharedResult&&pressureHand&&!result.blocked&&composer&&((composer.selected===0&&composer.pressure.directFacts>0)||(result.evidence.hand?.fragmentCandidates>0&&!result.evidence.hand.fragmentSelected&&composer.pressure.directFacts>0));
 if(contested&&options.worldPulseHandTarget===undefined&&s.budget>=12000&&hand){
  const optional=Math.max(0,hand.tokens-hand.mandatory);
  const released=Math.min(1200,Math.floor(optional*.65));
  if(released>=240){
   const retried=projectMemory(state,rows,legacySummary,query,linguistic,tokens,astral,{...options,worldPulseHandTarget:hand.target-released});
   const next= retried.worldPulse?.coldHand,after=retried.evidence.composer;
   // Retain previously admitted closure companions and dated results; a
   // starving optional hand is not a reason to forget a completed promise.
   const continuityIntact=next&&['continuityRecalledIds','datedOutcomeRecalledIds'].every(k=>(hand[k]??[]).every(id=>next[k]?.includes(id)));
   const improved=after&&(after.selected>composer.selected||retried.evidence.hand?.fragmentSelected>result.evidence.hand?.fragmentSelected);
   if(!retried.blocked&&continuityIntact&&improved)return retried;
  }
 }
 if(pulse){
  const existing=result.blocks.filter(m=>m.source!=='memory:summary').reduce((n,m)=>n+tokens(m.content),0);
  const includeHints=!sharedResult&&existing+tokens(pulse.full)+(living?result.evidence.composer.recallReserve+psycheReserve+echoWritingReserve:0)<=s.budget;
  result.blocks.push({role:'system',source:'memory:world-pulse',content:includeHints?pulse.full:pulse.base});
  if(pulse.diagnostics.coldHand){const h=pulse.diagnostics.coldHand;result.notes.push('World Pulse · contextual hand: '+h.activeDeferred+' older knowledge and '+h.historicalDeferred+' historical private versions deferred; '+h.saved+' tokens freed. Full journal and audience proofs retained.');}
 result.worldPulse={...pulse.diagnostics,hints:includeHints||sharedResult?pulse.diagnostics.hints:0,hintsDeferred:sharedResult?pulse.diagnostics.hints<pulse.diagnostics.eligibleHints:!includeHints,privateObservationsRecalled:includeHints||sharedResult?(pulse.diagnostics.privateObservationRecallCandidates??0):0,privateObservationsDeferred:Math.max(0,(pulse.diagnostics.privateObservationsDeferred??0)-(includeHints||sharedResult?(pulse.diagnostics.privateObservationRecallCandidates??0):0))};
 }
 // Attributed historical Psyche is optional; never displace protected memory,
 // World Pulse or the existing recall reserve. No additional provider call.
 if(psycheTimeline){
  const fixed=result.blocks.filter(m=>m.source!=='memory:summary').reduce((n,m)=>n+tokens(m.content),0);
  const reserve=living?(result.evidence.composer.recallReserve??0):0;
  const room=psycheConfig.psycheEnabled?Math.max(0,Math.min(living?3072:768,Math.floor(s.budget*(living ? .12 : .05)),s.budget-fixed-reserve-echoWritingReserve)):0;
  const selected=sharedResult?sharedResult.psyche:selectPsycheFor(room,result.blocks.map(b=>b.content));
  psycheSelectedIds=selected.selected;
  result.psyche.recall={selected:selected.selected.length,eligible:selected.eligible,deferred:selected.deferred,tokens:selected.tokens,budget:sharedResult?selected.tokens:room,reserved:psycheReserve,resonance:selected.resonance};
  if(selected.content&&!result.blocked)result.blocks.push({role:'system',source:'memory:psyche',content:selected.content});
  else if(result.blocked)result.psyche.recall={...result.psyche.recall,selected:0,tokens:0,deferred:selected.eligible};
 }
 let total=result.blocks.filter(m=>m.source!=='memory:summary').reduce((n,m)=>n+tokens(m.content),0);
 if(result.mode==='chronicle'&&enabled.genesis&&!result.blocked&&facts.some(f=>f.echoDocument)){
  // Full writing is optional source context. The existing short HIDDEN
  // record remains protected even when there is no room for the document.
  const reserve=living?(result.evidence.composer?.recallReserve??0):0,room=Math.max(0,Math.min(4096,Math.floor(s.budget*.25),s.budget-total-reserve));
  const writing=sharedResult?sharedResult.echo:recallEchoWriting(facts,sourceMap,query,{budget:room,measure:tokens,recentFrom:Math.max(0,rows.length-s.recent)});
  result.evidence.echoDocuments={...writing.diagnostics,reserved:echoWritingReserve};
  if(writing.content){result.blocks.push({role:'system',source:'memory:echo-writing',content:writing.content});total+=writing.diagnostics.tokens;}
 }
 if(result.mode==='chronicle'&&enabled.anima&&!result.blocked){
  const reserve=living?(result.evidence.composer?.recallReserve??0):0,room=Math.max(0,Math.min(600,s.budget-total-reserve));
  const provisional=sharedResult?sharedResult.profileResult:provisionalProfileRecall(rows,facts,profileEntities,[options.sceneText,query].filter(Boolean).join('\n'),{playerName:options.playerName,measure:tokens,budget:room});
  result.evidence.npcProfiles.provisional=provisional.count;
  if(provisional.content){result.blocks.push({role:'system',source:'memory:profile-hints',content:provisional.content});total+=provisional.tokens;}
 }
 // Shadow-only pre-volume note chest: read the exact stored notes instead
 // of delivering their entire source block in every old recap. No API,
 // source writes, permission promotions or changes to the archive.
 if(chestCatalog&&!result.blocked){
  const room=Math.max(0,Math.min(3000,s.budget-total-(result.evidence.composer?.recallReserve??0)));
  const catalog=chestCatalog;
  const selected=sharedResult?.noteChestResult??selectPrevolumeNotes(catalog,{primary:primaryCue,sceneText:options.sceneText,entities,measure:tokens,budget:room,alreadyProfile:result.blocks.find(b=>b.source==='memory:profile-hints')?.content,semantic:linguistic?.prevolumeNotes,preserveContinuity:accepted.length===0});
  result.prevolumeNotes={...catalog.diagnostics,eligible:selected.eligible,selected:selected.selected.length,retained:selected.retained??0,retentionDeferred:selected.retentionDeferred??0,tokens:selected.tokens,selectedSources:selected.sources,coverage:catalog.rows};
  if(selected.content){result.blocks.push({role:'system',source:'memory:prevolume-notes',content:selected.content});total+=selected.tokens;}
 }
 if(living&&!result.blocked&&sceneRecallCandidates.length){
  const placed=placeSceneRecall(result.blocks,sceneRecallCandidates,{measure:tokens,budget:s.budget,reserve:result.evidence.composer?.recallReserve??0});
  result.blocks=placed.blocks;total=placed.total;result.evidence.sceneRecall=placed.diagnostics;
 }
 // Eternal Doctrine is compiled as fixed generation guidance, outside the memory hand.
 // On measured overflow, use the existing composer for a single shared hand.
 // This is a bounded extra pass; no paid request, no mutations to the archive.
 if(living&&!pressureHand&&!result.blocked&&total>s.budget&&options.adaptiveMandatoryBudget===true)return projectMemory(state,rows,legacySummary,query,linguistic,tokens,astral,{...options,deckPressure:true});
 if(total>s.budget&&result.temporalReference)return projectMemory(state,rows,legacySummary,query,linguistic,tokens,astral,{...options,temporalAnchorDisabled:true});
 result.tokens=total;result.optionalBudget=Math.max(0,s.budget-total);
 if(living){const h=result.evidence.homeostasis;h.worldPulse=pulse?.diagnostics.metabolism??null;h.mandatory=total;h.target=s.budget;h.overflow=Math.max(0,total-s.budget);h.protectedOverflow=result.evidence.composer.protectedOverflow;if(h.exactDuplicates||h.lifecycleSaved)result.notes.push('Memory Homeostasis: '+h.exactDuplicates+' exact repeated assertions omitted from projection; lifecycle guidance savings '+h.lifecycleSaved+' tokens. All evidence retained.');}
 if(result.summaryTokens>result.summaryConfig.budget){result.blocked=true;result.notes.push('Summary превышает собственный бюджет. Ничего не урезано молча.');}
 if(s.budget<configuredBudget)result.notes.push('Living Memory: для этого запроса доступно '+s.budget+' из '+configuredBudget+' токенов настроенного бюджета; сохранённые настройки не изменены.');
 if(total>s.budget){
  if(s.mode==='chronicle'&&!living&&options.adaptiveMandatoryBudget===true){result.budget=total;result.notes.push(s.budget<configuredBudget?'Обязательная память превышает доступное место на '+(total-s.budget)+' токенов; защищённые записи не урезаны.':'Бюджет обязательной памяти автоматически увеличен: '+s.budget+' → '+total+' токенов; общий контекст и защищённая история проверяются отдельно.');}
  else {result.blocked=true;result.notes.push(living?'Минимальное обязательное ядро превышает бюджет на '+(total-s.budget)+' токенов после отбора колоды. Лимит не расширен; источники сохранены.':'Обязательная память превышает отдельный бюджет. Ничего не урезано молча.')}
 }
 result.budgetAllocation={configured:configuredBudget,effective:result.budget,mandatory:total,expanded:result.budget>configuredBudget,optional:result.optionalBudget,...(s.budget<configuredBudget?{contextTarget:s.budget,contextOverflow:Math.max(0,total-s.budget)}:{}),...(living?{balance:{foundation:result.evidence.foundation.tokens,foundationBudget:result.evidence.foundation.budget,archive:result.archiveTokens,verified:result.blocks.filter(b=>b.source==='memory:verified'||b.source==='memory:scene-recall').reduce((n,b)=>n+tokens(b.content),0),worldPulse:result.blocks.filter(b=>b.source==='memory:world-pulse').reduce((n,b)=>n+tokens(b.content),0),recallPlanned:result.evidence.composer.recallReserve,projected:total+result.evidence.composer.recallReserve}}:{})};
 // A near-full archive can leave too little room for an actually matched,
 // attributed experience even though the hard budget has not overflowed.
 // Consider the existing budgeted hand once, never a new retrieval route.
 // No gain is accepted at the expense of previously delivered reviewed
 // facts, other fixed layers or selected recall blocks. Explicit protected
 // archive material is not a candidate for this voluntary pressure retry.
 Object.defineProperty(result,psychePressureProof,{value:{facts:representedFactIds,psyche:psycheSelectedIds},enumerable:false});
 const archiveShare=result.archiveTokens/s.budget;
 if(living&&!pressureHand&&!result.blocked&&options.adaptiveMandatoryBudget===true&&psycheConfig.psycheEnabled&&psycheTimeline?.episodes.length&&archiveShare>=.75&&!result.stable?.protectedFull&&!result.stable?.epochProtectedPassages){
  const recall=result.psyche.recall,cap=Math.min(3072,Math.floor(s.budget*.12));
  if(recall.budget<cap&&recall.tokens<cap&&(!recall.budget||recall.resonance.budgetDeferred>0)){
   const desired=selectPsycheFor(cap,result.blocks.filter(b=>b.source!=='memory:psyche').map(b=>b.content));
   if(desired.selected.some(id=>!psycheSelectedIds.includes(id))){
    const retry=projectMemory(state,rows,legacySummary,query,linguistic,tokens,astral,{...options,deckPressure:true});
    const proof=retry[psychePressureProof];
    const preserveBlocks=result.blocks.filter(b=>!b.firstSourceId&&b.source!=='memory:verified'&&b.source!=='memory:psyche');
    const preserved=proof&&[...representedFactIds].every(id=>proof.facts.has(id))&&psycheSelectedIds.every(id=>proof.psyche.includes(id))&&preserveBlocks.every(b=>retry.blocks.some(x=>x.source===b.source&&x.content===b.content))&&result.optional.every(b=>retry.optional.some(x=>x.source===b.source&&x.content===b.content));
    if(!retry.blocked&&preserved&&proof.psyche.some(id=>desired.selected.includes(id)&&!psycheSelectedIds.includes(id))&&retry.tokens+(retry.evidence.composer?.recallReserve??0)<=s.budget){
     retry.evidence.psychePressure={recovered:proof.psyche.filter(id=>!psycheSelectedIds.includes(id)).length,previousTokens:total};
     return retry;
    }
   }
  }
 }
 if(result.skipped.length)result.notes.push('Неподтверждённые тома исключены из замещения; оставшиеся оригиналы должны поместиться в запрос. Удалённые/исключённые источники не восстанавливаются автоматически.');
 if(!entries.length)result.notes.push('Нет утверждённого архива; история не заменяется.');return result;
}
