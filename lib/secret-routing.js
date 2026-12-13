import {eligiblePrivateAnchor} from './aegis-cross-layer.js';
import {knowledgeEvidence} from './chronos.js';
import {auditFingerprint} from './astral-auditor.js';
// A disposable, source-bound routing index. Exact proposition equivalence
// is intentionally narrower than a shared subject, name or theme.
export function secretRoutingIndex(records,rowMap){
 const groups=new Map(),byId=new Map(),topics=new Map();
 for(const rec of records){
  const f=rec.f,hit=rowMap.get(f?.source?.id);
  if(f?.kind!=='genesis'||f.hidden!==true||f.scope!=='current'||f.sourceBasis||f.sourceMode||f.uncertainty||f.historyOnly||f.lifecycle||f.slot||f.due||!Array.isArray(f.knows)||typeof f.text!=='string'||!f.text.trim()||!hit||hit.hash!==f.source.hash||hit.index!==rec.index)continue;
  const key=JSON.stringify([f.category,f.scope,f.text]);
  let group=groups.get(key);
  if(!group){group={records:[],audiences:new Set(),uncertain:false};groups.set(key,group)}
  group.records.push(rec);group.audiences.add(JSON.stringify([...new Set(f.knows)].sort()));
  if(!f.knows.length||f.unconfirmedKnows?.length||!Array.isArray(f.permissionProof)||f.permissionProof.length!==f.knows.length||rec.linked)group.uncertain=true;
  byId.set(rec.id,group);
 }
 for(const group of groups.values()){
  group.records.sort((a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id)));
  group.lifecycle=group.uncertain?'uncertain':group.audiences.size>1?'audience-history':'restricted';
 }
 const attach=(cards)=>{
  for(const c of cards){
   const group=byId.get(c.rec.id);if(!group||!c.topic)continue;
   if(!topics.has(c.topic))topics.set(c.topic,new Set());
   topics.get(c.topic).add(group);
  }
 };
 const expand=(warm)=>{
  // Related propositions sharing a topic are retrieval neighbors, not the
  // same secret. Exact repeated propositions warm together across sources.
  const neighbors=new Map(),queue=[],seen=new Set();
  for(const linked of topics.values())for(const g of linked){if(!neighbors.has(g))neighbors.set(g,[]);neighbors.get(g).push(linked)}
  for(const group of groups.values())if(group.lifecycle!=='restricted'||group.records.some(r=>warm.has(r.id))){seen.add(group);queue.push(group)}
  const visitedTopics=new Set();
  for(let i=0;i<queue.length;i++){
   const g=queue[i];for(const r of g.records)warm.add(r.id);
   for(const linked of neighbors.get(g)??[]){if(visitedTopics.has(linked))continue;visitedTopics.add(linked);for(const other of linked)if(!seen.has(other)){seen.add(other);queue.push(other)}}
  }
  return warm;
 };
 return {groups,byId,attach,expand,diagnostics:()=>({groups:groups.size,relatedTopics:[...topics.values()].filter(g=>g.size>1).length,repeatedPropositions:[...groups.values()].filter(g=>g.records.length>1).length,audienceHistories:[...groups.values()].filter(g=>g.lifecycle==='audience-history').length,uncertain:[...groups.values()].filter(g=>g.lifecycle==='uncertain').length})};
}
// Condense exact repeated dormant assertions, never thematic neighbors.
// Keep separate source positions and the exact audience on each compact
// shared seal. Only records already sealed by the validated archive pass
// participate. No new knowledge, declassification, or deletion.
export function groupDormantSeals(index,sealed,measure){
 const diagnostics={groups:0,records:0,saved:0};
 for(const group of index.groups.values()){
  if(group.lifecycle!=='restricted'||group.records.length<2)continue;
  const cards=group.records.map(r=>sealed.get(r.id));
  if(cards.some(c=>!c||!c.topic)||new Set(cards.map(c=>c.topic)).size!==1||new Set(cards.map(c=>JSON.stringify(c.audience))).size!==1)continue;
  const first=cards[0],before=cards.map(c=>c.rec.line).join('\n');
  const shared='GENESIS · HIDDEN · KNOWS: '+first.audience.join(', ')+' · repeated exact restricted assertion · topic '+JSON.stringify(first.topic)+' · SEALS '+cards.map(c=>c.ref+' at m'+c.number).join(', ')+'; full assertion archived, no disclosure or inferred first acquisition.';
  const saved=measure(before)-measure(shared);if(saved<=0)continue;
  first.rec.line=shared;
  for(const c of cards.slice(1))c.rec.line='';
  diagnostics.groups++;diagnostics.records+=cards.length;diagnostics.saved+=saved;
 }
 return diagnostics;
}

