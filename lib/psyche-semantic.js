// Optional source-bound Psyche fallback, sharing the existing local note
// search window. Model scores only rank attributed historical observations;
// no new evidence, identity, disclosure or current-state claim is produced.
import {createHash} from 'node:crypto';
import {prepareResonance,resonanceMatch,psycheContextConflict} from './psyche-resonance.js';
import {lexicalTerms,lexicalForms} from './linguistic-precision.js';
import {normalizeEmbedding,cosine} from './semantic-resonance.js';
import {searchNameKey} from './nomina-search.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
const kinds=new Set(['belief','private','residue']);
const generic=new Set('said asked looked eyes face hand hands voice moment story scene day time again still then just really now went returned said nothing name thing something other smiled smile пойдет сказала сказал спросила спросил глаза лицо руки голос момент время день опять снова тогда сейчас просто очень ничего кто-то улыбнулась улыбнулся'.split(' ').flatMap(lexicalForms));
const group=e=>e.evolution?.status==='attributed-sequence'?'arc:'+e.evolution.arcKey:'episode:'+e.id;
// Do not double the owner's name when the exact observation already
// includes it. Search text stays attributed, with no rewritten observation.
const passage=e=>{const text=e.text.replaceAll('\u2800',' '),name=searchNameKey(e.owner);return (' '+searchNameKey(text)+' ').includes(' '+name+' ')?text:e.owner+' '+text};
const valid=e=>e?.status==='attributed'&&kinds.has(e.kind)&&typeof e.owner==='string'&&e.owner.trim()&&typeof e.text==='string'&&e.text.length>=20&&e.text.length<=600&&e.source?.id&&e.source?.hash&&typeof e.id==='string'&&Number.isInteger(e.message)&&!e.evolution?.status?.startsWith('ambiguous');
const fingerprint=e=>digest(JSON.stringify([e.id,e.source,e.message,e.owner,e.kind,e.text,e.readerVisibility,e.declaredAudience,group(e)]));
// Stored metadata is only an inexpensive owner prefilter, never evidence.
// A cold archived range without a ledger is deferred; the ordinary compiler
// still verifies every source. Bound verification before inspecting prose.
export function psycheVolumeCandidates(accepted,primary,entities=[],linguistic=null,{limit=12}={}){
 const query=String(primary??'').trim();if(!query||query.length>600)return {accepted:[],reason:'no-cue'};
 const prepared=prepareResonance(query,entities,linguistic),volumes=[];let count=0;
 for(const a of accepted){
  const records=a.v?.psyche?.records;if(!Array.isArray(records))continue;
  let matched=false;
  for(const r of records){if(!kinds.has(r?.kind)||typeof r.owner!=='string'||typeof r.text!=='string'||r.text.length<20||r.text.length>600)continue;
   const p=prepared.participant(r.owner);if(p.ambiguous||!p.activeWindows?.length)continue;
   if(++count>limit)return {accepted:[],reason:'pool-too-large'};matched=true;
  }
  if(matched)volumes.push(a);
 }
 return {accepted:volumes,reason:volumes.length?'ready':'no-owner'};
}
export function psycheSemanticPool(history,primary,entities=[],linguistic=null,{limit=12}={}){
 const query=String(primary??'').trim();if(!query||query.length>600)return {query,entries:[],reason:'no-cue'};
 const prepared=prepareResonance(query,entities,linguistic),names=new Set([...prepared.nameWords,...[...new Set((history?.episodes??[]).map(e=>e.owner??''))].flatMap(lexicalTerms)].flatMap(lexicalForms));
 const topics=new Set(lexicalTerms(query).filter(w=>w.length>=4&&!lexicalForms(w).some(x=>names.has(x)||generic.has(x))));
 if(topics.size<2)return {query,entries:[],reason:'no-topic'};
 const candidates=[];
 for(const e of history?.episodes??[]){
  if(!valid(e))continue;const p=prepared.participant(e.owner);if(p.ambiguous||!p.activeWindows?.length)continue;
  candidates.push(e);if(candidates.length>limit)return {query,entries:[],reason:'pool-too-large'};
 }
 const entries=[];
 for(const e of candidates){
  const admissible=!psycheContextConflict(prepared,null,e);
  const match=admissible?resonanceMatch(prepared,e,{semantic:true}):{score:0};
  // Preserve completed ordinary topical recall, not an additional competing
  // semantic result for a scene the existing dictionary already understands.
  if(admissible&&match.score>=2)return {query,entries:[],reason:'ordinary-match'};
  entries.push({id:e.id,source:e.source,message:e.message,group:group(e),text:passage(e),digest:fingerprint(e),admissible});
 }
 // A finite owner-specific pool, including distinct competing arcs. Never
 // scan a long owner's complete history on the phone or choose only newest.
 if(!entries.some(e=>e.admissible)||new Set(entries.map(e=>e.group)).size<2)return {query,entries:[],reason:'no-contrast'};
 return {query,entries,reason:'ready'};
}
export async function rankPsycheSemantic(pool,{embed,rerank,signal,deadline=Infinity}={}){
 const {query,entries}=pool??{};if(!query||!Array.isArray(entries)||!entries.length||entries.length>12)return {query:query??'',hits:[],indexed:0};
 const check=()=>{signal?.throwIfAborted();if(performance.now()>=deadline-250)throw Error('Psyche deadline')};
 const vs=[];
 for(let i=0;i<entries.length;i+=4){check();const batch=entries.slice(i,i+4),v=await embed(batch.map(e=>'passage: '+e.text));if(v.length!==batch.length)throw Error('Psyche embedding count');vs.push(...v.map(normalizeEmbedding))}
 check();const q=normalizeEmbedding((await embed(['query: '+query]))[0]);
 const ranked=entries.map((e,i)=>({...e,similarity:cosine(q,vs[i])})).sort((a,b)=>b.similarity-a.similarity||a.id.localeCompare(b.id));
 const counts=new Map(),short=[];for(const e of ranked){const n=counts.get(e.group)??0;if(n>=2)continue;counts.set(e.group,n+1);short.push(e);if(short.length>=8)break;}
 if(short.length<2||new Set(short.map(e=>e.group)).size<2)return {query,hits:[],indexed:entries.length};
 check();const logits=await rerank(query,short.map(e=>e.text));signal?.throwIfAborted();if(logits.length!==short.length||logits.some(x=>!Number.isFinite(x)))throw Error('Psyche BGE score count');
 const scored=short.map((e,i)=>({...e,crossScore:logits[i]})).sort((a,b)=>b.crossScore-a.crossScore||b.similarity-a.similarity),winner=scored[0],other=scored.find(e=>e.group!==winner.group),gap=other?winner.crossScore-other.crossScore:0;
 // Same attributed arc may have different highest-scoring endpoints. Require
 // E5 and BGE agreement at the arc boundary, not a fabricated transition.
 const confirmed=winner.admissible&&ranked[0].group===winner.group&&winner.similarity>=.81&&winner.crossScore>=-3&&gap>=2.5;
 return {query,indexed:entries.length,evaluated:short.length,hits:confirmed?[{id:winner.id,source:winner.source,message:winner.message,digest:winner.digest,group:winner.group,similarity:winner.similarity,crossScore:winner.crossScore,gap}]:[]};
}
export function validPsycheSemanticHit(prepared,primary,episode,entities,linguistic){
 const q=String(primary??'').trim(),h=prepared?.query===q&&prepared.hits?.length===1?prepared.hits[0]:null;
 if(!h||!valid(episode)||h.id!==episode.id||h.source?.id!==episode.source.id||h.source?.hash!==episode.source.hash||h.message!==episode.message||h.group!==group(episode)||h.digest!==fingerprint(episode)||!Number.isFinite(h.similarity)||h.similarity<.81||h.similarity>1.00001||!Number.isFinite(h.crossScore)||h.crossScore< -3||!Number.isFinite(h.gap)||h.gap<2.5)return false;
 const local=prepareResonance(q,entities,linguistic);return !!local.participant(episode.owner).activeWindows?.length&&!psycheContextConflict(local,null,episode);
}
