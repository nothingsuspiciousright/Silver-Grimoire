import {stripDelta} from './world-pulse/anima.mjs';
import {stripMemoryNotes} from '../public/recap-notes.js';
import {recapEnvelope} from './recap-envelope.js';
import {primaryProse} from './audit-source-packet.js';
import {numericKeys} from './linguistic-precision.js';
import {CORE} from './linguistic-lexicon.js';

export const RECAP_GENERATION_RULES='End with one <en><details closed><summary>recap</summary> followed by the full literary recap and </details></en>. Use flowing chronological prose only. Preserve causes, actual disclosures and who learned what. Attribute immediate thoughts, motives, feelings and reactions already shown without making them public knowledge. Keep established detail and language. Omit technical records, question markers, JSON, withheld information, duplicate poses and audit fields. Silently check it against this turn. Preserve chronology, locations, participants, who did what to whom, important objects and their quantities, dates, commitments and resulting changes, including later reported outcomes, practical advice and who heard them for previously tracked actions. Preserve the explicit outcome of consequential attempts and requests, including refusal or failure and what was not obtained; distinguish from an unanswered request and from a lasting restriction. Distinguish plans, beliefs and private knowledge from events. Do not invent actions, words or feelings for the player. Correct discrepancies, preserve uncertainty and omit unsupported details. Do not output the check or add another recap.';

// Keep both optional journals outside the reader-facing recap. World Pulse
// owns the position immediately before <en> whenever a world delta is needed.
export const RECAP_NOTE_RULES=' After </ru> and any pose or status blocks, collect only qualifying annotations requested below in ONE hidden HTML comment. Start with <!--SC_MEMORY on its own line, then one annotation per line, then --> on its own line. Default to zero annotations. Omit the whole comment when empty. Never put it inside <ru> or <en>. The recap stands on its own as literary prose. Never add a second summary, pose list, audit or invented event to fill a field. Use plain ASCII for delimiters. Then, only if independently requested, place the separate SC_WORLD_DELTA comment immediately before <en>. Close the literary recap last.';

// Deliberately narrower than retrieval. Never turn a similarity score or a
// number on its own into a claim that two details describe the same thing.
const numbers=new Map();
for(const [value,forms] of [
 'zero ноль','one один одна одно одну','two два две','three три','four четыре','five пять',
 'six шесть','seven семь','eight восемь','nine девять','ten десять','eleven одиннадцать',
 'twelve двенадцать','thirteen тринадцать','fourteen четырнадцать','fifteen пятнадцать',
 'sixteen шестнадцать','seventeen семнадцать','eighteen восемнадцать','nineteen девятнадцать'
].entries())for(const form of forms.split(' '))numbers.set(form,String(value));

// Opt in concrete nouns only. Reuse the bilingual vocabulary without
// stemming arbitrary words, merging name aliases or extending synonyms.
const items=new Map(),modifiers=new Set(['cream','кремовый','кремовых','кремовые','кремового']);
const objects=new Set('envelope letter key ticket ring candle bell spoon notebook lantern coin feather rose violin flute portrait package parcel scarf glove pendant brooch ribbon photograph'.split(' '));
const attributes=new Set('silver gold copper brass iron wood glass porcelain bronze pearl red blue green white black yellow purple scarlet silk wool leather'.split(' '));
for(const line of CORE.split('\n')){
 const [en,ru]=line.split('|');if(!ru)continue;
 const key=en.split(' ')[0];
 if(objects.has(key)){
  for(const word of [key,key+'s',...ru.split(' ')])items.set(word,key);
 }
 if(attributes.has(key))for(const word of (en+' '+ru).split(' '))modifiers.add(word);
}
for(const [key,forms] of Object.entries({
 envelope:'конверты конвертов',letter:'писем',ticket:'билетов',ring:'колец',candle:'свечей',
 coin:'монета монету монеты монет',note:'нота ноту ноты нот',book:'книга книгу книги книг',
 bottle:'бутылка бутылку бутылки бутылок',button:'пуговица пуговицу пуговицы пуговиц',
 key:'ключи ключей',lantern:'фонарей',ribbon:'лент',violin:'скрипок',flute:'флейт',brooch:'brooches брошей'
}))for(const word of [key,key+'s',...forms.split(' ')])items.set(word,key);

