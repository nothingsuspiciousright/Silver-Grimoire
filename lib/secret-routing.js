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
   const group=byId.get(c.rec.id);if(!group)continue;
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
  if(cards.some(c=>!c)||new Set(cards.map(c=>c.topic)).size!==1||new Set(cards.map(c=>JSON.stringify(c.audience))).size!==1)continue;
  const first=cards[0],before=cards.map(c=>c.rec.line).join('\n');
  const shared='GENESIS · HIDDEN · KNOWS: '+first.audience.join(', ')+' · repeated exact restricted assertion · topic '+JSON.stringify(first.topic)+' · SEALS '+cards.map(c=>c.ref+' at m'+c.number).join(', ')+'; full assertion archived, no disclosure or inferred first acquisition.';
  const saved=measure(before)-measure(shared);if(saved<=0)continue;
  first.rec.line=shared;
  for(const c of cards.slice(1))c.rec.line='';
  diagnostics.groups++;diagnostics.records+=cards.length;diagnostics.saved+=saved;
 }
 return diagnostics;
}
