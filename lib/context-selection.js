// Select only requested source positions from a pinned revision. The
// fallback keeps older narrative adapters and test fixtures compatible.
export async function* contextSelection(narrative,id,revision,{from=0,to,indices,signal}={}){
 if(typeof narrative.contextSelection==='function'){
  yield* narrative.contextSelection(id,revision,{from,to,indices,signal});return;
 }
 const selected=indices?new Set(indices):null,end=selected?(indices.length?indices.at(-1)+1:0):to;
 if(end===0)return;
 let index=0;
 for await(const row of narrative.contextRows(id,revision)){
  signal?.throwIfAborted();
  const i=index++;
  if(i>=end)break;
  if(selected?selected.has(i):i>=from)yield {index:i,row};
  if(i+1===end)break;
 }
}
