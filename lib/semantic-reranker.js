import {discardLocalResponse} from './local-model-http.js';
// Experimental local cross-encoder retrieval. Only already verified index
// entries may be evaluated. Scores are raw logits, not probabilities.
import {createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
export async function localRerank(query,documents,{signal}={}){
 const response=await fetch('http://127.0.0.1:18766/reranking',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,documents,top_n:documents.length}),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)});
 if(!response.ok){discardLocalResponse(response);throw Error('Local reranker HTTP '+response.status)}
 const results=(await response.json()).results;
 if(!Array.isArray(results)||results.length!==documents.length)throw Error('Invalid reranker result count');
 const scores=new Array(documents.length),seen=new Set();
 for(const r of results){
  if(!Number.isInteger(r.index)||r.index<0||r.index>=documents.length||seen.has(r.index)||!Number.isFinite(r.relevance_score))throw Error('Invalid reranker result');
  seen.add(r.index);scores[r.index]=r.relevance_score;
 }
 return scores;
}
export async function rerankDense(result,records,{rerank=localRerank,limit=48}={}){
 const query=result.query,ranked=result.ranked??[];
 if(!query.trim())return {...result,hits:[],crossRanked:[],crossEvaluated:0};
 const verified=h=>{
  const text=records.get(h.id)?.text;return typeof text==='string'&&digest(text)===h.digest;
 };
 const ordinary=ranked.slice(0,limit).filter(verified),ordinaryIds=new Set(ordinary.map(h=>h.id));
 // Identical public event templates, sometimes with trailing record numbers, can monopolize
 // a finite BGE window. Diversify only under actual crowding, only for
 // unnumbered queries, and never collapse restricted or stateful records.
 // Real numbers in event prose (parcel number, date, quantity) remain distinct.
 // This changes candidate evaluation, never stored assertions or permissions.
 const template=h=>{
  const f=records.get(h.id);
  if(f.kind!=='genesis'||f.hidden||f.knows?.length||f.unconfirmedKnows?.length||f.uncertainty||f.slot||f.due||f.lifecycle||f.historyOnly||f.sourceMode||f.category!=='event'||f.scope!=='current'||/\p{N}/u.test(query))return 'id:'+h.id;
  return 'template:'+f.text.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim().replace(/([.!?]\s+)(?:entry|record|register|log entry|запись|строка)\s+\p{N}+[.]?$/u,'$1').trim();
 };
 const count=new Map();for(const h of ordinary){const k=template(h);count.set(k,(count.get(k)??0)+1)}
 const diversified=ordinary.length>=8&&Math.max(0,...count.values())>=ordinary.length/2;
 const candidates=(()=>{
  if(!diversified)return ordinary;
  const counts=new Map(),selected=[];
  for(const h of ranked){
   if(!verified(h))continue;
   const key=template(h),n=counts.get(key)??0;
   if(n>=2)continue;
   counts.set(key,n+1);selected.push(h);
   if(selected.length>=limit)break;
  }
  return selected;
 })();
 const scored=[];
 // Short pairs fit the configured 1024-token context. Long records are
 // skipped rather than silently truncating the assertion being ranked.
 const cue=Array.from(query);
 if(cue.length>600)return {...result,hits:[],crossRanked:[],crossEvaluated:0,crossSkipped:'long-query'};
 const eligible=candidates.filter(h=>Array.from(records.get(h.id).text).length<=600);
 for(let i=0;i<eligible.length;i+=8){
  const batch=eligible.slice(i,i+8),scores=await rerank(query,batch.map(h=>records.get(h.id).text));
  if(scores.length!==batch.length||scores.some(x=>!Number.isFinite(x)))throw Error('Invalid reranker scores');
  batch.forEach((h,j)=>scored.push({...h,crossScore:scores[j]}));
 }
 scored.sort((a,b)=>b.crossScore-a.crossScore||b.similarity-a.similarity||a.id.localeCompare(b.id));
 const top=scored[0]?.crossScore??0,median=scored[Math.floor(scored.length/2)]?.crossScore??0;
 // Predeclared experimental admission policy, not calibrated probabilities.
 // A flat score distribution abstains rather than forcing eight matches.
 // Stronger independent contrast is required for candidates brought in
 // from outside the normal window (same 2-logit margin as agreement).
 const hits=top-median>=.5?scored.slice(0,8).filter(h=>top-h.crossScore<=3&&h.crossScore-median>=(diversified&&!ordinaryIds.has(h.id)?2:.5)).map((h,i)=>({...h,view:'cross',rank:i+1,score:Math.max(3,9-i*.7)})):[];
 return {...result,hits,crossRanked:scored,crossEvaluated:scored.length,crossSkippedCount:candidates.length-eligible.length};
}


