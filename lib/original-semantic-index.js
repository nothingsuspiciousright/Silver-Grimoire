// Disposable, story-local original-source vectors. The disk contains only
// selected-source identities, exact UTF-16 offsets, passage digests and
// quantized embeddings. Every retrieved passage is reconstructed from the
// current verified source; the cache is never a knowledge record.
import {readFile,writeFile,mkdir,rename,rm,stat,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {normalizeEmbedding} from './semantic-resonance.js';
import {originalDensePassages,originalDenseCueSupport,originalDenseNeedsDialogueExpansion,originalDialogueSearchView} from './original-archive-recall.js';
const schema=1,dimension=384,blockSize=48,maxBlockBytes=2*1024*1024,maxRows=20000,maxPassages=48;
const digest=t=>createHash('sha256').update(t).digest('hex');
const validKey=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const refKey=r=>JSON.stringify([r.id,r.hash]);
// The v1 passage sequence stays a prefix. Old complete rows with long
// safe dialogue need only append missing vectors in the idle worker.
const completeFor=(row,record)=>record?.complete===true&&(record.dialogueVersion===1||!originalDenseNeedsDialogueExpansion(row));
function pack(v){
 const normalized=normalizeEmbedding(v),max=Math.max(...normalized.map(Math.abs));
 if(!max)throw Error('Zero original embedding');
 const bytes=Buffer.alloc(dimension);
 for(let i=0;i<dimension;i++)bytes.writeInt8(Math.max(-127,Math.min(127,Math.round(normalized[i]/max*127))),i);
 return bytes.toString('base64');
}
function similarity(q,encoded){
 if(typeof encoded!=='string'||encoded.length!==512)return null;
 const bytes=Buffer.from(encoded,'base64');if(bytes.length!==dimension)return null;const v=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length);
 let dot=0,norm=0;for(let i=0;i<dimension;i++){const w=v[i];dot+=q[i]*w;norm+=w*w}
 return norm?dot/Math.sqrt(norm):null;
}
function validEntry(e){
 return Number.isInteger(e?.from)&&Number.isInteger(e.to)&&e.from>=0&&e.to>e.from&&e.to-e.from<=620&&validKey(e.digest)&&typeof e.vector==='string'&&e.vector.length===512;
}
async function readBlock(file,modelKey,signal){
 signal?.throwIfAborted();
 try{
  const s=await stat(file);if(!s.isFile()||s.size>maxBlockBytes)return new Map();
  const v=JSON.parse(await readFile(file,{encoding:'utf8',signal}));signal?.throwIfAborted();
  if(v.schema!==schema||v.modelKey!==modelKey||!Array.isArray(v.rows)||v.rows.length>blockSize||v.checksum!==digest(JSON.stringify(v.rows)))return new Map();
  const out=new Map();for(const r of v.rows){
   if(typeof r?.key!=='string'||r.key.length>512||typeof r.complete!=='boolean'||!Array.isArray(r.entries)||r.entries.length>maxPassages||r.entries.some(e=>!validEntry(e)))continue;
   out.set(r.key,r);
  }signal?.throwIfAborted();return out;
 }catch{signal?.throwIfAborted();return new Map()}
}
async function saveBlock(dir,file,modelKey,rows,signal){
 signal?.throwIfAborted();const entries=[...rows.values()],body=JSON.stringify({schema,modelKey,rows:entries,checksum:digest(JSON.stringify(entries))});
 if(Buffer.byteLength(body)>maxBlockBytes)throw Error('Original index shard too large');
 await mkdir(dir,{recursive:true,mode:0o700});signal?.throwIfAborted();const tmp=file+'.'+randomUUID()+'.tmp';
 try{await writeFile(tmp,body,{flag:'wx',mode:0o600,signal});signal?.throwIfAborted();await rename(tmp,file)}finally{await rm(tmp,{force:true});}
}
function groups(catalog){
 const blocks=new Map();
 for(const row of catalog.rows.slice(0,maxRows)){
  if(!row?.ref||typeof row.ref.id!=='string'||typeof row.ref.hash!=='string'||refKey(row.ref).length>512)continue;
  const block=Math.floor(row.index/blockSize);const list=blocks.get(block)??[];
  list.push(row);blocks.set(block,list);
 }
 return blocks;
}
function location(cacheDir,story,modelKey){
 if(typeof cacheDir!=='string'||!(/^[a-f0-9]{32}$/u.test(story??''))||!validKey(modelKey))return null;
 return join(cacheDir,story+'-original-semantic-v1');
}
// A cold story has no original vectors to query. Avoid rebuilding the
// full source catalog or requesting an embedding merely to discover an
// absent index. Existing shard contents are still validated by search.
export async function hasOriginalSemanticIndex({cacheDir,story,modelKey}){
 const dir=location(cacheDir,story,modelKey);if(!dir)return false;
 try{return (await readdir(dir,{withFileTypes:true})).some(e=>e.isFile()&&/^\d+\.json$/u.test(e.name))}catch{return false}
}
// Each call can commit a small increment. An interrupted batch never
// publishes guessed vectors; earlier completed batches remain reusable.
// Work advances by least-covered block, rather than building the entire
// oldest volume before touching distant later scenes.
export async function warmOriginalSemanticIndex(catalog,{cacheDir,story,modelKey,embed,signal,limit=64}){
 const dir=location(cacheDir,story,modelKey),blocks=groups(catalog);
 if(!dir)return {state:'unavailable',rows:catalog.rows.length,indexed:0,passages:0,added:0};
 const stats={state:'partial',rows:catalog.rows.length,indexed:0,passages:0,added:0,partial:catalog.partial===true||catalog.rows.length>maxRows};
 const pending=[];
 for(const [block,sourceRows] of blocks){
  signal?.throwIfAborted();const file=join(dir,block+'.json'),old=await readBlock(file,modelKey,signal),records=new Map();
  for(const row of sourceRows){
   const item=old.get(refKey(row.ref));if(!item)continue;records.set(item.key,item);stats.passages+=item.entries.length;if(completeFor(row,item))stats.indexed++;
  }
  const count=sourceRows.filter(row=>completeFor(row,records.get(refKey(row.ref)))).length;
  if(count<sourceRows.length)pending.push({block,file,sourceRows,records,count});
 }
 pending.sort((a,b)=>a.count/a.sourceRows.length-b.count/b.sourceRows.length||a.block-b.block);
 let remaining=Math.max(0,Math.min(128,Number.isInteger(limit)?limit:64));
 for(const item of pending){
  if(!remaining)break;
  // At most one source row from each block in this pass.
  const row=item.sourceRows.find(r=>!completeFor(r,item.records.get(refKey(r.ref))));if(!row)continue;
  const key=refKey(row.ref),passages=originalDensePassages(row);
  let record=item.records.get(key);
  if(!record||record.entries.some((e,i)=>e.digest!==passages[i]?.digest||e.from!==passages[i]?.from||e.to!==passages[i]?.to)){record={key,complete:false,entries:[]};item.records.set(key,record)}
  record.dialogueVersion=1;record.complete=false;
  let at=record.entries.length;
  if(!passages.length||at===passages.length){record.complete=true;item.records.set(key,record);await saveBlock(dir,item.file,modelKey,item.records,signal);stats.indexed++;continue}
  while(at<passages.length&&remaining>0){
   signal?.throwIfAborted();const batch=passages.slice(at,at+Math.min(8,remaining));
   const vectors=await embed(batch.map(p=>'passage: '+p.text.replaceAll('\u2800',' ')));
   signal?.throwIfAborted();
   if(!Array.isArray(vectors)||vectors.length!==batch.length)throw Error('Original index vector count mismatch');
   const entries=batch.map((p,i)=>({from:p.from,to:p.to,digest:p.digest,vector:pack(vectors[i])}));
   record.entries.push(...entries);at+=entries.length;remaining-=entries.length;record.complete=at===passages.length;
   item.records.set(key,record);await saveBlock(dir,item.file,modelKey,item.records,signal);
   stats.passages+=entries.length;stats.added+=entries.length;if(record.complete)stats.indexed++;
  }
 }
 stats.state=stats.indexed===Math.min(stats.rows,maxRows)?'complete':'partial';return stats;
}
// Rank only currently valid rows. A matching hash is checked again against
// exact original text before the passage can reach the local reranker.
export async function searchOriginalSemanticIndex(catalog,query,{cacheDir,story,modelKey,embed,rerank,signal,limit=24}){
 const dir=location(cacheDir,story,modelKey),empty={query,hits:[],widening:{state:'not-attempted',candidates:0},coverage:{rows:catalog.rows.length,indexed:0,passages:0,partial:catalog.partial===true||catalog.rows.length>maxRows}};
 if(!dir||!query.trim()||query.length>600)return empty;
 const blocks=groups(catalog),coverage=empty.coverage,best=[],dialogueRows=[],explicit=/[?？]/u.test(query);
 let q=null;
 for(const [block,sourceRows] of blocks){
  signal?.throwIfAborted();const old=await readBlock(join(dir,block+'.json'),modelKey,signal);
  for(const row of sourceRows){
   const r=old.get(refKey(row.ref));if(!r||!r.entries.length&&!r.complete)continue;
   if(completeFor(row,r))coverage.indexed++;coverage.passages+=r.entries.length;if(!r.entries.length)continue;
   if(!q){q=normalizeEmbedding((await embed(['query: '+query]))[0]);signal?.throwIfAborted()}
   if(explicit&&r.dialogueVersion===1&&dialogueRows.length<2000&&originalDenseNeedsDialogueExpansion(row))dialogueRows.push({row,entries:r.entries});
   const ranked=[];
   for(const entry of r.entries){
    const score=similarity(q,entry.vector);if(score===null||score<.68)continue;
    ranked.push({row,entry,similarity:score});
   }
   ranked.sort((a,b)=>b.similarity-a.similarity||a.entry.from-b.entry.from);
   best.push(...ranked.slice(0,2));
   best.sort((a,b)=>b.similarity-a.similarity||a.row.index-b.row.index||a.entry.from-b.entry.from);
   if(best.length>limit*2)best.length=limit*2;
  }
 }
 if(!best.length)return empty;
 const first=best[0].similarity,verified=new Map();
 if(first<.80)return empty;
 const rowScores=[...new Map(best.slice().reverse().map(h=>[h.row.index,h.similarity])).values()].sort((a,b)=>b-a);
 const comparisonRows=new Set(best.slice(0,12).map(x=>x.row.index));
 const verify=x=>{let spans=verified.get(x.row.index);if(!spans){spans=originalDensePassages(x.row);verified.set(x.row.index,spans)}const span=spans.find(p=>p.from===x.entry.from&&p.to===x.entry.to&&p.digest===x.entry.digest);if(!span)return false;x.text=span.text;return true};
 const short=[],scored=[];
 for(const x of best){if(short.length>=Math.min(limit,8))break;if(x.similarity<Math.max(.76,first-.065)&&!comparisonRows.has(x.row.index))continue;if(verify(x))short.push(x)}
 for(let i=0;i<short.length;i+=8){
  signal?.throwIfAborted();const batch=short.slice(i,i+8),v=await rerank(query,batch.map(p=>p.text.replaceAll('\u2800',' ')));
  if(!Array.isArray(v)||v.length!==batch.length||v.some(x=>!Number.isFinite(x)))throw Error('Original index reranker count');
  batch.forEach((p,j)=>scored.push({...p,crossScore:v[j],e5Rank:i+j+1}));
 }
 signal?.throwIfAborted();scored.sort((a,b)=>b.crossScore-a.crossScore||b.similarity-a.similarity);
 const top=scored[0]?.crossScore,median=scored[Math.floor(scored.length/2)]?.crossScore,seen=new Set(),hits=[];
 // Keep the conservative absolute BGE gate for ordinary admissions.
 // A paraphrase may have negative raw logits even when both models
 // agree and all other episodes are substantially less relevant.
 // Admit such a passage only with contrast against DISTINCT source rows.
 for(const h of scored){
  if(seen.has(h.row.index))continue;
  const otherCross=scored.find(p=>p.row.index!==h.row.index)?.crossScore;
  const otherDense=[...new Map(best.filter(p=>p.row.index!==h.row.index).slice().reverse().map(p=>[p.row.index,p.similarity])).values()].sort((a,b)=>b-a);
  const denseGap=otherDense.length>=3?h.similarity-otherDense[Math.min(11,Math.floor(otherDense.length/2))]:null;
  const crossGap=Number.isFinite(otherCross)?h.crossScore-otherCross:null,medianGap=top-median;
  const strong=h.similarity>=.81&&h.crossScore>=1&&h.crossScore>=top-2&&(scored.length<4||h.crossScore>=median+1);
  const contrast=h.similarity>=.80&&h.crossScore>=-7&&h.crossScore>=top-1e-6&&rowScores.length>=4&&denseGap>=.025&&crossGap>=2.5;
  // Explicit factual questions may rescue a high-ranked passage whose
  // score is mildly negative, only if two independent actual source
  // topic anchors corroborate the semantic result. Never use this for
  // implicit scene cues or name-only matches.
  const support=originalDenseCueSupport(query,h.text,catalog.entities);
  const hybrid=/[?？]/u.test(query)&&h.e5Rank<=8&&h.similarity>=.84&&h.crossScore>=-2&&h.crossScore>=top-2.5&&medianGap>=2&&support.topics>=2;
  const admission=strong?'strong':contrast?'contrast':hybrid?'hybrid':null;
  if(!admission)continue;
  seen.add(h.row.index);
  const {ref,index}=h.row,{from,to,digest:hash}=h.entry;
  hits.push({ref,index,from,to,digest:hash,similarity:h.similarity,crossScore:h.crossScore,rank:hits.length+1,admission,denseGap,crossGap,medianGap,e5Rank:h.e5Rank});
  if(hits.length>=4)break;
 }
 // The first pass may be crowded by multiple almost-identical excerpts
 // from one episode. If it admitted nothing, try at most four DISTINCT
 // unexamined rows from the same cached ranking, not a wider budget.
 // Corroboration uses actual independent source topics; a name alone never
 // qualifies. A timeout or failed reranker cannot erase the first pass.
 const widening={state:hits.length?'not-needed':'no-candidates',candidates:0};
 if(!hits.length&&scored.length){
  const examined=new Set(short.map(x=>x.row.index)),extra=[];
  for(const h of best){
   if(extra.length>=4)break;
   if(examined.has(h.row.index)||h.similarity<Math.max(.81,first-.065)||!verify(h))continue;
   const support=originalDenseCueSupport(query,h.text,catalog.entities);
   if(support.topics<2&&!(support.topics>=1&&support.actor))continue;
   examined.add(h.row.index);extra.push(h);
  }
  widening.candidates=extra.length;
  if(extra.length)try{
   signal?.throwIfAborted();
   const scores=await rerank(query,extra.map(p=>p.text.replaceAll('\u2800',' ')));
   signal?.throwIfAborted();
   if(!Array.isArray(scores)||scores.length!==extra.length||scores.some(x=>!Number.isFinite(x)))throw Error('Original diversity reranker count');
   const ordered=extra.map((p,j)=>({...p,crossScore:scores[j]})).sort((a,b)=>b.crossScore-a.crossScore||b.similarity-a.similarity);
   const h=ordered[0],all=[...scored.map(p=>p.crossScore),...scores].sort((a,b)=>b-a);
   const crossGap=h.crossScore-Math.max(...scored.map(p=>p.crossScore),...ordered.slice(1).map(p=>p.crossScore));
   const medianGap=h.crossScore-all[Math.floor(all.length/2)];
   widening.state='complete';
   // No relaxed relevance threshold: the new row must positively and
   // distinctly win the cross-encoder comparison against BOTH passes.
   if(h.crossScore>=1&&crossGap>=0&&medianGap>=1){
    const {ref,index}=h.row,{from,to,digest:hash}=h.entry;
    hits.push({ref,index,from,to,digest:hash,similarity:h.similarity,crossScore:h.crossScore,rank:1,admission:'diverse',crossGap,medianGap});
   }
  }catch{widening.state=signal?.aborted?'deadline':'fallback'}
 }
 // A dialogue-led paragraph may name its speaker before the exact
 // answer. Only an explicit factual question with source-row actor plus
 // two real topics, and a topic in the extracted window, gets this
 // bounded second view. It runs only if ordinary search abstained.
 if(!hits.length&&explicit&&q&&dialogueRows.length)try{
  const candidates=[];
  for(const {row,entries} of dialogueRows){
   signal?.throwIfAborted();
   const support=originalDenseCueSupport(query,row.prose,catalog.entities);
   if(!support.actor||support.topics<2)continue;
   const bySpan=new Map(originalDensePassages(row).filter(p=>p.dialogueContinuation).map(p=>[p.digest+':'+p.from,p]));
   for(const entry of entries){
    const span=bySpan.get(entry.digest+':'+entry.from);
    if(!span||span.to!==entry.to)continue;
    const sim=similarity(q,entry.vector);if(sim===null||sim<.76)continue;
    const topical=originalDenseCueSupport(query,span.text,catalog.entities);
    if(topical.topics<1)continue;
    const view=originalDialogueSearchView(row,span);if(!view)continue;
    candidates.push({row,entry,span,view,similarity:sim,score:sim+.012*Math.min(3,topical.topics)+.006*Math.min(4,support.topics)});
   }
  }
  candidates.sort((a,b)=>b.score-a.score||a.row.index-b.row.index||a.span.from-b.span.from);
  const seen=new Set(),short=[];for(const c of candidates){if(seen.has(c.row.index))continue;seen.add(c.row.index);short.push(c);if(short.length>=8)break;}
  widening.dialogue={state:short.length<2?'no-candidates':'compared',candidates:short.length};
  if(short.length>=2){
   const raw=await rerank(query,short.map(c=>c.span.text.replaceAll('\u2800',' ')));signal?.throwIfAborted();
   const context=await rerank(query,short.map(c=>c.view.text.replaceAll('\u2800',' ')));signal?.throwIfAborted();
   if(!Array.isArray(raw)||!Array.isArray(context)||raw.length!==short.length||context.length!==short.length||[...raw,...context].some(x=>!Number.isFinite(x)))throw Error('Dialogue reranker count');
   const ranked=short.map((c,i)=>({...c,crossScore:raw[i],contextScore:context[i],score:Math.min(raw[i],context[i])})).sort((a,b)=>b.score-a.score),h=ranked[0],others=ranked.slice(1);
   const crossGap=h.crossScore-Math.max(...others.map(c=>c.crossScore)),contextGap=h.contextScore-Math.max(...others.map(c=>c.contextScore));
   if(h.similarity>=.81&&h.crossScore>=-4&&h.contextScore>=-4&&crossGap>=2&&contextGap>=1.5){
    const {ref,index}=h.row,{from,to,digest:hash}=h.entry;
    hits.push({ref,index,from,to,digest:hash,similarity:h.similarity,crossScore:h.crossScore,contextScore:h.contextScore,crossGap,contextGap,contextFrom:h.view.from,contextTo:h.view.to,contextDigest:h.view.digest,rank:1,admission:'dialogue-source'});
    widening.dialogue.state='selected';
   }
  }
 }catch{widening.dialogue={state:signal?.aborted?'deadline':'fallback',candidates:0};}
 return {query,hits,coverage,widening};
}

