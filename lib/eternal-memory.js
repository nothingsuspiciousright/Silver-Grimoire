import {obligationDay} from './narrative-calendar.js';
// Eternal Memory: protected fact classification, bounded recall allocation,
// and a disposable, source-bound local ledger index. Never authoritative storage.
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {protectedObjectHistory} from './relicarium.js';
import {protectedDivergence} from './divergence.js';
import {memoizedAstralArtifact} from './astral-index.js';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function eternalCore(facts,unresolved=[]){
 const ids=new Set(),counts={restricted:0,world:0,continuity:0,uncertain:0,unknown:0};
 for(const f of facts){
  const reason=f.hidden||f.knows?.length||f.category==='secret'?'restricted':(f.kind==='anima'&&f.scope==='current'||protectedObjectHistory(f)||protectedDivergence(f))?'continuity':f.kind==='genesis'&&f.scope==='current'&&['world','condition'].includes(f.category)?'world':f.uncertainty?'uncertain':null;
  if(reason&&!ids.has(f.id)){ids.add(f.id);counts[reason]++}
 }
 for(const f of unresolved)if(!ids.has(f.id)){ids.add(f.id);counts.unknown++}
 return {ids,counts};
}
// At most twelve candidates: exact bounded subset selection under the actual
// remaining prompt budget. Never change protected history or mandatory memory.
export function adaptiveRecall(candidates,{budget=0,max=0}={}){
 const cap=Math.max(0,Math.floor(Number(budget)||0)),limit=Math.max(0,Math.min(12,Math.floor(Number(max)||0)));
 const items=candidates.slice(0,12).map((x,i)=>({...x,i})).filter(x=>Number.isFinite(x.cost)&&x.cost>0&&x.cost<=cap);
 let best={score:0,cost:0,indices:[]};
 for(let mask=1;mask<(1<<items.length);mask++){
  let cost=0,score=0;const indices=[];
  for(let j=0;j<items.length;j++)if(mask&(1<<j)){
   const x=items[j];cost+=x.cost;score+=Math.max(0,Number.isFinite(x.score)?x.score:0)+.01;indices.push(x.i);
   if(cost>cap||indices.length>limit)break;
  }
  if(cost>cap||indices.length>limit)continue;
  if(score>best.score+1e-8||Math.abs(score-best.score)<=1e-8&&cost<best.cost)best={score,cost,indices};
 }
 return {...best,budget:cap,considered:items.length};
}
const source=x=>x?.source?{id:x.source.id,hash:x.source.hash}:null;
const proof=x=>({source:source(x),quoteHash:typeof x?.quote==='string'?digest(x.quote):null});
export function ledgerSnapshot(state,verified,projection){
 const active=new Set(projection.active.map(f=>f.id)),historical=new Set(projection.historical.map(f=>f.id)),valid=new Set(verified.map(f=>f.id));
 const record=f=>({id:f.id,kind:f.kind,scope:f.scope,hidden:f.hidden===true,source:proof(f),support:(f.support??[]).map(proof),permissionProof:(f.permissionProof??[]).map(p=>({nameHash:digest(p.name),...proof(p)})),assertionHash:digest(f.text??''),lifecycle:f.lifecycle??null});
 const facts=(state.facts??[]).map(f=>({...record(f),status:!valid.has(f.id)?'unverified':active.has(f.id)?'active':historical.has(f.id)?'historical':'verified'}));
 return {version:1,facts,candidates:(state.candidates??[]).map(record),quarantine:(state.evidenceQuarantine??[]).map(f=>({...record(f),status:f.audit?.status??'quarantine'})),audit:(state.evidenceAuditLog??[]).map(x=>({id:x.id,status:x.status,source:source(x),at:x.at??null})),conflicts:projection.conflicts.map(digest)};
}
export function persistLedgerIndex(snapshot,storage){
 if(!storage?.root||! /^[a-f0-9]{32}$/.test(storage.story??''))return {state:'not-configured'};
 const dir=join(storage.root,'astral-index',storage.story),path=join(dir,'ledger.json'),checksum=digest(snapshot);
 return memoizedAstralArtifact(storage,path,checksum,()=>{
  try{const old=JSON.parse(readFileSync(path,'utf8'));if(old.checksum===checksum&&digest(old.snapshot)===checksum)return {state:'current',checksum}}catch{}
  let tmp;try{
   mkdirSync(dir,{recursive:true,mode:0o700});tmp=path+'.'+randomUUID()+'.tmp';
   writeFileSync(tmp,JSON.stringify({checksum,snapshot}),{flag:'wx',mode:0o600});renameSync(tmp,path);
   return {state:'updated',checksum};
  }catch{return {state:'unavailable'}}finally{if(tmp)try{rmSync(tmp,{force:true})}catch{}}
 });
}

/** A source-validated projection, never a storage mutation. Mandatory records
 * retain their exact serialization. Optional records are indivisible. */
