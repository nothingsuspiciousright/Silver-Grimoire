// Source-bound Psyche deltas. These records are narrator declarations, not
// reviewed Genesis/Anima facts, and never establish an NPC's knowledge.
import {createHash} from 'node:crypto';
import {readPsycheAnnotations,PSYCHE_SCHEMA} from './psyche-recap.js';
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
 for(const ref of source){
  const row=await read(ref);
  if(!row||typeof row.mes!=='string'||row.is_system||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true)throw Error('Psyche source unavailable');
  const p=psycheSource(row,ref,recapEnvelope);
  records.push(...p.records);warnings.push(...p.warnings);
 }
 return records.length||warnings.length?{schema:warnings.some(w=>w.code==='psyche-owner-conflict')?PSYCHE_SCHEMA:records.some(r=>r.variant)?7:records.some(r=>r.recovered)?6:5,records,warnings}:null;
}
// Revalidate against the active rows, not merely against a stored text field.
// A changed swipe/edited row never contributes. Old volumes are not rebuilt.
export function verifiedVolumePsyche(accepted,rows,recapEnvelope){
 const records=[],warnings=[],invalidVolumes=[],seen=new Set();
 for(const {v,start,end} of accepted){
  if(v.psyche===undefined)continue;
  const p=v.psyche;
  if(![1,2,3,4,5,6,7,PSYCHE_SCHEMA].includes(p?.schema)||!Array.isArray(p.records)||!Array.isArray(p.warnings)){invalidVolumes.push(v.id);continue}
  const expected=[],expectedWarnings=[];
  try{
   for(let at=start;at<end;at++){
    const r=rows[at],ref=v.source[at-start];
    if(!same(r?._memoryRef,ref))throw Error('Changed source');
    const x=psycheSource(r,ref,recapEnvelope,{legacy:p.schema===1,schema:p.schema});
    expected.push(...x.records.map(a=>({record:a,message:at+1})));expectedWarnings.push(...x.warnings);
   }
   if(JSON.stringify(expected.map(x=>x.record))!==JSON.stringify(p.records)||JSON.stringify(expectedWarnings)!==JSON.stringify(p.warnings)||expected.some(x=>seen.has(x.record.id)))throw Error('Invalid stored Psyche records');
   for(const x of expected){seen.add(x.record.id);records.push({...x.record,readerVisibility:x.record.readerVisibility??'unspecified',visibilityBasis:x.record.visibilityBasis??'unspecified',message:x.message,volume:v.id})}
   warnings.push(...expectedWarnings.map(w=>({...w,volume:v.id})));
  }catch{invalidVolumes.push(v.id)}
 }
 return {records,warnings,invalidVolumes};
}
