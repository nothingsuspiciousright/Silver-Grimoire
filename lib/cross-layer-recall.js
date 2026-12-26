// Projection-only coordination of exact duplicate claims. A provisional
// journal decision NEVER changes reviewed evidence or permission. Only a
// matching old optional copy can be deferred from this one prompt.
import {lexicalTerms,lexicalForms,localTerms} from './linguistic-precision.js';
import {nominaSearchNames} from './nomina-search.js';
const generic=new Set('scene story fact item detail source current world state person player character knowledge known knows recorded told learned heard saw watched thought felt said asked remembered discussed mentioned ordinary old new time day evening morning night place moment always still really previous future now scene things looked eyes face hand история факт сцена запись персонаж имя деталь сказал сказала знает узнал узнала вспомнил вспомнила подумал подумала теперь потом раньше снова всегда сегодня завтра вчера время глаза лицо рука'.split(' '));
const norm=s=>String(s??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim();
const audience=a=>JSON.stringify([...new Set(a??[])].sort());
const dangerous=/\b(?:must|shall|obligat\w*|promis\w*|due|deadline|court|law|restrict\w*|forbid\w*|prohibit\w*|injur\w*|wound\w*|medical|health|illness|sick|urgent|consent|boundary|restrain\w*|ownership|custody|owns?|belongs?|owed|pending|scheduled|condition|uncertain|unknown)\b|(?:обеща[а-я]*|обязан[а-я]*|долж[а-я]*|срок[а-я]*|запрет[а-я]*|судебн[а-я]*|закон[а-я]*|медицин[а-я]*|травм[а-я]*|обморок|согласи[а-я]*|границ[а-я]*|принадлеж[а-я]*)/iu;
function safeClaim(r){return r?.kind==='knowledge'&&r.status==='active'&&r.scope==='HIDDEN'&&r.known?.length&&!r.audienceWarning&&!r.slot&&!r.due&&Number.isInteger(r.source)&&r.source>=0&&norm(r.text).length>=40&&!dangerous.test(r.text)}
const key=(n,t,holders)=>JSON.stringify([n,norm(t),audience(holders)]);
export function crossLayerRecall({deferred=[],actualScene='',archiveCards=[],people=[]}={}){
 const claims=deferred.filter(safeClaim),bySource=new Map(),exact=new Set();
 for(const r of claims){const xs=bySource.get(r.source+1)??[];xs.push(r);bySource.set(r.source+1,xs);exact.add(key(r.source,r.text,r.known))}
 // The independently reviewed original quotation can have more local
 // evidence than the translated journal assertion. Preserve a genuine
 // two-topic scene match to that quote; names/generic words alone do not
 // bypass the shared decision. This never uses stored profile hints.
 const names=new Set([...new Set([...people,...claims.flatMap(r=>r.known)])].filter(Boolean).flatMap(n=>(nominaSearchNames([{id:n,en:n,ru:n}]).get(n)??[]).flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const topical=w=>w.length>=4&&!generic.has(w)&&!lexicalForms(w).some(x=>names.has(x));
 const actualForms=new Set(lexicalTerms(actualScene).filter(topical).flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 const quoteCue=f=>typeof f.quote==='string'&&norm(f.quote)!==norm(f.text)&&[...new Set(lexicalTerms(f.quote).filter(topical))].filter(w=>lexicalForms(w).some(x=>actualForms.has(x))).length>=2;
 const shouldDeferFact=r=>{
  const f=r.f;if(!claims.length||!actualScene.trim()||r.linked||r.members||r.archiveCard||f?.kind!=='genesis'||f.category!=='secret'||f.scope!=='current'||!f.hidden||f.slot||f.due||f.uncertainty||f.historyOnly||f.lifecycle||f.sourceMode||f.sourceBasis||f.unconfirmedKnows?.length||dangerous.test(f.text))return false;
  return exact.has(key(r.index,f.text,f.knows))&&!quoteCue(f);
 };
 const numbered=/^\s*([-*])\s+\*{2}(?:E\d+|Event\s+\d+|Событие\s+\d+)(?=[\s(:—–-])[^*\r\n]{0,120}\*{2}\s*[:—–-]?\s*/iu;
 const bareItem=line=>line.replaceAll('\u2800',' ').replace(numbered,(_,marker)=>marker+' ');
 const cited=/^\s*[-*]\s+(?:\[m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*\]\s+\S[^\r\n]*|\S[^\r\n]*\s+\[m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*\])\s*$/iu;
 const dated=/^#{2,6}\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|понедельник|вторник|среда|четверг|пятница|суббота|воскресенье),\s+[^\r\n]+$/iu;
 const matchedLine=raw=>{
  // Only a complete, independently cited single-message list item. A
  // partial text prefix is allowed only when it is the *entire* line and
  // has at least 40 characters: the volume may store a clipped excerpt.
  if(dangerous.test(raw))return false;const line=bareItem(raw);
  const leading=/^\s*[-*]\s+\[m(\d+)\]\s+(.+?)\s*$/iu.exec(line),trailing=leading?null:/^\s*[-*]\s+(.+?)\s+\[m(\d+)\]\s*$/iu.exec(line);
  if(!leading&&!trailing)return false;const text=norm(leading?leading[2]:trailing[1]),source=Number(leading?leading[1]:trailing[2]);if(text.length<40||dangerous.test(text))return false;
  return (bySource.get(source)??[]).some(r=>norm(r.text)===text||norm(r.text).startsWith(text));
 };
 let cardsChanged=0,linesDeferred=0,cardsDeferred=0;
 const cards=archiveCards.flatMap(card=>{
  if(!claims.length||!actualScene.trim()||!card?.archiveCard||card.episodeCard||!card.f?.text)return [card];
  const lines=card.f.text.split(/\r?\n/u),matching=lines.map((line,i)=>matchedLine(line)?i:-1).filter(i=>i>=0);if(!matching.length)return [card];
  const excluded=new Set(matching),kept=lines.filter((_,i)=>!excluded.has(i));
  // Edit the prompt copy ONLY if the whole card is a simple chronological
  // list, every nonblank line after its heading independently cited. Never
  // split protected sections, multi-line or range-cited events or prose.
  const pureList=/^#{1,6}\s+(?:Narrative Chronicle|Chronicle|Хроника)\s*$/iu.test(lines[0]??'')&&lines.slice(1).every(line=>!line.trim()||dated.test(line)||cited.test(bareItem(line)));
  if(!pureList)return [card];
  const text=kept.join('\n');if(!kept.slice(1).some(line=>cited.test(bareItem(line)))){cardsDeferred++;linesDeferred+=matching.length;return []}
  const old=card.f.text;if(!card.line.includes(old))return [card];
  // A prompt-only exact extract; no original source or evidence replaced.
  cardsChanged++;linesDeferred+=matching.length;
  return [{...card,f:{...card.f,text},line:card.line.replace(old,text+'\n[Some independently cited past observations omitted for relevance; original archive retained, no change to knowledge.]'),contextualOmitted:matching.length}];
 });
 return {shouldDeferFact,cards,diagnostics:{matchedClaims:claims.length,archiveCardsChanged:cardsChanged,archiveCardsDeferred:cardsDeferred,archiveLinesDeferred:linesDeferred}};
}
