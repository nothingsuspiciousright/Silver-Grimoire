import {archiveWardrobeContinuity,annotateWardrobeContinuity} from './archive-wardrobe.js';
import {CHRONOS_PROJECTION,epochKnowledgeReview} from './chronos.js';
import {bm25QueryGroups} from './bm25-query.js';
import {bm25DocumentScores,bm25Bonus} from '../public/bm25f-core.js';
import {reviewedLinkProof} from './memory-graph.js';
import {auditFingerprint} from './astral-auditor.js';
import {nominaSearchNames,matchedSearchNames,searchNameKey} from './nomina-search.js';
import {inheritedShortNomina} from './nomina.js';
// Source-bound reviewed capsules and local bilingual recall. No embeddings or provider calls.
import {createHash,randomUUID} from 'node:crypto';
import {LibraryError} from './library-store.js';
import {lexicalTerms,lexicalForms,localTerms,precisionPrepare,precisionRecall} from './linguistic-precision.js';
import {denseHit} from './semantic-resonance.js';
import {searchNavigator,verifiedNavigatorFacts} from './semantic-navigator.js';
import {archiveVariants} from './archive-variants.js';
import {evidenceRefsValid,evidenceRefIndex,eligibleEvidenceRow,inheritEchoReplyPermissions} from './evidence-sources.js';
import {primaryProse} from './audit-source-packet.js';
import {originalArchiveRecall,originalSemanticCards} from './original-archive-recall.js';
import {secretMarker,epochProtection,epochProtectionFor,epochProtectionVersion,intersectsProtected} from '../public/epoch-protection.js';
export {secretMarker};
const fail=(s,status=400)=>{throw new LibraryError(s,status)};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const uid=()=>randomUUID().replaceAll('-','');
const tokenCost=s=>Math.ceil(Buffer.byteLength(s)/3)+6;
const equal=(a,b)=>!!a&&!!b&&a.id===b.id&&a.hash===b.hash;
const valid=(source,refs)=>{if(!source?.length)return false;const at=refs.findIndex(r=>equal(r,source[0]));return at>=0&&source.every((r,i)=>equal(r,refs[at+i]))};
const text=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max)fail('Invalid memory text');return v.trim()};
export const defaultStable=()=>({enabled:false,recallBudget:4000,maxRecall:3});
export function stableConfig(v){const d=defaultStable();return {enabled:v?.enabled===true,living:v?.living===true,recallBudget:Number.isInteger(v?.recallBudget)&&v.recallBudget>=0&&v.recallBudget<=32000?v.recallBudget:d.recallBudget,maxRecall:Number.isInteger(v?.maxRecall)&&v.maxRecall>=0&&v.maxRecall<=12?v.maxRecall:d.maxRecall}}
export const volumeSignature=v=>hash([v.id,v.title,v.text,v.source]);
// Epoch compression is a reviewed, reversible representation of contiguous approved volumes.
export function epochConfig(s){const c=s.epochConfig??{};return {enabled:c.enabled===true,target:Number.isInteger(c.target)&&c.target>=10&&c.target<=75?c.target:40}}
export function epochSnapshot(s,id){
 const e=s.epochs.find(x=>x.id===id);
 if(!e||!Array.isArray(e.volumes)||e.volumes.length<2||new Set(e.volumes).size!==e.volumes.length)return null;
 const ids=new Set(e.volumes);
 if(s.epochs.some(x=>x.id!==id&&x.volumes.some(v=>ids.has(v))))return null;
 const volumes=e.volumes.map(id=>s.volumes.find(v=>v.id===id));
 if(volumes.some(v=>!v?.source?.length||!v.text?.trim()))return null;
 const partitionVersion=epochProtectionVersion(e);
 const partitions=volumes.map(v=>epochProtectionFor(v.text,partitionVersion));if(partitions.some(p=>!p))return null;
 const protectedCount=partitions.reduce((n,p)=>n+p.pins.length,0);
 const source=volumes.flatMap(v=>v.source);
 if(new Set(source.map(r=>r.id)).size!==source.length)return null;
 return {epoch:e,volumes,partitions,protectedCount,partitionVersion,source,signature:hash(partitionVersion===1?[e.id,e.title,volumes.map(volumeSignature)]:[e.id,e.title,volumes.map(volumeSignature),partitionVersion]),from:volumes[0].from,to:volumes.at(-1).to};
}
export function epochSourceValid(p,refs,recent){
 if(!p)return false;const at=refs.findIndex(r=>equal(r,p.source[0]));
 return at>=0&&at+p.source.length<=refs.length-recent&&p.source.every((r,i)=>equal(r,refs[at+i]));
}
function epochText(e,d,p){
 const pins=p.volumes.flatMap((v,i)=>p.partitions[i].pins.map(pin=>'[PROTECTED ORIGINAL · '+v.title+' · #'+v.from+'–'+v.to+' · '+pin.kind+'; obey original knowledge restrictions; not public disclosure]\n'+pin.text+'\n[/PROTECTED ORIGINAL]'));
 return '[EPOCH · '+e.title+' · reviewed historical synthesis; not a new event]\n'+CHRONOS_PROJECTION+'\n'+d.text+(pins.length?'\n\nProtected originals below are narrator context, not new events or new permissions. Preserve restrictions exactly; ambiguous knowledge remains unconfirmed.\n'+pins.join('\n\n'):'')+'\n[/EPOCH]';
}
function fullText(v){return '[CHRONICLE · '+v.title+']\n'+v.text+'\n[/CHRONICLE]'}
export function activeEpochs(s,accepted,measure=tokenCost){
 const result=new Map();if(!epochConfig(s).enabled)return result;
 const index=new Map(accepted.map(a=>[a.v.id,a]));
 for(const e of s.epochs){
  const p=epochSnapshot(s,e.id),d=e.distillation;
  if(!p||!d?.text||d.signature!==p.signature||!d.approvedAt||p.protectedCount&&d.protectionVersion!==p.partitionVersion)continue;
  const items=p.volumes.map(v=>index.get(v.id));
  if(items.some(x=>!x)||items.some((a,i)=>i>0&&items[i-1].end!==a.start))continue;
  const content=epochText(e,d,p),before=items.reduce((n,a)=>n+measure(fullText(a.v)),0);
  if(measure(content)>=before)continue;
  const group={id:e.id,first:p.volumes[0].id,content,saved:before-measure(content),protected:new Map(p.volumes.map((v,i)=>[v.id,p.partitions[i].pins])),protectedCount:p.protectedCount,from:p.from,to:p.to,pins:p.volumes.flatMap((v,i)=>p.partitions[i].pins.map(pin=>'[PROTECTED ORIGINAL · '+v.title+' · #'+v.from+'–'+v.to+'; preserve original restrictions; narrator context, not disclosure]\n'+pin.text+'\n[/PROTECTED ORIGINAL]'))};
  for(const v of p.volumes)result.set(v.id,group);
 }
 return result;
}
function stableText(v,c){return '[STABLE MEMORY · '+v.title+' · reviewed backbone]\n'+c.text+(c.pins.length?'\nPROTECTED EXACT EXCERPTS:\n'+c.pins.join('\n'):'')+'\n[/STABLE MEMORY]'}
export function activeCapsule(s,v,measure=tokenCost){
 const c=(s.capsules??[]).find(x=>x.volume===v.id);
 // Marked secrets conservatively keep full volume; reviewer must preserve unmarked facts.
 return c&&c.signature===volumeSignature(v)&&!secretMarker.test(v.text)&&measure(stableText(v,c))<measure('[CHRONICLE · '+v.title+']\n'+v.text+'\n[/CHRONICLE]')?c:null;
}
export async function stableAction(s,a,refs,read){
 if(a.type==='stable-epoch-config'){
  if(!Number.isInteger(a.target)||a.target<10||a.target>75)fail('Invalid epoch compression target');
  s.epochConfig={enabled:a.enabled===true,target:a.target};return;
 }
 if(['stable-epoch-draft','stable-epoch-approve','stable-epoch-discard','stable-epoch-restore'].includes(a.type)){
  const e=s.epochs.find(x=>x.id===a.epoch);if(!e)fail('Epoch not found',404);
  if(a.type==='stable-epoch-discard'){delete e.distillationDraft;return}
  if(a.type==='stable-epoch-restore'){delete e.distillation;return}
  const p=epochSnapshot(s,e.id);
  if(s.mode!=='chronicle'||!epochSourceValid(p,refs,s.recent)||p.signature!==a.signature)fail('Epoch source changed, overlaps, contains ambiguous secret markup, or is not contiguous',409);
  const body=text(a.text,200000);
  if(a.type==='stable-epoch-draft'){
   e.distillationDraft={signature:p.signature,text:body,jobId:typeof a.jobId==='string'?a.jobId:null,finish:typeof a.finish==='string'?a.finish:null,chronos:epochKnowledgeReview(p,body,s.facts,refs)};return;
  }
  if(a.reviewed!==true||e.distillationDraft?.signature!==p.signature)fail('Review a current epoch draft before applying',409);
  const d={signature:p.signature,text:body,jobId:e.distillationDraft.jobId,approvedAt:new Date().toISOString(),chronos:epochKnowledgeReview(p,body,s.facts,refs),...(p.protectedCount?{protectionVersion:p.partitionVersion}:{})};
  if(tokenCost(epochText(e,d,p))>=p.volumes.reduce((n,v)=>n+tokenCost(fullText(v)),0))fail('Epoch including protected originals does not save estimated tokens',422);
  e.distillation=d;delete e.distillationDraft;return;
 }

 if(a.type==='stable-config'){
  if(!Number.isInteger(a.recallBudget)||a.recallBudget<0||a.recallBudget>32000||!Number.isInteger(a.maxRecall)||a.maxRecall<0||a.maxRecall>12)fail('Invalid recall budget');
  s.stableConfig=stableConfig({...a,living:a.living??s.stableConfig?.living});return;
 }
 if(a.type==='stable-capsule'){
  const v=s.volumes.find(x=>x.id===a.volume);
  if(!v||!valid(v.source,refs)||a.signature!==volumeSignature(v))fail('Volume source changed; reopen review',409);
  if(secretMarker.test(v.text))fail('Explicit secret markers: keep the complete volume',422);
  if(a.reviewed!==true)fail('Explicit review required');
  const body=text(a.text,100000);
  if(!Array.isArray(a.pins)||a.pins.length>40)fail('Invalid protected excerpts');
  const pins=[...new Set(a.pins.map(q=>{if(typeof q!=='string'||!q.trim()||q.length>16000||!v.text.includes(q))fail('Protected excerpt is not verbatim in volume');return q}))];
  const c={id:uid(),volume:v.id,signature:volumeSignature(v),text:body,pins,approvedAt:new Date().toISOString()};
  if(tokenCost(stableText(v,c))>=tokenCost('[CHRONICLE · '+v.title+']\n'+v.text+'\n[/CHRONICLE]'))fail('Backbone does not save estimated tokens');
  s.capsules=[...(s.capsules??[]).filter(x=>x.volume!==v.id),c];return;
 }
 if(a.type==='stable-remove'){s.capsules=(s.capsules??[]).filter(x=>x.volume!==a.volume);return}
 if(a.type==='stable-link-remove'){s.memoryLinks=(s.memoryLinks??[]).filter(x=>x.id!==a.id);return}
 if(a.type==='stable-link'){
  
  const kinds=['related','causes','resolves','reveals','contradicts'],kind=a.kind;
  if(!kinds.includes(kind)||a.from===a.to)fail('Invalid memory relation');
  const from=s.facts.find(x=>x.id===a.from),to=s.facts.find(x=>x.id===a.to),evidence=s.facts.find(x=>x.id===a.evidence);
  if(!from||!to||!evidence||![from,to,evidence].every(f=>evidenceRefsValid(f,refs)))fail('Link requires reviewed, current evidence',409);
  const position=f=>refs.findIndex(r=>equal(r,f.source));
  if(['causes','resolves','reveals'].includes(kind)&&([from,to,evidence].some(f=>f.scope!=='current')||position(from)>position(to)||position(evidence)<position(to)))fail('Directional link requires explicit current timeline and forward source order');
  if(kind==='resolves'&&from.category!=='obligation')fail('Resolution must reference an obligation');
  if(kind==='reveals'&&!from.hidden)fail('Reveal must reference a hidden fact');
  const relation={id:uid(),kind,from:from.id,to:to.id,evidence:evidence.id,approvedAt:new Date().toISOString(),proof:{fromFingerprint:auditFingerprint(from),toFingerprint:auditFingerprint(to),evidenceFingerprint:auditFingerprint(evidence)}};
  const matches=x=>x.kind===kind&&x.from===a.from&&x.to===a.to&&x.evidence===a.evidence;
  if(activeLinks(s,[...new Map([from,to,evidence].map(f=>[f.id,f])).values()],new Map(refs.map((r,i)=>[r.id,{index:i,hash:r.hash}])),{keepStored:true}).some(l=>matches(l)&&l.proof?.fromFingerprint&&l.proof?.toFingerprint))fail('Duplicate link');
  s.memoryLinks=[...(s.memoryLinks??[]).filter(x=>!matches(x)),relation];return;
 }
 fail('Unknown stable memory action');
}
// Small, deliberately transparent bilingual concept lexicon. No identity merging.
const groups=[['key','keys','ключ','ключи','ключом','ключа'],['letter','letters','письмо','письма','письме'],['promise','promised','обещание','обещал','обещала','обещания'],['ring','rings','кольцо','кольца'],['ship','boat','корабль','лодка','судно'],['garden','сад','саду','сада'],['doctor','physician','врач','доктор'],['caliper','calipers','штангенциркуль','штангенциркуля'],['quartz','кварц','кварцевый'],['fire','огонь','пожар'],['debt','долг','долга'],['scar','шрам','рубец']];
const stop=new Set('the a an and or to of in on for at as is was were it he she they this that with from by had has have not but you your i we me my our be been are и в на с у о к по из за от до не что как он она они это был была было его её ее для но же то так'.split(' '));
const words=s=>new Set((String(s??'').toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)??[]).filter(w=>w.length>=2&&!stop.has(w)));
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е');
const phrase=(s,p)=>{const a=norm(s),b=norm(p).trim();if(b.length<2)return false;return (' '+a.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+b.replace(/[^\p{L}\p{N}]+/gu,' ')+' ')};
// Internal projection-only key; persisted JSON cannot provide a digest override.
export const verifiedDenseText=Symbol("verifiedDenseText");
export function recallRank(query,volumes,entities=[],linguistic=null){
 const q=words(query),expanded=new Set(q),nameIndex=nominaSearchNames(entities);
 for(const group of groups)if(group.some(w=>q.has(w)))for(const w of group)expanded.add(w);
 const matched=matchedSearchNames(query,nameIndex);
 const out=[],prepared=precisionPrepare(query,linguistic);
 const lexical=bm25DocumentScores(volumes.map(v=>({id:v.id,body:v.text,title:v.title})),query,bm25QueryGroups(query,linguistic,entities));
 for(const v of volumes){
  const body=v.title+'\n'+v.text,ws=words(body),direct=[...q].filter(x=>ws.has(x)),concept=[...expanded].filter(x=>!q.has(x)&&ws.has(x));
  const names=[...matchedSearchNames(body,nameIndex)].filter(id=>matched.has(id));
  const p=precisionRecall(prepared,body),semantic=p?.hits??[];
  let score=direct.length*3+concept.length+names.length*4+(p?.score??0)+Math.min(6,(p?.numbers.exact.length??0)*4+(p?.numbers.bare.length??0)*2);
  if(score>0)score+=bm25Bonus(lexical.get(v.id)??0);
  // Verified fact projections can add a presentation wrapper (such as ECHO).
  // Their dense index is bound to the canonical assertion, not that wrapper.
  const dense=denseHit(linguistic,query,v.id,v[verifiedDenseText]??v.text);if(dense)score+=dense.score;
  if(p?.numbers.competing.length&&!p.numbers.exact.length)score*=.45;
  if(score)out.push({volume:v.id,score:Math.round(score*100)/100,direct,concept,entities:names,...(dense?{dense:{rank:dense.rank,similarity:dense.similarity,foreground:dense.foreground===true}}:{}),...(semantic.length?{linguistic:semantic}:{}),...(p?.numbers.exact.length||p?.numbers.competing.length||p?.numbers.bare.length?{numeric:p.numbers}:{})});
 }
 return out.sort((a,b)=>b.score-a.score||a.volume.localeCompare(b.volume));
}
// Only explicitly structured, source-numbered historical bullet sections are
// eligible for extractive cooling. Every other section stays verbatim, as do
// boundary events, marked passages and ambiguous/multiline sections.
// Numbered event bullets can cite their sources before the event text,
// including under dated subheadings. Unknown sections and continuations stay.
const numberedEvent=/^[-*][ \t\u2800]+\*{2}(?:E\d+|Event[ \t\u2800]+\d+)(?=[ \t\u2800(:—–-])[^*\r\n]+\*{2}/iu;
// Cheap preflight for the local dictionary worker. The archive projector
// still checks headings, citations, ownership and protected sections.
const numberedLine=new RegExp(numberedEvent.source,numberedEvent.flags+'m');
export const hasNumberedEpisodes=volumes=>volumes?.some(v=>numberedLine.test(v.text))??false;
// Reviewed chronicles also use calendar dates as event labels. Recognize
// only calendar-shaped labels, not arbitrary bold prose or private headings.
// This is an extractive recall alternative, never a new cooling rule.
const calendarMonth='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const calendarDay='(?:0?[1-9]|[12][0-9]|3[01])';
const calendarWeekday='(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)';
const calendarTime=String.raw`(?:morning|daytime|afternoon|evening|night|dusk|dawn|school day|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) period)(?:[–-](?:morning|afternoon|evening|night|dusk|dawn))?`;
const calendarEvent=new RegExp(String.raw`^[-*][ \t\u2800]+\*\*(?:${calendarMonth}[ \t]+${calendarDay},[ \t]+\d{4}(?:[ \t]+\(${calendarWeekday}(?:[ ,\t]+${calendarTime})?\))?|${calendarWeekday}(?:[ \t]+${calendarTime})?,[ \t]+${calendarMonth}[ \t]+${calendarDay},[ \t]+\d{4}(?:[ \t]+\(E\d+\))?)(?::\*\*(?=[ \t\u2800]+)|\*\*(?=[ \t\u2800]*:|[ \t\u2800]+\[m))`,'iu');
const datedHeading=/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),[ \t\u2800]/iu;
const retainedEvent=/\b(?:hidden|secret\w*|private\w*|confiden\w*|knowledge|knows|knew|unaware|ignorant|only|not\s+(?:told|aware|known|revealed)|disclos\w*|conceal\w*|withheld|unspoken|believ\w*|suspect\w*|rumou?r\w*|uncertain|unknown|alleged\w*|recounted|lie[ds]?|lied|deceiv\w*|unresolved|promise\w*|obligation\w*|vow\w*|relationship\w*|identity|law|rule|dream|flashback|alternate|interlude|meanwhile|vision|prophecy|permission\w*|oath\w*|condition|curse\w*|death|died|injur\w*|trauma\w*)\b|тайн|секрет|скры|личн|не\s+зна|не\s+сказ|довер|подозр|счита|обещан|обязательств|сомнен|неизвест|сон|видени|флешбэк|отношени|личност|закон|правил|проклят|травм/iu;
const leadingEvent=/^[-*][ \t\u2800]+\[(m\d+(?:[–-]m?\d+)?)\][ \t\u2800]+(\p{Lu}[^\r\n]*)$/iu;
function numberedHistoricalEvents(text,partition,start,end,{all=false,citedBullets=false}={}){
 const lines=[...text.matchAll(/[^\r\n]+/g)],events=[];let depth=0,allowed=false,fenced=false,date='',blockedDepth=0;
 for(let i=0;i<lines.length;i++){
  const m=lines[i],raw=m[0],line=raw.replaceAll('\u2800',' ');
  if(/^\s*(?:\x60{3,}|~{3,})/.test(line)){fenced=!fenced;continue}
  if(fenced)continue;
  const h=/^(#{1,6})\s+(.+)$/.exec(line);
  if(h){
   if(/^(?:narrative chronicle|chronicle)$/iu.test(h[2].trim())){depth=h[1].length;allowed=true;date='';blockedDepth=0;continue}
   if(depth&&h[1].length<=depth){depth=0;allowed=false;date='';blockedDepth=0;continue}
   if(blockedDepth&&h[1].length>blockedDepth){allowed=false;continue}
   allowed=!!depth&&datedHeading.test(h[2]);date=allowed?raw:'';blockedDepth=allowed?0:h[1].length;continue;
  }
  // Distillations may retain ordinary source-cited chronological bullets
  // rather than E-numbered headings. Only retrieval uses this extra grammar;
  // the existing protected partition and cooling path remain unchanged.
  const plain=citedBullets&&/^[-*][ \t\u2800]+\p{Lu}/u.test(raw);
  const leading=citedBullets&&leadingEvent.test(line);
  const calendar=citedBullets&&calendarEvent.test(line);
  if(!allowed||(!numberedEvent.test(raw)&&!plain&&!calendar&&!leading))continue;
  const next=lines[i+1],gap=next?text.slice(m.index+raw.length,next.index):'';
  if(next&&!/^(?:[-*]\s+|#{1,6}\s+)/u.test(next[0].replaceAll('\u2800',' '))&&!/\r?\n[ \t]*\r?\n/.test(gap))continue;
  const refs=[...line.matchAll(/\[(m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*)\]/giu)];
  if(!refs.length)continue;
  const valid=refs.every(x=>x[1].split(',').every(r=>{
   const a=/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(r.trim());
   return !!a&&Number(a[1])>=start+1&&Number(a[2]??a[1])<=end&&Number(a[2]??a[1])>=Number(a[1]);
  }));
  if(!valid)continue;
  events.push({text:raw,offset:[m.index,m.index+raw.length],...(date?{date}: {}),...(plain?{plain:true}:{}),...(calendar?{calendar:true}:{}),...(leading?{leading:true}:{})});
 }
 if(all)return events;
 return events.slice(1,-1).filter(p=>!intersectsProtected(p.offset,partition.pins)&&!secretMarker.test(p.text.replaceAll('\u2800',' '))&&!retainedEvent.test(p.text.replaceAll('\u2800',' ')));
}
export function livingVolumeProjection(v,start,end,{includeBoundaries=false}={}){
 const text=v.text,partition=epochProtection(text);
 if(!partition)return null;
 const headings=[...text.matchAll(/^#{1,6}[ \t\u2800]+([^\r\n]+)(?:\r?$)/gm)],deferred=[];
 for(let i=0;i<headings.length;i++){
  const h=headings[i],title=h[1].trim().toLowerCase();
  if(!/^(?:narrative chronicle|chronicle)$/.test(title))continue;
  const from=h.index+h[0].length,to=headings[i+1]?.index??text.length;
  const lines=[...text.slice(from,to).matchAll(/[^\r\n]+/g)].filter(m=>m[0].trim());
  if(lines.length<3)continue;
  const parsed=lines.map(m=>{
   const raw=m[0],match=/^\s*[-*][ \t\u2800]+(.+?)\s*\[m?(\d+)(?:[–-]m?(\d+))?\]\s*$/iu.exec(raw);
   const offset=[from+m.index,from+m.index+raw.length];
   if(!match||Number(match[2])<start+1||Number(match[3]??match[2])>end||Number(match[3]??match[2])<Number(match[2]))return null;
   return {text:raw,offset};
  });
  if(parsed.some(p=>!p))continue;
  for(const p of includeBoundaries?parsed:parsed.slice(1,-1)){
   if(intersectsProtected(p.offset,partition.pins)||secretMarker.test(p.text.replaceAll('\u2800',' '))||/\b(?:unknown|uncertain|rumou?r|allegedly|recounted|private|promise|promised|obligation|vow|relationship|identity|law|rule|dream|flashback|alternate|interlude|meanwhile|vision|prophecy)\b|сон\b|сновиден|флешбэк|альтернатив|неизвест|сомнен|обещан|обязательств|отношени|личност|закон|правил/iu.test(p.text))continue;
   deferred.push(p);
  }
 }
 if(!includeBoundaries)for(const p of numberedHistoricalEvents(text,partition,start,end)){const at=deferred.findIndex(x=>x.offset[0]===p.offset[0]);if(at<0)deferred.push(p);else deferred[at]=p;}
 deferred.sort((a,b)=>a.offset[0]-b.offset[0]);
 if(!deferred.length)return null;
 let body='',at=0;
 for(const p of deferred){body+=text.slice(at,p.offset[0]);at=p.offset[1]}
 body+=text.slice(at);
 return {body,deferred};
}
// Direct scene scores dominate a bounded, decaying carryover.
export function continuityRank(query,volumes,entities=[],linguistic=null,cues=[]){
 const direct=recallRank(query,volumes,entities,linguistic),map=new Map(direct.map(x=>[x.volume,{...x,continuity:0}]));
 for(const cue of cues.slice(0,4)){
  if(!cue?.text||!Number.isFinite(cue.weight)||cue.weight<=0||cue.weight>1)continue;
  for(const hit of recallRank(cue.text,volumes,entities,null)){
   if(hit.direct.length<2&&hit.direct.length+hit.concept.length<2)continue;
   const bonus=Math.min(4,hit.score*.45)*cue.weight,old=map.get(hit.volume);
   if(old){if(bonus>old.continuity){old.score=old.score-old.continuity+bonus;old.continuity=bonus}}
   else map.set(hit.volume,{...hit,score:bonus,continuity:bonus,carryOnly:true});
  }
 }
 return [...map.values()].sort((a,b)=>b.score-a.score||a.volume.localeCompare(b.volume));
}
// Search the current foreground independently. Recent prose can contain dozens
// of repeated terms and must not drown a specific archival cue. This only
// changes ranking; callers keep their existing candidate and budget guards.
export function foregroundArchiveRank(query,volumes,entities=[],linguistic=null,cues=[],primary=''){
 const background=continuityRank(query,volumes,entities,linguistic,cues);
 if(!primary.trim()||primary.trim()===query.trim())return background;
 const foreground=recallRank(primary,volumes,entities,linguistic).filter(h=>{
  const anchors=new Set([...h.direct,...h.concept,...(h.linguistic??[]).map(x=>x.word)].flatMap(lexicalTerms));
  return anchors.size>=2||(h.numeric?.exact?.length??0)>0||h.dense?.foreground===true;
 });
 if(!foreground.length)return background;
 const scores=new Map(background.map(h=>[h.volume,{...h,score:h.score*.25}]));
 for(const h of foreground){
  const old=scores.get(h.volume),foregroundScore=Math.min(80,24+h.score*2);
  scores.set(h.volume,{...h,score:Math.max(foregroundScore,old?.score??0),continuity:old?.continuity??0,foreground:true});
 }
 return [...scores.values()].sort((a,b)=>b.score-a.score||a.volume.localeCompare(b.volume));
}
// A sentence-sized alternative from an explicitly cited numbered event.
// Use citation boundaries, never a character-limit cut or a generated summary.
// Boundary events remain in the original archive; this is recall only.
const fragmentFuture=/\b(?:will|would|might|could|plans? to|planned to|intends? to|intended to|expects? to|expected to|hopes? to|hoped to|scheduled|if|never|must|should)\b|(?:планиру|собирает|намерева|долж[а-я]*|будет|должен|если)/iu;
const fragmentGeneric=new Set('said says asked answered scene story current later school student students professor morning evening today tomorrow yesterday after before during following then went came looked heard saw told words moment quiet face hand eyes skin thing things people person place time day old new left right under over near next back first last same other really more less one two three four five six seven eight nine ten name body text words said says asked сказала сказал после перед утром вечером сегодня завтра школа ученик ученики профессор просто потом снова очень старый новый лицо глаза рука руки кожа вещь вещи человек люди место время день первый последний другой один два три четыре пять'.split(' '));
// A shared color alone is a descriptor, not evidence of a shared topic.
const weakFragmentAnchors=new Set('black white blue green red yellow brown gray grey orange purple pink violet silver gold dark light чёрный черный белый синий зелёный зеленый красный жёлтый желтый коричневый серый оранжевый фиолетовый розовый серебряный золотой тёмный темный светлый'.split(' ').flatMap(lexicalForms));
// Material descriptors alone are not a sufficiently distinctive subject.
// They still count alongside a corroborating topic (e.g. plastic sleeve).
const fragmentMaterialDescriptors=new Set('plastic wooden metallic leather leathern woollen woolen cotton silk silken glass ceramic paper rubber plasticware пластиковый пластмассовый деревянный металлический кожаный шерстяной хлопковый шелковый шёлковый стеклянный керамический бумажный резиновый'.split(' ').flatMap(lexicalForms));
const fragmentWords=t=>[...new Set(lexicalTerms(String(t??'').replace(/\[m\d+[^\]]*\]/giu,'')))].filter(w=>w.length>=4&&!fragmentGeneric.has(w));
// Plans are a separate historical lane. Never relax the confirmed-event fragment filter.
const explicitArrangement=/\b(?:planned to|plans to|agreed to|agrees to|arranged to|arranges to|decided to|decides to)\b|(?:договорил[аи]сь|договорились|решил[аи]?|согласил[аи]сь|планиру(?:ет|ют|ется)|запланировал[аи]?)/iu;
// Negating an agreement is not a positive plan. An explicit decision not
// to act is different: retain the actual historical decision without
// treating it as a completed cancellation or a positive obligation.
const negatedArrangement=/\b(?:did not|does not|had not|has not|never|didn['’]t|doesn['’]t)\s+(?:agree|plan|decide|arrange)\b|(?:^|[^\p{L}])не\s+(?:договорил[аи]сь|договорились|решил[аи]?|согласил[аи]сь|планиру(?:ет|ют|ется)|запланировал[аи]?)/iu;
const negativeDecision=/\b(?:agreed|agrees|decided|decides) not to\b|(?:решил[аи]?|договорил[аи]сь|договорились|согласил[аи]сь)\s+не(?:[^\p{L}]|$)/iu;
const arrangementKind=t=>negatedArrangement.test(t)?null:negativeDecision.test(t)?'negative':explicitArrangement.test(t)?'positive':null;
const uncertainArrangement=/\b(?:might|could|would|if|perhaps|maybe|possibly|supposedly|allegedly|never|whether|unless|cancelled|canceled|abandoned|refused|did not|does not)\b|(?:возможно|может быть|если|якобы|наверное|вдруг|отменил|отказал|передумал)/iu;
function citedFragments(event,partition,start,end,{plan=false}={}){
 // Newer Chronicle prose commonly places a single citation at the
 // beginning of the whole event instead of after each sentence. Preserve
 // the entire independently cited bullet verbatim; never assign its range
 // to one arbitrarily sliced sentence or to protected/pending material.
 if(event.leading){
  if(plan)return [];
  const m=leadingEvent.exec(event.text.replaceAll('\u2800',' '));if(!m)return [];
  const range=/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(m[1]),a=Number(range?.[1]),b=Number(range?.[2]??a),value=m[2];
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<start+1||b>end||b<a||b-a>3||value.length<60||value.length>720||!/^\p{Lu}/u.test(value)||/^(?:He|She|They|It|This|That|These|Those|Meanwhile|Then|There|Он|Она|Они|Это|Тем временем|Затем)(?![\p{L}\p{N}])/iu.test(value)||/\[m\d|[<>]|\*\*/iu.test(value)||intersectsProtected(event.offset,partition.pins)||secretMarker.test(value)||retainedEvent.test(value)||fragmentFuture.test(value)||arrangementKind(value))return [];
  return [{text:event.text,offset:event.offset,sourceRanges:[[a,b]],heading:event.date||'Narrative Chronicle',eventOffset:event.offset[0],leading:true}];
 }
 const h=numberedEvent.exec(event.text)??(event.calendar?calendarEvent.exec(event.text.replaceAll('\u2800',' ')):null)??(event.plain?/^[-*][ \t\u2800]+/.exec(event.text):null);if(!h||secretMarker.test(h[0])||retainedEvent.test(h[0]))return [];
 const after=h[0].length,body=event.text.slice(after),out=[];
 const ref=/\[(m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*)\]\s*[.!?](?=\s|$)/giu;
 let at=0;
 for(const m of body.matchAll(ref)){
  const stop=m.index+m[0].length,raw=body.slice(at,stop),lead=/^[\s:\u2800—–-]*/u.exec(raw)[0].length;
  const value=raw.slice(lead).trimEnd(),offset=[event.offset[0]+after+at+lead,event.offset[0]+after+stop];at=stop;
  if(value.length<60||value.length>720||!/^\p{Lu}/u.test(value)||/^(?:He|She|They|It|This|That|These|Those|Meanwhile|Then|There|Он|Она|Они|Это|Тем временем|Затем)(?![\p{L}\p{N}])/iu.test(value)||/[<>]|\[HIDDEN|\*\*/iu.test(value))continue;
  const arrangement=arrangementKind(value);
  if(/\[m\d+[^\]]*\]/iu.test(body.slice(stop-raw.length,m.index))||intersectsProtected(offset,partition.pins)||secretMarker.test(value)||retainedEvent.test(value)||(plan?(!arrangement||uncertainArrangement.test(value)):(fragmentFuture.test(value)||!!arrangement)))continue;
  const ranges=m[1].split(',').map(x=>/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(x.trim())).filter(Boolean).map(x=>[Number(x[1]),Number(x[2]??x[1])]);
  if(!ranges.length||ranges.some(([a,b])=>a<start+1||b>end||a>b||b-a>8))continue;
  out.push({text:value,offset,sourceRanges:ranges,heading:event.plain?(event.date||'Narrative Chronicle'):h[0].replace(/^[-*]\s+\*\*|\*\*$/g,''),eventOffset:event.offset[0],...(plan?{arrangement}: {})});
 }
 return out;
}
// Source-cited profile facts in the approved Entities section are a
// separate extractive lane. Never turn a historical profile into current
// state, infer identity from a surname, or cut around protected material.
const profileRef=/\[(m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*)\]\s*[.!?](?=\s|$)/giu;
const profileUnsafe=/\b(?:currently|still|ongoing|pending|awaits?|waiting|remains?|continues?|supposedly|allegedly|maybe|perhaps|possibly|claimed|imagined|pretended|uncertain|planned|promised)\b|(?:до сих пор|по-прежнему|ожидает|якобы|возможно|неизвестно)/iu;
function citedEntityProfiles(text,partition,start,end){
 const lines=[...text.matchAll(/[^\r\n]+/g)],headings=lines.flatMap(m=>{const h=/^(#{1,6})[ \t\u2800]+(.+)$/.exec(m[0]);return h?[{m,h}]:[]});
 if(!headings.length||/^\s*(?:\x60{3,}|~{3,})/m.test(text))return [];
 const depth=Math.min(...headings.map(x=>x.h[1].length)),top=headings.filter(x=>x.h[1].length===depth);
 const known=/^(?:entities|narrative chronicle|chronicle|hidden knowledge|unresolved threads|relationships?|preferences?|world rules?)$/iu;
 if(top.some(x=>!known.test(x.h[2].trim())&&!x.h[2].split(/\s*(?:,|&|\band\b)\s*/iu).every(y=>/^(?:relationships?|preferences?|world rules?)$/iu.test(y.trim()))))return [];
 const out=[];let inEntities=false;
 for(let i=0;i<lines.length;i++){
  const m=lines[i],line=m[0],h=/^(#{1,6})[ \t\u2800]+(.+)$/.exec(line);
  if(h){inEntities=h[1].length===depth&&/^entities$/iu.test(h[2].trim());continue}
  if(!inEntities)continue;
  const header=/^[-*][ \t\u2800]+\*\*([^*\r\n]{2,120})\*\*:[ \t\u2800]*/u.exec(line);if(!header)continue;
  if(intersectsProtected([m.index,m.index+line.length],partition.pins)||secretMarker.test(line))continue;
  const next=lines[i+1],gap=next?text.slice(m.index+line.length,next.index):'';
  if(next&&!/^(?:[-*][ \t\u2800]+|#{1,6}\s+)/u.test(next[0])&&!/\r?\n[ \t]*\r?\n/u.test(gap))continue;
  const body=line.slice(header[0].length);let at=0;
  for(const ref of body.matchAll(profileRef)){
   const stop=ref.index+ref[0].length,raw=body.slice(at,stop),lead=/^[\s\u2800]*/u.exec(raw)[0].length,offset=m.index+header[0].length+at+lead;at=stop;
   const content=raw.trim();
   if(content.length<45||content.length>600||!/^\p{Lu}/u.test(content)||/^(?:He|She|They|It|This|That|These|Those|Meanwhile|Then|There|Он|Она|Они|Это)(?!\p{L})/iu.test(content)||/[<>]|\*\*|\[HIDDEN/iu.test(content)||retainedEvent.test(content)||fragmentFuture.test(content)||profileUnsafe.test(content)||/\[m\d+[^\]]*\]/iu.test(raw.slice(0,raw.length-ref[0].length))||/[.!?](?=\s|$)/u.test(raw.slice(0,raw.length-ref[0].length)))continue;
   const ranges=ref[1].split(',').map(x=>/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(x.trim())).filter(Boolean).map(x=>[Number(x[1]),Number(x[2]??x[1])]);
   if(!ranges.length||ranges.some(([a,b])=>a<start+1||b>end||a>b||b-a>8))continue;
   out.push({heading:header[0].trimEnd(),name:header[1],text:content,sourceRanges:ranges,offset,refs:ref[1]});
  }
 }
 return out;
}
function exactProfileOwner(name,declared){
 const names=name.split(/\s*\(|\)\s*$/u).map(searchNameKey).filter(Boolean);
 if(!names.length)return null;
 const matches=[...(declared.get(names[0])??[])].filter(id=>names.every(n=>declared.get(n)?.has(id)));
 return matches.length===1?matches[0]:null;
}
function entityProfileCard(accepted,cards,context,partitionCache){
 const {primary='',sceneText='',entities=[],measure=tokenCost}=context;
 if(!primary.trim()||!sceneText.trim()||!entities.length)return null;
 const names=nominaSearchNames(entities),participants=matchedSearchNames(primary,names);if(!participants.size)return null;
 const candidates=[],declared=new Map();
 for(const e of entities)for(const n of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])].map(searchNameKey).filter(Boolean)){
  const ids=declared.get(n)??new Set();ids.add(e.id);declared.set(n,ids);
 }
 for(const {v,start,end} of accepted){
  if(typeof v.text!=='string'||!/^#{1,6}[ \t\u2800]+entities[ \t\u2800]*$/imu.test(v.text))continue;
  const partition=partitionCache.has(v.text)?partitionCache.get(v.text):epochProtection(v.text);if(!partition)continue;
  for(const p of citedEntityProfiles(v.text,partition,start,end)){
   const owner=exactProfileOwner(p.name,declared);if(!owner||!participants.has(owner))continue;
   const parent=cards.find(c=>c.f?.text?.includes(p.heading)&&c.f.text.includes(p.text));
   const n=Math.min(...p.sourceRanges.map(r=>r[0])),line='[ARCHIVED EXCERPT · '+v.title+' · '+p.refs+' · exact cited historical profile excerpt; newer confirmed facts prevail, not current state or disclosure; original restrictions remain; omitted details unknown]\n'+p.heading+'\n'+p.text+'\n[/ARCHIVED EXCERPT]';
   const id='archive-card:volume:'+v.id+':fragment:profile:'+p.offset;
   candidates.push({id,index:n-1,archiveCard:true,archiveFragment:true,entityProfile:true,owner,parentCard:parent?.id,archiveGroup:'volume:'+v.id,sourceRanges:p.sourceRanges,line,f:{kind:'archive',category:'event',text:p.heading+'\n'+p.text,hidden:true,knows:[]}});
  }
 }
 // The actual clause must name its owner. A vocative preceding a clause
 // about somebody else's camera cannot make it a match for the vocative.
 const clauses=primary.split(/[,;.!?\n]+/u).map(x=>x.trim()).filter(Boolean);
 const ranked=rankArchiveFragments(candidates,{...context,measure}).filter(c=>{
  if(participants.size===1)return participants.has(c.owner);
  return clauses.some(clause=>{
   const owners=matchedSearchNames(clause,names);
   if(owners.size!==1||!owners.has(c.owner))return false;
   const topics=fragmentWords(clause),forms=new Set(topics.flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
   for(const a of context.linguistic?.anchors??[])if(topics.includes(a.word))for(const v of a.variants??[])if(v.weight>=.65&&/^\p{L}+$/u.test(v.term))for(const f of lexicalForms(v.term))forms.add(f);
   return c.fragmentAnchors.some(k=>forms.has(k));
  });
 });
 ranked.sort((a,b)=>b.fragmentScore-a.fragmentScore||b.fragmentTopics-a.fragmentTopics||b.index-a.index||a.id.localeCompare(b.id));
 return ranked.find(c=>!cards.some(other=>other.archiveFragment&&other.fragmentAnchors?.some(k=>c.fragmentAnchors.includes(k))&&matchedSearchNames(other.f.text,names).has(c.owner)))??null;
}
// The dictionary is useful before the first epoch as soon as the real
// archive can supply a source-cited fragment, including ordinary or
// calendar-labeled chronology. Keep the existing numbered fast path;
// unnumbered volumes require the very same source/section/partition gates
// as excerpt retrieval. This is only an on-demand preflight, not indexing.
export function hasSearchableArchiveEpisodes(volumes){
 if(hasNumberedEpisodes(volumes))return true;
 return volumes?.some(v=>{
  const text=v?.text,start=v?.from-1,end=v?.to;
  if(typeof text!=='string'||!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||end<=start||!/^#{1,6}[ \t\u2800]+(?:entities|narrative chronicle|chronicle)[ \t\u2800]*$/imu.test(text))return false;
  const partition=epochProtection(text);if(!partition)return false;
  return citedEntityProfiles(text,partition,start,end).length>0||numberedHistoricalEvents(text,partition,start,end,{all:true,citedBullets:true}).some(event=>citedFragments(event,partition,start,end).length>0||citedFragments(event,partition,start,end,{plan:true}).length>0);
 })??false;
}

// Independently observed participants + a distinctive actual topic. Profile
// and archive-derived focus hints do not manufacture a topic. Use the compact
// bilingual vocabulary or context-bound local dictionary, not a paid model.
function rankArchiveFragments(fragments,{primary='',sceneText='',entities=[],linguistic=null,measure=tokenCost}={}){
 if(!primary.trim()||!sceneText.trim()||!fragments.length)return [];
 const index=nominaSearchNames(entities),participants=matchedSearchNames(primary+'\n'+sceneText.slice(0,1800),index);
 if(!participants.size)return [];
 const forms=w=>new Set(lexicalForms(w)),names=new Set([...index.values()].flatMap(xs=>xs.flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const topical=w=>!lexicalForms(w).some(x=>names.has(x));
 const cues=fragmentWords(primary).filter(topical);
 if(!cues.length)return [];
 const preparedText=primary.normalize('NFKC').replace(/[\s\u2800]+/gu,' ').toLowerCase();
 const anchors=new Map();for(const a of linguistic?.anchors??[]){
  if(!cues.includes(a.word)||!preparedText.includes(String(a.context??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').toLowerCase())||!a.context)continue;
  anchors.set(a.word,(a.variants??[]).filter(v=>v.weight>=.65&&/^\p{L}+$/u.test(v.term)).map(v=>v.term));
 }
 const docs=fragments.map(c=>({c,words:new Set(fragmentWords(c.f.text).flatMap(lexicalForms))}));
 const frequency=new Map();for(const d of docs)for(const w of d.words)frequency.set(w,(frequency.get(w)??0)+1);
 const promising=[];
 for(const d of docs){
  const matched=[],used=new Set();
  for(const w of cues){
   const options=[...new Set([...forms(w),...localTerms(w).flatMap(lexicalForms),...(anchors.get(w)??[]).flatMap(lexicalForms)])];
   const hits=options.filter(x=>d.words.has(x)&&!names.has(x)&&!used.has(x)).sort((a,b)=>(frequency.get(a)??0)-(frequency.get(b)??0)||b.length-a.length);
   if(!hits.length)continue;
   const key=hits[0];used.add(key);matched.push({word:w,key,frequency:frequency.get(key)??0});
  }
  // A single rare, concrete topic may suffice with an on-scene participant;
  // translated morphological matches are still bound to the actual cue.
  const rare=matched.some(m=>m.key.length>=5&&!weakFragmentAnchors.has(m.key)&&!fragmentMaterialDescriptors.has(m.key)&&m.frequency<=Math.max(2,Math.ceil(docs.length*.06)));
  if(matched.length<2&&!rare)continue;
  // A distilled bullet can bundle many independent scenes in one cited
  // sentence. A single rare shared word is insufficient for that composite.
  // Keep the intact source available, but do not promote it as a tiny recall.
  if((d.c.leadingArchiveFragment||d.c.plainArchiveFragment&&/[;；]/u.test(d.c.f.text))&&matched.length<2)continue;
  const shared=[...matchedSearchNames(d.c.f.text,index)].filter(x=>participants.has(x)).length;if(!shared)continue;
  if(measure(d.c.line)>420)continue;
  const score=Math.min(12,9+matched.length+Math.min(2,shared)*.5+(rare?0.5:0));
  promising.push({...d.c,fragmentScore:score,fragmentTopics:matched.length,fragmentAnchors:matched.map(m=>m.key)});
 }
 return promising.sort((a,b)=>b.fragmentScore-a.fragmentScore||b.fragmentTopics-a.fragmentTopics||b.index-a.index||a.id.localeCompare(b.id)).slice(0,6);
}
// An explicit topic heading can connect independent, precisely cited episodes.
// It is a search index only: the heading and its other claims are not sent.
function planTopicIndex(text,partition,start,end){
 const out=[];let allowed=false,fenced=false;
 for(const m of text.matchAll(/[^\r\n]+/g)){
  const line=m[0];if(/^\s*(?:\x60{3,}|~{3,})/u.test(line)){fenced=!fenced;continue}if(fenced)continue;
  const h=/^#{1,6}\s+(.+)$/.exec(line);
  if(h){allowed=/^Unresolved Threads$/iu.test(h[1].trim());continue}
  if(!allowed||intersectsProtected([m.index,m.index+line.length],partition.pins)||secretMarker.test(line))continue;
  const title=/^[-*][ \t\u2800]+\*\*([^*]{4,120})\*\*\s*:/u.exec(line)?.[1];
  if(!title||retainedEvent.test(title))continue;
  const refs=[...line.matchAll(/\[(m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*)\]/giu)].flatMap(r=>r[1].split(',').map(x=>/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(x.trim()))).filter(Boolean).map(x=>[Number(x[1]),Number(x[2]??x[1])]);
  if(!refs.length||refs.some(([a,b])=>a<start+1||b>end||b<a||b-a>8))continue;
  out.push({title,refs});
 }
 return out;
}
function rankPlanFragments(plans,topics,{primary='',query='',sceneText='',entities=[],linguistic=null,measure=tokenCost}={}){
 if(!primary.trim()||!sceneText.trim()||!plans.length)return [];
 const index=nominaSearchNames(entities),observed=sceneText.slice(0,9000);
 const participants=matchedSearchNames(primary+'\n'+observed,index);
 if(participants.size<2)return [];
 const names=new Set([...index.values()].flatMap(xs=>xs.flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const isTopic=w=>!lexicalForms(w).some(x=>names.has(x))&&!weakFragmentAnchors.has(w);
 const keys=t=>new Set(fragmentWords(t).filter(isTopic).flatMap(lexicalForms));
 const terms=t=>fragmentWords(t).filter(isTopic);
 const options=w=>[...new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)])];
 const match=(text,against)=>terms(text).filter(w=>options(w).some(x=>against.has(x)));
 const overlap=(a,b)=>a.some(([x,y])=>b.some(([u,v])=>x<=v&&u<=y));
 const sceneKeys=keys(observed),queryKeys=keys(query||primary);
 // Do not treat a speaker name, a color or just the same location as an event.
 const topicHits=topics.filter(t=>match(t.title,sceneKeys).length>=2&&match(t.title,queryKeys).length>=2);
 const direct=new Map(rankArchiveFragments(plans,{primary,sceneText:observed,entities,linguistic,measure}).filter(p=>p.fragmentTopics>=2).map(p=>[p.id,p]));
 const candidates=[];
 for(const p of plans){
  const d=direct.get(p.id),linked=topicHits.filter(t=>overlap(t.refs,p.sourceRanges));
  if(!d&&!linked.length)continue;
  const planKeys=keys(p.f.text),related=linked.filter(t=>match(t.title,planKeys).length>0);
  if(!d&&!related.length)continue;
  if([...matchedSearchNames(p.f.text,index)].filter(id=>participants.has(id)).length<2||measure(p.line)>250)continue;
  // Source overlap is a cue, not proof of a new obligation or who knows it.
  const anchors=d?.fragmentAnchors??[...new Set(related.flatMap(t=>match(t.title,planKeys).flatMap(options).filter(x=>planKeys.has(x))))];
  candidates.push({...p,fragmentScore:12,fragmentTopics:d?.fragmentTopics??Math.max(...related.map(t=>match(t.title,sceneKeys).length)),fragmentAnchors:anchors,fragmentCue:'plan'});
 }
 // A single compact earlier arrangement per request leaves room for other
 // memories. Prefer exact original member over the compressed paraphrase.
 return candidates.sort((a,b)=>b.fragmentTopics-a.fragmentTopics||Number(b.id.includes(':member:'))-Number(a.id.includes(':member:'))||b.index-a.index||measure(a.line)-measure(b.line)||a.id.localeCompare(b.id)).slice(0,1);
}
// Prefer an exact, compact sentence from the selected cited source when
// independent lexical anchors cluster around the matched historical topic.
// The summary remains in storage and is the fallback if the source cannot
// be isolated or would cost more. This is narrator-only context, not proof
// of ownership, character awareness, disclosure or a new audited fact.
const sourceInner=/\b(?:thought|wondered|suspected|imagined|dreamed|remembered|realized|felt|hoped)\b|подумал|вспомнил|решил|показалос|казалос|мечтал|заподозрил|втайне|про себя/iu;
const sourceParallel=/[\[({<]\s*(?:MEANWHILE|FLASHBACK|DREAM|INTERLUDE|MEMORY|POV CHANGE|ALTERNATE|SPECULATION|FORESHADOWING|HIDDEN|PRIVATE|TIMESKIP|DATE CHANGE|TIME OF DAY CHANGE|RUMOR|SIDE SCENE)(?=[\s:·\]})>])/iu;
const sourceSentence=new Intl.Segmenter('und',{granularity:'sentence'});
const sourceForms=w=>new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]);
function strengthenArchiveFragment(card,{rows=[],accepted=[],entities=[],sceneText='',primary='',measure=tokenCost,current=null}={}){
 if(card.leadingArchiveFragment||!Array.isArray(rows)||!rows.length||!card.fragmentAnchors?.length)return card;
 const index=nominaSearchNames(entities),actors=matchedSearchNames(card.f.text,index),participants=matchedSearchNames(primary+'\n'+sceneText.slice(0,1800),index);
 const names=new Set([...index.values()].flatMap(xs=>xs.flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const topical=w=>w.length>=4&&!fragmentGeneric.has(w)&&!lexicalForms(w).some(x=>names.has(x));
 const words=lexicalTerms(card.f.text.replace(/\[m\d+[^\]]*\]/giu,''));
 const matched=new Set(card.fragmentAnchors),windows=[];
 for(let i=0;i<words.length;i++){
  if(!lexicalForms(words[i]).some(w=>matched.has(w)))continue;
  const keys=[...new Set(words.slice(Math.max(0,i-4),i+5).filter(topical))];
  if(keys.length>=2)windows.push(keys.map(w=>({w,forms:sourceForms(w)})));
  if(windows.length>=8)break;
 }
 if(!windows.length)return card;
 const candidates=[],seen=new Set(),baseCost=measure(card.line);
 scanSources: for(const [first,last] of card.sourceRanges){
  for(let n=first;n<=last;n++){
   if(seen.size>=12)break scanSources;
   if(seen.has(n)||current&&current[n-1]!==true)continue;seen.add(n);
   const owner=accepted.find(x=>n>x.start&&n<=x.end),row=rows[n-1],ref=owner?.v?.source?.[n-1-owner.start];
   if(!owner||!ref||!equal(ref,row?._memoryRef)||!eligibleEvidenceRow(row)||row.is_user||row.is_hidden||row.extra?.type==='narrator')continue;
   // Only explicit original narrative, never prose reconstructed from recap,
   // dialogue annotations or an offscreen/alternate sequence.
   if(typeof row.mes!=='string'||!/<ru(?:\s[^>]*)?>[\s\S]*?<\/ru\s*>/iu.test(row.mes))continue;
   const prose=primaryProse(row);
   if(!prose||prose.length>24000||sourceParallel.test(prose))continue;
   const normalized=prose.replaceAll('\u2800',' '),segments=[...sourceSentence.segment(normalized)];
   for(let i=0;i<segments.length;i++){
    const from=segments[i].index;
    for(const count of [1,2]){
     const next=segments[i+count-1];if(!next)continue;
     const raw=prose.slice(from,next.index+next.segment.length).replace(/^[\s\u2800]+|[\s\u2800]+$/gu,'');
     const text=raw.replaceAll('\u2800',' ');
     if(raw.length<40||raw.length>380||!/^\p{Lu}/u.test(raw)||!/[.!?]$/u.test(raw)||/[<>{}\[\]*~"«»“”]/u.test(raw)||/\n\s*\n/u.test(raw)||secretMarker.test(text)||retainedEvent.test(text)||fragmentFuture.test(text)||sourceInner.test(text))continue;
     const shared=[...matchedSearchNames(text,index)].filter(a=>actors.has(a)&&participants.has(a));if(!shared.length)continue;
     // The first sentence of a pair must itself name the participant; do not
     // join an unrelated preceding event simply to gain extra keyword hits.
     if(count===2&&(!shared.some(a=>matchedSearchNames(segments[i].segment,index).has(a))||matchedSearchNames(next.segment,index).size||!/(?<!\p{L})(?:он|она|его|ее|её|их|he|she|his|her|they|their)(?!\p{L})/iu.test(next.segment)))continue;
     const source=lexicalTerms(text),sourceTokens=source.map(w=>new Set(lexicalForms(w)));let score=0;
     for(const anchors of windows){
      for(let pos=0;pos<sourceTokens.length;pos++){
       const local=sourceTokens.slice(pos,pos+6),used=new Set();let hits=0;
       for(const a of anchors){
        const at=local.findIndex((forms,j)=>!used.has(j)&&[...a.forms].some(w=>forms.has(w)));
        if(at>=0){used.add(at);hits++;}
       }
       if(hits>=2)score=Math.max(score,hits);
      }
     }
     if(score<2)continue;
     const line='[ARCHIVED EXCERPT · '+card.fragmentTitle+' · m'+n+' · exact selected original prose · historical narrator context, not current state or disclosure]\n'+card.fragmentHeading+'\n'+raw+'\n[/ARCHIVED EXCERPT]';
     const cost=measure(line);if(cost>baseCost)continue;
     candidates.push({line,raw,n,score,cost});
    }
   }
  }
 }
 const best=candidates.sort((a,b)=>b.score-a.score||a.cost-b.cost||b.n-a.n)[0];
 return best?{...card,line:best.line,originalExcerpt:true,originalMessage:best.n}:card;
}
// A named actor alone or an unrelated new topic is not permission to
// restart an NPC's previous subject. Accept either an unambiguous short
// conversational continuation, or a concrete shared cue in the NPC clause
// being searched. This is retrieval focus only, never an awareness proof.
function archiveNpcFollowup({primary='',npcCue='',entities=[]}={}){
 if(!primary.trim()||!npcCue.trim())return '';
 const clean=s=>String(s).normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\s\u2800]+/gu,' ').replace(/[«»“”"?!.,…:;—–]/gu,' ').replace(/ +/g,' ').trim();
 const index=nominaSearchNames(entities),names=new Set([...index.values()].flatMap(xs=>xs.flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 let reply=clean(primary);
 // A brief dialogue attribution is not a competing topic. Strip it only
 // when its speaker is a registered, unambiguous scene name.
 const attribution=/^(.*?) (?:сказал[аи]?|спросил[аи]?|ответил[аи]?|попросил[аи]?|said|asked|replied) (.+)$/u.exec(reply);
 if(attribution&&lexicalTerms(attribution[2]).length&&lexicalTerms(attribution[2]).every(w=>lexicalForms(w).some(x=>names.has(x))))reply=attribution[1];
 // Explicit discourse continuations contain no independent topic.
 if(reply.length<=110&&/^(?:(?:о|ах|ну|да|нет|oh|well|yes|no) )?(?:правда|серьезно|интересно|понимаю|согласна|согласен|конечно|неужели|и что|а что дальше|что дальше|а потом|и потом|расскажи(?:те)? еще|расскажи(?:те)? подробнее|что ты имеешь в виду|что вы имеете в виду|а ты как думаешь|как ты думаешь|really|seriously|interesting|i see|i agree|of course|and then|what happened next|tell me more|what do you mean|what do you think)(?: (?:правда|интересно|расскажи(?:те)? подробнее|расскажи(?:те)? еще|tell me more))?(?: пожалуйста| please)?$/u.test(reply))return npcCue;
 const topical=w=>!lexicalForms(w).some(x=>names.has(x));
 const cues=fragmentWords(primary).filter(topical);
 if(!cues.length)return '';
 const cueForms=cues.map(w=>new Set([...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
 // Search only the latest connected clause, not the entire NPC turn.
 const clauses=npcCue.split(/[\n!?;]+|\.(?=\s|$)/u).map(x=>x.trim()).filter(Boolean).reverse();
 for(const clause of clauses){
  const ws=fragmentWords(clause).filter(topical),forms=new Set(ws.flatMap(lexicalForms));
  const hits=cueForms.filter(group=>[...group].some(w=>forms.has(w)));
  if(hits.length>=2||hits.some(group=>[...group].some(w=>w.length>=6&&forms.has(w))))return clause;
 }
 return '';
}
// Pressure hand: exact source-bound historical cards, not new summaries.
// A whole restricted section or original pin is indivisible; unknown layouts
// remain whole. Neither storage, source permissions nor coverage is changed.
export function archiveHandProjection(s,accepted,groups,measure=tokenCost,fragmentContext={}){
 const cfg=stableConfig(s.stableConfig),cards=[],blocks=[],seen=new Set(),fragments=[],memberSources=[],plans=[],planTopics=[],sourceParents=new Map(),profilePartitions=new Map();
 const diag={enabled:cfg.enabled,stable:0,full:0,protectedFull:0,recall:[],recallBudget:cfg.recallBudget,maxRecall:cfg.maxRecall,epochs:0,epochSavings:0,epochVolumes:0,epochProtectedPassages:0,living:{enabled:true,pressureHand:true,hotEpochs:0,coldEpochs:0,saved:0}};
 const parts=(text)=>{
  const headings=[...text.matchAll(/^(#{1,6})[ \t\u2800]+([^\r\n]+)(?:\r?$)/gm)];
  if(!headings.length||/^\s*(?:\x60{3,}|~{3,})/m.test(text))return [{offset:0,text}];
  const depth=Math.min(...headings.map(h=>h[1].length)),top=headings.filter(h=>h[1].length===depth);
  const knownSection=title=>/^(?:entities|narrative chronicle|chronicle|hidden knowledge|unresolved threads)$/iu.test(title)||(()=>{const labels=title.split(/\s*(?:,|&|\band\b)\s*/iu).filter(Boolean);return labels.length>0&&labels.every(t=>/^(?:relationships?|preferences?|world rules?)$/iu.test(t))})();
  if(top.some(h=>!knownSection(h[2].trim())))return [{offset:0,text}];
  const out=[];
  if(text.slice(0,top[0].index).trim())return [{offset:0,text}];
  for(const [i,h] of top.entries()){
   const end=top[i+1]?.index??text.length;
   const section=text.slice(h.index,end);
   // Dated chronology can move as a whole dated subsection, never as a
   // loose continuation of a paragraph or a fragment of a secret.
   const sub=headings.filter(x=>x.index>h.index&&x.index<end);
   if(/^(?:narrative chronicle|chronicle)$/iu.test(h[2].trim())&&sub.length>1&&sub.every(x=>datedHeading.test(x[2]))&&!text.slice(h.index+h[0].length,sub[0].index).trim()){
    for(const [j,x] of sub.entries())out.push({offset:x.index,text:h[0]+'\n'+text.slice(x.index,sub[j+1]?.index??end)});
   }else out.push({offset:h.index,text:section});
  }
  return out;
 };
 const add=(id,title,range,index,text,restricted=false,extra={})=>{
  if(!text.trim())return;
  const line='[ARCHIVED CARD · '+title+' · '+range+' · exact historical narrator context; not current state or disclosure; preserve original knowledge restrictions; omitted details unknown]\n'+text+'\n[/ARCHIVED CARD]';
  const card={id:'archive-card:'+id,index,archiveCard:true,line,f:{kind:'archive',category:'event',text,hidden:restricted,knows:[]},...extra};
  cards.push(card);return card;
 };
 // Existing whole cards remain available. Independently referenced excerpts
 // are alternatives, and cannot alter the protected source partition.
 const collectFragments=(prefix,title,start,end,text,partition,parentFor,target)=>{
  if(fragmentContext.planAllowed!==false&&fragmentContext.primary?.trim()&&fragmentContext.sceneText?.trim())planTopics.push(...planTopicIndex(text,partition,start,end));
  for(const event of fragmentContext.primary?.trim()&&fragmentContext.sceneText?.trim()?numberedHistoricalEvents(text,partition,start,end,{all:true,citedBullets:true}):[]){
   for(const p of citedFragments(event,partition,start,end)){
    const parent=parentFor(event,p);if(!parent)continue;
    const n=Math.min(...p.sourceRanges.map(r=>r[0])),last=Math.max(...p.sourceRanges.map(r=>r[1]));
    const body=p.heading+'\n'+p.text,id='archive-card:'+prefix+':fragment:'+p.offset[0];
    const line='[ARCHIVED EXCERPT · '+title+' · m'+n+'–m'+last+' · exact historical narrator context, not current state or disclosure; original restrictions remain; omitted details unknown]\n'+body+'\n[/ARCHIVED EXCERPT]';
    target.push({id,index:n-1,archiveCard:true,archiveFragment:true,parentCard:parent.id,fragmentOf:'archive-card:'+prefix+':episode:'+p.eventOffset,archiveGroup:prefix,sourceRanges:p.sourceRanges,fragmentHeading:p.heading,fragmentTitle:title,...(event.plain||event.calendar?{plainArchiveFragment:true}:{}),...(p.leading?{leadingArchiveFragment:true}:{}),line,f:{kind:'archive',category:'event',text:p.text,hidden:true,knows:[]}});
   }
   for(const p of fragmentContext.planAllowed===false?[]:citedFragments(event,partition,start,end,{plan:true})){
    const parent=parentFor(event,p);if(!parent)continue;
    const n=Math.min(...p.sourceRanges.map(r=>r[0])),last=Math.max(...p.sourceRanges.map(r=>r[1]));
    const line='[ARCHIVED PLAN · '+title+' · m'+n+'–m'+last+' · '+(p.arrangement==='negative'?'earlier decision not to proceed, not a completed cancellation':'earlier arrangement')+', not current state or disclosure; original knowledge restrictions remain; execution, cancellation or change require later evidence; newer confirmed facts prevail]\n'+p.text+'\n[/ARCHIVED PLAN]';
    plans.push({id:'archive-card:'+prefix+':plan:'+p.offset[0],index:n-1,archiveCard:true,archiveFragment:true,archivePlan:true,parentCard:parent.id,fragmentOf:'archive-card:'+prefix+':episode:'+p.eventOffset,archiveGroup:prefix,sourceRanges:p.sourceRanges,line,f:{kind:'archive',category:'event',text:p.text,hidden:true,knows:[]}});
   }
  }
 };
 const sections=(prefix,title,start,end,text)=>{
  const parents=parts(text).map(part=>add(prefix+':'+part.offset,title,'m'+(start+1)+'–m'+end,start,part.text,true)).filter(Boolean);
  if(parents.length===1&&parents[0].f.text===text&&!/^#{1,6}[ \t\u2800]+(?:narrative chronicle|chronicle)[ \t\u2800]*$/imu.test(text))return parents;
  const partition=epochProtection(text);profilePartitions.set(text,partition);if(!partition)return parents;
  collectFragments(prefix,title,start,end,text,partition,event=>parents.find(c=>c.f.text.includes(event.text)),fragments);
  for(const p of numberedHistoricalEvents(text,partition,start,end)){
   const parent=parents.find(c=>c.f.text.includes(p.text));if(!parent)continue;
   // A distillation may append an editorial pointer to separately retained
   // protected passages. Those references do not belong to this event.
   // Keep the original event/parent text intact on disk.
   const eventText=p.text.replace(/[ \t\u2800]+\*\(Protected passages from [^\r\n]*? are retained separately\.\)\*\s*$/iu,'');
   const refs=[...eventText.matchAll(/\[(m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*)\]/giu)].flatMap(m=>m[1].split(',').map(v=>/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(v.trim()))).filter(Boolean).map(m=>[Number(m[1]),Number(m[2]??m[1])]);
   if(!refs.length)continue;
   add(prefix+':episode:'+p.offset[0],title,'m'+Math.min(...refs.map(r=>r[0]))+'–m'+Math.max(...refs.map(r=>r[1])),Math.min(...refs.map(r=>r[0]))-1,[p.date,eventText].filter(Boolean).join('\n'),true,{episodeCard:true,parentCard:parent.id,archiveGroup:prefix,sourceRanges:refs});
  }
  return parents;
 };
 const acceptedById=new Map(accepted.map(a=>[a.v.id,a]));
 for(const {v,start,end} of accepted){
  const g=groups.get(v.id);
  if(g){
   diag.epochVolumes++;
   if(seen.has(g.id))continue;seen.add(g.id);
   const p=epochSnapshot(s,g.id),e=p.epoch;
   diag.epochs++;diag.epochSavings+=g.saved;diag.epochProtectedPassages+=g.protectedCount;
   const parents=sections('epoch:'+g.id,e.title,start,g.to,e.distillation.text);
   const narrativeParents=parents.filter(c=>/^#{1,6}[ \t\u2800]+(?:narrative chronicle|chronicle)\s*$/imu.test(c.f.text));
   const epochParent=narrativeParents.length===1?narrativeParents[0]:parents.length===1?parents[0]:null;
   // Compression is a presentation, not a deletion of historical detail.
   // A source-validated member remains searchable as a small excerpt only;
   // do not reintroduce its full volume or double the epoch parent.
   // A dated synthesis can have several chronology cards. The member
   // remains independently searchable even when no unique summary card
   // represents its source. Use exact citations only for deduplication
   // against a parent; never assign an omitted event to a guessed date.
   const datedParents=!epochParent&&narrativeParents.length>1?narrativeParents.map(card=>({card,ranges:[...card.f.text.matchAll(/\[(m\d+(?:[–-]m?\d+)?(?:,\s*m\d+(?:[–-]m?\d+)?)*)\]/giu)].flatMap(m=>m[1].split(',').map(r=>/^m(\d+)(?:[–-]m?(\d+))?$/iu.exec(r.trim())).filter(Boolean).map(r=>[Number(r[1]),Number(r[2]??r[1])]).filter(([a,b])=>a>=start+1&&a<=b&&b<=g.to))})):null;
   if(epochParent||datedParents)for(const volume of p.volumes){
    const member=acceptedById.get(volume.id);
    if(member){memberSources.push({volume,member,parent:epochParent,datedParents});if(epochParent)sourceParents.set(volume.id,epochParent);}
   }
   for(const [i,volume] of p.volumes.entries())for(const pin of p.partitions[i].pins)add('pin:'+volume.id+':'+pin.start,volume.title,'m'+volume.from+'–m'+volume.to,volume.from-1,pin.text,true);
   continue;
  }
  const c=cfg.enabled?activeCapsule(s,v,measure):null;
  if(c){diag.stable++;sourceParents.set(v.id,add('capsule:'+v.id,v.title,'m'+(start+1)+'–m'+end,start,stableText(v,c),true));}
  else{diag.full++;if(secretMarker.test(v.text))diag.protectedFull++;const parents=sections('volume:'+v.id,v.title,start,end,v.text);const narrative=parents.filter(c=>/^#{1,6}[ \t\u2800]+(?:narrative chronicle|chronicle)\s*$/imu.test(c.f.text));if(narrative.length===1||parents.length===1)sourceParents.set(v.id,narrative[0]??parents[0]);}
 }
 let originalMembers=null;
 const memberFragments=()=>{
  if(originalMembers)return originalMembers;
  originalMembers=[];
  for(const {volume,member,parent,datedParents} of memberSources){
   const partition=epochProtection(volume.text);profilePartitions.set(volume.text,partition);if(!partition)continue;
   collectFragments('member:'+volume.id,volume.title,member.start,member.end,volume.text,partition,(_event,p)=>{
    if(parent)return parent;
    const matches=datedParents?.filter(({ranges})=>p.sourceRanges.every(([a,b])=>ranges.some(([x,y])=>x<=a&&b<=y)))??[];
    return matches.length===1?matches[0].card:{}; // no parent is safer than an invented association
   },originalMembers);
  }
  return originalMembers;
 };
 const rankFragments=context=>{
  const first=rankArchiveFragments(fragments,context),members=rankArchiveFragments(memberFragments(),context);
  // The distilled summary may match only a broad topic while a member has
  // the exact old detail. Rank both, but avoid paraphrases of the same source
  // and topic; carry at most the existing six independent excerpts.
  const isMember=c=>c.id.startsWith('archive-card:member:');
  const combined=[...first,...members].sort((a,b)=>b.fragmentScore-a.fragmentScore||b.fragmentTopics-a.fragmentTopics||Number(isMember(b))-Number(isMember(a))||b.index-a.index||a.id.localeCompare(b.id));
  const chosen=[];
  for(const c of combined){
   if(chosen.some(other=>isMember(other)!==isMember(c)&&c.sourceRanges.some(([a,b])=>other.sourceRanges.some(([x,y])=>a<=y&&x<=b))&&c.fragmentAnchors.some(k=>other.fragmentAnchors.includes(k))))continue;
   chosen.push(c);if(chosen.length>=6)break;
  }
  return chosen;
 };
 const primaryFragments=rankFragments({...fragmentContext,measure});
 cards.push(...primaryFragments.map(c=>strengthenArchiveFragment(c,{...fragmentContext,accepted,measure})));
 const secondary=archiveNpcFollowup(fragmentContext);
 if(secondary&&(!primaryFragments.length||fragmentContext.independentOriginal===true)){
  const relevant=rankFragments({...fragmentContext,primary:secondary,measure}).filter(c=>!cards.some(other=>other.id===c.id));
  cards.push(...relevant.map(c=>({...strengthenArchiveFragment(c,{...fragmentContext,primary:secondary,accepted,measure}),fragmentCue:'npc'})));
 }
 // Primary matching ensures original members are indexed before the plan lane.
 // Do not duplicate an already selected passage of the same source.
 const plan=rankPlanFragments(plans,planTopics,{...fragmentContext,measure}).find(p=>!cards.some(c=>c.archiveFragment&&c.sourceRanges.some(([a,b])=>p.sourceRanges.some(([x,y])=>a<=y&&x<=b))));
 if(plan)cards.push(plan);
 const profile=entityProfileCard(accepted,cards,{...fragmentContext,measure},profilePartitions);if(profile)cards.push(profile);
 if(fragmentContext.independentOriginal===true){
  const deliveredIds=new Set(cards.filter(c=>c.archiveFragment).map(c=>c.id));
  const wardrobe=deliveredIds.size?archiveWardrobeContinuity([...fragments,...memberFragments()].filter(c=>deliveredIds.has(c.id)),{...fragmentContext,measure}):null;
  if(wardrobe){const at=cards.findIndex(c=>c.id===wardrobe.card.id&&c.archiveFragment);if(at>=0)cards[at]=annotateWardrobeContinuity(cards[at],wardrobe,measure);}
 }
 if(fragmentContext.independentOriginal===true){
  const search=(primary)=>originalArchiveRecall(s,accepted,{...fragmentContext,primary,measure,parents:sourceParents,existing:cards.filter(c=>c.archiveFragment)});
  const first=search(fragmentContext.primary??'');cards.push(...first.cards);
  diag.originalSearch={primary:first.diag};
  if(secondary&&secondary!==fragmentContext.primary){
   const npc=search(secondary);cards.push(...npc.cards.map(c=>({...c,fragmentCue:'npc'})));
   diag.originalSearch.npc=npc.diag;
  }
  const dense=originalSemanticCards(s,accepted,{...fragmentContext,measure,parents:sourceParents,existing:cards.filter(c=>c.archiveFragment)});
  cards.push(...dense.cards);diag.originalSearch.dense=dense.diag;
 }
 if(accepted.length)blocks.push({role:'system',source:'memory:archive-hand',firstSourceId:accepted[0].v.source[0].id,content:'[ARCHIVE INDEX · '+accepted.length+' source-validated historical volumes; only scene-ranked cards appear below. Omitted events, secrets, permissions and state transitions remain archived; absence is not negation or disclosure. Never invent missing contents or assume a character knows an archived fact.]'});
 return {blocks,optional:[],cards,diag};
}

export function archiveProjection(s,accepted,query,entities,linguistic=null,rows=[],measure=tokenCost,astral=null,options={}){
 const cfg=stableConfig(s.stableConfig),blocks=[],optional=[],byId=new Map(),epochById=new Map(),epochProtected=new Map(),groups=activeEpochs(s,accepted,measure),diag={enabled:cfg.enabled,stable:0,full:0,protectedFull:0,recall:[],recallBudget:cfg.recallBudget,maxRecall:cfg.maxRecall};
 diag.epochs=0;diag.epochSavings=0;diag.epochVolumes=0;diag.epochProtectedPassages=0;
 if(cfg.living&&options.deckPressure===true)return archiveHandProjection(s,accepted,groups,measure,{primary:options.primary,query,sceneText:options.sceneText,npcCue:options.npcCue,planAllowed:options.planAllowed,playerName:options.playerName,entities,linguistic,rows,current:options.sourceCurrent,segments:options.sourceSegments,independentOriginal:options.independentOriginal===true});
 const applied=[...new Map([...groups.values()].map(g=>[g.id,g])).values()].sort((a,b)=>a.from-b.from);
 const canCool=cfg.living&&cfg.recallBudget>0&&cfg.maxRecall>0&&!!query.trim();
 const pressured=options.balance===true&&Number.isFinite(options.archiveTarget);
 const cold=new Set(canCool?applied.slice(0,-1).map(g=>g.id):[]);
 // A second composer pass has measured actual protected-layer pressure.
 if(canCool&&pressured&&applied.length)cold.add(applied.at(-1).id);
 diag.living={enabled:cfg.living,hotEpochs:applied.length,coldEpochs:0,saved:0,warmTokens:0,coldRecall:0};
 const coldVolumes=new Set(),volumeRecall=[],epochRecall=[];
 diag.living.structuredEpochs=0;diag.living.deferredEpochEvents=0;diag.living.preservedEpochs=0;
 diag.living.pressureCooling=pressured;diag.living.epochSynthesisTokens=0;diag.living.epochProtectedTokens=0;

 for(const {v} of accepted){
  const group=groups.get(v.id);
  if(group){epochById.set(v.id,v);epochProtected.set(v.id,group.protected.get(v.id));diag.epochVolumes++;
   if(group.first===v.id){
    let content=group.content;
    const synthesis=s.epochs.find(x=>x.id===group.id)?.distillation?.text??'';
    diag.living.epochSynthesisTokens+=measure(synthesis);
    diag.living.epochProtectedTokens+=group.pins.length?measure(group.pins.join('\n\n')):0;
    if(cold.has(group.id)){
     const e=s.epochs.find(x=>x.id===group.id),d=e?.distillation?.text??'';
     const structured=/^\s*#{1,6}[ \t\u2800]+/m.test(d);
     const partition=structured?livingVolumeProjection({text:d},group.from-1,group.to):null;
     // Without a verified ordinary-event partition the entire synthesis
     // remains mandatory. A missing secret marker is not evidence of publicity.
     const retained=partition?'[RETAINED EPOCH SYNTHESIS · exact historical sections; omitted ordinary events remain retrievable]\n'+partition.body+'\n[/RETAINED EPOCH SYNTHESIS]\n':'';
     const compact='[COLD EPOCH · #'+group.from+'–'+group.to+' · historical archive exists; details are retrieved selectively, do not infer absent events or disclosure]\n'+CHRONOS_PROJECTION+'\n'+retained+group.pins.join('\n\n')+'\n[/COLD EPOCH]';
     const saving=partition?measure(content)-measure(compact):0;
     if(saving>0){
      content=compact;diag.living.coldEpochs++;diag.living.hotEpochs--;diag.living.saved+=saving;
      if(partition){diag.living.structuredEpochs++;diag.living.deferredEpochEvents+=partition.deferred.length;for(const event of partition.deferred)epochRecall.push({group,e,event,firstSourceId:v.source[0].id})}
      for(const [id,g] of groups)if(g.id===group.id)coldVolumes.add(id);
     }else diag.living.preservedEpochs++;
    }
    blocks.push({role:'system',source:'memory:epoch:'+group.id,content,firstSourceId:v.source[0].id});diag.epochs++;diag.epochSavings+=group.saved;diag.epochProtectedPassages+=group.protectedCount
   }continue}
  const c=cfg.enabled?activeCapsule(s,v,measure):null;
  const content=c?stableText(v,c):'[CHRONICLE · '+v.title+' · historical archive; any current-state wording refers to the dated end of this volume, not the live scene]\n'+v.text+'\n[/CHRONICLE]';
  if(c){diag.stable++;byId.set(v.id,v)}else{diag.full++;if(secretMarker.test(v.text))diag.protectedFull++}
  blocks.push({role:'system',source:'memory:'+v.id,content,firstSourceId:v.source[0].id});
 }
 // A living archive uses a soft share of the configured memory target.
 // The latest full volume stays warm unless a measured second pass needs room.
 // A cold volume retains all unclassified
 // and protected text, and every deferred event remains addressable by offset.
 if(cfg.living&&cfg.recallBudget>0&&cfg.maxRecall>0&&query.trim()){
  let archiveCost=blocks.reduce((n,b)=>n+measure(b.content),0);
  const target=Number.isFinite(options.archiveTarget)?Math.max(0,options.archiveTarget):Math.floor((s.budget??16000)*.45);
  diag.living.volumeTarget=target;diag.living.coldFullVolumes=0;diag.living.deferredEvents=0;
  const cooled=new Set(),blockBySource=new Map(blocks.map(b=>[b.source,b]));
  for(const a of (pressured?accepted:accepted.slice(0,-1))){
   if(archiveCost<=target)break;
   const v=a.v,b=blockBySource.get('memory:'+v.id);
   if(!b||byId.has(v.id)||groups.has(v.id))continue;
   const p=livingVolumeProjection(v,a.start,a.end);
   if(!p)continue;
   const compact='[COLD CHRONICLE · '+v.title+' · #'+(a.start+1)+'–'+a.end+' · exact partial historical archive; omitted details remain retrievable; never infer absence, current state or disclosure]\n'+p.body+'\n[/COLD CHRONICLE]';
   const saving=measure(b.content)-measure(compact);
   if(saving<=0)continue;
   b.content=compact;cooled.add(v.id);archiveCost-=saving;diag.living.saved+=saving;diag.living.coldFullVolumes++;diag.living.deferredEvents+=p.deferred.length;
   for(const event of p.deferred)volumeRecall.push({v,event});
  }
  // Second tier, under real archive pressure: only volumes consisting entirely
  // of recognized, cited ordinary chronology may be represented by a shared
  // range marker. Unclassified sections, protected text and the newest two
  // volumes remain intact. Every removed event is available for exact recall.
  diag.living.deepColdVolumes=0;diag.living.deepColdRanges=0;
  if(options.balance===true&&archiveCost>target){
   const deferredKeys=new Set(volumeRecall.map(x=>x.v.id+':'+x.event.offset[0]));
   const removed=new Set();let run=null;
   const marker=(from,to,count)=>'[DEEP CHRONICLE · #'+from+'–'+to+' · '+count+' archived volumes; ordinary historical events available by selective exact recall. Omission is not evidence of absence, current state or disclosure.]';
   for(const a of accepted.slice(0,-2)){
    if(archiveCost<=target)break;
    const v=a.v,b=blockBySource.get('memory:'+v.id);
    if(!b||!cooled.has(v.id)||secretMarker.test(v.text.replaceAll('\u2800',' '))){run=null;continue}
    const p=livingVolumeProjection(v,a.start,a.end,{includeBoundaries:true});
    if(!p||!/^\s*#{1,6}[ \t\u2800]+(?:narrative chronicle|chronicle)\s*$/iu.test(p.body)){run=null;continue}
    const joins=run&&run.end===a.start;
    const content=marker(joins?run.from:a.start+1,a.end,joins?run.count+1:1);
    const saving=measure(b.content)+(joins?measure(run.block.content):0)-measure(content);
    if(saving<=0){run=null;continue}
    if(joins){run.block.content=content;run.end=a.end;run.count++;removed.add(b)}
    else{b.content=content;run={block:b,from:a.start+1,end:a.end,count:1};diag.living.deepColdRanges++}
    archiveCost-=saving;diag.living.saved+=saving;diag.living.deepColdVolumes++;
    for(const event of p.deferred){
     const key=v.id+':'+event.offset[0];if(deferredKeys.has(key))continue;
     deferredKeys.add(key);volumeRecall.push({v,event});diag.living.deferredEvents++;
    }
   }
   if(removed.size){const kept=blocks.filter(b=>!removed.has(b));blocks.length=0;blocks.push(...kept)}
  }
  diag.living.volumeTokens=archiveCost;diag.living.volumeOverflow=Math.max(0,archiveCost-target);
 }
 const passages=new Map();
 if((cfg.enabled||epochById.size||volumeRecall.length)&&cfg.recallBudget&&cfg.maxRecall){
  diag.linguistic=linguistic?.status??{state:'not requested'};
  const directionalQuery=/^\s*[^\n:→]{1,100}\s*→\s*[^\n:→]{1,100}:/.test(query);
  const cues=cfg.living&&options.balance===true?(options.continuity??[]):[];
  const primary=cfg.living&&options.balance===true?options.primary??'':'';
  const rank=volumes=>foregroundArchiveRank(query,volumes,entities,linguistic,cues,primary);
  const navigate=(args)=>{
   const background=searchNavigator({...args,query});
   if(directionalQuery||!primary.trim()||primary.trim()===query.trim())return background;
   const direct=searchNavigator({...args,query:primary});
   if(!direct.hits.length)return background;
   const byId=new Map(background.hits.map(h=>[h.id,{...h,score:h.score*.25}]));
   for(const h of direct.hits)byId.set(h.id,{...h,score:Math.max(Math.min(80,24+h.score*2),byId.get(h.id)?.score??0)});
   return {...direct,hits:[...byId.values()].sort((a,b)=>b.score-a.score||a.from-b.from||a.id.localeCompare(b.id)).slice(0,24),scanned:background.scanned+direct.scanned,partial:background.partial||direct.partial};
  };
  const ranked=directionalQuery?[]:rank([...byId.values()]),events=byId.size?navigate({accepted:accepted.filter(a=>byId.has(a.v.id)),facts:verifiedNavigatorFacts(s.facts.filter(f=>f.kind==='genesis'?(s.evidenceConfig?.genesis??true):f.kind==='anima'?(s.evidenceConfig?.anima??true):false),rows),entities,query,linguistic,manual:false,limit:24,astral}):{hits:[],scanned:0,partial:false};
  const balanced=cfg.living&&options.balance===true;
  const pool=[];
  const offer=(block,record,cost)=>{if(balanced){if(cost<=cfg.recallBudget)pool.push({block,record,cost});else diag.recall.push({...record,cost,status:'recall-budget'});return}if(optional.length>=cfg.maxRecall||spent+cost>cfg.recallBudget){diag.recall.push({...record,cost,status:'recall-budget'});return}optional.push(block);spent+=cost;diag.recall.push({...record,cost,status:'candidate'});};
  const best=new Map();for(const h of events.hits)if(h.volume&&!best.has(h.volume))best.set(h.volume,h);
  const existing=new Set(ranked.map(x=>x.volume));
  for(const x of ranked){const h=best.get(x.volume);if(h){x.score=Math.round((x.score+Math.min(3,h.score*.25))*100)/100;x.event={kind:h.kind,from:h.from,to:h.to,score:h.score,reasons:h.reasons.slice(0,5)}}}
  for(const [volume,h] of best)if(!existing.has(volume)&&h.autoEligible&&h.score>=4)ranked.push({volume,score:Math.min(3,h.score*.25),direct:[],concept:[],entities:[],event:{kind:h.kind,from:h.from,to:h.to,score:h.score,reasons:h.reasons.slice(0,5)}});
  ranked.sort((a,b)=>b.score-a.score||a.volume.localeCompare(b.volume));
  diag.navigator={scanned:events.scanned,partial:events.partial,matches:events.hits.length};let spent=0;
  if(volumeRecall.length&&!directionalQuery){
   const map=new Map(volumeRecall.map(x=>[x.v.id+':'+x.event.offset[0],x]));
   const rankedEvents=rank([...map].map(([id,x])=>({id,title:'',text:x.event.text})));
   for(const hit of rankedEvents){
    const {v,event}=map.get(hit.volume);
    const content='[DEEP ARCHIVE · '+v.title+' · exact historical event; not a new event or knowledge disclosure]\n'+(event.date?event.date+'\n':'')+event.text+'\n[/DEEP ARCHIVE]',cost=measure(content);
    offer({role:'system',source:'memory:recall:'+v.id+':'+event.offset[0],firstSourceId:v.source[0].id,content},{volume:v.id,offset:event.offset,score:hit.score,continuity:hit.continuity??0,carryOnly:hit.carryOnly===true},cost);diag.living.coldRecall++;
   }
  }
  if(epochRecall.length&&!directionalQuery){
   const map=new Map(epochRecall.map(x=>['epoch:'+x.group.id+':'+x.event.offset[0],x]));
   const rankedEvents=rank([...map].map(([id,x])=>({id,title:'',text:x.event.text})));
   for(const hit of rankedEvents){
    const {group,e,event,firstSourceId}=map.get(hit.volume);
    if(e.distillation.text.slice(...event.offset)!==event.text)continue;
    const content='[DEEP ARCHIVE · '+e.title+' · exact reviewed epoch synthesis excerpt; historical, not a new event or disclosure]\n'+(event.date?event.date+'\n':'')+event.text+'\n[/DEEP ARCHIVE]',cost=measure(content);
    offer({role:'system',source:'memory:recall:epoch:'+group.id+':'+event.offset[0],firstSourceId,content},{volume:'epoch:'+group.id,epoch:group.id,offset:event.offset,score:hit.score,continuity:hit.continuity??0,carryOnly:hit.carryOnly===true},cost);
    diag.living.coldRecall++;
   }
  }
  const recallEpoch=(hits,priority=false,carryWeight=0)=>{for(const hit of hits.hits){
    if(hit.kind!=='passage'||!hit.autoEligible||!hit.offset)continue;
    const v=epochById.get(hit.volume);if(!v||v.text.slice(...hit.offset)!==hit.text||intersectsProtected(hit.offset,epochProtected.get(v.id)))continue;
    const content='[DEEP ARCHIVE · '+v.title+' · #'+hit.from+'–'+hit.to+' · historical excerpt; timeline/knowledge unclassified; do not infer disclosure]\n'+hit.text+'\n[/DEEP ARCHIVE]',cost=measure(content);
    const source='memory:recall:'+v.id+':'+hit.offset[0];
    if(balanced&&!carryWeight&&cfg.maxRecall>1&&cost<=cfg.recallBudget)passages.set(source,hit.text);
    offer({role:'system',source,firstSourceId:v.source[0].id,content},{volume:v.id,score:carryWeight?Math.min(4,hit.score*.45)*carryWeight:hit.score,offset:hit.offset,continuity:carryWeight?Math.min(4,hit.score*.45)*carryWeight:0,carryOnly:!!carryWeight},cost);if(priority)diag.living.coldRecall++;
  }};
  if(coldVolumes.size&&!directionalQuery&&query.trim()){
   const hits=navigate({accepted:accepted.filter(a=>coldVolumes.has(a.v.id)),entities,query,linguistic,manual:false,limit:24,astral});
   diag.coldRecall={scanned:hits.scanned,partial:hits.partial,matches:hits.hits.length};recallEpoch(hits,true);
  }
  for(const hit of ranked){const v=byId.get(hit.volume),content='[DEEP ARCHIVE · '+v.title+' · historical detail; not a new event]\n'+v.text+'\n[/DEEP ARCHIVE]',cost=measure(content);
   offer({role:'system',source:'memory:recall:'+v.id,firstSourceId:v.source[0].id,content},hit,cost);
  }
  if(epochById.size&&!directionalQuery&&query.trim()&&(balanced||optional.length<cfg.maxRecall&&spent<cfg.recallBudget)){
   const hits=navigate({accepted:accepted.filter(a=>epochById.has(a.v.id)&&!coldVolumes.has(a.v.id)),entities,query,linguistic,manual:false,limit:24,astral});
   diag.epochRecall={scanned:hits.scanned,partial:hits.partial,matches:hits.hits.length,astral:hits.astral};recallEpoch(hits);
  }
  if(balanced&&cues.length&&epochById.size&&!directionalQuery){
   const cue=cues[0],hits=searchNavigator({accepted:accepted.filter(a=>epochById.has(a.v.id)),entities,query:cue.text,linguistic:null,manual:false,limit:12,astral});
   diag.continuityNavigator={scanned:hits.scanned,partial:hits.partial,matches:hits.hits.length};
   recallEpoch(hits,false,cue.weight);
  }
  if(balanced){const seen=new Set();for(const x of pool.sort((a,b)=>b.record.score-a.record.score||a.cost-b.cost||a.block.source.localeCompare(b.block.source))){if(seen.has(x.block.source))continue;seen.add(x.block.source);optional.push(x.block);diag.recall.push({...x.record,cost:x.cost,status:'candidate'});}}
 }
 return {blocks,optional,diag,variants:archiveVariants(query,entities,passages)};
}
// Old saved links may predate proof fingerprints; reapply the creator's
// semantic constraints to exact current source positions at delivery, not
// stale message numbers. Keep valid historical non-directional associations.
export function activeLinks(s,facts,rowMap=null,{keepStored=false}={}){
 const ids=new Map(facts.map(f=>[f.id,f]));
 const position=f=>{const r=rowMap?.get(f.source?.id);return r&&r.hash===f.source?.hash&&Number.isInteger(r.index)?r.index:null;};
 const kinds=new Set(['related','causes','resolves','reveals','contradicts']),directional=new Set(['causes','resolves','reveals']);
 return (s.memoryLinks??[]).filter(x=>{
  if(!x||!kinds.has(x.kind)||x.from===x.to)return false;
  const a=ids.get(x.from),b=ids.get(x.to),e=ids.get(x.evidence);
  if(!a||!b||!e)return false;
  if(!reviewedLinkProof(x,a,b,e,rowMap,{keepStored}))return false;
  if(directional.has(x.kind)){
   const p=[a,b,e].map(position);
   if([a,b,e].some(f=>f.scope!=='current')||p.some(i=>i===null)||p[0]>p[1]||p[2]<p[1])return false;
   if(x.kind==='resolves'&&a.category!=='obligation'||x.kind==='reveals'&&!a.hidden)return false;
  }
  return true;
 }).map(x=>({...x,hidden:[x.from,x.to,x.evidence].some(id=>ids.get(id).hidden)}));
}
// Preserve completed extraction receipts, not old jobs. Exact source ranges,
// unchanged volume ownership and retained approved records are required.
// A receipt is independent of how many facts extraction found.
export function inheritedEvidenceChecks(parent,child,refs){
 const existing=new Set((child.evidenceChecks??[]).map(c=>c.id));
 const parentVolumes=new Map((parent.volumes??[]).map(v=>[v.id,v]));
 const childVolumes=new Map((child.volumes??[]).map(v=>[v.id,v]));
 const index=evidenceRefIndex(refs),positions=new Map(refs.map((r,i)=>[r.id,i]));
 const retained=new Map([...(child.facts??[]),...(child.entities??[])].map(f=>[f.id,f]));
 const approved=[...(parent.facts??[]),...(parent.entities??[])];
 // Fork pruning of independently dated awareness is not a changed assertion.
 const sameReceiptRecord=(a,b)=>{const {individualAwareness:ax,...ar}=a,{individualAwareness:bx,...br}=b;return hash(ar)===hash(br)};
 const pending=new Set([...(parent.candidates??[]),...(parent.evidenceQuarantine??[])].map(f=>f.id));
 const eligibleVolumes=new Set();
 for(const v of childVolumes.values()){
  const old=parentVolumes.get(v.id),at=positions.get(v.source?.[0]?.id);
  if(!old||v.evidenceRetry===true||volumeSignature(v)!==volumeSignature(old)||!Number.isInteger(at)||!v.source.every((r,i)=>equal(index.get(r.id),r)&&equal(refs[at+i],r)))continue;
  // A deliberately cleared/changed volume must not recover its parent's receipt.
  if(!approved.filter(f=>f.volumeId===v.id).every(f=>retained.has(f.id)&&sameReceiptRecord(retained.get(f.id),f)))continue;
  eligibleVolumes.add(v.id);
 }
 const checks=[];
 for(const c of parent.evidenceChecks??[]){
  if(existing.has(c.id)||c.reviewed!==true||!['both','genesis','anima','nomina'].includes(c.kind)||!Number.isInteger(c.from)||!Number.isInteger(c.to)||c.from<1||c.to<c.from||c.to>refs.length||!Array.isArray(c.candidateIds)||c.candidateIds.some(id=>pending.has(id)))continue;
  const range=refs.slice(c.from-1,c.to);
  if(range.some(r=>!equal(index.get(r.id),r))||c.signature!==hash(range.map(r=>[r.id,r.hash])))continue;
  const owners=[...eligibleVolumes].filter(id=>range.every(r=>childVolumes.get(id).source.some(x=>equal(x,r))));
  if(c.volumeId?!owners.includes(c.volumeId):owners.length!==1)continue;
  const ids=new Set(c.candidateIds);
  if(!approved.filter(f=>ids.has(f.id)).every(f=>retained.has(f.id)&&sameReceiptRecord(retained.get(f.id),f)))continue;
  checks.push(structuredClone(c));
 }
 return checks;
}
// Only source-backed records from the retained prefix. No pending jobs, future
// knowledge, manual summaries or ungrounded registry entries cross a branch.
export function inheritStableMemory(s,refs,{clone=false}={}){
 // A full clone has identical immutable row references. Preserve reviewed memory
 // even when its mode is off, or a source is stale: the clone must not silently
 // bypass the original integrity warnings. Auxiliary jobs belong to the old story.
 if(clone){
  const n=structuredClone(s);
  for(const e of n.epochs)delete e.distillationDraft;
  n.questions=(n.questions??[]).filter(q=>q.source?.id&&q.source?.hash);
  n.draft=null;n.bookDraft=null;n.summaryDraft=null;n.candidates=[];n.evidenceChecks=inheritedEvidenceChecks(s,{...n,evidenceChecks:[]},refs);n.evidenceReport=null;n.evidenceQuarantine=[];n.evidenceAuditLog=[];n.shadowRecallKeysEnabled=false;n.chronicleStatus=null;n.chronicleHold=false;
  return n;
 }
 // Branches inherit only source-backed reviewed records, irrespective of the
 // optional Stable Memory switch. No future/manual overview crosses the fork.
 const n=structuredClone(s),index=evidenceRefIndex(refs),has=source=>equal(index.get(source?.id),source),positions=new Map(refs.map((r,i)=>[r.id,i]));
 const prefix=source=>Array.isArray(source)&&source.length>0&&has(source[0])&&source.every((r,i)=>has(r)&&equal(r,refs[positions.get(source[0].id)+i]));
 n.volumes=n.volumes.filter(v=>prefix(v.source)&&positions.get(v.source[0].id)+v.source.length<=refs.length-n.recent);
 const vids=new Set(n.volumes.map(v=>v.id));n.epochs=n.epochs.map(e=>{const volumes=e.volumes.filter(id=>vids.has(id)),next={...e,volumes};delete next.distillationDraft;if(volumes.length!==e.volumes.length)delete next.distillation;return next}).filter(e=>e.volumes.length>=2||e.volumes.length===1&&(e.legacyGrouping===true||s.epochs.find(old=>old.id===e.id)?.volumes.length===1));
 n.capsules=(n.capsules??[]).filter(c=>vids.has(c.volume));
 n.facts=n.facts.map(f=>inheritEchoReplyPermissions(f,index,positions)).filter(f=>evidenceRefsValid(f,index)).map(f=>{
  if(!Array.isArray(f.individualAwareness))return f;
  const observations=f.individualAwareness.filter(e=>e&&has(e.source));
  if(observations.length)return {...f,individualAwareness:observations};
  const {individualAwareness,...rest}=f;return rest;
 });const linkIds=new Set(activeLinks(n,n.facts,new Map(refs.map((r,i)=>[r.id,{index:i,hash:r.hash}])),{keepStored:true}).map(l=>l.id));n.memoryLinks=(n.memoryLinks??[]).filter(x=>linkIds.has(x.id));
 n.entities=n.entities.flatMap(e=>e.source?(has(e.source)?[e]:inheritedShortNomina(e,has)??[]):e.canonicalByUser===true?[e]:[]).map(e=>{
  if(e.sourcedAliases&&!has(e.sourcedAliases.source))delete e.sourcedAliases;
  if(Array.isArray(e.aliasProofs))e.aliasProofs=e.aliasProofs.filter(p=>has(p.source));
  return e;
 });
 n.questions=(n.questions??[]).filter(q=>has(q.source)).map(q=>{
  const next={...q,message:positions.get(q.source.id)+1};
  if(next.volumeId&&!vids.has(next.volumeId))delete next.volumeId;
  if(next.resolution){
   if(!has(next.resolution.source)){delete next.resolution;next.status='open'}
   else{next.resolution={...next.resolution,message:positions.get(next.resolution.source.id)+1};if(next.resolution.volumeId&&!vids.has(next.resolution.volumeId))delete next.resolution.volumeId;}
  }
  return next;
 });
 n.draft=null;n.bookDraft=null;n.summaryDraft=null;n.candidates=[];n.evidenceChecks=inheritedEvidenceChecks(s,{...n,evidenceChecks:[]},refs);n.evidenceReport=null;n.evidenceQuarantine=[];n.evidenceAuditLog=[];n.shadowRecallKeysEnabled=false;n.chronicleStatus=null;n.chronicleHold=false;
 n.book=n.book&&prefix(n.book.source)?n.book:null;n.bookVersions=[];
 // Prefix digest format shared with Summary, but manual books cannot be proven safe.
 const d=n.summary,c=d?.coverage,ok=c&&Number.isInteger(c.end)&&c.end>=0&&c.end<=refs.length&&c.signature===hash(refs.slice(0,c.end).map(r=>[r.id,r.hash]));
 n.summary=d&&d.manual!==true&&(c?ok:prefix(d.source))?d:null;n.summaryVersions=[];
 if(!n.summary)n.summaryEnabled=false;
 if(n.mode==='palimpest'&&!n.book)n.mode='off';
 // Chronicle activation is a story setting, not a consequence of surviving archive records.
 // Keep the explicit pause as well; dropping an empty state would discard the user’s choice.
 if(n.mode!=='chronicle'&&n.memoryPaused!==true&&!stableConfig(n.stableConfig).enabled&&!n.volumes.length&&!n.book&&!n.summary&&!n.facts.length&&!n.entities.length&&!n.questions.length)return null;
 return n;
}
