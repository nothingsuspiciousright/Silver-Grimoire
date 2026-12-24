// A certified rewind shares only complete earlier source rows. Never use
// a model's branch ID, recap, or guessed date as evidence of ancestry.
import {stamp,playedRewindTarget,nonLive} from '../temporal-clock.js';
import {readSceneHeader} from '../memory-layers.js';
import {primaryProse} from '../audit-source-packet.js';
import {selectedEvidenceRow} from '../source-selection.js';

export function lineageContains(forks,branch,sourceBranch,index){
 if(sourceBranch==null||!Number.isSafeInteger(index)||index<0)return false;
 let current=branch,limit=Infinity;const seen=new Set();
 while(current&&!seen.has(current)){
  if(index>=limit)return false;
  if(current===sourceBranch)return true;
  seen.add(current);const f=forks?.get(current);if(!f)return false;
  limit=Math.min(limit,f.cutoff);current=f.parent;
 }
 return false;
}
const eligible=r=>r&&!r.is_user&&!r.is_system&&!r.is_hidden&&r.extra?.type!=='narrator'&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true&&selectedEvidenceRow(r);
const sameDate=(a,b)=>a&&b&&a.month===b.month&&a.day===b.day&&(a.year==null||b.year==null||a.year===b.year);
const prevAssistant=(rows,i)=>{for(let j=i-1;j>=0;j--)if(eligible(rows[j]))return j;return -1};
const order=(a,b)=>a.year!=null&&b.year!=null?(a.year-b.year||a.month-b.month||a.day-b.day||a.minute-b.minute):sameDate(a,b)?a.minute-b.minute:null;
const clockStamp=(rows,i,event)=>{
 const h=readSceneHeader(rows[i].mes),header=stamp(h.date,h.time),journal=event?.day&&event?.time?stamp(event.day,event.time):null;
 if(header&&header.year===null&&journal?.year!=null&&sameDate(header,journal))return {...header,year:journal.year};
 return header??journal;
};
// A row header may describe its closing scene, or a mixed parallel scene.
// If a tagged same-day scene reaches the target, the WHOLE row is excluded.
function rowReaches(row,at,target){
 if(order(at,target)>=0&&order(at,target)!==null)return true;
 const p=primaryProse(row).replaceAll('\u2800',' ');
 for(const m of p.matchAll(/(?:^|\n)\s*\[(?:LOCATION CHANGE|MEANWHILE)\s*[-:–—]\s*([^\]\n]+)\]/giu)){
  const parts=m[1].split(/\s+·\s+/u),time=parts.at(-1);
  if(!/^\d{1,2}:\d{2}$/u.test(time??''))continue;
  const tagged=stamp(parts.at(-2),time)??stamp(readSceneHeader(row.mes).date,time);
  const relation=tagged?order(tagged,target):null;if(relation!==null&&relation>=0)return true;
 }
 return false;
}
// Require an actual played backward jump and a uniquely bracketed earlier
// chronological destination. A pending incomplete arrival can supply the
// time only when the immediately following valid transaction registers it.
// At an exact clock never inherit that row: the jump occurs inside it.
export function certifyFork(rows,source,parent,branchAt,forks,events,ops){
 let arrival=source,prev=prevAssistant(rows,source),target=playedRewindTarget(rows[source],rows[prev]);
 if(!target&&prev>=0&&branchAt(prev)===parent){arrival=prev;target=playedRewindTarget(rows[prev],rows[prevAssistant(rows,prev)])}
 if(!target)return null;
 const declaredDays=ops.filter(o=>o.op==='DAY').map(o=>stamp(o.date??o.day,'00:00')).filter(Boolean);
 if(declaredDays.length>1||declaredDays.some(d=>!sameDate(d,target)))return null;
 if(target.year===null&&declaredDays[0]?.year!=null)target={...target,year:declaredDays[0].year};
 const clocks=new Map();for(const e of events)if(e.source<arrival&&e.op==='CLOCK'&&!e.reviewed)clocks.set(e.source,e);
 const candidates=[];let run=0,inDay=false;
 for(let i=0;i<arrival;i++){
  const r=rows[i];if(!eligible(r)||!lineageContains(forks,parent,branchAt(i),i)||nonLive.test(primaryProse(r)))continue;
  const at=clockStamp(rows,i,clocks.get(i));if(!at)continue;
  if(sameDate(at,target)){
   if(!inDay){run++;inDay=true;}
   candidates.push({i,at,run});
  }else inDay=false;
 }
 // Ambiguous repeated date (including multiple unknown years) is not a
 // proven checkpoint. No inheritance in that case.
 if(run!==1||!candidates.length)return null;
 const upper=candidates.find(x=>rowReaches(rows[x.i],x.at,target));
 if(!upper)return null;
 // A later backward header within the same run is an ambiguous history.
 // Never advance the shared prefix past the first potentially mixed row.
 const lower=candidates.filter(x=>x.i<upper.i&&x.at.minute<target.minute).at(-1);
 const years=new Set(candidates.map(x=>x.at.year).filter(y=>y!==null));
 if(years.size>1||target.year!==null&&upper.at.year===null&&lower?.at.year==null&&!years.has(target.year))return null;
 if(!lower){
  // Exact first scene is a valid empty/safe earlier prefix, but a gap
  // before the first known same-day clock is not a certified destination.
  if(upper.at.minute!==target.minute)return null;
  const prior=prevAssistant(rows,upper.i);
  if(prior>=0){
   const at=clockStamp(rows,prior,clocks.get(prior));const relation=at?order(at,target):null;if(!at||!lineageContains(forks,parent,branchAt(prior),prior)||relation===null||relation>=0)return null;
   return {parent,cutoff:prior+1,arrival,anchor:upper.i,target};
  }
  return {parent,cutoff:0,arrival,anchor:upper.i,target};
 }
 // Unknown turns in between are intentionally omitted, including a user
 // action not yet confirmed by a complete earlier assistant response.
 let cutoff=lower.i+1;
 // Even an earlier closing header can contain a later explicitly dated
 // scene. Never inherit that row or any following uncertain interval.
 for(let i=0;i<cutoff;i++){
  if(!eligible(rows[i])||!lineageContains(forks,parent,branchAt(i),i))continue;
  const at=clockStamp(rows,i,clocks.get(i));
  if(at&&rowReaches(rows[i],at,target)){cutoff=i;break;}
 }
 return {parent,cutoff,arrival,anchor:upper.i,target};
}
