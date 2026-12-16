// Optional recall economy, never a mutation of the historical ledger.
// Exact owner, scope, visibility and audience are part of equivalence.
// An identical declaration can recur without proving a stable state.
const normal=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').trim();
export function recallSignature(e){
 // Keyed episodes carry independent chronological semantics. Their existing
 // arc/thread reconciliation, not text equality, controls their retrieval.
 if(e.arcKey||e.threadKey||e.evolution||e.lacuna?.recentUpdates?.length)return null;
 if(!e.owner&&!e.subject)return null;
 return JSON.stringify([e.kind,e.owner??null,e.subject??null,e.scope??'unknown',e.hidden===true,e.readerVisibility??'unspecified',e.visibilityBasis??'unspecified',[...new Set(e.declaredAudience??[])].sort(),[...new Set(e.confirmedKnows??[])].sort(),e.itemKey??null,e.itemLink??null,normal(e.text)]);
}
export function groupRepeatedRecall(ranked){
 const seen=new Map(),unique=[];
 let repeated=0;
 // Ranking is already established. Keep the best representative, retain
 // all other source observations on disk. No claim of continuous duration.
 for(const r of ranked){
  const key=recallSignature(r.e);
  if(key===null){unique.push(r);continue}
  if(seen.has(key)){repeated++;continue}
  seen.set(key,r.e.id);unique.push(r);
 }
 return {ranked:unique,repeated};
}

// Count distinct message positions, not annotations, events, duration or
// inferred habits. Caller supplies the active source-validated ledger.
// Recurrence is optional display metadata, never a persistent state.
export function repeatedObservationIndex(episodes){
 const groups=new Map();
 for(const e of episodes){
  const key=recallSignature(e);
  if(key===null||!['private','belief','residue'].includes(e.kind)||!Number.isSafeInteger(e.message)||e.message<1)continue;
  let g=groups.get(key);if(!g){g={messages:new Set(),first:e.message,last:e.message};groups.set(key,g);}
  g.messages.add(e.message);g.first=Math.min(g.first,e.message);g.last=Math.max(g.last,e.message);
 }
 const repeated=new Map();
 for(const [key,g] of groups)if(g.messages.size>1)repeated.set(key,{distinctMessages:g.messages.size,firstMessage:g.first,lastMessage:g.last,status:'repeated attributed observation, not event count or continuous state'});
 return repeated;
}
