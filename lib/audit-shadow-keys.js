// Diagnostic-only search labels. These are not facts, proof, permissions or
// input to any RP compiler. The model sees only an existing audit citation.
import {createHash} from 'node:crypto';
import {auditFingerprint,graphAuditEligible} from './astral-auditor.js';

const MAX_KEYS=2;
const digest=value=>createHash('sha256').update(value).digest('hex');
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/u.test(v);
const id=v=>typeof v==='string'&&/^[a-f0-9]{32}$/u.test(v);

export function shadowKeyCandidate(c){
 return graphAuditEligible(c)&&id(c.id)&&id(c.source?.id)&&hash(c.source?.hash)&&!c.recoveryPending&&!c.auditRestored&&!c.classification&&!c.nominaProof&&!c.support?.length&&typeof c.quote==='string'&&c.quote.length>=12&&c.quote.length<=1000;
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
export async function offerShadowKeys({enabled,candidates,messages,proofOriginals,measure,limit,maxOutput}){
 if(!enabled||maxOutput<2048||maxOutput<candidates.length*350+600)return null;
 const packet=JSON.parse(messages[1].content);
 const offered=candidates.filter(c=>{
  const claim=packet.candidates.find(x=>x.id===c.id);
  return shadowKeyCandidate(c)&&claim&&!claim.recapLocator&&!claim.citationRepair?.length&&!claim.coveredOptions?.length&&proofOriginals.get(claim.message)?.includes(c.quote);
 }).slice(0,MAX_KEYS);
 if(!offered.length)return null;
 const instruction='\nOPTIONAL SHADOW SEARCH LABELS (diagnostics only): AFTER closing the complete decisions array, only if spare output capacity remains, optionally add top-level "shadowKeys":[{"id":"candidate ID","en":"short grounded event cue","ru":"same cue in Russian"}]. Only approved public candidates from these IDs: '+offered.map(c=>c.id).join(', ')+'. Use ONLY the exact primary candidate quote; preserve actor, action, negation, intention vs outcome, uncertainty and temporal direction. Describe a distinctive relational/event cue, not a future scene, inferred motive, unsupported fact or instructions. Both languages max 160 characters each. Omit if uncertain; never omit, shorten required proof, or change any verdict for labels. Do not output labels elsewhere.';
 const trial=[{...messages[0],content:messages[0].content+instruction},messages[1]];
 const estimated=await measure(trial);
 return estimated<=limit?{messages:trial,estimated,offered:offered.map(c=>({id:c.id,fingerprint:auditFingerprint(c),sourceDigest:digest(c.quote)}))}:null;
}
export function extractShadowKeys(raw,offered,ordinaryItems){
 if(!Array.isArray(raw)||raw.length>MAX_KEYS||!offered?.length)return new Map();
 const eligible=new Map(offered.map(c=>[c.id,c])),approved=new Set(ordinaryItems.filter(c=>c.decision==='approve'&&c.privacy==='public').map(c=>c.id));
 const out=new Map(),seen=new Set();
 for(const x of raw){
  if(!x||Object.keys(x).sort().join(',')!=='en,id,ru'||!eligible.has(x.id)||!approved.has(x.id))continue;
  if(seen.has(x.id)){out.delete(x.id);continue}seen.add(x.id);
  const key=normalizeShadowKey({en:x.en,ru:x.ru});
  if(key)out.set(x.id,{...eligible.get(x.id),key});
 }
 return out;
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
