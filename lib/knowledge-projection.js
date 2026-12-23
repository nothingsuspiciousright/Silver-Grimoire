// Compilation-local audience floor. No stored record, source reference,
// audit verdict or journal is changed here. A private match is a reason to
// withhold an unqualified competing projection, never to grant its audience.
import {originalAwarenessProof} from "./chronos.js";
const canonical=s=>typeof s==='string'?s.replace(/[\s\u2800]+/gu,' ').trim():'';
const sameSource=(a,b)=>a?.id&&a.id===b?.id&&a.hash===b?.hash;
const claimKey=(ref,scope,text)=>JSON.stringify([ref?.id,ref?.hash,scope,canonical(text)]);
const quoteKey=(ref,scope,quote)=>claimKey(ref,scope,quote);
export function audienceProjection(facts,rows,anchors=[]){
 const sourceRows=new Map(rows.map(r=>[r._memoryRef?.id,r]));
 const restrictedClaims=new Set(),restrictedQuotes=new Set();
 for(const f of facts){
  if(!f.hidden||!f.source?.id||!f.source?.hash||!canonical(f.text))continue;
  restrictedClaims.add(claimKey(f.source,f.scope,f.text));
  // Same complete original excerpt may support several assertions. A match
  // means uncertain permissions, NOT the same assertion or same knowers.
  if(canonical(f.quote).length>=16)restrictedQuotes.add(quoteKey(f.source,f.scope,f.quote));
 }
 for(const a of anchors){
  if(!['HIDDEN','KNOWN'].includes(a.scope)&&a.audienceDeferred!==true||!Number.isSafeInteger(a.source)||!canonical(a.text))continue;
  const row=rows[a.source],ref=row?._memoryRef;
  if(!ref?.id||!ref?.hash||row.is_hidden||row.is_system||row.worldPulseSwipeMismatch===true||
    row.extra?.type==='narrator'||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||
    Array.isArray(row.swipes)&&row.swipes[row.swipe_id??0]!==row.mes)continue;
  if(a.ref&&!sameSource(a.ref,ref))continue;
  // World Pulse anchors are provisional and exact claim only. No quote
  // similarity, names, nearby events, or graph connections count as proof.
  restrictedClaims.add(claimKey(ref,'current',a.text));
 }
 const restricted=new Set(),narrowed=new Set();
 const projected=facts.map(f=>{
  // New proof gates apply retroactively to delivery, without breaking a
  // valid old source bundle. Explicit owner-reviewed manual declarations
  // without machine proofs remain intact.
  if(f.hidden&&Array.isArray(f.permissionProof)&&f.knows?.length){
   const valid=f.permissionProof.filter(p=>{
    const r=sourceRows.get(p.source?.id);
    return sameSource(r?._memoryRef,p.source)&&originalAwarenessProof(r,p.name,p.quote);
   });
   const names=f.knows.filter(n=>valid.some(p=>p.name===n));
   if(names.length!==f.knows.length){
    narrowed.add(f.id);
    return {...f,knows:names,permissionProof:valid,unconfirmedKnows:[...new Set([...(f.unconfirmedKnows??[]),...f.knows.filter(n=>!names.includes(n))])],audienceProjection:'proof-unconfirmed'};
   }
  }
  if(f.hidden||!f.source?.id||!f.source?.hash)return f;
  if(!restrictedClaims.has(claimKey(f.source,f.scope,f.text))&&!restrictedQuotes.has(quoteKey(f.source,f.scope,f.quote)))return f;
  restricted.add(f.id);
  return {...f,hidden:true,knows:[],audienceProjection:'restriction-unconfirmed'};
 });
 return {facts:projected,restricted,narrowed};
}
export const AUDIENCE_NARRATIVE_RULES='Character knowledge is claim-specific: knowers of an event do not automatically know every detail, owner, identity, cause or private motive. Unmarked history is narrator context, not public disclosure. If a detail has a restricted audience anywhere, a duplicate, recap, graph link or inference cannot widen it. Before an NPC acts, speaks or suspects a specific detail, use only their established perceptions, received information or reasoning from those clues. Do not guess the narrator’s secret, invent offscreen disclosure or let a question presuppose an inaccessible fact. Let them ask an open question instead. A true suspicion is not confirmed knowledge.';
