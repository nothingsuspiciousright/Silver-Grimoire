// Original Sola Chronicle precision primitives; search hints, not facts.
// Source: Recap-Chronicle 4cbba23d8fb5f75e9aedc7a367a42735bf58f853, precision.mjs.
import {CORE,PHRASES} from './linguistic-lexicon.js';
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u2800/g,' ');
const stop=new Set('the and for of in on at by to a an is was are were has have had be been being will would could should from with into as it its he she his her they their this that not no you your we our i me my then again very what when where who which how about after before и в на не ни а но что это как к ко с со за по из для от у о об же бы был была были его ее их ему ей уже еще так то там тут мне меня я ты вы мы себя свой который только потом после перед над под снова тогда очень просто все всё они она он если когда чтобы'.split(' '));
const wordList=s=>norm(s).match(/[\p{L}\p{M}]+/gu)||[];
const terms=s=>wordList(s).filter(w=>w.length>=3&&!stop.has(w));
const phrase=s=>' '+wordList(s).join(' ')+' ';
function enForms(w){const out=[w];if(w.length>4){if(w.endsWith('ies'))out.push(w.slice(0,-3)+'y');if(w.endsWith('es'))out.push(w.slice(0,-2));if(w.endsWith('s'))out.push(w.slice(0,-1));if(w.endsWith('ed'))out.push(w.slice(0,-2),w.slice(0,-1));if(w.endsWith('ing'))out.push(w.slice(0,-3),w.slice(0,-3)+'e');}return [...new Set(out)];}
// Conservative oblique adjective forms; preserve short noun/name stems.
const ruStem=w=>{if(w.length<6)return w;const s=w.replace(/(?:иями|ями|ами|ого|его|ему|ому|ыми|ими|иях|ая|яя|ое|ее|ые|ие|ый|ий|ых|их|ым|им|ов|ев|ам|ям|ах|ях|ой|ей|ом|ем|ую|юю|ы|и|а|я|у|ю|е|о)$/u,'');return s.length>=4?s:w;};
function forms(w){return /^[а-я]+$/.test(w)?[w,...(ruStem(w)!==w?[ruStem(w)]:[])]:/^[a-z]+$/.test(w)?enForms(w):[w];}
// Conservative extra lookup variants for the contextual engine; no edits to source words.
const irregular=new Map(Object.entries({денег:'деньги',деньгами:'деньги',деньгам:'деньги',деньгах:'деньги',детей:'ребенок',дети:'ребенок',детьми:'ребенок',ребенка:'ребенок',ребенку:'ребенок',людей:'человек',люди:'человек',людьми:'человек',письма:'письмо',писем:'письмо',пособий:'пособие',меньше:'малый',больше:'большой',шел:'идти',шла:'идти',шли:'идти',went:'go',gone:'go',paid:'pay',bought:'buy',taught:'teach',children:'child',people:'person',gave:'give',given:'give',lost:'lose',left:'leave'}));
export const lexicalTerms=terms;
export function lexicalForms(w){const a=irregular.get(w),base=forms(w);if(a)base.push(...forms(a));if(/^[а-я]{6,}$/u.test(w)){const r=w.replace(/(?:ившими|авшими|ившего|авшего|илась|ался|алась|ились|ился|ались|лись|ться|тись|лась|лся|ете|ите|ала|ила|ели|али|или|ает|яет|уют|ует|ить|ать|ять|еть|ать|лась|ясь|аясь|ившись|авшись|ивший|авший|енный|анный|ение|ание|ения|ания|остью|ости)$/u,'');if(r.length>=4&&r!==w)base.push(r);}return [...new Set(base)];}

