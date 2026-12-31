// Retrieval-only aliases. Never used for evidence validation, identity
// merges, permission changes, canonical spelling, or exact graph directions.
export const searchNameKey=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function forms(v){
 const out=new Set([v]);
 // Conservative regular hard-consonant forms. No guessing for indeclinable
 // endings, soft signs, irregular names or unknown multiword paradigms.
 if(/^[а-я]{4,}[бвгджзклмнпрстфхцчшщ]$/u.test(v)){
  for(const end of ['а','у','ом','е'])out.add(v+end);
 }
 return [...out];
}
// Bounded retrieval spellings, never stored as an identity or a public
// nickname. Single e/э substitution and one deterministic transliteration
// are useful across Russian prose and English summaries without generating
// an unbounded set of imagined names. Ambiguous generated forms are removed
// across every entity just like actual spelling forms.
const latinToRu={shch:'щ',sch:'щ',zh:'ж',kh:'х',ts:'ц',ch:'ч',sh:'ш',ya:'я',yu:'ю',yo:'е',ye:'е',a:'а',b:'б',c:'к',d:'д',e:'е',f:'ф',g:'г',h:'х',i:'и',j:'дж',k:'к',l:'л',m:'м',n:'н',o:'о',p:'п',q:'к',r:'р',s:'с',t:'т',u:'у',v:'в',w:'в',x:'кс',y:'й',z:'з'};
const ruToLatin={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
function spellingForms(n){
 const out=new Set([n]);
 if(n.length>100||n.split(' ').length>4)return [...out];
 if(/^[а-я ]+$/u.test(n)){
  let count=0;
  for(let i=0;i<n.length&&count<4;i++)if(n[i]==='е'||n[i]==='э'){
   out.add(n.slice(0,i)+(n[i]==='е'?'э':'е')+n.slice(i+1));count++;
  }
  out.add([...n].map(c=>c===' '?' ':ruToLatin[c]??c).join(''));
 }else if(/^[a-z ]+$/u.test(n)){
  const ru=n.replace(/shch|sch|zh|kh|ts|ch|sh|ya|yu|yo|ye|[a-z]/g,m=>latinToRu[m]??m);
  out.add(ru);
  // English short /æ/ may be written а, э or е (Frank, Jack).
  // One alternate vowel per spelling, bounded and collision-checked.
  let count=0;for(let i=0;i<ru.length&&count<4;i++)if(ru[i]==='е'||ru[i]==='а'){
   out.add(ru.slice(0,i)+'э'+ru.slice(i+1));
   if(ru[i]==='а')out.add(ru.slice(0,i)+'е'+ru.slice(i+1));
   count++;
  }
 }
 return [...out].filter(v=>v.trim().length>=3);
}
// Retrieval-only Russian full-name inflections. Require two registered
// canonical name words and keep the case agreement local to the complete
// phrase. Never register the generated first name or surname separately;
// collisions with another entity are removed by the ordinary name gate.
function fullRussianCases(raw){
 if(typeof raw!=='string'||!/^[А-ЯЁ][а-яё]{2,} [А-ЯЁ][а-яё]{2,}$/u.test(raw.trim()))return [];
 const [first,last]=searchNameKey(raw).split(' ');
 const formsFor=(w,surname=false)=>{
  if(/^[а-я]{3,}а$/u.test(w)){const base=w.slice(0,-1);return [[base+(/[гкхжчшщ]$/u.test(base)?'и':'ы')],[base+'е'],[base+'у'],[base+'ой'],[base+'е']]}
  if(/^[а-я]{3,}я$/u.test(w)){const base=w.slice(0,-1),ia=base.endsWith('и');return [[base+'и'],[base+(ia?'и':'е')],[base+'ю'],[base+'ей'],[base+(ia?'и':'е')]]}
  if((surname?/^[а-я]{2,}[бвгджзклмнпрстфхцчшщ]$/u:/^[а-я]{4,}[бвгджзклмнпрстфхцчшщ]$/u).test(w))return [[w+'а'],[w+'у'],[w+'а'],[w+(surname&&/(?:ов|ев|ин|ын)$/u.test(w)?'ым':'ом')],[w+'е']];
  return null; // No guessed irregular, soft-sign or unknown declensions.
 };
 const a=formsFor(first),b=formsFor(last,true),out=new Set();
 if(a)for(let k=0;k<a.length;k++)for(const f of a[k])for(const l of [last,...(b?.[k]??[])])out.add(f+' '+l);
 return [...out].filter(n=>n!==first+' '+last);
}
export function nominaSearchNames(entities=[]){
 const all=new Map(),byId=new Map();
 for(const e of entities){
  if(!e?.id)continue;
  const names=new Set();
  for(const raw of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
   const n=searchNameKey(raw);if(!n)continue;names.add(n);for(const spelling of spellingForms(n))names.add(spelling);
   // Only declared name components, not arbitrary substrings or surnames.
   const first=n.split(' ')[0];
   if(first.length>=3)for(const spelling of spellingForms(first))for(const v of forms(spelling))names.add(v);
  }
  for(const n of fullRussianCases(e.ru))names.add(n);
  byId.set(e.id,names);
  for(const n of names){if(!all.has(n))all.set(n,new Set());all.get(n).add(e.id);}
 }
 return new Map([...byId].map(([id,names])=>[id,[...names].filter(n=>all.get(n).size===1)]));
}
export function matchedSearchNames(text,index){
 const body=' '+searchNameKey(text)+' ',out=new Set();
 for(const [id,names] of index)if(names.some(n=>body.includes(' '+n+' ')))out.add(id);
 return out;
}
