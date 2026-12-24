// Canonical graph over the *already source-verified active projection*.
// This is a retrieval structure, never a source of new facts or permissions.
import {auditFingerprint} from "./astral-auditor.js";
import {primaryProse} from "./audit-source-packet.js";
import {denseHit} from "./semantic-resonance.js";
import {lexicalTerms,lexicalForms} from "./linguistic-precision.js";
const unique=xs=>[...new Set(xs)];
export function memoryGraph(records,links){
 const nodes=new Map(records.map(r=>[r.id,r]));
 const holders=new Map(),unknown=new Set(),adjacency=new Map();
 for(const r of records){
  if(!r.f.hidden)continue;
  const known=Array.isArray(r.f.knows)?r.f.knows:[];
  if(!known.length)unknown.add(r.id);
  for(const n of unique(known)){if(!holders.has(n))holders.set(n,new Set());holders.get(n).add(r.id)}
 }
 const edges=[];
 for(const l of links){
  const ids=unique([l.from,l.to,l.evidence]);
  if(!ids.every(id=>nodes.has(id)))continue;
  const edge={...l,hidden:ids.some(id=>nodes.get(id).f.hidden||nodes.get(id).f.knows?.length),ids};
  edges.push(edge);
  for(const id of ids){if(!adjacency.has(id))adjacency.set(id,[]);adjacency.get(id).push(edge)}
 }
 return {nodes,edges,holders,unknown,adjacency};
}
export function renderReviewedLink(l){
 return 'REVIEWED LINK '+l.kind+' · '+l.from+' → '+l.to+' · evidence '+l.evidence+(l.hidden?' · HIDDEN · obey individual record permissions; not a new disclosure':'')+' · narrative relation only; never infer knowledge transfer or change the current timeline';
}
const ordinary=r=>{const f=r.f;return f.kind==='genesis'&&f.scope==='current'&&f.hidden===false&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.uncertainty&&!f.sourceMode&&!f.sourceBasis&&!f.slot&&!f.due&&!f.lifecycle&&!f.historyOnly&&['event','object','location','other'].includes(f.category)};
// Connected components include evidence endpoints too. A protected edge
// anywhere in a component pins the whole component. Optional groups are
// indivisible, and never cross knowledge or temporal boundaries.
export function planGraphRecall(graph,{protectedIds=new Set(),maxNodes=8,maxEdges=12}={}){
 const groups=[],groupedIds=new Set(),groupedLinks=new Set(),seen=new Set();
 let pinnedComponents=0,oversizedComponents=0;
 for(const root of graph.adjacency.keys()){
  if(seen.has(root))continue;
  const stack=[root],ids=new Set(),edges=new Set();seen.add(root);
  while(stack.length){
   const id=stack.pop();ids.add(id);
   for(const e of graph.adjacency.get(id)??[]){
    edges.add(e);for(const next of e.ids)if(!seen.has(next)){seen.add(next);stack.push(next)}
   }
  }
  if([...ids].some(id=>protectedIds.has(id)||!ordinary(graph.nodes.get(id)))||[...edges].some(e=>e.hidden||!['related','causes'].includes(e.kind))){pinnedComponents++;continue}
  if(ids.size>maxNodes||edges.size>maxEdges){oversizedComponents++;continue}
  const members=[...ids].map(id=>graph.nodes.get(id)).sort((a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id)));
  const relations=[...edges];
  const id='graph:'+String([...ids].sort()[0]);
  const line=['[REVIEWED EVENT CHAIN · historical context, not new inference]',...members.map(r=>r.line),...relations.map(renderReviewedLink),'[/REVIEWED EVENT CHAIN]'].join('\n');
  groups.push({id,index:Math.max(...members.map(r=>r.index)),line,f:{category:'event',text:members.map(r=>r.f.text).join('\n')},members:members.map(r=>r.id),edgeIds:relations.map(e=>e.id)});
  for(const n of ids)groupedIds.add(n);
  for(const e of relations)groupedLinks.add(e.id);
 }
 return {groups,groupedIds,groupedLinks,diagnostics:{nodes:graph.nodes.size,edges:graph.edges.length,explicitHolders:graph.holders.size,unknownAudience:graph.unknown.size,eligibleGroups:groups.length,contextualNodes:groupedIds.size,contextualEdges:groupedLinks.size,pinnedComponents,oversizedComponents}};
}