const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u2800/g,' ');
const uncertain=/(?:^|[^\p{L}])(?:no|not|never|neither|or|if|might|may|would|could|perhaps|about|around|approximately|nearly|almost|between|up to|at least|at most|more than|less than|не|без|или|если|бы|может|могла?|возможно|около|примерно|почти|до|между|более|менее|несколько)(?!\p{L})/iu;
const range=/\bfrom\s+.{1,48}?\s+to\b|\d\s*[-–—]\s*\d|\b(?:hundred|thousand|million)\s+and\b/iu;
const compound=/^(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто|сто|двести|триста|четыреста|тысяч[аи]?)$/u;
const annotation=/^\s*(?:ECHO\b|(?:HIDDEN|INTERIOR|UNRESOLVED|UPDATE)\s*\[)/iu;
function details(text){
 const found=new Map();
 const add=(key,value)=>{
  if(!found.has(key))found.set(key,new Set());
  found.get(key).add(value);
 };
 for(const line of normalize(text).split(/\r?\n/u)){
  if(annotation.test(line))continue;
  for(const clause of line.split(/[!;]+|\.(?=\s|$)/u)){
   if(!clause.trim()||clause.includes('?')||uncertain.test(clause)||range.test(clause.replace(/\b\d{4}-\d{2}-\d{2}\b/gu,'')))continue;
   if(/\d/u.test(clause))for(const k of numericKeys(clause).typed){
    const [kind,unit]=k.split(':');
    if(kind==='time'&&/\b[ap]\.?m\.?\b/iu.test(clause))continue;
    add(kind==='money'?kind+':'+unit:kind,k);
   }
   const words=clause.split(/\s+/u);
   for(let i=0;i<words.length-1;i++){
    const w=words[i].replace(/^["«“(]+/u,'');
    const value=numbers.get(w)??(/^\d{1,4}$/u.test(w)?String(Number(w)):null);
    if(value===null||i&&(compound.test(words[i-1])||/[\d–—-]$/u.test(words[i-1])))continue;
    if(i>=2&&words[i-1]==='to'&&(numbers.has(words[i-2])||/^\d+$/u.test(words[i-2])))continue;
    let j=i+1;
    while(j<i+3&&modifiers.has(words[j]))j++;
    const item=items.get(words[j]?.replace(/[,.)»"”]+$/u,''));
    if(item)add('count:'+item,value);
   }
  }
 }
 return found;
}

// A timestamp at the start of an independent prose clause can be certain
// even if a later phrase discusses uncertainty, a denial or a plan. Use this
// only to abstain from a false single-value contradiction, never to create
// a new typed detail or certify a recap as factually complete.
function hasExplicitClockAnchor(text,key){
 for(const line of normalize(text).split(/\r?\n/u)){
  if(annotation.test(line))continue;
  for(const clause of line.split(/[!;]+|\.(?=\s|$)/u)){
   if(clause.includes('?'))continue;
   const m=/^\s*(?:at|в)\s+([01]?\d|2[0-3]):([0-5]\d)(?=\s|[,.:;)]|$)/iu.exec(clause);
   if(!m||'time:'+Number(m[1])+':'+m[2]!==key)continue;
   // A hypothetical beginning directly after the clock is not evidence that
   // the clock refers to an actual event. Ordinary later negations do not
   // erase the temporal anchor of the sentence.
   const rest=clause.slice(m[0].length).replace(/^[\s,;:—–-]+/u,'');
   if(/^(?:if|unless|perhaps|maybe|supposedly|allegedly|если|возможно|может\s+быть|якобы)(?![\p{L}])/iu.test(rest))continue;
   return true;
  }
 }
 return false;
}

export function originalWithoutNotes(row,envelope){
 if(row.is_user)return row.mes;
 const prose=envelope?row.mes.replace(envelope.wrapper,''):row.mes;
 return stripDelta(stripMemoryNotes(prose));
}

// Keep the structural envelope available to ECHO, Psyche and original
// evidence checks. This is a disposable reading of the active swipe.
export function selectRecap(row,envelope=row.is_user?null:recapEnvelope(row.mes)){
 const original=originalWithoutNotes(row,envelope);
 if(row.is_user||!envelope)return {recap:null,original};
 const raw=row.mes;
 const normal={recap:envelope,original};
 if(!original.trim()||raw.length>128000)return normal;
 const claims=details(envelope.text);
 if(!claims.size)return normal;
 const evidence=details(primaryProse({mes:original}));
 for(const [key,values] of claims){
  const known=evidence.get(key);
  if(values.size===1&&known?.size===1&&!known.has(values.values().next().value)){
   if(key==='time'&&(hasExplicitClockAnchor(envelope.text,known.values().next().value)||hasExplicitClockAnchor(primaryProse({mes:original}),values.values().next().value)))continue;
   return {recap:null,original,reason:key.startsWith('count:')?'recap-quantity':'recap-detail'};
  }
 }
 return normal;
}

export function recapSource(row){
 if(row.is_user)return {text:row.mes,fallback:false};
 const {recap,original,reason}=selectRecap(row);
 return recap?{text:recap.text,fallback:false}:{text:original,fallback:true,...(reason?{reason}:{})};
}
