import {discardLocalResponse} from './local-model-http.js';
// Experimental, projection-only dense retrieval. No cloud endpoints, API
// credentials, memory mutation or new assertions. E5 prefixes are mandatory.
import {createHash} from 'node:crypto';
import {evidenceRowMap,verifyEvidenceBundle} from './evidence-sources.js';
import {primaryProse} from './audit-source-packet.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
const DIM=384;
export function normalizeEmbedding(v){
 if(!Array.isArray(v)||v.length!==DIM||v.some(x=>!Number.isFinite(x)))throw Error('Expected finite 384-dimensional E5 embedding');
 const norm=Math.hypot(...v);if(!Number.isFinite(norm)||norm===0)throw Error('Invalid embedding norm');
 return v.map(x=>x/norm);
}
export function cosine(a,b){return a.reduce((sum,x,i)=>sum+x*b[i],0)}
export function rankDense(queryVector,documents,{limit=8,minScore=.75,maxGap=.06}={}){
 const q=normalizeEmbedding(queryVector),ranked=[];
 for(const doc of documents){
  if(!doc.vectors?.length)continue;
  const similarity=Math.max(...doc.vectors.map(v=>cosine(q,v)));
  if(Number.isFinite(similarity))ranked.push({id:doc.id,digest:doc.digest,similarity});
 }
 ranked.sort((a,b)=>b.similarity-a.similarity||a.id.localeCompare(b.id));
 const top=ranked[0]?.similarity??0;
 const hits=ranked.slice(0,limit).filter(x=>x.similarity>=minScore&&top-x.similarity<=maxGap).map((x,i)=>({...x,rank:i+1,score:Math.max(3,9-i*.7)}));
 return {ranked,hits};
}
export function denseHit(prepared,query,id,text){
 const dense=prepared?.dense;
 if(!dense||dense.query!==query||!Array.isArray(dense.hits))return null;
 const hit=dense.hits.find(x=>x.id===id);
 if(!hit||hit.digest!==digest(text)||!Number.isFinite(hit.score)||hit.score<=0||hit.score>9||!Number.isFinite(hit.similarity)||hit.similarity>1.00001||hit.similarity< -1.00001||(hit.view==='cross'?!Number.isFinite(hit.crossScore):hit.similarity<.75))return null;
 return hit;
}
const endpoint='http://127.0.0.1:18765/v1/embeddings';
export async function localE5(inputs,{signal}={}){
 const res=await fetch(endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'multilingual-e5-small',input:inputs}),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)});
 if(!res.ok){discardLocalResponse(res);throw Error('Local E5 endpoint HTTP '+res.status)}
 const data=(await res.json()).data;
 if(!Array.isArray(data)||data.length!==inputs.length)throw Error('Invalid E5 response count');
 const ordered=[...data].sort((a,b)=>a.index-b.index);
 if(ordered.some((x,i)=>x.index!==i))throw Error('Invalid E5 response order');
 return ordered.map(x=>normalizeEmbedding(x.embedding));
}
function chunks(s){
 const a=Array.from(s),out=[];
 for(let i=0;i<a.length;i+=480){out.push(a.slice(i,i+600).join(''));if(i+600>=a.length)break;}
 return out;
}
export async function buildDenseIndex(state,rows,{embed=localE5,onProgress=()=>{},includeSources=false,baseIndex=null}={}){
 const map=evidenceRowMap(rows),docs=[],jobs=[],base=new Map((baseIndex??[]).map(d=>[d.id,d]));
 for(const f of state.facts??[]){
  if(!f?.id||!['genesis','anima'].includes(f.kind)||typeof f.text!=='string'||!f.text.trim())continue;
  const verified=verifyEvidenceBundle(f,map,{legacyQuoteOptional:true});
  if(!verified)continue;
  const doc={id:f.id,digest:digest(f.text),vectors:[],...(includeSources?{sourceVectors:[]}:{})};docs.push(doc);
  const previous=base.get(f.id);
  if(previous?.digest===doc.digest&&previous.vectors?.length)doc.vectors=[...previous.vectors];
  else for(const text of chunks(f.text))jobs.push({target:doc.vectors,text:'passage: '+text});
  if(includeSources){
   // Only exact verified quotations in the original prose. Never take a
   // neighboring event, recap, generated clue, or the entire source row.
   const seen=new Set([f.text.trim()]);
   for(const v of verified){
    const quote=typeof v.quote==='string'?v.quote.trim():'';
    if(quote.length<12||!primaryProse(map.get(v.source.id)?.row).includes(quote)||seen.has(quote))continue;
    seen.add(quote);
    for(const text of chunks(quote))jobs.push({target:doc.sourceVectors,text:'passage: '+text});
   }
  }
 }
 for(let i=0;i<jobs.length;i+=4){
  const batch=jobs.slice(i,i+4),vectors=await embed(batch.map(j=>j.text));
  if(vectors.length!==batch.length)throw Error('Embedding count mismatch');
  for(let k=0;k<batch.length;k++)batch[k].target.push(normalizeEmbedding(vectors[k]));
  onProgress(Math.min(i+batch.length,jobs.length),jobs.length);
 }
 return docs;
}
export async function prepareDense(query,index,{embed=localE5}={}){
 if(!query.trim())return {query,hits:[],ranked:[]};
 const vectors=await embed(chunks(query).map(s=>'query: '+s));
 return rankDenseViews(query,index,vectors);
}
function rankDenseViews(query,index,vectors){
 const all=new Map();
 for(const v of vectors)for(const hit of rankDense(v,index).ranked){
  if(!all.has(hit.id)||all.get(hit.id).similarity<hit.similarity)all.set(hit.id,hit);
 }
 const ranked=[...all.values()].sort((a,b)=>b.similarity-a.similarity||a.id.localeCompare(b.id)),top=ranked[0]?.similarity??0;
 return {query,ranked,hits:ranked.slice(0,8).filter(h=>h.similarity>=.75&&top-h.similarity<=.06).map((h,i)=>({...h,rank:i+1,score:Math.max(3,9-i*.7)}))};
}

