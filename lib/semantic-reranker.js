// Experimental local cross-encoder retrieval. Only already verified index
// entries may be evaluated. Scores are raw logits, not probabilities.
import {createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
export async function localRerank(query,documents){
 const response=await fetch('http://127.0.0.1:18766/reranking',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,documents,top_n:documents.length}),signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error('Local reranker HTTP '+response.status);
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
 const candidates=ranked.slice(0,limit).filter(h=>{
  const text=records.get(h.id)?.text;return typeof text==='string'&&digest(text)===h.digest;
 });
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
 const hits=top-median>=.5?scored.slice(0,8).filter(h=>top-h.crossScore<=3&&h.crossScore-median>=.5).map((h,i)=>({...h,view:'cross',rank:i+1,score:Math.max(3,9-i*.7)})):[];
 return {...result,hits,crossRanked:scored,crossEvaluated:scored.length,crossSkippedCount:candidates.length-eligible.length};
}