export function composeLivingFacts({protectedLines,optionalRecords,render,measure,target,fixed=0,reserve=0}){
 const mandatoryCost=measure(render(protectedLines,[])),fullCost=measure(render(protectedLines,optionalRecords));
 const cap=Math.max(0,target-fixed),selected=[];
 const requestedReserve=Math.min(Math.max(0,reserve),Math.max(0,cap-mandatoryCost));
 const ceiling=Math.max(mandatoryCost,cap-requestedReserve);
 if(fullCost<=ceiling)selected.push(...optionalRecords);
 else{
  const ranked=[...optionalRecords].sort((a,b)=>b.score-a.score||b.index-a.index||String(a.id).localeCompare(String(b.id)));
  for(const rec of ranked){
   const candidate=[...selected,rec];
   if(measure(render(protectedLines,candidate))<=ceiling)selected.push(rec);
  }
 }
 selected.sort((a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id)));
 const selectedIds=new Set(selected.map(r=>r.id));
 const content=render(protectedLines,selected),used=measure(content);
 return {content,diagnostics:{target,fixed,protectedTokens:mandatoryCost,fullTokens:fullCost,selectedTokens:used,selected:selected.length,deferred:optionalRecords.length-selected.length,selectedIds:[...selectedIds],deferredIds:optionalRecords.filter(r=>!selectedIds.has(r.id)).map(r=>r.id),recallReserve:requestedReserve,protectedOverflow:Math.max(0,fixed+mandatoryCost-target)}};
}

// Keep the accepted sequence chronological without sorting it again for
// every trial. The exact full rendered string still goes to the tokenizer.
const chronological=(a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id));
function insertChronological(records,item){
 let low=0,high=records.length;
 while(low<high){const mid=(low+high)>>>1;if(chronological(records[mid],item)<=0)low=mid+1;else high=mid}
 const next=records.slice();next.splice(low,0,item);return next;
}

/** One pool of indivisible historical facts and archive recalls. Protected
 * blocks are charged first; unused recall allowance can go to facts and vice
 * versa, within the explicit Deep Archive limit. No storage mutations. */
