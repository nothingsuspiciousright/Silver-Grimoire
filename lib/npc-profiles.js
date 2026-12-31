// Character profiles are source-bound Anima facets, not authored cards.
// The existing evidence ledger/auditor remains authoritative. No provider I/O.
import {sceneMarkerMatches} from '../public/scene-markers.js';
import {recapEnvelope,annotationLines} from './recap-envelope.js';
import {primaryProse} from './audit-source-packet.js';
import {restoreDisplayQuote} from './auxiliary-display-spaces.js';
import {selectedEvidenceRow} from './source-selection.js';
import {audienceProjection} from './knowledge-projection.js';
import {verifyEvidenceBundle,evidenceRowMap} from './evidence-sources.js';
import {nominaSearchNames,searchNameKey,matchedSearchNames} from './nomina-search.js';
import {psycheTemporalSegments} from './psyche-marker-hints.js';
import {sourceTimeline} from './world-pulse/source-timeline.mjs';
import {nominaProof,validatedNominaAliases,timelineNominaEntities} from './nomina.js';
const facets=new Set(['appearance','temperament','voice','habit','history','skill','motive','relationship','origin']);
const norm=s=>String(s??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim();
const nameKey=s=>norm(s).toLocaleLowerCase('en-US');
const keyOK=s=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(s);
const labelOK=s=>typeof s==='string'&&norm(s).length>=1&&norm(s).length<=80&&!/[<>\[\]\r\n]/u.test(s);
const eligible=r=>selectedEvidenceRow(r)&&!r.is_system&&!r.is_hidden&&r.extra?.type!=='narrator'&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true;
export const PROFILE_RULES=' Record newly established durable NPC characterization in the existing SC_MEMORY, before ECHO, at most four meaningful new facets per turn. Check secondary and background NPCs too, especially the first substantive contact with a named person: a phone call, letter, radio exchange or direct introduction counts even when the NPC is offscreen and another plot dominates. Prefer one source-supported role, established expertise or distinctive way of speaking over skipping a new contact. A concrete first interaction may be recorded as such; do not invent a lasting trait. A remote voice does not establish appearance or unseen behavior. PROFILE {"source":"self","owner":"exact established NPC name","observer":"current player character name","basis":"observed","facet":"temperament","aspect":"stable-topic-key","text":"Exact owner name followed by one supported concise English assertion","quote":"exact original contiguous source passage","hidden":true,"knows":[],"scope":"current"}. self or previous_user. Facets appearance/temperament/voice/habit/history/skill/motive/relationship/origin. Player-view only: observer is the actual player character; basis observed (player personally witnessed), learned (a source disclosed it to the player), or impression (only the player’s own explicit expressed/user-written view). Never include inaccessible NPC thoughts, cutaways unseen by the player, or inferred player feelings; model-written narrator knowledge is not player knowledge. Leave all unknown fields absent; never invent biography, appearance, skills, motive, likes, fears or canon status to fill a profile. Record enduring traits only if explicit or demonstrated by distinct recurring behavior; describe a single action as an experience, not a stable personality. Use appearance only enduring features or actual lasting changes, not current clothing or pose. Record voice/gestures, creative techniques (habit/voice aspect creative-diary/letter/note/poem/drawing/speech), values, actual abilities and limitations, history, stable goals and specific relationship patterns grounded in original scenes. For relationship facets use a distinct aspect per counterpart and topic, not a global temperament label. Recognize development without freezing a character: reuse the same aspect when evidence actually changes the same trait; do not treat fleeting emotions or one different action as transformation. Origin canon/original only if expressly established; otherwise no entry. Never profile the player character or assume NPC thoughts. Use exact same established owner label; no guessing identity, titles or aliases. Scope current only; omit in dreams, alternate scenes, uncertain chronology or flashbacks. Hidden if any detail is private or audience uncertain; knows actual confirmed holders only. Public hidden:false/knows:[] only explicitly open/observable details; narration does not establish anyone’s individual knowledge. No quota, no repeats, no extra block.';
export const PROFILE_AUDIT=' NPC PROFILE (Anima condition:profile): each facet is ONE sourced portrait from the named player observer, not objective omniscience. Verify the player actually observed/learned this content, including directly heard calls or personally received correspondence; a remote conversation supports only what was heard or explicitly disclosed, not unseen appearance, private thoughts or separate cutaways; an impression must be explicit player-authored evidence and remain an impression. Do not approve private character knowledge withheld from the player. Verify exact original source, named owner and scope; omit unknown details and do not infer player psychology or canon origin. Character history, reputation, reported beliefs, enduring appearances, preferences, speech patterns and demonstrated skills are distinct. A single transient mood/action or unfulfilled wish does not establish a durable trait. For a stable pattern require explicit established statement or distinct supporting original behaviors; verify actual lasting changes to an existing facet, not repetition or a different situation. Retain past values as history, not erased personality. Respect per-claim privacy and actual recipients, especially personal history and motives. For a restricted profile, when the original proves the observer knows the claim, use the exact observer label encoded in the profile slot (provided as profileObserver), with original permission proof, not a translated or expanded alias. A uniquely verified bilingual owner pair is one identity even if a previous slot used the other registered spelling; never infer awareness or reject solely for that spelling difference. No invented identity or alias. If unsupported quarantine; do not fill missing facets. For any narrowed or changed facet, begin replacement with the exact owner name from the candidate text (which may use a different registered language than the encoded slot); do not replace it with a surname, pronoun, title or other person. For a changed previously reviewed facet return replacement (use the supported candidate text verbatim if unchanged) and stateProof:{message,quote} citing the original state/change, never a recap or marker.';
// Exact bilingual spellings from a reviewed registry are one owner, never
// arbitrary translations, nicknames, or shared first names. Fail closed if
// either spelling belongs to a competing card.
export function verifiedProfileEntities(entities,map,timeline){
 return timelineNominaEntities(entities,map,timeline).filter(e=>{
  if(e.canonicalByUser===true&&!e.source)return true;
  const hit=map.get(e.source?.id);
  if(!hit||hit.hash!==e.source.hash||!selectedEvidenceRow(hit.row)||timeline.changes.size&&!timeline.current[hit.index]||!e.nominaProof)return false;
  return !!nominaProof(hit.row,{en:e.en,ru:e.ru,quote:e.quote,ruQuote:e.nominaProof.ruQuote});
 }).map(e=>({...e,verifiedShortAliases:validatedNominaAliases(e,map,timeline).aliasProofs.filter(v=>v.shortPair).map(v=>v.name)}));
}
function ownerIdentity(owner,entities){
 const n=nameKey(owner),matches=entities.filter(e=>[e.en,e.ru,...(e.verifiedShortAliases??[])].some(x=>nameKey(x)===n));
 if(matches.length>1)return null;
 const entity=matches[0],names=entity?[entity.en,entity.ru,...(entity.verifiedShortAliases??[])].filter(labelOK).map(norm):[norm(owner)];
 const labels=new Set(names.map(nameKey));
 if(entities.some(e=>e!==entity&&[e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])].some(x=>labels.has(nameKey(x)))))return null;
 return {canonical:entity?norm(entity.en||entity.ru):norm(owner),names,labels};
}
function ownerLabel(owner,entities){return ownerIdentity(owner,entities)?.canonical??null;}
const encoded=s=>Buffer.from(nameKey(s),'utf8').toString('base64url');
export function profileSlot(owner,observer,facet,aspect){return 'condition:profile:'+encoded(owner)+':'+encoded(observer)+':'+facet+':'+aspect;}
export function profileParts(f){
 const m=/^condition:profile:([A-Za-z0-9_-]{1,180}):([A-Za-z0-9_-]{1,180}):([a-z]+):([a-z][a-z0-9-]{0,39})$/.exec(f?.slot??'');
 if(!m||!facets.has(m[3]))return null;
 try{const owner=Buffer.from(m[1],'base64url').toString('utf8'),observer=Buffer.from(m[2],'base64url').toString('utf8');if(!labelOK(owner)||!labelOK(observer)||encoded(owner)!==m[1]||encoded(observer)!==m[2])return null;return {id:m[1]+':'+m[2],owner,observer,facet:m[3],aspect:m[4]}}catch{return null}
}
export const isProfileSlot=f=>!!profileParts(f);
// A recovered profile uses its immutable encoded owner/observer slot.
// Restore absent legacy owner metadata from the original canonical proposal;
// a valid audit may put a time phrase before the name, or use an unambiguous
// surname as the subject. Prefix the canonical owner without rewriting the
// audited meaning. Never infer an owner from general pronouns or a different
// person's name, and never accept an ambiguous surname.
// A canonical key is used only to compare profile facets. The stored
// record, source, audience and fingerprint remain untouched.
export function canonicalProfileSlot(slot,entities=[]){
 const p=profileParts({slot}),owner=p&&ownerIdentity(p.owner,entities);
 return owner?profileSlot(owner.canonical,p.observer,p.facet,p.aspect):slot;
}
export function restoreProfileOwner(original,reviewed,{entities=[],records=[]}={}){
 const p=profileParts(reviewed),before=profileParts(original);if(!p||!before||original.slot!==reviewed.slot)return null;
 const identity=ownerIdentity(p.owner,entities);if(!identity)return null;
 const boundary=(s)=>!s||/^[\s:,.!?;’']/u.test(s);
 function prefix(value){
  const text=norm(value),key=nameKey(text);
  const n=[...identity.labels].sort((a,b)=>b.length-a.length).find(n=>key.startsWith(n)&&boundary(key.slice(n.length)));
  return n?text.slice(0,n.length):null;
 }
 const originalPrefix=prefix(original.text),owner=norm(original.profileOwner??originalPrefix);
 // The original language is authoritative for the display label. Its
 // bilingual slot may have been encoded in the other registered language.
 if(!originalPrefix||!identity.labels.has(nameKey(owner)))return null;
 if(reviewed.profileOwner&&!identity.labels.has(nameKey(reviewed.profileOwner)))return null;
 const text=norm(reviewed.text),key=nameKey(text);
 if(prefix(text))return {...reviewed,profileOwner:owner};
 const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const subject=n=>new RegExp('(?:^|[,;:]\\s*)'+escape(n)+'(?=\\s|[’\':])','u').test(key);
 const fullSubject=[...identity.labels].some(subject);
 const surnames=[...identity.labels].map(n=>n.split(' ')).filter(n=>n.length>1&&n.at(-1).length>=3).map(n=>n.at(-1));
 const safeSurname=surnames.some(surname=>subject(surname)&&!entities.some(e=>{
  const names=[e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])].map(nameKey).filter(Boolean);
  return !names.some(n=>identity.labels.has(n))&&names.some(n=>n===surname||n.split(' ').at(-1)===surname);
 })&&!records.map(r=>nameKey(r.profileOwner??profileParts(r)?.owner)).some(n=>n&&!identity.labels.has(n)&&(n===surname||n.split(' ').at(-1)===surname)));
 if(!fullSubject&&!safeSurname)return null;
 return {...reviewed,profileOwner:owner,text:owner+': '+text,auditRevision:{...reviewed.auditRevision,profileOwnerCanonicalized:true}};
}

