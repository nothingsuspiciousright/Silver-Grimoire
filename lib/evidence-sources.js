// Explicit source bundles, not automatic consolidation of claims.
import {primaryProse} from './audit-source-packet.js';
import {validEchoSource,echoReplyEvidence} from './echoes.js';
import {validDivergenceSource} from './divergence.js';
export const sameEvidenceRef=(a,b)=>!!a&&!!b&&a.id===b.id&&a.hash===b.hash;
// A canonical ref/hash is insufficient if the supplied row's selected
// swipe contradicts its message. Empty legacy swipe arrays carry no claim.
import {selectedEvidenceRow} from './source-selection.js';
export {selectedEvidenceRow};
export const eligibleEvidenceRow=r=>selectedEvidenceRow(r)&&!r.is_system&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true;
export function evidenceSources(f){
 if(!f?.source)return [];
 return [{source:f.source,quote:f.quote,message:f.message},...(Array.isArray(f.support)?f.support:[])];
}
export function evidenceRefIndex(refs){
 const index=new Map();for(const r of refs){if(!r?.id)continue;index.set(r.id,index.has(r.id)?null:r)}return index;
}
// Private audiences never merge implicitly.
// Parallel obligations are part of the played timeline, not alternate history.
export const animaLifecycleEligible=f=>!!(f?.kind==='anima'&&f.slot&&(f.scope==='current'||f.scope==='meanwhile'&&f.category==='obligation'&&/^obligation:.+$/u.test(f.slot)));
export const animaStateKey=f=>animaLifecycleEligible(f)?JSON.stringify([f.slot,f.hidden===true?'private':'public',f.hidden?[...new Set(f.knows??[])].sort():[]]):null;
export function permissionRefsValid(f,index){
 if(f.permissionProof===undefined)return true;
 if(!f.hidden||!Array.isArray(f.permissionProof)||!Array.isArray(f.knows)||f.permissionProof.length!==f.knows.length)return false;
 const names=new Set(),sources=evidenceSources(f);
 const replyAllowed=f.kind==='genesis'&&f.category==='quote'&&f.scope==='current'&&f.hidden===true;
 for(const p of f.permissionProof){
  if(!p||!f.knows.includes(p.name)||names.has(p.name)||!p.source||typeof p.quote!=='string'||!p.quote.trim()||!sameEvidenceRef(index.get(p.source.id),p.source)||!(sources.some(x=>sameEvidenceRef(x.source,p.source))||replyAllowed&&p.reply===true&&!sameEvidenceRef(f.source,p.source)))return false;
  names.add(p.name);
 }
 return names.size===f.knows.length;
}
export function permissionBundleValid(f,map){
 if(f.permissionProof===undefined)return true;
 if(!Array.isArray(f.permissionProof))return false;
 const index=new Map([...evidenceSources(f),...f.permissionProof.filter(p=>p?.reply===true)].filter(x=>x?.source).map(x=>[x.source.id,{id:x.source.id,hash:map.get(x.source.id)?.hash}]));
 if(!permissionRefsValid(f,index))return false;
 return f.permissionProof.every(p=>{const hit=map.get(p.source.id);if(!eligibleEvidenceRow(hit?.row)||!primaryProse(hit.row).includes(p.quote))return false;
  return p.reply!==true||echoReplyProofCurrent(f,p,map);
 });
}
// The listener proof is independently source-bound; a removed/changed
// reply removes only that listener in a projection, never the literal ECHO.
function echoReplyProofCurrent(f,p,map){
 const primary=map.get(f.source?.id),reply=map.get(p.source?.id);
 return !!primary&&!!reply&&primary.hash===f.source.hash&&reply.hash===p.source.hash&&reply.index===primary.index+1&&echoReplyEvidence(f,primary.row,reply.row,p.quote);
}
function narrowReplyPermissions(f,keep){
 if(!f?.permissionProof?.some(p=>p.reply===true))return f;
 const removed=f.permissionProof.filter(p=>p.reply===true&&!keep(p));
 if(!removed.length)return f;
 const names=new Set(removed.map(p=>p.name));
 return {...f,knows:f.knows.filter(n=>!names.has(n)),unconfirmedKnows:[...new Set([...(f.unconfirmedKnows??[]),...names])],permissionProof:f.permissionProof.filter(p=>!names.has(p.name))};
}
export function narrowEchoReplyPermissions(f,map){return narrowReplyPermissions(f,p=>echoReplyProofCurrent(f,p,map))}
export function inheritEchoReplyPermissions(f,index,positions){return narrowReplyPermissions(f,p=>sameEvidenceRef(index.get(p.source?.id),p.source)&&positions.get(p.source.id)===positions.get(f.source.id)+1)}
export function evidenceRefsValid(f,refs){
 const sources=evidenceSources(f),index=refs instanceof Map?refs:evidenceRefIndex(refs);
 return sources.length>0&&sources.every(x=>sameEvidenceRef(index.get(x.source?.id),x.source))&&permissionRefsValid(f,index);
}
export function evidenceRowMap(rows){
 const map=new Map(),duplicate=new Set();
 for(const [index,row] of rows.entries()){
  const ref=row._memoryRef;if(!ref?.id)continue;
  if(map.has(ref.id)){duplicate.add(ref.id);continue}
  map.set(ref.id,{index,hash:ref.hash,row});
 }
 for(const id of duplicate)map.delete(id);
 return map;
}
export function verifyEvidenceBundle(f,map,{legacyQuoteOptional=false,allowCitationRepair=false}={}){
 if(f?.citationRepair?.length&&!allowCitationRepair)return null;
 const sources=evidenceSources(f);if(!sources.length)return null;
 const seen=new Set(),out=[];
 for(const [i,x] of sources.entries()){
  const hit=map.get(x.source?.id);if(!hit||seen.has(x.source.id)||hit.hash!==x.source.hash||!eligibleEvidenceRow(hit.row))return null;
  const quote=x.quote;
  if(i===0&&f.category==='quote'&&!validEchoSource(f,hit.row))return null;
  if(f.category==='divergence'&&!validDivergenceSource(f,hit.row,quote))return null;
  if(!(i===0&&legacyQuoteOptional&&!f.support?.length&&quote===undefined)&&!(typeof quote==='string'&&quote.trim()&&typeof hit.row.mes==='string'&&(hit.row.mes.includes(quote)||allowCitationRepair&&f.citationRepair?.includes(x.source.id))))return null;
  if(i&&hit.index>=out[0].number-1)return null;
  seen.add(x.source.id);out.push({number:hit.index+1,source:x.source,quote});
 }
 return permissionBundleValid(f,map)?out:null;
}

