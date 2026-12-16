// Starlight adapter: original Anima journal + native revision-bound Evidence records.
import {replayAnima,animaPrompt} from './anima.mjs';
import {createAnimaReplayCache} from './replay-cache.mjs';
import {chapterHints,verifyEvidence} from './aeterna.mjs';
import {fingerprint,recap,normalize} from './core.mjs';
import {evidenceRowMap,verifyEvidenceBundle} from '../evidence-sources.js';
import {collectLivingAwareness} from '../chronos.js';
const eligible=r=>r&&!r.is_system&&!r.is_hidden&&r.extra?.type!=='narrator'&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true;
const same=(a,b)=>a&&b&&a.id===b.id&&a.hash===b.hash;
const categories={obligation:'OBLIGATION',relationship:'RELATIONSHIP',object:'OWNERSHIP',secret:'HIDDEN',event:'STORYLINE',condition:'CONSEQUENCE',location:'STORYLINE',identity:'MILESTONE',other:'STORYLINE'};
export function worldPulseEnabled(memory){return memory?.memoryPaused!==true&&memory?.mode==='chronicle'&&memory?.evidenceConfig?.anima!==false&&memory?.worldPulseEnabled!==false;}
export function projectWorldPulse(rows,memory,{generationType='normal',measure=null,storage=null}={}){
 // Keep positions, including excluded rows, so legacy ACK numbers stay stable.
 const chat=rows.map(r=>eligible(r)?r:{...r,is_system:true,mes:''});
 const cache=createAnimaReplayCache(storage);
 const state=replayAnima(chat,{cache});
 const index=new Map(),duplicates=new Set();
 rows.forEach((r,i)=>{const id=r._memoryRef?.id;if(!id)return;if(index.has(id))duplicates.add(id);else index.set(id,i)});
 const byVolume=new Map(),proofMap=evidenceRowMap(rows);
 const awareness=memory.stableConfig?.enabled===true&&memory.stableConfig?.living===true?collectLivingAwareness(memory.facts??[],rows,state,proofMap):null;
 for(const f of memory.facts??[]){
  if(!f.volumeId||!['anima','genesis'].includes(f.kind)||f.scope!=='current'||typeof f.text!=='string'||f.text.length>400||typeof f.quote!=='string')continue;
  const at=index.get(f.source?.id);if(at===undefined||duplicates.has(f.source.id)||!eligible(chat[at])||!same(rows[at]._memoryRef,f.source))continue;
  const proof=verifyEvidenceBundle(f,proofMap);if(!proof||proof.some(p=>!eligible(rows[p.number-1])))continue;
  const quote=normalize(f.quote);if(!verifyEvidence(chat,[{ref:at,quote}]))continue;
  // Hints are advisory, never reviewed facts or proof of knowledge permissions.
  const entry={kind:f.hidden?'HIDDEN':categories[f.category]??'STORYLINE',fact:f.text,refs:[at],scope:f.hidden?'HIDDEN':'UNSPECIFIED',holders:f.hidden?(f.knows??[]):[],state:f.lifecycle==='fulfilled'?'fulfilled':f.lifecycle==='cancelled'?'cancelled':f.kind==='anima'?'open':'unknown'};
  if(!byVolume.has(f.volumeId))byVolume.set(f.volumeId,[]);
  byVolume.get(f.volumeId).push(entry);
 }
 const volumes=[];
 for(const v of memory.volumes??[]){
  if(!v.approvedAt||!v.source?.length||!byVolume.has(v.id))continue;
  const start=index.get(v.source[0].id),end=start+v.source.length-1;
  if(!Number.isInteger(start)||v.source.some((ref,i)=>duplicates.has(ref.id)||!same(rows[start+i]?._memoryRef,ref)))continue;
  const records=[];let valid=true;
  for(let i=start;i<=end;i++){const m=chat[i];if(m.is_user||m.is_system)continue;const body=recap(m.mes)?.body;if(!body){valid=false;break}records.push({i,body})}
  if(valid&&records.length)volumes.push({start,end,active:true,signatures:chat.slice(start,end+1).map(fingerprint),records,ledger:byVolume.get(v.id)});
 }
 const hints=chapterHints(volumes,chat,memory.recent??14,state);
 const extra='World Pulse journal rows are provisional narrator annotations, not independently audited facts. Exact later story evidence takes precedence over earlier annotations and reviewed historical records. Never infer disclosure from an annotation or review hint; require explicit story evidence for changed knowledge. Do not add technical blocks to a continuation of a message that already contains a complete recap.';
 const normalBase=animaPrompt(state)+'\n'+extra;
 let base=normalBase,compactActive=false,compactHistory=false;
 // Use the actual compiler's measure; no model calls, no state mutation.
 if(memory.stableConfig?.living===true&&typeof measure==='function'&&state.active.length>=4){
  const packed=animaPrompt(state,{compactActive:true})+'\n'+extra;
  if(measure(packed)<measure(normalBase)){base=packed;compactActive=true}
 }
 const beforeHistory=base;
 if(memory.stableConfig?.living===true&&typeof measure==='function'&&state.protectedHistory.length>=4){
  const packed=animaPrompt(state,{compactActive,compactHistory:true})+'\n'+extra;
  if(measure(packed)<measure(base)){base=packed;compactHistory=true}
 }
 const full=animaPrompt(state,{hints:hints.rows,compactActive,compactHistory})+'\n'+extra;
 const metabolism=typeof measure==='function'?{format:compactActive?'columnar':'objects',originalTokens:measure(normalBase),tokens:measure(base),saved:Math.max(0,measure(normalBase)-measure(base)),activeRetained:state.active.length,protectedHistoryRetained:state.protectedHistory.length}:null;
 const veil=typeof measure==='function'?{historyFormat:compactHistory?'columnar':'objects',saved:Math.max(0,measure(beforeHistory)-measure(base)),historicalRetained:state.protectedHistory.length}:null;
 return {base,full,...(awareness?{awareness}:{}),diagnostics:{metabolism,veil,...(awareness?{chronos:{observations:awareness.events.length,subjects:awareness.histories.length,rejected:awareness.rejected,deferred:awareness.deferred,provisional:true}}:{}),incremental:cache?.stats??{status:'disabled',reusedRows:0,replayedRows:chat.length},active:state.active.length,archived:state.archived.length,operations:state.applied,errors:state.errors.length,rejectedAcks:state.rejectedAcks.length,eligibleHints:hints.eligible,hints:hints.rows.length,branch:state.branch,day:state.day,time:state.time}};
}