const currency={ '$':'usd','usd':'usd','dollar':'usd','dollars':'usd','доллар':'usd','доллара':'usd','долларов':'usd','€':'eur','eur':'eur','euro':'eur','euros':'eur','евро':'eur','£':'gbp','gbp':'gbp','pound':'gbp','pounds':'gbp','фунт':'gbp','фунта':'gbp','фунтов':'gbp','₽':'rub','rub':'rub','ruble':'rub','rubles':'rub','рубль':'rub','рубля':'rub','рублей':'rub' };
const num=s=>{const a=String(s).replace(/\s/g,'').replace(/,/g,'.');return /^\d{1,12}(?:\.\d{1,2})?$/.test(a)?String(Number(a)):null;};
export function numericKeys(text){const s=norm(text).replace(/#\s*\d+(?:\s*[-–—]\s*#?\d+)?/gu,' '),out=new Set(),typed=new Set(),seen=[];const add=(k,m)=>{out.add(k);typed.add(k);seen.push([m.index,m.index+m[0].length]);};
 const pattern=/(?<![\p{L}\p{N}])(?<!\d[.,])([$€£₽]|usd|eur|gbp|rub)\s*(\d{1,12}(?:[.,]\d{1,3})?)(?![\p{L}\p{N}]|[.,]\d)/gu;
 for(const m of s.matchAll(pattern)){const n=num(m[2]);if(n!==null)add('money:'+currency[m[1]]+':'+n,m);}
 for(const m of s.matchAll(/(?<![\p{L}\p{N}])(?<!\d[.,])([0-9]{1,12}(?:[.,]\d{1,3})?)\s*(dollars?|usd|доллар(?:а|ов)?|euros?|eur|евро|pounds?|gbp|фунт(?:а|ов)?|rubles?|rub|рубл(?:ь|я|ей)|[$€£₽])(?![\p{L}\p{N}])/gu)){const n=num(m[1]);if(n!==null)add('money:'+currency[m[2]]+':'+n,m);}
 for(const m of s.matchAll(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g))add('time:'+Number(m[1])+':'+m[2],m);
 for(const m of s.matchAll(/(?<!\d)(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?!\d)/g))add('date:'+m[1]+'-'+m[2]+'-'+m[3],m);
 for(const m of s.matchAll(/(?<![\p{L}\p{N}])(?:room(?:\s+(?:no\.?|number))?|комнат[аеуы]|номер(?:\s+комнаты)?)\s*(\d{1,8})(?!\d)/gu))add('room:'+Number(m[1]),m);
 for(const m of s.matchAll(/(?<![\p{L}\p{N}])(?<!\d[.,])\d{1,12}(?:[.,]\d{1,3})?(?![\p{L}\p{N}]|[.,]\d)/gu)){if(!seen.some(([a,b])=>m.index>=a&&m.index<b)){const n=num(m[0]);if(n!==null)out.add('number:'+n);}}
 // Bare numeric queries can retrieve a typed quantity, but a typed query never falls back to a different currency.
 for(const k of typed){const a=k.split(':');if(a[0]==='money'||a[0]==='room')out.add('number:'+a.at(-1));}return {all:out,typed};}

const normPhrase=s=>wordList(s).join(' ');
let core;
function coreIndex(){
 if(core)return core;
 core=new Map();
 for(const line of CORE.split('\n')){
  const [left,right]=line.split('|');if(!left||!right)continue;
  const en=left.split(' '),ru=right.split(' ');
  for(const [from,to] of [[en,ru],[ru,en]])for(const w of from.filter(w=>w.length>=3&&!stop.has(w)))for(const k of lexicalForms(w)){
   if(k.length<3)continue;
   if(!core.has(k))core.set(k,new Set());
   for(const v of to)if(v.length>=3&&!stop.has(v))core.get(k).add(v);
  }
 }
 return core;
}
export function localTerms(w){const m=coreIndex(),exact=m.get(w)??new Set(),forms=lexicalForms(w).filter(f=>f!==w);return [...new Set([...exact,...forms.flatMap(f=>[...(m.get(f)??[])])])].slice(0,24)}
// Preserve word order; newest clauses first. Don't mix distant scenes to disambiguate a word.
export function recallWindows(query){
 const clauses=String(query??'').slice(-24000).split(/[!?;\n]+|\.(?=\s|$)/u).map(x=>x.trim()).filter(Boolean).reverse();
 const out=[];
 for(const [i,c] of clauses.slice(0,12).entries()){
  const ws=c.split(/\s+/u).slice(-180);
  for(let end=ws.length;end>0;end-=18){
   const text=ws.slice(Math.max(0,end-26),end).join(' ');
   if(text)out.push({text,weight:Math.max(.45,1-i*.08)});
   if(end<=26||out.length>=12)break;
  }
  if(out.length>=12)break;
 }
 return out;
}
const negative=s=>/\b(?:not|never|without|no)\b|(?:^|\s)(?:не|никогда|без)(?:\s|$)/iu.test(s);
const typedFamily=k=>k.split(':').slice(0,k.startsWith('money:')?2:1).join(':');
function numericRelation(q,d){
 const query=numericKeys(q),doc=numericKeys(d),exact=[...query.typed].filter(k=>doc.typed.has(k));
 const competing=[...query.typed].filter(k=>!doc.typed.has(k)&&[...doc.typed].some(x=>typedFamily(x)===typedFamily(k)||k.startsWith('money:')&&x.startsWith('money:')));
 const bare=[...query.all].filter(k=>k.startsWith('number:')&&doc.all.has(k)&&query.typed.size===0);
 return {exact,competing,bare};
}
function positionIndex(sequence){
 const exact=new Map(),forms=new Map(),add=(map,k,i)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(i)};
 for(const [i,w] of sequence.entries()){add(exact,w,i);for(const form of lexicalForms(w))if(form.length>=3)add(forms,form,i)}
 return {exact,forms};
}
function phrasePositions(sequence,term,index){
 const ts=wordList(term);if(!ts.length)return [];
 if(ts.length===1){const found=new Set(index.exact.get(ts[0])??[]);for(const form of lexicalForms(ts[0]))for(const i of index.forms.get(form)??[])found.add(i);return [...found].sort((a,b)=>a-b)}
 return (index.exact.get(ts[0])??[]).filter(i=>ts.every((w,j)=>sequence[i+j]===w));
}
function phraseAnchors(text){
 const normalized=' '+normPhrase(text)+' ',out=[];
 for(const group of PHRASES){const matched=group.find(s=>normalized.includes(' '+normPhrase(s)+' '));if(matched)out.push({word:matched,parts:wordList(matched),variants:group.filter(x=>x!==matched).map(term=>({term,weight:1.2,why:'fixed bilingual phrase'}))})}
 return out;
}
export function precisionPrepare(query,dictionary=null){
 const windows=recallWindows(query).map(win=>{
  const words=[...new Set(lexicalTerms(win.text))].slice(0,26),anchors=[];
  for(const w of words){
   const v=new Map(),add=(term,weight,why)=>{if(!term||term.length<3||v.get(term)?.weight>=weight)return;v.set(term,{term,weight,why})};
   add(w,1,'literal');
   for(const form of lexicalForms(w))if(form!==w)add(form,.8,'lexical form');
   for(const term of localTerms(w))add(term,.65,'Sola bilingual core');
   // Dictionary anchors prepared within the same query clause only.
   for(const a of dictionary?.windows?.flatMap(x=>x.anchors)??[]){if(a.word===w&&a.context===win.text)for(const x of a.variants)add(x.term,x.weight,x.why)}
   anchors.push({word:w,parts:[w],variants:[...v.values()]});
  }
  const phrases=phraseAnchors(win.text);
  for(const d of dictionary?.windows??[])if(d.text===win.text)for(const a of d.anchors)if(a.parts?.length>1)phrases.push(a);
  return {...win,anchors:[...phrases,...anchors]};
 });
 return {windows,status:dictionary?.status??{state:'core only'}};
}
// A local span, not an entire volume, must support a semantic match.
// No automatic identity resolution, source mutation, or inferred fact.
export function precisionRecall(prepared,body){
 if(!prepared?.windows?.length)return null;
 const sequence=wordList(body),index=positionIndex(sequence),positionsCache=new Map();let best=null;
 for(const win of prepared.windows){
  const options=[];
  for(const anchor of win.anchors)for(const v of anchor.variants){
   if(!positionsCache.has(v.term))positionsCache.set(v.term,phrasePositions(sequence,v.term,index).slice(0,64));
   for(const at of positionsCache.get(v.term)){const changed=v.why==='literal'&&sequence[at]!==v.term;options.push({...v,...(changed?{why:'lexical form',weight:.8}:{}),word:anchor.word,parts:anchor.parts,at,len:wordList(v.term).length})}
  }
  if(!options.length)continue;
  const ordered=[...options].sort((a,b)=>a.at-b.at);let end=0;
  // Examine a bounded number of starts while preserving actual local co-occurrence.
  for(let start=0;start<ordered.length;){
   const left=ordered[start].at;while(end<ordered.length&&ordered[end].at-left<=22)end++;
   const region=ordered.slice(start,end).sort((a,b)=>b.weight-a.weight||b.len-a.len||a.at-b.at);
   const usedQuery=new Set(),usedSource=new Set(),hits=[];
   for(const h of region){
    if(h.parts.some(w=>usedQuery.has(w))||Array.from({length:h.len},(_,i)=>h.at+i).some(i=>usedSource.has(i)))continue;
    h.parts.forEach(w=>usedQuery.add(w));for(let i=0;i<h.len;i++)usedSource.add(h.at+i);hits.push(h);
   }
   const semantic=hits.filter(h=>h.why!=='literal'),fixed=semantic.some(h=>h.why.includes('phrase'));
   const supported=hits.length>=2||fixed||win.anchors.length===1&&semantic.some(h=>/sense|lemma|translation/.test(h.why));
   if(supported&&semantic.length){
    const text=sequence.slice(Math.max(0,left-4),left+27).join(' '),polarity=negative(win.text)!==negative(text);
    const score=Math.min(8,semantic.reduce((n,h)=>n+h.weight*2,0)+Math.min(2,hits.filter(h=>h.why==='literal').length*.5))*win.weight*(polarity?.65:1);
    if(!best||score>best.score)best={score,hits:semantic.map(({word,term,why})=>({word,term,why})),matchedAnchors:hits.map(({word,term,why,at,len})=>({word,term,why,at,len})),polarity};
   }
   do{start++}while(start<ordered.length&&ordered[start].at===left);
  }
 }
 // Typed detail is independent of lexical windows, but never changes evidence.
 const num=numericRelation(prepared.windows[0]?.text??'',body);
 if(!best&&!num.exact.length&&!num.bare.length&&!num.competing.length)return null;
 return {...(best??{score:0,hits:[],polarity:false}),numbers:num};
}
