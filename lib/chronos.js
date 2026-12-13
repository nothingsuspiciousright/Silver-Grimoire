// Chronos: source-bound evidence of awareness, never inferred acquisition dates.
import {evidenceRefIndex,evidenceRefsValid} from './evidence-sources.js';
export const CHRONOS_RULES='Historical narrator context only: no heading (including Entities), ordinary narrative, recalled excerpt or unresolved thread grants character knowledge. Preserve who knew what at each cited event; do not backdate later disclosures. Explicit original permission evidence takes precedence. A proof message establishes awareness by that source, not necessarily first acquisition. Unknown permissions remain unknown; never infer publicity from missing secret labels.';
export const CHRONOS_PROJECTION='Narrator history, not disclosure. No section grants knowledge. Do not backdate later awareness; uncertain permissions stay unknown.';
export const CHRONOS_SYNTHESIS=' '+CHRONOS_RULES+' In Entities include only nonrestricted identity details. Even if an ordinary source repeats a restricted claim, do not present it as public. Omit restricted contents retained separately; describe the disclosure event without restating the secret. If permissions are unclear, use a neutral source reference, not a new assertion of knowledge.';
export function knowledgeEvidence(f,rowMap){
 if(!f?.hidden)return '';
 const names=Array.isArray(f.knows)?f.knows:[];
 if(!names.length)return '';
 const proofs=Array.isArray(f.permissionProof)?f.permissionProof:[];
 const dates=names.flatMap(name=>{
  const p=proofs.find(x=>x.name===name),r=rowMap.get(p?.source?.id);
  return r&&r.hash===p.source.hash&&Number.isSafeInteger(r.index)?[name+' by m'+(r.index+1)]:[];
 });
 // Missing dates have the same explicit meaning in the shared verified-memory
 // header; repeating that sentence for every historical secret wastes budget.
 return dates.length?' · AWARENESS EVIDENCE: '+dates.join('; '):'';
}
// Narrow lexical warning, not a semantic privacy classifier. No automatic
// rewriting, declassification, permission grants, or paid review.
const words=s=>String(s??'').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
function windows(s,n=6){
 const w=words(s),out=new Set();for(let i=0;i+n<=w.length;i++)out.add(w.slice(i,i+n).join(' '));return out;
}
export function epochKnowledgeReview(snapshot,synthesis,facts=[],refs=[]){
 const phrases=new Set(),ids=new Set((snapshot?.source??[]).map(r=>r.id)),index=evidenceRefIndex(refs);
 for(const p of snapshot?.partitions??[])for(const pin of p.pins??[])for(const w of windows(pin.text))phrases.add(w);
 for(const f of facts){
  if(!f.hidden||!ids.has(f.source?.id)||!evidenceRefsValid(f,index))continue;
  for(const w of windows(f.text))phrases.add(w);
 }
 const lines=String(synthesis??'').split(/\r?\n/),matches=[];
 for(let i=0;i<lines.length;i++){
  if([...windows(lines[i])].some(w=>phrases.has(w)))matches.push(i+1);
 }
 return {version:1,matchedLines:matches.slice(0,40),matches:matches.length,method:'exact-six-word-overlap',semanticReview:false};
}
