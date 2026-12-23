// Vendored from nothingsuspiciousright/Recap-Chronicle/anima.mjs, blob 7991a32e17799f81782b83becf3412aeafdb4cea.
// Anima: replay only the selected, completed assistant messages. No mutations of chat.
import {recap} from './core.mjs';
import {validCheckpoint,verifyEvidence,isDate,isStoryDate,isClock,validDue,dueState} from './aeterna.mjs';
const MARK='SC_WORLD_DELTA';
const comment=()=>/<!--SC_WORLD_DELTA\s+([\s\S]*?)-->/g;
const idOk=s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{1,63}$/.test(s);
const textOk=(s,n=400)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[<>\r\n\u0000-\u001f]/.test(s)&&!s.includes('--')&&!s.includes('{{');
const categories=new Set(['task','state','day','thread','knowledge','relationship','item','health','location','trait','preference','belief','identity']);
const scopeKinds=new Set(['HIDDEN','KNOWN','UNSPECIFIED']);
const parseCache=new WeakMap();
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const namesOk=a=>Array.isArray(a)&&a.length<=24&&a.every(n=>textOk(n,100));
function extract(m){
 if(!m||m.is_user||m.is_system||typeof m.mes!=='string')return null;
 const raw=m.mes, sid=m.swipe_id??0;
 if(m.worldPulseSwipeMismatch===true||Array.isArray(m.swipes)&&m.swipes[sid]!==raw)return {error:'selected swipe mismatch'};
 const cached=parseCache.get(m);if(cached?.raw===raw)return cached.result;
 let result=null;
 if(raw.includes('<!--'+MARK)){
  const blocks=[...raw.matchAll(comment())],r=recap(raw),ru=[...raw.matchAll(/<\/ru\s*>/gi)];
  if(blocks.length!==1||!r||!ru.length||blocks[0].index<ru.at(-1).index+ru.at(-1)[0].length||blocks[0].index+blocks[0][0].length>r.index||raw.slice(blocks[0].index+blocks[0][0].length,r.index).trim()||!/^\s*(?:---\s*)?$/.test(raw.slice(r.index+r.full.length))||blocks[0][1].length>12000)result={error:'invalid delta placement or incomplete response'};
  else try{const ops=JSON.parse(blocks[0][1]);if(!Array.isArray(ops)||ops.length<1||ops.length>16)throw Error();result={ops};}catch{result={error:'invalid delta JSON'};}
 }
 parseCache.set(m,{raw,result});return result;
}
// Source-local audit locators, not a replay verdict. A separate semantic
// review must confirm the original scene before these become reviewed facts.
export function awarenessAuditLocators(row){
 if(!row||row.is_hidden||row.extra?.type==='narrator'||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true)return [];
 const d=extract(row);
 if(!d?.ops||d.ops.some(o=>o?.op==='BRANCH'))return [];
 return d.ops.filter(o=>o?.op==='AWARENESS').slice(0,4).map(({version,subject,state,basis,quote})=>({version,subject,state,basis,quote}));
}
// Remove only the dedicated comment and its own line, never surrounding markup.
// For streaming display, the optional ST regex additionally hides an unfinished terminal comment.
export function stripDelta(s){return typeof s==='string'?s.replace(/\r?\n[\t ]*<!--SC_WORLD_DELTA\s+[\s\S]*?-->[\t ]*(?=\r?\n)/g,'').replace(comment(),'').replace(/(?:\r?\n[\t ]*)?<!--SC_WORLD_DELTA\b(?:(?!-->)[\s\S])*$/g,''):s;}
export function cleanCore(core){return core.map(m=>{if(!m||m.is_user||m.is_system||typeof m.mes!=='string')return m;const mes=stripDelta(m.mes);return mes===m.mes?m:{...m,mes};});}
export function cleanOutgoing(messages){return messages.map(m=>{if(m?.role!=='assistant')return m;if(typeof m.content==='string'){const content=stripDelta(m.content);return content===m.content?m:{...m,content};}if(Array.isArray(m.content))return {...m,content:m.content.map(p=>p?.type==='text'?{...p,text:stripDelta(p.text)}:p)};return m;});}
function initial(){return {branch:'main',branches:new Map([['main',{day:'',time:'',rows:new Map(),reviews:new Map()}]]),history:[],errors:[],applied:0};}
function apply(s,o,source){
 if(!object(o)||typeof o.op!=='string')throw Error('invalid operation');
 const op=o.op;let b=s.branches.get(s.branch);
 if(op==='BRANCH'){
  if(!idOk(o.id)||o.id===s.branch)throw Error('invalid or unchanged branch');
  // Do not copy assumptions to a new branch. Returning to known branch restores its own state.
  if(!s.branches.has(o.id))s.branches.set(o.id,{day:'',time:'',rows:new Map(),reviews:new Map()});
  s.branch=o.id;return;
 }
 if(op==='DAY'){
  const date=own(o,'date')?o.date:o.day;
  if(own(o,'date')&&(!isStoryDate(date)||own(o,'day')&&o.day!==date))throw Error('invalid date or conflicting date/day fields');
  if(!textOk(date,80)||isDate(b.day)&&isDate(date)&&date<b.day)throw Error('invalid or backwards day');
  if(date===b.day)return; // idempotent: do not reset clock or retire records on the same date
  // DAY is an explicitly narrated forward day transition; never infer it from elapsed real time.
  for(const [id,r] of b.rows){if(b.day&&(r.kind==='day'||['done','cancelled'].includes(r.status)))b.rows.set(id,{...r,archived:true,archivedAt:source});}
  b.day=date;b.time='';return;
 }
 if(op==='CLOCK'){
  if(!isClock(o.time)||b.time&&o.time<b.time)throw Error('invalid or backwards in-story time');
  b.time=o.time;return;
 }
 if(!idOk(o.id))throw Error('invalid record id');
 if(op==='ACK'){if(!/^hint_\d+_[a-z0-9]+$/.test(o.id)||!Array.isArray(o.evidence)||!o.evidence.length)throw Error('invalid chapter review acknowledgement');b.reviews.set(o.id,structuredClone(o.evidence));return;}
 const prev=b.rows.get(o.id);
 if(op==='ADD'){
  if(prev||own(o,'due')&&!validDue(o.due)||own(o,'subject')&&!textOk(o.subject,100)||own(o,'slot')&&!idOk(o.slot)||!categories.has(o.kind)||!textOk(o.text)||!scopeKinds.has(o.scope)||!namesOk(o.known??[])||(o.scope==='KNOWN'&&!o.known?.length)||(o.scope==='UNSPECIFIED'&&o.known?.length))throw Error('invalid ADD / duplicate id / scope');
  b.rows.set(o.id,{id:o.id,kind:o.kind,text:o.text.trim(),scope:o.scope,known:[...new Set(o.known??[])],status:'active',day:b.day,source,created:source,archived:false,...(o.subject?{subject:o.subject}:{}),...(o.slot?{slot:o.slot}:{}),...(o.due?{due:{date:o.due.date,time:o.due.time||null}}:{})});return;
 }
 if(!prev)throw Error('unknown record id');
 if(own(o,'expectedText')&&o.expectedText!==prev.text)throw Error('stale expected state; review current record');
 if(prev.archived&&op!=='REOPEN')throw Error('record archived; REOPEN explicitly');
 if(op==='SCHEDULE'){
  if(prev.status!=='active'||!validDue(o.due)||own(o,'scope')||own(o,'known'))throw Error('invalid schedule');
  b.rows.set(o.id,{...prev,due:{date:o.due.date,time:o.due.time||null},source});return;
 }
 if(op==='UPDATE'||op==='CORRECT'){
  if(!textOk(o.text)||own(o,'scope')||own(o,'known')||own(o,'kind')||own(o,'due')||prev.status!=='active'&&op!=='CORRECT')throw Error('invalid update or scope change');
  b.rows.set(o.id,{...prev,...(prev.status==='active'?{text:o.text.trim()}:{result:o.text.trim()}),source});return;
 }
 if(op==='DONE'||op==='CANCEL'){
  if(prev.status!=='active'||(own(o,'text')&&!textOk(o.text)))throw Error('not active or invalid result');
  b.rows.set(o.id,{...prev,status:op==='DONE'?'done':'cancelled',result:o.text?.trim()||'',closedDay:b.day,source});return;
 }
 if(op==='REOPEN'){
  if(prev.status==='active'&&!prev.archived)throw Error('already active');
  if(own(o,'text')&&!textOk(o.text))throw Error('invalid reopened state');
  const next={...prev,status:'active',archived:false,day:b.day,source,text:o.text?.trim()||prev.text};delete next.result;delete next.closedDay;delete next.archivedAt;b.rows.set(o.id,next);return;
 }
 if(op==='RESTRICT'){
  if(!namesOk(o.known)||!o.evidence?.length||o.known.some(n=>!prev.known.includes(n))||own(o,'text')||own(o,'scope')&&o.scope!=='HIDDEN')throw Error('scope correction must only narrow holders, with exact evidence');
  b.rows.set(o.id,{...prev,scope:'HIDDEN',known:[...new Set(o.known)],source});return;
 }
 if(op==='REVEAL'){
  if(!namesOk(o.known)||!o.known.length||own(o,'scope')||own(o,'text'))throw Error('invalid explicit disclosure');
  b.rows.set(o.id,{...prev,scope:prev.scope==='UNSPECIFIED'?'KNOWN':prev.scope,known:[...new Set([...prev.known,...o.known])],source});return;
 }
 throw Error('unknown operation');
}
export function replayAnima(chat,{excludeLast=false,checkpoints=[],cache=null}={}){
 let s=initial();s.acceptedCheckpoints=[];s.rejectedAcks=[];s.recoveredBlocks=0;let limit=chat.length;if(excludeLast){for(let i=chat.length-1;i>=0;i--){if(chat[i]?.is_system)continue;if(!chat[i]?.is_user)limit=i;break;}}
 // Reviewed checkpoints can alter prior journal state; never use the
 // plain-journal cache for a replay containing such checkpoints.
 const useCache=cache&&Array.isArray(checkpoints)&&checkpoints.length===0;
 let start=0;
 if(useCache){const saved=cache.load(chat,limit);if(saved){s=saved.state;start=saved.at}}
 const saveAt=useCache?cache.boundary(limit):0;
 const seeds=new Map();for(const cp of Array.isArray(checkpoints)?checkpoints:[]){if(cp?.at>limit&&cp.at<=chat.length&&excludeLast)continue;if(!validCheckpoint(cp,chat,limit)){s.errors.push({source:cp?.at-1,error:'stale or invalid reviewed checkpoint; original journal retained'});continue;}if(!seeds.has(cp.at))seeds.set(cp.at,[]);seeds.get(cp.at).push(cp);}
 function transaction(ops,source,swipe,reviewed=false){
  const trial={...s,branches:new Map([...s.branches].map(([k,b])=>[k,{...b,rows:new Map(b.rows),reviews:new Map(b.reviews)}]))};const events=[];let operationIndex=0;
  const rejected=[];try{for(const [i,raw] of ops.entries()){operationIndex=i;let o=raw;
   // Chronos observations are independent, provisional journal annotations.
   // Never mutate the world-state rows, permissions or review checkpoints.
   // The adapter validates their exact original source and target version.
   if(!reviewed&&o?.op==='AWARENESS'){
    if(events.filter(e=>e.op==='AWARENESS').length<4)events.push({source,swipe,branch:trial.branch,op:'AWARENESS',observation:{version:o.version,subject:o.subject,state:o.state,basis:o.basis,quote:o.quote},reviewed:false});
    continue;
   }
   if(!reviewed&&o?.op==='ACK'){
    // Only normalize an unambiguous decimal reference, never rewrite its quote.
    if(Array.isArray(o.evidence))o={...o,evidence:o.evidence.map(e=>e&&typeof e.ref==='string'&&/^(?:0|[1-9]\d*)$/.test(e.ref)&&Number.isSafeInteger(Number(e.ref))?{...e,ref:Number(e.ref)}:e)};
    try{if(!verifyEvidence(chat,o.evidence,source))throw Error('invalid evidence reference or quote');apply(trial,o,source);events.push({source,swipe,branch:trial.branch,op:'ACK',id:o.id,day:trial.branches.get(trial.branch).day,reviewed:false});}catch(e){rejected.push({source,branch:trial.branch,id:String(o.id??'').slice(0,64),error:e.message});}continue;
   }
   if(o?.evidence!==undefined&&!verifyEvidence(chat,o.evidence,source))throw Error('invalid evidence reference or quote');if(reviewed&&!o?.evidence)throw Error('review evidence required');const beforeBranch=trial.branch,before=trial.branches.get(beforeBranch).rows.get(o?.id);if(!reviewed&&before&&o.evidence&&Math.max(...o.evidence.map(e=>e.ref))<Math.max(...(before.evidence?.length?before.evidence.map(e=>e.ref):[before.source])))throw Error('retroactive evidence predates newer state; review explicitly');apply(trial,o,source);let after=trial.branches.get(trial.branch).rows.get(o?.id);if(after&&after!==before&&!o.evidence&&after.evidence){after={...after};delete after.evidence;trial.branches.get(trial.branch).rows.set(o.id,after);}if(after&&o.evidence){after={...after,evidence:structuredClone(o.evidence)};trial.branches.get(trial.branch).rows.set(o.id,after);}events.push({source,swipe,branch:trial.branch,op:o.op,id:o.id??'',before,after,day:trial.branches.get(trial.branch).day,reviewed});}}
  catch(e){const o=ops[operationIndex];s.errors.push({source,error:`Operation ${operationIndex+1} (${String(o?.op??'?')} ${String(o?.id??'').slice(0,64)}): ${e.message}`});s.rejectedAcks.push(...rejected);return false;}
  s.branch=trial.branch;s.branches=trial.branches;s.history.push(...events);s.applied+=events.length;s.rejectedAcks.push(...rejected);if(rejected.length&&events.some(e=>e.op!=='ACK'))s.recoveredBlocks++;return true;
 }
 for(let i=start;i<=limit;i++){
  if(useCache&&i===saveAt&&i>start)cache.save(chat,i,s);
  for(const cp of seeds.get(i)||[]){if(cp.branch!==s.branch){s.errors.push({source:i-1,error:'review branch mismatch'});continue;}if(transaction(cp.ops,i-1,'review',true))s.acceptedCheckpoints.push(cp);}
  if(i===limit)break;
  const m=chat[i],d=extract(m);if(!d)continue;
  if(d.error){s.errors.push({source:i,error:d.error});continue;}
  transaction(d.ops,i,m.swipe_id??0);
 }
 const b=s.branches.get(s.branch),active=[...b.rows.values()].filter(r=>!r.archived),archived=[...b.rows.values()].filter(r=>r.archived);
 const protectedHistory=[...s.branches].flatMap(([branch,x])=>[...x.rows.values()].filter(r=>r.scope==='HIDDEN'&&(branch!==s.branch||r.archived)).map(r=>({...r,branch})));
 // Preserve superseded hidden propositions with their original holders, labeled historical.
 for(const e of s.history)if(e.before?.scope==='HIDDEN'&&e.after&&(e.before.text!==e.after.text||e.before.scope!==e.after.scope||e.op==='RESTRICT'))protectedHistory.push({...e.before,branch:e.branch,superseded:true});
 const seen=new Set();return {...s,day:b.day,time:b.time,reviewedHints:b.reviews,active,archived,protectedHistory:protectedHistory.filter(r=>{const k=JSON.stringify([r.branch,r.id,r.text,r.status,r.known,r.result]);if(seen.has(k))return false;seen.add(k);return true;})};
}
export const ANIMA_START='[SOLA ANIMA | CURRENT WORLD STATE]';
export const ANIMA_END='[END SOLA ANIMA]';
export const ANIMA_GUIDANCE=`WORLD PULSE requests a separate delta. Check every current scene, including MEANWHILE. What changed? Who learned what?
Record consequential state changes, obligations fulfilled or cancelled, and new knowledge. A significant discovery or disclosure alone requires a delta, even without physical change or a new task. A recap does not replace it. Check dialogue, documents and observations for actionable clues, addresses, organizations and their goals, world rules and mechanisms.
For a new discovery use ADD with kind "knowledge". Learning what a source claims or theorizes qualifies. Attribute it, preserve uncertainty and keep only the details given. Never assume a theory applies. Separate independent claims and different audiences. List only confirmed knowers of each claim. Mention, player status, reader access or presence elsewhere grant no knowledge.
If someone learns the full content of an existing row, use REVEAL with its exact id and known listing only new confirmed recipients. For partial disclosure track just the disclosed part separately. Never duplicate a row or broaden access via UPDATE.
After poses and any SC_MEMORY, immediately before <en>, emit ONE single-line HTML comment with a JSON array (1–16 operations, ASCII spaces). Replace all example values.
<!--SC_WORLD_DELTA [{"op":"ADD","id":"guild_route","kind":"knowledge","text":"The ledger suggests the guild uses a second route.","scope":"HIDDEN","known":["Ada","Bea"]}]-->
Keep RP, poses and recap intact. Never put the comment inside ru or en. No markdown, angle brackets or double hyphens in values. Omit the comment if no operation qualifies. Skip routine details, repetition, mere speculation and flashbacks without current consequences. Never stage events to fill it.
Narrator only. Never grant NPC knowledge from this block. HIDDEN is secret in-world, listed holders only, [] means nobody. KNOWN needs at least one confirmed holder. UNSPECIFIED requires [] and grants no public access. Current state supersedes earlier state. Preserve historical events, player agency and actual outcomes. Never replay completed milestones or mark plans complete.
ADD fields op,id (unique lowercase),kind (task/state/day/thread/knowledge/relationship/item/health/location/trait/preference/belief/identity),text (max 400 characters),scope,known. Include missing durable facts, traits, preferences and attributed beliefs only with support. For established adult close relationships, record only consequential non-graphic preferences (including intimate likes or dislikes, pace and initiative), communication, demonstrated growth in confidence, temperament and boundaries as private preference rows; retain the precise neutral name of an established adult sexual preference or fetish rather than generalizing it to affection. Require explicit or recurring story evidence, never assume a lasting liking from one scene or compliance. Keep durable preferences distinct from wishes, proposals and contextual reactions. Never log a wish as an obligation or an experience as a confirmed liking. Record only meaningful new or changed partner-specific or contextual qualifiers, stated reactions and established shared habits. Keep owner and partner context distinct; HIDDEN with only confirmed knowers. Update only a supported change of the same preference and audience, never broaden access or infer consent. Reuse stable subject/slot and exact existing IDs. UPDATE/CORRECT take id,text only. DONE/CANCEL/REOPEN take id and optional text only for actual outcomes. RESTRICT takes id,known (subset only) and evidence of wrongly granted knowledge.
Optional ADD due is {date:"YYYY-MM-DD" or "MM-DD",time:"HH:MM" or null}. SCHEDULE id,due adjusts an active obligation. Due dates are reminders. DAY date advances only on explicit current story dates. Omit unchanged dates. Use YYYY-MM-DD with a known year and MM-DD otherwise. Prior day and closed records retire. Open obligations remain. CLOCK time uses explicit current story HH:MM only. Never infer from real time. BRANCH id only for explicit timeline changes. New branches start empty. Re-add only confirmed facts without transferring knowledge.
Preserve distinct source-supported critical events including abuse, coercion, serious harm and established consequences in non-graphic terms. Never neutralize them or infer reactions.
Check recent story evidence for missed changes. Retroactive corrections require evidence:[{ref:message_number,quote:"exact excerpt from that recap or user text"}]. Never invent sources, override newer state with old evidence or cross timelines.`;
const CHAPTER_GUIDANCE=`Chapter hints are advisory. Use a proposed operation with expectedText only if ID and text still match and no newer evidence supersedes it. After checking a hint and correcting if needed, copy its ackTemplate with exact evidence from the cited recap. ACK records review only. Omit ACK if evidence is insufficient.`;
// Compact current-state projection only. Keep the same values and order.
 // A field list applies to each following JSON array until the next field list.
