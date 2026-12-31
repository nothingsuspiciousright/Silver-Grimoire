import {selectedEvidenceRow} from './source-selection.js';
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
// Bounded source-keyed cache, shared between read-only projection and ordinary
// persistence. Only immutable checksum-addressed ranges are cached. Synthetic
// refs and incomplete/failed reads never enter the cache.
const BACKFILL_VERSION=1;
const cached=new Map(),CACHE_CAP=128,CACHE_BYTES=8*1024*1024;
let cacheBytes=0;
const usable=row=>row&&typeof row.mes==='string'&&!row.is_system&&row.extra?.excludeFromContext!==true&&row.extra?.exclude_from_context!==true&&selectedEvidenceRow(row);
const verifiedSchema=schema=>[1,2,3,4,5,6,7,PSYCHE_SCHEMA,CURATED_SCHEMA].includes(schema);
function cacheKey(source,schema){return source.every(r=>typeof r.id==='string'&&/^[a-f0-9]{64}$/.test(r.hash))?hash([BACKFILL_VERSION,PSYCHE_SCHEMA,schema,source.map(({id,hash})=>[id,hash])]):null}
function cacheGet(key){const record=key&&cached.get(key);if(!record)return null;cached.delete(key);cached.set(key,record);return record.value}
function cachePut(key,value){
 if(!key)return value;
 const bytes=Buffer.byteLength(JSON.stringify(value));if(bytes>CACHE_BYTES/2)return value;
 if(cached.has(key)){cacheBytes-=cached.get(key).bytes;cached.delete(key)}
 cached.set(key,{value,bytes});cacheBytes+=bytes;
 while(cached.size>CACHE_CAP||cacheBytes>CACHE_BYTES){const k=cached.keys().next().value;cacheBytes-=cached.get(k).bytes;cached.delete(k)}
 return value;
}
function scanRange(source,rows,recapEnvelope,schema){
 const expected=[],warnings=[],spoken=[];
 for(let at=0;at<source.length;at++){
  const r=rows[at],ref=source[at];if(!usable(r)||!same(r._memoryRef,ref))throw Error('Changed or unavailable source');
  const x=psycheSource(r,ref,recapEnvelope,{legacy:schema===1,schema:schema===CURATED_SCHEMA?PSYCHE_SCHEMA:schema});
  const checked=reviewObservations(r,at>0?rows[at-1]:null,x.records);
  const stored=schema===CURATED_SCHEMA?checked.records:x.records;
  expected.push(...stored.map(a=>({record:a,offset:at,active:checked.records.includes(a)})));
  warnings.push(...x.warnings);
  for(const note of checked.spoken)spoken.push({offset:at,quote:note.quote});
 }
 return {expected,warnings,spoken};
}
// An isolated projection can revisit hundreds of volumes while adjusting
// the token budget. Retain a bounded set of scans for that exact selected
// history; the small global LRU can otherwise evict the preceding pass.
// This does not memoize ledger acceptance or grant permissions.
export function createPsycheScanSession(boundRows,boundRecapEnvelope){
 const scans=new Map(),limit=512,maxBytes=4*1024*1024;let bytes=0;
 return {rows:boundRows,recapEnvelope:boundRecapEnvelope,get:key=>scans.get(key),remember(key,scan){
  if(scans.has(key)||scans.size>=limit)return;
  const size=Buffer.byteLength(JSON.stringify(scan));if(bytes+size>maxBytes)return;
  scans.set(key,scan);bytes+=size;
 }};
}
function cachedScan(source,rows,recapEnvelope,schema,local=null){
 // Recheck the accepted range even on a request-local hit. Nothing from a
 // removed message, changed hash or contradictory swipe can be delivered.
 if(rows.length!==source.length||rows.some((r,i)=>!usable(r)||!same(r._memoryRef,source[i])))throw Error('Changed or unavailable source');
 const key=cacheKey(source,schema);
 const localKey=local?JSON.stringify([local.start,local.end,schema,key??hash(source.map(({id,hash})=>[id,hash]))]):null;
 const hit=localKey&&local.session.get(localKey);if(hit)return hit;
 const scan=cacheGet(key)??cachePut(key,scanRange(source,rows,recapEnvelope,schema));
 if(localKey)local.session.remember(localKey,scan);
 return scan;
}
function sourceLedger(scan){return {schema:CURATED_SCHEMA,records:scan.expected.map(x=>x.record),warnings:scan.warnings}}
function matchesLedger(p,scan){return JSON.stringify(scan.expected.map(x=>x.record))===JSON.stringify(p.records)&&JSON.stringify(scan.warnings)===JSON.stringify(p.warnings)}
function decideLedger(v,scan){
 const p=v.psyche;
 if(p!==undefined){
  // Preserve legacy-schema visibility, and refuse a forged/corrupt ledger.
  // A legacy parser version is authenticated exactly as originally written.
  if(!verifiedSchema(p?.schema)||!Array.isArray(p.records)||!Array.isArray(p.warnings))throw Error('Invalid stored Psyche records');
  const old=scan(p.schema);
  if(!matchesLedger(p,old))throw Error('Invalid stored Psyche records');
  if(p.schema===1)return {project:old,ledger:p,recovered:false};
  const current=scan(CURATED_SCHEMA);
  if(matchesLedger(p,current))return {project:old,ledger:p,recovered:false};
  return {project:current,ledger:sourceLedger(current),recovered:true};
 }
 const current=scan(CURATED_SCHEMA);
 return {project:current,ledger:current.expected.length||current.warnings.length?sourceLedger(current):undefined,recovered:!!(current.expected.length||current.warnings.length)};
}
// Revalidate legacy and missing metadata against the exact accepted range.
// Recover only from the source, never from compressed volume prose or a new model call.
export function verifiedVolumePsyche(accepted,rows,recapEnvelope,{scanSession=null}={}){
 const records=[],warnings=[],invalidVolumes=[],recoveredVolumes=[],seen=new Set(),spoken=[];
 for(const {v,start,end} of accepted){
  try{
   if(!Array.isArray(v.source)||end-start!==v.source.length)throw Error('Missing source range');
   const local=rows.slice(start,end);
   const session=scanSession&&scanSession.rows===rows&&scanSession.recapEnvelope===recapEnvelope?{session:scanSession,start,end}:null;
   const {project,recovered}=decideLedger(v,schema=>cachedScan(v.source,local,recapEnvelope,schema,session));
   if(project.expected.some(x=>seen.has(x.record.id)))throw Error('Duplicate source');
   for(const x of project.expected){seen.add(x.record.id);if(x.active)records.push({...structuredClone(x.record),readerVisibility:x.record.readerVisibility??'unspecified',visibilityBasis:x.record.visibilityBasis??'unspecified',message:start+x.offset+1,volume:v.id})}
   spoken.push(...project.spoken.map(x=>({message:start+x.offset+1,quote:x.quote})));
   warnings.push(...project.warnings.map(w=>({...structuredClone(w),volume:v.id})));
   if(recovered)recoveredVolumes.push(v.id);
  }catch{invalidVolumes.push(v.id)}
 }
 return {records,warnings,invalidVolumes,...(spoken.length?{spoken}:{}),...(recoveredVolumes.length?{recoveredVolumes}:{})};
}