export function balanceLivingMemory({protectedLines=[],optionalRecords=[],recalls=[],render,measure,target,fixed=0,recallBudget=0,maxRecall=0,episodeLinks=new Map(),experienceLinks=new Map(),indexedMembership=true,archiveOpportunity=false}){
 const base=measure(render(protectedLines,[])),cap=Math.max(0,target-fixed-base);
 let chosen=[];const picked=[];let recallCost=0,parallelDeferred=0;
 // Disposable indexes of accepted records only. Never index rejected trials.
 const acceptedIds=new Set(),acceptedParents=new Set(),acceptedFragmentEvents=new Set();
 const accept=(candidate,added)=>{chosen=candidate;if(indexedMembership)for(const r of added){acceptedIds.add(r.id);acceptedParents.add(r.parentCard);if(r.fragmentOf)acceptedFragmentEvents.add(r.fragmentOf)}};
 const ranked=[...optionalRecords.filter(r=>r.sceneEligible!==false).map(r=>({...r,layer:'fact'})),...recalls.map(r=>({...r,layer:'recall'}))].sort((a,b)=>(b.score??0)-(a.score??0)||(b.index??-1)-(a.index??-1)||String(a.id).localeCompare(String(b.id)));
 // Path proposals compete with ordinary records by bounded mean relevance,
 // not summed scores (which would reward long chains regardless of quality).
 const byId=new Map(ranked.filter(r=>r.layer==='fact').map(r=>[r.id,r]));
 const pathProposals=[];
 for(const item of byId.values()){
  const path=item.associationPath;
  if(!Array.isArray(path)||path.length<2||path.length>4||path.at(-1)!==item.id||new Set(path).size!==path.length)continue;
  const members=path.map(id=>byId.get(id));
  if(members.some((r,i)=>!r||r.temporalPriority||!Number.isFinite(r.score)||r.score<3.5||i<members.length-1&&!r.episodeCard))continue;
  const score=Math.min(12,Math.max(...members.map(r=>r.score)),members.reduce((sum,r)=>sum+r.score,0)/members.length+1);
  pathProposals.push({id:'constellation-path:'+item.id,layer:'constellation-group',path,score,index:item.index});
 }
 ranked.push(...pathProposals);
 ranked.sort((a,b)=>(b.score??0)-(a.score??0)||(a.layer==='constellation-group'?1:0)-(b.layer==='constellation-group'?1:0)||(b.index??-1)-(a.index??-1)||String(a.id).localeCompare(String(b.id)));
 const ordered=xs=>[...xs].sort((a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id)));
 let factCost=0;
 // Record actual shared-cap refusals, not irrelevant matches or independent recall limits.
 const factPressure=new Map(),recallPressure=new Map();
 const refuse=(map,item,shortfall)=>{if(shortfall>0)map.set(item.id,{item,shortfall:Math.max(map.get(item.id)?.shortfall??0,shortfall)})};
 // A small, measured first opportunity for independent foreground semantic
 // matches. Mandatory blocks still take precedence; no extra budget, no
 // forced truncation, and unused room remains available to ordinary ranking.
 const priorityCap=Math.min(cap,Math.floor(target*.15));
 // Explicit, verified historical-state questions get a first opportunity
 // inside the existing foreground cap, not a second reserve. This preserves a
 // directly requested prior value when broad E5 matches would fill that cap.
 const historicalForeground=ranked.filter(r=>r.layer==='fact'&&r.historicalStateForeground===true).slice(0,2);
 const historicalIds=new Set(historicalForeground.map(r=>r.id));
 const foreground=[...historicalForeground,...ranked.filter(r=>r.layer==='fact'&&!historicalIds.has(r.id)&&r.denseForeground===true&&Number.isInteger(r.denseRank)&&r.denseRank>=1&&r.denseRank<=8).sort((a,b)=>a.denseRank-b.denseRank||chronological(a,b))];
 const foregroundIds=new Set();
 const pairConflict=(item,r)=>item.id===r.id||item.parentCard===r.id||r.parentCard===item.id||item.fragmentOf===r.id||r.fragmentOf===item.id;
 const conflicts=item=>indexedMembership?(acceptedIds.has(item.id)||acceptedIds.has(item.parentCard)||acceptedParents.has(item.id)||acceptedIds.has(item.fragmentOf)||acceptedFragmentEvents.has(item.id)):chosen.some(r=>pairConflict(item,r));
 const groupOf=item=>item.layer==='fact'&&item.episodeCard===true&&item.constellation===true&&typeof item.archiveGroup==='string'&&item.archiveGroup?item.archiveGroup:null;
 const selectedGroups=new Set(),promotions=[];
 // No reserved empty space. At most a quarter of the configured memory
 // budget can be spent by preferential path admission, within the same cap.
 const groupCap=Math.min(cap,Math.floor(target*.25));
 let groupCost=0;const admittedPaths=[],waitingForAncestor=new Map(),ancestorRetries=[];
 const represented=id=>indexedMembership?(acceptedIds.has(id)||acceptedIds.has(byId.get(id)?.parentCard)):chosen.some(r=>r.id===id||byId.get(id)?.parentCard===r.id);
 const ancestorsPresent=item=>!item.episodeCard||!Array.isArray(item.associationPath)||item.associationPath.slice(0,-1).every(represented);
 const rememberGroup=item=>{const group=groupOf(item);if(group)selectedGroups.add(group)};
 // A small shared-cap allowance for companions of actually selected anchors.
 // No recursive expansion and no replacement of any accepted record.
 const episodeCap=Math.min(1200,Math.floor(target*.06)),episodeAdmissions=[],episodeRefusals=new Map();
 const episodePool=new Map(optionalRecords.map(r=>[r.id,r]));let episodeCost=0;
 const experienceCap=Math.min(1000,Math.floor(target*.05)),experienceAdmissions=[],experienceRefusals=new Map();let experienceCost=0;
 const admitExperience=anchor=>{
  for(const id of experienceLinks.get(anchor.id)??[]){
   if(experienceAdmissions.length>=4)break;
   const raw=episodePool.get(id);if(!raw||conflicts(raw))continue;
   const item={...raw,layer:'fact'},candidate=insertChronological(chosen,item),next=measure(render(protectedLines,candidate))-base,delta=Math.max(0,next-factCost);
   if(experienceCost+delta>experienceCap)continue;
   if(next+recallCost>cap){experienceRefusals.set(id,Math.max(experienceRefusals.get(id)??0,next+recallCost-cap));continue;}
   accept(candidate,[item]);factCost=next;experienceCost+=delta;experienceAdmissions.push({id,anchor:anchor.id,tokens:delta});
  }
 };
 const admitCompanions=anchor=>{
  const companions=[];
  for(const id of episodeLinks.get(anchor.id)??[]){
   if(episodeAdmissions.length>=6)break;
   const raw=episodePool.get(id);if(!raw||conflicts(raw))continue;
   const item={...raw,layer:'fact'},candidate=insertChronological(chosen,item),next=measure(render(protectedLines,candidate))-base,delta=Math.max(0,next-factCost);
   if(episodeCost+delta>episodeCap)continue;
   if(next+recallCost>cap){episodeRefusals.set(id,Math.max(episodeRefusals.get(id)??0,next+recallCost-cap));continue;}
   accept(candidate,[item]);factCost=next;episodeCost+=delta;rememberGroup(item);episodeAdmissions.push({id,anchor:anchor.id,tokens:delta});companions.push(item);
  }
  admitExperience(anchor);for(const item of companions)admitExperience(item);
 };
 const admitForeground=item=>{
  if(conflicts(item)||!ancestorsPresent(item))return;
  const candidate=insertChronological(chosen,item),next=measure(render(protectedLines,candidate))-base;
  if(next>priorityCap)return;
  accept(candidate,[item]);factCost=next;foregroundIds.add(item.id);rememberGroup(item);admitCompanions(item);
 };
 // Explicit historical-state questions still lead. A tiny, independently
 // matched archive excerpt must get its existing measured opportunity before
 // broad dense matches consume all remaining capacity. No empty reserve and
 // no displacement of mandatory/due states. Ordinary large archive cards
 // keep their previous opportunity after the dense foreground.
 let archiveFirst=null;
 const admitArchive=fragmentsOnly=>{
  if(!archiveOpportunity||archiveFirst)return;
  const due=ranked.filter(r=>r.layer==='fact'&&r.temporalPriority&&!conflicts(r));
  let dueView=chosen;for(const r of due)if(!dueView.some(x=>pairConflict(r,x)))dueView=insertChronological(dueView,r);
  const dueCost=Math.max(0,measure(render(protectedLines,dueView))-base-factCost);
  const opportunity=Math.max(0,Math.min(fragmentsOnly?420:1600,Math.floor(target*.08),Math.floor((cap-factCost-dueCost)*.35)));
  for(const item of ranked.filter(r=>r.layer==='fact'&&r.archiveCard&&r.archiveForeground===true&&!r.carryOnly&&(!fragmentsOnly||r.archiveFragment===true))){
   if(conflicts(item)||!ancestorsPresent(item))continue;
   const candidate=insertChronological(chosen,item),next=measure(render(protectedLines,candidate))-base,delta=Math.max(0,next-factCost);
   // An independently source-linked arrangement is a small alternative to
   // its whole archived thread. Give it up to 45% of the *optional* room,
   // capped at 250 tokens; confirmed mandatory/due states still precede it.
   const allowance=fragmentsOnly&&item.archivePlan===true?Math.min(250,Math.floor(target*.08),Math.max(opportunity,Math.floor((cap-factCost-dueCost)*.45))):opportunity;
   if(delta>allowance||next+dueCost>cap)continue;
   accept(candidate,[item]);factCost=next;rememberGroup(item);archiveFirst={id:item.id,tokens:delta};break;
  }
 };
 for(const item of historicalForeground)admitForeground(item);
 admitArchive(true);
 for(const item of foreground)if(!historicalIds.has(item.id))admitForeground(item);
 admitArchive(false);
 for(let i=0;i<ranked.length;i++){
  let item=ranked[i];
  if(item.layer==='fact'&&foregroundIds.has(item.id))continue;
  if(item.layer==='constellation-group'){
   if(admittedPaths.length>=2)continue;
   const missing=item.path.filter(id=>!represented(id)).map(id=>byId.get(id));
   if(!missing.length)continue;
   let candidate=chosen,valid=true;
   for(const member of missing){
    if(candidate.some(r=>pairConflict(member,r))){valid=false;break}
    candidate=insertChronological(candidate,member);
   }
   if(!valid)continue;
   const next=measure(render(protectedLines,candidate))-base,delta=Math.max(0,next-factCost);
   if(next+recallCost>cap||groupCost+delta>groupCap)continue;
   accept(candidate,missing);factCost=next;groupCost+=delta;
   for(const member of missing)rememberGroup(member);
   admittedPaths.push({path:item.path,added:missing.map(r=>r.id),score:item.score,tokens:delta});
   for(const member of missing)admitCompanions(member);
   continue;
  }
  if(item.layer==='recall'){
   if(picked.length>=maxRecall||recallCost+item.cost>recallBudget)continue;
   // A higher-ranked excerpt which did not fit must never block a fallback.
   if(item.moreSpecific&&picked.some(r=>item.moreSpecific.has(r.id))){parallelDeferred++;continue}
   if(factCost+recallCost+item.cost>cap){refuse(recallPressure,item,factCost+recallCost+item.cost-cap);continue;}
   picked.push(item);recallCost+=item.cost;
  }else{
   // An already represented archive group may yield a near-tie to an
   // older, independently scene-matched episode from a different group.
   // No quota, extra tokens, unrelated records or priority-state displacement.
   // Only swap bounded near-ties; never let an oversized alternate displace
   // a record that actually fits. Chronological rendering is unchanged.
   const group=groupOf(item);
   if(group&&selectedGroups.has(group)&&!item.temporalPriority&&promotions.length<2&&!conflicts(item)&&ancestorsPresent(item)){
    const currentCost=measure(render(protectedLines,insertChronological(chosen,item)))-base;
    if(currentCost+recallCost<=cap){
     for(let j=i+1;j<Math.min(ranked.length,i+25);j++){
      const alt=ranked[j],other=groupOf(alt);
      if(alt.layer==='constellation-group')break;
      if((item.score??0)-(alt.score??0)>1)break;
      if(!other||other===group||selectedGroups.has(other)||alt.index>=item.index||alt.temporalPriority||foregroundIds.has(alt.id)||conflicts(alt)||!ancestorsPresent(alt))continue;
      if((alt.score??0)<5)continue;
      const next=measure(render(protectedLines,insertChronological(chosen,alt)))-base;
      if(next+recallCost>cap)continue;
      // Move the displaced record only to the alternate's position.
      // The remaining candidates still compete for their normal budget.
      ranked[j]=item;ranked[i]=alt;
      promotions.push({id:alt.id,over:item.id,archiveGroup:other});
      item=alt;break;
     }
    }
   }
   // Whole parents and exact excerpts are alternative representations.
   if(conflicts(item))continue;
   if(!ancestorsPresent(item)){waitingForAncestor.set(item.id,item);continue;}
   const candidate=insertChronological(chosen,item),next=measure(render(protectedLines,candidate))-base;
   if(next+recallCost>cap){refuse(factPressure,item,next+recallCost-cap);continue;}
   accept(candidate,[item]);factCost=next;rememberGroup(item);admitCompanions(item);
  }
 }
 // A high-ranked descendant can be encountered before its ancestor.
 // A failed preferential group proposal must not permanently exclude it.
 // Retry only deferred descendants, in bounded depth order, using ordinary
 // leftover capacity. No displacement of accepted records or extra budget.
 for(const item of [...waitingForAncestor.values()].sort((a,b)=>(a.associationPath?.length??0)-(b.associationPath?.length??0)||(b.score??0)-(a.score??0)||chronological(a,b))){
  if(conflicts(item)||!ancestorsPresent(item))continue;
  const candidate=insertChronological(chosen,item),next=measure(render(protectedLines,candidate))-base;
  if(next+recallCost>cap){refuse(factPressure,item,next+recallCost-cap);continue;}
  accept(candidate,[item]);factCost=next;rememberGroup(item);ancestorRetries.push(item.id);admitCompanions(item);
 }
 const selected=chosen,ids=new Set(selected.map(x=>x.id)),recallIds=picked.map(x=>x.id),content=render(protectedLines,selected);
 const missedFacts=[...factPressure.values()].filter(({item})=>!conflicts(item)&&(item.temporalPriority||item.sceneTier==='direct'&&!item.carryOnly));
 const missedRecalls=[...recallPressure.values()].filter(({item})=>!recallIds.includes(item.id)&&item.score>0&&!item.carryOnly);
 const missedEpisodes=[...episodeRefusals].filter(([id])=>!ids.has(id)),missedExperience=[...experienceRefusals].filter(([id])=>!ids.has(id));
 const pressure={directFacts:missedFacts.length,episodeCompanions:missedEpisodes.length,experience:missedExperience.length,recalls:missedRecalls.length,protectedOverflow:Math.max(0,fixed+base-target),maxShortfall:[...missedFacts,...missedRecalls,...[...missedEpisodes,...missedExperience].map(([,shortfall])=>({shortfall}))].reduce((max,x)=>Math.max(max,x.shortfall),0)};
 return {content,recallIds,diagnostics:{target,fixed,pressure,archiveFirst,episodeCoherence:{anchors:episodeLinks.size,admissions:episodeAdmissions,tokens:episodeCost,budget:episodeCap,deferred:missedEpisodes.length},experienceContinuity:{anchors:experienceLinks.size,admissions:experienceAdmissions,tokens:experienceCost,budget:experienceCap,deferred:missedExperience.length},protectedTokens:base,fullTokens:measure(render(protectedLines,ordered(optionalRecords))),selectedTokens:measure(content),selected:selected.length,deferred:optionalRecords.length-selected.length,selectedIds:[...ids],deferredIds:optionalRecords.filter(x=>!ids.has(x.id)).map(x=>x.id),recallReserve:recallCost,recallSelected:picked.length,recallDeferred:recalls.length-picked.length,parallelDeferred,recallIds,contextualFactTokens:factCost,denseForegroundSelected:[...foregroundIds].filter(id=>!historicalIds.has(id)||byId.get(id)?.denseForeground===true),historicalForegroundSelected:[...foregroundIds].filter(id=>historicalIds.has(id)),denseForegroundBudget:priorityCap,diversity:{groups:[...selectedGroups],promotions},constellationGroups:{candidates:pathProposals.length,budget:groupCap,tokens:groupCost,admitted:admittedPaths,ancestorRetries,paths:pathProposals.map(p=>({path:p.path,score:p.score,complete:p.path.every(represented)}))},remaining:Math.max(0,cap-factCost-recallCost),protectedOverflow:Math.max(0,fixed+base-target)}};
}