// Optional second view over existing cached exact passages linked to a
// public, verified anchor. No extra vector index, no new knowledge fact.
export async function searchAnchoredSourceContext(catalog,query,{cacheDir,story,modelKey,embed,rerank,signal,factRanks=[]}){
 const empty={state:'no-candidates',candidates:0,hit:null},dir=location(cacheDir,story,modelKey),byRow=new Map(),factScores=new Map(factRanks.map(h=>[h.id,h]));
 if(!dir||!query.trim()||query.length>600||!catalog.sourceAnchors?.length)return empty;
 for(const a of catalog.sourceAnchors){const list=byRow.get(a.index)??[];list.push(a);byRow.set(a.index,list)}
 const q=normalizeEmbedding((await embed(['query: '+query]))[0]),best=[];signal?.throwIfAborted();
 for(const [block,sourceRows] of groups(catalog)){
  const want=sourceRows.filter(r=>byRow.has(r.index));if(!want.length)continue;
  signal?.throwIfAborted();const old=await readBlock(join(dir,block+'.json'),modelKey,signal);
  for(const row of want){const record=old.get(refKey(row.ref));if(!record?.entries.length)continue;let winner=null;
   for(const entry of record.entries){const score=similarity(q,entry.vector);if(score===null||score<.68)continue;
    for(const a of byRow.get(row.index)){if(entry.from>a.from||entry.to<a.to||(entry.to-entry.from)-(a.to-a.from)<40)continue;
     const fact=factScores.get(a.id),sim=fact?.digest===a.digest?fact.similarity:null;
     if(!winner||score>winner.sim||score===winner.sim&&(sim??0)>(winner.factSimilarity??0))winner={row,entry,anchor:a,sim:score,factSimilarity:sim};
    }
   }
   if(winner){best.push(winner);best.sort((a,b)=>b.sim-a.sim||a.row.index-b.row.index);if(best.length>24)best.length=24;}
  }
 }
 const short=[];for(const h of best){const span=originalDensePassages(h.row).find(p=>p.from===h.entry.from&&p.to===h.entry.to&&p.digest===h.entry.digest);if(!span)continue;short.push({...h,span});if(short.length>=8)break;}
 if(short.length<4||short[0].sim<.81)return {...empty,candidates:short.length};
 signal?.throwIfAborted();const cross=await rerank(query,short.map(h=>h.span.text.replaceAll('\u2800',' ')));signal?.throwIfAborted();
 if(!Array.isArray(cross)||cross.length!==short.length||cross.some(x=>!Number.isFinite(x)))throw Error('Anchored source reranker count');
 const ranked=short.map((h,i)=>({...h,crossScore:cross[i]})).sort((a,b)=>b.crossScore-a.crossScore||b.sim-a.sim),h=ranked[0],crossGap=h.crossScore-ranked[1].crossScore;
 const others=best.filter(x=>x.row.index!==h.row.index),denseGap=others.length>=12?h.sim-others[11].sim:null;
 const strong=h.sim>=.81&&h.crossScore>=1&&crossGap>=1.5;
 let anchorCrossScore=null,contrast=false;
 if(!strong&&h.sim>=.81&&h.crossScore>=-4&&crossGap>=2.5&&denseGap>=.025&&Number.isFinite(h.factSimilarity)&&h.factSimilarity>=.75&&h.sim-h.factSimilarity>=.015){
  const scores=await rerank(query,[h.anchor.text]);signal?.throwIfAborted();if(scores.length===1&&Number.isFinite(scores[0])){anchorCrossScore=scores[0];contrast=h.crossScore-anchorCrossScore>=2;}
 }
 if(!strong&&!contrast)return {state:'abstained',candidates:short.length,hit:null};
 const {ref,index}=h.row,{from,to,digest}=h.entry;
 return {state:'selected',candidates:short.length,hit:{ref,index,from,to,digest,rank:1,admission:'anchored-context',anchorId:h.anchor.id,anchorDigest:h.anchor.digest,quoteDigest:h.anchor.quoteDigest,similarity:h.sim,crossScore:h.crossScore,crossGap,denseGap,factSimilarity:h.factSimilarity,anchorCrossScore}};
}
