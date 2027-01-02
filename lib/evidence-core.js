import {sceneMarkerMatches} from '../public/scene-markers.js';
import {bindShadowKey} from './audit-shadow-keys.js';
import {playerMeaningCandidate,meaningQuoteOverlap} from './player-meaning.js';
import {isCreativeStyleSlot,creativeStyleProof,creativeStyleParts,canonicalCreativeSlot} from './creative-continuity.js';
import {classifyCandidate,CATEGORIES as categories,SCOPES as scopes} from './candidate-contract.js';
import {echoReceipt,knownEchoes} from './recap-diagnostics.js';
// Explicit evidence review; matching a quote establishes provenance, not semantic truth.
import {randomUUID,createHash} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {cleanMnemonic} from './mnemonic-constellations.js';
import {evidenceSources,animaStateKey,animaLifecycleEligible,permissionBundleValid,evidenceRefIndex,sameEvidenceRef,selectedEvidenceRow} from './evidence-sources.js';
import {MAX_AUDIT_BATCH,auditFingerprint,parseAuditResponse,sameMemoryAssertion,graphAuditEligible,observationRecoveryEligible} from './astral-auditor.js';
import {isSceneTelemetry} from './memory-layers.js';
import {primaryProse} from './audit-source-packet.js';
import {recapEnvelope} from './recap-envelope.js';
import {echoCandidatesForEntry,collectEchoCandidates,validEchoSource,diaryContaining,diaryProposedAuthor,echoWritingArchive,sameEchoWriting,recoverEchoSpeech,safeEchoDescription,echoReplyCandidate,echoReplyEvidence,privateDisclosureReplyEvidence} from './echoes.js';
import {validDivergenceSource} from './divergence.js';
import {objectStatePair} from './relicarium.js';
import {mirrorIssue,isPsycheSlot,needsPsycheOriginal,patternProofIssue,psycheOnlyEligible} from './psyche-mirror.js';
import {applyQuestionUpdates,lacunaQuestionStatus} from './lacuna.js';
import {profileMarkers,isProfileSlot,profileParts,profileFromVolume,validProfileOriginal,restoreProfileOwner,canonicalProfileSlot} from './npc-profiles.js';
import {nominaProof,restoreNominaPair,sameNamePair,nameConflict,normalizeName,addNominaVariants,nominaMarkerCandidates,readNominaMarkers,shortSpellingPair,addNominaShortSpelling,promoteNominaFullSpelling,validatedNominaAliases} from './nomina.js';
import {sourceTimeline} from './world-pulse/source-timeline.mjs';
import {potentialNamedTransition} from './psyche-marker-hints.js';
import {restoreDisplayQuote} from './auxiliary-display-spaces.js';
import {bindAuditedAwareness,chronosEnabled,awarenessVersion,awarenessAuditTarget,sourceAwarenessOptions,eligibleAwarenessRow,originalAwarenessProof} from './chronos.js';
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const uid=()=>randomUUID().replaceAll('-','');
const now=()=>new Date().toISOString();
const str=(v,max=16000)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail('Invalid evidence text');return v.trim()};
const opt=(v,max=200)=>v==null||v===''?'':str(v,max);
const names=v=>{if(!Array.isArray(v))return [];if(v.length>50)fail('Too many names');return [...new Set(v.map(x=>str(x,200)))]};
const validRow=r=>selectedEvidenceRow(r)&&!r.is_system&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true;
const same=sameEvidenceRef;
const slots=['location','time','weather','atmosphere','scene','condition','relationship','world','object','obligation'];
export function evidenceEnabled(s){if(s.memoryPaused===true)return {genesis:false,anima:false};return {genesis:s.evidenceConfig?.genesis??(s.mode!=='off'),anima:s.evidenceConfig?.anima??(s.mode!=='off')}}
function metadata(a){
 const category=categories.includes(a.category)?a.category:'other',scope=scopes.includes(a.scope)?a.scope:'unknown';
 const slot=opt(a.slot,240);
 // Only a reviewed explicit current-state key may replace an older value. Unknown
 // temporal scope and private facts never take part in latest-value replay.
 if(slot&&(!slots.includes(slot.split(':')[0])||!['anima','unclassified'].includes(a.kind)))fail('Invalid Anima state key');
 if(slot.startsWith('condition:creative-style:')&&!isCreativeStyleSlot({...a,slot,category,scope}))fail('Invalid creative style state key');
 if(slot.startsWith('condition:profile:')&&(!isProfileSlot({slot})||a.kind!=='anima'||category!=='condition'||scope!=='current'||!['observed','learned','impression'].includes(a.profileBasis)))fail('Invalid NPC profile facet');
 return {category,scope,slot,due:opt(a.due,300),hidden:a.hidden===true||category==='secret',knows:names(a.knows),...(['recounted','belief','reported'].includes(a.sourceMode)?{sourceMode:a.sourceMode}:{})};
}
// Repair only a unique, same-message U+0020/U+2800 display-space mismatch.
// The persisted proof remains an exact slice of the active original.
function resolveExtractQuote(row,quote,repair=false){
 if(typeof quote!=='string'||!quote.trim()||quote.length>16000||!validRow(row)||typeof row.mes!=='string')return null;
 return repair?restoreDisplayQuote(row.mes,quote,{normalized:true}):row.mes.includes(quote)?quote:null;
}
// Only volume-owned factual proposals may retain a failed citation for audit.
function pendingCitation(row,quote,ref,range){
 if(!range?.citationRepairs||!validRow(row)||!primaryProse(row).trim()||typeof quote!=='string'||!quote.trim()||quote.length>16000)return null;
 range.citationRepairs.push(ref.id);return quote;
}
async function normalizeSupport(input,primary,refs,read,range=null){
 if(input===undefined||input===null)return [];
 if(!Array.isArray(input)||input.length>7)fail('Up to seven additional source quotations');
 const seen=new Set(),out=[];
 for(const x of input){
  if(!Number.isInteger(x?.message)||x.message<1||x.message>=primary||seen.has(x.message)||range&&(x.message<range.from||x.message>range.to||range.selected&&!range.selected.has(x.message)))fail('Supporting source must be distinct, earlier than primary and inside selected range');
  const ref=refs[x.message-1],row=await read(ref);
  const quote=resolveExtractQuote(row,x.quote,range?.repairSpaces===true)??pendingCitation(row,x.quote,ref,range);if(quote===null)fail('Exact supporting quote absent from source',422);
  seen.add(x.message);out.push({message:x.message,source:{id:ref.id,hash:ref.hash},quote});
 }
 return out.sort((a,b)=>a.message-b.message);
}
// Recovery receipts may repeat exact proof from an already bound row. Validate
// every original, keep one source reference per row, and preserve distinct
// extra original quotes in audit metadata. A later source can only become
// support after an independently validated state/disclosure changes the anchor.
async function mergeRecoverySupport(record,proofs,refs,read,{deferLater=false}={}){
 const primary=refs.findIndex(r=>same(r,record.source))+1;
 const existing=new Map((record.support??[]).map(p=>[refs.findIndex(r=>same(r,p.source))+1,p]));
 const extra=[],later=[];
 for(const p of proofs){
  const ref=refs[p?.message-1];
  if(!Number.isSafeInteger(p?.message)||!ref||typeof p.quote!=='string'||!p.quote.trim()||p.quote.length>16000)return {error:'Recovery support needs an exact selected source'};
  const row=await read(ref);
  if(!validRow(row)||!primaryProse(row).includes(p.quote))return {error:'Recovery support must be exact original prose · #'+p.message};
  if(p.message>primary){
   if(deferLater){later.push(p);continue}
   return {error:'Recovery support is later than the verified primary without a valid state or disclosure anchor · #'+p.message};
  }
  const existingProof=p.message===primary?record.quote:existing.get(p.message)?.quote;
  if(existingProof===undefined)existing.set(p.message,{message:p.message,source:{id:ref.id,hash:ref.hash},quote:p.quote});
  else if(existingProof!==p.quote&&!extra.some(x=>same(x.source,ref)&&x.quote===p.quote))extra.push({message:p.message,source:{id:ref.id,hash:ref.hash},quote:p.quote});
 }
 if(existing.size>7)return {error:'Recovery support exceeds seven distinct earlier sources'};
 const support=[...existing.values()].sort((a,b)=>a.message-b.message);
 const prior=record.auditRevision?.recoverySupportProofs??[];
 const unique=extra.filter(p=>!prior.some(x=>same(x.source,p.source)&&x.quote===p.quote));
 // Keep evidence metadata bounded; never silently lose a reviewed distinct quote.
 if(prior.length+unique.length>14)return {error:'Recovery supplementary original proof limit'};
 const next={...record,support,...(unique.length?{auditRevision:{...record.auditRevision,recoverySupportProofs:[...prior,...unique]}}:{})};
 await recheckBundle(next,refs,read);
 return {record:next,later};
}
async function recheckBundle(f,refs,read,{allowCitationRepair=false}={}){
 if(f.citationRepair?.length&&!allowCitationRepair)fail('Citation requires independent original proof',422);
 const bundle=evidenceSources(f);if(!bundle.length)fail('Missing evidence source',409);
 const seen=new Set(),map=new Map(),unique=evidenceRefIndex(refs);let primary=-1;
 for(const [i,x] of bundle.entries()){
  if(!same(unique.get(x.source?.id),x.source))fail('Source changed or ambiguous',409);
  const at=refs.findIndex(r=>same(r,x.source));if(at<0||seen.has(at)||i&&at>=primary)fail('Source changed',409);
  if(!i)primary=at;seen.add(at);const row=await read(refs[at]);
  if(!validRow(row)||typeof x.quote!=='string'||!x.quote.trim()||!row.mes.includes(x.quote)&&!(allowCitationRepair&&f.citationRepair?.includes(x.source.id)))fail('Source changed',409);
  if(f.kind!=='unclassified'&&f.category==='divergence'&&!validDivergenceSource(f,row,x.quote))fail('Divergence requires original evidence for every source',422);
  map.set(x.source.id,{row,hash:refs[at].hash,index:at});
 }
 for(const p of f.permissionProof??[])if(p.reply===true&&!map.has(p.source?.id)){
  const at=primary+1,ref=refs[at];
  if(!same(ref,p.source)||!same(unique.get(p.source?.id),p.source))fail('ECHO reply source changed',409);
  map.set(ref.id,{row:await read(ref),hash:ref.hash,index:at});
 }
 if(!permissionBundleValid(f,map))fail('Knowledge permission proof changed or no longer belongs to evidence bundle',409);
 return primary;
}
// Nomina records spelling conventions, not assertions of identity. A
// redundant bilingual first-name spelling may be acknowledged without adding
// an entity or an identity link. Both languages must match the
// same unique existing pair; genuinely competing names remain blocked.
async function nominaTimelineRows(refs,read){
 const rows=[];
 for(let i=0;i<refs.length;i+=32)rows.push(...await Promise.all(refs.slice(i,i+32).map(read)));
 return rows;
}
async function coveredNominaSpelling(c,s,refs,read,proposals=[]){
 if(c.kind!=='entity'||!c.nominaProof||c.nominaProof.variantOnly||c.nominaProof.variants?.length||c.hidden||c.knows?.length||!c.entity||c.entity.aliases_en?.length||c.entity.aliases_ru?.length)return null;
 const pair=c.entity,overlaps=s.entities.filter(e=>sameNamePair(e,pair)||nameConflict(e,pair));
 if(overlaps.length!==1)return null;
 const known=overlaps[0];
 if(!known.id)return null;
 if(!sameNamePair(known,pair)){
  const promotion=shortSpellingPair(pair,known);
  if(!shortSpellingPair(known,pair)&&!promotion)return null;
  if(promotion&&(!known.source||!known.nominaProof||known.canonicalByUser||known.aliases_en?.length||known.aliases_ru?.length||(known.aliasProofs?.length??0)>78))return null;
  if(promotion&&s.entities.some(e=>e!==known&&nameConflict(e,known)))return null;
  // A second plausible full name must not disappear merely because it has
  // not been admitted to the registry yet.
  const competing=[...proposals,...s.candidates,...s.evidenceQuarantine].some(x=>x.id!==c.id&&x.kind==='entity'&&x.entity&&!x.nominaProof?.variantOnly&&!x.hidden&&!x.knows?.length&&x.audit?.status!=='reject'&&!sameNamePair(x.entity,known)&&(nameConflict(x.entity,pair)||promotion&&nameConflict(x.entity,known)));
  if(competing)return null;
 }
 try{
  const primary=await recheckBundle(c,refs,read),row=await read(refs[primary]);
  if(!nominaProof(row,{...pair,quote:c.quote,ruQuote:c.nominaProof.ruQuote}))return null;
  if(known.source){
   const at=await recheckBundle(known,refs,read);
   if(shortSpellingPair(pair,known)){
    const rows=await nominaTimelineRows(refs,read),timeline=sourceTimeline(rows);
    if(at>=primary||!timeline.current[at]||!timeline.current[primary])return null;
   }
   if(known.nominaProof&&!nominaProof(await read(refs[at]),{en:known.en,ru:known.ru,quote:known.quote,ruQuote:known.nominaProof.ruQuote}))return null;
  }else if(!known.canonicalByUser)return null;
 }catch{return null}
 return known;
}
// Variant-only proof is an attribution to a separately reviewed canonical
// pair, never a second entity or a rename. Recheck both immutable sources.
async function reviewedNominaVariantTarget(c,s,refs,read){
 if(c?.kind!=='entity'||!c.nominaProof?.variantOnly||c.hidden||c.knows?.length)return null;
 const matches=s.entities.filter(e=>sameNamePair(e,c.entity));
 if(matches.length!==1)return null;
 const owner=matches[0];
 if(!owner.id||owner.nominaProof?.variantOnly||s.entities.some(e=>e!==owner&&nameConflict(e,owner)))return null;
 try{
  const at=await recheckBundle(c,refs,read),row=await read(refs[at]);
  const proof=nominaProof(row,{...c.entity,quote:c.quote,ruQuote:c.nominaProof.ruQuote,variants:c.nominaProof.variants,variantOnly:true});
  if(!proof)return null;
  if(owner.source){
   const n=await recheckBundle(owner,refs,read),source=await read(refs[n]);
   if(source.is_hidden||source.extra?.type==='narrator'||owner.nominaProof&&!nominaProof(source,{...owner,quote:owner.quote,ruQuote:owner.nominaProof.ruQuote}))return null;
  }else if(owner.canonicalByUser!==true)return null;
  return {owner,proof};
 }catch{return null}
}
function consolidateNomina(known,c,approval){
 const promotion=shortSpellingPair(c.entity,known);
 const added=promotion?promoteNominaFullSpelling(known,c,approval):addNominaShortSpelling(known,c);
 return promotion?'Reviewed bilingual full spelling promoted on existing name card; original short spelling preserved':added?'Bilingual short spelling stored on existing name card; no identity merge':'Already covered bilingual spelling; no identity merge';
}
async function profileReviewRegistry(c,entities,refs,read){
 const p=profileParts(c)??creativeStyleParts(c);if(!p)return [];
 const key=n=>String(n??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim().toLowerCase();
 const registry=[];
 for(const e of entities){
  // Other cards must still participate in ambiguity checks. Do not use an
  // unverified canonical spelling to bridge the proposed owner.
  if(![e.en,e.ru,...(e.aliasProofs??[]).filter(v=>v.shortPair).map(v=>v.name)].some(n=>key(n)===key(p.owner))){registry.push({...e,verifiedShortAliases:[]});continue}
  if(!e.source){if(e.canonicalByUser===true)registry.push(e);continue}
  try{
   const at=await recheckBundle(e,refs,read),row=await read(refs[at]);
   if(!e.nominaProof||!nominaProof(row,{en:e.en,ru:e.ru,quote:e.quote,ruQuote:e.nominaProof.ruQuote}))continue;
   let verifiedShortAliases=[];
   if(e.aliasProofs?.some(v=>v.shortPair)){
    const rows=await nominaTimelineRows(refs,read),timeline=sourceTimeline(rows),map=new Map(refs.map((r,i)=>[r.id,{row:rows[i],hash:r.hash,index:i}]));
    if(!timeline.current[at])continue;
    verifiedShortAliases=validatedNominaAliases(e,map,timeline).aliasProofs.filter(v=>v.shortPair).map(v=>v.name);
   }
   registry.push({...e,verifiedShortAliases});
  }catch{/* stale pair cannot establish a bilingual bridge */}
 }
 return registry;
}
async function normalize(a,refs,read,range=null){
 const pending=a?.kind==='unclassified'&&range?.repairSpaces===true;
 if(!a||!pending&&!['genesis','anima','entity'].includes(a.kind))fail('Unknown evidence kind');
 if(!Number.isInteger(a.message)||a.message<1||a.message>refs.length)fail('Invalid source message');
 const ref=refs[a.message-1],row=await read(ref);
 // Do not trim source quotes; whitespace is part of the proof.
 if(a.kind==='entity'&&a.nomina===true&&range?.repairSpaces===true){
  a=restoreNominaPair(row,a);if(!a)fail('Nomina requires exact bilingual canonical name hints in recap and original prose');
 }
 const meta=metadata(a);
 if(range?.citationRepairs&&(!['genesis','anima','unclassified'].includes(a.kind)||['quote','divergence'].includes(meta.category)))range={...range,citationRepairs:null};
 // The recap's own ECHO line must not compete with the original dialogue.
 // Keep the existing rejection path for recap-only and missing citations.
 const repair=a.nomina!==true&&range?.repairSpaces===true;
 const originalEcho=meta.category==='quote'&&repair?resolveExtractQuote({...row,mes:primaryProse(row)},a.quote,true):null;
 let quote=originalEcho??resolveExtractQuote(row,a.quote,repair)??pendingCitation(row,a.quote,ref,range);if(quote===null)fail('Exact quote absent from source',422);
 if(meta.category==='quote'&&repair)quote=recoverEchoSpeech(row,quote)??quote;
 if(meta.category==='quote'&&diaryContaining(row,quote)&&!meta.hidden){const author=diaryProposedAuthor(row,quote);meta.hidden=true;meta.knows=author?[author]:[];}
 if(isProfileSlot({slot:meta.slot})&&!validProfileOriginal({slot:meta.slot},row,quote)&&!(a.profile&&range?.repairSpaces&&recapEnvelope(row.mes)?.text.includes(quote)))fail('NPC profile requires exact original source or reviewed recap locator',422);
 if(!pending&&meta.category==='quote'&&!validEchoSource({...a,...meta,quote},row))fail('Echo requires exact short original words, not recap or metadata',422);
 if(!pending&&meta.category==='divergence'&&!validDivergenceSource({...a,...meta,quote},row))fail('Divergence requires an established main-timeline historical change with original evidence',422);
 const entity=a.kind==='entity'?{en:str(a.en,200),ru:str(a.ru,200),aliases_en:names(a.aliases_en),aliases_ru:names(a.aliases_ru)}:null;
 if(entity&&meta.hidden)fail('Secret identity must be a HIDDEN Genesis fact; public entity registry cannot carry it');
 const spelling=entity&&a.nomina===true?nominaProof(row,a):null;if(entity&&a.nomina===true&&(!spelling||meta.knows.length||meta.scope!=='current'))fail('Nomina requires exact bilingual canonical name hints in recap and original prose');if(spelling){entity.en=normalizeName(entity.en);entity.ru=normalizeName(entity.ru);entity.aliases_en=[];entity.aliases_ru=[];}
 const record={kind:a.kind,text:entity?entity.en+' / '+entity.ru:str(a.text),quote,source:{id:ref.id,hash:ref.hash},message:a.message,...meta,...(entity?{entity}:{}),...(spelling?{nominaProof:spelling}:{}),...(isProfileSlot({slot:meta.slot})?{profileBasis:a.profileBasis,profileOwner:str(a.profileOwner,80)}:{}),createdAt:now()};
 if(pending){
  const hint=a.classification;
  if(!hint||typeof hint.kind!=='string'||typeof hint.category!=='string'||!range.allowedKinds?.length)fail('Missing classification request',422);
  record.classification={kind:hint.kind.slice(0,80),category:hint.category.slice(0,80),needsSubject:hint.needsSubject===true,allowedKinds:range.allowedKinds};
 }
 if(entity&&a.support?.length)fail('Entity proposals use one explicit source');
 const echoDescription=repair&&record.category==='quote'?safeEchoDescription(record.text):record.text;
 const echoNarrowed=echoDescription!==record.text;if(echoNarrowed)record.text=echoDescription;
 if(!entity){const support=await normalizeSupport(a.support,a.message,refs,read,range);if(support.length)record.support=support;if(!pending&&record.category==='divergence')for(const x of support)if(!validDivergenceSource(record,await read(refs[x.message-1]),x.quote))fail('Divergence support must be original prose',422);const m=cleanMnemonic(echoNarrowed?null:a.resonance,record);if(m.value)record.resonance=m.value;if(m.issues.length)record.resonanceWarnings=m.issues}
 if(range?.citationRepairs?.length)record.citationRepair=[...new Set(range.citationRepairs)];
 return record;
}
// Only a model-origin recovery of a scheduled current obligation whose sole
// primary citation is already marked invalid can correct a nearby locator.
// This does not allow moving approved history, adding audiences, merging
// obligations, or choosing a source from another volume or timeline.
export function primaryObligationRepairEligible(c){return !!(c?.origin==='model'&&c.recoveryPending===true&&c.kind==='anima'&&c.category==='obligation'&&c.scope==='current'&&typeof c.due==='string'&&c.due.trim()&&c.volumeId&&c.citationRepair?.length===1&&c.citationRepair[0]===c.source?.id&&!c.support?.length&&!c.permissionProof?.length&&!c.historyOnly&&!c.lifecycle&&!c.sourceMode&&!c.sourceBasis);}
async function repairObligationPrimary(c,item,s,refs,read,primary){
 const p=item.primaryRepairProof,index=p?.message-1;
 if(!primaryObligationRepairEligible(c)||item.decision!=='approve'||!Number.isInteger(index)||index<0||index>=primary||primary-index>2||typeof p.quote!=='string'||!p.quote.trim()||p.quote.length>16000||['originalProof','classification','scopeCorrection','scopeProof','observationOnly','disclosureProof','citationProofs','replacement','historyOnly','lifecycle','stateProof','sourceBasis','consolidateWith','supportProof','uncertainty'].some(k=>item[k]!==undefined))return null;
 const volume=s.volumes.find(v=>v.id===c.volumeId),ref=refs[index];
 if(!volume?.source.some(r=>same(r,ref))||!volume.source.some(r=>same(r,c.source))||!same(evidenceRefIndex(refs).get(ref?.id),ref)||primaryProse(await read(refs[primary])).includes(c.quote))return null;
 for(let i=index;i<=primary;i++){const row=await read(refs[i]);if(!validRow(row)||!row.is_user&&row.mes?.includes('SC_WORLD_DELTA')&&/"op"\s*:\s*"BRANCH"/u.test(row.mes))return null;}
 if(!primaryProse(await read(ref)).includes(p.quote))return null;
 const {citationRepair,...rest}=c,next={...rest,message:p.message,source:{id:ref.id,hash:ref.hash},quote:p.quote,auditRevision:{...c.auditRevision,previousSource:c.source,previousMessage:primary+1,previousQuote:c.quote,primaryRepairProof:{message:p.message,source:{id:ref.id,hash:ref.hash},quote:p.quote},reason:item.reason}};
 try{await recheckBundle(next,refs,read)}catch{return null}return next;
}
async function repairCandidateCitations(c,proofs,refs,read){
 const required=new Set(c.citationRepair??[]);
 if(!required.size||!Array.isArray(proofs)||proofs.length!==required.size)return null;
 const supplied=new Map(),previous=[];
 for(const p of proofs){
  if(!Number.isInteger(p?.message)||p.message<1||p.message>refs.length||typeof p.quote!=='string'||!p.quote.trim()||p.quote.length>16000)return null;
  const ref=refs[p.message-1],source=evidenceSources(c).find(x=>same(x.source,ref));
  if(!source||!required.has(ref.id)||supplied.has(ref.id)||!primaryProse(await read(ref)).includes(p.quote))return null;
  supplied.set(ref.id,p.quote);previous.push({source:source.source,quote:source.quote,message:p.message});
 }
 const {citationRepair,...rest}=c;
 const repaired={...rest,quote:supplied.get(c.source.id)??c.quote,...(c.support?.length?{support:c.support.map(x=>({...x,quote:supplied.get(x.source.id)??x.quote}))}:{}),auditRevision:{...c.auditRevision,previousCitations:previous}};
 try{await recheckBundle(repaired,refs,read)}catch{return null}
 return repaired;
}
// A recap can identify a candidate, but only a verified excerpt from the
// same original can repair its citation. Never change identity or audience.
export async function quarantineSources(c,refs,read,{pending=false}={}){
 if(pending?(!c||!['genesis','anima'].includes(c.kind)||!isPsycheSlot(c)&&!isProfileSlot(c)&&!c.citationRepair?.length):c?.audit?.status!=='quarantine')fail('Запись недоступна для подтверждения',409);
 const primary=await recheckBundle(c,refs,read,{allowCitationRepair:true});
 const missing=[];
 for(const x of evidenceSources(c)){
  const index=refs.findIndex(r=>same(r,x.source)),row=await read(refs[index]);
  // Nomina deliberately uses the English recap AND a separate Russian proof.
  if(c.kind==='entity'&&c.nominaProof&&index===primary){
   if(!nominaProof(row,{...c.entity,quote:c.quote,ruQuote:c.nominaProof.ruQuote,variants:c.nominaProof.variants,variantOnly:c.nominaProof.variantOnly}))fail('Name proof changed',422);
   continue;
  }
  const text=primaryProse(row);
  if(!c.citationRepair?.includes(x.source.id)&&text.includes(x.quote))continue;
  if(!text.trim()||!['genesis','anima'].includes(c.kind)||['quote','divergence'].includes(c.category))fail('Нужна точная цитата из оригинала. Верни запись для редактирования.',422);
  missing.push({id:x.source.id,message:index+1,text});
 }
 return {primary,missing};
}
// State changes must be anchored to the new primary source, preserving the old
// primary and its earlier supporting evidence. No recap or display metadata can certify a change.
// Non-obligation cutaway states do not acquire ordinary current-state
// replay. They may retain a historical observation with unknown later fate,
// only from its own exact, explicitly marked parallel original. Never treat
// its result as established, advance its source, or change its scope.
function parallelHistoryCandidate(c){
 return c?.kind==='anima'&&c.scope==='meanwhile'&&!!c.slot&&!animaLifecycleEligible(c)&&!isSceneTelemetry(c);
}
function parallelHistoryProof(c,item,row,primary){
 const p=item?.stateProof;
 if(!parallelHistoryCandidate(c)||!c.hidden||item.privacy!=='restricted'||item.historyOnly!==true||item.lifecycle!=='unknown'||typeof item.replacement!=='string'||!item.replacement.trim()||typeof item.uncertainty!=='string'||!item.uncertainty.trim()||p?.message!==primary+1||typeof p.quote!=='string'||!p.quote.trim()||p.quote.length>16000||!validRow(row)||row.is_hidden||row.extra?.type==='narrator')return false;
 const prose=primaryProse(row),at=prose.indexOf(p.quote);
 if(at<0||prose.indexOf(p.quote,at+1)>=0)return false;
 let parallel=false;
 for(const m of sceneMarkerMatches(prose,/(?:^|\n)\s*\[(MEANWHILE|FLASHBACK|DREAM|ALTERNATE|INTERLUDE)(?:[ \u2800]*[-–—:]?[ \u2800]*(END))?[^\]\r\n]*\]/giu)){
  if(m.index>=at)break;
  if(m[1].toUpperCase()==='MEANWHILE')parallel=!m[2];else return false;
 }
 // The exact proof must not include the cutaway's end or another scene.
 if(!parallel||/\[(?:MEANWHILE|FLASHBACK|DREAM|ALTERNATE|INTERLUDE)[^\]]*\]/iu.test(p.quote))return false;
 return true;
}
export async function advanceAnimaSource(c,approved,item,refs,read){
 if(!animaLifecycleEligible(c)||!item.replacement||c.scope==='meanwhile'&&item.historyOnly!==true){
  const primary=refs.findIndex(r=>same(r,c?.source));
  if(primary>=0&&parallelHistoryProof(c,item,await read(refs[primary]),primary))return {...approved,quote:item.stateProof.quote,auditRevision:{...approved.auditRevision,stateProof:{source:c.source,message:primary+1,quote:item.stateProof.quote},previousQuote:c.quote}};
  return null;
 }
 const old=refs.findIndex(r=>same(r,c.source)),p=item.stateProof;
 if(old<0||!p||!Number.isInteger(p.message)||p.message<1||p.message>refs.length||typeof p.quote!=='string'||!p.quote.trim()||p.quote.length>16000)return null;
 const ref=refs[p.message-1],row=await read(ref);if(!validRow(row)||!primaryProse(row).includes(p.quote))return null;
 // A historical account with unknown later fate can be proved by an
 // earlier source already attached to the candidate. It is not a later
 // state transition: keep the original anchor and all existing support.
 if(p.message<old+1){
  if(item.historyOnly!==true||item.lifecycle!=='unknown'||!(c.support??[]).some(x=>same(x.source,ref)))return null;
  return {...approved,auditRevision:{...approved.auditRevision,stateProof:{source:{id:ref.id,hash:ref.hash},message:p.message,quote:p.quote}}};
 }
 if(p.message===old+1)return {...approved,quote:p.quote,auditRevision:{...approved.auditRevision,stateProof:{source:c.source,message:p.message,quote:p.quote},previousQuote:c.quote}};
 const support=[...(c.support??[]),{message:old+1,source:c.source,quote:approved.quote}];if(support.length>7)return null;
 const next={...approved,message:p.message,source:{id:ref.id,hash:ref.hash},quote:p.quote,support,auditRevision:{...approved.auditRevision,previousSource:c.source,previousMessage:old+1,stateProof:{source:{id:ref.id,hash:ref.hash},message:p.message,quote:p.quote}}};
 await recheckBundle(next,refs,read);return next;
}