/** Keep an explicit current cue independent of the observed scene. Historical
 * hints already supplied by Focus are not embedded again as fresh evidence.
 * The compiled query remains the binding for every hint. */
export async function prepareDenseHarmony(query,index,{primary='',background=[],embed=localE5,prepare=prepareDense}={}){
 const cue=String(primary).trim(),contexts=[...new Set(background.map(s=>String(s).trim()).filter(s=>s&&s!==cue))].slice(0,3);
 const foreground=cue?await prepare(cue,index,{embed}):null;
 const other=contexts.length?await prepare(contexts.join('\n'),index,{embed}):null;
 const hits=new Map();
 // Keep the independent foreground shortlist. Do not compare its raw
 // cosine values to those of an unrelated scene or average them away.
 for(const h of foreground?.hits??[])hits.set(h.id,{...h,foreground:true});
 for(const h of (other?.hits??[]).slice(0,3))if(!hits.has(h.id))hits.set(h.id,{...h,score:Math.min(4,h.score),foreground:false});
 return {query,hits:[...hits.values()],ranked:foreground?.ranked??other?.ranked??[],sourceRanked:foreground?.sourceRanked??other?.sourceRanked??[],foregroundIds:(foreground?.hits??[]).map(h=>h.id),backgroundIds:(other?.hits??[]).slice(0,3).map(h=>h.id),foregroundReference:foreground?.contrastReference??null,backgroundReference:other?.contrastReference??null,foregroundCount:foreground?.hits.length??0,backgroundCount:[...hits.values()].filter(h=>!h.foreground).length};
}

/** Experimental precision filter. A high cosine alone is not evidence of
 * specificity: demand contrast against the surrounding retrieval neighborhood.
 * No benchmark IDs, expected answers, or negative-control strings are used.
 * Keep the original ranking for evaluation and abstain on flat distributions.
 */
export function contrastDense(result,{limit=8,minScore=.75,minContrast=.012,maxGap=.06}={}){
 const ranked=result.ranked??[],top=ranked[0]?.similarity??0;
 const neighborhood=ranked.slice(8,32).map(h=>h.similarity).filter(Number.isFinite).sort((a,b)=>a-b);
 const reference=neighborhood.length?neighborhood[Math.floor(neighborhood.length/2)]:null;
 const hits=ranked.slice(0,limit).filter(h=>h.similarity>=minScore&&top-h.similarity<=maxGap&&(reference===null||h.similarity-reference>=minContrast)).map((h,i)=>({...h,rank:i+1,score:Math.max(3,9-i*.7),contrast:reference===null?null:h.similarity-reference}));
 return {...result,hits,contrastReference:reference,abstained:!hits.length};
}
export async function prepareDensePrecision(query,index,{embed=localE5,prepare=prepareDense}={}){
 return contrastDense(await prepare(query,index,{embed}));
}

/** Independent exact-evidence lane. The canonical fact remains the only
 * deliverable; quotations are local search keys, never new assertions.
 * Preserve existing fact admissions and bound extra evidence-only matches. */
export function fuseEvidenceViews(facts,sources){
 const hits=new Map((facts.hits??[]).map(h=>[h.id,{...h,view:'fact'}]));
 const rankedSources=sources.ranked??[],top=rankedSources[0]?.similarity??0;
 const sourceCandidates=rankedSources.slice(0,5).filter(h=>h.similarity>=.75&&top-h.similarity<=.045);
 let added=0;
 for(const [i,h] of sourceCandidates.entries()){
  const old=hits.get(h.id),sourceRank=rankedSources.indexOf(h)+1;
  if(old){hits.set(h.id,{...old,view:'both',sourceRank,sourceSimilarity:h.similarity,score:Math.min(9,old.score+1)});continue;}
  if(added>=3)continue;
  hits.set(h.id,{...h,rank:sourceRank,sourceRank,sourceSimilarity:h.similarity,view:'source',score:Math.max(3,6-i*.5)});added++;
 }
 return {...facts,hits:[...hits.values()],sourceRanked:rankedSources,sourceOnlyAdded:added};
}
export async function prepareDenseMapping(query,index,{embed=localE5}={}){
 if(!query.trim())return {query,hits:[],ranked:[],sourceRanked:[],sourceOnlyAdded:0};
 const vectors=await embed(chunks(query).map(s=>'query: '+s));
 const facts=rankDenseViews(query,index,vectors);
 const sources=rankDenseViews(query,index.filter(d=>d.sourceVectors?.length).map(d=>({id:d.id,digest:d.digest,vectors:d.sourceVectors})),vectors);
 return fuseEvidenceViews(facts,sources);
}
