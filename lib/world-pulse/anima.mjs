import {RESOURCE_AVAILABILITY_RULE} from '../resource-availability.js';
import {PHYSICAL_RECOVERY_RULE} from '../physical-recovery.js';
import {selectedEvidenceRow} from '../source-selection.js';
import {playedRewindTarget,rewind,nonLive,clock,fold} from '../temporal-clock.js';
import {readSceneHeader} from '../memory-layers.js';
import {storyDay} from '../narrative-calendar.js';
import {primaryProse} from '../audit-source-packet.js';
import {certifyFork,lineageContains} from './fork-lineage.mjs';
// Vendored from nothingsuspiciousright/Recap-Chronicle/anima.mjs, blob 7991a32e17799f81782b83becf3412aeafdb4cea.
// Anima: replay only the selected, completed assistant messages. No mutations of chat.
import {recap} from './core.mjs';
import {validCheckpoint,verifyEvidence,isDate,isStoryDate,isClock,validDue,dueState} from './aeterna.mjs';
const MARK='SC_WORLD_DELTA';
const comment=()=>/<!--SC_WORLD_DELTA\s+([\s\S]*?)-->/g;
const idOk=s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{1,63}$/.test(s);
const slotOk=s=>idOk(s)||typeof s==='string'&&s.length<=240&&/^[a-z][a-z0-9_-]*(?::[a-z0-9_-]+)+$/.test(s);
const textOk=(s,n=400)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[<>\r\n\u0000-\u001f]/.test(s)&&!s.includes('--')&&!s.includes('{{');
const categories=new Set(['task','state','day','thread','knowledge','relationship','item','health','location','trait','preference','belief','identity']);
// A dated observation can cease to be current without any assertion that
// its state ended. Never expire a duty, durable knowledge, item custody,
// injury, belief, relationship or preference merely because time passed.
// Older journals lacked lifetime. Recognize only explicitly day-qualified
// state/location wording or an exact month/day suffix on an observed date;
// enduring-language is kept active.
const transientKinds=new Set(['state','location','day']);
const dayQualifier=/\b(?:today|tonight|this (?:morning|afternoon|evening|night)|(?:on )?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.? +\d{1,2}(?:st|nd|rd|th)?(?:,)? +(?:morning|afternoon|evening|night))\b|сегодня\s+(?:утром|дн[её]м|вечером|ночью)/iu;
const enduringQualifier=/\b(?:since|until|every|daily|ongoing|permanent(?:ly)?|always|still|remaining|awaiting|pending|plan(?:s|ned)?|promis(?:e|es|ed)|obligation|owe[sd]?|deadline|due|will|must|need(?:s|ed)?|tomorrow|next|scheduled|order(?:ed|s)?|appointment|booking|reservation|broken|damaged|injured|illness|sick|missing|unresolved|ongoing)\b|(?:до тех пор|с тех пор|до завтра|обещал|должен|каждый день|постоянно|всё ещё|все еще)/iu;
const monthNumbers={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
const matchingDateSuffix=r=>{
 const idDate=r.id?.match(/[_-](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)([0-9]{1,2})$/i);
 const observed=r.day?.match(/^(?:\d{4}-)?(\d{2})-(\d{2})$/);
 return !!(idDate&&observed&&monthNumbers[idDate[1].toLowerCase()]===Number(observed[1])&&Number(idDate[2])===Number(observed[2]));
};
const dayObservation=r=>r.kind==='day'||transientKinds.has(r.kind)&&!r.due&&(r.lifetime==='day'||r.lifetime===undefined&&(dayQualifier.test(r.text)||matchingDateSuffix(r))&&!enduringQualifier.test(r.text));
const scopeKinds=new Set(['HIDDEN','KNOWN','UNSPECIFIED']);
const parseCache=new WeakMap();
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
// Legacy generators used outcome even though the journal's canonical
// result field is text. Both spellings must agree if supplied together.
function closureOutcome(o,limit=400){
 if(own(o,'text')&&!textOk(o.text,limit)||own(o,'outcome')&&!textOk(o.outcome,limit)||own(o,'text')&&own(o,'outcome')&&o.text.trim()!==o.outcome.trim())throw Error('invalid or conflicting closure result');
 return (o.text??o.outcome??'').trim();
}

const object=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const namesOk=a=>Array.isArray(a)&&a.length<=24&&a.every(n=>textOk(n,100));
const sameHolders=(a,b)=>JSON.stringify([...new Set(a??[])].sort())===JSON.stringify([...new Set(b??[])].sort());
// Only redact an identifiable possessive qualifier of a physical object
// in an observational clause. Body parts, locations, authorship, kinship,
// explicit reports and thoughts about possible future events are not evidence
// of ambiguous ownership. Never change the source journal or add knowers.
const observationVerb=/\b(?:photographed|saw|seen|noticed|spotted|glimpsed|watched|observed|filmed|recorded|looked at|smelled|took (?:a |the )?(?:photo|picture)s? of)\b/i;
const reportingVerb=/\b(?:told|informed|explained|reported|said|confessed|disclosed|mentioned)\b[^.!?;]{0,130}\b(?:that|about)\b/i;
const sameName=(a,b)=>String(a??'').normalize('NFKC').toLowerCase()===String(b??'').normalize('NFKC').toLowerCase();
// Deliberately bounded English grammar. Only known singular item heads and
// common descriptors; don't guess a noun phrase from arbitrary prose.
const namedItem=()=>/(?:^|[^\p{L}\p{N}_])((?:\p{Lu}[\p{L}\p{M}-]+\s+){0,2}\p{Lu}[\p{L}\p{M}-]+)[’']s\s+((?:(?:dark|light|grey|gray|black|white|red|blue|green|brown|olive|worn|old|new|large|small|wet|damp|dry|thick|thin|wool|woolen|woollen|knit|knitted|leather|cotton|silk|tobacco-scented|dark-grey|dark-gray|dark-green|waterproof|folded|borrowed|oversized)\s+){0,5}(?:scarf|coat|jacket|parka|shirt|sweater|hat|cap|tie|hoodie|dress|bag|satchel|backpack|wallet|phone|watch|necklace|bracelet|bicycle|bike|van|RV|trailer|truck|car))(?![\p{L}\p{M}-]|\s+(?:keys|door|window|seat|rack|handle|strap|pocket|edge|owner)\b)/gu;
function redactObservedOwners(value,known){
 if(typeof value!=='string'||!observationVerb.test(value))return value;
 return value.replace(namedItem(),(full,owner,item,at)=>{
  if(known.every(n=>sameName(n,owner)))return full;
  const prefix=full.slice(0,full.indexOf(owner));
  const before=value.slice(0,at+prefix.length),part=before.slice(Math.max(before.lastIndexOf('.'),before.lastIndexOf(';'),before.lastIndexOf('!'),before.lastIndexOf('?'))+1);
  // The report describes a disclosure; the old, provisional audience may
  // retain that report. Do not mistake a quoted observation for a new witness.
  if(!observationVerb.test(part)||reportingVerb.test(part))return full;
  const article=/^(?:[aeiou]|RV\b)/i.test(item)?'an ':'a ';
  return prefix+article+item;
 });
}
// An outward remark/action can be witnessed without anyone acquiring its
// inner motive. Keep a complete direct report/action when an English recap
// prefixes it with an explicitly psychological causal clause. This is a
// deliberately narrow display operation; it never judges truth, changes an
// actor's Psyche, discards the original scene, or removes quoted admissions.
const leadingPrivateMotive= /^(?:Jealous of|Envious of|Resentful of|Fearing|Afraid of|Afraid that|Worried about|Worried that|Suspicious of|Suspecting that|Hoping to|Secretly hoping to|Driven by (?:jealousy|envy|resentment|fear|guilt))\s+[^,;.!?\r\n]{3,220},\s+(?=(?:\p{Lu}[\p{L}\p{M}'’-]*\s+){0,3}\p{Lu}[\p{L}\p{M}'’-]*\s+(?:[\p{Ll}-]+ly\s+){0,2}(?:told|said|asked|warned|remarked|uttered|whispered|muttered|answered|replied|called|offered|invited|declared|announced|shouted|threatened|taunted|mocked|handed|gave|passed|showed|returned|left|walked|stopped|closed|opened|placed|picked|took|moved)\b)/u;
function redactObservedMotives(value,known){
 if(typeof value!=='string'||new Set(known.map(n=>String(n).normalize('NFKC').toLowerCase())).size<2)return value;
 const lead=leadingPrivateMotive.exec(value);
 return lead?value.slice(lead[0].length):value;
}
// A compound annotation may describe an earlier event and a person's
// explicitly later arrival as if both were observed by everyone. Keep the
// narrative claim verbatim, but do not grant any whole-claim audience.
// Match only a named late arrival, not a vague sequence or a later report.
const lateArrival=/(?:[,;]?\s+(?:as|when|while|and then)\s+)(?<late>(?:\p{Lu}[\p{L}\p{M}'’-]*\s+){0,3}\p{Lu}[\p{L}\p{M}'’-]*(?:\s+and\s+(?:\p{Lu}[\p{L}\p{M}'’-]*\s+){0,3}\p{Lu}[\p{L}\p{M}'’-]*)?\s+(?:arrived|entered|came|crossed|ran|rushed|walked|stepped|reached|appeared)\b[^.!?;\r\n]{0,100}\bafter\s+(?:the\s+)?(?:crash|fall|collision|incident|accident|fight|argument|commotion|noise|shout|bang|impact|alarm|conflict|event|it (?:ended|happened|was over)))\b/u;
const explicitReport=/\b(?:told|explained|reported|recounted|disclosed|informed|described|relayed)\b/iu;
const holderIn=(text,name)=>(' '+String(text).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()+' ').includes(' '+String(name).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()+' ');
function lateWitness(text,known,aliases){
 if(typeof text!=='string'||known.length<2||explicitReport.test(text))return null;
 const match=lateArrival.exec(text);if(!match||match.index<25)return null;
 const late=match.groups.late;
 const holders=known.filter(n=>[n,...(aliases(n)??[])].some(name=>name&&holderIn(late,name)&&!holderIn(text.slice(0,match.index),name)));
 return holders.length&&holders.length<known.length?{holders,late}:null;
}
export function audienceGuard(row,{aliases=()=>[]}={}){
 if(!row?.known?.length)return row;
 const motiveText=redactObservedMotives(row.text,row.known),motiveResult=redactObservedMotives(row.result,row.known);
 const text=redactObservedOwners(motiveText,row.known),result=redactObservedOwners(motiveResult,row.known);
 const partial=['knowledge','state'].includes(row.kind)?lateWitness(text,row.known,aliases):null;
 if(partial)return {...row,text,...(row.result!==undefined?{result}:{}),scope:row.scope==='HIDDEN'?'HIDDEN':'UNSPECIFIED',known:[],audienceWarning:'Partial witness: '+partial.holders.join(', ')+' appears only in the later-arrival clause ('+partial.late+'). No whole-claim audience is established. Earlier participants retain what they personally experienced; a late arrival may know only their own observations or an explicit later report, not earlier actions.'};
 if(text===row.text&&result===row.result)return row;
 const motiveChanged=motiveText!==row.text||motiveResult!==row.result,ownerChanged=text!==motiveText||result!==motiveResult;
 const warning=motiveChanged?(ownerChanged?'Private motive and ownership omitted; audience applies only to the displayed observation.':'Private motive omitted; audience applies only to the displayed observation.'):'Ownership omitted; audience applies only to displayed observation.';
 return {...row,text,...(row.result!==undefined?{result}:{}),audienceWarning:warning};
}

function extract(m){
 if(!m||m.is_user||m.is_system||typeof m.mes!=='string')return null;
 const raw=m.mes, sid=m.swipe_id??0;
 if(!selectedEvidenceRow(m))return {error:'selected swipe mismatch'};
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
// Source-local task IDs are only locators. A reviewed Anima obligation must
// independently match the original duty; never equate a slot with an ID.
export function obligationStartHints(row){
 if(!row||row.is_hidden||row.extra?.type==='narrator'||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true)return [];
 const d=extract(row);
 if(!d?.ops||d.ops.some(o=>o?.op==='BRANCH'))return [];
 return [...new Set(d.ops.filter(o=>o?.op==='ADD'&&o.kind==='task'&&idOk(o.id)).map(o=>o.id))].slice(0,8);
}
// Extraction locators only: the existing auditor must still check original
// evidence, exact duty identity, branch and individual knowledge permissions.
export function obligationOutcomeHints(row){
 if(!row||row.is_hidden||row.extra?.type==='narrator'||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true)return [];
 const d=extract(row);if(!d?.ops||d.ops.some(o=>o?.op==='BRANCH'))return [];
 const out=[];
 for(const o of d.ops){
  if(!['DONE','CANCEL'].includes(o?.op)||!idOk(o.id))continue;
  try{const outcome=closureOutcome(o);out.push({id:o.id,operation:o.op,...(outcome?{outcome}:{})})}catch{/* inconsistent hint is not evidence */}
 }
 return out.slice(0,8);
}
// Remove only the dedicated comment and its own line, never surrounding markup.
// For streaming display, the optional ST regex additionally hides an unfinished terminal comment.
export function stripDelta(s){return typeof s==='string'?s.replace(/\r?\n[\t ]*<!--SC_WORLD_DELTA\s+[\s\S]*?-->[\t ]*(?=\r?\n)/g,'').replace(comment(),'').replace(/(?:\r?\n[\t ]*)?<!--SC_WORLD_DELTA\b(?:(?!-->)[\s\S])*$/g,''):s;}
export function cleanCore(core){return core.map(m=>{if(!m||m.is_user||m.is_system||typeof m.mes!=='string')return m;const mes=stripDelta(m.mes);return mes===m.mes?m:{...m,mes};});}
export function cleanOutgoing(messages){return messages.map(m=>{if(m?.role!=='assistant')return m;if(typeof m.content==='string'){const content=stripDelta(m.content);return content===m.content?m:{...m,content};}if(Array.isArray(m.content))return {...m,content:m.content.map(p=>p?.type==='text'?{...p,text:stripDelta(p.text)}:p)};return m;});}
function newWorld(){return {day:'',time:'',rows:new Map(),reviews:new Map(),inherited:new Set()}}
function initial(){return {branch:'main',branches:new Map([['main',newWorld()]]),forks:new Map(),history:[],errors:[],applied:0};}
// A repeated field may be removed only when it is literally the same
// established value. A different audience is never an ordinary UPDATE.
function redundantUpdateMetadata(o,prev){
 if(!prev||!['UPDATE','CORRECT'].includes(o?.op))return o;
 const keys=['scope','known','kind','due','lifetime'].filter(k=>own(o,k));
 if(!keys.length)return o;
 const equal=k=>k==='known'?namesOk(o.known)&&sameHolders(o.known,prev.known):
  k==='due'?validDue(o.due)&&!!prev.due&&o.due.date===prev.due.date&&(o.due.time||null)===(prev.due.time||null):
  o[k]===prev[k];
 if(!keys.every(equal))return o;
 const clean={...o};for(const k of keys)delete clean[k];return clean;
}
// A real secret and the story used to hide it are different propositions.
 // Legacy journals sometimes REVEAL the compound row when only the story
 // was communicated. Never synthesize a recipient's belief from that op.
const deceptiveCompound=r=>r?.scope==='HIDDEN'&&/\b(?:cover[ -]story|false (?:alibi|account|story)|fabricated (?:alibi|account|story))\b|(?:легенд[а-яё]*|выдуманн[а-яё]* верси[а-яё]*|ложн[а-яё]* алиби)/iu.test(r.text);
const explicitReviewedDisclosure=(o,source,reviewed,newHolders,created)=>reviewed&&o.evidence?.every(e=>e.sourceKind==='original'&&e.ref>=created&&e.ref<=source)&&
 newHolders.every(n=>o.evidence.some(e=>e.quote.toLowerCase().includes(n.toLowerCase())))&&
 o.evidence.some(e=>/\b(?:confessed|admitted|revealed the truth|told [^.]{0,100} the truth|explained the deception)\b|(?:признал[а-яё]*|раскрыл[а-яё]* правду|рассказал[а-яё]* правду)/iu.test(e.quote));
function normalizeKnowledgeLifetime(o){
 // Only discard this known-invalid optional annotation in ordinary selected
 // journals. Knowledge is durable; every other field still validates.
 if(o?.op!=='ADD'||o.kind!=='knowledge'||o.lifetime!=='day'||own(o,'due'))return o;
 const clean={...o};delete clean.lifetime;return clean;
}
// Some legacy turns put lifetime:day on an item immediately beside a
// valid task outcome. Validate every state operation on a disposable trial
// with that single optional field removed. Only the independent closure
// may survive. In particular, never revive sibling ADDs: the next turn
// may have retried them under the same IDs.
function isolatedItemClosure(ops,world){
 const items=ops.filter(o=>o?.op==='ADD'&&o.kind==='item'&&o.lifetime==='day');
 const outcomes=ops.filter(o=>o?.op==='DONE'||o?.op==='CANCEL');
 if(items.length!==1||outcomes.length!==1||own(items[0],'due'))return null;
 const outcome=outcomes[0],prior=world.rows.get(outcome.id);
 if(!prior||prior.archived||prior.status!=='active'||!['task','thread'].includes(prior.kind)||
    !Object.keys(outcome).every(k=>['op','id','text','outcome','expectedText'].includes(k))||
    !(outcome.text||outcome.outcome))return null;
 const seen=new Set();
 for(const o of ops){
  if(!object(o))return null;
  if(o.op==='ACK')continue;
  if(own(o,'evidence')||!['DAY','CLOCK','ADD','UPDATE','DONE','CANCEL'].includes(o.op))return null;
  const key=['DAY','CLOCK'].includes(o.op)?o.op:o.id;
  if(seen.has(key))return null;
  seen.add(key);
 }
 return {item:items[0],outcome};
}
// A health observation cannot expire solely because a day ends. If the
// optional lifetime is the only malformed field, keep independent already
// identified task outcomes from the same otherwise validated trial; never
// turn the health entry into durable knowledge or discard its original.
function isolatedHealthClosures(ops,world){
 const items=ops.filter(o=>o?.op==='ADD'&&o.kind==='health'&&o.lifetime==='day');
 const outcomes=ops.filter(o=>['DONE','CANCEL'].includes(o?.op));
 if(items.length!==1||outcomes.length<1||outcomes.length>4||own(items[0],'due')||world.rows.has(items[0].id))return null;
 for(const o of outcomes){const prior=world.rows.get(o.id);
  if(!prior||prior.archived||prior.status!=='active'||!['task','thread'].includes(prior.kind)||!Object.keys(o).every(k=>['op','id','text','outcome','expectedText'].includes(k))||!(o.text||o.outcome))return null;
 }
 const keys=new Set();
 for(const o of ops){
  if(!object(o)||own(o,'evidence')||!['CLOCK','ADD','UPDATE','DONE','CANCEL'].includes(o.op))return null;
  const key=o.op==='CLOCK'?'CLOCK':o.id;
  if(keys.has(key))return null;keys.add(key);
 }
 return {item:items[0],outcomes};
}
function apply(s,o,source,{textLimit=400}={}){
 if(!object(o)||typeof o.op!=='string')throw Error('invalid operation');
 const op=o.op;let b=s.branches.get(s.branch);
 if(op==='BRANCH'){
  if(!idOk(o.id)||o.id===s.branch)throw Error('invalid or unchanged branch');
  // Do not copy assumptions to a new branch. Returning to known branch restores its own state.
  if(!s.branches.has(o.id))s.branches.set(o.id,newWorld());
  s.branch=o.id;return;
 }
 if(op==='DAY'){
  const date=own(o,'date')?o.date:o.day;
  if(own(o,'date')&&(!isStoryDate(date)||own(o,'day')&&o.day!==date))throw Error('invalid date or conflicting date/day fields');
  if(!textOk(date,80)||isDate(b.day)&&isDate(date)&&date<b.day)throw Error('invalid or backwards day');
  if(date===b.day)return; // idempotent: do not reset clock or retire records on the same date
  // DAY is an explicitly narrated forward day transition; never infer it from elapsed real time.
  for(const [id,r] of b.rows){
   if(!b.day||r.archived)continue;
   const closed=['done','cancelled'].includes(r.status);
   // A current observation may precede its DAY operation in the same
   // selected turn. It belongs to that turn, not the prior day. An actual
   // closure is never revived by this rule.
   if(!closed&&r.source===source&&transientKinds.has(r.kind)&&r.kind!=='day'){b.rows.set(id,{...r,day:date});continue;}
   if(closed||dayObservation(r))b.rows.set(id,{...r,archived:true,archivedAt:source,archivedReason:closed?'explicit-closure':'day-observation'});
  }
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
  // A model may rediscover an expired snapshot whose ID is no longer on
  // its mandatory hand. Use the same ID only for precisely the same slot
  // and audience; ordinary duplicates and completed duties still fail.
  const inherited=b.inherited?.has(o.id)&&prev?.kind===o.kind&&prev.scope===o.scope&&sameHolders(prev.known,o.known)&&prev.subject===(o.subject||undefined)&&prev.slot===(o.slot||undefined);
  const renew=prev?.archived===true&&prev.archivedReason==='day-observation'&&prev.status==='active'&&['state','location'].includes(prev.kind)&&o.kind===prev.kind&&o.scope===prev.scope&&namesOk(o.known??[])&&sameHolders(prev.known,o.known)&&(!own(o,'subject')||o.subject===prev.subject)&&(!own(o,'slot')||o.slot===prev.slot)&&!own(o,'due')&&(!own(o,'lifetime')||o.lifetime==='day');
  if(prev&&!renew&&!inherited||own(o,'due')&&!validDue(o.due)||own(o,'subject')&&!textOk(o.subject,100)||own(o,'slot')&&!slotOk(o.slot)||own(o,'lifetime')&&(!['day','persistent'].includes(o.lifetime)||o.lifetime==='day'&&(!transientKinds.has(o.kind)||own(o,'due')))||!categories.has(o.kind)||!textOk(o.text,textLimit)||!scopeKinds.has(o.scope)||!namesOk(o.known??[])||(o.scope==='KNOWN'&&!o.known?.length)||(o.scope==='UNSPECIFIED'&&o.known?.length))throw Error('invalid ADD / duplicate id / scope');
  if(renew){const next={...prev,text:o.text.trim(),source,day:b.day,lifetime:'day',archived:false};delete next.archivedAt;delete next.archivedReason;b.rows.set(o.id,next);return;}
  b.rows.set(o.id,{id:o.id,kind:o.kind,text:o.text.trim(),scope:o.scope,known:[...new Set(o.known??[])],status:'active',day:b.day,source,created:source,archived:false,...(o.subject?{subject:o.subject}:{}),...(o.slot?{slot:o.slot}:{}),...(o.lifetime?{lifetime:o.lifetime}:{}),...(o.due?{due:{date:o.due.date,time:o.due.time||null}}:{})});return;
 }
 if(!prev)throw Error('unknown record id');
 if(own(o,'expectedText')&&o.expectedText!==prev.text)throw Error('stale expected state; review current record');
 const refreshObservation=prev.archived&&prev.archivedReason==='day-observation'&&op==='UPDATE';
 if(prev.archived&&op!=='REOPEN'&&!refreshObservation)throw Error('record archived; REOPEN explicitly');
 if(op==='SCHEDULE'){
  if(prev.status!=='active'||!validDue(o.due)||own(o,'scope')||own(o,'known'))throw Error('invalid schedule');
  b.rows.set(o.id,{...prev,due:{date:o.due.date,time:o.due.time||null},source});return;
 }
 if(op==='UPDATE'||op==='CORRECT'){
  if(!textOk(o.text,textLimit)||own(o,'scope')||own(o,'known')||own(o,'kind')||own(o,'due')||own(o,'lifetime')||prev.status!=='active'&&op!=='CORRECT')throw Error('invalid update or scope change');
  const next={...prev,...(prev.status==='active'?{text:o.text.trim()}:{result:o.text.trim()}),source};
  // A DAY and new observation can be in the same delta. Refresh the old
  // snapshot ID with supported current text, never a completed obligation.
  if(op==='UPDATE'&&transientKinds.has(prev.kind)&&prev.status==='active'){next.day=b.day;if(dayObservation(prev)&&!enduringQualifier.test(o.text))next.lifetime='day';}
  if(refreshObservation){next.day=b.day;next.lifetime='day';next.archived=false;delete next.archivedAt;delete next.archivedReason;}
  b.rows.set(o.id,next);return;
 }
 if(op==='DONE'||op==='CANCEL'){
  if(prev.status!=='active')throw Error('not active or invalid result');
  b.rows.set(o.id,{...prev,status:op==='DONE'?'done':'cancelled',result:closureOutcome(o,textLimit),closedDay:b.day,source});return;
 }
 if(op==='REOPEN'){
  if(prev.status==='active'&&!prev.archived)throw Error('already active');
  if(own(o,'text')&&!textOk(o.text,textLimit))throw Error('invalid reopened state');
  const next={...prev,status:'active',archived:false,day:b.day,source,text:o.text?.trim()||prev.text};delete next.result;delete next.closedDay;delete next.archivedAt;delete next.archivedReason;b.rows.set(o.id,next);return;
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
// An explicit played overnight transition is original scene evidence, not a
// guessed calendar date or an instruction to accept an arbitrary backward
// CLOCK. It may be present even when the assistant emits no journal block.
function forwardSceneDay(row,previous,priorUser,delta){
 if(!row||row.is_user||row.is_system||row.is_hidden||!selectedEvidenceRow(row)||row.extra?.type==='narrator'||row.extra?.excludeFromContext===true||row.extra?.exclude_from_context===true||delta?.error||delta?.ops?.some(o=>['DAY','BRANCH'].includes(o?.op)))return null;
 const raw=String(row.mes??''),r=recap(raw),prose=primaryProse(row);
 if(!r||!/^\s*(?:---\s*)?$/.test(raw.slice(r.index+r.full.length))||!/<\/ru\s*>/iu.test(raw)||!prose||nonLive.test(prose)||rewind.test(prose)||/(?:^|\n)\s*\[(?:BRANCH|TIMELINE CHANGE)\b/iu.test(prose)||!previous)return null;
 const h=readSceneHeader(raw),p=readSceneHeader(previous.mes);
 const current=clock.exec(fold(h.time)),before=clock.exec(fold(p.time));
 if(!current||!before)return null;
 const time=current[1].padStart(2,'0')+':'+current[2],previousTime=before[1].padStart(2,'0')+':'+before[2];
 if(!isClock(time)||!isClock(previousTime))return null;
 const clocks=delta?.ops?.filter(o=>o?.op==='CLOCK')??[];
 if(clocks.length>1||clocks.some(o=>o.time!==time))return null;
 const date=storyDay(h.date),priorDate=storyDay(p.date);
 if(date!==null&&priorDate!==null){if(date<=priorDate)return null;return {day:new Date(date*86400000).toISOString().slice(0,10),time};}
 // Without full dates require a strong forward transition in the original
 // scene, plus an evening-to-morning header. A mere falling clock, a
 // quotation, an afternoon callback, or a flashback cannot establish it.
 const markers=[...prose.replaceAll('\u2800',' ').matchAll(/(?:^|\n)\s*\[(?:TIMESKIP|DATE CHANGE)\s*[-:–—]\s*([^\]\n]{1,160})\]/giu)].map(m=>m[1]);
 const explicit=markers.some(x=>/^(?:ночь прошла|ночь и (?:раннее )?утро|до утра следующего дня|следующий день|на следующий день|на следующее утро|next (?:day|morning)|the next (?:day|morning)|overnight|night passed|the night passed)(?:$|[ ,.;])/iu.test(x));
 const userAdvance=priorUser?.is_user===true&&selectedEvidenceRow(priorUser)&&!priorUser.is_hidden&&!priorUser.is_system&&priorUser.extra?.type!=='narrator'&&!priorUser.extra?.excludeFromContext&&!priorUser.extra?.exclude_from_context&&/^(?:на следующий день|на следующее утро|the next day|the next morning|next morning|next day)(?:$|[ ,.;])/iu.test(fold(priorUser.mes));
 if(!(explicit||userAdvance)||previousTime<'16:00'||time>='12:00'||time>=previousTime)return null;
 // Header month/year alone is not a date. Keep the observed transition's
 // source-relative label; Aeterna must not compute calendar due dates from it.
 return {day:date===null?null:new Date(date*86400000).toISOString().slice(0,10),time};
}
export function replayAnima(chat,{excludeLast=false,checkpoints=[],cache=null}={}){
 let s=initial();s.acceptedCheckpoints=[];s.rejectedAcks=[];s.ignoredBranches=[];s.recoveredBlocks=0;let limit=chat.length;if(excludeLast){for(let i=chat.length-1;i>=0;i--){if(chat[i]?.is_system)continue;if(!chat[i]?.is_user)limit=i;break;}}
 // Reviewed checkpoints can alter prior journal state; never use the
 // plain-journal cache for a replay containing such checkpoints.
 const useCache=cache&&Array.isArray(checkpoints)&&checkpoints.length===0;
 let start=0;
 if(useCache){const saved=cache.load(chat,limit);if(saved){s=saved.state;start=saved.at}}
 const saveAt=useCache?cache.boundary(limit):0;
 // Exact quotations from a different named world prove only that world.
 // Rebuild the transition index from cached committed events; rejected or
 // mixed transition rows cannot establish a new world's state or audience.
 const transitions=s.history.filter(e=>e.op==='BRANCH'&&!e.reviewed).map(e=>({source:e.source,branch:e.branch}));
 const branchAt=index=>{
  let lo=0,hi=transitions.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(transitions[mid].source<=index)lo=mid+1;else hi=mid}
  if(lo&&transitions[lo-1].source===index)return null;
  return lo?transitions[lo-1].branch:'main';
 };
 // A real rewind can be followed by a redundant model-generated branch ID.
 // Use selected original prose to distinguish a new jump from a status
 // restatement; do not trust a recap, pose block or raw journal ID as proof.
 const priorAssistant=index=>{for(let i=index-1;i>=0;i--){const r=chat[i];if(!r||r.is_user||r.is_system||r.is_hidden||r.extra?.type==='narrator'||r.extra?.excludeFromContext===true||r.extra?.exclude_from_context===true||!selectedEvidenceRow(r))continue;return i}return -1};
 const rewindAt=index=>index>=0&&playedRewindTarget(chat[index],chat[priorAssistant(index)]);
 const pendingBefore=index=>{const p=priorAssistant(index);return p>=0&&!!rewindAt(p)&&!transitions.some(e=>e.source===p)};
 const namedSwitch=index=>/(?:^|\n)\s*\[(?:BRANCH|TIMELINE CHANGE)\b|\b(?:timeline|branch)\s+(?:began|begins|resumed|resumes|started|starts)\b|\b(?:narrative|narrator|story)\s+(?:enters|entered|switches to|switched to|returns to|returned to)\b[^.!?\n]{0,100}\b(?:timeline|branch)\b|(?:повествование|история)\s+(?:перешл[оиа]|переключил[осьась]+|вернул[осьась]+)\s+(?:на|в)\s+[^.!?\n]{0,80}(?:ветк[уе]|лини[юи])/iu.test(primaryProse(chat[index]));
 const acceptedRewind=()=>{const t=transitions.at(-1);if(!t)return false;const p=priorAssistant(t.source);return !!rewindAt(t.source)||p>=0&&!!rewindAt(p)&&!transitions.some(e=>e.source===p)};
 const seeds=new Map();for(const cp of Array.isArray(checkpoints)?checkpoints:[]){if(cp?.at>limit&&cp.at<=chat.length&&excludeLast)continue;if(!validCheckpoint(cp,chat,limit)){s.errors.push({source:cp?.at-1,error:'stale or invalid reviewed checkpoint; original journal retained'});continue;}if(!seeds.has(cp.at))seeds.set(cp.at,[]);seeds.get(cp.at).push(cp);}
 // Reconstruct the already committed journal at a certified earlier boundary.
 // Reapply only original clock transitions and exact after-images along the
 // shared ancestral path. No operation from the abandoned future is copied.
 function inheritedWorld(fork){
  const b=newWorld(),replay={branch:'prefix',branches:new Map([['prefix',b]])};
  try{for(const e of s.history){
   if(e.source>=fork.cutoff||!lineageContains(s.forks,fork.parent,e.branch,e.source))continue;
   if(e.op==='DAY'&&e.day){apply(replay,{op:'DAY',day:e.day},e.source);continue}
   if(e.op==='CLOCK'&&e.time){apply(replay,{op:'CLOCK',time:e.time},e.source);continue}
   // On a resumed ancestor different branch wall clocks never propagate.
   if(e.op!=='BRANCH'&&e.after&&e.id)b.rows.set(e.id,structuredClone(e.after));
  }}catch{return null}
  for(const id of b.rows.keys())b.inherited.add(id);
  return b;
 }
 function transaction(ops,source,swipe,reviewed=false){
  const trial={...s,forks:new Map(s.forks),branches:new Map([...s.branches].map(([k,b])=>[k,{...b,rows:new Map(b.rows),reviews:new Map(b.reviews),inherited:new Set(b.inherited)}]))};const events=[];let operationIndex=0;
  const rejected=[],localConflicts=[],branchOps=ops.filter(o=>o?.op==='BRANCH');
  const recovery=!reviewed&&ops.some(o=>o?.op==='ADD'&&o.kind==='item'&&o.lifetime==='day')
   ?isolatedItemClosure(ops,s.branches.get(s.branch)):null;
  const healthRecovery=!reviewed&&!recovery&&ops.some(o=>o?.op==='ADD'&&o.kind==='health'&&o.lifetime==='day')
   ?isolatedHealthClosures(ops,s.branches.get(s.branch)):null;
  const redundantClosures=[];
  // Only isolated new records and the clock may survive an audience conflict.
  // Any branch/day, explicit disclosure, evidence, repeated target, unknown
  // operation or other validation error keeps the whole batch atomic.
  const ids=ops.filter(o=>o?.op!=='CLOCK').map(o=>o?.id);
  const isolated=!reviewed&&ops.every(o=>object(o)&&!own(o,'evidence')&&
   ['ADD','UPDATE','CORRECT','DONE','CANCEL','REOPEN','CLOCK'].includes(o.op))&&
   ids.every(idOk)&&new Set(ids).size===ids.length&&ops.filter(o=>o.op==='CLOCK').length<=1;
  // Reviewed, multi-switch, invalid IDs and real new jumps retain the
  // ordinary fail-closed transaction semantics.
  const branchOp=branchOps.length===1?branchOps[0]:null;
  const newSwitch=branchOp&&!reviewed&&(!!rewindAt(source)||pendingBefore(source)||namedSwitch(source));
  const ignored=branchOp&&!reviewed&&idOk(branchOp.id)&&!newSwitch&&acceptedRewind()?branchOp:null;
  const switching=branchOps.length>0&&!ignored;
  const validLocalProof=(e,branch)=>verifyEvidence(chat,e,source)&&e.every(x=>x.ref===source&&!reviewed?!switching:lineageContains(trial.forks,branch,branchAt(x.ref),x.ref));
  try{for(const [i,raw] of ops.entries()){operationIndex=i;let o=raw;
   if(o===ignored)continue;
   if((recovery&&o===recovery.item)||(healthRecovery&&o===healthRecovery.item)){o={...o};delete o.lifetime;}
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
    try{if(!validLocalProof(o.evidence,trial.branch))throw Error('invalid evidence reference, quote or timeline');apply(trial,o,source);events.push({source,swipe,branch:trial.branch,op:'ACK',id:o.id,day:trial.branches.get(trial.branch).day,reviewed:false});}catch(e){rejected.push({source,branch:trial.branch,id:String(o.id??'').slice(0,64),error:e.message});}continue;
   }
   if(o?.op==='BRANCH'&&(reviewed||events.some(e=>e.op==='BRANCH')))throw Error('ambiguous or reviewed branch switch');if(o?.evidence!==undefined&&!(o.op==='BRANCH'?verifyEvidence(chat,o.evidence,source):validLocalProof(o.evidence,trial.branch)))throw Error('invalid evidence reference, quote or timeline');if(reviewed&&!o?.evidence)throw Error('review evidence required');const beforeBranch=trial.branch,before=trial.branches.get(beforeBranch).rows.get(o?.id);
   let fork=null,world=null;
   if(o.op==='BRANCH'&&newSwitch&&!trial.branches.has(o.id)&&idOk(o.id)){
    fork=certifyFork(chat,source,beforeBranch,branchAt,trial.forks,s.history,ops);
    if(fork){world=inheritedWorld(fork);trial.forks.set(o.id,fork);}
   }
   if(!reviewed&&before&&o.evidence&&Math.max(...o.evidence.map(e=>e.ref))<Math.max(...(before.evidence?.length?before.evidence.map(e=>e.ref):[before.source])))throw Error('retroactive evidence predates newer state; review explicitly');if(!reviewed){o=redundantUpdateMetadata(o,before);o=normalizeKnowledgeLifetime(o);}
   if(o?.op==='REVEAL'&&deceptiveCompound(before)&&namesOk(o.known)&&o.known.length&&!before.archived&&!own(o,'scope')&&!own(o,'text')&&(!own(o,'expectedText')||o.expectedText===before.text)){
    const newHolders=o.known.filter(n=>!before.known.includes(n));
    if(newHolders.length&&!explicitReviewedDisclosure(o,source,reviewed,newHolders,before.created??before.source)){
     const simple=!reviewed&&ops.every(x=>object(x)&&!own(x,'evidence')&&['ADD','UPDATE','CORRECT','DONE','CANCEL','REOPEN','CLOCK','REVEAL'].includes(x.op))&&ids.every(idOk)&&new Set(ids).size===ids.length&&ops.filter(x=>x.op==='CLOCK').length<=1;
     const error='Cover-story recipients do not necessarily know the deception; separate report or independently review actual disclosure';
     if(!simple)throw Error(error);
     localConflicts.push({source,partial:true,error:`Operation ${i+1} (REVEAL ${o.id}): ${error}`});continue;
    }
   }
   if(isolated&&before&&['UPDATE','CORRECT'].includes(o.op)&&
    (own(o,'scope')||own(o,'known'))&&Object.keys(o).every(k=>['op','id','text','scope','known'].includes(k))&&
    (!own(o,'scope')||scopeKinds.has(o.scope))&&(!own(o,'known')||namesOk(o.known))&&
    ((o.scope??before.scope)!=='KNOWN'||(o.known??before.known).length>0)&&
    (o.scope??before.scope)!=='UNSPECIFIED' /* explicit unspecified requires separate record */&&
    textOk(o.text,480)&&!before.archived&&(before.status==='active'||o.op==='CORRECT')){
    localConflicts.push({source,partial:true,error:`Operation ${i+1} (${o.op} ${o.id}): invalid update or scope change; original audience retained`});continue;
   }
   // A repeated terminal receipt for the exact same ID is not a new
   // state transition. Preserve the earlier outcome (even if reworded);
   // do not let the duplicate poison unrelated valid journal updates.
   if(isolated&&before&&['DONE','CANCEL'].includes(o.op)&&before.status===(o.op==='DONE'?'done':'cancelled')&&Object.keys(o).every(k=>['op','id','text','outcome','expectedText'].includes(k))&&(!own(o,'expectedText')||o.expectedText===before.text)){
    closureOutcome(o,480);redundantClosures.push({source,partial:true,error:'Repeated '+o.op+' '+o.id+'; previous terminal outcome retained'});continue;
   }
   apply(trial,o,source,{textLimit:reviewed?400:480});if(world&&o.op==='BRANCH')trial.branches.set(trial.branch,world);let after=trial.branches.get(trial.branch).rows.get(o?.id);if(after&&after!==before)trial.branches.get(trial.branch).inherited.delete(o.id);if(after&&after!==before&&!o.evidence&&after.evidence){after={...after};delete after.evidence;trial.branches.get(trial.branch).rows.set(o.id,after);}if(after&&o.evidence){after={...after,evidence:structuredClone(o.evidence)};trial.branches.get(trial.branch).rows.set(o.id,after);}events.push({source,swipe,branch:trial.branch,op:o.op,id:o.id??'',before,after,day:trial.branches.get(trial.branch).day,time:trial.branches.get(trial.branch).time,reviewed,...(fork?{fork}: {})});}}
  catch(e){const o=ops[operationIndex];s.errors.push({source,error:`Operation ${operationIndex+1} (${String(o?.op??'?')} ${String(o?.id??'').slice(0,64)}): ${e.message}`});s.rejectedAcks.push(...rejected);return false;}
  if(recovery){
   const event=events.find(e=>e.op===recovery.outcome.op&&e.id===recovery.outcome.id);
   const world=s.branches.get(s.branch);
   if(!event||localConflicts.length||event.before!==world.rows.get(event.id)){
    s.errors.push({source,error:'Invalid item lifetime with dependent operations'});return false;
   }
   // Retain the validated date on the result, without advancing the clock,
   // committing unrelated mutations or accepting an ACK from this block.
   world.rows.set(event.id,event.after);world.inherited.delete(event.id);
   s.history.push(event);s.applied++;s.recoveredBlocks++;s.rejectedAcks.push(...rejected);
   s.errors.push({source,partial:true,error:'Invalid day lifetime on item '+recovery.item.id+'; retained only '+event.op+' '+event.id});
   return true;
  }
  if(healthRecovery){
   const world=s.branches.get(s.branch),closed=healthRecovery.outcomes.map(o=>events.find(e=>e.id===o.id&&e.op===o.op));
   if(closed.some(e=>!e||e.before!==world.rows.get(e.id))||localConflicts.length||redundantClosures.length){s.errors.push({source,error:'Invalid health lifetime with dependent operations'});return false;}
   for(const event of closed){world.rows.set(event.id,event.after);world.inherited.delete(event.id);}
   // CLOCK is retained only if it agrees with the complete original scene's
   // top-level observation; all other operations remain uncommitted.
   const header=readSceneHeader(chat[source]?.mes),clockEvent=events.find(e=>e.op==='CLOCK'&&e.time===header.time);
   if(clockEvent)world.time=clockEvent.time;
   const accepted=events.filter(e=>closed.includes(e)||e===clockEvent);
   s.history.push(...accepted);s.applied+=accepted.length;s.recoveredBlocks++;
   s.errors.push({source,partial:true,error:'Invalid day lifetime on health '+healthRecovery.item.id+'; retained independent terminal outcomes only'+(clockEvent?' and matched clock':'')});return true;
  }
  // A failed audience mutation can make other changes to existing rows
  // semantically dependent even with distinct IDs. Keep these atomic.
  // Only a fresh ADD (never renewal) and a monotonic CLOCK can survive.
  if(localConflicts.length){
   const independent=events.filter(e=>e.op==='CLOCK'||e.op==='ADD'&&!e.before);
   if(!independent.length){s.errors.push(...localConflicts.map(({partial,...e})=>e));return false;}
   const b=trial.branches.get(trial.branch),original=s.branches.get(s.branch);
   for(const e of events)if(!independent.includes(e)&&e.id){
    if(e.before)b.rows.set(e.id,e.before);else b.rows.delete(e.id);
    if(original.inherited.has(e.id))b.inherited.add(e.id);else b.inherited.delete(e.id);
    localConflicts.push({source,partial:true,error:`Operation (${e.op} ${e.id}): deferred existing-state change in audience-conflicted block`});
   }
   events.splice(0,events.length,...independent);
  }
  s.errors.push(...localConflicts,...redundantClosures);s.branch=trial.branch;s.branches=trial.branches;s.forks=trial.forks;s.history.push(...events);if(ignored)s.ignoredBranches.push({source,branch:s.branch,id:ignored.id});for(const e of events)if(e.op==='BRANCH'&&!e.reviewed)transitions.push({source:e.source,branch:e.branch});s.applied+=events.length;s.rejectedAcks.push(...rejected);if((rejected.length||localConflicts.length||redundantClosures.length)&&events.some(e=>e.op!=='ACK'))s.recoveredBlocks++;return true;
 }
 for(let i=start;i<=limit;i++){
  if(useCache&&i===saveAt&&i>start)cache.save(chat,i,s);
  for(const cp of seeds.get(i)||[]){if(cp.branch!==s.branch){s.errors.push({source:i-1,error:'review branch mismatch'});continue;}if(transaction(cp.ops,i-1,'review',true))s.acceptedCheckpoints.push(cp);}
  if(i===limit)break;
  const m=chat[i],d=extract(m);
  const transition=m&&!m.is_user&&!m.is_system&&typeof m.mes==='string'&&/<mobile_header\b/iu.test(m.mes)?forwardSceneDay(m,chat[priorAssistant(i)],chat[i-1],d):null;
  if(transition){
   const day=transition.day??'Story day beginning (date unspecified; m'+(i+1)+')';
   const world=s.branches.get(s.branch);
   // Original markers/header establish a new day independently of an
   // absent/broken model annotation. Never copy or change any audience.
   const advance=[{op:'DAY',day},{op:'CLOCK',time:transition.time}];
   if(day!==world.day&&(!isDate(world.day)||!isDate(day)||day>world.day)&&transaction(advance,i,m.swipe_id??0)){
    for(const e of s.history.slice(-2))e.sceneTransition=true;
   }
  }
  if(!d)continue;
  if(d.error){s.errors.push({source:i,error:d.error});continue;}
  transaction(d.ops,i,m.swipe_id??0);
 }
 const b=s.branches.get(s.branch),active=[...b.rows.values()].filter(r=>!r.archived),archived=[...b.rows.values()].filter(r=>r.archived);
 const protectedHistory=[...s.branches].flatMap(([branch,x])=>[...x.rows.values()].filter(r=>r.scope==='HIDDEN'&&(branch!==s.branch||r.archived)).map(r=>({...r,branch})));
 // Preserve superseded hidden propositions with their original holders, labeled historical.
 for(const e of s.history)if(e.before?.scope==='HIDDEN'&&e.after&&(e.before.text!==e.after.text||e.before.scope!==e.after.scope||e.op==='RESTRICT'||e.op==='REVEAL'&&JSON.stringify(e.before.known)!==JSON.stringify(e.after.known)))protectedHistory.push({...e.before,branch:e.branch,superseded:true,...(e.before.archivedReason==='day-observation'&&e.after.scope===e.before.scope&&sameHolders(e.before.known,e.after.known)&&['ADD','UPDATE'].includes(e.op)?{renewedSnapshot:true}:{})});
 const seen=new Set();return {...s,day:b.day,time:b.time,reviewedHints:b.reviews,active,archived,protectedHistory:protectedHistory.filter(r=>{const k=JSON.stringify([r.branch,r.id,r.text,r.status,r.known,r.result]);if(seen.has(k))return false;seen.add(k);return true;})};
}
export const ANIMA_START='[SOLA ANIMA | CURRENT WORLD STATE]';
export const ANIMA_END='[END SOLA ANIMA]';
export const ANIMA_GUIDANCE=`WORLD PULSE: scan every scene incl. MEANWHILE. Who learned what? Record consequential changes, duty outcomes, clues, addresses, organization goals/world rules from speech/documents/observations. Consequential discovery/disclosure alone needs a knowledge/state delta; recap event and actual audience, not reader-hidden details.
Attribute forecasts/theories separately; infer no application or certainty. Split claims/audiences; list only confirmed knowers: each listed knower must know EVERY qualifier (identity, owner, cause, motive, origin); seeing a scarf is not knowing its owner. Mention, narration, player status, mere presence or late arrival grant no unobserved knowledge. REVEAL whole claim, only new confirmed recipients; separate partial disclosures. Hearing a cover story is not knowing its falsity, motive or concealed event. Separate observation, report and prediction; never infer belief. Compound secrets require reviewed original disclosure. UPDATE/CORRECT never broaden claim/audience.
After poses and any SC_MEMORY, immediately before <en>, emit ONE single-line HTML comment (JSON array, 1–16 total ops incl. AWARENESS, ASCII spaces):
<!--SC_WORLD_DELTA [{"op":"ADD","id":"guild_route","kind":"knowledge","text":"The ledger suggests a second route.","scope":"HIDDEN","known":["Ada","Bea"]}]-->
Outside ru/en; keep RP/poses/recap. Actual branch shifts, material restrictions, duty outcomes, permission fixes and state changes outrank optional AWARENESS/ACK. Replace examples; no markdown, angle brackets, double hyphens. Omit the comment if no operation qualifies. Skip routine details, repeated moods/motives, unchanged plans, speculation and trivial flashbacks. Never stage events for fields. Past episodes/reactions: recap, not persistent state. Journal consequential outcomes of tracked acts, even failed attempts or explicit refusals; preserve event and audience. Open threads are background, not scene requirements. Keep plans conditional in prose/recap; prior plans/visits imply no scheduled return or first introduction.
Narrator only, not NPC knowledge. HIDDEN: listed confirmed holders only; [] no confirmed holders, not proof of ignorance. KNOWN: ≥1 confirmed holder; UNSPECIFIED: [], audience uncertain, no public access. Preserve history/agency/outcomes; never replay milestones or equate plans with completion.
ADD: op,id unique lowercase,kind task/state/day/thread/knowledge/relationship/item/health/location/trait/preference/belief/identity,text ≤400 characters,scope,known. Evidence required for durable facts/traits/preferences and attributed beliefs. One-sided labels prove no reciprocity or kinship/status. Adult relationships: consequential non-graphic preferences, pace, initiative, communication, confidence/temperament, boundaries, reactions, habits. For preferences retain the precise neutral name of an established adult sexual preference or fetish rather than generalizing it to affection; never assume a lasting liking from one scene or compliance, or infer consent. Require explicit or recurring evidence. Separate durable preferences from wishes, proposals, contextual reactions and experiences; wishes are not duties. Only new/changed partner-specific aspects (owner/partner, HIDDEN confirmed knowers). Distinguish giving/receiving when meaningful and explicitly supported: name actor/recipient; mutual only if both directions evidenced. Direction is not initiative, enjoyment, consent or durable preference. Keep distinct directions separate; leave unestablished roles unknown.
Reuse stable subject/slot and exact IDs.${RESOURCE_AVAILABILITY_RULE} For resource conditions use kind:state, lifetime:"persistent". ${PHYSICAL_RECOVERY_RULE} Use persistent health/state for these conditions/aids. Mixed obsolete-care reports: mark dated history/LAST-KNOWN without broadening audience; record current state separately. Explicit transfer: update item/location STATE ID and task. UPDATE only if all holders know change; else mark exact old observation LAST-KNOWN (no new recipient/location/claim), ADD audience-specific state. Stable object subject/facet; similar names prove no identity, custody/transport no ownership. Optional subject,slot; copy verified Anima obligation slot only for identical duty/audience. UPDATE/CORRECT id,text only. DONE/CANCEL/REOPEN id, optional "text" for actual outcome/renewed duty; never reopen fulfilled duty without new explicit request. RESTRICT id,known subset,evidence of wrongly granted knowledge. lifetime:"day" only day-limited state/location snapshots (not tasks, knowledge, facts, injuries, durable locations or concerns); "persistent" enduring state. No repeat snapshots.
Optional due {date:"YYYY-MM-DD" or "MM-DD",time:"HH:MM" or null}. SCHEDULE id,due for active duty. Due is a reminder, not completion. DAY explicit forward story date (year if known); omit unchanged. Unknown date after a day passes: keep explicit TIMESKIP or DATE CHANGE in original scene; never invent dates. Close fulfilled plans by exact ID even with a separate event entry. Day snapshots become history (outcome unknown); closed records retire; open duties/durable knowledge stay. UPDATE snapshot, ADD expired day ID only same kind/slot/audience. A later explicit exception supersedes only the overlapping earlier rule within proven conditions/audience; follow source order. lastObservedDay: history, not current proof. CLOCK explicit story HH:MM, never real time. BRANCH actual timeline change only, empty new/restore known; no automatic transfer.
Preserve distinct evidenced critical events (abuse, coercion, harm/consequences) non-graphically; never neutralize or infer reactions. Check missed changes; retroactive evidence:[{ref:message_number,quote:"exact recap or user text"}], sourceKind:"original" for assistant prose. Never invent proof, supersede newer state, or cross timelines.`;
const CHAPTER_GUIDANCE=`Chapter hints are advisory. Use a proposed operation with expectedText only if ID and text still match and no newer evidence supersedes it. After checking a hint and correcting if needed, copy its ackTemplate with exact evidence and sourceKind from the cited passage. ACK records review only. Omit ACK if evidence is insufficient.`;
// Compact current-state projection only. Keep the same values and order.
 // A field list applies to each following JSON array until the next field list.
export function packAnimaRows(records,groupSchemas=false){
 // Active rows have unique IDs. Group only the wire layout, never claims or
 // audiences; source indexes still determine chronology. Historical rows
 // are deliberately not regrouped.
 if(groupSchemas){const groups=new Map();for(const r of records){const schema=JSON.stringify(Object.keys(r));const group=groups.get(schema)??[];group.push(r);groups.set(schema,group)}records=[...groups.values()].flat()}
 const out=[];let previous='';
 for(const r of records){
  const fields=Object.keys(r),schema=JSON.stringify(fields);
  if(schema!==previous){out.push('FIELDS '+schema);previous=schema}
  out.push(JSON.stringify(fields.map(k=>r[k])));
 }
 return out;
}
// Preserve the exact original JSON fields, including absent optional values.
// A DONE/CANCEL changes a duty's status, not its audience of outcome witnesses.
const outcomeAudienceFields=r=>['done','cancelled'].includes(r.status)&&typeof r.result==='string'&&r.result.trim()?{outcomeKnown:[]}:{};
export function historicalAnimaLines(history,compact=false,projectAudience=audienceGuard){
 const records=history.map(projectAudience).map(r=>JSON.parse(JSON.stringify({branch:r.branch,id:r.id,text:r.text,status:r.archivedReason==='day-observation'?'historical-observation':r.status,outcome:r.result,scope:r.scope,known:r.known,source:r.source,...outcomeAudienceFields(r),...(r.audienceWarning?{audienceWarning:r.audienceWarning}:{}),...(r.archivedReason==='day-observation'?{historicalObservation:true,warning:'day-limited observation; current outcome unknown'}:{}),...(r.superseded?{superseded:true,warning:"prior annotation; not current permission or necessarily true"}:{})})));
 return compact&&records.length?['Historical rows only: each JSON array maps exactly to its preceding FIELDS list. Holders are historical, never current permission. Do not use these rows as current state.',...packAnimaRows(records)]:records.map(r=>JSON.stringify(r));
}
// Only an expiry-only private snapshot can leave the mandatory prompt.
// Superseded private assertions and their prior audience snapshots remain
// protected; the source journal retains every expired observation verbatim.
export const dormantDayObservation=r=>r.archivedReason==='day-observation'&&(!r.superseded||r.renewedSnapshot===true)&&dayObservation(r);
export function animaPrompt(s,{hints=[],guidance=true,compactActive=false,compactHistory=false,compactAudience=false,groupActiveSchemas=false,recalledObservations=[],projectAudience=audienceGuard,temporalTravel=false}={}){
 const dormant=s.protectedHistory.filter(dormantDayObservation),selected=new Set(recalledObservations);
 const historical=s.protectedHistory.filter(r=>!dormantDayObservation(r)||selected.has(r));
 const records=s.active.map(projectAudience).map(r=>({
  id:r.id,kind:r.kind,status:r.status,text:r.status!=='active'&&r.result?r.result:r.text,
  scope:r.scope,known:r.known,source:r.source,...outcomeAudienceFields(r),...(r.audienceWarning?{audienceWarning:r.audienceWarning}:{}),
  ...(r.status!=='active'&&!r.result?{outcome:'not separately described; obligation is closed'}:{}),
  ...(r.subject?{subject:r.subject}:{}),...(r.slot?{slot:r.slot}:{}),
  ...(r.lifetime?{lifetime:r.lifetime}:{}),
  ...(['state','location'].includes(r.kind)&&r.lifetime!=='persistent'&&r.day&&s.day&&r.day!==s.day?{lastObservedDay:r.day}:{}),
  ...(r.due?{due:r.due,reminder:dueState(r,s.day,s.time)||'date/time not established'}:{})
 }));
 // Lossless repeated-audience dictionary, enabled only under measured
 // budget pressure. A reference is a serialization of the exact pair,
 // never a new group, disclosure or identity. Keep unique/unknown pairs
 // literally on their original rows.
 const audienceTable=Object.create(null),refs=new Map();
 if(compactAudience&&compactActive){
  const counts=new Map();
  for(const r of records){if(!r.known?.length)continue;const k=JSON.stringify([r.scope,r.known]);counts.set(k,(counts.get(k)??0)+1)}
  for(const [k,n] of counts)if(n>=4){const id='A'+(refs.size+1);refs.set(k,id);audienceTable[id]=JSON.parse(k)}
 }
 const audienceRows=rows=>!refs.size?rows:rows.map(r=>{
  const ref=refs.get(JSON.stringify([r.scope,r.known]));if(!ref)return r;
  const packed={};for(const [k,v] of Object.entries(r)){if(k==='scope')packed.audienceRef=ref;else if(k!=='known')packed[k]=v}return packed;
 });
 const display=(rows,explain=true)=>compactActive&&rows.length?[...(explain?['Compact current state: each JSON array maps exactly to the preceding FIELDS list, in order. Use the ID value for operations; preserve all scopes and statuses.'+(groupActiveSchemas?' Active rows are grouped by identical field layout, not time. Compare source indexes for chronology.':'')]:[]),...packAnimaRows(audienceRows(rows),groupActiveSchemas)]:rows.map(r=>JSON.stringify(r));
 const negativeOutcomes=records.filter(r=>s.negativeOutcomeIds?.has(r.id));
 const negative=r=>s.negativeOutcomeIds?.has(r.id);
 const completed=records.filter(r=>!negative(r)&&s.completedEpisodeIds?.has(r.id));
 const social=records.filter(r=>!negative(r)&&!s.completedEpisodeIds?.has(r.id)&&s.socialEpisodeIds?.has(r.id)).map(({status,lifetime,...r})=>({...r,status:'historical-observation',journalStatus:status,...(s.socialExcerpts?.has(r.id)?{text:s.socialExcerpts.get(r.id),historicalExcerpt:true}:{}),...(lifetime?{journalLifetime:lifetime}:{})}));
 const background=records.filter(r=>!negative(r)&&!s.completedEpisodeIds?.has(r.id)&&!s.socialEpisodeIds?.has(r.id)&&s.backgroundIds?.has(r.id));
 const lines=display(records.filter(r=>!negative(r)&&!s.completedEpisodeIds?.has(r.id)&&!s.socialEpisodeIds?.has(r.id)&&!s.backgroundIds?.has(r.id)));
 const parts=[
  ANIMA_START,
  `Branch: ${s.branch}; in-story day: ${s.day||'not yet established'}; time: ${s.time||'not established'}`,
  ...(refs.size?['AUDIENCE REFS (exact [scope, known holders] for each individual active row whose FIELDS includes audienceRef; lookup only that reference, never combine groups or grant knowledge): '+JSON.stringify(audienceTable)]:[]),
  lines.join('\n')||'(No tracked state yet; initialize only supported current facts.)'
 ];
 if(negativeOutcomes.length)parts.push('Earlier request outcomes (dated provisional facts, not present restrictions or scene requirements; original journal status and exact audiences unchanged). A refusal on one occasion does not prohibit a later attempt.',display(negativeOutcomes,!lines.length).join('\n'));
 if(background.length)parts.push('Background continuity (statuses and constraints still apply; not current scene instructions). Revisit for relevant development, never just to repeat a motive or plan. Do not force developments.',display(background,!lines.length).join('\n'));
 if(completed.length)parts.push('Historical completed episodes (provisional source-bound past observations, not current scene actions or proof of obligation closure). Status and lifetime are original journal annotations; use exact IDs and preserve all audiences. Recall consequences only when supported.',display(completed,!lines.length&&!background.length).join('\n'));
 if(social.length)parts.push('Dated social conduct (past manifestations, not repeated live scene objectives). Original journalStatus/lifetime and audience are retained; actual consequences, disclosures and constraints still apply.'+(social.some(r=>r.historicalExcerpt)?' […] marks deferred historical social wording; do not copy excerpts into journal updates.':'')+' Old grievances here or in archived Unresolved Threads are not prompts to repeat. Preserve evidenced evolving attitudes; do not infer forgiveness, escalation or closure.',display(social,!lines.length&&!background.length&&!completed.length).join('\n'));
 if(s.backgroundDeferred)parts.push(s.backgroundDeferred+' older offscreen observations/open threads deferred to source history; no loss, closure or disclosure. Recall on a relevant cue; use only delivered IDs.');
 const retired=s.archived.filter(r=>r.archivedReason==='day-observation').length;
 if(retired)parts.push(retired+' older day-limited observations are retained in source history, not current facts or completed obligations. Do not infer their present outcomes from expiry.');
 const deferred=dormant.filter(r=>!selected.has(r)).length;
 if(deferred)parts.push(deferred+' private historical day-limited snapshots are omitted from this projection; exact original journal and holders retained. Absence never implies publicity, disclosure, contradiction or present outcome.');
 if(historical.length)parts.push('Historical / other-branch HIDDEN evidence (not current):',historicalAnimaLines(historical,compactHistory,projectAudience).join('\n'));
 if(s.lifecycleRecall?.length)parts.push('Historical matched journal closures (not independently audited; keep each original scope, do not infer disclosure):',historicalAnimaLines(s.lifecycleRecall,compactHistory,projectAudience).join('\n'));
 if(historical.some(r=>r.status==='done'||r.status==='cancelled')||s.lifecycleRecall?.length||records.some(r=>r.status==='done'||r.status==='cancelled'))parts.push('A journal DONE/CANCEL on the same ID supersedes its earlier request unless explicitly reopened. An earlier unknown Anima review is historical, not evidence that a later outcome did not happen. Compare actual source chronology. For a closure with outcomeKnown:[], known denotes the duty’s earlier holders, not confirmed recipients of its outcome. Empty outcomeKnown means not independently established by this closure, not that nobody knows. Use separately evidenced perception or disclosure of the outcome. A later dated report or recalled result is history, not a first occurrence or a prompt to replay it.');

 if(hints.length)parts.push('Chapter review candidates (historical annotations, NOT current state, do not grant knowledge; compare against later evidence and current timeline):',hints.map(x=>JSON.stringify(x)).join('\n'));
 if(guidance){
  parts.push(temporalTravel||s.forks?.size?ANIMA_GUIDANCE.replace('empty new, restore known; no automatic transfer.','independent new empty, restore known; certified rewind inherits only complete shared past, never abandoned future.'):ANIMA_GUIDANCE);
  if(records.some(r=>r.audienceWarning?.startsWith('Ownership omitted')))parts.push("Redacted ownership is not disclosed; listed knowers apply only to the displayed observation. If original evidence permits, CORRECT the perceived claim, RESTRICT unsupported holders, and ADD independently known ownership separately. Never invent proof or erase history.");
  if(records.some(r=>r.audienceWarning?.startsWith('Private motive')))parts.push('Witnessing an outward action or hearing a remark does not establish its private motive. Treat omitted motivation as unconfirmed to those witnesses; retain the attributed inner experience in Psyche and historical prose. Do not invent a confession or widen knowledge.');
  if(hints.length)parts.push(CHAPTER_GUIDANCE);
 }
 parts.push(ANIMA_END);
 return parts.join('\n');
}
export function animaVerified(messages,expected){if(!expected)return false;const all=messages.filter(m=>m?.role==='system').flatMap(m=>typeof m.content==='string'?[m.content]:Array.isArray(m.content)?m.content.filter(p=>p?.type==='text').map(p=>p.text):[]);let matches=0;for(const text of all){if(typeof text!=='string')continue;let pos=-1;while((pos=text.indexOf(expected,pos+1))>=0)matches++;}return matches===1;}
