// Local retrieval cues only. Never add assertions to memory or directly to the prompt.
import {recapEnvelope} from './memory-core.js';
import {selectRecap} from './recap-source.js';
import {lexicalTerms,lexicalForms} from './linguistic-precision.js';
import {evidenceRowMap,verifyEvidenceBundle,eligibleEvidenceRow} from './evidence-sources.js';
import {readSceneHeader,isSceneTelemetry} from './memory-layers.js';
import {cleanMnemonic} from './mnemonic-constellations.js';
import {reviewedLinkProof} from './memory-graph.js';
import {storyDay,obligationDay} from './narrative-calendar.js';
import {nominaSearchNames} from './nomina-search.js';
import {validStoredNominaProjection} from './nomina.js';
const str=s=>typeof s==='string'?s:'';
const norm=s=>str(s).normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\s\u2800]+/gu,' ').trim();
const phrase=s=>' '+norm(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
const generic=new Set('said says looked look looks asked answered reply continued turned thought voice eyes hand hands face head moment suddenly little really thing things сейчас сказал сказала спросил спросила ответил ответила посмотрел посмотрела взгляд глаза голос рука руки лицо голову момент просто снова вдруг немного что-то кто-то ничего только продолжай дальше'.split(' '));
function terms(s){return new Set(lexicalTerms(s).filter(t=>!generic.has(t)).flatMap(t=>lexicalForms(t).filter(x=>x.length>=3&&!generic.has(x))))}
const shared=(a,b)=>[...a].filter(x=>b.has(x));
const strip=s=>str(s).replace(/<!--[\s\S]*?-->/g,' ').replace(/<[^>]*>/g,' ').replace(/[\u2800\t ]+/gu,' ').trim();
const tail=(s,max)=>{s=str(s).trim();if(s.length<=max)return s;const a=s.slice(-max),at=a.search(/\s/u);return at>=0&&at<70?a.slice(at+1):a};
const head=(s,max)=>{s=str(s).trim();if(s.length<=max)return s;const a=s.slice(0,max),at=a.lastIndexOf(' ');return at>max-70?a.slice(0,at):a};
const meaningful=s=>!!s.trim()&&terms(s).size>0;
// A discontinuity never carries older scene cues into a new timeline.
const discontinuity=/(?:^|\n)\s*(?:\*{0,2}\s*)?[\[({<]\s*(?:TIMESKIP|DATE CHANGE|FLASHBACK|DREAM|INTERLUDE|MEANWHILE|MEMORY|POV CHANGE)(?=[\s:·\]})>])/imu;
const shiftMarkers=new RegExp(discontinuity.source,'gimu');
const privateLine=/\bHIDDEN\b|\bKNOWS\s*:|\bNOBODY\b|^\s*(?:secret|secrets|knowledge permissions|скрытые факты|права на знание|секреты)\s*[:：]?$/iu;
function publicRecap(s){
 // Only avoid using explicitly private headings/lines as automatic search cues.
 // This is a conservative cue filter, not an assertion about character knowledge.
 let privateSection=false;const out=[];
 for(const line of str(s).split(/\n/u)){
  if(/^\s*#{1,6}\s/u.test(line))privateSection=privateLine.test(line.replace(/^\s*#+\s*/,'').trim());
  if(privateSection||privateLine.test(line))continue;
  out.push(line);
 }
 return strip(out.join('\n'));
}
function sceneRow(row){
 const raw=str(row.mes),recap=recapEnvelope(raw),header=row.is_user?{}:readSceneHeader(raw);
 // Prefer the actual narrative, not the tail containing stats or markup.
 const ru=/<ru(?:\s[^>]*)?>([\s\S]*?)<\/ru\s*>/iu.exec(raw);
 let prose=ru?ru[1]:recap?raw.replace(recap.wrapper,''):raw;
 // Restrict participant cues to the final segment after an explicit shift.
 // The top-level header describes the final live scene; only chronological
 // forward shifts may retain its explicit date, never alternate POV/dreams.
 const normalized=prose.replaceAll('\u2800',' ');
 const shifts=[...normalized.matchAll(shiftMarkers)],lastShift=shifts.at(-1);
 const liveShift=!!lastShift&&/\b(?:TIMESKIP|DATE CHANGE)\b/iu.test(lastShift[0])&&shifts.every(m=>/\b(?:TIMESKIP|DATE CHANGE)\b/iu.test(m[0]));
 if(lastShift){const at=normalized.indexOf('\n',lastShift.index+lastShift[0].length);prose=at>=0?normalized.slice(at+1):'';}
 prose=strip(prose.replace(/<mobile_header\b[^>]*\/?>/giu,''));
 const cue=lastShift||!recap?'':publicRecap(selectRecap(row,recap).recap?.text);
 return {prose:tail(prose,1100),participantText:tail(publicRecap(prose),12000),recap:cue,header,user:row.is_user===true,discontinuity:!!lastShift,liveShift};
}
function takeScene(rows){
 const recent=[];for(let i=rows.length-1;i>=0&&recent.length<8;i--)if(eligibleEvidenceRow(rows[i]))recent.push(sceneRow(rows[i]));
 const out=[];let location='',boundary=false,previous=null,cut=false;
 for(const item of recent){
  if(out.some(x=>x.discontinuity)){cut=true;break}
  const loc=norm(item.header.location);
  if(loc&&location&&loc!==location){boundary=true;previous=item;break}
  if(loc&&!location)location=loc;
  out.push(item);
 }
 const latestNPC=out.find(x=>!x.user);
 const day=latestNPC&&!out.some(x=>x.discontinuity&&!x.liveShift)?storyDay(latestNPC.header.date):null;
 const previousDay=storyDay(previous?.header.date);
 if(cut||previous?.discontinuity||out.some(x=>x.discontinuity)||!latestNPC?.header.location||!latestNPC.header.date||day===null||previousDay!==day)previous=null;
 return {items:out,boundary,examined:recent.length,previous,day};
}
const mutableSlot=f=>f.kind==='anima'&&f.scope==='current'&&!!f.slot;
const sceneSlot=f=>/^(?:location|time|weather|atmosphere|scene)(?::|$)/u.test(f.slot??'');
function verifiedFocusFacts(memory,rows,anchor,location,{previous=null,day=null,participantText=anchor,prospective=false}={}){
 const facts=Array.isArray(memory?.facts)?memory.facts:[],registry=Array.isArray(memory?.entities)?memory.entities:[];
 if((!facts.length&&!registry.length)||(!anchor.trim()&&!participantText.trim()))return {items:[],entities:[],eligible:0,associated:0,associationKinds:[],anticipated:0,inertia:0,motifEdges:0,emotional:0,prospective:[]};
 const map=evidenceRowMap(rows),active=[],slotRecords=[],staleSlots=new Set();
 for(const f of facts){
  if(!f||isSceneTelemetry(f)||f.scope!=='current'||!['genesis','anima'].includes(f.kind))continue;
  const p=verifyEvidenceBundle(f,map);if(!p){if(mutableSlot(f))staleSlots.add(f.slot);continue}
  const item={f,index:p[0].number};
  if(mutableSlot(f))slotRecords.push(item);
  if(f.hidden||f.knows?.length||memory.evidenceConfig?.[f.kind]===false)continue;
  active.push(item);
 }
 const latest=new Map(),conflicted=new Set();
 for(const item of slotRecords){
  const old=latest.get(item.f.slot);
  if(!old||old.index<item.index){latest.set(item.f.slot,item);conflicted.delete(item.f.slot)}
  else if(old.index===item.index&&(old.f.text!==item.f.text||!!old.f.historyOnly!==!!item.f.historyOnly||old.f.lifecycle!==item.f.lifecycle||!!old.f.hidden!==!!item.f.hidden))conflicted.add(item.f.slot);
 }
 const aliases=new Map(),entitiesById=new Map();
 for(const e of registry){
  if(!e?.id||!e.source)continue;const hit=map.get(e.source.id);
  if(!hit||hit.hash!==e.source.hash||!eligibleEvidenceRow(hit.row)||typeof e.quote!=='string'||!e.quote.trim()||!str(hit.row.mes).includes(e.quote)||!validStoredNominaProjection(hit.row,e))continue;
  entitiesById.set(e.id,e);
  for(const a of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
   const k=phrase(a);if(k.trim().length<2)continue;
   if(!aliases.has(k))aliases.set(k,new Set());aliases.get(k).add(e.id);
  }
 }
 // Same ambiguity-aware name forms as recall. The longer live segment is
 // used for participant names only, not general lexical expansion.
 const nameIndex=nominaSearchNames([...entitiesById.values()]);
 for(const [id,forms] of nameIndex)for(const name of forms){const k=phrase(name);if(!aliases.has(k))aliases.set(k,new Set([id]));}
 const anchorPhrase=phrase(anchor),participantPhrase=phrase(participantText),names=new Map();
 for(const [id,forms] of nameIndex)if(forms.some(n=>participantPhrase.includes(phrase(n))))names.set(id,forms.map(phrase));
 const eligible=active.filter(item=>{
  const {f}=item;if(f.historyOnly)return false;
  if(mutableSlot(f)&&(staleSlots.has(f.slot)||latest.get(f.slot)!==item||conflicted.has(f.slot)))return false;
  if(location&&sceneSlot(f))return false;
  return ['obligation','relationship','object','condition','event','world','location','time','weather','scene','atmosphere'].includes(f.category)||mutableSlot(f);
 });
 // Source and lifecycle validation above remains mandatory, even for hidden
 // or superseded slots. Only selectable facts need lexical expansion.
 for(const item of eligible){item.terms=terms(item.f.text);item.phrase=phrase(item.f.text)}
 const at=terms(anchor),df=new Map();
 for(const item of eligible)for(const t of item.terms)df.set(t,(df.get(t)??0)+1);
 const nameTerms=new Set([...aliases.keys()].flatMap(k=>[...terms(k)]));
 const entityIdsOf=item=>{const fp=item.phrase;return [...new Set([...aliases].filter(([k,ids])=>ids.size===1&&fp.includes(k)).map(([,ids])=>[...ids][0]))]};
 const scored=[];
 for(const item of eligible){
  const {f}=item;
  const overlap=shared(at,item.terms),fp=item.phrase;
  const entityIds=[...names].filter(([,ks])=>ks.some(k=>fp.includes(k))).map(([id])=>id);
  const distinct=overlap.filter(t=>t.length>=6&&(df.get(t)??0)<=2);
  // An entity name by itself is not a reason to resurrect every obligation.
  const other=overlap.filter(t=>!nameTerms.has(t));
  const rare=distinct.some(t=>!nameTerms.has(t));
  // Two unambiguous participants are a useful cue for their relationship;
  // one name alone still cannot resurrect a ledger of unrelated promises.
  const pair=f.category==='relationship'&&entityIds.length>=2;
  if(other.length<2&&!rare&&!(entityIds.length&&other.length)&&!pair)continue;
  const score=other.length*2+(rare?3:0)+Math.min(2,entityIds.length)*2+(f.kind==='anima'?2:0)+(f.category==='obligation'?1:0)+(pair?2:0);
  scored.push({...item,score,entityIds});
 }
 scored.sort((a,b)=>b.score-a.score||b.index-a.index||String(a.f.id).localeCompare(String(b.f.id)));
 const direct=scored.slice(0,3),directIds=new Set(direct.map(x=>x.f.id)),eligibleById=new Map(eligible.map(x=>[x.f.id,x]));
 // One bounded hop, never recursively expand inferred associations. Every
 // endpoint and the link witness must be verified, public and current-scope.
 // Contradiction and revelation edges are not automatic retrieval cues.
 const associations=new Map();
 const offer=(item,score,kind)=>{if(!item||directIds.has(item.f.id))return;const old=associations.get(item.f.id);if(!old||old.score<score)associations.set(item.f.id,{...item,score,association:kind})};
 for(const link of (Array.isArray(memory?.memoryLinks)?memory.memoryLinks:[]).slice(0,1000)){
  if(!['related','causes','resolves'].includes(link?.kind))continue;
  const a=eligibleById.get(link.from),b=eligibleById.get(link.to),w=eligibleById.get(link.evidence);
  if(!a||!b||!w||a===b)continue;
  if(!reviewedLinkProof(link,a.f,b.f,w.f,map))continue;
  if(link.kind!=='related'&&(a.index>b.index||w.index<b.index))continue;
  if(link.kind==='resolves'&&a.f.category!=='obligation')continue;
  if(directIds.has(a.f.id))offer(b,12,'verified-link');
  if(directIds.has(b.f.id))offer(a,12,'verified-link');
 }
 // A lexical bridge needs both an unambiguous shared identity and a rare
 // non-name term. It is a search hint only, never a new stored relationship.
 const identities=new Map(eligible.map(x=>[x.f.id,entityIdsOf(x)]));
 for(const seed of direct){
  const ids=identities.get(seed.f.id);if(!ids.length)continue;
  for(const item of eligible){
   if(directIds.has(item.f.id)||!identities.get(item.f.id).some(id=>ids.includes(id)))continue;
   const rare=shared(seed.terms,item.terms).filter(t=>t.length>=6&&!nameTerms.has(t)&&(df.get(t)??0)<=3);
   if(rare.length)offer(item,5+Math.min(3,rare.length),'identity-and-cue');
  }
 }
 // Construct ephemeral motif edges between independent verified sources.
 // Require literal motif evidence on each endpoint and identical unambiguous
 // participant identities. Generated emotional labels alone are not proof.
 const motifs=new Map(),fingerprints=new Map();
 const exactIdentity=value=>{const ids=aliases.get(phrase(value));return ids?.size===1?[...ids][0]:null};
 const groundedPair=(pair,item)=>[pair?.en,pair?.ru].filter(Boolean).map(phrase).filter(p=>p.trim()&&phrase(item.f.quote).includes(p));
 for(const item of eligible){
  if(!item.f.resonance)continue;
  const checked=cleanMnemonic(item.f.resonance,item.f).value;
  if(!checked)continue;
  for(const motif of checked.motifs??[]){
   const ids=motif.participants.map(exactIdentity);
   if(ids.some(id=>!id)||new Set(ids).size!==ids.length||!ids.every(id=>identities.get(item.f.id).includes(id))||!groundedPair(motif,item).length)continue;
   const key=JSON.stringify([motif.role,phrase(motif.en),phrase(motif.ru),[...ids].sort()]);
   if(!motifs.has(key))motifs.set(key,[]);
   motifs.get(key).push(item);
  }
  for(const fp of checked.fingerprints??[]){
   const actor=exactIdentity(fp.actor),target=fp.target?exactIdentity(fp.target):null;
   if(!actor||fp.target&&!target||!names.has(actor)||target&&!names.has(target)||!identities.get(item.f.id).includes(actor)||target&&!identities.get(item.f.id).includes(target))continue;
   // Only explicit source wording of an emotional trigger or outward action
   // can activate recall. Inward labels never become new psychological facts.
   for(const pair of [fp.trigger,fp.outward]){
    if(!pair)continue;
    for(const p of groundedPair(pair,item))if(anchorPhrase.includes(p))fingerprints.set(item.f.id,item);
   }
  }
 }
 let motifEdges=0;
 for(const group of motifs.values()){
  const unique=new Set(group.map(x=>x.f.source.id));if(unique.size<2||group.length>32)continue;
  motifEdges+=group.length;
  for(const seed of group.filter(x=>directIds.has(x.f.id)))for(const item of group){
   if(seed.f.source.id!==item.f.source.id)offer(item,11,'motif-constellation');
  }
 }
 for(const item of fingerprints.values())offer(item,10,'emotional-echo');
 // Upcoming public commitments can be recalled only on the explicit story
 // calendar and for a currently named, unambiguous participant. No deadline
 // infers completion; relative or ambiguous dates do not trigger this path.
 if(day!==null&&names.size)for(const item of eligible){
  const {f}=item;if(f.kind!=='anima'||f.category!=='obligation'||!mutableSlot(f)||f.lifecycle||!identities.get(f.id).some(id=>names.has(id)))continue;
  const due=obligationDay(f);if(due===null||due<day||due-day>2)continue;
  offer(item,18-(due-day)*2,'upcoming-obligation');
 }
 // Memory inertia is derived from the actual adjacent scene, never persisted.
 // It expires when the adjacent source drops out of the bounded reader window.
 // Require a shared unambiguous identity AND a rare non-name cue in that scene.
 if(previous&&names.size){
  const priorPhrase=phrase(previous.prose),priorTerms=terms(previous.prose);
  const continuing=new Set([...names].filter(([id])=>[...aliases].some(([k,ids])=>ids.size===1&&ids.has(id)&&priorPhrase.includes(k))).map(([id])=>id));
  for(const item of eligible){
   if(!identities.get(item.f.id).some(id=>continuing.has(id)))continue;
   const rare=shared(priorTerms,item.terms).filter(t=>t.length>=6&&!nameTerms.has(t)&&(df.get(t)??0)<=2);
   if(rare.length)offer(item,8+Math.min(2,rare.length),'scene-inertia');
  }
 }
 // A delegated continuation can reach the next scheduled scene before it
 // appears in prose. Keep tomorrow's reviewed commitments as search cues,
 // not as current events, and never seed from hidden or closed assertions.
 const upcoming=prospective&&day!==null?eligible.filter(({f})=>{
  if(f.kind!=='anima'||f.category!=='obligation'||!mutableSlot(f)||f.lifecycle||f.uncertainty||f.sourceMode||f.sourceBasis||f.unconfirmedKnows?.length)return false;
  const due=obligationDay(f);if(due===null||due<day||due>day+1)return false;
  const ids=identities.get(f.id)??[];return !names.size||!ids.length||ids.some(id=>names.has(id));
 }).sort((a,b)=>obligationDay(a.f)-obligationDay(b.f)||b.index-a.index||String(a.f.id).localeCompare(String(b.f.id))).slice(0,2).map(({f})=>({id:f.id,text:head(strip(f.text),320)})):[];
 const linked=[...associations.values()].sort((a,b)=>b.score-a.score||b.index-a.index||String(a.f.id).localeCompare(String(b.f.id))).slice(0,1);
 const items=[...direct.slice(0,3-linked.length),...linked].map(x=>({id:x.f.id,text:head(strip(x.f.text),220),kind:x.f.kind,category:x.f.category}));
 // Only add aliases for unambiguous identities actually named in the current scene.
 const entities=[...names.keys()].slice(0,4).flatMap(id=>{const e=entitiesById.get(id);return e?[head([e.en,e.ru].filter(Boolean).join(' '),100)]:[]});
 return {items,entities,eligible:eligible.length,associated:linked.filter(x=>['verified-link','identity-and-cue','motif-constellation','emotional-echo'].includes(x.association)).length,associationKinds:linked.map(x=>x.association),anticipated:linked.filter(x=>x.association==='upcoming-obligation').length,inertia:linked.filter(x=>x.association==='scene-inertia').length,motifEdges,emotional:linked.filter(x=>x.association==='emotional-echo').length,prospective:upcoming};
}
// Source-local carryover; never persist selected memories across branches.
export function continuityCues(items,draft='',anchor=''){
 if(discontinuity.test(str(draft).replaceAll('\u2800',' '))||items[0]?.discontinuity)return [];
 const out=[],seen=new Set(),current=norm(anchor);
 for(let i=1;i<Math.min(items.length,6);i++){
  const item=items[i];if(item.discontinuity)break;
  const text=tail(publicRecap(item.prose),360);
  if(terms(text).size<2||current.includes(norm(text))||seen.has(norm(text)))continue;
  seen.add(norm(text));out.push({text,age:i,weight:Math.pow(.62,i)});
  if(out.length>=4)break;
 }
 return out;
}
export function buildAstralFocus(rows,draft='',memory=null){
 const {items,boundary,examined,previous,day}=takeScene(Array.isArray(rows)?rows:[]);
 const newest=items[0],lastNPC=items.find(x=>!x.user);
 // A swipe/reply has an empty composer, but its final saved user turn
 // is still the actual request. Do not replace that cue with the previous NPC.
 const savedUser=!str(draft).trim()&&newest?.user===true;
 const user=head(savedUser?newest.participantText:strip(draft),480);
 // The Psyche exclusion gate needs the actual saved user sentence as well.
 // A word like "hidden" can exclude this sentence from public search cues;
 // it still constrains optional recall but never promotes a private fact.
 const psycheUser=head(savedUser?newest.prose:strip(draft),480);
 const location=items.find(x=>x.header.location)?.header.location??'';
 const activeHeader=items.find(x=>x.header.location||x.header.atmosphere)?.header??{};
 const scene=[activeHeader.location,activeHeader.atmosphere].filter(Boolean).join(' · ');
 const npc=tail(lastNPC?.prose,550),newestUser=newest?.user?tail(newest.prose,280):'';
 const anchor=[user,npc,newestUser,scene].filter(Boolean).join('\n');
 const at=terms(anchor),prior=[];
 // Prefer short overlapping clauses from earlier turns in the same observed location.
 for(const item of items.slice(0,6)){
  const candidates=[...str(item.recap).split(/[\n!?;]+|\.(?=\s|$)/u),...str(item.prose).split(/[\n!?;]+|\.(?=\s|$)/u)].map(x=>head(x,180)).filter(meaningful);
  let best=null;for(const c of candidates){if(anchor.includes(c))continue;const hit=shared(at,terms(c));const score=hit.length;if(score>0&&(!best||score>best.score))best={text:c,score}}
  if(best&&!prior.some(x=>x.text===best.text))prior.push(best);
 }
 prior.sort((a,b)=>b.score-a.score);
 const draftShift=discontinuity.test(str(draft).replaceAll('\u2800',' '))||!!(savedUser&&newest.discontinuity);
 const calendarDay=draftShift?null:day;
 const participantText=[strip(draft),...items.slice(0,3).map(x=>x.participantText)].filter(Boolean).join('\n');
 // Regeneration removes the assistant variant and leaves its originating user
 // turn in history, with an empty draft. Preserve the same delegated cue as send.
 const draftText=String(draft).trim();
 const delegated=draftText==='.'||(!draftText&&newest?.user===true&&newest.prose.trim()==='.');
 const focused=verifiedFocusFacts(memory,rows,anchor,location,{previous,day:calendarDay,participantText:draftShift?strip(draft):participantText,prospective:!draftShift&&delegated}),lines=[];
 // Direct user/NPC cues first for lexical shortlist; newest cues last for precision windows.
 const add=s=>{s=str(s).trim();if(s&&!lines.includes(s))lines.push(s)};
 add(user);add(scene);add(npc);add(newestUser);
 for(const cue of focused.prospective)add(cue.text);
 for(const name of focused.entities)add(name);
 for(const fact of focused.items)add(fact.text);
 for(const item of prior.slice(0,3))add(item.text);
 if(!lines.length&&lastNPC)add(tail(lastNPC.prose,550));
 // Keep query compact and deterministic; never append the entire archive.
 const query=lines.join('\n').slice(0,3000);
 const continuity=continuityCues(items,draft,anchor);
 // Only the adjacent, observed NPC turn may supply a second archive cue.
 // Do not use synthetic hints, other scenes or a second older user turn.
 const archiveMove=/(?:^|\n)\s*(?:\*{0,2}\s*)?[\[({<]\s*(?:LOCATION CHANGE|TIME OF DAY CHANGE)(?=[\s:·\]})>])/imu.test(savedUser?newest.participantText:str(draft));
 const archiveNpcCue=!draftShift&&!archiveMove&&meaningful(user)&&lastNPC&&items[savedUser?1:0]===lastNPC?npc:'';
 return {query,continuity,archiveNpcCue,delegated:!draftShift&&delegated,psycheCue:meaningful(psycheUser)?psycheUser:(draftShift?'':npc),archivePlanAllowed:!draftShift&&!archiveMove,continuum:{sceneKey:!draftShift&&calendarDay!==null&&location?JSON.stringify([calendarDay,norm(location)]):'',discontinuity:draftShift||!!newest?.discontinuity},denseCues:{primary:meaningful(user)?user:(draftShift?'':npc),background:draftShift?[]:[...focused.prospective.map(x=>x.text),scene,npc,newestUser].filter(Boolean)},calendar:{day:calendarDay,anchor},sceneText:[strip(draft),...items.map(x=>x.participantText)].filter(Boolean).join('\n'),diagnostics:{version:9,continuityCues:continuity.length,rows:items.length,examined,sceneBoundary:boundary,header:!!location,entities:focused.entities.length,factHints:focused.items.length,associatedHints:focused.associated,associationKinds:focused.associationKinds,anticipatedHints:focused.anticipated,prospectiveHints:focused.prospective.length,inertiaHints:focused.inertia,motifNodes:focused.motifEdges,emotionalHints:focused.emotional,storyDateKnown:calendarDay!==null,priorCues:Math.min(3,prior.length),characters:query.length}};
}

// Only the isolated compiler owns a read-only IPC snapshot across Awakening
// and prompt compilation. Never retain this session for subsequent jobs.
export function createAstralFocusSession(build=buildAstralFocus){
 let latest=null;
 return (rows,draft='',memory=null)=>{
  if(latest&&latest.rows===rows&&latest.draft===draft&&latest.memory===memory)return latest.focus;
  const focus=build(rows,draft,memory);latest={rows,draft,memory,focus};return focus;
 };
}
