// A conservative, projection-only claim overlap check. It detects copied
// distinctive qualifiers from earlier restricted records. It is NOT a
// semantic classifier, identity merger, declaration of truth, or disclosure.
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е');
const words=s=>norm(s).match(/[\p{L}\p{N}]+/gu)??[];
const stop=new Set('a an the and or but if in on of with to from at for by as is was were be been being that this these those their his her its our your they them he she it said after before during then while into over under around outside near about и или но а в во на по о об от до из за с со у к ко для про это тот та те его ее их был была были что как после перед когда пока через около возле'.split(' '));
const meaningful=w=>w.length>=3&&!stop.has(w)&&!/^[0-9]+$/.test(w);
const unit=/^(?:yards?|met(?:er|re)s?|miles?|feet|foot|inches?|centimet(?:er|re)s?|kilomet(?:er|re)s?|cm|km|kg|pounds?|hours?|minutes?|seconds?|months?|weeks?|days?|years?|dollars?|euros?|rubles?|percent|points?|ярд[а-я]*|метр[а-я]*|километр[а-я]*|сантиметр[а-я]*|миль|мил[яию]|фут[а-я]*|час[а-я]*|минут[а-я]*|секунд[а-я]*|месяц[а-я]*|недел[а-я]*|дн[а-я]*|год[а-я]*|лет|рубл[а-я]*|процент[а-я]*|кг|см|км)$/u;
// Only hidden qualifiers whose meaning is not established merely by
// physical perception. A common activity, location, name, or schedule
// alone is never a conflict. Restriction signals cover legal, health,
// financial, concealed origin/status and comparable private details.
const privateQualifier=/(?:^| )(?:restrain[a-z]*|probation|parole|bail|court|custod[a-z]*|diagnos[a-z]*|prescri[a-z]*|dosage|medic[a-z]*|salary|debt|inherit[a-z]*|password|passcode|secret[a-z]*|conceal[a-z]*|undisclosed|classified|confidential|adopt[a-z]*|paternity|maternity|судебн[а-я]*|запрет[а-я]*|испытательн[а-я]*|условн[а-я]*|диагноз[а-я]*|назначен[а-я]*|рецепт[а-я]*|дозиров[а-я]*|зарплат[а-я]*|долг[а-я]*|наследств[а-я]*|парол[а-я]*|секрет[а-я]*|тайн[а-я]*|скрыт[а-я]*|усынов[а-я]*|отцовств[а-я]*)(?: |$)/u;
const observation=/(?:^| )(?:saw|seen|observed|noticed|spotted|glimpsed|watched|photographed|filmed|smelled|видел[а-я]*|увидел[а-я]*|заметил[а-я]*|наблюдал[а-я]*|сфотографировал[а-я]*|почуял[а-я]*|разглядел[а-я]*)(?: |$)/u;
const disclosure=/(?:^| )(?:told|informed|disclosed|revealed|confessed|read|showed|explained|heard|said|reported|given|gave|показал[а-я]*|сообщил[а-я]*|рассказал[а-я]*|прочитал[а-я]*|услышал[а-я]*|выслушал[а-я]*|сказал[а-я]*|объяснил[а-я]*|вручил[а-я]*|признал[а-я]*)(?: |$)/u;
function signatures(value,{observed=false}={}){
 if(observed){
  // Only the clause of the specific perception is relevant. A preceding
  // conversation about something else does not establish this qualifier.
  const out=new Set();
  for(const clause of String(value??'').split(/[;.!?]/u)){
   const w=words(clause);
   let perceiving=false,start=0;
   for(let i=0;i<=w.length;i++){
    if(i===w.length||observation.test(w[i])||disclosure.test(w[i])){
     if(perceiving)for(const k of signatures(w.slice(start,i).join(' ')))out.add(k);
     if(i<w.length){perceiving=observation.test(w[i]);start=i+1;}
    }
   }
  }
  return out;
 }
 const w=words(value),out=new Set();
 // A quantity plus its exact unit and a meaningful qualifier is much more
 // discriminating than a shared surname, weekday, number or location alone.
 for(let i=0;i+2<w.length;i++){
  if(/^\d+$/.test(w[i])&&unit.test(w[i+1])&&privateQualifier.test(w[i+2]))out.add('quantity:'+w.slice(i,i+3).join(' '));
 }
 // Longer copied substantive phrases (including nonnumeric secrets) are
 // useful only as a restriction signal, never as proof of equivalence.
 for(let i=0;i+6<=w.length;i++){
  const span=w.slice(i,i+6);if(span.filter(meaningful).length>=4&&privateQualifier.test(span.join(' ')))out.add('phrase:'+span.join(' '));
 }
 return out;
}
// Exact written proper-name pair in both claims; no inferred alias or
// transliteration. Each overlapping signal also requires this shared subject.
function names(value){
 const s=String(value??'').normalize('NFKC'),out=new Set();
 for(const run of s.matchAll(/(?:^|[^\p{L}\p{N}])((?:\p{Lu}[\p{L}\p{M}-]+[ \u2800]+)+\p{Lu}[\p{L}\p{M}-]+)/gu)){
  const ns=words(run[1]);for(let i=0;i+1<ns.length;i++)if(meaningful(ns[i])&&meaningful(ns[i+1]))out.add(ns.slice(i,i+2).join(' '));
 }
 return out;
}
const sameKnown=(candidate,prior)=>candidate.every(n=>prior.some(p=>norm(p)===norm(n)));
const keyOf=r=>JSON.stringify([r.id,r.source,r.text,r.result,r.scope,r.known]);
export function compoundAudienceGuard(rows,{sourceOK=()=>true}={}){
 const index=new Map(),seen=new Set(),profiles=new WeakMap(),cache=new WeakMap();
 const profile=r=>{
  if(!profiles.has(r)){const text=[r.text,r.result].filter(Boolean).join(' ; ');profiles.set(r,{sigs:signatures(text),observed:signatures(text,{observed:true}),names:names(text)});}
  return profiles.get(r);
 };
 for(const r of rows){
  if(!r||r.scope!=='HIDDEN'||!r.known?.length||!Number.isSafeInteger(r.source)||!sourceOK(r.source)||seen.has(keyOf(r)))continue;
  seen.add(keyOf(r));const p=profile(r);
  if(!p.names.size)continue;
  for(const k of p.sigs){const a=index.get(k)??[];a.push(r);index.set(k,a);}
 }
 return row=>{
  if(!row||!row.known?.length||!Number.isSafeInteger(row.source)||!sourceOK(row.source))return row;
  if(cache.has(row))return cache.get(row);
  const p=profile(row);let result=row;
  if(p.names.size){
   // Group overlapping earlier snapshots by claim ID. The most recent
   // matching snapshot wins for each ID; do not reimpose a superseded
   // audience after an existing explicit journal disclosure.
   const earlier=new Map();
   for(const k of p.observed)for(const prior of index.get(k)??[]){
    if(prior.id===row.id||prior.source>=row.source||!Array.from(profile(prior).names).some(n=>p.names.has(n)))continue;
    const prev=earlier.get(prior.id);
    if(!prev||prev.source<prior.source)earlier.set(prior.id,prior);
   }
   if([...earlier.values()].some(prior=>!sameKnown(row.known,prior.known))){
    result={...row,scope:row.scope==='HIDDEN'?'HIDDEN':'UNSPECIFIED',known:[],audienceWarning:'Mixed claim overlaps an earlier restricted detail; no confirmed audience for the whole annotation. Use original scene for independent observations.'};
   }
  }
  cache.set(row,result);return result;
 };
}