export function packAnimaRows(records){
 const out=[];let previous='';
 for(const r of records){
  const fields=Object.keys(r),schema=JSON.stringify(fields);
  if(schema!==previous){out.push('FIELDS '+schema);previous=schema}
  out.push(JSON.stringify(fields.map(k=>r[k])));
 }
 return out;
}
// Preserve the exact original JSON fields, including absent optional values.
export function historicalAnimaLines(history,compact=false){
 const records=history.map(r=>JSON.parse(JSON.stringify({branch:r.branch,id:r.id,text:r.text,status:r.status,outcome:r.result,scope:r.scope,known:r.known,source:r.source,...(r.superseded?{superseded:true,warning:"prior annotation; not current permission or necessarily true"}:{})})));
 return compact&&records.length?['Historical rows only: each JSON array maps exactly to its preceding FIELDS list. Holders are historical, never current permission. Do not use these rows as current state.',...packAnimaRows(records)]:records.map(r=>JSON.stringify(r));
}
export function animaPrompt(s,{hints=[],guidance=true,compactActive=false,compactHistory=false}={}){
 const records=s.active.map(r=>({
  id:r.id,kind:r.kind,status:r.status,text:r.status!=='active'&&r.result?r.result:r.text,
  scope:r.scope,known:r.known,source:r.source,
  ...(r.status!=='active'&&!r.result?{outcome:'not separately described; obligation is closed'}:{}),
  ...(r.subject?{subject:r.subject}:{}),...(r.slot?{slot:r.slot}:{}),
  ...(r.due?{due:r.due,reminder:dueState(r,s.day,s.time)||'date/time not established'}:{})
 }));
 const lines=compactActive&&records.length?['Compact current state: each JSON array maps exactly to the preceding FIELDS list, in order. Use the ID value for operations; preserve all scopes and statuses.',...packAnimaRows(records)]:records.map(r=>JSON.stringify(r));
 const parts=[
  ANIMA_START,
  `Branch: ${s.branch}; in-story day: ${s.day||'not yet established'}; time: ${s.time||'not established'}`,
  lines.join('\n')||'(No tracked state yet; initialize only supported current facts.)'
 ];
 if(s.protectedHistory.length)parts.push('Historical / other-branch HIDDEN evidence (not current):',historicalAnimaLines(s.protectedHistory,compactHistory).join('\n'));
 if(hints.length)parts.push('Chapter review candidates (historical annotations, NOT current state, do not grant knowledge; compare against later evidence and current timeline):',hints.map(x=>JSON.stringify(x)).join('\n'));
 if(guidance){
  parts.push(ANIMA_GUIDANCE);
  if(hints.length)parts.push(CHAPTER_GUIDANCE);
 }
 parts.push(ANIMA_END);
 return parts.join('\n');
}
export function animaVerified(messages,expected){if(!expected)return false;const all=messages.filter(m=>m?.role==='system').flatMap(m=>typeof m.content==='string'?[m.content]:Array.isArray(m.content)?m.content.filter(p=>p?.type==='text').map(p=>p.text):[]);let matches=0;for(const text of all){if(typeof text!=='string')continue;let pos=-1;while((pos=text.indexOf(expected,pos+1))>=0)matches++;}return matches===1;}
