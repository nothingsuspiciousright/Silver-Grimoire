// Recent original-source breadcrumbs for distinctive mobile objects not yet
// represented by a reviewed custody/location state. No new fact, slot,
// inferred identity, ownership, audience or wardrobe catalogue is created.
import {primaryProse} from './audit-source-packet.js';
import {readSceneHeader} from './memory-layers.js';
import {selectedEvidenceRow} from './source-selection.js';
import {lexicalForms} from './linguistic-precision.js';

const portable=/^(?:raincoat|coat|jacket|cloak|umbrella|bag|satchel|backpack|suitcase|case|box|parcel|envelope|letter|wallet|notebook|book|camera|key|phone|scarf|brooch|bracelet|pendant|locket|flashlight|дождевик[а-яё]*|плащ[а-яё]*|пальто|куртк[а-яё]*|зонт[а-яё]*|сумк[а-яё]*|сатчелл[а-яё]*|рюкзак[а-яё]*|чемодан[а-яё]*|коробк[а-яё]*|пакет[а-яё]*|конверт[а-яё]*|письм[а-яё]*|кошел[а-яё]*|блокнот[а-яё]*|тетрад[а-яё]*|книг[а-яё]*|камер[а-яё]*|ключ[а-яё]*|телефон[а-яё]*|шарф[а-яё]*|брош[а-яё]*|браслет[а-яё]*|кулон[а-яё]*|медальон[а-яё]*|фонар[а-яё]*)$/iu;
const movement=/\b(?:took|take|carried|carry|picked up|packed|unpacked|left|placed|put|hung|removed|wore|wearing|no longer (?:had|wore|wearing|on|in|there|present)|not (?:wearing|on)|was gone|was missing)\b|(?:надел|набросил|накину[лв]|накинула|стяну[лв]|стянула|сня[лв]|сняла|взя[лв]|взяла|прихватил|прихватила|оставил|оставила|положил|положила|убрал|убрала|сбросил|сбросила|ун[её]с|прин[её]с|перен[её]с|сложил|сложила|уже не было|не оказалось|бросил|бросила|забрал|забрала)/iu;
const absent=/\b(?:no longer|was gone|was missing|not wearing|not on)\b|уже не было|не оказалось/iu;
const transition=/(?:^|\n)\s*\[(?:LOCATION CHANGE|MEANWHILE|TIMESKIP)\b/iu;
const unsafe=/\b(?:blood|pistol|gun|knife|naked|nude|rape|sex(?:ual)?|orgasm|condom|nipple|penetrat\w*|tortur\w*)\b|(?:кров[ьи]|пистолет|выстрел|оружи|нож[а-яё]*|обнаж[а-яё]*|гол[а-яё]*\s+тел[а-яё]*|изнасил|оргазм|презерватив|соск[а-яё]*|член[а-яё]*|проникнов|пытк[а-яё]*)/iu;
const stop=new Set('with from into over under through then there were which their those this had has and was but not her him his she they that them some about near where when только очень прямо рядом около возле под над через чтобы когда потому который которая которой него нее неё ним ней или его её ее этот эта этих свои свою свой самой своим снова ещё еще такой такую было была были быть'.split(' '));
const norm=w=>w.normalize('NFKC').toLowerCase().replace(/ё/g,'е');
const stem=w=>lexicalForms(norm(w)).filter(x=>x.length>=4).sort((a,b)=>a.length-b.length||a.localeCompare(b))[0]??norm(w);
// Common inflected short stems from the portable-head grammar, only for
// finding quotations. They never determine physical identity or custody.
const head=w=>{const n=norm(w);return /^(?:дождевик|плащ|пальто|куртк|зонт|сумк|сатчелл|рюкзак|чемодан|коробк|пакет|конверт|письм|кошел|блокнот|тетрад|книг|камер|ключ|телефон|шарф|брош|браслет|кулон|медальон|фонар)/u.exec(n)?.[0]??n};
const eligible=r=>r&&!r.is_system&&!r.is_hidden&&r.extra?.type!=='narrator'&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true&&selectedEvidenceRow(r);
const plain=s=>String(s??'').replaceAll('\u2800',' ');
const words=s=>[...s.matchAll(/[\p{L}]{3,}(?:-[\p{L}]{3,})?/gu)];
function names(text){
 const out=new Map();
 // Require a portable head with a specific two-word modifier phrase;
 // a bare jacket, sock, shirt, or generic outfit never qualifies.
 for(const m of text.matchAll(/(?:^|[^\p{L}])([\p{L}]{3,})\s+(?:with|с|со)\s+([\p{L}]{4,}(?:-[\p{L}]{3,})?)\s+([\p{L}]{4,}(?:-[\p{L}]{3,})?)(?![\p{L}])/giu)){
  if(!portable.test(m[1])||stop.has(norm(m[2]))||stop.has(norm(m[3]))||unsafe.test(m[0]))continue;
  out.set(JSON.stringify([head(m[1]),stem(m[2]),stem(m[3])]),{head:head(m[1]),label:m[0].trim().replace(/^[^\p{L}]+/u,'')});
 }
 // Distinctive compound before the noun, e.g. bunny-eared raincoat.
 for(const m of text.matchAll(/(?:^|[^\p{L}])([\p{L}]{4,}-[\p{L}]{4,})\s+([\p{L}]{3,})(?![\p{L}])/giu)){
  if(!portable.test(m[2])||unsafe.test(m[0]))continue;
  out.set(JSON.stringify([head(m[2]),norm(m[1])]),{head:head(m[2]),label:m[0].trim().replace(/^[^\p{L}]+/u,'')});
 }
 return out;
}
function observations(text,name){
 const fragments=[];
 // Sentence-sized original excerpts, with no inference across clauses.
 for(const segment of text.split(/\n+|(?<=[.!?])\s+/u)){
  const s=segment.trim();if(!s||!movement.test(s))continue;
  for(const w of words(s)){
   if(!portable.test(w[0])||head(w[0])!==name.head)continue;
   let lo=Math.max(0,w.index-85),hi=Math.min(s.length,w.index+w[0].length+100);
   if(lo>0){const gap=s.indexOf(' ',lo);if(gap>=0&&gap<w.index)lo=gap+1;}
   if(hi<s.length){const gap=s.lastIndexOf(' ',hi);if(gap>w.index+w[0].length)hi=gap;}
   const excerpt=s.slice(lo,hi).trim();
   if(excerpt.length<20||unsafe.test(excerpt)||!movement.test(excerpt)||/[<>]|<!--|\[CURRENT POSES/u.test(excerpt))continue;
   if(!fragments.some(x=>x.text===excerpt))fragments.push({text:excerpt,absence:absent.test(excerpt),leading:lo>0,trailing:hi<s.length});
  }
 }
 return fragments;
}
export function recentRelicariumTrails(rows,{covered=new Set(),timeline=null,recent=2,measure,budget=280,reviewed=[]}={}){
 if(!covered.size||typeof measure!=='function'||budget<100)return [];
 // Bounded by both selected row count and actual story text. Never scan all
 // clothes or mine a deep archive on every request.
 const end=rows.length,entries=[],byKey=new Map();let chars=0;
 for(let i=end-1;i>=Math.max(0,end-32);i--){
  const r=rows[i],ref=r?._memoryRef;if(!eligible(r)||!ref?.id||!ref?.hash||timeline?.changes?.size&&timeline.current?.[i]!==true)continue;
  const text=plain(r.is_user?r.mes:primaryProse(r));if(!text.trim()||text.length>32000||chars+text.length>160000)continue;
  chars+=text.length;const map=names(text);
  const location=r.is_user?'':readSceneHeader(r.mes).location??'';
  const e={i,ref,text,names:map,location,transition:transition.test(text)};entries.push(e);
  for(const [key,n] of map){const hits=byKey.get(key)??[];hits.push({...e,name:n});byKey.set(key,hits);}
 }
 let cutoff=0,left=Math.max(1,recent);for(let i=end-1;i>=Math.max(0,end-32);i--)if(eligible(rows[i])&&--left===0){cutoff=i;break;}
 const candidates=[];
 for(const [key,hits] of byKey){
  if(hits.length<2)continue;
  const latest=hits[0];if(latest.i>=cutoff||!covered.has(latest.ref.id))continue;
  // A competing distinctive phrase for the same noun is ambiguous. A
  // later bare mention might be an untracked change; do not resurrect the
  // earlier item using that ambiguous observation.
  if(entries.some(e=>e.i>latest.i&&observations(e.text,latest.name).length>0))continue;
  if([...latest.names].some(([k,n])=>k!==key&&n.head===latest.name.head))continue;
  const movedScene=latest.transition||entries.some(e=>e.i>latest.i&&latest.location&&e.location&&latest.location!==e.location);
  if(!movedScene)continue;
  if(reviewed.some(f=>f.kind==='anima'&&f.category==='object'&&f.source?.id===latest.ref.id&&names(plain(f.quote??'')).has(key)))continue;
  const snippets=observations(latest.text,latest.name);if(!snippets.length)continue;
  const first=snippets[0],last=snippets.at(-1),parts=first===last?[first]:[first,last];
  // The raw excerpts are evidence locators, not a canonical assertion.
  // Do not emit a last-known location or identity based on regex matches.
  const line='[RELICARIUM · recent original excerpts, narrator only; not a reviewed state · m'+(latest.i+1)+'] '+latest.name.label+' — '+parts.map(x=>(x.leading?'… ':'')+'“'+x.text+'”'+(x.trailing?' …':'')).join(' / ')+'. Last observed in these excerpts, not certified present custody/location or knowledge. If subsequent fate is unstated, leave it unknown; do not restore an earlier storage place or infer ownership, identity or disclosure. [/RELICARIUM]';
  const cost=measure(line);if(cost>budget)continue;
  candidates.push({id:'object-trail:'+latest.ref.id+':'+key,index:latest.i,archiveCard:true,objectTrail:true,sceneEligible:true,sceneTier:'direct',score:24,f:{kind:'archive',category:'object',text:parts.map(x=>x.text).join('\n'),hidden:true,knows:[]},line,cost,absence:last.absence});
 }
 candidates.sort((a,b)=>Number(b.absence)-Number(a.absence)||b.index-a.index||a.id.localeCompare(b.id));
 const out=[];let used=0;for(const c of candidates){if(out.length>=2||used+c.cost>budget)continue;out.push(c);used+=c.cost}
 return out;
}
