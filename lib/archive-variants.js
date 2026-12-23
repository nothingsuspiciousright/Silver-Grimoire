import {lexicalForms,lexicalTerms,localTerms,numericKeys,recallWindows} from './linguistic-precision.js';
import {nominaSearchNames} from './nomina-search.js';
import {transferOrder} from './transfer-order.js';

// Compare short parallel excerpts only. Extra prose, a new event or a
// different chronology may be valuable even when most words overlap.
function sentence(text){
 if(text.length>400)return null;
 const s=text.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u2800/g,' ').trim().replace(/[.!]$/u,'');
 if(!s||/[^\p{L}\p{N} \t:]/u.test(s))return null;
 const words=s.split(/\s+/u);
 if(words.length<5||words.length>32)return null;
 return words;
}

const compareOrNegate=/(?:^|[^\p{L}])(?:both|other|either|or|compare|different|another|instead|neither|no|not|never|without|оба|обе|обоих|обеих|сравни|сравнить|разные|другой|другая|вместо|или|не|никогда|без)(?!\p{L})/iu;
function clueWindow(text){
 const groups=[...new Set(lexicalTerms(text))].map(w=>new Set([...lexicalForms(w),...localTerms(w)]));
 return {groups,typed:numericKeys(text).typed};
}
function supported(groups,words,at){
 // Two independent shared clues from the same clause, in addition to
 // the distinguishing detail. Do not reuse its translation or inflection.
 let first=null;
 for(const group of groups){
  if(group.has(words[at]))continue;
  if(!words.some(w=>group.has(w)))continue;
  if(!first)first=group;
  else if(![...group].some(v=>first.has(v)))return true;
 }
 return false;
}

// Value = IDs of more specific passages. Only a passage that actually
// fits can make its parallel version redundant during automatic selection.
// No changes to scores, eligibility, sources or manual search.
export function archiveVariants(query,entities,passages){
 const result=new Map();
 if(passages.size<2||compareOrNegate.test(query))return result;
 const pool=[];
 for(const [id,text] of passages){
  const words=sentence(text);
  if(words&&!compareOrNegate.test(text))pool.push({id,text,words,typed:numericKeys(text).typed});
 }
 if(pool.length<2)return result;
 const windows=recallWindows(query).map(w=>clueWindow(w.text));
 const names=new Set([...nominaSearchNames(entities).values()].flat());
 const transfer=transferOrder(query,entities);
 const prefer=(a,b)=>{
  if(!result.has(b.id))result.set(b.id,new Set());
  result.get(b.id).add(a.id);
 };
 function stronger(a,b,k){
  const x=a.words[k],y=b.words[k];
  if(names.has(x)||names.has(y))return false;
  const distinct=(w,left,right)=>[...w.typed].some(v=>left.typed.has(v)&&!right.typed.has(v));
  if(windows.some(w=>distinct(w,b,a)||w.groups.some(g=>g.has(y))))return false;
  return windows.some(w=>{
   // A silver box in both excerpts says nothing about which ring it held.
   const unique=w.groups.some(g=>g.has(x)&&!b.words.some(word=>g.has(word)));
   return (unique||distinct(w,a,b))&&supported(w.groups,a.words,k);
  });
 }
 for(const [i,a] of pool.entries())for(let j=i+1;j<pool.length;j++){
  const b=pool[j];
  if(a.words.length!==b.words.length)continue;
  const diff=[];
  for(let k=0;k<a.words.length&&diff.length<3;k++)if(a.words[k]!==b.words[k])diff.push(k);
  if(diff.length===1&&diff[0]>=2){
   if(stronger(a,b,diff[0]))prefer(a,b);
   else if(stronger(b,a,diff[0]))prefer(b,a);
  }else if(transfer&&diff.length===2&&diff[0]===0&&diff[1]===2&&a.words[0]===b.words[2]&&a.words[2]===b.words[0]){
   const left=transfer(a.text),right=transfer(b.text);
   if(left!==right)prefer(left?a:b,left?b:a);
  }
 }
 return result;
}
