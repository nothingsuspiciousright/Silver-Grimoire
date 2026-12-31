// Request-local only: reuse exact ordered query batches, never passages or
// a query from another compile. A failed or cancelled stage cannot publish
// a memo entry. Keep independent stage deadlines even on memory hits.
function usableVector(v){
 if(!Array.isArray(v)||v.length!==384||!v.every(Number.isFinite))return false;
 const norm=Math.hypot(...v);return Number.isFinite(norm)&&norm>0;
}
export function createQueryEmbeddingMemo(embed,{signal,limit=24}={}){
 const entries=new Map(),cap=Math.max(0,Math.min(32,Number.isSafeInteger(limit)?limit:24));
 return async (texts,requestSignal=signal)=>{
  const check=()=>{signal?.throwIfAborted();requestSignal?.throwIfAborted()};
  check();
  // Preserve the actual batch shape/order. Do not mix or split model work
  // merely to obtain a hit, and bound private text retained by the memo.
  const key=cap&&Array.isArray(texts)&&texts.length>=1&&texts.length<=8&&texts.every(t=>typeof t==='string'&&t.startsWith('query: ')&&t.length<=2048)?JSON.stringify(texts):null;
  if(key!==null&&entries.has(key)){
   const value=entries.get(key);entries.delete(key);entries.set(key,value);
   check();return value.map(v=>v.slice());
  }
  const value=await embed(texts,{signal:requestSignal});check();
  if(key!==null&&Array.isArray(value)&&value.length===texts.length&&value.every(usableVector)){
   entries.set(key,value.map(v=>v.slice()));
   while(entries.size>cap)entries.delete(entries.keys().next().value);
  }
  return value;
 };
}
