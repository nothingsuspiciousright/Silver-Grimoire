import {discardLocalResponse} from './local-model-http.js';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {originalArchiveDenseRows} from './memory-core.js';
import {localModelKey} from './semantic-cache.js';
import {normalizeEmbedding} from './semantic-resonance.js';
import {warmOriginalSemanticIndex} from './original-semantic-index.js';
// Separate isolated runtime; bounded model calls, never a provider endpoint.
export async function warmOriginalIndexInput(input,{cacheDir=join(homedir(),'.cache','starlight-resonance'),timeout=7000,identify=localModelKey,embed=null}={}){
 const signal=AbortSignal.timeout(timeout);
 const local=embed??(async texts=>{
  const response=await fetch('http://127.0.0.1:18765/v1/embeddings',{method:'POST',redirect:'error',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'multilingual-e5-small',input:texts})});
  if(!response.ok){discardLocalResponse(response);throw Error('Local E5 unavailable')}const data=(await response.json()).data;
  if(!Array.isArray(data)||data.length!==texts.length)throw Error('Original E5 count');
  const ordered=[...data].sort((a,b)=>a.index-b.index);
  if(ordered.some((x,i)=>x.index!==i))throw Error('Original E5 order');
  return ordered.map(x=>normalizeEmbedding(x.embedding));
 });
 const guarded=async texts=>{signal.throwIfAborted();const v=await local(texts);signal.throwIfAborted();return v};
 const catalog=originalArchiveDenseRows(input.memory,input.rows,{replacementPending:input.replacementPending===true});
 if(!catalog.rows.length)return {state:'complete',rows:0,indexed:0,passages:0,added:0};
 const modelKey=await identify({signal,embed:guarded});
 // The bounded child is cancelled on actual foreground HTTP work. Each
 // completed batch is atomic; the next slice starts from disk.
 return warmOriginalSemanticIndex(catalog,{cacheDir,story:input.semanticStory,modelKey,embed:guarded,signal,limit:64});
}
