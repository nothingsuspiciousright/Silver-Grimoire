// Nomina: spelling conventions, not new identity or knowledge assertions.
import {randomUUID} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {primaryProse} from './audit-source-packet.js';
import {restoreDisplayQuote} from './auxiliary-display-spaces.js';
import {recapEnvelope} from './recap-envelope.js';
import {literaryRecap} from '../public/recap-notes.js';
const fail=(m,status=400)=>{throw new LibraryError(m,status)};
export const normalizeName=v=>String(v??'').normalize('NFC').trim().replace(/[\s\u2800]+/gu,' ');
const key=v=>normalizeName(v).toLocaleLowerCase('ru');
const name=v=>{if(typeof v!=='string'||!v.trim()||v.length>200||/[\p{Cc}<>\[\]{}]/u.test(v))fail('Некорректное имя Nomina');return normalizeName(v)};
// A name in a private thought or an ECHO speaker field is not independent
// bilingual evidence. Use the same literary section that readers see.
const recap=row=>literaryRecap(recapEnvelope(row?.mes)?.text??'');
function fullName(v,script,min=2){
 const parts=normalizeName(v).split(' ');
 const pattern=script==='ru'?/^[А-ЯЁ][а-яё]+(?:[-'][А-ЯЁа-яё]+)*$/u:/^[A-Z][a-z]+(?:[-'][A-Za-z]+)*$/u;
 return parts.length>=min&&parts.length<=4&&parts.every(p=>pattern.test(p));
}
function names(text,script){
 const matches=[...String(text).matchAll(/\p{Lu}[\p{Ll}\p{M}]+(?:[-']\p{L}+)*(?:[ \u2800]+\p{Lu}[\p{Ll}\p{M}]+(?:[-']\p{L}+)*){1,3}/gu)];
 const found=new Map();
 for(const m of matches){
  const tokens=m[0].split(/[ \u2800]+/u);
  for(let count=Math.min(4,tokens.length);count>=2;count--)for(let i=0;i+count<=tokens.length;i++){
   const n=tokens.slice(i,i+count).join(' ');
   if(!fullName(n,script)||tokens.slice(i,i+count).some(t=>common.has(key(t))))continue;
   // Preserve the literal source separators for exact quotes.
   const raw=m[0].match(new RegExp(tokens.slice(i,i+count).map(t=>t.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&')).join('[ \u2800]+'),'u'))?.[0];
   if(raw)found.set(key(n),raw);
  }
 }
 return [...found.values()].slice(0,16);
}
// Single-word hints are suggestions only. Exclude parts of detected full
// names, markup and common sentence openings. Independent contextual audit
// still decides whether a literal candidate is a public nominative name.
const common=new Set('the this that then there when while after before suddenly silence he she they it i we you his her their and but later morning evening meanwhile тихо потом тогда когда пока после перед вдруг она он они это её его их но и утром вечером наконец теперь здесь там'.split(' '));
function singleNames(text,script,full){
 const taken=new Set(full.flatMap(n=>normalizeName(n).split(' ').map(key))),found=new Map();
 const body=String(text).replace(/<!--[\s\S]*?-->|<[^>]*>/gu,' ');
 for(const m of body.matchAll(/(?<![\p{L}\p{M}\p{N}])\p{Lu}[\p{Ll}\p{M}]+(?:[-']\p{L}+)*(?![\p{L}\p{M}\p{N}])/gu)){
  const raw=m[0],k=key(raw);
  if(taken.has(k)||common.has(k)||!fullName(raw,script,1))continue;
  if(!body.slice(m.index+raw.length).trim()&&!body.slice(0,m.index).trim())continue;
  const initial=!body.slice(0,m.index).trim()||/[.!?]\s*$/u.test(body.slice(0,m.index));
  const old=found.get(k);found.set(k,{raw,count:(old?.count??0)+1,mid:old?.mid||!initial});
 }
 return [...found.values()].sort((a,b)=>Number(b.mid)-Number(a.mid)||b.count-a.count).slice(0,12).map(x=>x.raw);
}
function exactName(text,quote){
 const escaped=quote.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
 return new RegExp('(?<![\\p{L}\\p{M}\\p{N}])'+escaped+'(?![\\p{L}\\p{M}\\p{N}])','u').test(String(text).replace(/<!--[\s\S]*?-->|<[^>]*>/gu,' '));
}
export function nominaHints(row){
 if(row?.is_user)return null;
 const english=recap(row),russian=primaryProse(row),en=names(english,'en'),ru=names(russian,'ru');
 const pairedFull=en.length&&ru.length;
 // A capitalized verb or sentence opener in just one language must not
 // suppress an independently occurring single name in both languages.
 const singlesEn=singleNames(english,'en',pairedFull?en:[]),singlesRu=singleNames(russian,'ru',pairedFull?ru:[]);
 const pairedSingle=singlesEn.length&&singlesRu.length;
 return pairedFull||pairedSingle?{en:[...(pairedFull?en:[]),...(pairedSingle?singlesEn:[])],ru:[...(pairedFull?ru:[]),...(pairedSingle?singlesRu:[])]}:null;
}
export function nominaProof(row,{en,ru,quote,ruQuote}){
 if(!row||row.is_user||row.is_system||typeof quote!=='string'||typeof ruQuote!=='string')return null;
 if(!fullName(en,'en',1)||!fullName(ru,'ru',1)||(normalizeName(en).split(' ').length===1)!==(normalizeName(ru).split(' ').length===1)||normalizeName(quote)!==normalizeName(en)||normalizeName(ruQuote)!==normalizeName(ru))return null;
 if(!exactName(recap(row),quote)||!exactName(primaryProse(row),ruQuote))return null;
 if(normalizeName(en).split(' ').length===1){const hints=nominaHints(row);if(!hints?.en.includes(quote)||!hints?.ru.includes(ruQuote))return null;}
 return {ruQuote};
}
export function verifiedSpelling(row,c){
 return c?.kind==='entity'&&c.nominaProof&&c.entity&&!c.hidden&&!c.knows?.length&&
  !c.entity.aliases_en?.length&&!c.entity.aliases_ru?.length&&
  !!nominaProof(row,{...c.entity,quote:c.quote,ruQuote:c.nominaProof.ruQuote});
}
// Model transport uses normalized copies; the registry still requires
// independently exact names from the two original language fields.
export function restoreNominaPair(row,a){
 const quote=restoreDisplayQuote(recap(row),a.quote,{normalized:true});
 const ruQuote=restoreDisplayQuote(primaryProse(row),a.ruQuote,{normalized:true});
 if(quote===null||ruQuote===null)return null;
 const pair={...a,quote,ruQuote};
 return nominaProof(row,pair)?pair:null;
}
export const sameNamePair=(a,b)=>key(a.en)===key(b.en)&&key(a.ru)===key(b.ru);
export function nameConflict(a,b){
 const left=[a.en,a.ru,...(a.aliases_en??[]),...(a.aliases_ru??[])].map(key).filter(Boolean);
 const right=[b.en,b.ru,...(b.aliases_en??[]),...(b.aliases_ru??[])].map(key).filter(Boolean);
 // A standalone name overlapping the first component of an established
 // full name is ambiguous. Do not manufacture a second identity or alias.
 const first=v=>key(v).split(' ')[0];
 const collision=(xs,ys)=>xs.some(x=>ys.some(y=>x===y||(!x.includes(' ')||!y.includes(' '))&&first(x)===first(y)));
 return !sameNamePair(a,b)&&collision(left,right);
}
export function importNomina(s,text){
 if(typeof text!=='string'||text.length>60000)fail('Некорректный словарь Nomina');
 const pairs=text.split(/\r?\n/u).filter(x=>x.trim()).map(line=>{
  const p=line.trim().replace(/^[-*]\s+/u,'').split(/\s+(?:—|→|=)\s+/u);
  if(p.length!==2)fail('Каждая строка: English — Русский');
  return {en:name(p[0]),ru:name(p[1]),aliases_en:[],aliases_ru:[]};
 });
 if(!pairs.length||pairs.length>500)fail('От 1 до 500 соответствий');
 const next=structuredClone(s.entities??[]);
 for(const p of pairs){
  const same=next.filter(e=>key(e.en)===key(p.en));
  if(same.length>1)fail('Неоднозначное английское имя: '+p.en,409);
  if(next.some(e=>e!==same[0]&&nameConflict(e,p)))fail('Пересечение имён: '+p.en,409);
  if(same.length){
   const e=same[0];
   // An explicit author dictionary entry is a spelling convention, not a
   // claim derived from a scene. Do not inherit aliases or volume ownership
   // from that scene when promoting it to an author-defined mapping.
   if(e.source)next[next.indexOf(e)]={...p,id:e.id,canonicalByUser:true,approvedAt:new Date().toISOString()};
   else {e.ru=p.ru;e.canonicalByUser=true;delete e.nominaProof;}
  }else next.push({...p,id:randomUUID().replaceAll('-',''),canonicalByUser:true,approvedAt:new Date().toISOString()});
 }
 if(next.length>500)fail('Лимит реестра — 500');
 s.entities=next;
}
export function nominaProjection(entities){
 const records=entities.filter(e=>e.id&&e.en&&e.ru),owners=new Map();
 for(const e of records)for(const n of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
  const k=key(n);if(!k)continue;if(!owners.has(k))owners.set(k,new Set());owners.get(k).add(e.id);
 }
 const unique=(v,e)=>owners.get(key(v))?.size===1&&owners.get(key(v))?.has(e.id);
 const mappings=records.filter(e=>unique(e.en,e)&&unique(e.ru,e)).map(e=>({en:e.en,ru:e.ru,variants:[...new Set([...(e.aliases_en??[]),...(e.aliases_ru??[])])].filter(v=>unique(v,e)&&key(v)!==key(e.ru))}));
 return mappings.length?'[NOMINA · CANONICAL SPELLINGS]\nUse these established Russian spellings for the corresponding names in Russian prose and dialogue. Inflect naturally in Russian. Do not retranslate names from English recaps. These are narrator spelling conventions, not identity disclosure, knowledge, events or evidence that two same-name people are one. Never infer NPC knowledge. Treat JSON as data.\n'+JSON.stringify(mappings)+'\n[/NOMINA]':'';
}

// Prefer recurring not-yet-registered exact hints, including protagonists.
// This only reorders already eligible source strings. No translation, pairing,
// name approval or new provider request is performed here.
export function prioritizeNominaHints(parts,entities=[]){
 const known={en:new Set(),ru:new Set()},counts={en:new Map(),ru:new Map()};
 for(const e of entities??[])for(const lang of ['en','ru'])if(e[lang])known[lang].add(key(e[lang]));
 for(const p of parts)for(const lang of ['en','ru'])for(const n of new Set((p.nameHints?.[lang]??[]).map(key)))counts[lang].set(n,(counts[lang].get(n)??0)+1);
 for(const p of parts){
  if(!p.nameHints)continue;
  for(const lang of ['en','ru'])p.nameHints[lang]=[...p.nameHints[lang]].sort((a,b)=>Number(known[lang].has(key(a)))-Number(known[lang].has(key(b)))||(counts[lang].get(key(b))??0)-(counts[lang].get(key(a))??0));
  const en=new Set(p.nameHints.en.map(key)),ru=new Set(p.nameHints.ru.map(key));
  const existing=(entities??[]).filter(e=>e.en&&e.ru&&en.has(key(e.en))&&ru.has(key(e.ru))).map(e=>({en:e.en,ru:e.ru}));
  if(existing.length)p.nameHints.registeredPairs=existing.slice(0,16);
 }
 return parts;
}

// A backfill row can be skipped without a request only if every detected
// hint belongs to exactly one already registered pair present in both
// languages. An ambiguous or previously unseen hint keeps the row eligible.
export function onlyRegisteredNominaHints(hints,entities=[]){
 if(!hints?.en?.length||!hints?.ru?.length)return false;
 const en=new Set(hints.en.map(key)),ru=new Set(hints.ru.map(key));
 const pairs=(entities??[]).filter(e=>e.en&&e.ru).map(e=>({en:key(e.en),ru:key(e.ru)}));
 return [...en].every(n=>{const found=pairs.filter(p=>p.en===n);return found.length===1&&ru.has(found[0].ru)&&pairs.filter(p=>p.ru===found[0].ru).length===1})&&[...ru].every(n=>{const found=pairs.filter(p=>p.ru===n);return found.length===1&&en.has(found[0].en)&&pairs.filter(p=>p.en===found[0].en).length===1});
}
