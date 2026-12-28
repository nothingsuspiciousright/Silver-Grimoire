// Read-only experimental index of selected, not-yet-archived technical notes.
// Storage stays in the original message. Source identity, hash and exact
// note-block digest bind the projection; no proposal becomes a reviewed fact.
import {createHash} from 'node:crypto';
import {recapEnvelope} from './recap-envelope.js';
import {eligibleEvidenceRow} from './evidence-sources.js';
import {selectedEvidenceRow} from './source-selection.js';
import {namedTemporalSegments} from './psyche-marker-hints.js';
import {psycheSource} from './psyche-ledger.js';
import {reviewObservations} from './chronicle-observations.js';
import {profileMarkers,profileParts} from './npc-profiles.js';
import {readEchoMarkers} from './echoes.js';
import {readNominaMarkers} from './nomina.js';
import {lexicalTerms,lexicalForms,localTerms} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
const refOK=r=>eligibleEvidenceRow(r)&&selectedEvidenceRow(r)&&!r.is_hidden&&!r.worldPulseSwipeMismatch&&typeof r?._memoryRef?.id==='string'&&typeof r._memoryRef.hash==='string';
const kinds=new Set(['PROFILE','ECHO','INTERIOR','HIDDEN','RESIDUE','UNRESOLVED','UPDATE','NOMINA']);
const norm=s=>String(s??'').normalize('NFKC').replaceAll('\u2800',' ').replace(/\s+/gu,' ').trim().toLowerCase();
const label=(kind,data)=>({kind,...data});
// Only a complete, structurally recognized SC_MEMORY envelope is eligible.
// Other comments, malformed notes, excluded/swiped rows and uncertain branches
// retain the ordinary source projection; never silently erase them.
export function prevolumeCatalog(rows,{covered=new Set(),recent=2,searchContext=false}={}){
 const result={entries:[],rows:[],...(searchContext?{searchContexts:new Map()}:{}),diagnostics:{indexedRows:0,annotatedLines:0,parsed:0,rejected:0,skipped:0,partial:false}};
 const end=Math.max(0,rows.length-Math.max(2,recent)),start=Math.max(0,end-512),segments=namedTemporalSegments(rows),live=segments.at(-1),ids=new Map();
 for(const row of rows){const id=row?._memoryRef?.id;if(id)ids.set(id,(ids.get(id)??0)+1)}
 if(live==null)return result;
 result.diagnostics.partial=start>0;
 const eligible=[];
 for(let i=start;i<end;i++){
  const row=rows[i],ref=row?._memoryRef;
  if(row?.is_user||!refOK(row)||covered.has(ref.id)||ids.get(ref.id)!==1||segments[i]!==live)continue;
  const env=recapEnvelope(row.mes);
  if(!env?.noteBlock||env.noteError)continue;
  const lines=env.notes.split(/\r?\n/u).map(s=>s.trim()).filter(Boolean);
  if(!lines.length||lines.some(s=>!kinds.has(s.match(/^[A-Z_]+/u)?.[0]))){result.diagnostics.skipped++;continue;}
  const entry={row,message:i+1},prev=i>0?{row:rows[i-1],message:i}:null;
  const bySource=n=>Number.isInteger(n)&&n>=1&&n<=rows.length&&refOK(rows[n-1])&&ids.get(rows[n-1]._memoryRef.id)===1&&segments[n-1]===live;
  const push=(kind,data,sourceMessage=i+1)=>{
   if(!bySource(sourceMessage))return;
   const src=rows[sourceMessage-1]._memoryRef,source={id:src.id,hash:src.hash,message:sourceMessage};
   const value={source,annotation:{id:ref.id,hash:ref.hash,message:i+1},kind,data};
   result.entries.push({...value,key:digest(JSON.stringify(value))});
  };
  const before=result.entries.length;
  try{
   // Reuse existing validators and attributed scope. Do not add any candidate
   // to the verified fact store, identity registry or World Pulse journal.
   const p=psycheSource(row,ref,recapEnvelope),checked=reviewObservations(row,prev?.row,p.records);
   for(const e of checked.records){if(!lines.some(l=>norm(l)===norm(e.quote)))continue;push('psyche',{type:e.kind,owner:e.owner??null,subject:e.subject??null,text:e.text,hidden:e.hidden===true,readerVisibility:e.readerVisibility??'unspecified',declaredAudience:e.declaredAudience??[],arcKey:e.arcKey??null,change:e.declaredChange??null,itemKey:e.itemKey??null});}
   for(const f of profileMarkers(prev?[prev,entry]:[entry])){
    const p=profileParts(f);if(!p)continue;
    // profileMarkers may also scan previous; specifically require the note in
    // this row to name the matching owner/slot and exact observation text.
    if(!lines.some(l=>{if(!l.startsWith('PROFILE '))return false;try{const m=JSON.parse(l.slice(7));return norm(m.text)===norm(f.text)&&norm(m.aspect)===norm(p.aspect)&&norm(m.owner)===norm(f.profileOwner)}catch{return false}}))continue;
    push('profile',{owner:p.owner,observer:p.observer,facet:p.facet,aspect:p.aspect,basis:f.profileBasis,text:f.text,hidden:f.hidden,declaredAudience:f.knows??[]},f.message);
   }
   for(const e of readEchoMarkers(entry,prev,env))if(e.scope==='current')push('echo',{attribution:e.text,quote:e.quote,hidden:e.hidden,declaredAudience:e.knows??[]},e.message);
   for(const e of readNominaMarkers(entry,prev))if(e.scope==='current')push('nomina',{canonical:e.canonical,variant:e.variant,giver:e.giver,kind:e.kind,giverRole:e.giverRole,quote:e.quote,hidden:e.hidden,declaredAudience:e.knows??[],...(e.lang?{lang:e.lang}:{})},e.message);
  }catch{result.entries.length=before;result.diagnostics.skipped++;continue;}
  // Even malformed proposals stay in the original. They are NOT promoted
  // into model context as facts merely because the raw model wrote a marker.
  const count=result.entries.length-before;
  if(searchContext&&count)result.searchContexts.set(ref.id,{hash:ref.hash,text:env.text});
  result.rows.push({id:ref.id,hash:ref.hash,contentHash:digest(row.mes),digest:digest(env.noteBlock),count});result.diagnostics.annotatedLines+=lines.length;result.diagnostics.parsed+=count;result.diagnostics.rejected+=Math.max(0,lines.length-count);result.diagnostics.indexedRows++;
 }
 return result;
}
const terms=text=>[...new Set(lexicalTerms(text))];
const words=text=>new Set(terms(text).flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
// Search-only actor aliases derived from the exact selected note owners.
// A short component is usable only if it identifies one full label in the
// catalog. No names or permissions are added to the identity registry.
function noteActorCue(catalog,query,owner){
 const name=s=>norm(s).match(/[\p{L}\p{M}]+/gu)??[],forms=s=>new Set(name(s).flatMap(lexicalForms)),labels=new Set(catalog.entries.flatMap(e=>[e.data.owner,e.data.canonical,e.data.observer,e.data.giver,...(e.data.declaredAudience??[])]).filter(Boolean).map(norm));
 const wanted=norm(owner);if(!wanted||!labels.has(wanted))return false;
 const q=terms(query),allForms=new Set([...labels].flatMap(x=>[...forms(x)])),meaningful=q.filter(w=>!lexicalForms(w).some(f=>allForms.has(f)));
 if(new Set(meaningful).size<2)return false; // a name alone never licenses a private event
 const wantedForms=forms(wanted);
 return q.some(w=>lexicalForms(w).some(f=>f.length>=3&&wantedForms.has(f)&&[...labels].filter(l=>forms(l).has(f)).length===1));
}
const durableProfile=e=>e.kind==='profile'&&['appearance','voice','habit','history','skill','relationship','origin'].includes(e.data.facet);
// E5 orders candidates within a single proved actor only. A less obvious
// embedding can qualify only with stronger independent margins in BOTH
// raw and source-context reranking; the ordinary global lane is unchanged.
const sourceActorAdmission=h=>h.admission==='source-actor'&&h.crossScore>=-5&&Number.isFinite(h.contextScore)&&h.contextScore>=-4&&h.gap>=1.5&&Number.isFinite(h.rawGap)&&Number.isFinite(h.contextGap)&&Number.isInteger(h.denseRank)&&h.denseRank>=1&&(
 h.similarity>=.80&&h.denseRank<=3&&h.rawGap>=.15&&h.contextGap>=.2||
 h.similarity>=.775&&h.denseRank<=5&&h.contextScore>=-3&&h.rawGap>=1&&h.contextGap>=1
);


export function prevolumeNoteOffer(catalog,{primary='',sceneText='',entities=[],measure,budget=0,maxRecords=16,alreadyProfile='',semantic=null,preserveContinuity=false}={}){
 const head='[PROVISIONAL NOTE CHEST · source-bound narrator observations, not reviewed facts]\nStored originals and exact source references remain available for the Chronicle and audit. Only use these attributed proposals when relevant; do not infer new knowledge or identity from narrator access. Declared audience is never an independently verified disclosure. Quotes are exact source words, not necessarily their truth.';
 const close='[/PROVISIONAL NOTE CHEST]',scene=[primary,sceneText].filter(Boolean).join('\n').slice(-6500),focus=words(scene),primaryFocus=words(primary),nameIndex=nominaSearchNames(entities),sceneNames=matchedSearchNames(scene,nameIndex);
 const profileAlready=new Set();
 for(const line of String(alreadyProfile).split('\n'))if(line.startsWith('{'))try{const p=JSON.parse(line);profileAlready.add(JSON.stringify([p.source,p.owner,p.observer,p.facet,p.aspect,p.basis,p.text,p.hidden,[...(p.declaredAudience??[])].sort()]));}catch{}
 const actorTerms=words(catalog.entries.flatMap(e=>[e.data.owner,e.data.observer,e.data.canonical,e.data.giver,...(e.data.declaredAudience??[])]).filter(Boolean).join(' '));
 const admitted=new Map();
 if(semantic?.query===String(primary??'').trim()&&Array.isArray(semantic.hits))for(const h of semantic.hits.slice(0,1)){
  if(!Number.isFinite(h.similarity)||h.similarity>1.00001||!Number.isFinite(h.crossScore)||!Number.isFinite(h.gap))continue;
  if(h.admission==='strong'&&h.similarity>=.81&&h.crossScore>=1&&h.gap>=1||h.admission==='contrast'&&h.similarity>=.80&&h.crossScore>=-7&&h.gap>=2.5&&Number.isFinite(h.denseGap)&&h.denseGap>=.025||h.admission==='actor-contrast'&&(h.similarity>=.81&&h.crossScore>=-3||h.similarity>=.80&&h.crossScore>=1)&&h.gap>=2.5&&Number.isInteger(h.denseRank)&&h.denseRank>=1&&h.denseRank<=3||sourceActorAdmission(h))admitted.set(h.key,h);
 }
 const ranked=[];
 for(const e of catalog.entries){
  if(e.kind==='profile'&&profileAlready.has(JSON.stringify([e.source.message,e.data.owner,e.data.observer,e.data.facet,e.data.aspect,e.data.basis,e.data.text,e.data.hidden,[...(e.data.declaredAudience??[])].sort()])))continue;
  const d=e.data,owner=d.owner??d.canonical??'',text=String(d.text??d.quote??d.attribution??''),identity=owner||(d.attribution?.split('→')[0]??'');
  const ownWords=words(identity),topic=terms(text).filter(w=>!lexicalForms(w).some(x=>ownWords.has(x)||actorTerms.has(x))),direct=topic.filter(w=>lexicalForms(w).some(x=>primaryFocus.has(x))).length,overlap=topic.filter(w=>lexicalForms(w).some(x=>focus.has(x))).length;
  const nameTokens=s=>norm(s).match(/[\p{L}\p{N}]+/gu)?.join(' ')??'';
  const ownerMatch=identity&&([...matchedSearchNames(identity,nameIndex)].some(x=>sceneNames.has(x))||(' '+nameTokens(scene)+' ').includes(' '+nameTokens(identity)+' '));
  // Profile continuity may use an actual present owner, but other types need
  // scene-topic evidence rather than a name-only association.
  const hint=admitted.get(e.key),semanticMatch=hint&&hint.source?.id===e.source.id&&hint.source.hash===e.source.hash&&hint.source.message===e.source.message&&(!['actor-contrast','source-actor'].includes(hint.admission)||noteActorCue(catalog,primary,identity))&&(hint.admission!=='source-actor'||hint.annotation?.id===e.annotation.id&&hint.annotation?.hash===e.annotation.hash&&hint.annotation?.message===e.annotation.message);
  const retained=preserveContinuity&&durableProfile(e);
  const topical=!!semanticMatch||!(e.kind==='profile'?!ownerMatch&&direct<2:e.kind==='nomina'?!ownerMatch&&!norm(scene).includes(norm(d.variant)):direct<1&&!(ownerMatch&&overlap>=2)&&overlap<3);
  if(!retained&&!topical)continue;
  const score=direct*8+overlap*2+Number(ownerMatch)*3+(e.kind==='psyche'&&d.type==='unresolved'?1:0)+(semanticMatch?40:0);
  ranked.push({e,score,semanticMatch:!!semanticMatch,retained,topical});
 }
 ranked.sort((a,b)=>b.score-a.score||b.e.source.message-a.e.source.message||a.e.key.localeCompare(b.e.key));
 const seen=new Set(),byId=new Map(),items=[];
 for(const {e,score,semanticMatch,retained,topical} of ranked){
  const key=JSON.stringify([e.kind,e.data]);if(seen.has(key))continue;seen.add(key);
  const line='[m'+e.source.message+' · '+e.kind.toUpperCase()+'] '+JSON.stringify(e.data),id='note:'+e.key;
  byId.set(id,{e,line});
  items.push({id,score,tier:2,semanticForeground:semanticMatch,semanticRank:semanticMatch?1:null,retained,topical,text:prevolumeNoteText(e)});
 }
 const chosen=ids=>[...ids].map(id=>byId.get(id)).filter(Boolean).sort((a,b)=>a.e.source.message-b.e.source.message||a.e.key.localeCompare(b.e.key));
 const render=ids=>{const selected=chosen(ids);return selected.length?[head,...selected.map(x=>x.line),close].join('\n'):''};
 // Bounded pre-archive shelf. No reserved quota or required candidate:
 // verified states always keep precedence and the common allocator may
 // decline any shelf record under actual context pressure.
 const retention=items.filter(x=>x.retained),shelf=new Set(),continuityBudget=preserveContinuity?Math.min(1800,Math.floor(budget*.6)):0;
 for(const item of retention){if(shelf.size>=maxRecords)break;const trial=new Set([...shelf,item.id]);if(measure(render(trial))<=continuityBudget)shelf.add(item.id);}
 const offers=items.filter(x=>x.topical||shelf.has(x.id)).map(x=>({...x,continuityRetained:shelf.has(x.id)}));
 const select=ids=>{const selected=chosen(ids),content=render(ids),retained=retention.filter(x=>ids.has(x.id)).length;return {content,tokens:content?measure(content):0,selected:selected.map(x=>x.e.key),sources:selected.map(x=>({kind:x.e.kind,source:x.e.source,annotation:x.e.annotation})),eligible:offers.length,retained,retentionDeferred:retention.length-retained}};
 return {layer:'note-chest',items:offers,maxRecords,maxTokens:budget,render,select,continuityBudget};
}
export function selectPrevolumeNotes(catalog,options={}){
 const offer=prevolumeNoteOffer(catalog,options),ids=new Set(offer.items.filter(item=>item.continuityRetained).map(item=>item.id));
 for(const item of offer.items){if(ids.size>=offer.maxRecords)break;if(!item.topical)continue;const trial=new Set([...ids,item.id]);if(offer.select(trial).tokens<=offer.maxTokens)ids.add(item.id);}
 return offer.select(ids);
}
export function projectPrevolumeNoteBlock(row,content,coverage){
 if(!coverage||!row?._memoryRef||!coverage.id||coverage.id!==row._memoryRef.id||coverage.hash!==row._memoryRef.hash||coverage.contentHash!==digest(row.mes??''))return content;
 const env=recapEnvelope(row.mes);if(!env?.noteBlock||digest(env.noteBlock)!==coverage.digest)return content;
 return content.includes(env.noteBlock)?content.replace(env.noteBlock,''):content;
}

// Optional local semantic discovery for old note records. The candidate
// fingerprint binds exact source and parsed data; only scores/keys return to
// the compiler, never generated text or invented knowledge.
export function prevolumeNoteText(e){const d=e.data;return [d.owner,d.canonical,d.text,d.attribution,d.quote,d.variant].filter(x=>typeof x==='string').join(' ').replaceAll('\u2800',' ');}
function sourceContextView(catalog,e){
 const ref=catalog.searchContexts?.get(e.annotation.id);
 if(!ref||ref.hash!==e.annotation.hash||typeof ref.text!=='string')return null;
 const note=prevolumeNoteText(e),source=ref.text.replaceAll('\u2800',' '),wanted=new Set(lexicalTerms(note).flatMap(lexicalForms));
 const sentences=[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(source)].map(x=>x.segment.trim()).filter(x=>x.length>25);
 const ownerWords=new Set(lexicalTerms(e.data.owner??e.data.canonical??'').flatMap(lexicalForms));
 const ranked=sentences.map((text,i)=>{const ts=lexicalTerms(text),forms=new Set(ts.flatMap(lexicalForms)),distinct=new Set(ts.filter(w=>lexicalForms(w).some(f=>wanted.has(f))&&!lexicalForms(w).some(f=>ownerWords.has(f))));return {i,text,topics:distinct.size,score:[...forms].filter(w=>wanted.has(w)).length/Math.sqrt(Math.max(1,forms.size))};}).sort((a,b)=>b.score-a.score);
 const context=ranked.filter(x=>x.topics>=2&&x.score>=.75).slice(0,2).sort((a,b)=>a.i-b.i).map(x=>x.text).join(' ').slice(0,580);
 return context?note+'\nSource scene: '+context:null;
}
async function sourceActorFallback(query,catalog,entries,q,{embed,rerank,signal,cosine}){
 // Only a uniquely named subject with a substantive cue can open this lane.
 // Do not widen mixed-actor scenes or a bare actor name. Bound the work.
 const actors=entries.filter(e=>noteActorCue(catalog,query,e.data.owner??e.data.canonical));
 if(actors.length<2||actors.length>24||new Set(actors.map(e=>norm(e.data.owner??e.data.canonical))).size!==1)return [];
 const views=actors.map(e=>({e,view:sourceContextView(catalog,e)})).filter(x=>x.view);
 if(views.length<2)return [];
 const vectors=[];
 for(let i=0;i<views.length;i+=8){signal?.throwIfAborted();const batch=views.slice(i,i+8),vs=await embed(batch.map(x=>'passage: '+x.view));if(!Array.isArray(vs)||vs.length!==batch.length)throw Error('Note source embedding count');vectors.push(...vs);}
 signal?.throwIfAborted();
 const shortlist=views.map((x,i)=>({...x,similarity:cosine(q,vectors[i])})).sort((a,b)=>b.similarity-a.similarity||a.e.key.localeCompare(b.e.key)).slice(0,8).filter(x=>x.similarity>=.76);
 if(shortlist.length<2)return [];
 const raw=await rerank(query,shortlist.map(x=>prevolumeNoteText(x.e)));signal?.throwIfAborted();
 const context=await rerank(query,shortlist.map(x=>x.view));signal?.throwIfAborted();
 if(!Array.isArray(raw)||!Array.isArray(context)||raw.length!==shortlist.length||context.length!==shortlist.length||[...raw,...context].some(x=>!Number.isFinite(x)))return [];
 const ranked=shortlist.map((x,i)=>({...x,denseRank:i+1,crossScore:raw[i],contextScore:context[i],score:Math.min(raw[i],context[i])})).sort((a,b)=>b.score-a.score);
 const winner=ranked[0],others=ranked.slice(1),rawGap=winner.crossScore-Math.max(...others.map(x=>x.crossScore)),contextGap=winner.contextScore-Math.max(...others.map(x=>x.contextScore));
 const hit={key:winner.e.key,source:winner.e.source,annotation:winner.e.annotation,similarity:winner.similarity,crossScore:winner.crossScore,contextScore:winner.contextScore,gap:winner.score-ranked[1].score,rawGap,contextGap,denseRank:winner.denseRank,admission:'source-actor'};
 return sourceActorAdmission(hit)?[hit]:[];
}
export async function rankPrevolumeNotes(primary,catalog,{embed,rerank,signal}={}){
 const query=String(primary??'').trim();if(!query||query.length>600||!catalog?.entries?.length)return {query,hits:[]};
 const entries=catalog.entries.slice(-240),vectors=[];
 for(let i=0;i<entries.length;i+=8){signal?.throwIfAborted();const batch=entries.slice(i,i+8),vs=await embed(batch.map(e=>'passage: '+prevolumeNoteText(e)));if(!Array.isArray(vs)||vs.length!==batch.length)throw Error('Note embedding count');vectors.push(...vs);}
 signal?.throwIfAborted();const q=(await embed(['query: '+query]))[0];
 const cosine=(a,b)=>{if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||!a.length)return -1;let dot=0,na=0,nb=0;for(let i=0;i<a.length;i++){if(!Number.isFinite(a[i])||!Number.isFinite(b[i]))return -1;dot+=a[i]*b[i];na+=a[i]*a[i];nb+=b[i]*b[i]}return na&&nb?dot/Math.sqrt(na*nb):-1};
 const ranked=entries.map((e,i)=>({e,similarity:cosine(q,vectors[i])})).sort((a,b)=>b.similarity-a.similarity||a.e.key.localeCompare(b.e.key));
 const shortlist=ranked.slice(0,8).filter(h=>h.similarity>=.78);let hits=[];
 if(shortlist.length>=2){
  const values=await rerank(query,shortlist.map(x=>prevolumeNoteText(x.e)));signal?.throwIfAborted();
  if(!Array.isArray(values)||values.length!==shortlist.length||values.some(v=>!Number.isFinite(v)))throw Error('Note rerank count');
  const scored=shortlist.map((h,i)=>({...h,crossScore:values[i]})).sort((a,b)=>b.crossScore-a.crossScore||b.similarity-a.similarity),winner=scored[0];
  const other=scored[1],distinct=ranked.filter(x=>x.e.key!==winner.e.key).slice(0,24).map(x=>x.similarity),gap=other?winner.crossScore-other.crossScore:0,denseGap=distinct.length>=4?winner.similarity-distinct[Math.min(11,Math.floor(distinct.length/2))]:0;
  const strong=winner.similarity>=.81&&winner.crossScore>=1&&gap>=1;
  const contrast=winner.similarity>=.80&&winner.crossScore>=-7&&gap>=2.5&&denseGap>=.025&&distinct.length>=4;
  const denseRank=ranked.findIndex(x=>x.e.key===winner.e.key)+1,actorContrast=(winner.similarity>=.81&&winner.crossScore>=-3||winner.similarity>=.80&&winner.crossScore>=1)&&gap>=2.5&&denseRank<=3&&noteActorCue(catalog,query,winner.e.data.owner??winner.e.data.canonical);
  if(strong||contrast||actorContrast)hits=[{key:winner.e.key,source:winner.e.source,similarity:winner.similarity,crossScore:winner.crossScore,gap,denseGap,denseRank,admission:strong?'strong':contrast?'contrast':'actor-contrast'}];
 }
 if(!hits.length&&catalog.searchContexts)hits=await sourceActorFallback(query,catalog,entries,q,{embed,rerank,signal,cosine});
 return {query,hits,indexed:entries.length,partial:catalog.entries.length>entries.length};
}