// Called from normal memory reads (returned view only) and existing revision
// commits. An unchanged source is scanned once per parser version; empty
// volumes are also marked, avoiding repeated reads after a restart. No extra
// revision, provider request, volume rewrite or changed swipe adoption.
export async function repairArchivePsyche(state,refs,read,recapEnvelope){
 if(!state||state.mode!=='chronicle'||!state.volumes?.length)return state;
 const positions=new Map(),duplicates=new Set();
 for(const [i,r] of refs.entries()){if(positions.has(r.id))duplicates.add(r.id);else positions.set(r.id,i)}
 const claimed=new Set(),volumeIds=new Set(),volumes=[];
 for(const v of state.volumes){
  const source=v.source,start=positions.get(source?.[0]?.id),valid=typeof v.id==='string'&&!volumeIds.has(v.id)&&Array.isArray(source)&&source.length&&Number.isInteger(start)&&start+source.length<=refs.length-Math.max(1,state.recent??1)&&source.every((r,i)=>!claimed.has(r.id)&&!duplicates.has(r.id)&&same(r,refs[start+i]));
  volumeIds.add(v.id);
  if(!valid){volumes.push(v);continue}
  for(const r of source)claimed.add(r.id);
  // Existing markers never make a stored Psyche record authoritative; ordinary
  // projection always authenticates them. The marker only prevents disk scans
  // for persistence when this exact source/schema has already been checked.
  const signature=hash([BACKFILL_VERSION,PSYCHE_SCHEMA,source.map(({id,hash})=>[id,hash])]);
  if(v.psycheBackfill===signature){volumes.push(v);continue}
  try{
   let local=null;
   const schemas=v.psyche===undefined?[CURATED_SCHEMA]:v.psyche.schema===1?[1]:[v.psyche.schema,CURATED_SCHEMA];
   if(schemas.some(schema=>!verifiedSchema(schema)))throw Error('Invalid stored Psyche schema');
   const values=new Map(schemas.map(schema=>[schema,cacheGet(cacheKey(source,schema))]));
   if([...values.values()].some(x=>!x)){
    local=[];
    for(let i=0;i<source.length;i++){
     const row=await read(refs[start+i]);
     if(row?._memoryRef&&!same(row._memoryRef,source[i]))throw Error('Changed source');
     local.push({...row,_memoryRef:{id:source[i].id,hash:source[i].hash}});
    }
    for(const [schema,scan] of values)if(!scan)values.set(schema,cachedScan(source,local,recapEnvelope,schema));
   }
   const {ledger}=decideLedger(v,schema=>values.get(schema));
   const next={...v,psycheBackfill:signature};if(ledger!==undefined)next.psyche=structuredClone(ledger);
   volumes.push(next);
  }catch{volumes.push(v)}
 }
 return {...state,volumes,questions:structuredClone(state.questions??[])};
}
