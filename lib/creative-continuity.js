// Source-bound creative continuity: a past example is not a durable trait.
// Reuse Anima/Personae and existing reviewed ECHO; never create a new fact,
// copy a document, widen its audience or reserve additional context.
import {echoWritingArchive,validEchoSource} from './echoes.js';
import {profileParts} from './npc-profiles.js';
import {primaryProse} from './audit-source-packet.js';
import {eligibleEvidenceRow,evidenceSources} from './evidence-sources.js';

const media={
 diary:/\b(?:diar(?:y|ies)|journal|notebook)\b|дневник|блокнот|тетрад/iu,
 letter:/\b(?:letter|correspondence)\b|письм|послани/iu,
 note:/\b(?:notes?|memo)\b|записк|заметк/iu,
 poem:/\b(?:poem|poetry|verse|stanza)\b|стих|поэм|строф/iu,
 drawing:/\b(?:drawing|sketch|painting|portrait)\b|рисун|эскиз|набросок|картин|портрет/iu,
 speech:/\b(?:speech|speaking|address)\b|речь|выступлен/iu
};
const action=/\b(?:writ(?:e|es|ing)|wrote|penned|penning|draft(?:s|ed|ing)?|compos(?:e|es|ed|ing)|sketch(?:es|ed|ing)?|draw(?:s|ing)?|drew|paint(?:s|ed|ing)?|speak(?:s|ing)?|deliver(?:s|ed|ing)?)\b|писа|пиш[уе]|записыва|выводи[лт]|сочин|составля|рисова|рису[ею]|наброса|произн[оёе]с/iu;
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s\u2800]+/gu,' ').trim();
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const hasName=(s,n)=>!!n&&new RegExp('(?<![\\p{L}\\p{N}])'+escape(n)+'(?![\\p{L}\\p{N}])','u').test(s);
const medium=k=>k==='journal'?'diary':Object.hasOwn(media,k)?k:null;

// NPC portraits deliberately stay player-view only. The player's own
// established technique is a normal Anima condition, not inferred psychology.
export const CREATIVE_STYLE_EXTRACTION=' Creative habits require explicit or independently recurring original evidence, not one work. Personae habit/voice aspect creative-<medium>; player Anima condition:creative-style:<exact owner>:<medium>. Medium diary/letter/note/poem/drawing/speech. Reuse key on proven change; text starts with owner. Preserve technique, not content or compulsory template; restrict private work.';
export const CREATIVE_STYLE_AUDIT=' Creative style: approve a durable habit only if explicitly established or demonstrated by distinct original occasions (not repetitions in recaps); a single stylistic choice is history, not a stable trait. Verify exact owner, medium and audience. Do not infer player motives, language or future actions. Changes require exact later evidence, not one incidental departure; preserve prior works and allow new forms.';
export const CREATIVE_NARRATIVE_RULE=' Preserve established expressive habits and same-author/medium examples when relevant. Create new content, not repeated wording or a mandatory form. One example does not establish a habit; honor privacy, change and player agency.';

export function creativeStyleParts(f){
 if(f?.kind!=='anima'||f.category!=='condition'||f.scope!=='current')return null;
 const p=profileParts(f);
 if(p&&['habit','voice','skill'].includes(p.facet)&&p.aspect.startsWith('creative-')&&medium(p.aspect.slice(9)))return {owner:p.owner,medium:medium(p.aspect.slice(9))};
 const m=/^condition:creative-style:([^:\r\n<>]{1,120}):([a-z]+)$/u.exec(f.slot??'');
 return m&&medium(m[2])&&norm(f.text).startsWith(norm(m[1])+' ')?{owner:m[1],medium:medium(m[2])}:null;
}
export const isCreativeStyleSlot=f=>!!creativeStyleParts(f);
export function canonicalCreativeSlot(slot,entities=[]){
 const m=/^condition:creative-style:([^:\r\n<>]{1,120}):([a-z]+)$/u.exec(slot??'');
 if(!m||!medium(m[2]))return slot;
 const owner=identity(m[1],entities);
 if(!owner)return slot;
 const entity=entities.find(e=>String(e.id)===owner.key);
 return 'condition:creative-style:'+norm(entity?.en||entity?.ru||m[1])+':'+medium(m[2]);
}
const original=(row,quote)=>eligibleEvidenceRow(row)&&!row.is_hidden&&row.extra?.type!=='narrator'&&typeof quote==='string'&&quote.trim()&&primaryProse(row).includes(quote);
// Structural guard only; the already existing independent auditor judges
// whether the original assertion actually establishes a lasting habit.
export async function creativeStyleProof(f,read){
 if(!isCreativeStyleSlot(f)||f.sourceBasis||f.sourceMode==='belief')return false;
 const sources=evidenceSources(f);if(!sources.length)return false;
 for(const x of sources)if(!original(await read(x.source),x.quote))return false;
 return true;
}

