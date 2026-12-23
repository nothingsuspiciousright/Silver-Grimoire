// A local ordering hint for already eligible passages. Never resolve an
// identity for a fact, introduce a candidate or infer knowledge from it.
import {searchNameKey} from './nomina-search.js';

const actions=new Map();
for(const [family,forms] of Object.entries({
 give:'gave gifted подарил подарила дарил дарила вручил вручила',
 lend:'lent одолжил одолжила',
 send:'sent послал послала отправил отправила',
 hand:'handed передал передала',
 return:'returned вернул вернула'
}))for(const form of forms.split(' '))actions.set(form,family);

// Keep possible inflections local to these grammatical positions. If a
// spelling belongs to more than one participant, abstain in every position.
function positions(entities){
 const names=new Map();
 function add(word,id,role){
  if(!names.has(word))names.set(word,{id,roles:new Set()});
  const entry=names.get(word);
  if(entry.id!==id)entry.id=null;
  entry.roles.add(role);
 }
 for(const e of entities){
  if(!e.id)continue;
  for(const raw of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
   const name=searchNameKey(raw).split(' ')[0];
   if(name.length<3)continue;
   add(name,e.id,'base');
   if(/^[а-я]{2,}[бвгджзклмнпрстфхцчшщ]$/u.test(name)){
    add(name+'у',e.id,'dative');
    add(name+'а',e.id,'genitive');
   }else if(/^[а-я]{2,}а$/u.test(name)){
    const stem=name.slice(0,-1);
    add(stem+'е',e.id,'dative');
    add(stem+(/[гкхжчшщ]$/u.test(stem)?'и':'ы'),e.id,'genitive');
   }
  }
 }
 return (word,role)=>{const entry=names.get(word);return entry?.roles.has(role)?entry.id:null};
}

// Only simple affirmative subject–verb–recipient clauses and the Russian
// noun–genitive–dative construction. Ignore passive or mixed directions.
function transfer(text,lookup){
 let result=null;
 const normalized=String(text).normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u2800/g,' ');
 for(const clause of normalized.split(/[.!?;…\n]+/u)){
  const match=/^\s*(\p{L}+)\s+(\p{L}+)\s+(\p{L}+)(?=\s|$)/u.exec(clause);
  if(!match)continue;
  const [,first,second,third]=match;
  const noun=first==='подарок',family=noun?'give':actions.get(second);
  if(!family)continue;
  const rest=clause.slice(match[0].length);
  if(/^\s+(?:and|or|not|no|nothing|и|или|не|ничего)(?:\s|$)/u.test(rest))continue;
  if(searchNameKey(rest).split(' ').some(w=>actions.has(w)))return null;
  const actor=noun?lookup(second,'genitive'):lookup(first,'base');
  const recipient=lookup(third,noun||/[а-я]/u.test(second)?'dative':'base');
  if(!actor||!recipient||actor===recipient)continue;
  if(result&&(result.actor!==actor||result.recipient!==recipient||result.family!==family))return null;
  result={actor,recipient,family};
 }
 return result;
}

export function transferOrder(query,entities){
 if(entities.length<2||!searchNameKey(query).split(' ').some(w=>actions.has(w)||w==='подарок'))return null;
 const lookup=positions(entities),q=transfer(query,lookup);
 if(!q)return null;
 return text=>{
  const p=transfer(text,lookup);
  return !!p&&p.family===q.family&&p.actor===q.actor&&p.recipient===q.recipient;
 };
}
