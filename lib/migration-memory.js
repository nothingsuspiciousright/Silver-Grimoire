import {selectedEvidenceRow} from './source-selection.js';
import {memoryAction,memoryState} from './memory-core.js';
import {prepareLegacyEvidence} from './migration-evidence.js';
// Compatibility with the original Chronicle main-branch source fingerprint.
export function legacyFingerprint(m){
 const s=JSON.stringify([!!m.is_user,!!m.is_system,m.name??'',m.swipe_id??null,m.mes??'',m.extra?.media??null,m.extra?.file??null]);let a=2166136261,b=5381;
 for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c}return s.length+':'+(a>>>0)+':'+(b>>>0);
}
const normalize=s=>String(s??'').replace(/\u2800/g,' ').replace(/\s+/gu,' ').trim();
function recap(s){const m=[...String(s??'').matchAll(/<en\s*>\s*<details\b[^>]*>\s*<summary\s*>\s*recap\s*<\/summary\s*>([\s\S]*?)<\/details\s*>\s*<\/en\s*>/gi)];return m.length===1&&normalize(m[0][1])&&!/<\/?(?:en|details|summary)\b/i.test(m[0][1])?normalize(m[0][1]):null}
export function legacyVolumeRange(v,rows,recent=14){
 if(!v||v.active!==true||typeof v.text!=='string'||!v.text.trim()||!Number.isInteger(v.start)||!Number.isInteger(v.end)||v.start<0||v.end<v.start||v.end>=rows.length-Math.max(5,recent)||v.end-v.start>=2000||!Array.isArray(v.signatures)||v.signatures.length!==v.end-v.start+1||!Array.isArray(v.records)||!v.records.length)return null;
 const records=[];
 for(let i=v.start;i<=v.end;i++){const r=rows[i];if(!r||r.is_system||r.extra?.excludeFromContext===true||r.extra?.exclude_from_context===true||r.extra?.file||r.extra?.media?.length||r.extra?.tool_invocations?.length||legacyFingerprint(r)!==v.signatures[i-v.start])return null;if(!r.is_user&&!r.is_system){if(!selectedEvidenceRow(r))return null;const body=recap(r.mes);if(!body)return null;records.push({i,body})}}
 if(JSON.stringify(records)!==JSON.stringify(v.records))return null;
 return {from:v.start+1,to:v.end+1};
}
export async function importLegacyMemory(narrative,story,payload,report,signal){
 if(payload?.format!=='sola-chronicle-memory-v1'||!Array.isArray(payload.volumes))throw Error('Unsupported legacy memory format');
 const rows=[];for await(const r of narrative.contextRows(story.id)){signal?.throwIfAborted();rows.push(r)}
 let current=story,imported=0,skipped=0,epochsImported=0,epochsSkipped=0,psycheAnnotations=0,psycheWarnings=0;const map=new Map(),assigned=new Set(),volumeIssues=[],epochIssues=[];
 const volumeIssue=(v,reason)=>{skipped++;volumeIssues.push({from:Number.isInteger(v?.start)?v.start+1:null,to:Number.isInteger(v?.end)?v.end+1:null,reason})};
 const epochIssue=(index,reason)=>{epochsSkipped++;epochIssues.push({index:index+1,reason})};
 const action=async a=>{await narrative.mutate(story.id,{revision:current.revision,op:'memory',action:a});current=await narrative.snapshot(story.id)};
 const oldVolumes=payload.volumes;
 
 for(const v of oldVolumes){
  signal?.throwIfAborted();const range=legacyVolumeRange(v,rows);
  if(!range){volumeIssue(v,'Inactive, protected, excluded, ambiguous or changed source range');continue}
  if([...map.values()].some(x=>x.end>=v.start&&x.start<=v.end)){volumeIssue(v,'Overlapping verified volume');continue}
  try{
   await action({type:'volume-draft',...range,title:'Imported Chronicle #'+v.start+'–'+v.end});
   const d=(await narrative.memory(story.id)).memory.draft;
   await action({type:'draft-edit',id:d.id,text:v.text});
   await action({type:'volume-apply',id:d.id});
   const state=(await narrative.memory(story.id)).memory;
   const volume=state.volumes.at(-1);
   psycheAnnotations+=volume.psyche?.records?.length??0;psycheWarnings+=volume.psyche?.warnings?.length??0;
   map.set(v.start,{id:volume.id,start:v.start,end:v.end});imported++;
  }catch(e){const d=(await narrative.memory(story.id)).memory.draft;if(d)await action({type:'volume-discard',id:d.id});volumeIssue(v,'Native range or volume text rejected')}
 }
 const epochs=Array.isArray(payload.epochs)?payload.epochs:[];
 for(const [index,e] of epochs.entries()){
  signal?.throwIfAborted();if(!e||!Array.isArray(e.children)||!e.children.length){epochIssue(index,'Missing volume references');continue}
  const children=e.children.map(c=>{const x=map.get(c?.start);return x&&x.end===c?.end?x:null});
  const ids=children.map(c=>c?.id);
  if(!ids.every(Boolean)||new Set(ids).size!==ids.length||ids.some(id=>assigned.has(id))||children.some((c,i)=>i>0&&children[i-1].end>=c.start)){epochIssue(index,'Missing, duplicate, reordered or multiply assigned volume');continue}
  try{await action({type:'epoch',title:typeof e.title==='string'&&e.title.trim()?e.title.slice(0,200):'Imported epoch',volumes:ids});for(const id of ids)assigned.add(id);epochsImported++}catch{epochIssue(index,'Native epoch rejected')}
 }
 
 const evidence=prepareLegacyEvidence(payload,rows,{verifiedVolumes:map,fingerprint:legacyFingerprint,signal});
 await action({type:'evidence-config',genesis:false,anima:false});
 let added=0,rejected=0;
 for(const item of evidence.items){
  signal?.throwIfAborted();
  try{
   const from=Math.min(item.message,...(item.support??[]).map(x=>x.message));
   await action({type:'evidence-batch',origin:'manual',from,to:item.message,items:[item]});
   const result=(await narrative.memory(story.id)).memory.evidenceReport?.results?.[0];
   if(result?.status==='candidate')added++;else rejected++;
  }catch{rejected++}
 }
 report.push({kind:'memory',story:story.id,imported,skipped,epochsImported,epochsSkipped,psycheAnnotations,psycheWarnings,volumeIssues,epochIssues,evidenceCandidates:added,evidenceRejected:rejected,evidenceDeferred:evidence.deferred,
  reason:'Chronicle and Evidence off; exact-source candidates require review; unsupported legacy state transitions, alias scopes and metadata retained in raw export'});
}

 // Run the same verified adapter against a private, unpublished state. No native
 // revision is visible until the caller atomically publishes the first story.
export async function restoreLegacyMemoryState({id,refs,read,payload,initial=null,signal}){
 let state=memoryState(initial),revision=0;const report=[];
 const adapter={
  async *contextRows(){for(const ref of refs){signal?.throwIfAborted();yield await read(ref)}},
  async mutate(_id,body){if(body.revision!==revision)throw Error('Migration revision mismatch');signal?.throwIfAborted();state=await memoryAction(state,body.action,refs,read,{legacyImport:true});revision++;return {id,revision}},
  async snapshot(){return {id,revision}},
  async memory(){return {memory:state}}
 };
 await importLegacyMemory(adapter,{id,revision},payload,report,signal);
 // Nothing from an old extension is automatically activated in the prompt.
 state.mode='off';state.summaryEnabled=false;state.stableConfig={...state.stableConfig,enabled:false};
 return {memory:state,report:report.at(-1)??{kind:'memory',reason:'No supported memory records'}};
}
