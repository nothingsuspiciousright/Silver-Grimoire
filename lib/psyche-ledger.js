// Source-bound Psyche deltas. These records are narrator declarations, not
// reviewed Genesis/Anima facts, and never establish an NPC's knowledge.
import {createHash} from 'node:crypto';
import {readPsycheAnnotations,PSYCHE_SCHEMA} from './psyche-recap.js';
import {reviewObservations} from './chronicle-observations.js';
const CURATED_SCHEMA=9;
const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.hash===b.hash;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export function psycheSource(row,ref,recapEnvelope,{legacy=false,schema=PSYCHE_SCHEMA}={}){
 if(!ref?.id||!ref?.hash||row?._memoryRef&&!same(ref,row._memoryRef))throw Error('Psyche source changed');
 const parsed=readPsycheAnnotations(row,recapEnvelope(row?.mes),{legacy,schema});
 const source={id:ref.id,hash:ref.hash};
 return {records:parsed.records.map(a=>({...a,id:'psyche:'+hash([source,a.line,a.quote]),source,scope:'unknown',status:'attributed',confirmedKnows:[]})),warnings:parsed.warnings.map(w=>({...w,source}))};
}
// The volume's verified source references are the only authority. No
// provider-supplied identifiers, permission promotions or model calls.
export async function collectVolumePsyche(source,read,recapEnvelope){
 const records=[],warnings=[];
 let previous,curated=false;
 for(const ref of source){
  const row=await read(ref);
  if(!row||typeof row.mes!=='string'||row.is_system||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true)throw Error('Psyche source unavailable');
  const p=psycheSource(row,ref,recapEnvelope);
  const checked=reviewObservations(row,previous,p.records);
  previous=row;
  if(checked.excluded.length)curated=true;
  records.push(...checked.records);warnings.push(...p.warnings);
 }
 return records.length||warnings.length?{schema:curated?CURATED_SCHEMA:warnings.some(w=>w.code==='psyche-owner-conflict')?PSYCHE_SCHEMA:records.some(r=>r.variant)?7:records.some(r=>r.recovered)?6:5,records,warnings}:null;
}
// Revalidate against the active rows, not merely against a stored text field.
// A changed swipe/edited row never contributes. Old volumes are not rebuilt.
export function verifiedVolumePsyche(accepted,rows,recapEnvelope){
 const records=[],warnings=[],invalidVolumes=[],seen=new Set(),spoken=[];
 for(const {v,start,end} of accepted){
  if(v.psyche===undefined)continue;
  const p=v.psyche;
  if(![1,2,3,4,5,6,7,PSYCHE_SCHEMA,CURATED_SCHEMA].includes(p?.schema)||!Array.isArray(p.records)||!Array.isArray(p.warnings)){invalidVolumes.push(v.id);continue}
  const expected=[],expectedWarnings=[],dialogue=[];
  try{
   for(let at=start;at<end;at++){
    const r=rows[at],ref=v.source[at-start];
    if(!same(r?._memoryRef,ref))throw Error('Changed source');
    const x=psycheSource(r,ref,recapEnvelope,{legacy:p.schema===1,schema:p.schema});
    const checked=reviewObservations(r,at>start?rows[at-1]:null,x.records);
    // Authenticate the complete original ledger before projecting any part.
    const stored=p.schema===CURATED_SCHEMA?checked.records:x.records;
    expected.push(...stored.map(a=>({record:a,message:at+1,active:checked.records.includes(a)})));
    expectedWarnings.push(...x.warnings);
    for(const note of checked.spoken)dialogue.push({message:at+1,quote:note.quote});
   }
   if(JSON.stringify(expected.map(x=>x.record))!==JSON.stringify(p.records)||JSON.stringify(expectedWarnings)!==JSON.stringify(p.warnings)||expected.some(x=>seen.has(x.record.id)))throw Error('Invalid stored Psyche records');
   for(const x of expected){seen.add(x.record.id);if(x.active)records.push({...x.record,readerVisibility:x.record.readerVisibility??'unspecified',visibilityBasis:x.record.visibilityBasis??'unspecified',message:x.message,volume:v.id})}
   spoken.push(...dialogue);
   warnings.push(...expectedWarnings.map(w=>({...w,volume:v.id})));
  }catch{invalidVolumes.push(v.id)}
 }
 return {records,warnings,invalidVolumes,...(spoken.length?{spoken}:{})};
}
