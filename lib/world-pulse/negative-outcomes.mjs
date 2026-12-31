// Retrieval only: a recent, explicitly tracked resource/obligation can
// depend on the result of an earlier request. Preserve the existing
// journal annotation and its audience. Never infer a refusal from silence,
// convert a one-time refusal into a ban, or close/reopen a duty here.
import {lexicalTerms,lexicalForms,localTerms} from '../linguistic-precision.js';
const normalized=s=>String(s??'').normalize('NFKC').toLowerCase().trim();
const forms=s=>new Set(lexicalTerms(s).flatMap(w=>lexicalForms(w)));
const matches=(set,words)=>words.some(w=>lexicalForms(w).some(k=>set.has(k)));
const refusal=/(?<!\p{L})(?:refused|declined|denied|turned down|left empty-handed|left without|отказал[аи]?|отказался|отказалась|отклонил[аи]?|уш[её]л ни с чем|ушла ни с чем|не получил[аи]?)(?!\p{L})/iu;
const attempt=/(?<!\p{L})(?:asked|requested|demanded|demanding|offered|sought|tried to|attempted|to buy|to sell|to borrow|попросил[аи]?|потребовал[аи]?|предложил[аи]?|пытал(?:ся|ась)|купить|продать|одолжить)(?!\p{L})/iu;
const uncertain=/(?<!\p{L})(?:might|may|would|could|if|whether|perhaps|suspected|imagined|pretended|rumou?r|not|never|не|если|возможно|якобы|предположил[аи]?)(?!\p{L})/iu;
const limited=/(?<!\p{L})(?:only|last|low|scarce|shortage|exhausted|depleted|restricted|rationed|insufficient|unavailable|out of|without|только|последн[а-я]*|не хватает|нехватк[а-я]*|дефицит[а-я]*|исчерпан[а-я]*|ограничен[а-я]*|кончил[а-я]*|остал[а-я]*)(?!\p{L})/iu;
const restored=/(?<!\p{L})(?:restocked|replenished|resupplied|fully restored|plentiful|пополнил[а-я]*|восполнен[а-я]*|восстановлен[а-я]*)(?!\p{L})/iu;
const generic=new Set('resource condition obligation person stock request task plan state item supply amount access'.split(' '));
export function negativeOutcomeCompanions(state,optionalRows,{highWater,primary='',delegated=false,projectAudience=r=>r,measure}={}){
 const chosen=new Set();
 if(!optionalRows.length||!Number.isInteger(highWater))return chosen;
 const cue=delegated?null:new Set(lexicalTerms(primary).slice(0,100).flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 // Only a current, independently tracked slot, not a recalled or
 // archived plan. Restrict to recent state so repeated old episodes
 // never acquire compulsory residency after the story moves on.
 const anchors=state.active.flatMap(r=>{
  if(r.status!=='active'||r.archived||r.source>highWater||highWater-r.source>64||!['state','task','thread'].includes(r.kind)||!r.slot||!r.known?.length||projectAudience(r).audienceWarning)return [];
  const slot=/^(?:condition:resource|obligation):(.+)$/u.exec(r.slot);
  if(!slot)return [];
  if(r.slot.startsWith('condition:resource:')&&(!limited.test(r.text)||restored.test(r.text)))return [];
  const terms=lexicalTerms(slot[1].split(':').at(-1).replace(/[-_]/g,' ')).filter(w=>w.length>=4&&!generic.has(w));
  if(!terms.length)return [];
  const text=forms(r.text);
  const owner=slot[1].split(':').slice(0,-1).join(':');
  const ownerWords=lexicalTerms(owner.replace(/[-_:]/g,' ')).filter(w=>w.length>=3&&!generic.has(w));
  const ownerName=normalized(owner).replace(/[-_:]+/g,' ');
  const ownerHolders=r.known.filter(n=>normalized(n)===ownerName);
  if(!ownerHolders.length&&!ownerWords.length)return [];
  const keys=terms.filter(w=>matches(text,[w]));
  if(!keys.length)return [];
  // A non-delegated turn needs an actual object or duty cue. Names on
  // their own do not recall a history of unrelated refusals.
  if(!delegated&&!matches(cue,keys))return [];
  return [{r,keys,ownerWords,ownerHolders:new Set(ownerHolders.map(normalized)),known:new Set(r.known.map(normalized))}];
 }).sort((a,b)=>b.r.source-a.r.source);
 if(!anchors.length)return chosen;
 // Scan only the recent time window once; avoid repeatedly tokenizing
 // all old optional rows for every unrelated active stock.
 const byHolder=new Map();
 for(const r of optionalRows){
  if(r.archived||r.status!=='active'||!['thread','knowledge'].includes(r.kind)||r.scope!=='HIDDEN'||(r.known?.length??0)<2||highWater-r.source>160||!attempt.test(r.text)||!refusal.test(r.text)||uncertain.test(r.text.replace(refusal,'')))continue;
  const projected=projectAudience(r);
  if(projected.audienceWarning||projected.text!==r.text||(projected.known?.length??0)<2||typeof measure==='function'&&measure(JSON.stringify(projected))>240)continue;
  const entry={r,words:forms(r.text),known:new Set(projected.known.map(normalized))};
  for(const name of entry.known){const list=byHolder.get(name)??[];list.push(entry);byHolder.set(name,list);}
 }
 const used=new Set();
 for(const a of anchors){
  const key=a.r.slot+'|'+[...a.known].sort().join('|');if(used.has(key))continue;
  const names=a.ownerHolders.size?a.ownerHolders:a.known;
  let best=null;
  for(const name of names)for(const e of byHolder.get(name)??[]){
   const r=e.r;
   if(chosen.has(r.id)||r.source>=a.r.source||a.r.source-r.source>96||!a.ownerHolders.size&&!a.ownerWords.every(w=>matches(e.words,[w]))||!a.keys.every(w=>matches(e.words,[w])))continue;
   if(!best||r.source>best.source||r.source===best.source&&r.id.localeCompare(best.id)<0)best=r;
  }
  if(!best)continue;
  used.add(key);chosen.add(best.id);if(chosen.size>=2)break;
 }
 return chosen;
}
