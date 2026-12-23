// BM25F: field-normalized term frequencies, saturated once per term,
// with Robertson IDF across the eligible document corpus. Retrieval only.
const stop=new Set('the a an and or to of in on for at as is was were it he she they this that with from by had has have not but you your i we me my our be been are и в на с у о к по из за от до не что как он она они это был была было его её ее для но же то так'.split(' '));
export function bm25Tokens(text){return (String(text??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)??[]).filter(w=>w.length>=3&&w.length<=180&&!stop.has(w))}
const own=(obj,k)=>obj&&Object.hasOwn(obj,k)?obj[k]:undefined;
export const BM25_FIELDS=Object.freeze({body:{weight:1,b:.75},title:{weight:.7,b:.3}});
export function buildBm25Fields(documents,onlyTerms=null){
 const lengths={body:[],title:[]},postings={body:Object.create(null),title:Object.create(null)};
 for(const [i,doc] of documents.entries())for(const field of Object.keys(lengths)){
  const ts=bm25Tokens(doc[field]),tf=new Map();lengths[field].push(ts.length);
  for(const t of ts)if(!onlyTerms||onlyTerms.has(t))tf.set(t,(tf.get(t)??0)+1);
  for(const [t,n] of tf)(postings[field][t]??=[]).push([i,n]);
 }
 return {lengths,postings,count:documents.length};
}
export function validBm25Fields(index,count){
 return index?.count===count&&Object.keys(BM25_FIELDS).every(f=>Array.isArray(index.lengths?.[f])&&index.lengths[f].length===count&&index.lengths[f].every(n=>Number.isSafeInteger(n)&&n>=0)&&index.postings?.[f]&&typeof index.postings[f]==='object'&&!Array.isArray(index.postings[f]));
}
function corpusRanker(entries){
 const fields=Object.keys(BM25_FIELDS),total=entries.reduce((n,e)=>n+e.index.count,0);
 const avg=Object.fromEntries(fields.map(f=>[f,Math.max(1,entries.reduce((n,e)=>n+e.index.lengths[f].reduce((a,b)=>a+b,0),0)/Math.max(1,total))]));
 return term=>{
  const scores=new Map();if(!total)return scores;
  let df=0;const matches=[];
  for(const e of entries){
   const combined=new Map();
   for(const f of fields){
    const p=own(e.index.postings[f],term);if(!Array.isArray(p))continue;
    const {weight,b}=BM25_FIELDS[f];
    for(const pair of p){
     if(!Array.isArray(pair))continue;
     const [i,tf]=pair,len=e.index.lengths[f][i];
     if(!Number.isSafeInteger(i)||i<0||i>=e.index.count||!Number.isSafeInteger(tf)||tf<1||tf>len)continue;
     combined.set(i,(combined.get(i)??0)+weight*tf/(1-b+b*len/avg[f]));
    }
   }
   df+=combined.size;if(combined.size)matches.push([e.id,combined]);
  }
  if(!df)return scores;
  const idf=Math.log1p((total-df+.5)/(df+.5)),k1=1.2;
  for(const [id,combined] of matches){const out=new Map();scores.set(id,out);for(const [i,tf] of combined)out.set(i,idf*(k1+1)*tf/(k1+tf))}
  return scores;
 };
}
export function rankBm25Fields(entries,queryTerms){
 const scores=new Map(entries.map(e=>[e.id,new Map()])),rank=corpusRanker(entries);
 for(const term of [...new Set(queryTerms)].slice(0,64))for(const [id,values] of rank(term)){const dst=scores.get(id);for(const [i,s] of values)dst.set(i,(dst.get(i)??0)+s)}
 return scores;
}
// Saturating bounded contribution: preserves independent semantic evidence,
// and cannot authorize recall or alter canonical/mandatory memory.
export const bm25Bonus=score=>Number.isFinite(score)&&score>0?3*score/(score+2):0;
// Query alternatives compete within each anchor; synonyms never accumulate as
// independent matches. Raw literal groups preserve the original BM25 formula.
export function rankBm25Groups(entries,groups){
 const scores=new Map(entries.map(e=>[e.id,new Map()])),rank=corpusRanker(entries);
 for(const group of groups.slice(0,64)){
  const best=new Map();
  for(const [term,weight] of group){
   if(!(weight>0&&weight<=1))continue;
   const ranks=rank(term);
   for(const [id,rank] of ranks){let dst=best.get(id);if(!dst)best.set(id,dst=new Map());for(const [i,s] of rank)dst.set(i,Math.max(dst.get(i)??0,s*weight))}
  }
  for(const [id,rank] of best){const dst=scores.get(id);for(const [i,s] of rank)dst.set(i,(dst.get(i)??0)+s)}
 }
 return scores;
}
export function bm25DocumentScores(documents,query,groups=null){
 const terms=groups?[...new Set(groups.flatMap(g=>[...g.keys()]))]:[...new Set(bm25Tokens(query))].slice(0,64);
 if(!terms.length)return new Map();
 // Transient fact scoring keeps only query postings; full field lengths
 // still contribute to corpus normalization. No second persistent index.
 const index=buildBm25Fields(documents,new Set(terms)),rank=(groups?rankBm25Groups([{id:'corpus',index}],groups):rankBm25Fields([{id:'corpus',index}],terms)).get('corpus');
 return new Map(documents.map((d,i)=>[d.id,rank.get(i)??0]));
}
