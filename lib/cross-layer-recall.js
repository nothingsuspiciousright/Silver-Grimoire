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

// A historical archive can repeat a reviewed restricted fact without its
// audience label. Restore only that fact's source-time restriction on a
// prompt copy, never promote a similar passage or current holder to a witness.
const copyNorm=s=>String(s??'').normalize('NFC').replace(/[\s\u2800]+/gu,' ').trim();
const copyHeading=/^#{1,6}\s+(?:Narrative Chronicle|Chronicle|Хроника)\s*$/iu;
const copyDate=/^#{2,6}\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|понедельник|вторник|среда|четверг|пятница|суббота|воскресенье),\s+[^\r\n]+$/iu;
const copyNumbered=/^\s*([-*])\s+\*{2}(?:E\d+|Event\s+\d+|Событие\s+\d+)(?=[\s(:—–-])[^*\r\n]{0,120}\*{2}\s*[:—–-]?\s*/iu;
const copyBare=s=>s.replaceAll('\u2800',' ').replace(copyNumbered,(_,m)=>m+' ');
const copyCited=/^\s*[-*]\s+(?:\[m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*\]\s+\S[^\r\n]*|\S[^\r\n]*\s+\[m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*\])\s*$/iu;
const singleCopy=s=>{
 const raw=copyBare(s),a=/^\s*[-*]\s+\[m(\d+)\]\s+(.+?)\s*$/iu.exec(raw),b=a?null:/^\s*[-*]\s+(.+?)\s+\[m(\d+)\]\s*$/iu.exec(raw);
 if(!a&&!b)return null;
 const text=copyNorm(a?a[2]:b[1]),n=Number(a?a[1]:b[2]);
 return text.length>=40&&Number.isSafeInteger(n)&&n>0&&!/\[m\d|\b(?:HIDDEN|KNOWS\s*:|NONE CONFIRMED)\b/iu.test(text)?{n,text}:null;
};
// Private ECHO content can be paraphrased in a mixed chronological item.
// Restrict only the quoted/paraphrased words at the cited beat, not every
// other event in the item. Never use a broad volume range as a citation.
const shortCopyRange=s=>{
 const raw=copyBare(s),a=/^\s*[-*]\s+\[m(\d+)(?:[–-]m?(\d+))?\]\s+(.+?)\s*$/iu.exec(raw),b=a?null:/^\s*[-*]\s+(.+?)\s+\[m(\d+)(?:[–-]m?(\d+))?\]\s*$/iu.exec(raw);
 if(!a&&!b)return null;
 const from=Number(a?a[1]:b[2]),to=Number((a?a[2]:b[3])??from),text=a?a[3]:b[1];
 if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<1||to<from||to-from>7||/\[m\d|\b(?:HIDDEN|KNOWS\s*:|NONE CONFIRMED)\b/iu.test(text))return null;
 return {from,to};
};
import {verifyEvidenceBundle,eligibleEvidenceRow,sameEvidenceRef} from './evidence-sources.js';
import {primaryProse} from './audit-source-packet.js';
export function annotateArchivedSecretDuplicates(archiveCards=[],facts=[],sourceMap=new Map(),timeline,journalAnchors=[]){
 const index=new Map(),quoteIndex=new Map(),journalIndex=new Map();
 const safeHolders=names=>Array.isArray(names)&&names.every(n=>typeof n==='string'&&n===n.trim()&&n.length>0&&n.length<=120&&!/[\p{Cc}\p{Cf}\[\],·]/u.test(n))?[...new Set(names)].sort():[];
 // World Pulse is provisional, not verified evidence. Its source-local
 // restrictions may prevent a narrator copy from implying new NPC knowledge.
 // Only exact original propositions qualify; never infer or grant a holder.
 const journalSources=new Map(),journalProse=new Map();
 if(archiveCards.length)for(const a of journalAnchors){
  if(!['HIDDEN','KNOWN'].includes(a?.scope)&&a?.audienceDeferred!==true)continue;
  const text=copyNorm(a.text);
  if(!Number.isSafeInteger(a.source)||a.source<0||text.length<40)continue;
  const list=journalIndex.get(a.source+1)??[];
  list.push({text,holders:a.audienceDeferred?[]:safeHolders(a.known),...(a.outcomeOnly===true?{outcomeOnly:true,requestKnown:safeHolders(a.requestKnown)}:{})});journalIndex.set(a.source+1,list);
 }
 if(journalIndex.size)for(const hit of sourceMap.values())if(journalIndex.has(hit.index+1))journalSources.set(hit.index+1,hit);
 const journalMatches=(n,text)=>{
  const candidates=(journalIndex.get(n)??[]).filter(a=>a.text===text);
  if(!candidates.length)return [];
  const hit=journalSources.get(n);
  if(!hit||!eligibleEvidenceRow(hit.row)||hit.row.is_hidden||hit.row.extra?.type==='narrator'||timeline&&timeline.current?.[hit.index]!==true)return [];
  if(!journalProse.has(n))journalProse.set(n,copyNorm(primaryProse(hit.row)));
  return journalProse.get(n).includes(text)?candidates.map(a=>({...a,hit})):[];
 };
 for(const f of facts){
  if(f?.kind!=='genesis'||!['secret','quote'].includes(f.category)||f.scope!=='current'||f.hidden!==true||f.audienceProjection==='restriction-unconfirmed'||f.support?.length||f.disclosureProof||f.historyOnly||f.sourceMode||f.sourceBasis||f.uncertainty||f.slot||f.lifecycle||f.due||!Array.isArray(f.knows)||!f.source||copyNorm(f.text).length<40)continue;
  const hit=sourceMap.get(f.source.id);
  if(!hit||hit.row.is_hidden||hit.row.extra?.type==='narrator'||timeline&&timeline.current?.[hit.index]!==true||!verifyEvidenceBundle(f,sourceMap)||!primaryProse(hit.row).includes(f.quote))continue;
  // Guarded names are already narrowed by the compiler's proof gate. An
  // unconfirmed/ambiguous name is never reintroduced from the archived text.
  const sourceHolders=Array.isArray(f.permissionProof)?f.knows.filter(name=>f.permissionProof.some(p=>p.name===name&&sourceMap.get(p.source?.id)?.index<=hit.index)):f.knows;
  const holders=safeHolders(sourceHolders);
  const target=f.category==='quote'?quoteIndex:index;
  const stored=target.get(hit.index+1)??[];stored.push({text:copyNorm(f.text),holders});target.set(hit.index+1,stored);
 }
 let linesAnnotated=0,cardsAnnotated=0,ambiguous=0,quoteLinesAnnotated=0,journalLinesAnnotated=0;
 const scopedHolders=items=>{const holders=items[0].holders,conflict=items.some(f=>audience(f.holders)!==audience(holders));if(conflict)ambiguous++;return !conflict&&holders.length?holders.join(', '):'NONE CONFIRMED'};
 const journalLabel=(n,matches)=>{
  const ordinary=matches.filter(a=>!a.outcomeOnly);
  if(ordinary.length)return '[World Pulse restriction at m'+n+' HIDDEN · KNOWS: '+scopedHolders(ordinary)+' · provisional journal audience, no grant of knowledge]';
  const holders=matches[0].requestKnown??[],agreed=matches.every(a=>audience(a.requestKnown)===audience(holders));
  return '[World Pulse outcome at m'+n+' HIDDEN · OUTCOME KNOWS: NONE CONFIRMED BY JOURNAL · earlier duty holders: '+(agreed&&holders.length?holders.join(', '):'not established')+' · use independently proved perception or disclosure of the outcome]';
 };
 const cards=archiveCards.map(card=>{
  if(!index.size&&!quoteIndex.size&&!journalIndex.size||!card?.archiveCard||card.archivePlan||card.entityProfile||!card.f?.text||typeof card.line!=='string')return card;
  const text=card.f.text,lines=text.split(/\r?\n/u),first=lines.findIndex(s=>s.trim());
  if(first<0)return card;
  const header=/^\[(ARCHIVED CARD|ARCHIVED EXCERPT) · [^\r\n]+? · m(\d+)(?:[–-]m?(\d+))? · exact (?:historical narrator context|cited historical profile excerpt|selected original prose)[^\r\n]*\]\r?\n/u.exec(card.line);
  if(!header)return card;
  const from=Number(header[2]),to=Number(header[3]??header[2]);
  const prefix=header[0]+(card.fragmentHeading?card.fragmentHeading+'\n':'');
  if(!card.line.startsWith(prefix+text+'\n')||!card.line.endsWith('[/'+header[1]+']'))return card;
  // Exact independently retrieved raw prose is not a cited list. Verify its
  // selected source and contiguous offsets, then scope only the exact copy.
  if(card.originalExcerpt===true){
   const matches=journalMatches(from,copyNorm(text)).filter(a=>sameEvidenceRef(a.hit.row._memoryRef,card.originalSource)&&a.hit.hash===card.originalSource?.hash);
   const offsets=card.originalOffset;
   if(from!==to||card.originalMessage!==from||!matches.length||!Array.isArray(offsets)||offsets.length!==2||!offsets.every(Number.isSafeInteger)||offsets[0]<0||offsets[1]<=offsets[0]||primaryProse(matches[0].hit.row).slice(...offsets)!==text||!card.sourceRanges?.some(([a,b])=>a===from&&b===to))return card;
   cardsAnnotated++;linesAnnotated++;journalLinesAnnotated++;
   return {...card,line:prefix+journalLabel(from,matches)+'\n'+card.line.slice(prefix.length)};
  }
  // Full list and excerpts may have date headings, but all actual passages
  // must be independent cited items; no mixed or multi-line prose edits.
  const headed=copyHeading.test(lines[first])||copyDate.test(lines[first]);
  if(!headed&&header[1]!=='ARCHIVED EXCERPT')return card;
  if(!lines.every(s=>!s.trim()||copyHeading.test(s)||copyDate.test(s)||copyCited.test(copyBare(s))))return card;
  let changed=0;
  const replacement=lines.map(s=>{
   const routed=n=>n>=from&&n<=to&&(!card.sourceRanges||card.sourceRanges.some(([a,b])=>a<=n&&n<=b));
   const e=singleCopy(s),matches=e&&routed(e.n)?(index.get(e.n)??[]).filter(f=>f.text.startsWith(e.text)):[];
   // Multiple statements sharing a clipped prefix are ambiguous if their
   // audiences differ. Do not combine them or grant either audience.
   let label='';

   if(matches.length)label='HIDDEN · KNOWS: '+scopedHolders(matches)+' · declared audience at cited event; later disclosure only if independently proven · ';
   const journal=e&&routed(e.n)?journalMatches(e.n,e.text):[];
   if(journal.length&&(!matches.length||journal.some(a=>matches.some(f=>audience(a.holders)!==audience(f.holders))))){journalLinesAnnotated++;label+=journalLabel(e.n,journal)+' ';}
   const cited=shortCopyRange(s),quoteLabels=[];
   if(cited&&routed(cited.from)&&routed(cited.to))for(let n=cited.from;n<=cited.to;n++){
    const items=routed(n)?quoteIndex.get(n):null;if(!items?.length)continue;
    quoteLabels.push('m'+n+' HIDDEN · KNOWS: '+scopedHolders(items));
   }
   if(quoteLabels.length){quoteLinesAnnotated++;label+='[Restricted ECHO at '+quoteLabels.join('; ')+' · quoted/paraphrased words only; other events have separate permissions] ';}
   if(!label)return s;
   changed++;return s.replace(/^(\s*[-*][\s\u2800]+)/u,'$1'+label);
  });
  if(!changed)return card;
  cardsAnnotated++;linesAnnotated+=changed;
  return {...card,line:prefix+replacement.join(text.includes('\r\n')?'\r\n':'\n')+card.line.slice(prefix.length+text.length)};
 });
 return {cards,diagnostics:{cardsAnnotated,linesAnnotated,ambiguous,quoteLinesAnnotated,journalLinesAnnotated}};
}