function identity(label,entities){
 const key=norm(label);if(!key)return null;
 const aliases=e=>[e.en,e.ru,...(e.verifiedShortAliases??[])].map(norm).filter(Boolean);
 const owners=entities.filter(e=>aliases(e).includes(key));
 if(owners.length>1)return null;
 const owner=owners[0],names=owner?[...new Set(aliases(owner))]:[key];
 if(entities.some(e=>e!==owner&&[...aliases(e),...(e.aliases_en??[]),...(e.aliases_ru??[])].map(norm).some(n=>names.includes(n))))return null;
 return {key:owner?String(owner.id):key,names};
}
function cueMatches(cue,person,kind,player,entities,firstPerson){
 // Use the current authored intent, not archive-expanded semantic query.
 // Require actor, writing action and medium within a sentence/short clause.
 const body=norm(cue).slice(0,2400);
 if(!body||!person||!media[kind])return false;
 for(const part of body.split(/[.!?;\n]+/u)){
  if(!media[kind].test(part)||!action.test(part))continue;
  const a=part.search(action);
  if(person.names.some(n=>hasName(part.slice(0,a),n))){
   const others=entities.filter(e=>String(e.id)!==person.key).flatMap(e=>[e.en,e.ru]).map(norm).filter(Boolean);
   // Ambiguous multiple named actors before the verb: no special boost.
   if(!others.some(n=>hasName(part.slice(0,a),n)))return true;
  }
  if(firstPerson&&player?.key===person.key&&/^(?:я\s|i\s)/iu.test(part.trim()))return true;
 }
 return false;
}

export function creativeContinuityMatches(facts,sourceMap,entities,cue,{playerName='',timeline=null,recentFrom=Infinity,firstPerson=false}={}){
 const body=norm(cue).slice(0,2400);if(!action.test(body)||!Object.values(media).some(r=>r.test(body)))return new Map();
 const player=identity(playerName,entities),styles=[],samples=[];
 const current=f=>f.scope==='current'&&!f.historyOnly&&!f.lifecycle&&!f.uncertainty&&!f.sourceBasis&&!f.sourceMode&&!f.audienceProjection&&!f.unconfirmedKnows?.length;
 for(const f of facts){
  if(!current(f))continue;
  const hit=sourceMap.get(f.source?.id);
  if(!hit||hit.hash!==f.source.hash||!original(hit.row,f.quote)||timeline?.changes?.size&&!timeline.current[hit.index])continue;
  const p=creativeStyleParts(f);
  if(p){
   const owner=identity(p.owner,entities);
   if(owner&&cueMatches(cue,owner,p.medium,player,entities,firstPerson))styles.push({f,owner,kind:p.medium,index:hit.index});
   continue;
  }
  if(f.kind!=='genesis'||f.category!=='quote'||hit.index>=recentFrom||!validEchoSource(f,hit.row))continue;
  const speaker=/^(.{1,120}?)\s*→/u.exec(f.text??'')?.[1];
  const owner=identity(speaker,entities);if(!owner||!Object.keys(media).some(kind=>cueMatches(cue,owner,kind,player,entities,firstPerson)))continue;
  // The original structured work identifies its medium. Use the reviewed
  // excerpt and attributed speaker, not its entire private document.
  const d=echoWritingArchive(f,hit.row),kind=medium(d?.kind);
  if(!kind||d.author&&identity(d.author,entities)?.key!==owner.key)continue;
  if(f.hidden&&!(f.knows??[]).some(n=>identity(n,entities)?.key===owner.key))continue;
  if(!cueMatches(cue,owner,kind,player,entities,firstPerson))continue;
  samples.push({f,owner,kind,index:hit.index});
 }
 const selected=new Map(),groups=new Set();
 // Latest relevant verified habit first; a later change wins over an old
 // example. No historical sample becomes an Anima condition.
 for(const s of styles.sort((a,b)=>b.index-a.index)){
  const key=JSON.stringify([s.owner.key,s.kind]);
  if(groups.has(key)||groups.size>=3)continue;
  groups.add(key);selected.set(s.f.id,'CREATIVE VOICE · established technique; allow evidenced development');
  const sample=samples.filter(x=>x.owner.key===s.owner.key&&x.kind===s.kind&&x.index>=s.index).sort((a,b)=>b.index-a.index)[0];
  if(sample)selected.set(sample.f.id,'CREATIVE EXAMPLE · same author and medium; new content, not repeated wording');
 }
 for(const s of samples.sort((a,b)=>b.index-a.index)){
  const key=JSON.stringify([s.owner.key,s.kind]);if(groups.has(key)||groups.size>=3)continue;
  groups.add(key);selected.set(s.f.id,'CREATIVE EXAMPLE · prior same-author work; guide form, not a fixed habit or repeated text');
 }
 return selected;
}