// A narrowly scoped reconciliation: an old public Anima record with a
// stale supporting quotation is not a current-state blocker if its primary
// source is still exact and a strictly later, fully verified public state
// supersedes it. Never repair, merge or rewrite the evidence ledger here.
export function reconcileHistoricalSupport(all,verified,map,links=[]){
 const valid=new Set(verified.map(f=>f.id)),linked=new Set(links.flatMap(l=>[l.from,l.to,l.evidence]));
 const slots=new Map(),retired=[];
 for(const f of all)if(animaStateKey(f)){if(!slots.has(f.slot))slots.set(f.slot,[]);slots.get(f.slot).push(f)}
 const ordinary=f=>f.kind==='anima'&&f.scope==='current'&&!!f.slot&&!f.hidden&&!f.knows?.length&&f.permissionProof===undefined&&!f.uncertainty&&!f.sourceMode&&!f.sourceBasis&&!linked.has(f.id)&&!f.historyOnly&&!f.lifecycle;
 // Every stale assertion in a slot must use the same peer verdict. Cache
 // it once, including a rejected verdict, instead of rescanning its history.
 const latestBySlot=new Map();
 const latestOrdinary=slot=>{
  if(latestBySlot.has(slot))return latestBySlot.get(slot);
  let latest=-Infinity,current=null,tied=false,allowed=true;
  for(const p of slots.get(slot)??[]){
   const at=map.get(p.source?.id)?.index;
   if(!ordinary(p)||!Number.isInteger(at)){allowed=false;break}
   if(at>latest){latest=at;current=p;tied=false}else if(at===latest)tied=true;
  }
  const verdict=allowed&&!tied&&current&&valid.has(current.id)?{latest,id:current.id}:null;
  latestBySlot.set(slot,verdict);return verdict;
 };
 for(const f of all){
  if(valid.has(f.id)||!ordinary(f)||!f.support?.length)continue;
  const primary=verifyEvidenceBundle({...f,support:[]},map);
  if(!primary)continue;
  const current=latestOrdinary(f.slot);
  if(!current||current.latest<=primary[0].number-1)continue;
  retired.push({id:f.id,supersededBy:current.id});
 }
 return retired;
}
