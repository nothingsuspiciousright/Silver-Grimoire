// One selected journal replay determines named source timelines. A valid
// BRANCH transaction changes the current branch; a rejected transaction,
// hidden row, or contradictory swipe cannot create/restore a branch.
// Switching rows may contain both worlds, so do not assign evidence to them.
import {replayAnima} from './anima.mjs';
import {selectedEvidenceRow} from '../source-selection.js';
import {lineageContains} from './fork-lineage.mjs';
export const journalEligible=r=>r&&!r.is_system&&!r.is_hidden&&r.extra?.type!=='narrator'&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true;
export const journalRows=rows=>rows.map(r=>journalEligible(r)?r:{...r,is_system:true,mes:''});
export function sourceTimeline(rows,state=replayAnima(journalRows(rows))){
 const changes=new Map();
 for(const e of state.history)if(e.op==='BRANCH'&&!e.reviewed)changes.set(e.source,e.branch);
 let branch='main';
 const branches=rows.map((row,i)=>{
  if(changes.has(i)){branch=changes.get(i);return null}
  return journalEligible(row)&&selectedEvidenceRow(row)?branch:null;
 });
 const forks=state.forks??new Map(),current=branches.map((b,i)=>lineageContains(forks,state.branch,b,i));
 return {branches,current,forks,changes,ignored:new Set((state.ignoredBranches??[]).map(x=>x.source)),branch:state.branch};
}
