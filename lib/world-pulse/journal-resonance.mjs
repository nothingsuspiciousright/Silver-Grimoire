// Local retrieval of provisional selected-source journal records. These
// documents are never inserted into reviewed facts or treated as permissions.
import {createHash} from 'node:crypto';
import {replayAnima} from './anima.mjs';
import {journalRows,sourceTimeline,journalEligible} from './source-timeline.mjs';
import {selectedEvidenceRow} from '../source-selection.js';
import {nominaSearchNames,searchNameKey} from '../nomina-search.js';
import {linguisticHits} from '../linguistic-local.js';
import {denseHit,normalizeEmbedding,prepareDenseHarmony,prepareDensePrecision} from '../semantic-resonance.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
export function journalDenseId(row,source,branch){
 if(!row?.id||!source?._memoryRef?.id||!source._memoryRef.hash||!journalEligible(source)||!selectedEvidenceRow(source))return null;
 return 'wp:'+digest(JSON.stringify([branch,row.id,source._memoryRef.id,source._memoryRef.hash,row.text,row.known,row.scope]));
}
export function journalDenseDocuments(rows){
 const chat=journalRows(rows),state=replayAnima(chat),timeline=sourceTimeline(chat,state),seen=new Set(),duplicates=new Set();
 for(const r of rows){const id=r._memoryRef?.id;if(!id)continue;if(seen.has(id))duplicates.add(id);seen.add(id);}
 return state.active.flatMap(row=>{
  if(row.status!=='active'||timeline.current[row.source]!==true||timeline.current[row.created]!==true||duplicates.has(rows[row.source]?._memoryRef?.id))return [];
  const id=journalDenseId(row,rows[row.source],state.branch);
  return id?[{id,digest:digest(row.text),text:row.text}]:[];
 });
}
export async function buildJournalDenseIndex(rows,{embed,docs=journalDenseDocuments(rows)}={}){
 const index=[];
 for(let i=0;i<docs.length;i+=4){
  const batch=docs.slice(i,i+4),vectors=await embed(batch.map(d=>'passage: '+d.text));
  if(!Array.isArray(vectors)||vectors.length!==batch.length)throw Error('Journal embedding count mismatch');
  for(let k=0;k<batch.length;k++)index.push({id:batch[k].id,digest:batch[k].digest,vectors:[normalizeEmbedding(vectors[k])]});
 }
 return index;
}
export async function prepareJournalDense(query,index,{primary='',background=[],embed}){
 const dense=await prepareDenseHarmony(query,index,{primary,background,embed,prepare:(q,i)=>prepareDensePrecision(q,i,{embed})});
 // A flat semantic neighbourhood is not strong evidence. At most two
 // top candidates may later compete as weak recall, only when an
 // independent local-language topic anchor and participant match exist.
 const ranked=dense.ranked??[],top=ranked[0]?.similarity??0;
 const weakHits=primary.trim()&&!(dense.hits??[]).some(h=>h.foreground)?ranked.slice(0,2).filter(h=>h.similarity>=.80&&top-h.similarity<=.015).map((h,i)=>({...h,rank:i+1,score:3,foreground:true,weak:true})):[];
 return {...dense,weakHits,foregroundRanked:!!primary.trim()};
}
export const journalDenseHit=(dense,query,row,source,branch,linguistic=null)=>{
 if(!dense||!query||row?.status!=='active')return null;
 const id=journalDenseId(row,source,branch);if(!id)return null;
 const strong=denseHit({dense},query,id,row.text);if(strong)return strong;
 if(!Array.isArray(dense.weakHits)||dense.query!==query)return null;
 const hit=dense.weakHits.find(h=>h.id===id&&h.weak===true&&h.foreground===true&&Number.isInteger(h.rank)&&h.rank>=1&&h.rank<=2&&h.similarity>=.80);
  if(!hit)return null;
 const names=new Set((row.known??[]).flatMap(n=>(nominaSearchNames([{id:n,en:n,ru:n}]).get(n)??[]).flatMap(k=>[k,...k.split(' ')])));
 if(!linguisticHits(linguistic,row.text).some(h=>h.term.length>=4&&h.weight>=.65&&!names.has(searchNameKey(h.word))&&!names.has(searchNameKey(h.term))))return null;
 return denseHit({dense:{query,hits:[hit]}},query,id,row.text);
};

// Only a bounded raw ranking, never a strong admission. Callers must supply
// independent actual-scene topic support and a matching participant before
// considering a low-contrast candidate. Revalidate exact source/version.
export function journalRankedHit(dense,query,row,source,branch){
 if(!dense||dense.foregroundRanked!==true||dense.query!==query||!query||row?.status!=='active'||!Array.isArray(dense.ranked))return null;
 const id=journalDenseId(row,source,branch);if(!id)return null;
 const at=dense.ranked.slice(0,64).findIndex(h=>h.id===id);if(at<0)return null;
 const hit=dense.ranked[at];if(hit.digest!==digest(row.text)||!Number.isFinite(hit.similarity)||hit.similarity<.80||hit.similarity>1.00001)return null;
 return {rank:at+1,similarity:hit.similarity};
}