const displayOwner=(f,p)=>{const words=p.owner.split(' ').length,part=String(f.text??'').trim().split(/\s+/).slice(0,words).join(' ');return nameKey(part)===p.owner?part:p.owner};
const temporal=rows=>psycheTemporalSegments(rows,{transitionRowsUnknown:true,meanwhileSameTimeline:true});
function playerSceneQuote(row,quote){
 if(row.is_user)return true;
 const prose=primaryProse(row),at=prose.indexOf(quote);
 if(at<0)return false;
 // A cutaway is reader-visible but not established player perception.
 // Only explicit line-start headings, not quoted strings or incidental words.
 let cutaway=false;
 for(const m of sceneMarkerMatches(prose,/(?:^|\n)\s*\[MEANWHILE(?:[ \u2800]*[-–—:]?[ \u2800]*(END))?[^\]\r\n]*\]/giu)){
  if(m.index>=at)break;
  cutaway=!m[1];
 }
 return !cutaway;
}
export function profileMarkers(entries,entities=[]){
 const result=[],seen=new Set();
 for(let i=0;i<entries.length;i++){
  const entry=entries[i],r=entry?.row,env=recapEnvelope(r?.mes);
  if(!eligible(r)||r.is_user||!env?.notes||env.noteError||temporal([r])[0]===null)continue;
  let count=0;
  for(const line of annotationLines(env)){
   if(count>=4||!/^PROFILE[ \u2800]+\{/u.test(line))continue;
   let m;try{m=JSON.parse(line.slice(7).trim())}catch{continue}
   if(!m||!['self','previous_user'].includes(m.source)||m.scope!=='current'||!labelOK(m.owner)||!labelOK(m.observer)||!['observed','learned','impression'].includes(m.basis)||!facets.has(m.facet)||!keyOK(m.aspect)||typeof m.text!=='string'||!m.text.trim()||m.text.length>350||typeof m.quote!=='string'||!m.quote.trim()||m.quote.length>1000||typeof m.hidden!=='boolean'||!Array.isArray(m.knows)||m.knows.length>12||m.knows.some(n=>!labelOK(n)))continue;
   const prev=entries[i-1],source=m.source==='self'?entry:prev;
   if(!eligible(source?.row)||m.source==='previous_user'&&(!source.row.is_user||source.message!==entry.message-1)||temporal([source.row])[0]===null)continue;
   const player=r.extra?.generation_identity?.user??(prev?.row?.is_user?prev.row.name:'');
   if(!player||nameKey(player)!==nameKey(m.observer)||nameKey(player)===nameKey(m.owner)||m.basis==='impression'&&!source.row.is_user)continue;
   const owner=ownerLabel(m.owner,entities);if(!owner||player&&nameKey(owner)===nameKey(ownerLabel(player,entities)))continue;
   if(!nameKey(m.text).startsWith(nameKey(m.owner)+' '))continue;
   // Source-locator validation, not semantic certification. Exact original only.
   const quote=restoreDisplayQuote(primaryProse(source.row),m.quote,{normalized:true});
   if(quote===null||!playerSceneQuote(source.row,quote))continue;
   const text=norm(m.text),slot=profileSlot(owner,player,m.facet,m.aspect);
   if(slot.length>240||!profileParts({slot})||m.facet==='origin'&&!/\bis (?:an? )?(?:original|canon(?:ical)?) character\b/i.test(text))continue;
   const hidden=m.hidden||m.knows.length>0||m.basis==='impression';
   if(hidden&&!m.knows.some(n=>nameKey(n)===nameKey(player)))continue;
   const obj={kind:'anima',category:'condition',scope:'current',slot,text,message:source.message,quote,due:'',profileBasis:m.basis,profileOwner:norm(m.owner),hidden,knows:hidden?[...new Set(m.knows)]:[]};
   const k=JSON.stringify([source.message,slot,quote,text]);if(seen.has(k))continue;seen.add(k);count++;result.push(obj);
  }
 }
 return result;
}
// Re-entering an explicitly named, selected branch restores its own
// portrait. Other ambiguity still splits a branch's local temporal history;
// dreams, flashbacks, mixed transition rows remain ineligible.
export function currentProfileFacts(facts,rows,playerName=null,timeline=sourceTimeline(rows)){
 if(!facts.some(isProfileSlot))return facts;
 const segments=temporal(rows),index=evidenceRowMap(rows);
 const eras=new Map();let branch='main',previousSegment=0;
 const named=segments.map((segment,i)=>{
  if(timeline.changes.has(i)){
   branch=timeline.changes.get(i);previousSegment=null;
   return null;
  }
  if(segment===null){
   // Keep existing fail-closed splits across a disputed swipe or
   // unverifiable branch annotation, even if a valid branch switch
   // immediately follows the ambiguity.
   const row=rows[i];
   if(!selectedEvidenceRow(row)||!row.is_user&&/<!--SC_WORLD_DELTA\s+[\s\S]*?"op"\s*:\s*"BRANCH"/u.test(row.mes??'')){
    eras.set(branch,(eras.get(branch)??0)+1);previousSegment=null;
   }
   return null;
  }
  if(previousSegment!==null&&segment!==previousSegment)eras.set(branch,(eras.get(branch)??0)+1);
  previousSegment=segment;
  return timeline.branches[i]===branch?JSON.stringify([branch,eras.get(branch)??0]):null;
 });
 const active=JSON.stringify([timeline.branch,eras.get(timeline.branch)??0]);
 const inheritedSegments=new Map();if(timeline.forks?.size)for(let i=0;i<named.length;i++)if(timeline.current[i]&&timeline.branches[i]!==timeline.branch&&named[i])inheritedSegments.set(timeline.branches[i],named[i]);
 const onPath=at=>Number.isInteger(at)&&(named[at]===active||(timeline.current?.[at]===true&&named[at]&&inheritedSegments.get(timeline.branches[at])===named[at]));
 const player=playerName||[...rows].reverse().map(r=>r.extra?.generation_identity?.user??(r.is_user?r.name:null)).find(Boolean);
 return facts.filter(f=>!isProfileSlot(f)||(!player||profileParts(f).observer===nameKey(player))&&(!f.hidden||(f.knows??[]).some(n=>nameKey(n)===profileParts(f).observer))&&onPath(index.get(f.source?.id)?.index)&&(f.support??[]).every(x=>onPath(index.get(x.source?.id)?.index)));
}
export function inspectNpcProfiles(state,rows){
 const map=evidenceRowMap(rows),verified=(state.facts??[]).filter(f=>verifyEvidenceBundle(f,map)),guarded=audienceProjection(verified,rows).facts,all=guarded.filter(isProfileSlot),entities=verifiedProfileEntities(state.entities??[],map,sourceTimeline(rows)),current=new Set(currentProfileFacts(all,rows).filter(f=>!f.historyOnly&&!f.uncertainty).map(f=>f.id));
 const groups=new Map(),latest=new Map(),latestPrivate=new Map(),observerLabels=new Map(rows.flatMap(r=>[r.extra?.generation_identity?.user,r.is_user?r.name:null]).filter(Boolean).map(n=>[nameKey(n),n]));
 for(const f of all)if(current.has(f.id)){
  const slot=canonicalProfileSlot(f.slot,entities),k=JSON.stringify([slot,f.hidden,[...(f.knows??[])].sort()]),at=map.get(f.source.id).index;
  if(f.hidden)latestPrivate.set(slot,Math.max(latestPrivate.get(slot)??-1,at));
  const old=latest.get(k);if(!old||at>old.at)latest.set(k,{at,ids:[f.id]});else if(at===old.at)old.ids.push(f.id);
 }
 const activeById=new Map(all.map(f=>[f.id,f]));
 const liveIds=new Set([...latest.values()].filter(x=>x.ids.length===1).flatMap(x=>x.ids).filter(id=>{const f=activeById.get(id);const slot=canonicalProfileSlot(f.slot,entities);return f.hidden||!(latestPrivate.has(slot)&&latestPrivate.get(slot)>=map.get(f.source.id).index)}));
 const disputed=new Set([...latest.values()].filter(x=>x.ids.length>1).flatMap(x=>x.ids));
 const insert=(f,status,message)=>{
  const p=profileParts({slot:canonicalProfileSlot(f.slot,entities)});if(!p)return;
  let group=groups.get(p.id);
  if(!group){group={id:p.id,name:entities.find(e=>nameKey(e.en||e.ru)===p.owner)?.ru||displayOwner(f,p),perspective:observerLabels.get(p.observer)??p.observer,origin:'unknown',facets:[]};groups.set(p.id,group)}
  if(p.facet==='origin'&&status==='current'&&!f.hidden){if(/\bis (?:an? )?original character\b/i.test(f.text))group.origin='original';else if(/\bis (?:an? )?canon(?:ical)? character\b/i.test(f.text))group.origin='canon'}
  group.facets.push({facet:p.facet,key:p.aspect,text:f.text,basis:f.profileBasis??'learned',status,hidden:f.hidden===true,knows:status==='unreviewed'?[]:f.knows??[],...(status==='unreviewed'?{declaredKnows:f.knows??[]}:{}),message,quote:f.quote});
 };
 for(const f of all){const at=map.get(f.source.id).index;insert(f,liveIds.has(f.id)?'current':f.uncertainty||disputed.has(f.id)?'uncertain':'historical',at+1)}
 const entries=rows.map((row,i)=>({message:i+1,row}));
 const known=new Set(all.map(f=>JSON.stringify([canonicalProfileSlot(f.slot,entities),map.get(f.source.id).index+1,f.quote])));
 for(const f of (state.candidates??[]).filter(f=>isProfileSlot(f)&&verifyEvidenceBundle(f,map))){const at=map.get(f.source.id).index+1;const k=JSON.stringify([canonicalProfileSlot(f.slot,entities),at,f.quote]);if(!known.has(k)){insert(f,'unreviewed',at);known.add(k)}}
 for(const f of profileMarkers(entries,entities)){const k=JSON.stringify([canonicalProfileSlot(f.slot,entities),f.message,f.quote]);if(!known.has(k)){insert(f,'unreviewed',f.message);known.add(k)}}
 // Seed old profiles from already approved original biographical/condition
 // and relationship assertions with an exact independently registered actor.
 // These are explicitly historical context, not inferred current personality.
 const players=new Set(rows.flatMap(r=>[nameKey(r.extra?.generation_identity?.user),r.is_user?nameKey(r.name):'']).filter(Boolean));
 for(const f of guarded){
  if(isProfileSlot(f)||!['condition','other','relationship'].includes(f.category)||!['current','meanwhile'].includes(f.scope)||f.sourceBasis||f.uncertainty||!verifyEvidenceBundle(f,map))continue;
  const normalized=nameKey(f.text);const owners=entities.filter(e=>[e.en,e.ru].some(n=>n&&normalized.startsWith(nameKey(n)+' ')));
  if(owners.length!==1)continue;
  const e=owners[0],owner=norm(e.en||e.ru);
  if([e.en,e.ru].some(n=>players.has(nameKey(n))))continue;
  const hit=map.get(f.source.id);if(!primaryProse(hit.row).includes(f.quote))continue;
  // The old asserted fact may be narrator-only even if publicly marked.
  // Only use independently confirmed knowledge for a known player persona.
  const audience=(f.hidden&&Array.isArray(f.permissionProof)?f.knows??[]:[]).filter(n=>players.has(nameKey(n)));
  for(const observer of audience){
   const slot=profileSlot(owner,observer,'history','reviewed-'+String(f.id).replace(/[^a-z0-9]/gi,'').toLowerCase().slice(0,25));
   if(profileParts({slot}))insert({...f,slot,profileBasis:'learned'},'historical',hit.index+1);
  }
 }
 const records=[...groups.values()].map(g=>({...g,count:g.facets.length,facets:g.facets.sort((a,b)=>(a.status==='current'?0:a.status==='unreviewed'?1:2)-(b.status==='current'?0:b.status==='unreviewed'?1:2)||b.message-a.message)})).sort((a,b)=>a.name.localeCompare(b.name));
 return {records};
}

export function profileSceneMatches(facts,query,entities=[]){
 const matches=new Set(),registry=[...entities],ownersByLabel=new Map();
 // An original NPC may have a portrait before Nomina has a reviewed pair.
 // Add retrieval-only placeholders; never merge identities or grant aliases.
 for(const f of facts){
  const p=profileParts(f);if(!p||ownersByLabel.has(p.owner))continue;
  const owners=entities.filter(e=>[e.en,e.ru].some(n=>nameKey(n)===p.owner));
  if(owners.length>1){ownersByLabel.set(p.owner,null);continue}
  if(owners.length===1){ownersByLabel.set(p.owner,owners[0].id);continue}
  const id='personae-search:'+encoded(p.owner);
  registry.push({id,en:p.owner,ru:''});ownersByLabel.set(p.owner,id);
 }
 const named=matchedSearchNames(query,nominaSearchNames(registry)),body=' '+searchNameKey(query)+' ';
 // A complete, exact canonical spelling is stronger than generated search
 // variants. A collision of actual canonical spellings remains ambiguous.
 const exact=new Map();
 for(const e of registry)for(const raw of [e.en,e.ru]){
  const label=searchNameKey(raw);if(!label||!body.includes(' '+label+' '))continue;
  if(!exact.has(label))exact.set(label,new Set());exact.get(label).add(e.id);
 }
 for(const [label,ids] of exact)if(ids.size===1){
  const id=[...ids][0];
  if(!registry.some(e=>e.id!==id&&[...(e.aliases_en??[]),...(e.aliases_ru??[])].some(n=>searchNameKey(n)===label)))named.add(id);
 }
 for(const f of facts){const p=profileParts(f);if(p&&named.has(ownersByLabel.get(p.owner)))matches.add(f.id)}
 return matches;
}

// Volume synthesis can propose a base portrait even when no live marker was
// emitted. An exact recap locator is permitted ONLY for independent original
// evidence repair during the existing Astral audit. No raw recap is approved.
export function profileFromVolume(item,row,previous,entities=[]){
 const m=item?.profile;
 if(!m||item.kind!=='anima'||item.category!=='condition'||item.scope!=='current'||!eligible(row)||temporal([row])[0]===null||
   !labelOK(m.owner)||!labelOK(m.observer)||!['observed','learned','impression'].includes(m.basis)||!facets.has(m.facet)||!keyOK(m.aspect)||
   typeof item.text!=='string'||!nameKey(item.text).startsWith(nameKey(m.owner)+' '))return null;
 const player=row.extra?.generation_identity?.user??(row.is_user?row.name:previous?.is_user?previous.name:null);
 if(!player||nameKey(player)!==nameKey(m.observer)||nameKey(player)===nameKey(m.owner)||m.basis==='impression'&&!row.is_user)return null;
 const owner=ownerLabel(m.owner,entities);if(!owner||nameKey(owner)===nameKey(ownerLabel(player,entities)))return null;
 const slot=profileSlot(owner,player,m.facet,m.aspect);if(slot.length>240||!profileParts({slot}))return null;
 if(m.facet==='origin'&&!/\bis (?:an? )?(?:original|canon(?:ical)?) character\b/i.test(item.text))return null;
 const original=primaryProse(row),exact=restoreDisplayQuote(original,item.quote,{normalized:true});
 const locator=exact===null?restoreDisplayQuote(recapEnvelope(row.mes)?.text??'',item.quote,{normalized:true}):null;
 if(exact!==null&&!playerSceneQuote(row,exact)||exact===null&&locator===null)return null;
 const hidden=item.hidden===true||item.knows?.length>0||m.basis==='impression';
 const knows=hidden?(item.knows??[]):[];
 if(hidden&&!knows.some(n=>nameKey(n)===nameKey(player)))return null;
 return {...item,slot,profileBasis:m.basis,profileOwner:norm(m.owner),quote:exact??locator,hidden,knows};
}
export function validProfileOriginal(f,row,quote){
 return isProfileSlot(f)&&eligible(row)&&temporal([row])[0]!==null&&typeof quote==='string'&&quote.trim()&&primaryProse(row).includes(quote)&&playerSceneQuote(row,quote);
}

export function provisionalProfileRecall(rows,verified,entities,query,{playerName,measure,budget=0}={}){
 if(budget<=0||!playerName||typeof measure!=='function'||!query?.trim())return {content:'',count:0,tokens:0};
 const start=Math.max(0,rows.length-40),entries=rows.slice(start).map((row,i)=>({row,message:start+i+1}));
 const sourceMap=evidenceRowMap(rows),reviewed=new Map(),timeline=sourceTimeline(rows);
 for(const f of currentProfileFacts(verified.filter(isProfileSlot),rows,playerName,timeline)){
  const at=sourceMap.get(f.source?.id)?.index;if(!Number.isInteger(at))continue;
  const slot=canonicalProfileSlot(f.slot,entities),old=reviewed.get(slot);
  if(!old||at>old.at)reviewed.set(slot,{at,texts:new Set([f.text])});
  else if(at===old.at)old.texts.add(f.text);
 }
 const proposals=profileMarkers(entries,entities).map((f,i)=>({...f,id:'pending-profile-'+i,source:rows[f.message-1]?._memoryRef}));
 const current=currentProfileFacts(proposals,rows,playerName,timeline),latest=new Map(),lines=[];
 // Pending observations are not a second state ledger. Show at most one
 // newest, noncontradictory proposal per slot; keep every original in history.
 for(const f of current){
  const slot=canonicalProfileSlot(f.slot,entities),old=latest.get(slot);
  if(!old||f.message>old.message)latest.set(slot,{message:f.message,items:[f]});
  else if(f.message===old.message)old.items.push(f);
 }
 const candidates=[];
 for(const [slot,g] of latest){
  const f=g.items[0],v=reviewed.get(slot);
  const fingerprints=new Set(g.items.map(x=>JSON.stringify([x.text,x.hidden,[...x.knows].sort(),x.profileBasis])));
  if(fingerprints.size!==1||v&&(v.at>=f.message-1||v.texts.size!==1||v.texts.has(f.text)))continue;
  candidates.push(f);
 }
 candidates.sort((a,b)=>b.message-a.message);
 const matches=profileSceneMatches(candidates,query,entities);
 const open='[PERSONAE · PLAYER-VIEW OBSERVATIONS · provisional, not independently reviewed. Newer observations may suggest changes, not replace reviewed state until audited. Only use as the named player’s supported observations, not objective NPC personality or disclosure to anybody else. Reuse owner/facet/aspect; do not assume proposed knowledge is verified.]',close='[/PERSONAE]';
 for(const f of candidates){
  if(lines.length>=6||!matches.has(f.id))continue;
  const p=profileParts(f),line=JSON.stringify({owner:p.owner,observer:p.observer,facet:p.facet,aspect:p.aspect,basis:f.profileBasis,source:f.message,hidden:f.hidden,text:f.text,declaredAudience:f.hidden?f.knows:[]});
  if(measure([open,...lines,line,close].join('\n'))>budget)continue;
  lines.push(line);
 }
 const content=lines.length?[open,...lines.reverse(),close].join('\n'):'';
 return {content,count:lines.length,tokens:content?measure(content):0};
}
