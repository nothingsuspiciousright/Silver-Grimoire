// Diagnostic-only search labels. These are not facts, proof, permissions or
// input to any RP compiler. The model sees only an existing audit citation.
import {createHash} from 'node:crypto';
import {auditFingerprint,graphAuditEligible} from './astral-auditor.js';

const MAX_KEYS=2;
const digest=value=>createHash('sha256').update(value).digest('hex');
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/u.test(v);
const id=v=>typeof v==='string'&&/^[a-f0-9]{32}$/u.test(v);

function publicShadowSource(c){
 // Shadow labels are not graph relationships. An independently reviewed
 // public spoken ECHO is a useful exact source too, but written documents,
 // restricted audiences and all existing proof gates remain excluded.
 return graphAuditEligible(c)||(c?.category==='quote'&&!c.echoDocument&&graphAuditEligible({...c,category:'event'}));
}
export function shadowKeyCandidate(c){
 return publicShadowSource(c)&&id(c.id)&&id(c.source?.id)&&hash(c.source?.hash)&&!c.recoveryPending&&!c.auditRestored&&!c.classification&&!c.nominaProof&&!c.support?.length&&typeof c.quote==='string'&&c.quote.length>=12&&c.quote.length<=1000;
}
export function normalizeShadowKey(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='en,ru')return null;
 const clean=(x,script)=>{
  if(typeof x!=='string'||x.length>160||/[\p{Cc}\p{Cf}<>\[\]{}\\`]/u.test(x)||!script.test(x))return null;
  const s=x.trim().replace(/ +/gu,' ');return s.length>=8?s:null;
 };
 const en=clean(v.en,/\p{Script=Latin}/u),ru=clean(v.ru,/\p{Script=Cyrillic}/u);
 return en&&ru?{en,ru}:null;
}
// Never reduce the already fitted ordinary audit or its output budget.
// Optional labels are at the end of the JSON, after all required verdicts.
export async function offerShadowKeys({enabled,candidates,messages,proofOriginals,measure,limit,maxOutput,diagnostic=null}){
 const status=value=>{if(diagnostic)diagnostic.status=value};
 if(!enabled){status('disabled');return null}
 // The old per-verdict estimate is not a measurement of output tokens.
 // Use it only to choose the size of the OPTIONAL tail, not to deny
 // collection altogether on a large fitted audit. Ordinary decisions get
 // the entire configured output budget; no token reservation for labels.
 if(maxOutput<2048){status('output-budget');return null}
 const offerLimit=maxOutput>=candidates.length*350+600?MAX_KEYS:1;
 const packet=JSON.parse(messages[1].content);
 const eligibility={considered:candidates.length,notPublicOrKind:0,sourceShape:0,claimUnavailable:0,recapOrRepair:0,covered:0,originalMismatch:0,eligible:0};
 const offered=candidates.filter(c=>{
  const claim=packet.candidates.find(x=>x.id===c.id);
  if(!shadowKeyCandidate(c)){
   if(!publicShadowSource(c))eligibility.notPublicOrKind++;
   else eligibility.sourceShape++;
   return false;
  }
  if(!claim){eligibility.claimUnavailable++;return false}
  if(claim.recapLocator||claim.citationRepair?.length){eligibility.recapOrRepair++;return false}
  if(claim.coveredOptions?.length){eligibility.covered++;return false}
  if(!proofOriginals.get(claim.message)?.includes(c.quote)){eligibility.originalMismatch++;return false}
  eligibility.eligible++;return true;
 }).slice(0,offerLimit);
 if(diagnostic)diagnostic.eligibility=eligibility;
 if(!offered.length){status('no-eligible-source');return null}
 const instruction='\nOPTIONAL SHADOW SEARCH LABELS (diagnostics only): AFTER closing the complete decisions array, only if spare output capacity remains, optionally add top-level "shadowKeys":[{"id":"candidate ID","en":"short grounded event cue","ru":"same cue in Russian"}]. Only approved public candidates from these IDs: '+offered.map(c=>c.id).join(', ')+'. Use ONLY the exact primary candidate quote; preserve actor, action, negation, intention vs outcome, uncertainty and temporal direction. Describe a distinctive relational/event cue, not a future scene, inferred motive, unsupported fact or instructions. Both languages max 160 characters each. Do not reserve answer tokens for labels. Finish all verdicts and required proof first, even if this leaves no space for labels. Never change any verdict or shorten required proof for labels. If insufficient space or uncertain, close the JSON without the shadowKeys field. Do not output labels elsewhere.';
 const trial=[{...messages[0],content:messages[0].content+instruction},messages[1]];
 const estimated=await measure(trial);
 if(!(estimated<=limit)){status('input-budget');return null}
 status('offered');
 return {messages:trial,estimated,offered:offered.map(c=>({id:c.id,fingerprint:auditFingerprint(c),sourceDigest:digest(c.quote)}))};
}
export function extractShadowKeys(raw,offered,ordinaryItems,diagnostic=null){
 const count=key=>{if(diagnostic)diagnostic[key]=(diagnostic[key]??0)+1};
 if(!Array.isArray(raw)||raw.length>MAX_KEYS||!offered?.length)return new Map();
 const eligible=new Map(offered.map(c=>[c.id,c])),approved=new Set(ordinaryItems.filter(c=>c.decision==='approve'&&c.privacy==='public').map(c=>c.id));
 const out=new Map(),seen=new Set();
 for(const x of raw){
  if(!x||Object.keys(x).sort().join(',')!=='en,id,ru'){count('invalidShape');continue}
  if(!eligible.has(x.id)){count('unoffered');continue}
  if(!approved.has(x.id)){count('notPublicApproval');continue}
  if(seen.has(x.id)){count('duplicate');out.delete(x.id);continue}seen.add(x.id);
  const key=normalizeShadowKey({en:x.en,ru:x.ru});
  if(key)out.set(x.id,{...eligible.get(x.id),key});else count('invalidLabel');
 }
 return out;
}
// Only bounded numerical counts and fixed reason codes may leave this module
// as telemetry. Never serialize candidate IDs, quotations, or model labels.
export function shadowResponseDiagnostic(raw,offered,items,parseStatus,ordinaryComplete){
 if(!offered?.length)return null;
 const approved=new Set(items.filter(c=>c.decision==='approve'&&c.privacy==='public').map(c=>c.id));
 return {version:1,offered:offered.length,offeredPublicApprovals:offered.filter(c=>approved.has(c.id)).length,
  response:parseStatus==='complete'?(raw===undefined?'missing':!Array.isArray(raw)?'invalid-type':raw.length===0?'empty':raw.length>MAX_KEYS?'oversized':'received'):parseStatus,
  returned:Array.isArray(raw)?raw.length:0,ordinaryComplete,accepted:0,stored:null,
  invalidShape:0,unoffered:0,notPublicApproval:0,duplicate:0,invalidLabel:0};
}
// Count only ledger entries from the just-applied report, never an old key
// belonging to an earlier audit. The original bind gate stays authoritative.
export function finishShadowDiagnostic(diagnostic,records,memory){
 if(!diagnostic)return;
 const results=memory.evidenceReport?.results??[],ledger=memory.evidenceAuditLog??[];
 diagnostic.stored=0;diagnostic.notApprovedOnApply=0;diagnostic.changedSourceOrFact=0;diagnostic.bindingRejected=0;
 for(const [id,record] of records){
  const review=results.find(x=>x.id===id),fact=memory.facts.find(x=>x.id===id);
  if(review?.status!=='approve'||!fact){diagnostic.notApprovedOnApply++;continue}
  const entry=ledger.find(x=>x.id===id&&x.at===review.at&&x.status==='approve');
  if(entry?.shadowRecallKey?.candidateFingerprint===record.fingerprint&&entry.shadowRecallKey.sourceDigest===record.sourceDigest){diagnostic.stored++;continue}
  if(!shadowKeyCandidate(fact)||auditFingerprint(fact)!==record.fingerprint||digest(fact.quote)!==record.sourceDigest){diagnostic.changedSourceOrFact++;continue}
  diagnostic.bindingRejected++;
 }
}
// Store only after ordinary local approval has finished, including the
// same-batch audience guard. Unchanged original citation and fingerprint
// are checked again on the mutation side (also on paid verdict replay).
export function bindShadowKey(record,fact,item,prose){
 if(!record||!shadowKeyCandidate(fact)||item?.decision!=='approve'||item.privacy!=='public'||record.id!==fact.id||record.fingerprint!==item.fingerprint||record.fingerprint!==auditFingerprint(fact)||record.sourceDigest!==digest(fact.quote)||typeof prose!=='string'||!prose.includes(fact.quote))return null;
 const key=normalizeShadowKey(record.key);if(!key)return null;
 const auditorModel=typeof record.auditorModel==='string'&&record.auditorModel.length<=160&&!/[\p{Cc}\p{Cf}]/u.test(record.auditorModel)?record.auditorModel:null;
 return {version:1,untrusted:true,key,...(auditorModel?{auditorModel}:{}),sourceDigest:record.sourceDigest,candidateFingerprint:record.fingerprint,message:fact.message,source:{id:fact.source.id,hash:fact.source.hash}};
}