// Intuition: experimental two-stage retrieval. Stop early only on strong
// independent agreement; otherwise widen to the configured reference pool.
// Preserve a small, high-contrast E5 lane instead of granting BGE a veto.
export async function rerankIntuition(result,records,{rerank=localRerank,limit=24,first=8}={}){
 if(!Number.isInteger(limit)||limit<2||limit>48||!Number.isInteger(first)||first<2)throw Error('Invalid Intuition shortlist');
 const ranked=result.ranked??[],memo=new Map();
 const cached=async(q,docs)=>{
  const missing=[...new Set(docs.filter(d=>!memo.has(d)))];
  if(missing.length){
   const values=await rerank(q,missing);
   if(!Array.isArray(values)||values.length!==missing.length||values.some(v=>!Number.isFinite(v)))throw Error('Invalid reranker scores');
   missing.forEach((d,i)=>memo.set(d,values[i]));
  }
  return docs.map(d=>memo.get(d));
 };
 const reference=ranked.slice(8,32).map(h=>h.similarity).filter(Number.isFinite).sort((a,b)=>a-b);
 const median=reference.length?reference[Math.floor(reference.length/2)]:null;
 const strong=(result.hits??[]).filter(h=>Number.isInteger(h.rank)&&h.rank<=3&&h.similarity>=.77&&median!==null&&h.similarity-median>=.02&&typeof records.get(h.id)?.text==='string'&&digest(records.get(h.id).text)===h.digest).slice(0,2);
 let out=await rerankDense(result,records,{rerank:cached,limit:Math.min(first,limit)}),stage='narrow';
 const a=out.crossRanked?.[0],b=out.crossRanked?.[1];
 const agreed=strong.length>0&&strong[0].id===ranked[0]?.id&&a?.id===strong[0].id&&out.hits.some(h=>h.id===a.id)&&b&&a.crossScore-b.crossScore>=2&&out.crossEvaluated>=4;
 if(!out.crossSkipped&&!agreed&&limit>first&&ranked.length>first){
  out=await rerankDense(result,records,{rerank:cached,limit});stage='wide';
 }else if(out.crossSkipped)stage='e5-only';
 // A reserve of two existing E5 admissions. No weaker cosine is promoted;
 // no repeated facts; total dense admissions remain bounded to eight.
 const rescued=strong.filter(h=>!out.hits.some(x=>x.id===h.id));
 const preserved=rescued.map(h=>h.id),strongIds=new Set(strong.map(h=>h.id));
 const hits=[...out.hits];
 while(hits.length+rescued.length>8){
  const at=hits.findLastIndex(h=>!strongIds.has(h.id));
  if(at<0)break;
  hits.splice(at,1);
 }
 hits.push(...rescued.map(h=>({...h,view:'fact',score:Math.min(7,h.score)})));
 const ordered=hits.map((h,i)=>({...h,rank:i+1}));
 return {...out,hits:ordered,crossEvaluated:out.crossEvaluated,intuition:{stage,agreed:!!agreed,uniquePairs:memo.size,preserved,first:Math.min(first,limit),limit}};
}


// Synergy is an independent experiment against fixed-24 Cognition.
// Do not evict any admitted cross-encoder hit to reserve an E5 slot.
// Additional high-contrast E5 hits enter ordinary budget competition, not
// the eight-position foreground reservation. No raw score fusion.
export async function rerankSynergy(result,records,{rerank=localRerank,limit=24}={}){
 if(!Number.isInteger(limit)||limit<2||limit>48)throw Error('Invalid Synergy shortlist');
 const out=await rerankDense(result,records,{rerank,limit});
 const ranked=result.ranked??[],neighbors=ranked.slice(8,32).map(h=>h.similarity).filter(Number.isFinite).sort((a,b)=>a-b);
 const reference=neighbors.length?neighbors[Math.floor(neighbors.length/2)]:null;
 const crossIds=new Set(out.hits.map(h=>h.id)),added=[],seen=new Set(crossIds);
 if(result.query.trim()&&reference!==null)for(const h of result.hits??[]){
  if(added.length===2)break;
  const current=records.get(h.id)?.text;
  if(seen.has(h.id)||!Number.isInteger(h.rank)||h.rank<1||h.rank>3||!Number.isFinite(h.similarity)||h.similarity<.77||h.similarity-reference<.02||!Number.isFinite(h.score)||h.score<=0||typeof current!=='string'||digest(current)!==h.digest)continue;
  added.push({...h,view:'fact',rank:9+added.length,score:Math.min(5,h.score)});seen.add(h.id);
 }
 return {...out,hits:[...out.hits,...added],synergy:{crossAdmitted:out.hits.length,additionalE5:added.map(h=>h.id),reference,limit}};
}

// The same confidence and agreement criteria used by Intuition. A clear
// independent E5/BGE consensus needs no expensive wider scan.
export function synergyAgreement(result,reviewed){
 const ranked=result.ranked??[],neighbors=ranked.slice(8,32).map(h=>h.similarity).filter(Number.isFinite).sort((a,b)=>a-b);
 const reference=neighbors.length?neighbors[Math.floor(neighbors.length/2)]:null;
 const top=ranked[0],a=reviewed.crossRanked?.[0],b=reviewed.crossRanked?.[1];
 return !!(top&&a&&b&&reference!==null&&top.similarity>=.77&&top.similarity-reference>=.02&&top.id===a.id&&(reviewed.hits??[]).some(h=>h.id===a.id&&h.view==='cross')&&a.crossScore-b.crossScore>=2&&reviewed.crossEvaluated>=4);
}

// Rank preservation is not a second retrieval lane. In compound questions,
// an E5/BGE agreement on identity may differ in rank between subtopics.
// Keep the better verified priority for already-admitted hits only; never
// add an E5-only candidate, change its score, or reuse a stale digest.
export function preserveAgreedRanks(selected,prior){
 const byId=new Map(prior.map(h=>[h.id,h]));let promoted=0;
 const hits=selected.map(h=>{const p=byId.get(h.id);if(!h.foreground||!p||p.digest!==h.digest||!Number.isInteger(p.rank)||p.rank<1||p.rank>8||!Number.isInteger(h.rank)||p.rank>=h.rank)return h;promoted++;return {...h,rank:p.rank};});
 return {hits,promoted};
}