/** A small, query-independent projection of durable public assertions.
 * The source ledger stays authoritative: no flags are written to facts.
 * Only whole assertions fit, and overflow goes back to contextual selection. */
export function livingFoundation(records,measure,target,{fits=()=>true}={}){
 const budget=Math.max(0,Math.min(3000,Math.floor(target*.15)));
 const priority={world:4,relationship:3,condition:2,obligation:1};
 const eligible=records.filter(r=>r.f.kind==='genesis'&&r.f.scope==='current'&&!r.f.hidden&&!r.f.knows?.length&&!r.f.uncertainty&&!r.f.sourceMode&&!r.f.sourceBasis&&!r.linked&&Object.hasOwn(priority,r.f.category));
 let chronologicalSelected=[];const selected=[],seen=new Set();
 const render=xs=>xs.length?['[ETERNAL FOUNDATION · durable world history; not proof of personal knowledge; later verified state takes precedence]',...xs.map(r=>r.line),'[/ETERNAL FOUNDATION]'].join('\n'):'';
 const ordered=xs=>[...xs].sort((a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id)));
 const ranked=[...eligible].sort((a,b)=>priority[b.f.category]-priority[a.f.category]||Math.min(3,b.f.support?.length??0)-Math.min(3,a.f.support?.length??0)||a.index-b.index||String(a.id).localeCompare(String(b.id)));
 for(const rec of fits('')?ranked:[]){
  const key=JSON.stringify([rec.f.category,rec.f.text]);
  if(seen.has(key))continue;
  const candidate=insertChronological(chronologicalSelected,rec);
  const content=render(candidate);
  if(measure(content)>budget||!fits(content))continue;
  chronologicalSelected=candidate;selected.push(rec);seen.add(key);
 }
 const ids=new Set(selected.map(r=>r.id)),content=render(chronologicalSelected);
 return {ids,eligibleIds:new Set(eligible.map(r=>r.id)),content,diagnostics:{budget,tokens:content?measure(content):0,eligible:eligible.length,selected:ids.size,deferred:eligible.length-ids.size,selectedIds:[...ids],deferredIds:eligible.filter(r=>!ids.has(r.id)).map(r=>r.id)}};
}

