import {selectedEvidenceRow} from './source-selection.js';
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
  if(!ref?.id||!ref?.hash||row.is_hidden||row.is_system||!selectedEvidenceRow(row)||
    row.extra?.type==='narrator'||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true)continue;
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
export const AUDIENCE_NARRATIVE_RULES="EPISTEMIC BOUNDARIES: Narrator context and unmarked history do not establish NPC knowledge. Audience restrictions override duplicates, recaps and links until actual disclosure or acquisition. Knowing an event does not grant its details. At the exact beat an NPC speaks, acts, thinks or suspects, silently verify each specific detail against actual perception, prior disclosure, an established ability used at the acquisition beat, or deduction from personally accessible evidence. Ability, proximity, surveillance and being mentioned in someone’s thoughts do not establish acquisition. Scene/POV cuts (MEANWHILE) transfer no knowledge. Later reveals never justify earlier awareness; never invent offscreen acquisition. Do not retroactively invent a witness, report, overhearing or mind-reading to explain a callback. A new acquisition must occur before use of the detail; ordinary and extraordinary senses can act naturally within established limits. Questions must not presuppose inaccessible facts; correct guesses remain unconfirmed. If knowledge is missing, omit the detail, ask openly, or let an informed character disclose it naturally.";
