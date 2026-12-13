// Deep Veil I: defer only explicit, redundant proof quotations of an exact
// mandatory restricted assertion. No inferred summary, no changed audience,
// no removal of unique assertions or state. Pure per-request projection.
import {eligiblePrivateAnchor} from './aegis-cross-layer.js';
const anchorPattern=/^- HIDDEN \[m[1-9]\d*\] \[KNOWS: \[.+\]\]: .+$/u;
const proofPattern=/^- HIDDEN EVIDENCE \[m[1-9]\d*\] \[KNOWS: \[.+\]\]: .+$/u;
const marker='- HIDDEN: preceding assertion has an archived evidence quotation; omission grants no knowledge.';
const literal=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&!/[\r\n<>\[\]]/u.test(s);
export function deepVeilProjection({state,accepted,blocks,records,rowMap,snapshot,measure,rank,query,recallBudget,maxRecall}){
 const diag={cooled:0,saved:0,candidates:0},optional=[],recall=[];
 if(!query?.trim()||!recallBudget||!maxRecall)return {diag,optional,recall};
 const anchors=new Map(),volumes=new Map(accepted.map(a=>[a.v.id,a]));
 for(const rec of records){
  const f=rec.f;if(rec.linked||!eligiblePrivateAnchor(f)||!literal(f.quote)||f.quote===f.text)continue;
  const hit=rowMap.get(f.source.id);
  if(!hit||hit.hash!==f.source.hash||hit.index!==rec.index||!Number.isSafeInteger(hit.index)||hit.index<0)continue;
  const suffix=' [m'+(hit.index+1)+'] [KNOWS: '+JSON.stringify(f.knows)+']: ';
  const anchor='- HIDDEN'+suffix+f.text,proof='- HIDDEN EVIDENCE'+suffix+f.quote;
  anchors.set(anchor,anchors.has(anchor)?null:{rec,proof});
 }
 if(!anchors.size)return {diag,optional,recall};
 const deferred=new Map();
 for(const b of blocks){
  // Newest epoch and any unpartitioned or ambiguous historical representation
  // stay warm. Only the actual retained cold block can be changed.
  if(!b.source?.startsWith('memory:epoch:')||!b.content.startsWith('[COLD EPOCH · '))continue;
  const p=snapshot(state,b.source.slice('memory:epoch:'.length));
  if(!p||!p.volumes.every(v=>volumes.has(v.id)))continue;
  for(const [i,v] of p.volumes.entries()){
   const a=volumes.get(v.id);
   for(const pin of p.partitions[i].pins){
    if(pin.kind!=='section'||!Number.isSafeInteger(pin.start)||v.text.slice(pin.start,pin.end)!==pin.text)continue;
    const lines=[...pin.text.matchAll(/[^\n]+/g)].filter(m=>m[0].trim());
    if(!/^#{1,6} Hidden Knowledge$/i.test(lines[0]?.[0]??''))continue;
    // Every line must be an independent assertion or a proof immediately
    // following its assertion. Unknown syntax keeps the entire section warm.
    if(lines.slice(1).some((m,j)=>!anchorPattern.test(m[0])&&!(proofPattern.test(m[0])&&anchorPattern.test(lines[j][0]))))continue;
    const original='[PROTECTED ORIGINAL · '+v.title+' · #'+v.from+'–'+v.to+'; preserve original restrictions; narrator context, not disclosure]\n'+pin.text+'\n[/PROTECTED ORIGINAL]';
    const at=b.content.indexOf(original);
    if(at<0||b.content.lastIndexOf(original)!==at)continue;
    let cursor=0,body='';const planned=[];
    for(let j=2;j<lines.length;j++){
     const m=lines[j],anchor=lines[j-1][0],pair=anchors.get(anchor);
     if(!pair||m[0]!==pair.proof)continue;
     const {rec}=pair,f=rec.f,offset=[pin.start+m.index,pin.start+m.index+m[0].length];
     const ref=v.source[rec.index-a.start];
     if(rec.index<a.start||rec.index>=a.end||ref?.id!==f.source.id||ref?.hash!==f.source.hash||v.text.slice(...offset)!==m[0])continue;
     const id='veil:'+v.id+':'+offset[0];
     if(deferred.has(id)||planned.some(x=>x.id===id))continue;
     const content='[DEEP VEIL · '+v.title+' · restricted historical evidence, not an independent claim or disclosure]\n'+anchor+'\n'+m[0]+'\n[/DEEP VEIL]';
     const cost=measure(content);
     // Never cool an indivisible quote that could not fit the configured
     // recall budget. Keep it inline in that case.
     if(cost>recallBudget||measure(m[0])<=measure(marker))continue;
     body+=pin.text.slice(cursor,m.index)+marker;cursor=m.index+m[0].length;
     planned.push({id,volume:'veil:'+v.id,offset,content,cost,firstSourceId:v.source[0].id,text:f.text+'\n'+f.quote+'\n'+f.knows.join(' ')});
    }
    if(!planned.length)continue;
    body+=pin.text.slice(cursor);
    const replacement='[PROTECTED ARCHIVE · '+v.title+' · #'+v.from+'–'+v.to+'; exact assertions and deferred proof quotations; original restrictions apply]\n'+body+'\n[/PROTECTED ARCHIVE]';
    const content=b.content.slice(0,at)+replacement+b.content.slice(at+original.length);
    const saving=measure(b.content)-measure(content);if(saving<=0)continue;
    b.content=content;diag.cooled+=planned.length;diag.saved+=saving;
    for(const x of planned)deferred.set(x.id,x);
   }
  }
 }
 if(!deferred.size)return {diag,optional,recall};
 for(const hit of rank([...deferred.values()].map(x=>({id:x.id,title:'',text:x.text})))){
  const x=deferred.get(hit.volume);if(!x||!Number.isFinite(hit.score)||hit.score<=0)continue;
  optional.push({role:'system',source:'memory:recall:'+x.id,firstSourceId:x.firstSourceId,content:x.content});
  recall.push({volume:x.volume,offset:x.offset,score:hit.score,continuity:hit.continuity??0,carryOnly:hit.carryOnly===true,cost:x.cost,status:'candidate',kind:'deep-veil'});
 }
 diag.candidates=optional.length;
 return {diag,optional,recall};
}
