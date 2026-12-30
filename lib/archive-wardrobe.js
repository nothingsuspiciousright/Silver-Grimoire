// A small historical wardrobe callback, only during a genuine choice of
// clothes for the observed interlocutor. Approved archive fragments remain
// intact; this is neither an inventory nor an assertion of present ownership.
import {nominaSearchNames,matchedSearchNames,searchNameKey} from './nomina-search.js';
import {primaryProse} from './audit-source-packet.js';
import {eligibleEvidenceRow} from './evidence-sources.js';
const plain=t=>String(t??'').replaceAll('\u2800',' ');
const esc=t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const wardrobe=/(?:\b(?:wardrobe|outfit|dress(?:es)?|blouse|shirt|skirt|clothes|suit|coat|cardigan)\b|(?:гардероб|наряд|одежд|плать\p{L}*|блуз\p{L}*|рубаш\p{L}*|юбк\p{L}*|кардиган|пальто|пиджак|свитер))/iu;
const footwear=/(?:\b(?:shoes?|boots?|slippers?|sandals?|heels?)\b|(?:туфл\p{L}*|ботин\p{L}*|сапог\p{L}*|босонож\p{L}*|тапоч\p{L}*))/iu;
const choice=/(?:\b(?:would you (?:like|want)|do you (?:want|prefer)|what (?:will|would|do) you wear|choose|pick|buy|try on|look for)\b|(?:ты\s+(?:не\s+)?(?:хочешь|хотел[аи]? бы|предпочитаешь|выберешь|над[её]нешь)|(?:выбрать|подобрать|примерить|купить|что надеть|что ты над[её]нешь|подыскать|присмотреть)))/iu;
const second=/(?:\b(?:you|yourself|your)\b|(?<!\p{L})(?:ты|тебе|тебя|себе|твой|твоя|твои|твою)(?!\p{L}))/iu;
const style=/(?:\b(?:vintage|wardrobe|outfit|style|clothes)\b|(?:винтажн|гардероб|стил[ьяею]|наряд|одежд))/iu;
const offscreen=/(?:^|\n)\s*\[\s*(?:MEANWHILE|FLASHBACK|DREAM|LOCATION CHANGE|TIME OF DAY CHANGE|ALTERNATE|TIMESKIP)\b/iu;
const atStart=(text,index,subject=false)=>{
 const n=searchNameKey(text),ids=[];
 for(const [id,names] of index)if(names.some(x=>subject?new RegExp('^'+esc(x)+'\\s+[\\p{L}]','iu').test(plain(text).trim()):n===x))ids.push(id);
 return ids.length===1?ids[0]:null;
};
function observedInterlocutor(primary,rows,index,playerName,npcCue){
 // Explicit vocative in the current request, or the immediate speech
 // attribution in an observed, uninterrupted dialogue. A person mentioned
 // in the dialogue, pose list or nearby cutaway does not qualify.
 const p=plain(primary).trim().replace(/^["«“]\s*/u,'');
 let who=null;
 const vocative=p.match(/^([\p{L}][\p{L}\p{M}’' -]{1,60}),/u)?.[1];
 const address=vocative?atStart(vocative,index):null;
 if(!address&&!second.test(p))return null;
 {
  const tail=rows.slice(-3),r=tail.findLast(r=>!r.is_user&&eligibleEvidenceRow(r)&&!r.is_hidden&&r.extra?.type!=='narrator');
  if(!r)return null;
  const prose=plain(primaryProse(r)).trim(),ws=t=>plain(t).trim().replace(/\s+/gu,' ');if(!prose||prose.length>32000||!ws(prose).includes(ws(npcCue)))return null;
  const paras=prose.split(/\r?\n\s*\r?\n/u).filter(Boolean);
  const last=paras.at(-1),before=paras.at(-2);
  if(!last||offscreen.test(last)||!/^\s*["«“—–]/u.test(last))return null;
  const attribution=last.match(/(?:["»”]|[.!?])\s*[, ]*[-—–]\s*([^.!?;:\n]{3,110})/u)?.[1]??'';
  const names=matchedSearchNames(attribution,index);
  // Only an explicit named speech attribution or a pronoun referring to
  // a named subject in the immediately preceding narration.
  if(names.size===1){
   const id=[...names][0],aliases=index.get(id)??[],speech='(?:said|asked|added|murmured|ответил[аи]?|сказал[аи]?|спросил[аи]?|добавил[аи]?|пробормотал[аи]?|прошептал[аи]?)';
   const n=aliases.map(esc).join('|');
   if(n&&new RegExp('(?:^|\\s)(?:'+speech+'\\s+(?:'+n+')|(?:'+n+')\\s+'+speech+')(?![\\p{L}])','iu').test(attribution))who=id;
  }
  else if(names.size===0&&/(?:(?:said|asked|added|murmured)\s+(?:she|he)|(?:сказал[аи]?|ответил[аи]?|добавил[аи]?|спросил[аи]?|пробормотал[аи]?|прошептал[аи]?)\s+(?:она|он))(?!\p{L})/iu.test(attribution)&&before&&!offscreen.test(before)&&!/^\s*["«“—–]/u.test(before))who=atStart(before,index,true);
 }
 if(!who||address&&address!==who||matchedSearchNames(playerName??'',index).has(who))return null;
 return who;
}
// Restrict the historical hint to a distinctive article worn/prepared/
// acquired by a specific named subject. Never infer ownership from another
// person's outfit, a planned purchase, or a borrowed/returned garment.
const garment='(?:blouse|shirt|dress|skirt|cardigan|sweater|coat|jacket|capelet|waistcoat|boots?|shoes?|sandals?|slippers?)';
const descriptor='(?:[a-z]{3,}-[a-z]{3,}|cream|ivory|navy|blue|red|green|black|white|grey|gray|brown|silk|wool|linen|cotton|fitted|vintage|leather|knitted|woollen|velvet|lace|pleated|striped|floral)';
const itemPattern=new RegExp('\\b(?:her|his|their|own)\\s+((?:'+descriptor+'\\s+){1,4}'+garment+')\\b','giu');
const action=/\b(?:wore|wearing|put on|dressed in|ironed|iron|tried on|bought|purchased|owned|carried|held|laid out|prepared|brought|packed|unpacked|sewed|made)\b/iu;
const unsafe=/\b(?:not|never|borrowed|lent|returned|lost|sold|destroyed|gave away|would|might|could|planned|wanted|wished|imagined|thought about|asked|told|looked at|considered|noticed|saw|watched|heard|helped|described|mentioned|showed|someone|another)\b/iu;
const openChoice=/(?:\b(?:something|wardrobe|outfit|clothes)\b|(?:что[- ]нибудь|чего[- ]нибудь|гардероб|одежд|наряд))/iu;
const itemGroup=t=>footwear.test(t)?'foot':/\b(?:dress(?:es)?)\b|плать\p{L}*/iu.test(t)?'dress':/\b(?:blouse|shirt|sweater|cardigan)\b|блуз\p{L}*|рубаш\p{L}*|свитер|кардиган/iu.test(t)?'top':/\b(?:skirt)\b|юбк\p{L}*/iu.test(t)?'skirt':/\b(?:coat|jacket|capelet|waistcoat|suit)\b|пальто|пиджак|куртк/iu.test(t)?'outer':null;
function observedGarment(text,who,index,group){
 const raw=plain(text);
 if(raw.length>720)return false;
 const actorNames=(index.get(who)??[]).filter(n=>/^[a-z][a-z ]{2,60}$/u.test(n)).sort((a,b)=>b.length-a.length);
 if(!actorNames.length)return false;
 const actor=new RegExp('(?:^|[,;.]\\s+|\\b(?:while|and|then)\\s+)('+actorNames.map(esc).join('|')+')\\s+','giu');
 for(const m of raw.matchAll(actor)){
  const clause=raw.slice(m.index+m[0].length).split(/;|\.(?=\s|$)/u,1)[0].slice(0,240);
  for(const g of clause.matchAll(itemPattern)){
   const prefix=clause.slice(0,g.index),item=g[1],kind=itemGroup(item);
   if(!kind||(group==='clothing'?kind==='foot':kind!==group)||!action.test(prefix)||unsafe.test(prefix)||/\b(?:returned|sold|lost|destroyed|gave away|lent|borrowed)\b/iu.test(clause.slice(g.index+g[0].length)))continue;
   // A possessive mention of someone else's object (e.g. Bella put
   // Mell's folder away and ironed her blouse) isn't a second subject.
   const others=matchedSearchNames(prefix.replace(/\b[\p{L}][\p{L}\p{M}-]*['’]s\b/gu,' '),index);
   if([...others].some(a=>a!==who))continue;
   return g[0];
  }
 }
 return null;
}
export function archiveWardrobeContinuity(cards,{primary='',sceneText='',npcCue='',entities=[],rows=[],playerName='',planAllowed=true,current=null,measure}={}){
 const q=plain(primary);
 if(!planAllowed||!npcCue.trim()||!q.trim()||!sceneText.trim()||q.length>500||!choice.test(q)||( !wardrobe.test(q)&&!footwear.test(q))||typeof measure!=='function')return null;
 // Ordinary fashion discussion may span dresses, shirts and skirts; an
 // explicit footwear choice never reopens the other group.
 const specific=itemGroup(q),group=specific==='foot'?'foot':openChoice.test(q)&&style.test(q)?'clothing':specific;
 if(!group)return null;
 const index=nominaSearchNames(entities),who=observedInterlocutor(q,rows,index,playerName,npcCue);
 if(!who)return null;
 const visible=matchedSearchNames(sceneText.slice(0,2400),index);if(!visible.has(who))return null;
 const selected=cards.slice(0,512).filter(c=>!c.archivePlan&&c.archiveFragment&&(!current||c.sourceRanges.every(([a,b])=>{for(let n=a;n<=b;n++)if(current[n-1]!==true)return false;return true;}))&&measure(c.line)<=240).map(c=>({card:c,item:observedGarment(c.f?.text,who,index,group)})).filter(x=>x.item).sort((a,b)=>b.card.index-a.card.index||measure(a.card.line)-measure(b.card.line)||a.card.id.localeCompare(b.card.id))[0];
 if(!selected)return null;
 const actor=entities.find(e=>e.id===who)?.ru??entities.find(e=>e.id===who)?.en;
 if(!actor||!/^[\p{L}\p{M} .’'-]{1,100}$/u.test(actor))return null;
 return {...selected,actor};
}
// Preserve the exact selected original excerpt, as well as a short exact
// phrase from the approved version, so a shirt/blouse naming variation
// does not erase the previous wardrobe observation. Never add another card.
export function annotateWardrobeContinuity(selected,hint,measure){
 if(!hint||selected.id!==hint.card.id||!selected.archiveFragment||selected.archivePlan||!hint.card.f.text.includes(hint.item))return selected;
 const ranges=hint.card.sourceRanges.map(([a,b])=>a===b?'m'+a:'m'+a+'–m'+b).join(', ');
 const note='[WARDROBE CONTINUITY · approved historical wording '+ranges+'] '+hint.actor+': “'+hint.item+'”. Recall this prior article before assuming first acquisition. Present custody unconfirmed; distinct items or new purchases remain possible. [/WARDROBE CONTINUITY]';
 if(!selected.line.endsWith('[/ARCHIVED EXCERPT]'))return selected;
 const line=selected.line.slice(0,-'[/ARCHIVED EXCERPT]'.length)+note+'\n[/ARCHIVED EXCERPT]';
 if(measure(line)>420||measure(line)-measure(selected.line)>90)return selected;
 return {...selected,line,wardrobeContinuity:true};
}