// Manual review fingerprints all three records; auditor-generated links
// instead bind the witness to the target's exact original prose.
export function reviewedLinkProof(link,a,b,e,rowMap,{keepStored=false}={}){
 const proof=link?.proof;
 for(const [k,f] of [['fromFingerprint',a],['toFingerprint',b],['evidenceFingerprint',e]])if(proof?.[k]&&proof[k]!==auditFingerprint(f))return false;
 if(keepStored&&!proof?.fromFingerprint&&!proof?.toFingerprint&&!proof?.evidenceFingerprint)return true;
 if(!proof?.fromFingerprint||!proof?.toFingerprint)return false;
 if(proof.evidenceFingerprint)return true;
 if(link.approval!=='astral-auditor'||link.evidence!==link.to||proof.source?.id!==e.source?.id||proof.source?.hash!==e.source?.hash||typeof proof.quote!=='string'||!proof.quote.trim())return false;
 const row=rowMap?.get(e.source.id)?.row;
 return keepStored&&!row||!!row&&primaryProse(row).includes(proof.quote);
}

// A single explicit question is not a request for every nearby causal chain.
// Preserve ordinary scene recall and all protected facts; constrain only
// optional, already-reviewed, public chains when local retrieval is present.
const questionStart=/^(?:why|what|how|where|when|who|which|did|does|do|has|have|was|were|is|are|can|could|почему|зачем|как|что|кто|где|когда|какой|какая|какие|каким|куда|чем|чего|из-за чего|к чему|откуда|правда ли)(?=\s|[?!,:;]|$)/iu;
const questionWords=new Set('why what how where when who which did does had has have was were are can could would should that this from with about after before because caused cause happen happened what something someone actually really why why did the and for into not кто что как где куда когда почему зачем какой какая какие чем чего почему это этот эта тот там здесь произошло случилось привело вызвало после перед того была были было кто-нибудь'.split(' '));
export function focusedChainAdmission(groups,records,{query='',primary='',linguistic=null}={}){
 const cue=String(primary).trim();if(!groups.length||!linguistic?.dense||linguistic.dense.query!==query||cue.length>400||cue.includes('\n')||!cue.endsWith('?')||(cue.match(/\?/g)??[]).length!==1||!questionStart.test(cue)||/\b(?:and|but)\s+(?:why|what|how|where|when|who|which)\b|(?:^|[\s,;])(?:и|а|но)\s+(?:почему|что|как|где|когда|кто|кого|какой)(?=\s|[?!,:;]|$)/iu.test(cue))return null;
 const byId=new Map(records.map(r=>[r.id,r.f]));
 const hits=new Map();let bestCross=-Infinity;
 for(const [id,f] of byId){const h=denseHit(linguistic,query,id,f.text);if(h?.foreground===true){hits.set(id,h);if(h.view==='cross')bestCross=Math.max(bestCross,h.crossScore)}}
 const anchors=[...new Set(lexicalTerms(cue).filter(w=>w.length>=4&&!questionWords.has(w)&&!/^[0-9]+$/u.test(w)))];
 const forms=w=>lexicalForms(w).filter(x=>x.length>=3);
 const matching=text=>{const tokens=new Set(lexicalTerms(text).flatMap(forms));return anchors.filter(w=>forms(w).some(x=>tokens.has(x))).length};
 const admitted=new Set();
 for(const group of groups){
  const members=group.members.map(id=>byId.get(id)).filter(Boolean);
  const lexical=members.some(f=>matching(f.text)>=2);
  const semantic=group.members.some(id=>{
   const h=hits.get(id);if(!h)return false;
   if(h.view==='cross')return h.crossScore>=bestCross-2;
   // BGE may retain an extra E5 seed despite much stronger evidence for a
   // different event. It is not an independent reason to expand a chain.
   if(Number.isFinite(bestCross))return false;
   return h.similarity>=.77&&h.rank<=3;
  });
  if(lexical||semantic)admitted.add(group.id)
 }
 return admitted;
}
