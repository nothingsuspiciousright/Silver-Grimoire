// Canonical graph over the *already source-verified active projection*.
// This is a retrieval structure, never a source of new facts or permissions.
import {auditFingerprint} from "./astral-auditor.js";
import {primaryProse} from "./audit-source-packet.js";
import {denseHit} from "./semantic-resonance.js";
import {lexicalTerms,lexicalForms,numericKeys} from "./linguistic-precision.js";
import {nominaSearchNames,searchNameKey} from './nomina-search.js';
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
// Explicit names are retrieval constraints, not evidence of an event. Use
// only the already validated Nomina registry, with collision-safe inflected
// multiword labels. Never use guessed identities from semantic similarity.
function eventIdentityMatcher(entities){
 entities=entities.length<=512?entities:[];
 const aliases=nominaSearchNames(entities),owners=new Map(),declared=new Map();
 const add=(label,id)=>{if(!owners.has(label))owners.set(label,new Set());owners.get(label).add(id)};
 for(const e of entities)for(const raw of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
  const label=searchNameKey(raw);if(!label)continue;
  if(!declared.has(label))declared.set(label,new Set());declared.get(label).add(e.id);
  if(aliases.get(e.id)?.includes(label))add(label,e.id);
 }
 const byAlias=new Map();for(const [id,names] of aliases)for(const name of names)byAlias.set(name,id);
 // Contiguous registered multiword Cyrillic labels may have oblique forms,
 // e.g. "Северный зал" / "Северном зале". Single-word forms must be
 // already recognized by Nomina; no guessed short names or surnames.
 const forms=w=>{
  const out=new Set([w]);
  if(/^[а-я]{4,}(?:ый|ий|ая|яя)$/u.test(w)){
   const base=w.slice(0,-2);for(const end of ['ый','ий','ая','яя','ого','его','ому','ему','ом','ем','ой','ей','ую','юю','ым','им'])out.add(base+end);
  }else if(/^[а-я]{3,}[ая]$/u.test(w)){
   const base=w.slice(0,-1);for(const end of ['ы','и','у','ю','е','ой','ей'])out.add(base+end);
  }else if(/^[а-я]{2,}[бвгджзклмнпрстфхцчшщ]$/u.test(w)){
   for(const end of ['а','у','е','ом'])out.add(w+end);
  }
  return [...out];
 };
 for(const e of entities)for(const raw of [e.ru,...(e.aliases_ru??[])]){
  const label=searchNameKey(raw),parts=label.split(' ');
  if(!/^[а-я]{4,}(?: [а-я]+){0,2}$/u.test(label)||!aliases.get(e.id)?.includes(label))continue;
  let variants=[''];for(const part of parts){variants=variants.flatMap(pre=>forms(part).map(f=>pre?pre+' '+f:f));if(variants.length>200)break}
  if(variants.length<=200)for(const variant of variants){
   // Single-word forms must already be independently collision-checked by
   // Nomina. Multiword variants may not collide with another known label.
   if((parts.length>1||aliases.get(e.id)?.includes(variant))&&(!byAlias.has(variant)||byAlias.get(variant)===e.id)&&(!declared.has(variant)||declared.get(variant).size===1&&declared.get(variant).has(e.id)))add(variant,e.id);
  }
 }
 const byFirst=new Map();
 for(const [label,ids] of owners)if(ids.size===1){const parts=label.split(' '),matches=byFirst.get(parts[0])??[];matches.push({parts,id:[...ids][0]});byFirst.set(parts[0],matches)}
 return text=>{
  const words=searchNameKey(text.replace(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/gu,' eventdate ')).split(' '),ids=new Set(),nameWords=new Set(),shape=[];
  for(let i=0;i<words.length;i++){
   const found=(byFirst.get(words[i])??[]).filter(x=>x.parts.every((p,j)=>p===words[i+j]));
   if(!found.length){shape.push(words[i]);continue;}
   const length=Math.max(...found.map(x=>x.parts.length)),matches=found.filter(x=>x.parts.length===length);
   if(new Set(matches.map(x=>x.id)).size!==1){shape.push(words[i]);continue;}
   ids.add(matches[0].id);shape.push('identityanchor');for(let j=0;j<length;j++)nameWords.add(words[i+j]);i+=length-1;
  }
  return {ids,nameWords,shape:shape.join(' ')};
 };
}
// A single event question is not a comparison of dates/people. The guard
// applies only where the original group actually repeats competing anchors;
// absence of a name or date in a sparse fact is not proof of contradiction.
const comparisonCue=/\b(?:and|or|versus|both|before|after|between|earlier|later|since|until|from)\b|(?:^|[\s,;])(?:и|или|до|после|между|раньше|позже|сравни|вместо)(?=\s|[?!,:;]|$)/iu;
const eventDates=text=>[...numericKeys(text).typed].filter(k=>k.startsWith('date:'));
export function focusedChainAdmission(groups,records,{query='',primary='',linguistic=null,entities=[]}={}){
 const cue=String(primary).trim();if(!groups.length||!linguistic?.dense||linguistic.dense.query!==query||cue.length>400||cue.includes('\n')||!cue.endsWith('?')||(cue.match(/\?/g)??[]).length!==1||!questionStart.test(cue)||/\b(?:and|but)\s+(?:why|what|how|where|when|who|which)\b|(?:^|[\s,;])(?:и|а|но)\s+(?:почему|что|как|где|когда|кто|кого|какой)(?=\s|[?!,:;]|$)/iu.test(cue))return null;
 const byId=new Map(records.map(r=>[r.id,r.f]));
 const hits=new Map();let bestCross=-Infinity;
 for(const [id,f] of byId){const h=denseHit(linguistic,query,id,f.text);if(h?.foreground===true){hits.set(id,h);if(h.view==='cross')bestCross=Math.max(bestCross,h.crossScore)}}
 const specific=!comparisonCue.test(cue),identity=eventIdentityMatcher(specific?entities:[]),named=identity(cue),dates=specific?eventDates(cue):[];
 const anchors=[...new Set(lexicalTerms(cue).filter(w=>w.length>=4&&!questionWords.has(w)&&!/^[0-9]+$/u.test(w)))];
 const forms=w=>lexicalForms(w).filter(x=>x.length>=3);
 const matching=(text,distinct=false)=>{const tokens=new Set(lexicalTerms(text).flatMap(forms));return anchors.filter(w=>(!distinct||!named.nameWords.has(w))&&forms(w).some(x=>tokens.has(x))).length};
 // Only tighten identity constraints for repeated event patterns. A unique
 // unrelated causal chain may answer a question about somebody not named in
 // its records, so absent identity alone is not enough for suppression.
 const eventKeys=new Map(),pairs=new Map(),contrast=new Set();
 if(specific&&(named.ids.size||dates.length===1))for(const group of groups){
  const signatures=new Set();for(const id of group.members){const f=byId.get(id);if(!f)continue;const key=identity(f.text);eventKeys.set(id,key);if(key.shape.includes('identityanchor')||key.shape.includes('eventdate'))signatures.add(key.shape)}
  const shapes=[...signatures].sort();
  // A group has at most eight members; indexing pairs is O(groups),
  // not a quadratic comparison of a long archive against itself.
  for(let i=0;i<shapes.length;i++)for(let j=i+1;j<shapes.length;j++){const pair=JSON.stringify([shapes[i],shapes[j]]),previous=pairs.get(pair);if(previous){contrast.add(previous);contrast.add(group.id);}else pairs.set(pair,group.id);}
 }
 const admitted=new Set();
 for(const group of groups){
  const members=group.members.map(id=>byId.get(id)).filter(Boolean);
  if(contrast.has(group.id)){
   const stableNames=new Map(),stableDates=new Map();
   for(const f of members){
    for(const id of (eventKeys.get(f.id)??identity(f.text)).ids)stableNames.set(id,(stableNames.get(id)??0)+1);
    for(const date of eventDates(f.text))stableDates.set(date,(stableDates.get(date)??0)+1);
   }
   const groupNames=new Set([...stableNames].filter(([,n])=>n>=2).map(([id])=>id));
   // Guard competing documented identities, never sparse/unlabelled chains.
   if(named.ids.size&&groupNames.size>=named.ids.size&&[...named.ids].some(id=>!groupNames.has(id)))continue;
   if(dates.length===1&&stableDates.size===1&&!stableDates.has(dates[0])&&[...stableDates.values()][0]>=2)continue;
  }
  const lexical=members.some(f=>matching(f.text,contrast.has(group.id))>=2);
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
