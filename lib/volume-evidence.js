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
  if(r.resolution?.volumeId&&!volumes.has(r.resolution.volumeId))owners.add(r.resolution.volumeId);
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
// Recover only orphan-owned automatic memory fully bound to this exact
// selected contiguous volume's sources. An older owner may span multiple
// replacement volumes, have stale citations, or have independent later
// evidence: never delete that whole owner on a neighboring volume removal.
export function coveredOrphanOwners(s,refs,volume){
 const source=volume?.source??[],at=refs.findIndex(r=>r.id===source[0]?.id&&r.hash===source[0]?.hash);
 if(at<0||!source.length||!source.every((r,i)=>refs[at+i]?.id===r.id&&refs[at+i]?.hash===r.hash))return new Set();
 const {owners}=orphanedVolumeEvidence(s,refs),valid=new Set(owners),seen=new Set(),covered=new Set(source.map(key));
 const contains=r=>!!r?.id&&!!r?.hash&&covered.has(key(r));
 const consider=(owner,proofs,independent=false)=>{if(!owners.has(owner))return;seen.add(owner);if(independent||!proofs.length||proofs.some(r=>!contains(r)))valid.delete(owner)};
 for(const r of [...allRecords(s),...(s.entities??[]),...(s.questions??[])]){
  const proofs=[r.source,...(r.support??[]).map(p=>p.source),...(r.permissionProof??[]).map(p=>p.source),...(r.individualAwareness??[]).map(p=>p.source)];
  if(r.disclosureProof?.source)proofs.push(r.disclosureProof.source);
  if(r.auditRevision?.stateProof?.source)proofs.push(r.auditRevision.stateProof.source);
  for(const p of r.auditRevision?.recoverySupportProofs??[])proofs.push(p.source);
  consider(r.volumeId,proofs,r.origin==='manual'||r.canonicalByUser===true);
  if(r.resolution)consider(r.resolution.volumeId,[r.resolution.source]);
  if(r.sourcedAliases)consider(r.sourcedAliases.volumeId,[r.sourcedAliases.source]);
  for(const p of r.aliasProofs??[])consider(p.volumeId,[p.source]);
 }
 for(const c of s.evidenceChecks??[]){
  if(!owners.has(c.volumeId))continue;
  const range=Number.isInteger(c.from)&&Number.isInteger(c.to)&&c.from>=1&&c.to>=c.from&&c.to<=refs.length?refs.slice(c.from-1,c.to):[];
  consider(c.volumeId,range,digest(range)!==c.signature||c.origin!=='model');
 }
 return new Set([...valid].filter(id=>seen.has(id)));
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
  // Extraction receipts may prevent an ECHO from being extracted again.
  // Remove only audit entries whose owner or originating candidate is
  // proven to belong to the deleted auto-memory. Independent reviews stay.
  s.evidenceAuditLog=(s.evidenceAuditLog??[]).filter(entry=>!owners.has(entry.volumeId)&&!ids.has(entry.id)&&!removedIds.has(entry.id)&&!(entry.archivedCandidate&&owned(entry.archivedCandidate)));
 }
 // Candidate-only cleanup retains historical review decisions.
 if(s.evidenceReport&&(removedChecks.has(s.evidenceReport.checkpoint)||s.evidenceReport.results?.some(r=>removedIds.has(r.id))))s.evidenceReport=null;
}
export function removeVolumeEvidence(s,v,refs,{resetApproved=false,includeCoveredOrphans=false}={}){
 const signature=digest(v.source),owners=new Set([v.id,...(resetApproved&&includeCoveredOrphans?coveredOrphanOwners(s,refs,v):[])]);
 const checks=(s.evidenceChecks??[]).filter(c=>owners.has(c.volumeId)||!c.volumeId&&bundledCheck(c)&&c.signature===signature);
 cleanup(s,owners,checks,refs,resetApproved,v.source);
}
export function clearOrphanVolumeEvidence(s,refs,{resetApproved=false}={}){
 const {owners,checks}=orphanedVolumeEvidence(s,refs);
 cleanup(s,owners,checks,refs,resetApproved);
}