// Eclipse: exact historical audience snapshots, not inferred disclosure.
// Only the full, source-proven and unlinked records may share a projection.
// Their text and every separate dated audience are preserved; never union.
export function compactAudienceHistory(records,rowMap,measure){
 const index=secretRoutingIndex(records,rowMap),diagnostics={groups:0,records:0,saved:0};
 for(const g of index.groups.values()){
  if(g.lifecycle!=='audience-history'||g.records.some(r=>!eligiblePrivateAnchor(r.f)||r.linked||!r.line||r.line.includes(' · AEGIS ')||r.line.includes(' · SEAL ')||!r.line.includes(r.f.text)))continue;
  const first=g.records[0],before=g.records.map(r=>r.line).join('\n');
  const text='GENESIS · HIDDEN · '+first.f.category+' · '+first.f.text+'\n[ECLIPSE · distinct historical awareness snapshots; never union audiences or backdate later knowledge]\n'+g.records.map(r=>'m'+(r.index+1)+' · HIDDEN · KNOWS: '+r.f.knows.join(', ')+knowledgeEvidence(r.f,rowMap)).join('\n')+'\n[/ECLIPSE]';
  const saved=measure(before)-measure(text);if(saved<=0)continue;
  first.line=text;for(const r of g.records.slice(1))r.line='';
  diagnostics.groups++;diagnostics.records+=g.records.length;diagnostics.saved+=saved;
 }
 return diagnostics;
}
// A reviewed reveal link plus the same exact proposition in a later public
// Genesis record is evidence of a public assertion, not universal knowledge.
// Keep both historical records and the actual disclosure evidence mandatory.
export function reviewedRevealHistory(records,links,rowMap){
 const byId=new Map(records.map(r=>[r.id,r])),lines=[],seen=new Set();
 for(const l of links){
  if(l.kind!=='reveals'||seen.has(l.id))continue;
  const from=byId.get(l.from),to=byId.get(l.to),proof=byId.get(l.evidence);
  if(!from||!to||!proof||!from.f.hidden||to.f.hidden!==false||to.f.knows?.length||from.f.kind!=='genesis'||to.f.kind!=='genesis'||from.f.text!==to.f.text||from.f.category!==to.f.category||[from,to,proof].some(r=>r.f.scope!=='current'||r.f.uncertainty||r.f.sourceMode||r.f.sourceBasis||r.f.historyOnly||rowMap.get(r.f.source?.id)?.hash!==r.f.source?.hash||rowMap.get(r.f.source?.id)?.index!==r.index)||from.index>=to.index||proof.index<to.index)continue;
  if(l.proof?.fromFingerprint!==auditFingerprint(from.f)||l.proof?.toFingerprint!==auditFingerprint(to.f)||l.proof?.evidenceFingerprint!==auditFingerprint(proof.f))continue;
  lines.push('ECLIPSE · reviewed reveal '+from.id+' at m'+(from.index+1)+' → '+to.id+' at m'+(to.index+1)+' · evidence '+proof.id+' at m'+(proof.index+1)+'; later public assertion, not proof that every character knows; preserve earlier individual permissions.');
  seen.add(l.id);
 }
 return {lines,reviewedPublicAssertions:lines.length};
}
