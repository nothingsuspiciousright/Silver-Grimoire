// Read-only occurrence boundaries derived from the already committed journal.
// An ID identifies the duty; ADD/REOPEN identifies this occurrence of it.
// Do not edit the replay, widen the audience, or infer a transition from text.
const task=row=>row&&['task','thread'].includes(row.kind);
const closed=row=>task(row)&&['done','cancelled'].includes(row.status)&&typeof row.result==='string'&&row.result.trim();
export function obligationOccurrences(state,{sourceOK=()=>false,onLineage=()=>false}={}){
 const current=new Map(),past=[];
 for(const e of state.history??[]){
  if(!e?.id||!task(e.after)||!onLineage(e.source,e.branch))continue;
  const prev=current.get(e.id);
  if(e.op==='ADD'||e.op==='REOPEN'){
   // An invalid selected-lineage boundary must not silently turn the old
   // creation into the new request. Ignore events in abandoned branches.
   if(!sourceOK(e.source,e.branch)){current.set(e.id,{invalid:true});continue;}
   // A REOPEN begins another occurrence, not a replacement of the first
   // historical outcome. Preserve the previous exact closed snapshot only
   // if both boundaries are present in the selected committed history.
   if(e.op==='REOPEN'&&prev&&!prev.invalid&&closed(e.before)&&Number.isInteger(prev.closedAt)&&sourceOK(e.before.source)&&sourceOK(prev.start)&&sourceOK(prev.closedAt)){
    past.push({...e.before,occurrenceStart:prev.start,occurrenceClosedAt:prev.closedAt,occurrenceStrict:true,occurrenceHistorical:true});
   }
   current.set(e.id,{start:e.source,strict:e.op==='REOPEN'});
   continue;
  }
  if((e.op==='DONE'||e.op==='CANCEL')&&prev&&closed(e.after)&&e.before?.status==='active'){
   if(!sourceOK(e.source,e.branch))prev.invalid=true;
   else if(!prev.invalid)prev.closedAt=e.source;
  }
 }
 const anchor=row=>{
  const p=current.get(row.id);
  if(!p)return row; // legacy untracked row: retain legacy projection
  if(p.invalid||!sourceOK(p.start)||!sourceOK(row.source))return {...row,occurrenceUnresolved:true};
  if(closed(row)&&(!Number.isInteger(p.closedAt)||!sourceOK(p.closedAt)))return {...row,occurrenceUnresolved:true};
  return {...row,occurrenceStart:p.start,...(Number.isInteger(p.closedAt)?{occurrenceClosedAt:p.closedAt}:{}),...(p.strict?{occurrenceStrict:true}:{})};
 };
 return {current,past,decorate:anchor,anchor};
}