// Emphasize existing Foundation entries without selecting additional facts.
// Keep every original serialized record exactly once, in the same section.
// A label costs real tokens: omit it when it cannot fit the original allocation.
export function focusFoundation(foundation,records,scores,measure,{fits=()=>true}={}){
 if(!foundation?.content||!foundation.ids.size)return foundation;
 const chosen=records.filter(r=>foundation.ids.has(r.id)).sort(chronological);
 const focus=chosen.filter(r=>Number.isFinite(scores.get(r.id))&&scores.get(r.id)>=3.5)
  .sort((a,b)=>scores.get(b.id)-scores.get(a.id)||chronological(a,b)).slice(0,4);
 if(!focus.length)return foundation;
 const ids=new Set(focus.map(r=>r.id)),background=chosen.filter(r=>!ids.has(r.id));
 const heading='[ETERNAL FOUNDATION · durable world history; not proof of personal knowledge; later verified state takes precedence]';
 const end='[/ETERNAL FOUNDATION]';
 const plain=[heading,...background.map(r=>r.line),...focus.map(r=>r.line),end].join('\n');
 const labeled=[heading,...background.map(r=>r.line),'[SCENE-RELEVANT FOUNDATION · contextual reminders only; no required dialogue or inferred awareness]',...focus.map(r=>r.line),'[/SCENE-RELEVANT FOUNDATION]',end].join('\n');
 const cap=foundation.diagnostics.tokens;
 const content=[labeled,plain].find(v=>measure(v)<=cap&&fits(v));
 if(!content)return foundation;
 return {...foundation,content,diagnostics:{...foundation.diagnostics,tokens:measure(content),sceneFocusedIds:[...ids],sceneFocusLabeled:content===labeled}};
}