// An exact source quote is a provenance check, not a semantic witness. The
// narrow presence-only gate below rejects obvious empty recipient proofs;
// all other substantive audience judgments still require the independent audit.
const originalPermissionRow=r=>validRow(r)&&eligibleAwarenessRow(r);
const audienceText=s=>String(s??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim().toLowerCase();
const presenceOnly=/^(?:[\p{L}.'’ -]{1,80}) (?:entered|arrived(?: at)?|stood(?: in)?|was(?: standing)? in|walked into|sat(?: down)? in|was present in) (?:the |a )?(?:room|hall|hallway|doorway|kitchen|office|classroom|house|building|corridor)[.!]?$/iu;
const placeClaim=/\b(?:entered|arrived|stood|standing|walked into|sat|present|room|hallway|doorway)\b/iu;
const audienceProofIssue=(p,c)=>presenceOnly.test(audienceText(p.quote))&&!(c.category==='location'||placeClaim.test(c.text)&&audienceText(c.text).includes(audienceText(p.name)))?'mere presence does not prove awareness of the assertion':null;
async function auditedPermissions(c,item,refs,read,{publicRepair=false,partialEcho=false}={}){
 if(!['genesis','anima'].includes(c.kind)||!c.hidden||!Array.isArray(item.confirmedKnows)||!Array.isArray(item.permissionProof))return null;
 const names=item.confirmedKnows;
 if(names.length>50||new Set(names).size!==names.length||names.some(n=>typeof n!=='string'||!n.trim()||n.length>200||!partialEcho&&!publicRepair&&!c.knows.includes(n))||item.permissionProof.length!==names.length)return null;
 const sources=evidenceSources(c),seen=new Set(),proof=[];
 for(const p of item.permissionProof){
  if(!p||!names.includes(p.name)||seen.has(p.name)||!Number.isInteger(p.message)||typeof p.quote!=='string'||!p.quote.trim()||p.quote.length>16000||partialEcho&&!c.knows.includes(p.name)){if(partialEcho)continue;return null;}
  const ref=refs[p.message-1];if(!ref){if(partialEcho)continue;return null;}
  const primary=refs.findIndex(r=>same(r,c.source)),direct=sources.some(x=>same(x.source,ref));
  const row=await read(ref);
  const reply=!direct&&primary>=0&&p.message===primary+2&&c.knows.includes(p.name)&&same(evidenceRefIndex(refs).get(ref.id),ref)&&(echoReplyEvidence(c,await read(refs[primary]),row,p.quote)||privateDisclosureReplyEvidence(c,await read(refs[primary]),row,p.quote,p.name));
  if(!direct&&!reply||!originalPermissionRow(row)||audienceProofIssue(p,c)||!originalAwarenessProof(row,p.name,p.quote)){if(partialEcho)continue;return null;}
  const original=primaryProse(row);
  if(!original.includes(p.quote)){if(partialEcho)continue;return null;}
  seen.add(p.name);proof.push({name:p.name,message:p.message,quote:p.quote,source:{id:ref.id,hash:ref.hash},...(reply?{reply:true}:{})});
 }
 const confirmed=partialEcho?names.filter(n=>seen.has(n)):names;
 return {...c,knows:[...confirmed],unconfirmedKnows:c.knows.filter(n=>!confirmed.includes(n)),permissionProof:proof};
}
// Protect a verified restricted assertion across Genesis/Anima/quote
// categories. Exact primary/source bundle anchors only; never apply a
// message-wide restriction from a nearby unrelated private passage.
async function restrictedSourceConflict(f,facts,refs,read){
 if(!['genesis','anima'].includes(f.kind))return false;
 for(const old of facts){
  if(old.id===f.id||old.hidden!==true||old.scope!==f.scope||!['genesis','anima'].includes(old.kind))continue;
  const sameClaim=audienceText(old.text)===audienceText(f.text);
  const common=evidenceSources(f).some(x=>evidenceSources(old).some(y=>same(x.source,y.source)&&audienceText(x.quote)&&audienceText(x.quote)===audienceText(y.quote)));
  if(!common&&!(sameClaim&&same(old.source,f.source)))continue;
  if(f.hidden===true&&(f.knows??[]).every(n=>(old.knows??[]).includes(n)))continue;
  // Stale records cannot impose a restriction on a changed selected source.
  try{await recheckBundle(old,refs,read)}catch{continue}
  return true;
 }
 return false;
}
const sameAudience=(a,b)=>!!a.hidden===!!b.hidden&&JSON.stringify([...(a.knows??[])].sort())===JSON.stringify([...(b.knows??[])].sort());
const sameBundle=(a,b)=>a.quote===b.quote&&JSON.stringify(a.support??[])===JSON.stringify(b.support??[])&&JSON.stringify(a.permissionProof??[])===JSON.stringify(b.permissionProof??[]);
const identicalReviewedAssertion=(x,c)=>x.id!==c.id&&auditFingerprint({...x,id:c.id})===auditFingerprint(c)&&JSON.stringify(x.resonance??null)===JSON.stringify(c.resonance??null)&&JSON.stringify(x.individualAwareness??[])===JSON.stringify(c.individualAwareness??[]);
const duplicate=(s,c)=>[...s.candidates,...s.facts].some(x=>x.id!==c.id&&x.kind===c.kind&&(x.text===c.text||x.category==='quote'&&c.category==='quote'&&x.quote===c.quote)&&same(x.source,c.source)&&x.slot===c.slot&&x.scope===c.scope&&sameAudience(x,c)&&sameBundle(x,c)&&(c.kind!=='entity'||JSON.stringify(x.entity)===JSON.stringify(c.entity)&&(!x.nominaProof?.variantOnly&&!c.nominaProof?.variantOnly||x.nominaProof?.variants?.[0]?.lang===c.nominaProof?.variants?.[0]?.lang&&x.nominaProof?.variants?.[0]?.name===c.nominaProof?.variants?.[0]?.name)));
const digest=refs=>createHash('sha256').update(JSON.stringify(refs.map(r=>[r.id,r.hash]))).digest('hex');
// Candidate-level eligibility failures do not imply that the model failed
// to scan its input. Preserve their diagnostics without rescheduling paid work.
// Unknown/schema failures and batches without any usable result remain conservative.
function terminalProposalRejection(r,c){
 return r.status==='rejected'&&r.kind==='genesis'&&Number.isInteger(r.message)&&r.message>=c.from&&r.message<=c.to&&(!Array.isArray(c.selectedMessages)||c.selectedMessages.includes(r.message))&&[
  'Divergence requires an established main-timeline historical change with original evidence',
  'Divergence support must be original prose',
  'Echo requires exact short original words, not recap or metadata'
 ].includes(r.reason);
}
const extractionReject=r=>r.status==='rejected'||r.status==='ask-rejected';
const usableExtractionResult=r=>r.status==='candidate'||r.status==='ignored';
function unresolvedExtractionFailures(c){
 if(!Array.isArray(c.extractionResults))return null;
 const rows=c.extractionResults,failed=rows.filter(extractionReject);
 if(!failed.length||!rows.some(usableExtractionResult))return null;
 return failed.filter(r=>!terminalProposalRejection(r,c));
}
// A rejected citation with a known primary source can be retried locally.
// Invalid optional support is not evidence that unrelated rows were unscanned.
// An entirely failed or unclassified batch remains incomplete.
function localExtractionFailures(c){
 if(!c.incomplete)return null;
 const failed=unresolvedExtractionFailures(c);
 if(failed?.length===0)return new Set();
 if(c.bundled||!failed?.length)return null;
 const rows=c.extractionResults;
 if(!rows.some(r=>r.status==='candidate'&&['genesis','anima'].includes(r.kind)))return null;
 const selected=Array.isArray(c.selectedMessages)?new Set(c.selectedMessages):null;
 if(failed.some(r=>r.status!=='rejected'||!['genesis','anima'].includes(r.kind)||!Number.isInteger(r.message)||r.message<c.from||r.message>c.to||selected&&!selected.has(r.message)||!['Exact quote absent from source','Supporting source must be distinct, earlier than primary and inside selected range'].includes(r.reason)))return null;
 return new Set(failed.map(r=>r.message));
}
// Every intact archived volume remains eligible until its layers are covered.
export function planEvidenceExtractions(s,refs){
 const plans=[],enabled=evidenceEnabled(s);
 if(s.mode!=='chronicle'||s.memoryPaused||!enabled.genesis&&!enabled.anima)return plans;
 const positions=new Map(),duplicates=new Set();
 refs.forEach((r,i)=>{if(positions.has(r.id))duplicates.add(r.id);else positions.set(r.id,i)});
 const kind=enabled.genesis&&enabled.anima?'both':enabled.genesis?'genesis':'anima';
 for(const v of s.volumes){
  if(!v?.source?.length)continue;
  const begin=positions.get(v.source[0].id);
  if(!Number.isInteger(begin)||begin+v.source.length>refs.length-(s.recent??0)||!v.source.every((r,i)=>!duplicates.has(r.id)&&same(r,refs[begin+i])))continue;
  const last=begin+v.source.length,genesis=new Set(),anima=new Set(),attemptedGenesis=new Set(),attemptedAnima=new Set();
  for(const c of s.evidenceChecks??[]){
   if(c.from<begin+1||c.to>last||c.from>c.to||(v.evidenceRetry===true?c.volumeId!==v.id:c.volumeId&&c.volumeId!==v.id)||!['both','genesis','anima'].includes(c.kind)||c.signature!==digest(refs.slice(c.from-1,c.to)))continue;
   // An incomplete exact-source checkpoint is NOT coverage. It is, however,
   // durable evidence of a previous extraction attempt. Do not automatically
   // pay for this range again, even after a reload or a partial slice.
   const local=localExtractionFailures(c);
   const selected=Array.isArray(c.selectedMessages)?new Set(c.selectedMessages):null;
   for(let n=c.from;n<=c.to;n++){
    if(selected&&!selected.has(n))continue;
    const incomplete=c.incomplete===true&&(!local||local.has(n));
    if(c.kind!=='anima')(incomplete?attemptedGenesis:genesis).add(n);
    if(c.kind!=='genesis')(incomplete?attemptedAnima:anima).add(n);
   }
  }
  const covered=n=>(!enabled.genesis||genesis.has(n))&&(!enabled.anima||anima.has(n));
  const manualOnly=n=>v.evidenceRetry===true||enabled.genesis&&!genesis.has(n)&&attemptedGenesis.has(n)||enabled.anima&&!anima.has(n)&&attemptedAnima.has(n);
  let from=begin+1;
  while(from<=last){
   while(from<=last&&covered(from))from++;
   if(from>last)break;
   const retry=manualOnly(from);
   let to=from;while(to<last&&to-from<199&&!covered(to+1)&&manualOnly(to+1)===retry)to++;
   plans.push({volume:v.id,from,to,signature:digest(refs.slice(from-1,to)),kind,...(retry?{manualOnly:true}:{})});from=to+1;
  }
 }
 return plans;
}
export function planEvidenceExtraction(s,refs){return planEvidenceExtractions(s,refs)[0]??null}
// Review display follows current story positions, not audit insertion time.
// Deleted or ambiguous sources remain visible at the end, without guessing.
export function newestEvidenceForReview(memory,refs){
 const positions=new Map();
 refs.forEach((r,i)=>{if(r?.id)positions.set(r.id,positions.has(r.id)?-1:i)});
 const position=c=>positions.get(c.source?.id)??-1;
 const newest=records=>[...(records??[])].sort((a,b)=>position(b)-position(a));
 return {...memory,candidates:newest(memory.candidates),evidenceQuarantine:newest(memory.evidenceQuarantine)};
}
// Source-bound resumable Nomina scan. Completed extraction is independent
// from audit completion. Never treat changed or shifted ranges as covered.
export function planNominaBackfill(s,refs){
 const ranges=[],unavailable=[];
 const enabled=evidenceEnabled(s);
 if(s.mode!=='chronicle'||s.memoryPaused||!enabled.genesis&&!enabled.anima)return {ranges,unavailable};
 const positions=new Map(refs.map((r,i)=>[r.id,i]));
 for(const v of s.volumes){
  if(!v.source?.length){unavailable.push(v.id);continue}
  const start=positions.get(v.source[0].id),end=start+v.source.length;
  if(!Number.isInteger(start)||end>refs.length-s.recent||!v.source.every((r,i)=>same(r,refs[start+i]))){unavailable.push(v.id);continue}
  const covered=new Set();
  for(const c of s.evidenceChecks??[]){
   if(c.incomplete===true||c.kind!=='nomina'||c.volumeId!==v.id||!Number.isInteger(c.from)||!Number.isInteger(c.to)||c.from<start+1||c.to>end||c.from>c.to||c.signature!==digest(refs.slice(c.from-1,c.to)))continue;
   for(let i=c.from;i<=c.to;i++)covered.add(i);
  }
  let from=start+1;while(from<=end&&covered.has(from))from++;
  if(from>end)continue;
  let to=from;while(to<end&&to-from<199&&!covered.has(to+1))to++;
  ranges.push({volume:v.id,from,to});
 }
 return {ranges,unavailable};
}
// Exact public duplicates can be rescued locally, but a rejected assertion,
// changed source, private permission or uncertain state still needs review.
export function planExactRescue(s){
 const ready=[];
 if(!evidenceEnabled(s).genesis)return ready;
 const publicGenesis=f=>!f.citationRepair?.length&&f.kind==='genesis'&&f.scope==='current'&&f.hidden===false&&!f.knows?.length&&!f.uncertainty&&!f.historyOnly&&!f.sourceBasis&&!f.sourceMode;
 for(const c of (s.evidenceQuarantine??[])){
  if(ready.length>=30)break;
  if(c.audit?.status!=='quarantine'||c.origin!=='model'||!publicGenesis(c))continue;
  const existing=(s.facts??[]).find(f=>f.id!==c.id&&publicGenesis(f)&&sameMemoryAssertion(f,c)&&sameBundle(f,c));
  if(existing)ready.push({candidate:c.id,existing:existing.id});
 }
 return ready;
}
// Free, deterministic maintenance. Never move a candidate into a paid queue
// or create knowledge from a quarantine reason. A name-overlap repair uses
// the same source-bound proof and ambiguity checks as the explicit action.
// Some independently rejected proposals are redundant by construction.
// Keep their full record in the ledger rather than spending another request.
// The source must still prove the exact existing annotation or name marker.
const rejectedRedundancy=c=>c?.origin==='model'&&c.audit?.status==='reject'&&c.kind==='genesis'&&c.scope==='current'&&c.hidden===true&&!c.support?.length&&(c.category==='condition'||c.category==='secret'&&/disclosed the real name of |^The real name of /u.test(c.text));
async function redundantRejectedReason(c,refs,read){
 if(!rejectedRedundancy(c))return null;
 try{
  const at=await recheckBundle(c,refs,read),row=await read(refs[at]);
  if(c.category==='condition'&&psycheOnlyEligible({...c,kind:'anima',slot:'condition:psyche:legacy:observation'},row))return 'Already rejected as a fact; exact owner-specific annotation remains in Psyche';
  if(c.category!=='secret')return null;
  const entry={message:at+1,row},next=refs[at+1]?{message:at+2,row:await read(refs[at+1])}:null;
  const markers=[...readNominaMarkers(entry,null),...(next?readNominaMarkers(next,entry):[])];
  const marker=markers.find(n=>n.message===at+1&&n.kind==='real-name'&&n.canonical===n.variant&&n.quote===c.quote&&n.hidden&&n.scope===c.scope&&JSON.stringify([...n.knows].sort())===JSON.stringify([...c.knows].sort())&&c.text===(n.giver==='unknown'?'The real name of '+n.canonical+' was disclosed as '+JSON.stringify(n.variant):n.giver+' disclosed the real name of '+n.canonical+' as '+JSON.stringify(n.variant)));
  if(marker)return 'Already rejected same-name marker; no distinct name or independent identity assertion';
 }catch{/* Stale or ambiguous sources remain reviewable. */}
 return null;
}
// A private self-name marker may duplicate an independently reviewed ECHO
// of the very same utterance. Do not create a second fact or a global alias;
// require the original marker, identical full audience, and revalidated
// literal quote and every confirmed recipient. Outer quote delimiters are
// presentation only; never use fuzzy or semantic similarity.
const literalSpeech=q=>{const t=String(q??'').trim();return [['"','"'],['«','»'],['“','”']].some(([a,b])=>t.startsWith(a)&&t.endsWith(b))?t.slice(1,-1):t;};
const privateNameQuarantine=c=>c?.origin==='model'&&c.audit?.status==='quarantine'&&c.kind==='genesis'&&c.category==='secret'&&c.scope==='current'&&c.hidden===true&&!c.citationRepair?.length&&!c.support?.length&&Array.isArray(c.knows)&&c.knows.length&&/disclosed the real name of /u.test(c.text);
function reviewedNameEcho(c,f){
 return f?.origin==='model'&&f.approval==='astral-auditor'&&f.kind==='genesis'&&f.category==='quote'&&f.scope===c.scope&&f.hidden===true&&!f.sourceBasis&&!f.citationRepair?.length&&!f.unconfirmedKnows?.length&&same(f.source,c.source)&&literalSpeech(f.quote)===literalSpeech(c.quote)&&JSON.stringify([...(f.knows??[])].sort())===JSON.stringify([...c.knows].sort())&&Array.isArray(f.permissionProof)&&f.permissionProof.length===c.knows.length&&f.permissionProof.every(p=>p&&c.knows.includes(p.name))&&new Set(f.permissionProof.map(p=>p.name)).size===c.knows.length;
}
async function coveredPrivateName(c,s,refs,read){
 if(!privateNameQuarantine(c))return null;
 const matches=s.facts.filter(f=>reviewedNameEcho(c,f));if(!matches.length)return null;
 try{
  const at=await recheckBundle(c,refs,read),row=await read(refs[at]);
  const entry={message:at+1,row},next=refs[at+1]?{message:at+2,row:await read(refs[at+1])}:null;
  const markers=[...readNominaMarkers(entry,null),...(next?readNominaMarkers(next,entry):[])];
  const marker=markers.find(n=>n.message===at+1&&n.kind==='real-name'&&n.canonical!==n.variant&&n.giver===n.canonical&&n.quote===c.quote&&n.hidden&&n.scope===c.scope&&JSON.stringify([...n.knows].sort())===JSON.stringify([...c.knows].sort())&&c.text===n.giver+' disclosed the real name of '+n.canonical+' as '+JSON.stringify(n.variant));
  if(!marker)return null;
  for(const f of matches){
   if(!f.text.startsWith(marker.giver+' → '))continue;
   try{await recheckBundle(f,refs,read);if(validEchoSource(f,row))return f}catch{/* A stale receipt is not coverage. */}
  }
 }catch{/* Original marker or its quote changed. */}
 return null;
}
export function planLocalVerdictRepair(s){
 if(s.mode!=='chronicle'||s.memoryPaused||!Object.values(evidenceEnabled(s)).some(Boolean))return false;
 return planExactRescue(s).length>0||(s.evidenceQuarantine??[]).some(c=>rejectedRedundancy(c)||privateNameQuarantine(c)&&s.facts.some(f=>reviewedNameEcho(c,f))||c.origin==='model'&&c.audit?.status==='quarantine'&&c.kind==='entity'&&c.nominaProof&&c.audit.reason?.startsWith('Nomina: name overlap · '));
}
async function repairLocalVerdicts(s,refs,read){
 if(!planLocalVerdictRepair(s))return [];
 const results=[];
 for(const pair of planExactRescue(s)){
  const c=s.evidenceQuarantine.find(x=>x.id===pair.candidate),f=s.facts.find(x=>x.id===pair.existing);
  if(!c||!f)continue;
  try{await recheckBundle(c,refs,read);await recheckBundle(f,refs,read)}catch{continue}
  const review={id:c.id,status:'consolidated',reason:'Exact public duplicate of existing reviewed record; both evidence bundles revalidated',source:c.source,duplicateOf:f.id,at:now()};
  s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);
  s.evidenceAuditLog=[review,...(s.evidenceAuditLog??[])];results.push(review);
 }
 for(const c of [...(s.evidenceQuarantine??[])]){
  if(c.origin!=='model'||c.audit?.status!=='quarantine'||c.kind!=='entity'||!c.nominaProof||!c.audit.reason?.startsWith('Nomina: name overlap · '))continue;
  const known=await coveredNominaSpelling(c,s,refs,read);
  if(!known)continue;
  const reason=consolidateNomina(known,c,'astral-auditor');
  const review={id:c.id,status:'consolidated',reason,source:c.source,duplicateOf:known.id,at:now()};
  s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);
  s.evidenceAuditLog=[review,...(s.evidenceAuditLog??[])];results.push(review);
 }
 for(const c of [...(s.evidenceQuarantine??[])]){
  const existing=await coveredPrivateName(c,s,refs,read);if(!existing)continue;
  const review={id:c.id,status:'consolidated',reason:'Exact private self-name already independently reviewed as ECHO; original audience unchanged',source:c.source,duplicateOf:existing.id,at:now()};
  s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);
  s.evidenceAuditLog=[{...review,archivedCandidate:c},...(s.evidenceAuditLog??[])];results.push(review);
 }
 for(const c of [...(s.evidenceQuarantine??[])]){
  const reason=await redundantRejectedReason(c,refs,read);if(!reason)continue;
  const review={id:c.id,status:c.category==='condition'?'psyche-only':'dismissed',reason,source:c.source,at:now()};
  s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);
  s.evidenceAuditLog=[{...review,archivedCandidate:c},...(s.evidenceAuditLog??[])];results.push(review);
 }
 if(results.length)reconcileEvidenceReviews(s);
 return results;
}
// Eligibility is structural only. The independent auditor must still
// explicitly confirm semantic coverage from supplied original prose.
export function coveredRecoveryPair(c,f){
 return !!(c&&f&&c.id!==f.id&&c.recoveryPending===true&&c.kind==='anima'&&f.kind==='anima'&&c.scope==='current'&&f.scope==='current'&&c.hidden===false&&f.hidden===false&&!c.knows?.length&&!f.knows?.length&&!c.permissionProof?.length&&!f.permissionProof?.length&&animaStateKey(c)&&animaStateKey(c)===animaStateKey(f)&&same(c.source,f.source)&&c.category===f.category&&(c.due??'')===(f.due??'')&&(c.sourceMode??'')===(f.sourceMode??'')&&(c.sourceBasis??'')===(f.sourceBasis??'')&&!c.uncertainty&&!f.uncertainty&&(!c.historyOnly&&!c.lifecycle||!!c.historyOnly===!!f.historyOnly&&c.lifecycle===f.lifecycle));
}
// Ordinary audited coverage is deliberately narrower than archive recovery.
// Same exact primary source, scope, category, state key, lifecycle and audience.
// Semantic equivalence must be independently affirmed by the auditor.
export function coveredEvidencePair(c,f){
 if(c?.citationRepair?.length||f?.citationRepair?.length)return false;
 if(coveredRecoveryPair(c,f))return true;
 if(!c||!f||c.id===f.id||c.origin!=='model'||!['genesis','anima'].includes(c.kind)||c.kind!==f.kind||c.scope!=='current'||f.scope!==c.scope||c.hidden!==false||f.hidden!==false||c.knows?.length||f.knows?.length||c.permissionProof?.length||f.permissionProof?.length||c.unconfirmedKnows?.length||f.unconfirmedKnows?.length||c.uncertainty||f.uncertainty||!same(c.source,f.source)||c.category!==f.category||['quote','divergence','secret'].includes(c.category)||isPsycheSlot(c)||isPsycheSlot(f))return false;
 if((c.slot??'')!==(f.slot??'')||(c.due??'')!==(f.due??'')||(c.sourceMode??'')!==(f.sourceMode??'')||(c.sourceBasis??'')!==(f.sourceBasis??'')||c.sourceBasis==='recap'||!!c.historyOnly!==!!f.historyOnly||(c.lifecycle??'')!==(f.lifecycle??''))return false;
 return c.kind==='genesis'||!!animaStateKey(c)&&animaStateKey(c)===animaStateKey(f);
}
// Reconcile review status without confusing candidate disposition with extraction coverage.
export function reconcileEvidenceReviews(s,{recordTime=true}={}){
 const pending=new Set([...(s.candidates??[]),...(s.evidenceQuarantine??[])].map(c=>c.id));
 for(const check of s.evidenceChecks??[]){
  if(Array.isArray(check.candidateIds)&&!check.candidateIds.some(id=>pending.has(id))){check.reviewed=true;if(recordTime)check.reviewedAt??=now();}
 }
 return s;
}
export async function evidenceAction(s,a,refs,read){
 if(a.type==='evidence-config'){s.evidenceConfig={genesis:a.genesis===true,anima:a.anima===true};return}
 const results=[];
 if(a.type==='evidence-import-offline-review'){
  // Explicit local human-reviewed proof package. No API, new propositions,
  // audience expansion, or partial application. Bind all selected original
  // rows (including later chronology), not merely the primary citation.
  const pack=a.package,items=pack?.items;
  if(s.mode!=='chronicle'||s.memoryPaused||s.candidates.length)fail('Сначала завершите текущую проверку памяти',409);
  if(pack?.schema!=='starlight-offline-evidence-review-v1'||pack.sourceDigest!==digest(refs)||!Array.isArray(items)||!items.length||items.length>MAX_AUDIT_BATCH)fail('Пакет не соответствует выбранной истории или её оригиналы изменились',409);
  if(JSON.stringify(pack).length>150000)fail('Пакет проверки слишком большой',413);
  const fields=new Set(['id','fingerprint','decision','reason','privacy','confirmedKnows','permissionProof','originalProof','primaryRepairProof','supportProof','disclosureProof']);
  const ids=new Set(items.map(i=>i?.id));if(ids.size!==items.length||items.some(i=>!i||i.decision!=='approve'||!Object.keys(i).every(k=>fields.has(k))))fail('Недопустимый формат решений',422);
  const working=structuredClone(s),oldFacts=JSON.stringify(s.facts),oldQuarantine=JSON.stringify(s.evidenceQuarantine.filter(c=>!ids.has(c.id)));
  for(const item of items){
   const c=working.evidenceQuarantine.find(c=>c.id===item.id);
   if(!c||c.origin!=='model'||c.audit?.status!=='quarantine'||!['genesis','anima'].includes(c.kind)||c.echoListenerRecovery||auditFingerprint(c)!==item.fingerprint||c.hidden&&item.privacy!=='restricted')fail('Запись карантина изменилась: пакет не применён',409);
   await recheckBundle(c,refs,read,{allowCitationRepair:true});
   const {audit,auditRestored,...record}=c;
   working.candidates.push({...record,recoveryPending:true,recoveryReason:audit.reason});
  }
  working.evidenceQuarantine=working.evidenceQuarantine.filter(c=>!ids.has(c.id));
  let parsed;try{parsed=parseAuditResponse(JSON.stringify({decisions:items}),[...ids])}catch{fail('Некорректные поля доказательств: пакет не применён',422)}
  if(parsed.length!==items.length)fail('Неполный пакет решений',422);
  await evidenceAction(working,{type:'evidence-audit',items:parsed.map((v,i)=>({...v,fingerprint:items[i].fingerprint}))},refs,read);
  const approved=working.evidenceReport?.results??[];
  if(approved.length!==items.length||approved.some(r=>r.status!=='approve')||working.candidates.length||JSON.stringify(working.evidenceQuarantine)!==oldQuarantine||JSON.stringify(working.facts.filter(f=>!ids.has(f.id)))!==oldFacts||working.facts.length!==s.facts.length+items.length)fail('Одна или несколько записей не прошли проверку; ничего не изменено',422);
  working.evidenceAuditLog=working.evidenceAuditLog.map(r=>approved.some(v=>v.id===r.id&&v.at===r.at&&r.status==='approve')?{...r,offlineReview:true}:r);
  Object.assign(s,working);
  return;
 }
 if(a.type==='evidence-recover-echo-listeners'){
  if(s.mode!=='chronicle'||s.memoryPaused||!evidenceEnabled(s).genesis)fail('Включи Chronicle и Genesis',409);
  const queued=new Set(s.candidates.map(c=>c.echoListenerRecovery?.id));
  for(const f of s.facts){
   if(results.length>=50)break;
   if(f.origin!=='model'||f.kind!=='genesis'||f.category!=='quote'||f.hidden!==true||!f.unconfirmedKnows?.length||!Array.isArray(f.permissionProof)||queued.has(f.id))continue;
   try{
    const at=await recheckBundle(f,refs,read);
    if(at+1>=refs.length-s.recent||!echoReplyCandidate({...f,knows:[...f.knows,...f.unconfirmedKnows]},await read(refs[at]),await read(refs[at+1])))continue;
    const {id,permissionProof,unconfirmedKnows,approvedAt,approval,auditRevision,...record}=f;
    const candidate={...record,id:uid(),knows:[...new Set([...f.knows,...unconfirmedKnows])],origin:'model',recoveryPending:true,recoveryReason:'ECHO · verify unconfirmed listener from immediate original response only',echoListenerRecovery:{id,fingerprint:auditFingerprint(f)}};
    s.candidates.push(candidate);queued.add(id);
    results.push({id:candidate.id,message:at+1,status:'candidate'});
   }catch{/* Stale quotes are never requeued as current evidence. */}
  }
  s.evidenceReport={kind:'echo-listener-recovery',results,createdAt:now()};return;
 }
 if(a.type==='evidence-recover-echoes'){
  if(s.mode!=='chronicle'||!evidenceEnabled(s).genesis)fail('Включи Chronicle и Genesis',409);
  const messages=a.messages;
  if(!Array.isArray(messages)||!messages.length||messages.length>50||
     messages.some(n=>!Number.isInteger(n)||n<1||n>refs.length-s.recent))fail('Недоступный диапазон ECHO',409);
  const seen=knownEchoes(s);
  // Re-read the active revision. No text, permissions or source metadata from the client.
  for(const n of new Set(messages)){
   const ref=refs[n-1],row=await read(ref);
   // Backfill only an already reviewed, still source-bound ECHO. No new
   // candidate or audit is needed to preserve its exact document on disk.
   for(const f of s.facts){
    if(f.category!=='quote'||!same(f.source,ref))continue;
    const document=echoWritingArchive(f,row);
    if(!document||sameEchoWriting(f.echoDocument,document))continue;
    f.echoDocument=document;results.push({id:f.id,message:n,status:'document-archived'});
   }
   const previous=n>1?{message:n-1,row:await read(refs[n-2])}:null;
   const earlier=row.is_user&&n>2?{message:n-2,row:await read(refs[n-3])}:null;
   const meaning=playerMeaningCandidate({message:n,row},previous,earlier);
   let preferred=null;
   if(meaning&&n<refs.length-s.recent){
    const next=await read(refs[n]);
    preferred=echoCandidatesForEntry({message:n+1,row:next},{message:n,row},recapEnvelope(next.mes)).find(e=>e.message===n&&meaningQuoteOverlap(e.quote,meaning.quote))??null;
   }
   const recovered=meaning?[preferred??meaning]:echoCandidatesForEntry({message:n,row},previous,recapEnvelope(row.mes));
   for(const e of recovered){
    if(e.playerMeaning&&[...s.facts,...s.candidates,...(s.evidenceQuarantine??[])].some(c=>c.category==='quote'&&same(c.source,refs[e.message-1])&&meaningQuoteOverlap(c.quote,e.quote)))continue;
    const key=echoReceipt(refs[e.message-1],e.quote);
    if(seen.has(key))continue;
    const record=await normalize(e,refs,read),id=uid();
    s.candidates.push({...record,id,origin:'model',recoveryPending:true,recoveryReason:e.playerMeaning?'ECHO · original player declaration / dialogue context':'ECHO · local recap scan'});
    s.evidenceAuditLog.unshift({id,status:'recovery-queued',source:record.source,at:now(),echoReceipt:key,reason:e.playerMeaning?'ECHO · original player declaration / dialogue context':'ECHO · local recap scan'});
    seen.add(key);results.push({id,message:e.message,status:'candidate'});
   }
  }
  s.evidenceReport={kind:'echo-recovery',results,createdAt:now()};return;
 }
 if(a.type==='evidence-batch'){
  if(!Array.isArray(a.items)||a.items.length>100)fail('Up to 100 candidates');
  const from=a.from,to=a.to;
  // A bundled response belongs to a complete, already verified volume.
  // Separate extraction requests retain their independent 200-message cap.
  const bundled=a.bundled===true&&a.origin==='model'&&typeof a.volumeId==='string';
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>refs.length||to-from>=(bundled?2000:200))fail('Invalid evidence range');
  let owner=null;
  if(a.volumeId!==undefined){
   const v=s.volumes.find(v=>v.id===a.volumeId);
   if(a.origin!=='model'||!v||!v.source?.length||!bundled&&!refs.slice(from-1,to).every(r=>v.source.some(x=>same(x,r))))fail('Invalid volume evidence owner',409);
   if(bundled&&(v.source.length!==to-from+1||!v.source.every((r,i)=>same(r,refs[from-1+i]))))fail('Invalid bundled source range',409);
   owner=v.id;
  }
  const selected=a.selectedMessages===undefined?null:new Set(Array.isArray(a.selectedMessages)?a.selectedMessages:[]);
  if(selected&&(!owner||a.origin!=='model'||!selected.size||selected.size!==a.selectedMessages.length||!selected.has(from)||!selected.has(to)||[...selected].some(n=>!Number.isInteger(n)||n<from||n>to)))fail('Invalid sparse evidence range',422);
  const questionIds=[];
  const items=[...a.items];
  // Manual extraction may precede activation. Verify enabled layers at approval.
  const allowedKinds=['genesis','anima'].filter(k=>a.kind==='both'||a.kind===k);
  let profileDeferred=0;const echoWarnings=[],restrictedEchoes=new Map(),echoSeen=knownEchoes(s);
  const markerEntries=[];
  if(a.origin==='model'&&((allowedKinds.includes('genesis')&&evidenceEnabled(s).genesis)||(allowedKinds.includes('anima')&&evidenceEnabled(s).anima)))for(let n=from;n<=to;n++)if(!selected||selected.has(n))markerEntries.push({message:n,row:await read(refs[n-1])});
  if(a.origin==='model'&&['genesis','both'].includes(a.kind)&&evidenceEnabled(s).genesis){
   const entries=markerEntries;
   const warn=w=>{if(echoWarnings.length<100)echoWarnings.push(w)};
   for(const e of collectEchoCandidates(entries,warn)){
    const match=x=>x?.category==='quote'&&x.message===e.message&&(x.quote===e.quote||e.playerMeaning&&meaningQuoteOverlap(x.quote,e.quote));
    // Provisional player proposals never override an attributed marker
    // or existing extraction. They add missing evidence only.
    if(e.playerMeaning&&(items.some(match)||[...s.facts,...s.candidates,...(s.evidenceQuarantine??[])].some(c=>c.category==='quote'&&same(c.source,refs[e.message-1])&&meaningQuoteOverlap(c.quote,e.quote))))continue;
    if(e.hidden)restrictedEchoes.set(echoReceipt(refs[e.message-1],e.quote),e);
    if(items.some(match)||echoSeen.has(echoReceipt(refs[e.message-1],e.quote)))continue;
    if(items.length>=100){warn({message:e.message,code:'echo-capacity'});continue}
    items.push(e);
   }
   // Exact canonical proposals from this same contiguous source range may
   // supply a *pending* owner for a later public nickname. Nothing is added
   // to the registry until the ordinary audit independently accepts both.
   const pendingNames=[];
   if(!selected&&!entries.some(e=>potentialNamedTransition(e.row))){
    const entryByMessage=new Map(entries.map(e=>[e.message,e.row]));
    for(const item of items){
     if(item?.kind!=='entity'||item.nomina!==true||item.variantOnly||item.hidden||item.knows?.length||item.scope!=='current')continue;
     const row=entryByMessage.get(item.message);if(!row||!validRow(row)||row.is_hidden||row.extra?.type==='narrator')continue;
     const pair=restoreNominaPair(row,item);if(!pair)continue;
     const e={en:normalizeName(pair.en),ru:normalizeName(pair.ru),message:item.message,pendingCanonical:true};
     if(s.entities.some(x=>sameNamePair(x,e)))continue;
     const prior=pendingNames.find(x=>sameNamePair(x,e));
     if(prior){prior.message=Math.min(prior.message,e.message);continue;}
     pendingNames.push(e);
    }
   }
   for(const n of nominaMarkerCandidates(entries,[...s.entities,...pendingNames])){
    if(items.length>=100)break;
    if(!items.some(x=>x.kind===n.kind&&x.message===n.message&&x.quote===n.quote&&x.text===n.text&&x.variantOnly===n.variantOnly&&(!n.variantOnly||x.variants?.[0]?.lang===n.variants[0].lang&&x.variants?.[0]?.name===n.variants[0].name)))items.push(n);
   }
  }
  if(a.origin==='model'&&allowedKinds.includes('anima')&&evidenceEnabled(s).anima)for(const c of profileMarkers(markerEntries,s.entities.filter(e=>!e.source||refs.some(r=>same(r,e.source))))){
   if(items.some(x=>x.kind===c.kind&&x.message===c.message&&x.slot===c.slot&&x.text===c.text))continue;
   if(items.length>=100){profileDeferred++;continue}
   items.push(c);
  }
  for(const [i,itemRaw] of items.entries()){
   try{
    let item=itemRaw;
    if(a.origin==='model'&&item?.formatIssue)fail('Invalid candidate format: '+String(item.formatIssue).slice(0,80),422);
    if(item?.message<from||item?.message>to||selected&&!selected.has(item?.message))fail('Outside selected source range');
    if(item.profile){const source=await read(refs[item.message-1]),prev=item.message>1?await read(refs[item.message-2]):null;item=profileFromVolume(item,source,prev,s.entities.filter(e=>!e.source||refs.some(r=>same(r,e.source))));if(!item)fail('NPC profile needs an eligible original player-view source or valid recap locator',422);}
    if(a.origin==='model'&&isSceneTelemetry(item)){results.push({index:i,status:'ignored',reason:'Live State: routine scene telemetry is not durable evidence'});continue}
    
    const c={...await normalize(item,refs,read,{from,to,selected,allowedKinds,repairSpaces:a.origin==='model',citationRepairs:owner&&a.origin==='model'?[]:null}),id:uid(),origin:a.origin==='model'?'model':'manual',...(a.bundled===true?{bundled:true}:{}),...(a.recapExtraction===true&&owner?{recapExtraction:true}:{}),...(owner?{volumeId:owner}:{})};
    // Match after any U+2800 restoration. A parallel public extraction
    // cannot make a restricted quote public by changing display spaces.
    if((c.category==='quote'||c.kind==='unclassified')&&restrictedEchoes.size){
     const marker=restrictedEchoes.get(echoReceipt(c.source,c.quote));
     if(marker){
      c.knows=c.hidden?c.knows.filter(n=>marker.knows.includes(n)):names(marker.knows);
      c.hidden=true;
     }
    }
    if(c.nominaProof?.variantOnly&&!s.entities.some(e=>sameNamePair(e,c.entity))&&!s.candidates.some(e=>e.nominaProof&&!e.nominaProof.variantOnly&&e.entity&&sameNamePair(e.entity,c.entity)))fail('Variant-only proposal needs an independent canonical name proposal or reviewed pair',422);
    if(c.nominaProof&&!c.nominaProof.variants?.length&&(s.entities.some(e=>sameNamePair(e,c.entity))||s.candidates.some(e=>e.nominaProof&&sameNamePair(e.entity,c.entity)))){results.push({index:i,status:'ignored',reason:'Known or pending name spelling; no identity merge'});continue}
    if(duplicate(s,c)){results.push({index:i,status:'ignored',reason:'Duplicate candidate; existing record retained'});continue}
    s.candidates.push(c);results.push({index:i,status:'candidate',id:c.id,...(c.citationRepair?.length?{citationRepair:true,reason:'Original citation needs independent audit repair'}:{}),...(c.resonanceWarnings?.length?{reason:'Search hints omitted: '+c.resonanceWarnings.join('; ').slice(0,250)}:{})});
   }catch(e){results.push({index:i,status:'rejected',reason:String(e.message||e).slice(0,250)})}
  }
  // Existing questions are reviewed only as part of a source-bound applied
  // volume, never promoted into factual evidence or NPC knowledge.
  if(owner&&bundled&&a.origin==='model')results.push(...await applyQuestionUpdates(s,a.questionUpdates,refs,read,owner));
  const qIndex=evidenceRefIndex(refs),qText=t=>String(t??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim().toLowerCase();
  const recordedQuestions=new Set(s.questions.filter(q=>lacunaQuestionStatus(q,qIndex)!=='stale').map(q=>qText(q.text)));
  if(Array.isArray(a.questions))for(const item of a.questions.slice(0,30)){
   try{const text=str(item?.text,4000);if(!Number.isInteger(item.message)||item.message<from||item.message>to||selected&&!selected.has(item.message))fail('ASK source out of range');const r=refs[item.message-1];const normalized=qText(text);if(recordedQuestions.has(normalized)){results.push({status:'ask-duplicate',reason:'Equivalent exact Lacuna question already recorded'});continue}recordedQuestions.add(normalized);const id=uid();s.questions.push({id,text,source:{id:r.id,hash:r.hash},message:item.message,createdAt:now(),origin:a.origin==='model'?'model':'manual',...(owner?{volumeId:owner}:{})});questionIds.push(id)}catch(e){results.push({status:'ask-rejected',reason:String(e.message||e).slice(0,250)})}
  }
  // Persist the original extraction diagnostics independently of the latest audit.
  // Failed eligible citations stay as unapproved candidates; never project them.
  const extractionResults=results.map(r=>{
   const item=items[r.index],kind=r.status==='ask-rejected'?'ask':item?.nomina===true?'nomina':['genesis','anima','entity'].includes(item?.kind)?item.kind:'unknown';
   return {...r,kind,...(Number.isInteger(item?.message)?{message:item.message}:{})};
  });
  const diagnostics={from,to,selectedMessages:selected?[...selected]:undefined,extractionResults};
  const rejected=extractionResults.filter(extractionReject).length;
  const unresolved=unresolvedExtractionFailures(diagnostics);
  const incomplete=a.origin==='model'&&rejected>0&&(unresolved===null||unresolved.length>0);
  const checkpoint={id:uid(),from,to,...(profileDeferred?{profileDeferred}:{}),...(echoWarnings.length?{echoWarnings}:{}),...(selected?{selectedMessages:[...selected].sort((a,b)=>a-b)}:{}),...(incomplete?{incomplete:true}:{}),origin:a.origin==='model'?'model':'manual',bundled:a.bundled===true,...(owner?{volumeId:owner}:{}),questionIds,kind:a.kind,signature:digest(refs.slice(from-1,to)),candidateIds:results.filter(x=>x.status==='candidate').map(x=>x.id),extractionResults,reviewed:false,createdAt:now()};
  // Keep all slices of the latest owned volume until it is no longer the latest.
  // Otherwise a small context could evict its first slices and repeat paid work.
  const current=s.volumes.at(-1)?.id,checks=[checkpoint,...s.evidenceChecks];
  s.evidenceChecks=[...checks.filter(c=>current&&c.volumeId===current),...checks.filter(c=>!current||c.volumeId!==current)];
  reconcileEvidenceReviews(s);
   s.evidenceReport={kind:'extraction',results,...(echoWarnings.length?{echoWarnings}:{}),checkpoint:checkpoint.id,...(rejected?{rejectedProposals:rejected}:{}),...(incomplete?{incomplete:true}:{}),createdAt:now()};return;
 }
 if(a.type==='evidence-audit'){
  if(!Array.isArray(a.items)||!a.items.length||a.items.length>MAX_AUDIT_BATCH)fail('Invalid audit decisions');
  s.evidenceQuarantine??=[];s.evidenceAuditLog??=[];
  const seen=new Set(),enabled=evidenceEnabled(s),nameProposals=[],spellingOverlaps=[],variantDependencies=[],priorFacts=new Map(s.facts.map(f=>[f.id,auditFingerprint(f)]));
  // A candidate that was rejected, omitted, stale or unsupported is not
  // an equally authoritative competing spelling. Prefer independent full
  // bilingual names to an ambiguous singleton within this audit batch.
  const fullPair=e=>[e?.en,e?.ru].every(n=>typeof n==='string'&&normalizeName(n).split(' ').length>1);
  for(const d of a.items){
   if(d.decision!=='approve'||d.privacy!=='public'||!Object.keys(d).every(k=>['id','fingerprint','decision','reason','privacy'].includes(k)))continue;
   const c=s.candidates.find(x=>x.id===d.id);
   if(!c?.nominaProof||!c.entity||c.origin!=='model'||auditFingerprint(c)!==d.fingerprint||c.hidden||c.knows?.length)continue;
   try{const primary=await recheckBundle(c,refs,read),row=await read(refs[primary]);if(nominaProof(row,{...c.entity,quote:c.quote,ruQuote:c.nominaProof.ruQuote,variants:c.nominaProof.variants,variantOnly:c.nominaProof.variantOnly}))nameProposals.push(c)}catch{}
  }
  for(const item of a.items){
   try{
    let c=s.candidates.find(x=>x.id===item?.id);if(!c||seen.has(item.id)||c.origin!=='model'||auditFingerprint(c)!==item.fingerprint)fail('Candidate changed or is not model-origin',409);
    seen.add(item.id);let primary=await recheckBundle(c,refs,read,{allowCitationRepair:true}),relocationOriginal=null;
    if(!['approve','reject','quarantine','covered'].includes(item.decision))fail('Invalid audit decision');
    if(item.psycheOnlyProof!==undefined){
     const p=item.psycheOnlyProof,row=await read(refs[primary]);
     if(item.decision!=='reject'||p?.message!==primary+1||typeof p.quote!=='string'||!p.quote.trim()||p.quote.length>16000||!primaryProse(row).includes(p.quote)||!psycheOnlyEligible(c,row)){
      const review={id:c.id,status:'quarantine',reason:'Psyche-only disposition lacks matching original and owner-specific annotation; '+str(item.reason,850),source:c.source,at:now()};
      const {recoveryPending,recoveryReason,...record}=c;
      s.evidenceQuarantine.push({...record,audit:review,auditPolicy:5});s.candidates=s.candidates.filter(x=>x.id!==c.id);s.evidenceAuditLog.unshift(review);results.push(review);continue;
     }
     // Keep the full proposal and exact proof in the private audit ledger, not
     // in the active/recoverable quarantine. The source row remains immutable.
     const review={id:c.id,status:'psyche-only',reason:str(item.reason,1000),source:c.source,at:now()};
     s.candidates=s.candidates.filter(x=>x.id!==c.id);s.evidenceAuditLog.unshift({...review,archivedCandidate:c,psycheOnlyProof:{message:p.message,quote:p.quote}});results.push(review);continue;
    }
    if(item.primaryRepairProof!==undefined){const repaired=await repairObligationPrimary(c,item,s,refs,read,primary);if(!repaired)fail('Primary locator repair requires a same-volume earlier exact original for the same scheduled obligation',422);relocationOriginal=c;c=repaired;primary=await recheckBundle(c,refs,read);}
    // Derive the repair requirement from the current source, even for old
    // candidates that predate the citationRepair flag. Never trust client flags.
    if(isPsycheSlot(c)&&c.kind==='anima'){
     const repair=new Set(c.citationRepair??[]);
     for(const x of evidenceSources(c)){const row=await read(refs.find(r=>same(r,x.source)));if(needsPsycheOriginal(c,row,x.quote))repair.add(x.source.id)}
     if(repair.size)c={...c,citationRepair:[...repair]};
    }
    if(c.citationRepair?.length){
     if(item.decision==='covered')fail('Pending citation must be repaired before coverage',422);
     if(item.decision==='approve'){
      const repaired=await repairCandidateCitations(c,item.citationProofs,refs,read);
      if(!repaired){
       const review={id:c.id,status:'quarantine',reason:'Citation repair requires exact original proof for every failed source',at:now(),source:c.source};
       s.evidenceQuarantine.push({...c,audit:review,auditPolicy:5});s.candidates=s.candidates.filter(x=>x.id!==c.id);s.evidenceAuditLog=[review,...s.evidenceAuditLog];results.push(review);continue;
      }
      c=repaired;
     }
    }else if(item.citationProofs!==undefined)fail('Unexpected citation repair proof',422);
    // A previously quarantined mutable claim may instead retain an independently
    // audited past observation. Preserve the original candidate on any failure.
    const observationOriginal=item.observationOnly===true?c:null;
    if(observationOriginal){
     const p=item.originalProof,row=await read(refs[primary]);
     if(item.decision!=='approve'||!c.recoveryPending||!observationRecoveryEligible(c)||item.privacy!=='restricted'||typeof item.replacement!=='string'||!item.replacement.trim()||p?.message!==primary+1||typeof p.quote!=='string'||!p.quote.trim()||!primaryProse(row).includes(p.quote)||['historyOnly','lifecycle','stateProof','classification','sourceBasis','scopeCorrection','disclosureProof','consolidateWith','supportProof','uncertainty'].some(k=>item[k]!==undefined))fail('Observation recovery requires a restricted, exact primary historical observation',422);
     const {resonance,resonanceWarnings,sourceBasis,sourceMode,historyOnly,lifecycle,uncertainty,...rest}=c;
     c={...rest,kind:'genesis',category:c.category==='object'?'object':'event',slot:'',due:'',text:str(item.replacement),quote:p.quote,auditRevision:{...c.auditRevision,previousKind:c.kind,previousCategory:c.category,previousSlot:c.slot,originalText:c.text,originalKnows:c.knows,previousQuote:c.quote,observationProof:{...p,source:c.source},reason:item.reason}};
    }
    // The type is provisional until all normal privacy, source and state
    // checks pass. A failed approval keeps the original record for retry.
    const unclassified=c.kind==='unclassified'?c:null;
    let correctionFailed=false;
    if(unclassified&&item.decision==='approve'){
     const proof=item.originalProof,corrected=classifyCandidate(c,item);
     const original=primaryProse(await read(refs[primary]));
     correctionFailed=!corrected||proof?.message!==primary+1||typeof proof.quote!=='string'||!proof.quote.trim()||
      !original.includes(proof.quote)||corrected.category==='quote'&&proof.quote!==c.quote;
     if(!correctionFailed&&corrected.category==='divergence'){
      for(const p of corrected.support??[]){
       const row=await read(refs.find(r=>same(r,p.source)));
       if(!validDivergenceSource(corrected,row,p.quote)){correctionFailed=true;break}
      }
     }
     if(!correctionFailed)c=corrected;
    }else if(item.classification!==undefined)fail('Unexpected type correction',422);
    if(item.decision==='covered'){
     const old=s.facts.find(f=>f.id===item.coveredBy),p=item.proof,row=await read(refs[primary]);
     if(!coveredEvidencePair(c,old)||priorFacts.get(old.id)!==item.coveredFingerprint||auditFingerprint(old)!==item.coveredFingerprint||p?.message!==primary+1||typeof p.quote!=='string'||!p.quote.trim()||!primaryProse(row).includes(p.quote))fail('Coverage needs matching reviewed source, audience, slot and original proof',422);
     await recheckBundle(old,refs,read);
     const review={id:c.id,status:'consolidated',duplicateOf:old.id,reason:str(item.reason,1000),at:now(),source:c.source,recoveredEvidence:{text:c.text,quote:c.quote,source:c.source,support:c.support??[],proof:{message:p.message,quote:p.quote}}};
     s.candidates=s.candidates.filter(x=>x.id!==c.id);s.evidenceAuditLog=[review,...s.evidenceAuditLog];results.push(review);continue;
    }
    const reason=str(item.reason,1000);let decision=item.decision,why=reason,duplicateOf=null,approved=c,profileRegistry=[];
    const stateKey=f=>animaStateKey({...f,slot:canonicalCreativeSlot(canonicalProfileSlot(f.slot,profileRegistry),profileRegistry)});
    const sameState=(a,b)=>stateKey(a)===stateKey(b);
    if(correctionFailed){decision='quarantine';why='Type correction requires a supported classification and exact original proof. '+reason}
    if(c.recoveryPending){const {recoveryPending,recoveryReason,...record}=c;approved=record;}
    if(c.kind==='entity'&&c.nominaProof){
     const row=await read(refs.find(r=>same(r,c.source)));
     if(decision==='approve'){
      const proof=nominaProof(row,{...c.entity,quote:c.quote,ruQuote:c.nominaProof.ruQuote,variants:c.nominaProof.variants,variantOnly:c.nominaProof.variantOnly});
      const conflict=s.entities.some(e=>nameConflict(e,c.entity))||nameProposals.some(e=>e.id!==c.id&&!e.nominaProof?.variantOnly&&nameConflict(e.entity,c.entity)&&(!fullPair(c.entity)||fullPair(e.entity)));
      const unchanged=Object.keys(item).every(k=>['id','fingerprint','decision','reason','privacy'].includes(k));
      const issues=[!proof?'source proof changed':null,mirrorIssue(c,row)?'mirror validation':null,c.hidden||c.knows.length?'restricted candidate':null,item.privacy!=='public'?'public verdict required':null,!unchanged?'unexpected verdict fields':null,conflict?'name overlap':null,!enabled.genesis&&!enabled.anima?'memory disabled':null].filter(Boolean);
      if(issues.length){decision='quarantine';why='Nomina: '+issues.join('; ')+' · '+reason;if(issues.length===1&&issues[0]==='name overlap'){if(c.nominaProof.variantOnly)variantDependencies.push(c.id);else spellingOverlaps.push(c.id);}}
      else if(c.nominaProof.variantOnly){
       const target=await reviewedNominaVariantTarget(c,s,refs,read);
       if(target){const added=addNominaVariants(target.owner,target.proof,c.source,c.volumeId);decision='consolidated';why=added?'Known exact pair; '+added+' public source-bound variant(s) added; no identity merge':'Known spelling; no identity merge';}
       else{decision='quarantine';why='Nomina: variant-only proof needs independently approved canonical identity';variantDependencies.push(c.id);}
      }
      else if(s.entities.some(e=>sameNamePair(e,c.entity))){
       const known=s.entities.find(e=>sameNamePair(e,c.entity));
       const added=addNominaVariants(known,proof,c.source,c.volumeId);
       decision='consolidated';why=added?'Known exact pair; '+added+' public source-bound variant(s) added; no identity merge':'Known spelling; no identity merge';
      }
      else if(s.entities.length>=500){decision='quarantine';why='Nomina registry limit';}
      else {const entity={...c.entity,id:uid(),source:c.source,quote:c.quote,nominaProof:c.nominaProof,approvedAt:now(),approval:'astral-auditor',...(c.volumeId?{volumeId:c.volumeId,origin:c.origin}:{})};addNominaVariants(entity,proof,c.source,c.volumeId);s.entities.push(entity)}
     }
     const review={id:c.id,status:decision,reason:why.slice(0,1000),at:now(),source:c.source};
     if(['reject','quarantine'].includes(decision)){const {recoveryPending,recoveryReason,...record}=c;s.evidenceQuarantine.push({...record,audit:review,auditPolicy:5});}
     s.candidates=s.candidates.filter(x=>x.id!==c.id);s.evidenceAuditLog=[review,...s.evidenceAuditLog];results.push(review);continue;
    }
    let deferredRecoverySupport=[],supportFailure=null;
    if(decision==='approve'&&item.supportProof!==undefined){
     if(!c.recoveryPending||!['genesis','anima'].includes(c.kind)||!Array.isArray(item.supportProof)||!item.supportProof.length||item.supportProof.length>7)fail('Recovery support requires a reviewed archive candidate',422);
     const merged=await mergeRecoverySupport(approved,item.supportProof,refs,read,{deferLater:true});
     if(merged.error){supportFailure=merged.error;decision='quarantine';why=merged.error+': '+reason}
     else{approved=merged.record;deferredRecoverySupport=merged.later}
    }
    // The new proof fields are narrow repairs, never a way to manufacture
    // permissions or change the event itself.
    if(decision==='approve'&&item.scopeCorrection!==undefined){
     const p=item.scopeProof,row=await read(refs[primary]);
     if(!c.recoveryPending||c.kind!=='genesis'||c.scope!=='flashback'||c.sourceMode!=='recounted'||item.scopeCorrection!=='current'||!item.replacement||p?.message!==primary+1||typeof p.quote!=='string'||!p.quote.trim()||!primaryProse(row).includes(p.quote)){
      decision='quarantine';why='Temporal correction requires an exact primary dialogue proof: '+reason;
     }else approved={...approved,scope:'current',auditRevision:{...approved.auditRevision,originalScope:c.scope,scopeProof:{...p,source:c.source},reason}};
    }
    // A bundled recap quotation is a locator, not independent original proof.
    const primaryRow=await read(refs[primary]);
    const historicalParallel=parallelHistoryProof(c,item,primaryRow,primary);
    const bundledRecap=(c.bundled===true||c.recapExtraction===true)&&['genesis','anima'].includes(c.kind)&&!primaryProse(primaryRow).includes(c.quote)&&recapEnvelope(primaryRow.mes)?.text.includes(c.quote);
    if(decision==='approve'&&item.originalProof!==undefined){
     const p=item.originalProof,row=primaryRow;
     const recoveryRepair=['genesis','anima'].includes(c.kind)&&!c.hidden&&item.privacy==='restricted';
     // A mixed batch can echo an already exact citation on an ordinary
     // verdict. Validate it, but neither rewrite history nor relax privacy.
     const unchanged=['genesis','anima'].includes(c.kind)&&p?.quote===c.quote;
     if(p?.message!==primary+1||typeof p.quote!=='string'||!p.quote.trim()||!primaryProse(row).includes(p.quote)){
      decision='quarantine';why='Original proof must belong to the primary source: '+reason;
     }else if(bundledRecap||recoveryRepair||item.classification){
      approved={...approved,quote:p.quote,auditRevision:{...approved.auditRevision,previousQuote:c.quote,reason}};
     }else if(!unchanged){
      decision='quarantine';why='Original proof cannot replace this stored quotation: '+reason;
     }else if(!['public','restricted','redacted'].includes(item.privacy)){
      decision='quarantine';why='Public knowledge classification required; '+reason;
     }
    }
    if(decision==='approve'&&bundledRecap&&!item.originalProof&&item.sourceBasis!=='recap'&&!(item.stateProof?.message===primary+1)){
     decision='quarantine';why='Bundled recap locator requires original primary proof: '+reason;
    }
    if(decision==='approve'&&item.disclosureProof!==undefined){
     const p=item.disclosureProof,ref=refs[p?.message-1],row=ref?await read(ref):null;
     if(!c.recoveryPending||c.kind!=='genesis'||!c.hidden||item.privacy!=='restricted'||!Number.isInteger(p?.message)||p.message<=primary+1||!validRow(row)||typeof p.quote!=='string'||!p.quote.trim()||!primaryProse(row).includes(p.quote)||(approved.support??[]).length>=7){
      decision='quarantine';why='Disclosure repair requires later exact original proof and intact earlier source: '+reason;
     }else{
      approved={...approved,message:p.message,source:{id:ref.id,hash:ref.hash},quote:p.quote,support:[...(approved.support??[]),{message:primary+1,source:c.source,quote:c.quote}],auditRevision:{...approved.auditRevision,previousSource:c.source,previousMessage:primary+1,previousQuote:c.quote,reason}};
      await recheckBundle(approved,refs,read);
     }
    }
    if(isSceneTelemetry(c)){decision='dismissed';why='Live State: routine scene telemetry is not durable evidence'}
    const restrict=decision==='approve'&&!c.hidden&&item.privacy==='restricted';
    if(restrict){
     const source=await read(refs[primary]);
     // The normal same-primary Anima proof is also valid when an audit
     // conservatively narrows a public proposal to a restricted observation.
     // Before this check the stored quote may still be only a recap locator;
     // advanceAnimaSource below rechecks and binds the actual original.
     const samePrimaryState=animaLifecycleEligible(c)&&item.stateProof?.message===primary+1&&typeof item.replacement==='string'&&!!item.replacement.trim()&&typeof item.stateProof.quote==='string'&&!!item.stateProof.quote.trim()&&primaryProse(source).includes(item.stateProof.quote);
     if(c.kind==='entity'||!originalPermissionRow(source)||!Array.isArray(item.confirmedKnows)||!Array.isArray(item.permissionProof)||!primaryProse(source).includes(samePrimaryState?item.stateProof.quote:approved.quote)||item.replacement!==undefined&&!c.text.includes(item.replacement.trim())&&!samePrimaryState){
      decision='quarantine';why='Restricted claim needs original evidence and explicit permissions: '+reason;
     }else approved={...approved,hidden:true,auditRevision:{...approved.auditRevision,originalText:approved.auditRevision?.originalText??c.text,originalKnows:c.knows,originalHidden:false,reason}};
    }
    if(decision==='approve'&&!c.hidden&&item.privacy==='redacted'&&(typeof item.replacement!=='string'||!c.text.includes(item.replacement.trim())||item.replacement.trim()===c.text||item.uncertainty!==undefined)){decision='quarantine';why='Invalid public redaction: '+reason}
    if(decision==='approve'&&item.historyOnly===true){
     if(!animaLifecycleEligible(c)&&!historicalParallel||!item.replacement){decision='quarantine';why='Historical conversion requires a main-timeline state and an explicit past assertion: '+reason}
    }
    if(decision==='approve'&&(item.replacement!==undefined||item.uncertainty!==undefined)){
     if(c.kind!=='genesis'&&!historicalParallel&&!(animaLifecycleEligible(c)&&(c.scope==='current'||item.historyOnly===true)&&(item.uncertainty===undefined||item.historyOnly===true))){decision='quarantine';why='Only historical claims or supported same-slot Anima attribution may be narrowed: '+reason}
     else {
      const replacement=item.replacement===undefined?c.text:str(item.replacement),uncertainty=item.uncertainty===undefined?c.uncertainty:str(item.uncertainty,500);
      const {resonance,resonanceWarnings,...rest}=approved;
      approved={...rest,text:replacement,...(uncertainty?{uncertainty}:{}),...(item.historyOnly===true?{historyOnly:true}:{}),auditRevision:{...approved.auditRevision,originalText:approved.auditRevision?.originalText??c.text,originalKnows:c.knows,reason}};
     }
    }
    if(decision==='approve'&&item.stateProof!==undefined){
     const advanced=await advanceAnimaSource({...c,support:approved.support},approved,item,refs,read);
     if(!advanced){decision='quarantine';why='Later state proof is missing or invalid: '+reason}else approved=advanced;
    }
    if(decision==='approve'&&deferredRecoverySupport.length){
     const merged=await mergeRecoverySupport(approved,deferredRecoverySupport,refs,read);
     if(merged.error){supportFailure=merged.error;decision='quarantine';why=merged.error+': '+reason}
     else approved=merged.record;
    }
    if(decision==='approve'&&c.kind==='anima'&&item.replacement&&!item.stateProof&&!c.text.includes(item.replacement.trim())){decision='quarantine';why='Changed Anima state requires exact later proof: '+reason}
    if(decision==='approve'&&item.lifecycle!==undefined){
     if(!animaLifecycleEligible(c)&&!historicalParallel||!item.historyOnly||!['fulfilled','cancelled','unknown'].includes(item.lifecycle)||item.lifecycle!=='unknown'&&!item.stateProof||item.lifecycle==='unknown'&&!approved.uncertainty){decision='quarantine';why='Unproven Anima lifecycle: '+reason}
     else approved={...approved,lifecycle:item.lifecycle};
    }
    if(decision==='approve'&&item.sourceBasis==='recap'){
     const row=await read(refs[primary]),raw=String(row?.mes??''),tags=[...raw.matchAll(/<en(?:\s[^>]*)?>|<\/en\s*>/giu)];
     const recap=tags.length===2&&/^<en(?:\s[^>]*)?>$/iu.test(tags[0][0])&&/^<\/en\s*>$/iu.test(tags[1][0])?raw.slice(tags[0].index+tags[0][0].length,tags[1].index):'';
     if(c.kind!=='genesis'||!c.hidden||!item.replacement||item.confirmedKnows?.length!==0||item.permissionProof?.length!==0||!same(refs[primary],c.source)||!recap.includes(c.quote)){decision='quarantine';why='Recap provenance cannot establish permissions or current state: '+reason}
     else approved={...approved,sourceBasis:'recap'};
    }
    if(decision==='approve'&&approved.hidden){
     // A public-to-private correction may establish a previously unspecified
     // audience, but a nonempty proposed holder list must only narrow.
     // Exact, independently approved ECHO words are not dependent on every
     // listener proof passing the final source/semantic gate. Drop only the
     // failed permission, keep the original quotation restricted, and never
     // apply this narrower fallback to Anima, Genesis assertions, redactions
     // or source-changing repairs. All ordinary ECHO validity checks follow.
     const ownEchoProofs=c.kind==='genesis'&&c.category==='quote'&&Array.isArray(c.knows)&&Array.isArray(item.confirmedKnows)&&item.confirmedKnows.every(n=>c.knows.includes(n))&&Array.isArray(item.permissionProof)&&item.permissionProof.every(p=>p&&c.knows.includes(p.name)&&(p.message===primary+2||evidenceSources(c).some(x=>same(x.source,refs[p.message-1]))));
     const partialEcho=(c.recoveryPending===true||ownEchoProofs)&&c.kind==='genesis'&&c.category==='quote'&&c.hidden===true&&c.scope==='current'&&item.privacy==='restricted'&&!item.sourceBasis&&!item.disclosureProof&&!item.scopeCorrection&&!item.classification&&!item.historyOnly&&same(approved.source,c.source)&&approved.quote===c.quote;
     const restricted=await auditedPermissions(approved,item,refs,read,{publicRepair:restrict&&!c.knows.length,partialEcho});
     if(!restricted){decision='quarantine';why='Secret requires an explicit restricted verdict: '+reason}
     else {
      if(partialEcho&&restricted.knows.length<item.confirmedKnows.length)why=(reason+'; Exact private ECHO retained; final source check withheld '+(item.confirmedKnows.length-restricted.knows.length)+' unproven listener permission(s).').slice(0,1000);
      approved={...restricted,auditRevision:approved.auditRevision??{originalText:c.text,originalKnows:c.knows,reason:why}};
     }
    }
    if(decision==='approve'&&!approved.hidden&&c.knows.length&&['public','redacted'].includes(item.privacy))approved={...approved,knows:[],auditRevision:approved.auditRevision??{originalText:c.text,originalKnows:c.knows,reason}};
    if(decision==='approve'&&c.category==='divergence'){
     const ref=refs.find(r=>same(r,approved.source));
     if(!validDivergenceSource(approved,await read(ref))){decision='quarantine';why='Divergence requires verified original main-timeline history; '+reason;}
    }
    if(decision==='approve'&&c.category==='quote'){
     // Neither the new quote nor an auditor’s restatement can establish a
     // distinct earlier acquisition. Keep the quote and narrow just metadata.
     const safe=safeEchoDescription(approved.text);
     if(safe!==approved.text){const {resonance,resonanceWarnings,...rest}=approved;approved={...rest,text:safe,auditRevision:{...approved.auditRevision,originalText:approved.auditRevision?.originalText??approved.text,originalKnows:c.knows,reason}};}
     const ref=refs.find(r=>same(r,approved.source));
     if(item.privacy==='redacted'||!same(approved.source,c.source)||approved.quote!==c.quote||!validEchoSource(approved,await read(ref))||!approved.hidden&&s.facts.some(f=>f.category==='quote'&&f.hidden&&same(f.source,approved.source)&&f.quote===approved.quote)){decision='quarantine';why='Echo requires unchanged original words and reviewed audience; '+reason;}
    }
    if(decision==='approve'){
     const ref=refs.find(r=>same(r,approved.source));
     const issue=mirrorIssue(approved,await read(ref))??await patternProofIssue(approved,source=>read(refs.find(r=>same(r,source))));
     if(issue){decision='quarantine';why=issue+' · '+reason;}
    }
    if(decision==='approve'&&isCreativeStyleSlot(approved)&&!isProfileSlot(approved))profileRegistry=await profileReviewRegistry(c,s.entities??[],refs,read);
    if(decision==='approve'&&isProfileSlot(approved)){
     profileRegistry=await profileReviewRegistry(c,s.entities??[],refs,read);
     const canonical=restoreProfileOwner(c,approved,{entities:profileRegistry,records:[...s.facts,...s.candidates,...(s.evidenceQuarantine??[])]});
     if(!canonical){decision='quarantine';why='Personae: profile owner changed or missing · '+reason;}
     else approved=canonical;
    }
    if(decision==='approve'){
     if(!['genesis','anima'].includes(c.kind)||!approved.hidden&&approved.knows.length>0||c.scope==='unknown'||c.kind==='genesis'&&!enabled.genesis||c.kind==='anima'&&!enabled.anima){decision='quarantine';why='Identity, knowledge permissions, module activation or temporal scope needs review: '+reason}
     if(decision==='approve'&&item.consolidateWith!==undefined){
      const old=s.facts.find(f=>f.id===item.consolidateWith);
      const sameTime=old&&(!!old.historyOnly===!!approved.historyOnly&&old.lifecycle===approved.lifecycle||!old.historyOnly&&!old.lifecycle&&approved.historyOnly===true&&approved.lifecycle==='unknown');
      const sameMetadata=old&&old.category===approved.category&&old.scope===approved.scope&&(old.due??'')===(approved.due??'')&&(old.sourceMode??'')===(approved.sourceMode??'')&&(old.sourceBasis??'')===(approved.sourceBasis??'');
      if(c.recoveryPending&&old&&priorFacts.get(old.id)===item.consolidateFingerprint&&auditFingerprint(old)===item.consolidateFingerprint&&c.kind==='anima'&&!old.hidden&&!approved.hidden&&!old.knows?.length&&!approved.knows?.length&&animaStateKey(old)&&animaStateKey(old)===animaStateKey(approved)&&same(old.source,c.source)&&same(old.source,approved.source)&&sameMetadata&&sameTime){
       try{await recheckBundle(old,refs,read);duplicateOf=old.id;decision='consolidated';why='Same-source assertion already represented; '+reason}catch{}
      }
     }
     if(decision==='approve'&&animaLifecycleEligible(c)&&s.facts.some(f=>sameState(f,approved)&&same(f.source,approved.source)&&(f.text!==approved.text||!!f.historyOnly!==!!approved.historyOnly||f.lifecycle!==approved.lifecycle))){decision='quarantine';why='Competing state at same source: '+reason}
    }
    // A previously reviewed ECHO can gain only a separately evidenced
    // listener from the explicit repair lane. Ignore ONLY that exact
    // target's earlier unknown audience; other restrictions remain.
    const echoRepairTarget=c.echoListenerRecovery&&s.facts.find(f=>f.id===c.echoListenerRecovery.id&&auditFingerprint(f)===c.echoListenerRecovery.fingerprint&&f.category==='quote'&&f.hidden&&same(f.source,c.source)&&f.quote===c.quote&&f.text===c.text);
    if(decision==='approve'&&await restrictedSourceConflict(approved,echoRepairTarget?s.facts.filter(f=>f.id!==echoRepairTarget.id):s.facts,refs,read)){decision='quarantine';why='Canon guard: exact source carries a verified narrower private audience; review as restricted, without widening permissions · '+reason;}
    if(decision==='approve'&&approved.kind==='genesis'&&!approved.hidden&&s.facts.some(f=>f.kind==='genesis'&&f.hidden&&f.scope===approved.scope&&f.text===approved.text&&f.category===approved.category)){
     decision='quarantine';why='Canon guard: existing restricted exact proposition cannot silently become public; record explicit disclosure separately · '+reason;
    }
    if(decision==='approve'&&isCreativeStyleSlot(c)&&(!isCreativeStyleSlot(approved)||!await creativeStyleProof(approved,source=>read(refs.find(r=>same(r,source)))))){decision='quarantine';why='Creative voice requires exact original evidence and unchanged owner/medium · '+reason;}
    if(decision==='approve'&&isCreativeStyleSlot(approved)&&!approved.historyOnly){
     const prior=s.facts.filter(f=>isCreativeStyleSlot(f)&&sameState(f,approved)&&!f.historyOnly).map(f=>({f,index:refs.findIndex(r=>same(r,f.source))})).filter(x=>x.index>=0&&x.index<primary).sort((a,b)=>b.index-a.index)[0];
     if(prior&&prior.f.text!==approved.text&&!item.stateProof){decision='quarantine';why='Creative voice change needs exact original stateProof · '+reason;}
    }
    if(decision==='approve'&&isProfileSlot(approved)&&!validProfileOriginal(approved,await read(refs.find(r=>same(r,approved.source))),approved.quote)){decision='quarantine';why='Personae: exact original player-view evidence required · '+reason;}
    if(decision==='approve'&&isProfileSlot(approved)&&approved.hidden&&!approved.knows?.some(n=>String(n).normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim().toLowerCase()===profileParts(approved).observer)){decision='quarantine';why='Personae: player observation/knowledge was not independently established · '+reason;}
    if(decision==='approve'&&isProfileSlot(approved)&&!approved.historyOnly){
     const old=s.facts.filter(f=>isProfileSlot(f)&&sameState(f,approved)&&!f.historyOnly).map(f=>({f,index:refs.findIndex(r=>same(r,f.source))})).filter(x=>x.index>=0&&x.index<primary).sort((a,b)=>b.index-a.index)[0];
     if(old&&old.f.text!==approved.text&&!item.stateProof){decision='quarantine';why='NPC profile change needs exact original stateProof; '+reason;}
    }
    if(decision==='approve'&&isPsycheSlot(approved)&&!approved.historyOnly){
     const prior=s.facts.filter(f=>animaStateKey(f)===animaStateKey(approved)&&!f.historyOnly).map(f=>({f,index:refs.findIndex(r=>same(r,f.source))})).filter(x=>x.index>=0&&x.index<primary).sort((a,b)=>b.index-a.index)[0];
     if(prior&&prior.f.text!==approved.text){
      // Independent original observations, not repeated recap claims or a
      // single generated assertion. The auditor still judges their meaning.
      const witnesses=new Map();
      if(item.stateProof)for(const x of evidenceSources(approved)){
       const at=refs.findIndex(r=>same(r,x.source));if(at<=prior.index)continue;
       const row=await read(refs[at]);if(!validRow(row)||typeof x.quote!=='string'||!x.quote.trim()||!primaryProse(row).includes(x.quote))continue;
       const literal=x.quote.normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim();
       if(!witnesses.has(literal))witnesses.set(literal,{user:row.is_user===true,index:at});
      }
      if(!item.stateProof||(![...witnesses.values()].some(w=>w.user)&&witnesses.size<2)){decision='quarantine';why='Canon guard: durable psychological change needs explicit stateProof and independent original development, not one generated assertion · '+reason;}
     }
    }
    if(c.echoListenerRecovery){
     const target=c.echoListenerRecovery,old=s.facts.find(f=>f.id===target.id);
     const validTarget=old&&old.kind==='genesis'&&old.category==='quote'&&old.hidden===true&&old.scope==='current'&&same(old.source,c.source)&&old.quote===c.quote&&old.text===c.text&&priorFacts.get(old.id)===target.fingerprint&&auditFingerprint(old)===target.fingerprint;
     const additions=decision==='approve'&&validTarget&&approved.hidden&&approved.text===old.text&&approved.quote===old.quote?(approved.permissionProof??[]).filter(p=>p.reply===true&&old.unconfirmedKnows?.includes(p.name)&&!old.knows.includes(p.name)):[];
     if(additions.length){
      try{
       await recheckBundle(old,refs,read);
       const gained=new Set(additions.map(p=>p.name)),next={...old,knows:[...old.knows,...gained],unconfirmedKnows:old.unconfirmedKnows.filter(n=>!gained.has(n)),permissionProof:[...old.permissionProof,...additions]};
       await recheckBundle(next,refs,read);
       s.facts=s.facts.map(f=>f.id===old.id?next:f);
       decision='consolidated';duplicateOf=old.id;why='ECHO listener receipt independently verified in immediate original reply; '+reason;
      }catch{decision='dismissed';why='ECHO listener source changed; original quote retained';}
     }else{decision='dismissed';why='ECHO: no additional proven listener; original quote retained. '+why;}
    }
    if(decision==='approve'){
     const old=s.facts.find(f=>sameMemoryAssertion(f,approved)&&sameBundle(f,approved)||approved.kind==='anima'&&identicalReviewedAssertion(f,approved));
     if(old){try{await recheckBundle(old,refs,read);duplicateOf=old.id;decision='consolidated'}catch{}}
     
    }
    // Awareness observations supplement the reviewed assertion; they never
    // change its privacy, lifecycle or ordinary approval decision.
    let awarenessCount=0;
    if(decision==='approve'&&item.privacy==='public'&&item.awarenessProofs!==undefined&&chronosEnabled(s)){
     try{
      const individualAwareness=await bindAuditedAwareness(c,approved,item.awarenessProofs,refs,read,s.entities??[]);
      if(individualAwareness.length){approved={...approved,individualAwareness};awarenessCount=individualAwareness.length;}
     }catch{/* Optional evidence cannot block a valid assertion. */}
    }
    let awarenessConfirmed=0;
    // A confirmed observation updates only the independent ledger of the
    // exact earlier assertion. Never change its fact text or permissions.
    if(decision==='approve'&&item.privacy==='public'&&!approved.hidden&&approved.scope==='current'&&same(c.source,approved.source)&&chronosEnabled(s)&&Array.isArray(item.awarenessConfirmations)&&item.awarenessConfirmations.length<=4){
     const primaryRef=refs[primary],primaryRow=await read(primaryRef);
     for(const confirmation of item.awarenessConfirmations){
      try{
       const target=s.facts.find(f=>f.id===confirmation?.target);
       if(!awarenessAuditTarget(target)||!priorFacts.has(target.id)||priorFacts.get(target.id)!==auditFingerprint(target)||awarenessVersion(target)!==confirmation.version)continue;
       const at=refs.findIndex(r=>same(r,target.source));
       if(at<0||at>=primary)continue;
       await recheckBundle(target,refs,read);
       const option=sourceAwarenessOptions({...primaryRow,_memoryRef:primaryRef},new Map([[confirmation.version,target]])).find(o=>o.key===confirmation.key&&o.target===target.id);
       if(!option)continue;
       target.individualAwareness=[...(target.individualAwareness??[]),option.event];awarenessConfirmed++;
      }catch{/* Optional observation cannot invalidate the factual verdict. */}
     }
    }
    const review={id:c.id,status:decision,reason:why.slice(0,1000),at:now(),source:relocationOriginal?.source??c.source,...(supportFailure?{recoverySupportReview:{reason:supportFailure,proofs:item.supportProof,...(item.stateProof?{stateProof:item.stateProof}:{}),...(item.disclosureProof?{disclosureProof:item.disclosureProof}:{})}}:{}),...(item.awarenessProofs!==undefined?{awarenessCount}:{}),...(item.awarenessConfirmations!==undefined?{awarenessConfirmed}:{}),...(decision==='approve'&&!same(relocationOriginal?.source??c.source,approved.source)?{approvedSource:approved.source}:{}),...(decision==='approve'&&approved.lifecycle?{lifecycle:approved.lifecycle}:{}),...(duplicateOf?{duplicateOf,...(c.recoveryPending?{recoveredEvidence:{text:c.text,quote:c.quote,source:c.source,support:c.support??[]}}:{})}:{}),...(decision==='dismissed'?{text:c.text}:{}),...(decision==='approve'&&approved.auditRevision?{revised:true}:{}),...(decision==='approve'&&approved.uncertainty?{uncertainty:approved.uncertainty}:{}),...(decision==='approve'&&approved.historyOnly?{historical:true}:{}),...(decision==='approve'&&approved.unconfirmedKnows?.length?{unconfirmedPermissions:approved.unconfirmedKnows.length}:{})};
    if(decision==='approve'){
     const document=approved.category==='quote'?echoWritingArchive(approved,await read(refs.find(r=>same(r,approved.source)))):null;
     // Optional source-bound supersession of a previous custody/location fact.
     // Exact references and the prior audited assertion must still match.
     // The independently reviewed proof is not an audience disclosure.
     let objectSupersession;
     const os=item.objectSupersession,from=os?s.facts.find(f=>f.id===os.from):null;
     if(objectStatePair(from,approved)&&os.fromFingerprint===priorFacts.get(from.id)&&os.fromFingerprint===auditFingerprint(from)&&same(c.source,approved.source)){
      try{
       const first=await recheckBundle(from,refs,read),last=await recheckBundle(approved,refs,read),row=await read(refs[last]);
       if(first<last&&os.proof?.message===last+1&&typeof os.proof.quote==='string'&&os.proof.quote.trim().length>=8&&os.proof.quote.length<=16000&&primaryProse(await read(refs[first])).includes(from.quote)&&primaryProse(row).includes(os.proof.quote)){
        objectSupersession={from:from.id,fromFingerprint:auditFingerprint(from),toFingerprint:auditFingerprint(approved),source:approved.source,quote:os.proof.quote};
       }
      }catch{/* Optional invalid relation never changes an independent approval. */}
     }
     s.facts.push({...approved,...(objectSupersession?{objectSupersession}:{}),...(document?{echoDocument:document}:{}),approvedAt:now(),approval:'astral-auditor'});
    }
    else if(decision==='quarantine'||decision==='reject'){
     
     const {recoveryPending,recoveryReason,...record}=relocationOriginal??observationOriginal??unclassified??c;s.evidenceQuarantine.push({...record,audit:review,auditPolicy:5});
    }
    s.candidates=s.candidates.filter(x=>x.id!==c.id);
    s.evidenceAuditLog=[review,...s.evidenceAuditLog];results.push(review);
   }catch(e){
    const reason=String(e.message||e).slice(0,250),pending=s.candidates.find(c=>c.id===item?.id);
    results.push({id:item?.id,status:'error',reason});
    // Retain a candidate-specific diagnostic even when a later manual review
    // replaces the last report. No failed verdict is promoted or retried here.
    if(pending)s.evidenceAuditLog.unshift({id:pending.id,status:'apply-error',reason,source:pending.source,at:now()});
   }
  }
  // Full names may be approved later in the same batch. Reconcile only
  // independently approved spelling proposals blocked solely by overlap.
  for(const id of spellingOverlaps){
   const c=s.evidenceQuarantine.find(x=>x.id===id),review=results.find(x=>x.id===id&&x.status==='quarantine');
   if(!c||!review)continue;
   const known=await coveredNominaSpelling(c,s,refs,read,nameProposals);
   if(!known)continue;
   const reason=consolidateNomina(known,c,'astral-auditor');
   review.status='consolidated';review.reason=reason;review.duplicateOf=known.id;
   s.evidenceAuditLog=s.evidenceAuditLog.map(x=>x.id===id&&x.at===review.at?review:x);
   s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==id);
  }
  // The model may return the nickname verdict before the canonical one,
  // including a short-to-full promotion reconciled above. Only a genuinely
  // approved owner can absorb the independently approved variant.
  for(const id of variantDependencies){
   const c=s.evidenceQuarantine.find(x=>x.id===id),review=results.find(x=>x.id===id&&x.status==='quarantine');
   if(!c||!review||nameProposals.some(x=>x.id!==c.id&&!x.nominaProof?.variantOnly&&nameConflict(x.entity,c.entity)&&!shortSpellingPair(c.entity,x.entity)))continue;
   const target=await reviewedNominaVariantTarget(c,s,refs,read);if(!target)continue;
   addNominaVariants(target.owner,target.proof,c.source,c.volumeId);
   review.status='consolidated';review.reason='Independently reviewed public variant saved on the canonical pair approved in this batch';review.duplicateOf=target.owner.id;
   s.evidenceAuditLog=s.evidenceAuditLog.map(x=>x.id===id&&x.at===review.at?review:x);
   s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==id);
  }
  // A public verdict may precede its restricted counterpart in the same
  // atomic audit batch. Recheck NEW public approvals after all private
  // anchors are known, preserving the pending record and result order.
  for(const review of results.filter(x=>x.status==='approve')){
   const current=s.facts.find(f=>f.id===review.id);
   if(!current||current.hidden||priorFacts.has(current.id)||!await restrictedSourceConflict(current,s.facts,refs,read))continue;
   const {approvedAt,approval,...candidate}=current;
   s.facts=s.facts.filter(f=>f.id!==current.id);
   review.status='quarantine';review.reason='Canon guard: same audit batch established a narrower private source audience; review as restricted';
   s.evidenceQuarantine.push({...candidate,audit:review,auditPolicy:5});
  }
  // The diagnostic key is deliberately not copied into a reviewed fact,
  // result report, or RP memory block. It follows the existing atomic ledger
  // transaction and replay receipt, and remains untrusted even after capture.
  if(s.shadowRecallKeysEnabled===true&&s.mode==='chronicle')for(const item of a.items){
   if(!item.shadowRecallKey)continue;
   try{
    const review=results.find(x=>x.id===item.id&&x.status==='approve');
    const fact=review&&s.facts.find(f=>f.id===review.id);
    if(!fact)continue;
    const row=await read(refs.find(r=>same(r,fact.source)));
    const shadow=bindShadowKey(item.shadowRecallKey,fact,item,primaryProse(row));
    if(shadow)s.evidenceAuditLog=s.evidenceAuditLog.map(x=>x.id===review.id&&x.at===review.at?{...x,shadowRecallKey:shadow}:x);
   }catch{/* Invalid optional metadata must never change an ordinary verdict. */}
  }
  for(const check of s.evidenceChecks)if(!check.candidateIds.some(id=>s.candidates.some(c=>c.id===id)||(s.evidenceQuarantine??[]).some(c=>c.id===id))) {check.reviewed=true;check.reviewedAt??=now()}
  // The target must be newly approved and unchanged; the earlier endpoint
  // may be a source-verified reviewed fact bound to its supplied fingerprint.
  const graphResults=[];
  if(s.mode==='chronicle'&&s.stableConfig?.enabled===true&&s.stableConfig?.living===true){
   const approvedIds=new Set(results.filter(x=>x.status==='approve'&&!x.revised&&!x.approvedSource).map(x=>x.id));
   const byId=new Map(s.facts.map(f=>[f.id,f]));
   for(const item of a.items){
    const g=item.graphLink;if(!g)continue;
    const from=byId.get(g.from),to=byId.get(item.id);
    if(!(approvedIds.has(g.from)||from&&priorFacts.get(g.from)===g.fromFingerprint&&g.fromFingerprint===auditFingerprint(from))||!approvedIds.has(item.id)||g.from===item.id||!graphAuditEligible(from)||!graphAuditEligible(to)||item.privacy!=='public'||!['causes','related'].includes(g.kind)||typeof g.quote!=='string'||g.quote.trim().length<8||g.quote.length>1000)continue;
    const first=refs.findIndex(r=>same(r,from.source)),last=refs.findIndex(r=>same(r,to.source));
    if(first<0||last<=first)continue;
    try{
     await recheckBundle(from,refs,read);await recheckBundle(to,refs,read);
     if(priorFacts.has(from.id)&&!primaryProse(await read(refs[first])).includes(from.quote))continue;
     const row=await read(refs[last]);
     if(!validRow(row)||!primaryProse(row).includes(g.quote))continue;
     // Bind relation proof to the target's existing exact evidence. The
     // source row hash is already checked on projection and branch inheritance.
     if((s.memoryLinks??[]).some(l=>l.from===from.id&&l.to===to.id&&l.kind===g.kind))continue;
     const l={id:uid(),kind:g.kind,from:from.id,to:to.id,evidence:to.id,approvedAt:now(),approval:'astral-auditor',proof:{source:to.source,quote:g.quote,fromFingerprint:auditFingerprint(from),toFingerprint:auditFingerprint(to)}};
     s.memoryLinks=[...(s.memoryLinks??[]),l];graphResults.push(l.id);
    }catch{/* An optional link cannot invalidate already saved fact verdicts. */}
   }
  }
  const localRepairs=await repairLocalVerdicts(s,refs,read);
  for(const repair of localRepairs){const i=results.findIndex(r=>r.id===repair.id);if(i>=0)results[i]=repair;else results.push(repair);}
  s.evidenceReport={kind:'astral-audit',results,createdAt:now(),...(localRepairs.length?{localRepairs:localRepairs.length}:{}),...(graphResults.length?{graphLinks:graphResults}:{})};return;
 }
 if(a.type==='evidence-dismiss-quarantine'){
  const c=(s.evidenceQuarantine??[]).find(x=>x.id===a.id);if(!c)fail('Quarantined candidate missing',404);
  const entry={id:c.id,status:'dismissed',...(c.category==='quote'?{echoReceipt:echoReceipt(c.source,c.quote)}:{}),reason:'Dismissed by user; original story unchanged',text:c.text,source:c.source,at:now()};s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);s.evidenceAuditLog=[entry,...(s.evidenceAuditLog??[])];
  reconcileEvidenceReviews(s);return;
 }
 if(a.type==='evidence-rescue-exact'){
  const repaired=await repairLocalVerdicts(s,refs,read);
  if(repaired.length)s.evidenceReport={kind:'exact-rescue',results:repaired,createdAt:now()};
  return;
 }
 if(a.type==='evidence-requeue-verdict-repair'||a.type==='evidence-requeue-recovery'){
  const all=a.type==='evidence-requeue-recovery';
  if(s.candidates.some(c=>c.origin==='model'&&!c.auditRestored))fail('Finish pending audit before preparing recovery',409);
  if(s.memoryPaused||s.mode!=='chronicle')fail('Chronicle must be active',409);
  const results=await repairLocalVerdicts(s,refs,read);
  for(const c of [...(s.evidenceQuarantine??[])]){
   if(c.origin==='model'&&c.audit?.status==='quarantine'&&c.kind==='entity'&&c.audit.reason?.startsWith('Nomina: name overlap · ')&&Object.values(evidenceEnabled(s)).some(Boolean)){
    if(!all){results.push({id:c.id,status:'retained',reason:'Nomina: identity remains ambiguous or the original spelling proof changed'});continue;}
   }
   const echoRepair=c.origin==='model'&&c.audit?.status==='quarantine'&&c.category==='quote'&&/narration|spoken words|exact original words/i.test(c.audit.reason??'');
   if(c.origin!=='model'||isSceneTelemetry(c)||!echoRepair&&!(all?['quarantine','reject'].includes(c.audit?.status)&&(['genesis','anima','unclassified'].includes(c.kind)||c.kind==='entity'&&c.nominaProof):c.audit?.status==='quarantine'&&['genesis','anima'].includes(c.kind)&&isTechnicalQuarantine(c)))continue;
   try{
    const at=await recheckBundle(c,refs,read,{allowCitationRepair:!!c.citationRepair?.length&&(all||c.audit?.status==='quarantine'&&isTechnicalQuarantine(c))});
    const recoveredQuote=echoRepair?recoverEchoSpeech(await read(refs[at]),c.quote):null;
    if(echoRepair&&!recoveredQuote){results.push({id:c.id,status:'retained',reason:'No unique exact spoken span'});continue}
    if(s.candidates.some(x=>x.id===c.id)||s.facts.some(x=>x.id===c.id))fail('Candidate ID already in use',409);
    const {audit,auditRestored,...record}=c;
    s.candidates.push({...record,...(recoveredQuote?{quote:recoveredQuote}:{}),recoveryPending:true,recoveryReason:audit.reason});
    s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);
    s.evidenceAuditLog=[{id:c.id,status:'recovery-queued',reason:all?'Explicit archive recovery; no approval or knowledge change':'Explicit retry of incomplete verdict; no approval or knowledge change',previousVerdict:audit.status,source:c.source,at:now()},...(s.evidenceAuditLog??[])];
    results.push({id:c.id,status:'queued'});
   }catch(e){results.push({id:c.id,status:'retained',reason:String(e.message||e).slice(0,250)})}
  }
  s.evidenceReport={kind:all?'archive-recovery':'verdict-repair',results,createdAt:now()};return;
 }
 if(a.type==='evidence-requeue-history'){
  // Explicit user action only; never run paid audit from a memory mutation.
  for(const c of [...(s.evidenceQuarantine??[])]){
   if(c.audit?.status!=='quarantine'||c.auditPolicy===5)continue;
   if(isSceneTelemetry(c)){s.evidenceAuditLog=[{id:c.id,status:'dismissed',reason:'Superseded Live State snapshot',text:c.text,source:c.source,at:now()},...(s.evidenceAuditLog??[])];s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);continue}
   if(!['genesis','anima'].includes(c.kind)||c.scope==='unknown'||duplicate(s,c))continue;
   try{await recheckBundle(c,refs,read)}catch{continue}
   const {audit,auditRestored,...record}=c;s.candidates.push({...record});s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);
  }
  return;
 }
 if(a.type==='evidence-quarantine-restore'){
  const c=(s.evidenceQuarantine??[]).find(x=>x.id===a.id);if(!c)fail('Quarantined candidate missing',404);
  
  await recheckBundle(c,refs,read,{allowCitationRepair:true});
  const {audit,...record}=c;s.candidates.push({...record,auditRestored:true});s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==a.id);return;
 }
 if(a.type==='evidence-edit'){
  const c=s.candidates.find(x=>x.id===a.id);if(!c)fail('Candidate missing',409);
  if(a.support===undefined&&c.support?.length){if(a.message!==c.message)fail('Review supporting sources when changing primary message');await recheckBundle(c,refs,read);if(c.support.some(x=>!same(refs[x.message-1],x.source)))fail('Supporting source position changed; review citations explicitly',409)}
  const updated=await normalize({...a,kind:c.kind,support:a.support===undefined?c.support:a.support,resonance:a.resonance===undefined&&a.message===c.message&&a.quote===c.quote&&a.text===c.text?c.resonance:a.resonance},refs,read);const next={...updated,id:c.id,origin:c.origin,createdAt:c.createdAt,...(c.volumeId?{volumeId:c.volumeId}:{}),...(c.bundled?{bundled:true}:{})};
  if(duplicate(s,next))fail('Duplicate candidate');s.candidates=s.candidates.map(x=>x.id===c.id?next:x);return;
 }
 if(a.type==='evidence-review'||a.type==='evidence-quarantine-review'){
  const quarantine=a.type==='evidence-quarantine-review';
  if(quarantine&&s.candidates.some(c=>c.origin==='model'&&!c.auditRestored))fail('Finish Astral Auditor before reviewing quarantine',409);
  if(!Array.isArray(a.items)||!a.items.length||a.items.length>200)fail('Invalid review list');
  const variantReviewIds=new Set((quarantine?s.evidenceQuarantine:s.candidates).filter(c=>c.nominaProof?.variantOnly).map(c=>c.id));
  const reviewOrder=[...a.items].sort((a,b)=>Number(variantReviewIds.has(a?.id))-Number(variantReviewIds.has(b?.id)));
  for(const item of reviewOrder){
   try{
    let c=(quarantine?s.evidenceQuarantine:s.candidates).find(x=>x.id===item?.id);if(!c)fail('Candidate missing',409);
    if(!['approve','reject'].includes(item.decision))fail('Invalid decision');
    let consolidated=null,coveredSpelling=null,variantTarget=null,shortSpellingAdded=0;
    if(item.decision==='approve'){
     if(c.echoListenerRecovery)fail('ECHO: слушателя должен проверить аудитор',422);
     if(c.kind==='unclassified')fail('Тип записи должен определить аудитор',422);
     const needsOriginal=quarantine||isPsycheSlot(c)||isProfileSlot(c)||isCreativeStyleSlot(c)||c.citationRepair?.length;
     const {primary,missing}=needsOriginal?await quarantineSources(c,refs,read,{pending:!quarantine}):{primary:await recheckBundle(c,refs,read)};
     if(missing?.length){
      const repaired=await repairCandidateCitations({...c,citationRepair:missing.map(x=>x.id)},item.citationProofs,refs,read);
      if(!repaired){
       results.push({id:c.id,status:'error',needsOriginal:true,reason:'Выбери точную цитату из оригинала для каждого источника. Одного рекапа недостаточно.'});
       continue;
      }
      c=repaired;
     }
     if(c.nominaProof&&!nominaProof(await read(refs[primary]),{...c.entity,quote:c.quote,ruQuote:c.nominaProof.ruQuote,variants:c.nominaProof.variants,variantOnly:c.nominaProof.variantOnly}))fail('Name proof changed',422);
     const issue=mirrorIssue(c,await read(refs[primary]))??await patternProofIssue(c,source=>read(refs.find(r=>same(r,source))));if(issue)fail(issue,422);
     if(isCreativeStyleSlot(c)&&!await creativeStyleProof(c,source=>read(refs.find(r=>same(r,source)))))fail('Creative voice requires exact original evidence',422);
     if(isProfileSlot(c)&&!validProfileOriginal(c,await read(refs[primary]),c.quote))fail('Personae: exact original player-view evidence required',422);
     if(isProfileSlot(c)&&c.recoveryPending)fail('Personae: восстановление требует проверенного вердикта об осведомлённости и состоянии; неподтверждённый исходный текст сохранён',422);
     if(c.category==='quote'&&(!validEchoSource(c,await read(refs[primary]))||!c.hidden&&s.facts.some(f=>f.category==='quote'&&f.hidden&&same(f.source,c.source)&&f.quote===c.quote)))fail('Echo requires original words and unchanged knowledge permissions',422);
     if(await restrictedSourceConflict(c,s.facts,refs,read))fail('Canon guard: exact source carries a verified narrower private audience',422);
     if(c.nominaProof?.variantOnly){variantTarget=await reviewedNominaVariantTarget(c,s,refs,read);if(!variantTarget)fail('Nomina: сначала подтверди независимое каноническое имя.',422);}
     else if(c.nominaProof&&!quarantine){coveredSpelling=await coveredNominaSpelling(c,s,refs,read);if(!coveredSpelling&&(c.hidden||c.knows?.length||s.entities.length>=500||s.entities.some(e=>sameNamePair(e,c.entity)||nameConflict(e,c.entity))))fail('Resolve identity ambiguity before approval',422);}
     if(quarantine){
      // A human may resolve semantic uncertainty, not remove provenance or
      // canon constraints. Rejected or unsafe-to-apply records need correction.
      if(c.audit?.status!=='quarantine')fail('Only deferred records can be approved directly; rejected records need correction',422);
      if(isSceneTelemetry(c)||c.scope==='unknown')fail('Clarify temporal scope or durable evidence before approval',422);
      const enabled=evidenceEnabled(s);
      if(c.kind==='genesis'&&!enabled.genesis||c.kind==='anima'&&!enabled.anima||c.kind==='entity'&&!enabled.genesis&&!enabled.anima)fail('Enable the corresponding memory layer first',409);
      if(!c.hidden&&c.knows?.length||c.hidden&&c.knows?.length&&!Array.isArray(c.permissionProof))fail('Review explicit knowledge permissions before approval',422);
      if(c.kind==='genesis'&&!c.hidden&&s.facts.some(f=>f.kind==='genesis'&&f.hidden&&f.scope===c.scope&&f.text===c.text&&f.category===c.category))fail('Canon guard: restricted proposition cannot become public',422);
      if(animaLifecycleEligible(c)&&s.facts.some(f=>animaStateKey(f)===animaStateKey(c)&&same(f.source,c.source)&&(f.text!==c.text||!!f.historyOnly!==!!c.historyOnly||f.lifecycle!==c.lifecycle)))fail('Resolve competing state at the same source first',422);
      if(isPsycheSlot(c)&&!c.historyOnly&&s.facts.some(f=>animaStateKey(f)===animaStateKey(c)&&!f.historyOnly&&f.text!==c.text&&refs.findIndex(r=>same(r,f.source))>=0&&refs.findIndex(r=>same(r,f.source))<primary))fail('Canon guard: changed psychological state needs independently reviewed evidence',422);
      if(c.kind==='entity'){
       coveredSpelling=await coveredNominaSpelling(c,s,refs,read);
       if(!variantTarget&&!coveredSpelling&&(c.hidden||c.knows?.length||!c.entity||s.entities.length>=500||s.entities.some(e=>sameNamePair(e,c.entity)||nameConflict(e,c.entity))))fail('Resolve identity ambiguity before approval',422);
      }
     }
     if(c.kind==='entity'){
      if(!c.entity)fail('Invalid entity');
      // Deliberately never merge names, even identical bilingual aliases.
      if(variantTarget){
       consolidated=variantTarget.owner.id;shortSpellingAdded=addNominaVariants(variantTarget.owner,variantTarget.proof,c.source,c.volumeId);
       s.evidenceAuditLog.unshift({id:c.id,status:'consolidated',reason:'Explicitly reviewed public variant saved on its independently reviewed canonical pair',source:c.source,duplicateOf:consolidated,at:now()});
      }else if(coveredSpelling){
       consolidated=coveredSpelling.id;shortSpellingAdded=consolidateNomina(coveredSpelling,c,'manual-review');
       s.evidenceAuditLog.unshift({id:c.id,status:'consolidated',reason:shortSpellingAdded,source:c.source,duplicateOf:consolidated,at:now()});
      }else s.entities.push({...c.entity,id:uid(),source:c.source,quote:c.quote,approvedAt:now(),...(quarantine||c.nominaProof?{approval:'manual-review',...(c.nominaProof?{nominaProof:c.nominaProof}:{})}:{}),...(c.volumeId?{volumeId:c.volumeId,origin:c.origin}:{})});
     }else{
      
      const duplicateRecord=s.facts.find(x=>identicalReviewedAssertion(x,c));
      if(duplicateRecord){
       await recheckBundle(duplicateRecord,refs,read);
       consolidated=duplicateRecord.id;
       s.evidenceAuditLog.unshift({id:c.id,status:'consolidated',reason:'Identical reviewed assertion and evidence retained after explicit manual review',source:c.source,duplicateOf:consolidated,at:now()});
      }else{
       if(s.facts.some(x=>x.id===c.id||x.kind===c.kind&&x.text===c.text&&same(x.source,c.source)&&x.scope===c.scope&&x.slot===c.slot&&sameAudience(x,c)&&sameBundle(x,c)))fail('Existing record has different review metadata; compare both records before approval',422);
       const {audit,...record}=c;const document=c.category==='quote'?echoWritingArchive(c,await read(refs[primary])):null;s.facts.push({...record,...(document?{echoDocument:document}:{}),approvedAt:now(),...(quarantine?{approval:'manual-review'}:{})});
      }
     }
    }
    if(quarantine){
     s.evidenceQuarantine=s.evidenceQuarantine.filter(x=>x.id!==c.id);
     if(!consolidated)s.evidenceAuditLog=[{id:c.id,status:item.decision==='approve'?'manual-approved':'manual-rejected',...(c.category==='quote'?{echoReceipt:echoReceipt(c.source,c.quote)}:{}),reason:'Explicit user review after Astral Auditor',previousVerdict:c.audit?.status,source:c.source,at:now()},...(s.evidenceAuditLog??[])];
    }else{
     if(c.category==='quote'&&item.decision==='reject')s.evidenceAuditLog.unshift({id:c.id,status:'manual-rejected',reason:'ECHO declined by user',source:c.source,echoReceipt:echoReceipt(c.source,c.quote),at:now()});
     s.candidates=s.candidates.filter(x=>x.id!==c.id);
    }
    results.push({id:c.id,status:consolidated?'consolidated':item.decision,...(consolidated?{duplicateOf:consolidated,reason:shortSpellingAdded?'Проверенное написание сохранено в существующей карте Nomina.':'Идентичная проверенная запись уже существует; сохранена без изменений.'}:{})});
   }catch(e){results.push({id:item?.id,status:'error',reason:String(e.message||e).slice(0,250)})}
  }
  reconcileEvidenceReviews(s);
  const resultOrder=new Map(a.items.map((item,i)=>[item?.id,i]));results.sort((a,b)=>(resultOrder.get(a.id)??0)-(resultOrder.get(b.id)??0));
  s.evidenceReport={kind:quarantine?'quarantine-review':'review',results,createdAt:now()};return;
 }
 if(a.type==='evidence-support-edit'){
  const f=s.facts.find(x=>x.id===a.id);if(!f||a.reviewed!==true)fail('Reviewed fact required');
  // Explicit repair may replace stale support, but never silently change the primary source.
  // Validate primary independently; the complete replacement bundle below must
  // still preserve every existing permission proof. Never strip it from storage.
  const {permissionProof:ignoredProof,...primaryOnly}=f;
  await recheckBundle({...primaryOnly,support:[]},refs,read);
  const primary=refs.findIndex(r=>same(r,f.source))+1,support=await normalizeSupport(a.support,primary,refs,read);
  const next={...f};delete next.support;if(support.length)next.support=support;
  await recheckBundle(next,refs,read);
  // A relation was reviewed against the old assertion and its exact support.
  // Do not silently transfer that review to a changed bundle, including legacy links.
  if(auditFingerprint(next)!==auditFingerprint(f))s.memoryLinks=(s.memoryLinks??[]).filter(l=>![l.from,l.to,l.evidence].includes(f.id));
  s.facts=s.facts.map(x=>x.id===f.id?next:x);return;
 }
 if(a.type==='evidence-mnemonic-edit'){
  const f=s.facts.find(x=>x.id===a.id);if(!f||a.reviewed!==true)fail('Reviewed fact required');
  await recheckBundle(f,refs,read);
  const m=cleanMnemonic(a.resonance,f);if(m.issues.length)fail(m.issues.join('; ').slice(0,500),422);
  const next={...f};delete next.resonance;delete next.resonanceWarnings;if(m.value)next.resonance=m.value;
  s.facts=s.facts.map(x=>x.id===f.id?next:x);return;
 }
 if(a.type==='evidence-check-review'){
  const c=s.evidenceChecks.find(x=>x.id===a.id);if(!c||c.to>refs.length||digest(refs.slice(c.from-1,c.to))!==c.signature)fail('Checkpoint source changed',409);
  if(c.candidateIds.some(id=>s.candidates.some(x=>x.id===id)||(s.evidenceQuarantine??[]).some(x=>x.id===id)))fail('Review pending or quarantined candidates first',409);
  c.reviewed=true;c.reviewedAt=now();return;
 }
 if(a.type==='evidence-ask-dismiss'){const q=s.questions.find(x=>x.id===a.id);if(q){q.status='dismissed';q.dismissedAt=now();delete q.resolution}return}
 if(a.type==='evidence-entity-aliases'){
  const e=s.entities.find(x=>x.id===a.id);if(!e||a.reviewed!==true)fail('Reviewed entity and explicit spelling-only confirmation required',422);
  const en=names(a.aliases_en),ru=names(a.aliases_ru);
  if([...en,...ru].some(n=>/[<>\[\]{}\p{Cc}]/u.test(n)))fail('Invalid alias spelling',422);
  const next={...e,aliases_en:en,aliases_ru:ru};
  if(s.entities.some(x=>x.id!==e.id&&nameConflict(x,next)))fail('Ambiguous alias overlaps an existing name',409);
  e.aliases_en=en;e.aliases_ru=ru;e.aliasesByUser=true;return;
 }
 if(a.type==='evidence-entity-remove'){if(!s.entities.some(x=>x.id===a.id))fail('Entity missing',404);s.entities=s.entities.filter(x=>x.id!==a.id);return}
 fail('Unknown evidence operation');
}
export function evidenceProjection(facts,rowMap,{staleSlots=new Set(),profileEntities=[]}={}){
 const groups=new Map(),active=[],historical=[],conflicts=[],latestPrivate=new Map(),unresolved=[],closed=[],objectSuperseded=[];
 const canonicalSlot=slot=>canonicalCreativeSlot(canonicalProfileSlot(slot,profileEntities),profileEntities),slotOf=f=>canonicalSlot(f.slot),blocked=new Set([...staleSlots].map(canonicalSlot));
 for(const f of facts){
  const slot=slotOf(f),key=animaStateKey(slot===f.slot?f:{...f,slot});
  if(isSceneTelemetry(f)||f.historyOnly&&!key){historical.push(f);continue}
  if(!key){active.push(f);continue}
  if(blocked.has(slot)){historical.push(f);continue}
  const index=rowMap.get(f.source?.id)?.index??-1;
  if(f.hidden)latestPrivate.set(slot,Math.max(latestPrivate.get(slot)??-1,index));
  const g=groups.get(key);
  if(!g||index>g.index){if(g)historical.push(...g.items);groups.set(key,{index,items:[f]})}
  else if(index<g.index)historical.push(f);else g.items.push(f);
 }
 for(const [,g] of groups){
  const f=g.items[0],slot=slotOf(f);
  if(new Set(g.items.map(x=>JSON.stringify([x.text,!!x.historyOnly,x.lifecycle??'']))).size>1){conflicts.push(...g.items.map(f=>f.slot));historical.push(...g.items);continue}
  // A public assertion cannot outrank a restricted assertion from the very
  // same source. Do not replay the public value as current state.
  if(!f.hidden&&latestPrivate.has(slot)&&latestPrivate.get(slot)>=g.index){historical.push(...g.items);continue}
  for(const x of g.items){if(x.historyOnly){historical.push(x);if(x.lifecycle==='unknown')unresolved.push(x);else if(['fulfilled','cancelled'].includes(x.lifecycle))closed.push(x)}else active.push(x)}
 }
 // Projection callers supply already selected, source-verified branch
 // facts. Cross-audience transfer changes the narrator's current world
 // value, NOT what an absent former observer personally learned.
 const byId=new Map(facts.map(f=>[f.id,f])),targets=new Set(),objectSuccessors=new Map();
 for(const newer of facts){
  const os=newer.objectSupersession,older=os?byId.get(os.from):null;
  if(!objectStatePair(older,newer)||newer.approval!=='astral-auditor'||staleSlots.has(older.slot)||staleSlots.has(newer.slot)||conflicts.includes(older.slot)||conflicts.includes(newer.slot)||os.fromFingerprint!==auditFingerprint(older)||os.toFingerprint!==auditFingerprint(newer)||!same(os.source,newer.source)||typeof os.quote!=='string'||!os.quote.trim()||os.quote.length>16000)continue;
  const first=rowMap.get(older.source?.id),last=rowMap.get(newer.source?.id);
  if(!first||!last||first.index>=last.index||first.hash!==older.source.hash||last.hash!==newer.source.hash||!validRow(first.row)||!validRow(last.row)||!primaryProse(first.row).includes(older.quote)||!primaryProse(last.row).includes(os.quote))continue;
  targets.add(older.id);const successors=objectSuccessors.get(older.id)??new Set();successors.add(newer.id);objectSuccessors.set(older.id,successors);
 }
 for(let i=active.length-1;i>=0;i--)if(targets.has(active[i].id)){const [old]=active.splice(i,1);historical.push(old);objectSuperseded.push(old);}
 objectSuperseded.sort((a,b)=>(rowMap.get(a.source?.id)?.index??0)-(rowMap.get(b.source?.id)?.index??0));
 active.sort((a,b)=>(rowMap.get(a.source?.id)?.index??0)-(rowMap.get(b.source?.id)?.index??0));
 closed.sort((a,b)=>(rowMap.get(a.source?.id)?.index??0)-(rowMap.get(b.source?.id)?.index??0));
 return {active,historical,conflicts:[...new Set(conflicts)],unresolved,closed,objectSuperseded,objectSuccessors};
}

export function isTechnicalQuarantine(c){
 const reason=c?.audit?.reason??'';
 return /^(?:Public knowledge classification required;|State or permission proof was not supplied in original prose(?:;| \[)|Secret requires an explicit restricted verdict:|Restricted claim needs original evidence and explicit permissions:|Bundled recap locator requires original primary proof:|Citation repair requires exact original proof for every failed source)/.test(reason)||
  isProfileSlot(c)&&reason.startsWith('Personae: profile owner changed or missing')||
  parallelHistoryCandidate(c)&&reason.startsWith('Historical conversion requires a main-timeline state and an explicit past assertion:');
}
