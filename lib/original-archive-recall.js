// Independent source search: a recap is not an exhaustive index of its
// underlying selected originals. This lane proposes optional narrator-only
// passages, never reviewed facts, current state, or knowledge permissions.
import {createHash} from 'node:crypto';
import {lexicalTerms,lexicalForms,localTerms,precisionPrepare} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
import {eligibleEvidenceRow,evidenceSources,sameEvidenceRef,evidenceRowMap,verifyEvidenceBundle} from './evidence-sources.js';
import {primaryProse} from './audit-source-packet.js';
import {normalizeEmbedding,cosine} from './semantic-resonance.js';
import {epochProtection,secretMarker} from '../public/epoch-protection.js';

const generic=new Set('said says asked answered scene story current later morning evening today tomorrow yesterday after before during following then went came looked heard saw told words moment quiet face hand hands eyes skin thing things people person place time day old new left right under over near next back first last same other really more less one two three four five six seven eight nine ten name body text remember remembers remembered recall know knew think thought want wants wanted talk speak tell ask please drink drinking question answer explain explained who what how which where when сколько какой какая какие кого кому кем чему чьей называл звали почему зачем вспомнить вспомнил помнит помнить знает знал думал сказала сказал после перед утром вечером сегодня завтра просто потом снова очень старый новый лицо глаза рука руки кожа вещь вещи человек люди место время день первый последний другой один два три четыре пять пожалуйста спросил спросила ответил ответила говорить поговорить рассказать расскажи хочет хотел пойдём пьют пить выпить drinks eat eating кушать ел ела выбирает выбирать выбрать выбран выбрал выбрала choose choosing chose chosen удобную удобный удобная convenient comfortable тихо тихий тихая quiet quietly новый новые новая новое new fresh старую старые old спрашивает спрашивать спрашивал спрашивала спросить asking asks обсуждает обсуждать обсуждал discussed discuss discussing остыла остывает остыть cooled cool cooling warm warmer heat hot насчет состояние совсем немного сильно очень вежливо обычно suddenly словно'.split(' '));
const weak=new Set('black white blue green red yellow brown gray grey orange purple pink violet silver gold dark light чёрный черный белый синий зелёный зеленый красный жёлтый желтый коричневый серый оранжевый фиолетовый розовый серебряный золотой тёмный темный светлый'.split(' ').flatMap(lexicalForms));
const normalized=t=>String(t??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replaceAll('\u2800',' ');
const genericForms=new Set([...generic].flatMap(lexicalForms));
const nongeneric=w=>w.length>=4&&!lexicalForms(w).some(x=>genericForms.has(x));
const forms=w=>[...new Set([...lexicalForms(w),...(/^[а-я]{5,}$/u.test(w)&&/[аяуеыиою]$/u.test(w)?[w.slice(0,-1)]:[])])].filter(x=>x.length>=4);
const allForms=w=>[...new Set([...forms(w),...localTerms(w).flatMap(forms)])];
const esc=t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const sentence=new Intl.Segmenter('und',{granularity:'sentence'});
const nonLive=/[\[({<]\s*(?:MEANWHILE|FLASHBACK|DREAM|INTERLUDE|MEMORY|POV CHANGE|ALTERNATE|SPECULATION|FORESHADOWING|HIDDEN|PRIVATE|TIMESKIP|DATE CHANGE|TIME OF DAY CHANGE|RUMOR|SIDE SCENE)(?=[\s:·\]})>])/iu;
const privateProse=/\b(?:private(?:ly)?|secret(?:ly)?|confidential|unspoken|concealed|withheld|unaware|unrevealed|thought to (?:himself|herself)|whispered to (?:himself|herself))\b|(?:втайне|про себя|тайком|личн(?:ая|ое|ый) запис|не\s+(?:знал[аи]?|знает|сказал[аи]?|рассказал[аи]?)|подумал[аи]?|мечтал[аи]?|показалось)/iu;
const digest=t=>createHash('sha256').update(t).digest('hex');
const cueLimit=24, scanBytes=24*1024*1024, rowLimit=72, maxChars=24000, maxExcerpt=620, maxCards=6;

// Query-specific lightweight postings, built only for the few current
// anchors. A broad prefix is just a prefilter; a match still needs an
// independently shared lexical form. No quadratic all-corpus tokenization.
function cueGroups(query,entities,linguistic){
 const names=new Set([...nominaSearchNames(entities).values()].flatMap(v=>v.flatMap(lexicalTerms).flatMap(forms)));
 const topical=w=>nongeneric(w)&&!forms(w).some(x=>names.has(x));
 const words=[...new Set(lexicalTerms(query).filter(topical))].slice(0,cueLimit);
 const prepared=precisionPrepare(query,linguistic),byWord=new Map();
 for(const win of prepared.windows)for(const a of win.anchors)if(a.parts.length===1&&words.includes(a.word)){
  const list=byWord.get(a.word)??[];list.push(...a.variants.filter(v=>v.weight>=.65&&/^\p{L}+$/u.test(v.term)).flatMap(v=>forms(v.term)));byWord.set(a.word,list);
 }
 const groups=[];
 // Inflections of one word are a single cue, not two corroborating
 // topics merely because both spellings occur in a passage.
 for(const word of words){
  const keys=new Set([...allForms(word),...(byWord.get(word)??[])].filter(x=>!names.has(x)&&!genericForms.has(x)));
  if(!keys.size)continue;
  const direct=new Set(forms(word)),previous=groups.find(g=>[...direct].some(k=>g.direct.has(k)));
  if(previous){for(const k of keys)previous.keys.add(k);for(const k of direct)previous.direct.add(k);continue}
  groups.push({word,keys,direct,weak:[...direct].some(x=>weak.has(x))});
 }
 const lookup=new Map();for(const [i,g] of groups.entries())for(const k of g.keys){const set=lookup.get(k)??new Set();set.add(i);lookup.set(k,set)}
 const prefixes=[...lookup.keys()].sort((a,b)=>b.length-a.length).map(esc);
 if(!prefixes.length)return null;
 const regex=new RegExp('(?<![\\p{L}\\p{M}])(?:'+prefixes.join('|')+')[\\p{L}\\p{M}]*(?![\\p{L}\\p{M}])','gu');
 const match=text=>{
  const found=new Map(),tokens=new Set();
  for(const m of normalized(text).matchAll(regex)){
   if(tokens.has(m[0]))continue;tokens.add(m[0]);
   const choices=new Set(forms(m[0]).flatMap(x=>[...(lookup.get(x)??[])]));
   // One source word may match several synonyms of the same query. It
   // cannot independently satisfy two anchors.
   const best=[...choices].filter(i=>!found.has(i)).sort((a,b)=>Number(groups[b].word===m[0])-Number(groups[a].word===m[0])||a-b)[0];
   if(best!==undefined)found.set(best,m[0]);
  }
  return found;
 };
 return {groups,match};
}

function restrictedRows(state,accepted){
 const ids=new Set();
 for(const f of [...(state.facts??[]),...(state.candidates??[]),...(state.evidenceQuarantine??[])]){
  if(!(f?.hidden||f?.knows?.length||f?.unconfirmedKnows?.length||f?.permissionProof?.length||f?.scope&&f.scope!=='current'||f?.uncertainty))continue;
  for(const x of evidenceSources(f))if(x.source?.id)ids.add(x.source.id);
 }
 // An explicitly protected volume section can be the only record of a
 // knowledge restriction. Do not independently mine its cited source rows.
 for(const {v,start,end} of accepted){
  const p=epochProtection(v.text);
  const pins=p?.pins??[];
  // An explicitly restricted section with no parseable source coordinates
  // cannot safely be reopened at the source-row level.
  const wholeRestricted=!p&&/^#{1,6}[ \t]+(?:hidden knowledge|secrets|private knowledge|скрытые факты|секреты)[ \t]*$/imu.test(v.text);
  if(wholeRestricted){for(const ref of v.source)if(ref?.id)ids.add(ref.id);continue}
  for(const pin of pins){
   const ranges=[...pin.text.matchAll(/\[(m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*)\]/giu)].flatMap(m=>m[1].split(',').map(r=>/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(r.trim())).filter(Boolean));
   if(!ranges.length&&pin.kind==='section'){for(const ref of v.source)if(ref?.id)ids.add(ref.id);continue}
   for(const ref of ranges){
    const first=Math.max(start+1,Number(ref[1])),last=Math.min(end,Number(ref[2]??ref[1]));
    for(let n=first;n<=last;n++){const source=v.source[n-1-start];if(source?.id)ids.add(source.id)}
   }
  }
 }
 return ids;
}

function scopeEpoch(value){if(typeof value==='string')try{const [branch,era]=JSON.parse(value);return era}catch{return null}return value}
function proseFor(row,ref,current,segments,i){
 if(!sameEvidenceRef(ref,row?._memoryRef)||!eligibleEvidenceRow(row)||row.is_user||row.is_hidden||row.extra?.type==='narrator'||current&&current[i]!==true||segments&&(segments[i]===null||scopeEpoch(segments[i])!==scopeEpoch(segments.at(-1))))return '';
 if(typeof row.mes!=='string'||!/<ru(?:\s[^>]*)?>[\s\S]*?<\/ru\s*>/iu.test(row.mes))return '';
 const prose=primaryProse(row);
 if(!prose||prose.length>maxChars||nonLive.test(prose))return '';
 return prose;
}
function exactSpans(prose){
 // Preserve whole short paragraphs (especially attributed dialogue) or
 // contiguous groups of complete sentences. No invented joins, no
 // split through a dialogue attribution or an unknown markup boundary.
 const spans=[],paragraphs=[];
 for(const p of prose.matchAll(/[^\r\n]+(?:\r?\n(?![\t \u2800]*\r?\n)[^\r\n]+)*/gu)){
  const raw=p[0].trim(),from=p.index+p[0].indexOf(raw);
  if(!raw)continue;
  paragraphs.push({raw,from});
  if(raw.length<=maxExcerpt&&raw.length>=28&&/[.!?…»”"]$/u.test(raw))spans.push({raw,from});
  if(/^[—–«"]/u.test(raw))continue;
  const parts=[...sentence.segment(raw.replaceAll('\u2800',' '))];
  for(let j=0;j<parts.length;j++)for(let count=1;count<=4&&j+count<=parts.length;count++){
   const start=parts[j].index,end=parts[j+count-1].index+parts[j+count-1].segment.length;
   const untrimmed=raw.slice(start,end),snippet=untrimmed.trim();
   if(snippet.length<28||snippet.length>maxExcerpt||!/[.!?…»”"]$/u.test(snippet))continue;
   spans.push({raw:snippet,from:from+start+untrimmed.indexOf(snippet)});
  }
 }
 // Neighbouring short dialogue/narration paragraphs retain attribution and
 // the answer to a preceding question, without stitching noncontiguous text.
 for(let i=0;i<paragraphs.length;i++)for(let k=2;k<=3&&i+k<=paragraphs.length;k++){
  const a=paragraphs[i],b=paragraphs[i+k-1],raw=prose.slice(a.from,b.from+b.raw.length);
  if(raw.length<=maxExcerpt&&raw.length>=28&&/[.!?…»”"]$/u.test(raw))spans.push({raw,from:a.from});
 }
 // Standalone heading followed by a short original paragraph. The heading
 // supplies a local subject for pronoun/description sentences without names.
 // Both pieces must be contiguous in the stored original.
 const heading=/^(?:#{1,6}[ \t]+[^\r\n]{3,100}|[\p{Lu}\p{N}][\p{Lu}\p{N}\p{M} \t\u2800–—-]{3,100})[\t \u2800]*\r?\n[\t \u2800]*\r?\n/gmu;
 for(const h of prose.matchAll(heading)){
  const tail=prose.slice(h.index+h[0].length).split(/\r?\n[\t \u2800]*\r?\n/u,1)[0],parts=[...sentence.segment(tail.replaceAll('\u2800',' '))];
  for(let j=0;j<Math.min(parts.length,5);j++){
   const end=h[0].length+parts[j].index+parts[j].segment.length,raw=prose.slice(h.index,h.index+end).trim();
   if(raw.length>=28&&raw.length<=maxExcerpt&&/[.!?…»”"]$/u.test(raw))spans.push({raw,from:h.index,heading:true});
  }
 }
 return spans;
}
// Query-independent, exact source passages for the optional semantic index.
// Use the very same eligibility and privacy boundaries as lexical original
// recall, then cover each accepted source with bounded overlapping windows.
export function originalDenseRows(state,accepted,{rows=[],current=null,segments=null}={}){
 const blocked=restrictedRows(state,accepted),out=[];let bytes=0,partial=false;
 scan:for(const owner of accepted)for(let i=owner.start;i<owner.end;i++){
  const ref=owner.v.source[i-owner.start];
  if(blocked.has(ref?.id))continue;
  const prose=proseFor(rows[i],ref,current,segments,i);if(!prose)continue;
  bytes+=Buffer.byteLength(prose);if(bytes>scanBytes){partial=true;break scan}
  out.push({ref,index:i,owner,prose});
 }
 return {rows:out,partial};
}
// A long dialogue-led paragraph was skipped in its entirety by exactSpans.
// For the independent semantic index only, recover complete contiguous
// sentence windows in its uncovered portions. The whole paragraph must
// be free of any private/markup marker before an interior span is safe.
// The source speaker may be outside the window; never infer attribution.
function longDialogueParagraphs(prose){
 const out=[];
 for(const p of prose.matchAll(/[^\r\n]+(?:\r?\n(?![\t \u2800]*\r?\n)[^\r\n]+)*/gu)){
  const raw=p[0].trim(),from=p.index+p[0].indexOf(raw);
  if(raw.length<=maxExcerpt||!/^[—–«"]/u.test(raw)||/[<>{}\[\]*~]/u.test(raw)||secretMarker.test(raw)||privateProse.test(raw))continue;
  out.push({raw,from});
 }
 return out;
}
export function originalDenseNeedsDialogueExpansion(row){return longDialogueParagraphs(row?.prose??'').length>0;}
// A second view is an exact nearby original substring, used only for local
// ranking, never inserted into the prompt. Any protected/ambiguous markup
// in the view closes this lane rather than joining disconnected prose.
export function originalDialogueSearchView(row,span){
 if(!span?.dialogueContinuation||typeof row?.prose!=='string')return null;
 const from=Math.max(0,span.from-200),to=Math.min(row.prose.length,span.to+250),text=row.prose.slice(from,to);
 if(!text.trim()||/[<>{}\[\]*~]/u.test(text)||secretMarker.test(text)||privateProse.test(text)||nonLive.test(text))return null;
 return {from,to,text,digest:digest(text)};
}

function dialogueGapPassages(row,existing){
 const result=[],covered=existing.map(p=>[p.from,p.to]);
 for(const {raw,from} of longDialogueParagraphs(row.prose)){
  if(existing.length+result.length>=48)break;
  const parts=[...sentence.segment(raw.replaceAll('\u2800',' '))];
  for(let j=0;j<parts.length&&existing.length+result.length<48;j++){
   const a=parts[j].index,b=a+parts[j].segment.trimEnd().length,begin=from+a,end=from+b;
   if(covered.some(([lo,hi])=>begin>=lo&&end<=hi))continue;
   let chosen=null;
   // Include the complete preceding sentence if it fits: it may supply
   // the original narrator attribution. No synthetic joins or names.
   for(let first=Math.max(0,j-1);first<=j;first++)for(let last=j;last<Math.min(parts.length,first+4);last++){
    const start=parts[first].index,stop=parts[last].index+parts[last].segment.trimEnd().length,whole=raw.slice(start,stop),text=whole.trim(),at=from+start+whole.indexOf(text);
    if(text.length<28||text.length>maxExcerpt||!/[.!?…»”"]$/u.test(text)||row.prose.slice(at,at+text.length)!==text||/[<>{}\[\]*~]/u.test(text)||secretMarker.test(text)||privateProse.test(text))continue;
    if(!chosen||text.length>chosen.text.length)chosen={from:at,to:at+text.length,text};
   }
   if(!chosen||covered.some(([lo,hi])=>chosen.from>=lo&&chosen.to<=hi))continue;
   covered.push([chosen.from,chosen.to]);result.push({...chosen,digest:digest(chosen.text),ref:row.ref,index:row.index,dialogueContinuation:true});
  }
 }
 return result;
}
export function originalDensePassages(row){
 const byStart=new Map();
 for(const {raw,from} of exactSpans(row.prose)){
  if(row.prose.slice(from,from+raw.length)!==raw||/[<>{}\[\]*~]/u.test(raw)||secretMarker.test(raw)||privateProse.test(raw))continue;
  const old=byStart.get(from);if(!old||old.length<raw.length)byStart.set(from,raw);
 }
 const candidates=[...byStart].map(([from,text])=>({from,to:from+text.length,text})).sort((a,b)=>a.from-b.from||b.to-a.to);
 const result=[];let end=0;
 // Prefer a substantial overlapping continuation, but never stitch text
 // across a gap or split a sentence. A gap remains an omitted passage.
 while(result.length<48){
  const possible=candidates.filter(c=>c.to>end&&c.from>=Math.max(0,end-220));
  if(!possible.length)break;
  const earliest=possible[0].from,chosen=possible.filter(c=>c.from<=earliest+Math.max(0,end-earliest)).sort((a,b)=>b.to-a.to||a.from-b.from)[0];
  result.push({...chosen,digest:digest(chosen.text),ref:row.ref,index:row.index});end=chosen.to;
 }
 return result.concat(dialogueGapPassages(row,result));
}
export function originalDenseCue(query,entities=[],linguistic=null){
 const q=cueGroups(String(query??'').slice(0,600),entities,linguistic);
 return !!q?.groups.some(g=>!g.weak);
}
export function originalDenseCueSupport(query,passage,entities=[],linguistic=null){
 const q=cueGroups(String(query??'').slice(0,600),entities,linguistic);
 if(!q)return {topics:0,actor:false};
 const hits=q.match(passage),index=nominaSearchNames(entities),named=matchedSearchNames(query,index),shared=[...matchedSearchNames(passage,index)].some(id=>named.has(id));
 return {topics:[...hits.keys()].filter(k=>!q.groups[k].weak).length,actor:shared};
}
// Search-only views of already verified ordinary evidence. The extra words
// remain narrator-only original prose, never part of the reviewed assertion.
function sourceContextEligible(f){return !!(f?.kind==='genesis'&&f.scope==='current'&&f.hidden===false&&!f.knows?.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&!f.sourceMode&&!f.sourceBasis&&!f.slot&&!f.due&&!['secret','divergence','quote'].includes(f.category)&&typeof f.quote==='string'&&f.quote.length>=28&&f.quote.length<=580&&typeof f.text==='string'&&f.text.length<=600);}
export function originalSourceContextAnchors(state,catalog,rows){
 const byRef=new Map(catalog.rows.map(r=>[r.ref.id,r])),map=evidenceRowMap(rows),out=[];
 for(const f of state.facts??[]){
  if(!sourceContextEligible(f))continue;const row=byRef.get(f.source?.id);if(!row||!sameEvidenceRef(row.ref,f.source)||!verifyEvidenceBundle(f,map))continue;
  const from=row.prose.indexOf(f.quote);if(from<0||from!==row.prose.lastIndexOf(f.quote))continue;
  out.push({id:f.id,ref:row.ref,index:row.index,from,to:from+f.quote.length,text:f.text,digest:digest(f.text),quoteDigest:digest(f.quote)});
 }
 return out;
}
// Dense original hints never carry prose or authority across the compiler
// boundary. The exact selected row, current era, offset and independently
// generated safe span must be re-established before offering any card.
export function originalSemanticCards(state,accepted,{rows=[],primary='',sceneText='',entities=[],linguistic=null,measure,current=null,segments=null,parents=new Map(),existing=[]}={}){
 const prepared=linguistic?.originalArchiveDense,diag={eligible:0,rejected:0,duplicates:0};
 if(prepared?.query!==primary||!Array.isArray(prepared.hits)||!sceneText.trim()||!originalDenseCue(primary,entities,linguistic))return {cards:[],diag};
 const catalog=originalDenseRows(state,accepted,{rows,current,segments}),byIndex=new Map(catalog.rows.map(r=>[r.index,r])),cards=[],seen=new Set();
 for(const h of prepared.hits.slice(0,4)){
  const row=byIndex.get(h.index);
  if(!row||!sameEvidenceRef(row.ref,h.ref)||!Number.isFinite(h.similarity)||h.similarity<.80||h.similarity>1.00001||!Number.isFinite(h.crossScore)||!Number.isInteger(h.rank)||h.rank<1||h.rank>4){diag.rejected++;continue}
  const found=originalDensePassages(row).find(p=>p.from===h.from&&p.to===h.to&&p.digest===h.digest);
  if(!found){diag.rejected++;continue}
  const strong=h.admission==='strong'&&h.similarity>=.81&&h.crossScore>=1;
  const contrast=h.admission==='contrast'&&h.similarity>=.80&&h.crossScore>=-7&&Number.isFinite(h.denseGap)&&h.denseGap>=.025&&Number.isFinite(h.crossGap)&&h.crossGap>=2.5;
  const support=h.admission==='diverse'?originalDenseCueSupport(primary,found.text,entities,linguistic):null;
  const diverse=h.admission==='diverse'&&h.similarity>=.81&&h.crossScore>=1&&Number.isFinite(h.crossGap)&&h.crossGap>=0&&Number.isFinite(h.medianGap)&&h.medianGap>=1&&support&&(support.topics>=2||support.topics>=1&&support.actor);
  const hybrid=h.admission==='hybrid'&&/[?？]/u.test(primary)&&h.similarity>=.84&&h.crossScore>=-2&&Number.isInteger(h.e5Rank)&&h.e5Rank>=1&&h.e5Rank<=8&&Number.isFinite(h.medianGap)&&h.medianGap>=2&&originalDenseCueSupport(primary,found.text,entities,linguistic).topics>=2;
  const dialogueView=h.admission==='dialogue-source'?originalDialogueSearchView(row,found):null;
  const rowSupport=dialogueView?originalDenseCueSupport(primary,row.prose,entities,linguistic):null;
  const dialogue=!!dialogueView&&/[?？]/u.test(primary)&&h.similarity>=.81&&h.crossScore>=-4&&Number.isFinite(h.contextScore)&&h.contextScore>=-4&&Number.isFinite(h.crossGap)&&h.crossGap>=2&&Number.isFinite(h.contextGap)&&h.contextGap>=1.5&&dialogueView.from===h.contextFrom&&dialogueView.to===h.contextTo&&dialogueView.digest===h.contextDigest&&rowSupport?.actor&&rowSupport.topics>=2&&originalDenseCueSupport(primary,found.text,entities,linguistic).topics>=1;
  const anchor=h.admission==='anchored-context'?state.facts?.find(f=>f.id===h.anchorId):null;
  const anchorProof=sourceContextEligible(anchor)&&sameEvidenceRef(anchor.source,row.ref)&&h.anchorDigest===digest(anchor.text)&&h.quoteDigest===digest(anchor.quote)&&row.prose.indexOf(anchor.quote)===row.prose.lastIndexOf(anchor.quote)&&found.text.includes(anchor.quote)&&found.text.length-anchor.quote.length>=40&&!!verifyEvidenceBundle(anchor,evidenceRowMap(rows));
  const sourceStrong=anchorProof&&h.similarity>=.81&&h.crossScore>=1&&Number.isFinite(h.crossGap)&&h.crossGap>=1.5;
  const sourceContrast=anchorProof&&h.similarity>=.81&&h.crossScore>=-4&&Number.isFinite(h.factSimilarity)&&h.factSimilarity>=.75&&h.factSimilarity<=1.00001&&h.similarity-h.factSimilarity>=.015&&Number.isFinite(h.anchorCrossScore)&&h.crossScore-h.anchorCrossScore>=2&&Number.isFinite(h.crossGap)&&h.crossGap>=2.5&&Number.isFinite(h.denseGap)&&h.denseGap>=.025;
  if(!strong&&!contrast&&!hybrid&&!diverse&&!dialogue&&!sourceStrong&&!sourceContrast){diag.rejected++;continue}
  const n=row.index+1,owner=row.owner,parent=parents.get(owner.v.id),raw=found.text;
  if(seen.has(n)||existing.some(e=>e.originalMessage===n||e.archivePlan&&e.sourceRanges?.some(([a,b])=>a<=n&&n<=b))){diag.duplicates++;continue}
  const line='[ARCHIVED EXCERPT · '+owner.v.title+' · m'+n+' · exact selected original prose; historical narrator context, not current state or disclosure; unreviewed passage, no new character knowledge; preserve attribution and uncertainty'+(found.dialogueContinuation?'; dialogue may begin mid-speech, speaker is not inferred':'')+']\n'+raw+'\n[/ARCHIVED EXCERPT]';
  const cost=measure(line);if(cost>420){diag.rejected++;continue}
  seen.add(n);diag.eligible++;
  cards.push({id:'archive-card:original:'+row.ref.id+':fragment:'+found.from+':'+found.to,index:row.index,archiveCard:true,archiveFragment:true,originalExcerpt:true,independentOriginal:true,denseOriginal:true,semanticOriginalRank:h.rank,originalMessage:n,originalOffset:[found.from,found.to],originalSource:{id:row.ref.id,hash:row.ref.hash},...(parent?{parentCard:parent.id}:{}),archiveGroup:parent?.archiveGroup??'volume:'+owner.v.id,sourceRanges:[[n,n]],fragmentTitle:owner.v.title,fragmentScore:12,fragmentTopics:0,fragmentAnchors:[],line,f:{kind:'archive',category:'event',text:raw,hidden:true,knows:[]},score:12,cost});
 }
 return {cards,diag};
}
// Prefer directly differentiated optional raw passages only when their
// independently matched cue set strictly covers a near-duplicate competitor.
// Equal/ambiguous cues preserve the existing fallback; no lifecycle claim.
function competingLexicalRows(rows,cues){
 const counts=text=>{const m=new Map();for(const t of lexicalTerms(text))m.set(t,(m.get(t)??0)+1);return m};
 const profile=text=>{const words=counts(text);return {words,n:[...words.values()].reduce((a,b)=>a+b,0)}};
 const overlap=(a,b)=>{let n=0;for(const [w,count] of a.words)n+=Math.min(count,b.words.get(w)??0);return 2*n/Math.max(1,a.n+b.n)};
 const prepared=rows.filter(c=>c.lexicallyStrong).map(c=>({...profile(c.f.text),c,anchors:new Set(c.fragmentAnchors)}));
 const defer=new Set(),subset=(a,b)=>[...a].every(x=>b.has(x));
 const parts=text=>[...sentence.segment(text.replaceAll('\u2800',' '))].map(({segment})=>({...profile(segment),anchors:new Set([...cues.match(segment).keys()].map(k=>cues.groups[k].word))})).filter(p=>p.n>=6);
 const partsOf=p=>p.parts??=parts(p.c.f.text);
 const distinctCue=(weak,strong)=>{
  const extra=[...strong.anchors].filter(x=>!weak.anchors.has(x));
  // Match the additional cue in the SAME comparable sentence, not in an
  // unrelated neighboring action carried by a longer exact source span.
  return partsOf(weak).some(a=>partsOf(strong).some(b=>overlap(a,b)>=.80&&subset(weak.anchors,a.anchors)&&subset(weak.anchors,b.anchors)&&extra.every(x=>b.anchors.has(x)&&!a.anchors.has(x))));
 };
 for(let i=0;i<prepared.length;i++)for(let j=i+1;j<prepared.length;j++){
  const a=prepared[i],b=prepared[j];
  if(a.n<6||b.n<6||Math.abs(a.c.score-b.c.score)>3||a.c.originalMessage===b.c.originalMessage||a.anchors.size===b.anchors.size||overlap(a,b)<.80)continue;
  if(subset(a.anchors,b.anchors)&&b.c.score>=a.c.score&&distinctCue(a,b))defer.add(a.c.id);
  else if(subset(b.anchors,a.anchors)&&a.c.score>=b.c.score&&distinctCue(b,a))defer.add(b.c.id);
 }
 return defer;
}
export function originalArchiveRecall(state,accepted,{rows=[],primary='',sceneText='',entities=[],linguistic=null,measure,current=null,segments=null,parents=new Map(),existing=[],returnPool=false}={}){
 const diag={rows:0,checked:0,restricted:0,matched:0,shortlisted:0,eligible:0,duplicates:0,ambiguous:0,distinguishedDeferred:0,semantic:0,partial:false};
 const cues=cueGroups(primary.slice(0,1600),entities,linguistic);
 if(!cues||!sceneText.trim()||!rows.length)return {cards:[],diag};
 const nameIndex=nominaSearchNames(entities),participants=matchedSearchNames(primary+'\n'+sceneText.slice(0,1800),nameIndex);
 const namedQuery=matchedSearchNames(primary,nameIndex);
 // Names alone, color alone, and a single generic topic without a
 // recognized participant do not qualify for this independent lane.
 if(!cues.groups.some(g=>!g.weak)||cues.groups.length<2&&!namedQuery.size)return {cards:[],diag};
 const blocked=restrictedRows(state,accepted),df=new Map(),hits=[];let bytes=0;
 // Scan oldest to newest; the same source can never be offered twice.
 // Bound a hostile import, report partial rather than silently claim full coverage.
 scan:for(const owner of accepted)for(let i=owner.start;i<owner.end;i++){
  diag.rows++;const ref=owner.v.source[i-owner.start],row=rows[i];
  if(blocked.has(ref?.id)){diag.restricted++;continue;}
  const prose=proseFor(row,ref,current,segments,i);if(!prose)continue;
  bytes+=Buffer.byteLength(prose);if(bytes>scanBytes){diag.partial=true;break scan}
  diag.checked++;
  const matches=cues.match(prose);if(!matches.size)continue;
  for(const k of matches.keys())df.set(k,(df.get(k)??0)+1);
  hits.push({owner,i,ref,matches});
 }
 diag.matched=hits.length;
 const rare=k=>!cues.groups[k].weak&&(df.get(k)??0)<=Math.max(3,Math.ceil(diag.checked*.06));
 const veryRare=k=>!cues.groups[k].weak&&(df.get(k)??0)<=Math.max(2,Math.ceil(diag.checked*.015));
 const strength=matches=>[...matches.keys()].reduce((n,k)=>n+(cues.groups[k].weak?.5:1)+Math.min(3,Math.log(1+(diag.checked+1)/((df.get(k)??0)+1)))*.5,0);
 const candidates=hits.filter(h=>[...h.matches.keys()].some(rare)&&(h.matches.size>=2||namedQuery.size)).map(h=>({...h,actors:namedQuery.size?[...matchedSearchNames(primaryProse(rows[h.i]),nameIndex)].filter(id=>namedQuery.has(id)).length:0})).sort((a,b)=>strength(b.matches)+Math.min(2,b.actors)*1.5-strength(a.matches)-Math.min(2,a.actors)*1.5||b.i-a.i).slice(0,rowLimit);
 diag.shortlisted=candidates.length;
 const choices=[];
 for(const {owner,i,ref} of candidates){
  const row=rows[i],prose=proseFor(row,ref,current,segments,i);if(!prose)continue;
  const n=i+1,parent=parents.get(owner.v.id);
  for(const {raw,from,heading} of exactSpans(prose)){
   if(prose.slice(from,from+raw.length)!==raw||/[<>{}\[\]*~]/u.test(raw)||secretMarker.test(raw)||privateProse.test(raw))continue;
   const found=cues.match(raw),keys=[...found.keys()],strong=keys.filter(k=>!cues.groups[k].weak);
   if(!strong.some(rare))continue;
   const shared=[...matchedSearchNames(raw,nameIndex)].filter(id=>participants.has(id));
   // Two independently matched topics may stand without a person;
   // one rare topic requires an explicitly named query actor in the passage.
   if(keys.length<2&&(!shared.some(id=>namedQuery.has(id))||!strong.some(k=>(df.get(k)??0)<=Math.max(2,Math.ceil(diag.checked*.015)))))continue;
   if(keys.length>=2&&strong.length<2&&!shared.length)continue;
   const line='[ARCHIVED EXCERPT · '+owner.v.title+' · m'+n+' · exact selected original prose; historical narrator context, not current state or disclosure; unreviewed passage, no new character knowledge; preserve attribution and uncertainty]\n'+raw+'\n[/ARCHIVED EXCERPT]';
   const cost=measure(line);if(cost>420)continue;
   const anchors=keys.map(k=>cues.groups[k].word);
   const contextQuality=Math.min(1,raw.length/260)*.7-Math.max(0,raw.length-420)/400;
   const score=strength(found)+Math.min(2,shared.length)*.9+Math.min(2,shared.filter(id=>namedQuery.has(id)).length)*.8+(heading?.35:0)+contextQuality;
   choices.push({id:'archive-card:original:'+ref.id+':fragment:'+from+':'+(from+raw.length),index:i,archiveCard:true,archiveFragment:true,originalExcerpt:true,independentOriginal:true,originalMessage:n,originalOffset:[from,from+raw.length],originalSource:{id:ref.id,hash:ref.hash},...(parent?{parentCard:parent.id}:{}),archiveGroup:parent?.archiveGroup??'volume:'+owner.v.id,sourceRanges:[[n,n]],fragmentTitle:owner.v.title,fragmentScore:Math.min(12,9+keys.length),lexicallyStrong:strong.filter(rare).length>=2&&strong.some(veryRare)||strong.length>=3&&strong.some(veryRare)&&shared.length>0||keys.length>=2&&strong.some(veryRare)&&shared.some(id=>namedQuery.has(id)),fragmentTopics:keys.length,fragmentAnchors:anchors,line,f:{kind:'archive',category:'event',text:raw,hidden:true,knows:[]},score,cost});
  }
 }
 // One best alternative per original message; overlapping snippets are
 // not separate memories. Retain the existing cited fragment when it
 // already supplies exactly the same source and topic.
 choices.sort((a,b)=>b.score-a.score||b.fragmentTopics-a.fragmentTopics||a.cost-b.cost||b.index-a.index||a.id.localeCompare(b.id));
 const cards=[],seen=new Set();
 const pool=[],byRow=new Map(),poolIds=new Set();
 if(returnPool)for(const c of choices){
  if(poolIds.has(c.id))continue;poolIds.add(c.id);
  const list=byRow.get(c.originalMessage)??[];
  if(list.length>=3)continue;
  if(list.some(other=>Math.max(0,Math.min(c.originalOffset[1],other.originalOffset[1])-Math.max(c.originalOffset[0],other.originalOffset[0]))/Math.max(c.f.text.length,other.f.text.length)>=.8))continue;
  list.push(c);byRow.set(c.originalMessage,list);
 }
 if(returnPool)for(let j=0;j<3;j++)for(const list of byRow.values()){if(pool.length>=48)break;if(list[j])pool.push(list[j]);}

 // A flat lexical neighborhood is not permission to fill the hand.
 // Compare independent source rows rather than multiple variants of one.
 const distinct=[...new Map(choices.slice().reverse().map(c=>[c.originalMessage,c])).values()].sort((a,b)=>b.score-a.score||a.cost-b.cost);
 const groupKey=c=>c.fragmentAnchors.slice().sort().join('|');
 const groups=new Map();for(const c of distinct){const key=groupKey(c),list=groups.get(key)??[];list.push(c);groups.set(key,list)}
 const competing=competingLexicalRows(distinct,cues);
 const lexical=distinct.filter(c=>{
  if(competing.has(c.id)){diag.distinguishedDeferred++;return false;}
  if(!c.lexicallyStrong)return false;
  const group=groups.get(groupKey(c)),best=group[0].score;
  if(c.score<best-.75)return false;
  if(group.filter(x=>x.score>=best-.35).length>3){diag.ambiguous++;return false}
  return true;
 });
 const live=new Map(choices.map(c=>[c.id,c]));
 const prepared=linguistic?.originalArchive?.query===primary?linguistic.originalArchive.hits:[],semantic=[];
 if(Array.isArray(prepared))for(const h of prepared.slice(0,6)){
  const c=live.get(h.id);
  if(!c||h.digest!==digest(c.f.text)||!Number.isFinite(h.similarity)||h.similarity<.78||h.similarity>1.00001||!Number.isFinite(h.crossScore)||!Number.isInteger(h.rank)||h.rank<1||h.rank>6)continue;
  semantic.push({...c,semanticOriginalRank:h.rank,fragmentScore:12});diag.semantic++;
 }
 for(const c of [...semantic,...lexical]){
  if(seen.has(c.originalMessage))continue;
  seen.add(c.originalMessage);diag.eligible++;
  if(existing.some(e=>e.id===c.id||e.originalMessage===c.originalMessage&&(e.originalExcerpt||e.line.includes(c.f.text))||e.archiveFragment&&e.sourceRanges?.some(([a,b])=>a<=c.originalMessage&&c.originalMessage<=b)&&(e.archivePlan||e.f.text.includes(c.f.text)))){diag.duplicates++;continue}
  cards.push(c);if(cards.length>=maxCards)break;
 }
 return {cards,diag,...(returnPool?{pool}: {})};
}

// Bounded second-stage semantic confirmation of the independent raw-source
// shortlist. Only ids, hashes and scores cross the worker's compiler boundary.
// A timeout/model failure leaves the strong local lexical lane untouched.
export async function rankOriginalArchivePool(query,pool,{embed,rerank,signal}){
 if(!query.trim()||query.length>600||!pool?.length)return {query,hits:[]};
 const vectors=[];
 for(let i=0;i<pool.length;i+=8){
  signal?.throwIfAborted();
  const batch=pool.slice(i,i+8),v=await embed(batch.map(c=>'passage: '+c.f.text));
  if(!Array.isArray(v)||v.length!==batch.length)throw Error('Original passage embedding count');
  vectors.push(...v.map(normalizeEmbedding));
 }
 signal?.throwIfAborted();
 const q=normalizeEmbedding((await embed(['query: '+query]))[0]);
 const ranked=pool.map((c,i)=>({c,similarity:cosine(q,vectors[i])})).sort((a,b)=>b.similarity-a.similarity||a.c.id.localeCompare(b.c.id));
 const candidates=ranked.slice(0,24).filter(h=>h.similarity>=.78);
 if(!candidates.length)return {query,hits:[]};
 const scored=[];
 for(let i=0;i<candidates.length;i+=8){
  signal?.throwIfAborted();const batch=candidates.slice(i,i+8),values=await rerank(query,batch.map(x=>x.c.f.text));
  if(!Array.isArray(values)||values.length!==batch.length||values.some(v=>!Number.isFinite(v)))throw Error('Original passage reranker scores');
  batch.forEach((h,j)=>scored.push({...h,crossScore:values[j]}));
 }
 signal?.throwIfAborted();
 scored.sort((a,b)=>b.crossScore-a.crossScore||b.similarity-a.similarity||a.c.id.localeCompare(b.c.id));
 const top=scored[0].crossScore,median=scored[Math.floor(scored.length/2)].crossScore,seen=new Set(),hits=[];
 for(const h of scored){
  if(h.crossScore<top-2||h.crossScore<0&&!(h.crossScore>=-2&&h.similarity>=.84&&top-median>=2)||scored.length>=3&&top-median<.5||h.crossScore<median+.5&&scored.length>=4)continue;
  if(seen.has(h.c.originalMessage))continue;seen.add(h.c.originalMessage);
  hits.push({id:h.c.id,digest:digest(h.c.f.text),similarity:h.similarity,crossScore:h.crossScore,rank:hits.length+1});
  if(hits.length>=6)break;
 }
 return {query,hits};
}
