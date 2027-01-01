// Server-only optional query expansion for approved Deep Archive candidates.
// Resource format and conservative sense selection derived from Sola Chronicle Linguistics.
// Neither the lexicon nor its expansions are injected into the provider prompt.
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {recallWindows,lexicalForms} from './linguistic-precision.js';
import {preferredLinguisticRoot} from './linguistic-bundle.js';
const azHash='21237683cf5a28f57ceeb549850655e8893e8644';
const packCommit='4cbba23d8fb5f75e9aedc7a367a42735bf58f853';
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u2800/g,' ');
const tokens=s=>norm(s).match(/[\p{L}]+/gu)??[];
const stop=new Set('the a an and or but to of in on for at by from with as is was were be been being has have had do did does this that these those it its he she they him her them his their we you i me us my your our not no never only very more less when where which who what how why can could would should will may might than then again there here some something someone one two another other same thing things said looked и а но или в во на к ко с со от до по из за для об о под над при у не ни нет никогда только очень больше меньше чем это этот эта эти то тот та те он она они его ее их ей ему им я мы ты вы мне меня нас тебя вас мой моя наш свой себя такой такая так там здесь тут тогда потом когда где кто что как почему чтобы бы был была были было быть есть еще уже один одна другой другая сказал сказала говорил говорила'.split(' '));
const content=s=>tokens(s).filter(w=>w.length>=3&&!stop.has(w));
const lang=w=>/^[а-я]+$/u.test(w)?'ru':/^[a-z]+$/.test(w)?'en':null;
export function linguisticShard(word){let h=2166136261;for(const c of word)h=Math.imul(h^c.codePointAt(0),16777619)>>>0;return (h%256).toString(16).padStart(2,'0')}
const pos=p=>({n:'N',v:'V',a:'A',s:'A',adj:'A',adv:'Adv',r:'Adv'})[String(p??'').toLowerCase()]??'';
const azPOS={NOUN:'N',VERB:'V',INFN:'V',PRTF:'V',PRTS:'V',GRND:'V',ADJF:'A',ADJS:'A',COMP:'A',ADVB:'Adv'};
async function bounded(path,max){const info=await stat(path);if(!info.isFile()||info.size>max)throw Error('Linguistic resource exceeds limit');const b=await readFile(path);if(b.length>max)throw Error('Linguistic resource exceeds limit');return b}
async function jsonFile(path,max){return JSON.parse((await bounded(path,max)).toString('utf8'))}
async function loadMorph(root){
 const file=join(root,'az','az-browser.mjs'),bytes=await bounded(file,200000);
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==azHash)throw Error('Unverified Az module');
 const {default:Az}=await import(pathToFileURL(file).href);
 const dict=join(root,'az','dicts');
 Az.load=(url,type,cb)=>{const name=basename(url);if(!/^[a-z0-9._-]+$/i.test(name)){cb(Error('Invalid dictionary path'));return}bounded(join(dict,name),6*1024*1024).then(b=>type==='json'?JSON.parse(b.toString('utf8')):b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)).then(v=>cb(null,v),e=>cb(e));};
 await new Promise((resolve,reject)=>Az.Morph.init(dict,e=>e?reject(e):resolve()));
 return w=>Az.Morph(w).slice(0,8).map(p=>({lemma:norm(p.normalize()?.word||w),pos:azPOS[p.tag.POS]??'',score:Number(p.score)||0}));
}
export function createLocalLinguistics({root=preferredLinguisticRoot(),readJSON=(path,max)=>jsonFile(join(root,path),max),morph=()=>loadMorph(root),verifyInstall=true}={}){
 const shards=new Map(),analyses=new Map();let attempts=0,loaded=0,bytes=0,partial=false,morphology='not needed',manifest=null;
 let morphPromise;const partialReasons=new Set();
 const status=()=>({state:manifest?(partial?'partial':'ready'):'not installed',morphology,partialReasons:[...partialReasons],attemptsThisQuery:attempts,loadedShards:loaded,cachedShards:shards.size,estimatedShardBytes:bytes,pack:manifest?{ruTerms:manifest.ruTerms,enTerms:manifest.enTerms}:null});
 async function check(){if(manifest)return true;try{if(verifyInstall){const marker=await readJSON('.constellations-pack.json',4096);if(marker.commit!==packCommit)throw Error('Unsupported local pack revision')}const m=await readJSON('manifest.json',8192);if(m?.schema!==1)throw Error('Unsupported pack schema');manifest=m;return true}catch{return false}}
 // A short-lived process can carry the order and weights of its shared
 // dictionary shards without carrying their objects or any query text.
 // Lazily reopen only a logical cache hit, so the existing 96-miss budget
 // and eviction order are identical to the warm worker for unchanged files.
 const snapshotShards=()=>({schema:1,pack:packCommit,loaded,entries:[...shards].map(([path,data])=>[path,data.size])});
 function seedShards(seed){
  if(shards.size||seed?.schema!==1||seed.pack!==packCommit||!Array.isArray(seed.entries)||seed.entries.length>24||!Number.isSafeInteger(seed.loaded)||seed.loaded<0)return false;
  const seen=new Set();let total=0;
  for(const entry of seed.entries){if(!Array.isArray(entry)||entry.length!==2)return false;const [path,size]=entry;
   if(typeof path!=='string'||!/^(?:ru|en)\/[0-9a-f]{2}\.json$/.test(path)||seen.has(path)||!Number.isSafeInteger(size)||size<1||size>600000)return false;
   seen.add(path);total+=size;if(total>8*1024*1024)return false;
  }
  for(const [path,size] of seed.entries)shards.set(path,{obj:null,size});
  bytes=total;loaded=seed.loaded;return true;
 }
 async function readShard(path){const obj=await readJSON(path,600000);if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('Invalid shard');return {obj,size:Buffer.byteLength(JSON.stringify(obj))}}
 async function lookup(w){const l=lang(w.split(' ')[0]);if(!l)return null;const path=l+'/'+linguisticShard(w)+'.json';let data=shards.get(path),reopened=null;
  if(data?.obj===null){
   try{reopened=await readShard(path)}catch{bytes-=data.size;shards.delete(path);partial=true;partialReasons.add('shard-read');return null}
   if(reopened.size===data.size)data=reopened;
   else{bytes-=data.size;shards.delete(path);data=null}
  }
  if(data){shards.delete(path);shards.set(path,data)}else{
   if(attempts>=96){partial=true;partialReasons.add('shard-budget');return null}
   attempts++;loaded++;try{data=reopened??await readShard(path);shards.set(path,data);bytes+=data.size;
   while(shards.size>24||bytes>8*1024*1024){const k=shards.keys().next().value;bytes-=shards.get(k).size;shards.delete(k)}
   }catch{partial=true;partialReasons.add('shard-read');return null}
  }return Object.hasOwn(data.obj,w)?data.obj[w]:null;
 }
 async function prepareWindow(query){
  // Most recent terms first, at most 24 independent query anchors; no full-history indexing.
  const ws=[...new Set(content(String(query).slice(-18000)).reverse())].filter(lang).slice(0,26),ctx=new Set(ws),anchors=[];
  if(ws.some(w=>lang(w)==='ru')){morphology='loading';morphPromise??=Promise.resolve().then(morph).catch(()=>null)}
  const parse=await morphPromise;if(morphPromise)morphology=parse?'ready':'unavailable';
  const parsed=new Map();for(const w of ws){let p=analyses.get(w);if(!p){p=[];if(parse&&lang(w)==='ru')try{p=parse(w).filter(x=>x.lemma&&x.score>=.04).slice(0,3)}catch{partial=true;partialReasons.add('morphology-analysis')}if(!p.length)p=[{lemma:w,pos:'',score:1}];analyses.set(w,p);if(analyses.size>2048)analyses.delete(analyses.keys().next().value)}parsed.set(w,p);for(const x of parsed.get(w))ctx.add(x.lemma)}
  for(const w of ws){const variants=new Map(),add=(term,weight,why)=>{term=norm(term).trim();if(term===w||term.length<3||term.length>70||stop.has(term)||!tokens(term).length)return;if(!variants.has(term)||variants.get(term).weight<weight)variants.set(term,{term,weight,why})};
   const senses=new Map(),own=new Set([w,...parsed.get(w).map(p=>p.lemma)]);
   for(const p of parsed.get(w)){if(p.lemma!==w)add(p.lemma,1,'Az lemma');const entry=await lookup(p.lemma);const entries=[entry];if(lang(w)==='en'&&!entry)for(const form of lexicalForms(w).filter(x=>x!==w).slice(0,2)){const candidate=await lookup(form);if(candidate){add(form,.8,'English lexical form');entries.push(candidate)}}
    for(const entry of entries){if(!Array.isArray(entry)||!Array.isArray(entry[1]))continue;
    for(const s of entry[1]){if(!Array.isArray(s)||s.length<4||p.pos&&pos(s[1])&&p.pos!==pos(s[1]))continue;const terms=[...(Array.isArray(s[3])?s[3]:[]),...(Array.isArray(s[4])?s[4]:[])].filter(x=>typeof x==='string');const support=new Set(content(String(s[2]??'')+' '+terms.join(' ')).filter(t=>ctx.has(t)&&!own.has(t))).size;const old=senses.get(s[0]);if(!old||old.support<support)senses.set(s[0],{s,terms,support,total:entry[0]})}}
   }
   const ranked=[...senses.values()].sort((a,b)=>b.support-a.support),best=ranked[0];
   if(best&&((best.total===1&&ranked.length===1)||(best.support>0&&best.support>(ranked[1]?.support??-1))))for(const t of best.terms.slice(0,24))add(t,best.support?0.9:0.65,lang(w)==='ru'?'RuWordNet sense':'WordNet sense');
   if(ranked.length>1&&ranked.every(x=>x.total===ranked.length)){const shared=(ranked[0].s[4]??[]).filter(t=>ranked.every(x=>(x.s[4]??[]).includes(t)));for(const t of shared)add(t,.75,'shared translation')}
   if(variants.size)anchors.push({word:w,context:query,variants:[...variants.values()].sort((a,b)=>b.weight-a.weight).slice(0,16)});
  }
  // Exact contiguous dictionary phrases; no non-adjacent word combinations.
  const seq=tokens(query).slice(0,48);let phraseTries=0;
  for(let i=0;i<seq.length&&phraseTries<12;i++)for(const n of [3,2]){if(i+n>seq.length||phraseTries>=12)continue;const parts=seq.slice(i,i+n),l=lang(parts[0]);if(!l||parts.some(w=>lang(w)!==l)||parts.filter(w=>!stop.has(w)).length<2)continue;for(const term of new Set([parts.join(' '),parts.map(w=>parsed.get(w)?.[0]?.lemma??w).join(' ')])){if(phraseTries++>=12)break;const e=await lookup(term);if(e?.[0]!==1||!e[1]?.[0])continue;const syn=e[1][0],variants=[...new Set([...(syn[3]??[]),...(syn[4]??[])])].filter(t=>typeof t==='string'&&t!==term&&t!==parts.join(' ')&&t.length>=3&&t.length<=70).slice(0,16).map(term=>({term,weight:1.15,why:'dictionary fixed phrase'}));if(variants.length)anchors.push({word:parts.join(' '),parts,context:query,variants});break}}
  return {anchors,queryTerms:ws.length};
 }
 async function prepare(query){attempts=0;partial=false;partialReasons.clear();if(!await check())return {anchors:[],status:status()};const windows=[];let total=0;for(const win of recallWindows(query).slice(0,6)){if(total>=72||attempts>=96)break;const p=await prepareWindow(win.text);total+=p.queryTerms;windows.push({...win,...p})}return {windows,anchors:windows.flatMap(w=>w.anchors),status:status(),queryTerms:total};}
 return {prepare:async q=>{try{return await prepare(q)}catch{return {anchors:[],status:{...status(),state:'partial: analysis failed'}}}},status,seedShards,snapshotShards};
}
// Match at most one expansion per query anchor and one anchor per matched phrase.
// Two independent cues are required for an expansion-only hit except a one-term query.
export function linguisticHits(prepared,body){
 if(!prepared?.anchors?.length)return [];
 const sequence=tokens(body),set=new Set(sequence),phrases=' '+sequence.join(' ')+' ',hits=[],used=new Set();
 const contains=t=>{const w=tokens(t);return w.length===1?set.has(w[0]):w.length>1&&phrases.includes(' '+w.join(' ')+' ')};
 for(const a of prepared.anchors){if(contains(a.word))continue;const match=a.variants.find(v=>!used.has(v.term)&&contains(v.term));if(match){used.add(match.term);hits.push({word:a.word,...match})}}
 return hits;
}
