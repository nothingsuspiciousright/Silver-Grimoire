import {createHash} from 'node:crypto';
const digest=refs=>createHash('sha256').update(JSON.stringify(refs.map(r=>[r.id,r.hash]))).digest('hex');
const key=r=>r.id+'\0'+r.hash;
const bundledCheck=c=>c.origin==='model'&&c.bundled===true;
const allRecords=s=>[...(s.candidates??[]),...(s.facts??[]),...(s.evidenceQuarantine??[])];
function legacyQuestions(s,check,source){
 // Legacy exports omitted question IDs. Recover only questions created in the
 // same extraction transaction, with an exact matching source reference.
 const ids=new Set(check.candidateIds??[]),members=allRecords(s).filter(r=>ids.has(r.id)&&r.origin==='model');
 const times=members.map(r=>Date.parse(r.createdAt)).filter(Number.isFinite),end=Date.parse(check.createdAt);
 if(!times.length||!Number.isFinite(end))return [];
 const begin=Math.min(...times);
 if(end<begin||end-begin>60000)return [];
 const sourceKeys=new Set(source.map(key));
 // Another extraction checkpoint during this interval makes attribution ambiguous.
 if((s.evidenceChecks??[]).some(c=>c.id!==check.id&&Date.parse(c.createdAt)>=begin&&Date.parse(c.createdAt)<=end))return [];
 return (s.questions??[]).filter(q=>!q.volumeId&&q.origin!=='manual'&&Date.parse(q.createdAt)>=begin&&Date.parse(q.createdAt)<=end&&q.source&&sourceKeys.has(key(q.source))).map(q=>q.id);
}
export function orphanedVolumeEvidence(s,refs){
 const volumes=new Set((s.volumes??[]).map(v=>v.id)),signatures=new Set((s.volumes??[]).filter(v=>v.source?.length).map(v=>digest(v.source)));
 const owners=new Set(),checks=[];
 for(const r of [...allRecords(s),...(s.questions??[]),...(s.entities??[]),...(s.evidenceChecks??[])]){
  if(r.volumeId&&!volumes.has(r.volumeId))owners.add(r.volumeId);
  if(r.sourcedAliases?.volumeId&&!volumes.has(r.sourcedAliases.volumeId))owners.add(r.sourcedAliases.volumeId);
  for(const p of r.aliasProofs??[])if(p.volumeId&&!volumes.has(p.volumeId))owners.add(p.volumeId);
 }
 for(const c of s.evidenceChecks??[]){
  if(c.volumeId){if(owners.has(c.volumeId))checks.push(c);continue}
  if(!bundledCheck(c)||signatures.has(c.signature)||!Number.isInteger(c.from)||!Number.isInteger(c.to)||c.from<1||c.to<c.from||c.to>refs.length)continue;
  const source=refs.slice(c.from-1,c.to);
  if(digest(source)===c.signature)checks.push(c);
 }
 return {owners,checks};
}
function cleanup(s,owners,checks,refs,resetApproved,volumeSource=null){
 const ids=new Set(checks.flatMap(c=>c.candidateIds??[])),questionIds=new Set(checks.flatMap(c=>c.questionIds??[]));
 for(const c of checks){
  if(c.volumeId||Array.isArray(c.questionIds)||!bundledCheck(c))continue;
  const source=volumeSource??refs.slice(c.from-1,c.to);
  if(digest(source)===c.signature)for(const id of legacyQuestions(s,c,source))questionIds.add(id);
 }
 const owned=r=>!!r.volumeId&&owners.has(r.volumeId)||!r.volumeId&&r.origin==='model'&&ids.has(r.id);
 const qOwned=q=>!!q.volumeId&&owners.has(q.volumeId)||!q.volumeId&&questionIds.has(q.id);
 const removedIds=new Set([...s.candidates,...(s.evidenceQuarantine??[]),...(resetApproved?s.facts:[])].filter(owned).map(r=>r.id));
 const removedChecks=new Set(checks.map(c=>c.id));
 s.candidates=s.candidates.filter(r=>!owned(r));
 s.evidenceQuarantine=(s.evidenceQuarantine??[]).filter(r=>!owned(r));
 s.questions=(s.questions??[]).filter(q=>!qOwned(q)).map(q=>{if(!q.resolution?.volumeId||!owners.has(q.resolution.volumeId))return q;const {resolution,...rest}=q;return {...rest,status:'open'}});
 s.evidenceChecks=(s.evidenceChecks??[]).filter(c=>!removedChecks.has(c.id)&&!(c.volumeId&&owners.has(c.volumeId)));
 if(resetApproved){
  s.facts=s.facts.filter(r=>!owned(r));
  s.entities=(s.entities??[]).filter(r=>!owned(r)).map(e=>{
   if(e.sourcedAliases?.volumeId&&owners.has(e.sourcedAliases.volumeId)){const {sourcedAliases,...rest}=e;e=rest}
   return Array.isArray(e.aliasProofs)?{...e,aliasProofs:e.aliasProofs.filter(p=>!p.volumeId||!owners.has(p.volumeId))}:e;
  });
  s.memoryLinks=(s.memoryLinks??[]).filter(l=>![l.from,l.to,l.evidence].some(id=>removedIds.has(id)));
 }
 // Audit history is historical diagnostics, not active evidence. Keep it.
 if(s.evidenceReport&&(removedChecks.has(s.evidenceReport.checkpoint)||s.evidenceReport.results?.some(r=>removedIds.has(r.id))))s.evidenceReport=null;
}
export function removeVolumeEvidence(s,v,refs,{resetApproved=false}={}){
 const signature=digest(v.source);
 const checks=(s.evidenceChecks??[]).filter(c=>c.volumeId===v.id||!c.volumeId&&bundledCheck(c)&&c.signature===signature);
 cleanup(s,new Set([v.id]),checks,refs,resetApproved,v.source);
}
export function clearOrphanVolumeEvidence(s,refs,{resetApproved=false}={}){
 const {owners,checks}=orphanedVolumeEvidence(s,refs);
 cleanup(s,owners,checks,refs,resetApproved);
}
