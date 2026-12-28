// Prevent a cluster of reader-visible, unchanged arc observations from
// becoming a recurring prompt obligation. The original selected messages,
// literary recaps, withheld notes and archive source ledgers stay intact.
import {recapEnvelope} from './recap-envelope.js';
import {readPsycheAnnotations} from './psyche-recap.js';
import {reviewObservations} from './chronicle-observations.js';
import {namedTemporalSegments} from './psyche-marker-hints.js';
import {eligibleEvidenceRow} from './evidence-sources.js';

const WINDOW=48,MIN_RUN=3;
const norm=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').trim();
const signature=r=>JSON.stringify([norm(r.owner),r.kind,r.hidden===true,r.readerVisibility,r.visibilityBasis,r.itemKey??null,[...new Set(r.declaredAudience??[])].map(norm).sort()]);
const distinctNotes=(envelope,record)=>envelope?.notes?.split(/\r?\n/u).filter(l=>norm(l)===norm(record.quote)).length===1;
const visibleObservation=(r,envelope)=>r.declaredChange==='observed'&&r.readerVisibility==='revealed'&&r.visibilityBasis==='declared'&&/^INTERIOR\s*\[/u.test(norm(r.quote))&&distinctNotes(envelope,r);
export function repeatedInteriorProjection(rows,{covered=new Set()}={}){
 const deferred=new Map(),diag={arcs:0,annotationsDeferred:0};
 if(!Array.isArray(rows)||rows.length<MIN_RUN)return {deferred,diag};
 const at=Math.max(0,rows.length-WINDOW),tail=rows.slice(at);
 // Avoid the heavier temporal scan on normal histories without keyed notes.
 if(tail.reduce((n,r)=>n+(!r.is_user&&typeof r.mes==='string'&&r.mes.includes('<!--SC_MEMORY')&&r.mes.includes('| arc:')?1:0),0)<MIN_RUN)return {deferred,diag};
 const segments=namedTemporalSegments(tail),active=segments.at(-1);
 if(active==null)return {deferred,diag};
 const groups=new Map();
 for(let i=at;i<rows.length;i++){
  const r=rows[i];if(r.is_user||!eligibleEvidenceRow(r)||r.is_hidden||segments[i-at]!==active||covered.has(r._memoryRef?.id)||!r._memoryRef||typeof r.mes!=='string'||!r.mes.includes('<!--SC_MEMORY'))continue;
  const envelope=recapEnvelope(r.mes);
  if(!envelope?.notes||envelope.noteError||!/<ru(?:\s[^>]*)?>[\s\S]*?<\/ru\s*>/iu.test(r.mes)||!r.mes.trimEnd().endsWith(envelope.wrapper))continue;
  const parsed=readPsycheAnnotations(r,envelope);
  const reviewed=new Set(reviewObservations(r,rows[i-1],parsed.records).records);
  for(const a of parsed.records){
   if(!a.arcKey)continue;
   const g=groups.get(a.arcKey)??[];
   g.push({i,a,sig:signature(a),visible:reviewed.has(a)&&visibleObservation(a,envelope)});
   groups.set(a.arcKey,g);
  }
 }
 for(const g of groups.values()){
  // Any audience, owner, kind, item, visibility or timeline ambiguity is
  // a barrier. No guess that distinct accounts describe one state.
  if(g.length<MIN_RUN||g.some(x=>x.sig!==g[0].sig)||new Set(g.map(x=>x.i)).size!==g.length)continue;
  let run=[];
  const flush=()=>{
   if(run.length>=MIN_RUN){
    // Keep the establishment and most recent observation; do not add
    // new text. Genuine changes and withheld annotations stay untouched.
    diag.arcs++;
    for(const x of run.slice(1,-1)){const list=deferred.get(x.i)??new Set();list.add(norm(x.a.quote));deferred.set(x.i,list);diag.annotationsDeferred++}
   }
   run=[];
  };
  for(const x of g){if(!x.visible){flush();continue}run.push(x)}
  flush();
 }
 return {deferred,diag};
}
// Filter only the validated standalone lines within one existing comment.
// After ECHO privacy projection; no change to any nonmatching line.
export function projectRepeatedInterior(content,lines){
 if(!lines?.size||typeof content!=='string')return content;
 const found=[...content.matchAll(/<!--[ \u2800]*SC_MEMORY\b([\s\S]*?)-->/gu)];
 if(found.length!==1)return content;
 const m=found[0],body=m[1],parts=body.split(/(\r?\n)/u),out=[];
 for(let i=0;i<parts.length;i+=2){
  if(lines.has(norm(parts[i])))continue;
  out.push(parts[i]);if(parts[i+1]!==undefined)out.push(parts[i+1]);
 }
 const result=out.join('');
 return content.slice(0,m.index)+(result.trim()?'<!--SC_MEMORY'+result+'-->':'')+content.slice(m.index+m[0].length);
}

const POSE_OPEN='[CURRENT POSES AND PHYSICAL CONTACT]',POSE_CLOSE='[/CURRENT POSES AND PHYSICAL CONTACT]';
// Only a structured snapshot after an original prose block qualifies.
// User-authored text, malformed/duplicate markers, and quoted imitations
// are never relabelled. The latest selected observation remains current;
// prior snapshots keep their full text but explicitly become historical.
function poseSnapshot(row){
 if(!row||row.is_user||row.is_hidden||!eligibleEvidenceRow(row)||typeof row.mes!=='string')return null;
 const raw=row.mes,at=raw.indexOf(POSE_OPEN),end=raw.indexOf(POSE_CLOSE),ru=raw.lastIndexOf('</ru>');
 if(ru<0||at<ru+5||end<at||raw.lastIndexOf(POSE_OPEN)!==at||raw.lastIndexOf(POSE_CLOSE)!==end)return null;
 if(raw.slice(ru+5,at).trim()||!raw.slice(at+POSE_OPEN.length,end).trim())return null;
 const tail=raw.slice(end+POSE_CLOSE.length).trimStart();
 if(tail&&!/^(?:<!--SC_MEMORY\b|<!--SC_WORLD_DELTA\b|<en(?:\s|>))/u.test(tail))return null;
 return raw.slice(at,end+POSE_CLOSE.length);
}
export function historicalPoseProjection(rows,{covered=new Set()}={}){
 if(!rows.some(r=>!r.is_user&&typeof r.mes==='string'&&r.mes.includes(POSE_OPEN)))return new Map();
 const at=Math.max(0,rows.length-WINDOW),segments=namedTemporalSegments(rows.slice(at)),live=segments.at(-1),snapshots=new Map();
 let latest=null;
 for(const [i,r] of rows.entries()){
  if(covered.has(r._memoryRef?.id)||!r?.mes?.includes?.(POSE_OPEN))continue;
  const snapshot=poseSnapshot(r);if(!snapshot)continue;
  snapshots.set(i,snapshot);if(live!=null&&i>=at&&segments[i-at]===live)latest=i;
 }
 if(latest!=null)snapshots.delete(latest);
 return snapshots;
}
export function projectHistoricalPose(content,snapshot){
 if(typeof content!=='string'||!snapshot||!content.includes(snapshot))return content;
 // After ordinary outgoing regex, so established user stripping rules
 // still see the original markers. No extra state or inferred action.
 return content.replace(snapshot,()=>snapshot.replace(POSE_OPEN,'[PAST POSES AND PHYSICAL CONTACT · at that turn]').replace(POSE_CLOSE,'[/PAST POSES AND PHYSICAL CONTACT]'));
}