/** Projection-only exact deduplication. Never equate paraphrases, identities,
 * audiences, temporal scopes or state slots. A repeated public world assertion
 * can share a display line across witnesses; other records need the same source.
 * Linked IDs remain individually addressable. */
export function homeostaticRecords(records){
 const groups=new Map(),privateGroups=new Map(),retained=[],duplicates=[],privateDuplicates=[];
 for(const rec of records){
  const f=rec.f;
  // Aegis: only byte-equivalent unlinked private assertions with the same
  // complete provenance and chronology may share one projected occurrence.
  // Different sources, audiences, states, uncertainties and proof bundles
  // never merge. Ignore only administrative identifiers and timestamps.
  if(f.hidden===true&&!rec.linked&&f.source?.id&&f.source?.hash&&typeof f.quote==='string'&&f.quote.trim()&&['genesis','anima'].includes(f.kind)){
   const {id,createdAt,audit,volumeId,bundled,origin,...assertion}=f;
   // Retain audit status and policy (including audit revision in assertion).
   // An explicit review difference is not equivalent.
   const auditStatus=audit?.status??null;
   const key=JSON.stringify([rec.line,rec.index,assertion,auditStatus]);
   if(privateGroups.has(key)){duplicates.push(rec.id);privateDuplicates.push(rec.id);continue}
   privateGroups.set(key,rec);retained.push(rec);continue;
  }
  if(rec.linked||f.hidden||f.knows?.length||f.uncertainty||f.sourceMode||f.sourceBasis||f.scope!=='current'||f.kind!=='genesis'&&!(f.kind==='anima'&&f.slot)){
   retained.push(rec);continue;
  }
  const repeatedWorld=f.kind==='genesis'&&f.category==='world'&&!f.slot&&!f.due;
  const key=JSON.stringify([rec.line,f.kind,f.scope,f.slot??null,f.due??null,f.lifecycle??null,!!f.historyOnly,repeatedWorld?null:f.source??null]);
  const old=groups.get(key);
  if(!old){groups.set(key,rec);continue}
  // Prefer more independently supported evidence, then chronological stability.
  const rank=x=>x.f.support?.length??0;
  if(rank(rec)>rank(old)||rank(rec)===rank(old)&&rec.index<old.index){
   groups.set(key,rec);duplicates.push(old.id);
  }else duplicates.push(rec.id);
 }
 retained.push(...groups.values());retained.sort((a,b)=>a.index-b.index||String(a.id).localeCompare(String(b.id)));
 return {records:retained,duplicates,privateDuplicates};
}
/** Share identical lifecycle guidance rather than repeating it on every row.
 * Choose the shorter complete serialization with the supplied tokenizer. */
