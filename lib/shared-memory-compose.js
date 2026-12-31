// The source modules validate claims and provide exact layer renderers. This
// allocator has no authority to manufacture a claim, scope or state change.
import {allocateShared} from './shared-memory-allocator.js';
import {assess} from './shared-memory-relevance.js';
import {balanceLivingMemory} from './eternal-memory.js';
const vid=id=>'verified:'+id, rid=id=>'recall:'+id;
const order=(a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id));
function verifiedOffer(records,lines,render,episodeLinks,experienceLinks){
 const byId=new Map(records.map(r=>[r.id,r])),children=new Map(),derived=new Map();
 for(const r of records)for(const parent of [r.parentCard,r.fragmentOf].filter(Boolean)){const list=children.get(parent)??[];list.push(r.id);children.set(parent,list)}
 for(const links of [episodeLinks,experienceLinks])for(const [anchor,ids] of links)for(const id of ids){
  if(!byId.has(anchor)||!byId.has(id))continue;
  const old=derived.get(id),a=byId.get(anchor);
  if(a.sceneEligible!==false&&(!old||(a.score??0)>(byId.get(old)?.score??0)))derived.set(id,anchor);
 }
 const ancestorIds=new Set(records.flatMap(r=>(r.associationPath??[]).filter(id=>id!==r.id)));
 const items=records.flatMap(r=>{
  const companion=derived.get(r.id),dependency=ancestorIds.has(r.id),eligible=r.sceneEligible!==false;
  if(!eligible&&!companion&&!dependency&&!r.temporalPriority)return [];
  const excludes=[r.parentCard,r.fragmentOf,...(children.get(r.id)??[])].filter(x=>byId.has(x)).map(vid);
  const requires=(r.associationPath??[]).filter(x=>x!==r.id).map(vid);
  if(!eligible&&companion&&!requires.includes(vid(companion)))requires.push(vid(companion));
  return [{id:vid(r.id),score:r.score??0,tier:r.temporalPriority?4:r.archiveFragment||r.historicalStateForeground?3:r.denseForeground||r.sceneTier==='direct'?2:1,required:!!r.temporalPriority,eligible:eligible||!!companion||dependency,dependencyOnly:dependency||!eligible&&!!companion,derivedSupport:!eligible&&!!companion,reviewedSeed:r.reviewedSeed===true,compactEpochSeed:r.compactEpochSeed===true,validatedFragment:r.archiveFragment===true,wideArchive:r.archiveCard===true&&!r.archiveFragment&&!r.episodeCard,exactRecall:r.historicalStateForeground===true,semanticForeground:r.denseForeground===true&&Number.isInteger(r.denseRank)&&r.denseRank>=1&&r.denseRank<=8,semanticRank:r.denseRank,echoSourceResonance:r.f?.category==='quote'&&!r.archiveCard&&!r.members?r.echoSourceResonance:undefined,excludes,requires,text:r.f?.text??r.line}];
 });
 const selected=ids=>[...ids].map(id=>byId.get(id.slice(9))).filter(Boolean).sort(order);
 return {layer:'verified',items,render:ids=>render(lines,selected(ids)),selected};
}
function recallOffer(recalls,blocks,maxRecords,maxTokens){
 const byId=new Map(blocks.map(b=>[b.source,b]));
 return {layer:'recall',items:recalls.filter(r=>byId.has(r.id)).map(r=>({id:rid(r.id),score:r.score??0,tier:1,eligible:!r.carryOnly,broadArchive:true,excludes:[...(r.moreSpecific??[])].filter(x=>byId.has(x)).map(rid),text:byId.get(r.id).content})),maxRecords,maxTokens,render:ids=>[...ids].map(id=>byId.get(id.slice(7))?.content).filter(Boolean)};
}
const single=(layer,id,content,exactRecall=false)=>({layer,maxRecords:1,items:content?[{id,tier:exactRecall?3:2,score:10,exactRecall,text:content}]:[],render:ids=>ids.has(id)?content:''});
export function composeSharedMemory({lines,records,render,recalls,recallBlocks,episodeLinks,experienceLinks,recallBudget,maxRecall,measure,target,fixedBlocks,fixedPulse,pulseOffer,pulseAuxOffer,renderPulse,psycheOffer,noteChestOffer,writing,profile,speech,primary,scene,discontinuity,entities,linguistic,indexedMembership,closed=[],otherObligations=[]}){
 const verified=verifiedOffer(records,lines,render,episodeLinks,experienceLinks),ro=recallOffer(recalls,recallBlocks,maxRecall,recallBudget);
 const offers=[verified,...(pulseOffer?[pulseOffer]:[]),...(pulseAuxOffer?[pulseAuxOffer]:[]),...(psycheOffer?[psycheOffer]:[]),...(noteChestOffer?[noteChestOffer]:[]),...(recalls.length?[ro]:[]),single('echo-writing','echo:writing',writing.content,true),single('profile','profile:provisional',profile.content)];
 const assessed=assess(offers,{primary,scene,entities,linguistic,discontinuity,closed,otherObligations});
 const fixed=fixedBlocks.reduce((n,t)=>n+measure(t),0)+(fixedPulse?measure(fixedPulse):0);
 const wpCache=new Map();
 const fullParts=(p,ids)=>{
  const get=k=>p.get(k)?.value??'',baseWp=get('world-pulse')||fixedPulse||'',v=get('verified'),rec=get('recall')||[];
  const wpIds=[...ids].filter(id=>id.startsWith('wp:')).sort(),auxIds=[...ids].filter(id=>id.startsWith('wp-hint:')||id.startsWith('wp-observation:')).sort();
  let wp=baseWp;
  if(renderPulse&&auxIds.length){const k=JSON.stringify([wpIds,auxIds]);if(!wpCache.has(k))wpCache.set(k,renderPulse(new Set(wpIds),new Set(auxIds)));wp=wpCache.get(k);}

  const compare=speech([...fixedBlocks,v,wp,...(Array.isArray(rec)?rec:[])]);
  const psyche=(compare.content??'')+get('psyche');
  return {v,wp,baseWp,psyche,speech:compare,writing:get('echo-writing'),profile:get('profile')};
 };
 const cost=(p,ids)=>{
  const value=fullParts(p,ids);
  let n=0;
  for(const [key,part] of p)if(key!=='psyche')n+=part.tokens;
  if(value.psyche)n+=measure(value.psyche);
  if(value.wp!==value.baseWp)n+=measure(value.wp)-measure(value.baseWp);
  return n;
 };
 const allocation=allocateShared({offers:assessed,budget:target,measure,fixed,estimateText:measure,measureAll:cost});
 if(allocation.blocked)return {status:'mandatory-overflow'};
 const allIds=new Set(allocation.selected),selectedByLayer=layer=>new Set(allocation.layers[layer]?.ids??[]);
 const parts=new Map(assessed.map(o=>{const value=o.render(selectedByLayer(o.layer));return [o.layer,{value,tokens:(Array.isArray(value)?value:[value]).reduce((n,t)=>n+(t?measure(t):0),0)}]}));
 const final=fullParts(parts,allIds),actual=fixed+cost(parts,allIds);
 if(actual>target||actual!==allocation.tokens)return {status:'measurement-mismatch'};
 const selectedRecords=verified.selected(selectedByLayer('verified')),selectedRecalls=recalls.filter(r=>allIds.has(rid(r.id)));
 // Retain the existing verified composer semantics and diagnostic contract,
 // but it may only consume records admitted by the common hand. If a
 // dependency/membership check changes the set, fail back rather than
 // presenting a different allocation than the one we measured.
 const otherCost=actual-measure(final.v)-selectedRecalls.reduce((n,r)=>n+r.cost,0);
 const composed=balanceLivingMemory({protectedLines:lines,optionalRecords:selectedRecords.map(r=>({...r,sceneEligible:true})),recalls:selectedRecalls,render,measure,target,fixed:otherCost,recallBudget,maxRecall,episodeLinks,experienceLinks,indexedMembership,archiveOpportunity:false});
 const expected=new Set(selectedRecords.map(r=>r.id));
 if(composed.diagnostics.selectedIds.length!==expected.size||composed.diagnostics.selectedIds.some(id=>!expected.has(id))||composed.recallIds.length!==selectedRecalls.length||composed.content!==final.v)return {status:'composer-mismatch'};
 composed.diagnostics.deferred=records.length-expected.size;
 composed.diagnostics.deferredIds=records.filter(r=>!expected.has(r.id)).map(r=>r.id);
 composed.diagnostics.fullTokens=measure(render(lines,records.slice().sort(order)));
 const diagnostics={status:'selected',answeredArchiveDeferred:assessed.reduce((n,o)=>n+o.items.filter(c=>c.answeredArchiveDeferred===true).length,0),target,mandatory:allocation.mandatory,tokens:actual,exactTrials:allocation.exactTrials,candidates:assessed.reduce((n,o)=>n+o.items.length,0),eligible:assessed.reduce((n,o)=>n+o.items.filter(c=>c.eligible!==false).length,0),selected:allocation.selected.length,layers:Object.fromEntries(assessed.map(o=>[o.layer,{candidates:o.items.length,eligible:o.items.filter(c=>c.eligible!==false).length,selected:selectedByLayer(o.layer).size,tokens:o.layer==='world-pulse-aux'?Math.max(0,measure(final.wp)-measure(final.baseWp)):(allocation.layers[o.layer]?.tokens??0)}])),budgetDeferred:allocation.log.filter(r=>r.reason==='budget').length,deferredByReason:Object.fromEntries(['budget','layer-cap','dependency-unavailable','bundle-conflict','trial-limit'].map(reason=>[reason,allocation.log.filter(r=>r.reason===reason).length]))};
 return {status:'selected',composed,diagnostics,wpIds:selectedByLayer('world-pulse'),wpAuxIds:selectedByLayer('world-pulse-aux'),psycheIds:selectedByLayer('psyche'),noteChestIds:selectedByLayer('note-chest'),psycheContent:final.psyche,speech:final.speech,writing:allIds.has('echo:writing'),profile:allIds.has('profile:provisional')};
}