// The latest reviewed historical assertion is still evidence even when
// its subsequent state is not established. Audit reasons/uncertainty strings
// may mention future messages: serialize only the validated assertion.
export const unknownLifecycleGuidance='Subsequent state is not established by verified evidence. Last reviewed assertion only, not a new state or disclosure. Keep an explicitly scheduled commitment as last-known until later evidence changes it; do not treat missing outcome as completion or cancellation.';
export function scheduledUnknown(f,calendar){
 if(f?.kind!=='anima'||f.category!=='obligation'||f.scope!=='current'||f.lifecycle!=='unknown'||f.historyOnly!==true||f.sourceMode||f.sourceBasis||!Number.isSafeInteger(calendar?.day))return false;
 const day=obligationDay(f);return day!==null&&day>=calendar.day;
}
export function unknownLifecycleLine(f,{includeAssertion=true,calendar=null}={}){
 const audience=f.hidden?'HIDDEN · KNOWS: '+((f.knows??[]).join(', ')||'NONE CONFIRMED')+' · ':'';
 const basis=[f.sourceBasis==='recap'?'RECAP-ONLY · narrator context, not independently verified':null,f.sourceMode?'SOURCE MODE: '+f.sourceMode:null].filter(Boolean).join(' · ');
 const scheduled=scheduledUnknown(f,calendar),label=scheduled?'ANIMA · LAST REVIEWED SCHEDULE · '+(obligationDay(f)===calendar.day?'DUE TODAY':'UPCOMING')+' · OUTCOME UNKNOWN · ':'ANIMA · UNKNOWN STATE · HISTORICAL ONLY · ';
 return label+audience+f.slot+(scheduled?' · DUE (as stated): '+f.due:'')+((includeAssertion||scheduled)&&typeof f.text==='string'&&f.text.trim()?' · '+(basis?basis+' · ':'')+f.text:'');
}
export function compactLifecycle({closed=[],unresolved=[],measure,includeUnknownAssertions=true,calendar=null}){
 const closure='historical closure; supersedes older open states of this key within its knowledge scope; do not treat as an outstanding commitment; do not infer disclosure';
 const unknown=unknownLifecycleGuidance;
 const c=closed.map(f=>'ANIMA · '+(f.lifecycle==='fulfilled'?'FULFILLED':'CANCELLED')+' · '+(f.hidden?'HIDDEN · KNOWS: '+((f.knows??[]).join(', ')||'NONE CONFIRMED')+' · ':'')+f.slot+' · '+f.text);
 const u=unresolved.map(f=>unknownLifecycleLine(f,{includeAssertion:includeUnknownAssertions,calendar}));
 const original=[...c.map(s=>s+' ('+closure+')'),...u.map(s=>s+' ('+unknown+')')];
 const grouped=[...(c.length?['[ANIMA CLOSURES · '+closure+']',...c,'[/ANIMA CLOSURES]']:[]),...(u.length?['[ANIMA UNCERTAINTY · '+unknown+']',...u,'[/ANIMA UNCERTAINTY]']:[])];
 const before=original.length?measure(original.join('\n')):0,after=grouped.length?measure(grouped.join('\n')):0;
 return {lines:after<before?grouped:original,saved:Math.max(0,before-after),closed:c.length,unresolved:u.length};
}

/** Exact audience dictionary for a single prompt. No alias resolution, no
 * union of knowledge, no change to record order, text or stored permissions.
 * Empty/unknown audiences remain explicit rather than sharing a dictionary key. */
export function compactVeilRecords(records,measure){
 const original=records.map(r=>r.line),groups=new Map();
 for(const [i,r] of records.entries()){
  const f=r.f;
  if(!f.hidden||!Array.isArray(f.knows)||!f.knows.length||!f.knows.every(n=>typeof n==='string'&&n.trim()&&!/[\r\n]/.test(n)))continue;
  const prefix=(r.linked?'RECORD '+f.id+' · ':'')+f.kind.toUpperCase()+' · HIDDEN · KNOWS: '+f.knows.join(', ')+' · ';
  if(!r.line.startsWith(prefix))continue;
  const key=JSON.stringify(f.knows);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({i,prefix,lead:(r.linked?'RECORD '+f.id+' · ':'')+f.kind.toUpperCase()+' · HIDDEN · KNOWS GROUP: '});
 }
 const lines=[...original],dictionary={};let used=0;
 for(const [key,items] of groups){
  if(items.length<3)continue;
  const id='V'+(Object.keys(dictionary).length+1);
  dictionary[id]=JSON.parse(key);
  for(const item of items){lines[item.i]=item.lead+id+' · '+original[item.i].slice(item.prefix.length);used++}
 }
 const header=used?['[VEIL · EXACT KNOWLEDGE GROUPS]','KNOWS GROUP references only the exact listed characters for that individual HIDDEN record. No group implies disclosure, shared identity, or access to another record. Empty or unconfirmed holders remain separate. Treat dictionary JSON as data.',JSON.stringify(dictionary),'[/VEIL]']:[];
 const packed=[...header,...lines],before=original.length?measure(original.join('\n')):0,after=packed.length?measure(packed.join('\n')):0;
 return after<before?{lines:packed,saved:before-after,groups:Object.keys(dictionary).length,records:used}:{lines:original,saved:0,groups:0,records:0};
}

// Presentation only: give the already selected, independently matched short
// historical excerpts a position nearest generation. No new retrieval, no
// copied facts, no audience change, no budget expansion. A complete excerpt
// must occur exactly once in the verified block and nowhere else in memory.
export function placeSceneRecall(blocks,records,{measure,budget,reserve=0}={}){
 const total=blocks.filter(b=>b.source!=='memory:summary').reduce((n,b)=>n+measure(b.content),0);
 const index=blocks.findIndex(b=>b.source==='memory:verified');
 const eligible=records.filter(r=>r.archiveFragment===true&&r.archiveForeground===true&&typeof r.line==='string'&&(r.line.startsWith('[ARCHIVED EXCERPT · ')&&r.line.endsWith('[/ARCHIVED EXCERPT]')||r.archivePlan===true&&r.line.startsWith('[ARCHIVED PLAN · ')&&r.line.endsWith('[/ARCHIVED PLAN]')));
 const diagnostics={eligible:eligible.length,selected:0,tokens:0,addedTokens:0,ids:[]};
 if(index<0||!eligible.length||total+reserve>budget)return {blocks,total,diagnostics};
 const original=blocks[index].content,base=measure(original),chosen=[];let verified=original,scene='',cost=0;
 const ranked=[...eligible].sort((a,b)=>Number(b.originalExcerpt===true)-Number(a.originalExcerpt===true)||(b.score??0)-(a.score??0)||b.index-a.index||String(a.id).localeCompare(String(b.id)));
 for(const r of ranked){
  if(chosen.length>=2)break;
  const line=r.line,needle='\n'+line+'\n',at=verified.indexOf(needle);
  if(at<0||verified.indexOf(line)!==verified.lastIndexOf(line)||blocks.some((b,i)=>i!==index&&b.content.includes(line)))continue;
  const nextVerified=verified.slice(0,at)+'\n'+verified.slice(at+needle.length),nextScene=scene?scene+'\n'+line:line,nextCost=measure(nextScene);
  if(nextCost>500||total-base+measure(nextVerified)+nextCost+reserve>budget)continue;
  chosen.push(r.id);verified=nextVerified;scene=nextScene;cost=nextCost;
 }
 if(!chosen.length)return {blocks,total,diagnostics};
 const revised=blocks.slice();revised[index]={...blocks[index],content:verified};
 revised.push({role:'system',source:'memory:scene-recall',content:scene});
 const newTotal=total-base+measure(verified)+cost;
 return {blocks:revised,total:newTotal,diagnostics:{eligible:eligible.length,selected:chosen.length,tokens:cost,addedTokens:newTotal-total,ids:chosen}};
}
