// Search-only expansion from existing reviewed lexicon and unique Nomina names.
// No translation service, invented aliases, or modifications to evidence.
import {bm25Tokens} from '../public/bm25f-core.js';
import {precisionPrepare} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
export function bm25QueryGroups(query,linguistic=null,entities=[]){
 const groups=new Map([...new Set(bm25Tokens(query))].slice(0,64).map(w=>[w,new Map([[w,1]])]));
 const put=(g,w,weight)=>{if(w&&weight>0)g.set(w,Math.max(g.get(w)??0,Math.min(1,weight)))};
 for(const window of precisionPrepare(query,linguistic).windows)for(const a of window.anchors){
  if(a.parts.length!==1)continue;
  const g=groups.get(a.word);if(!g)continue;
  for(const v of a.variants){const ts=bm25Tokens(v.term);if(ts.length===1)put(g,ts[0],Math.min(.8,v.weight));}
 }
 const names=nominaSearchNames(entities),matched=matchedSearchNames(query,names);
 for(const id of matched){
  const aliases=names.get(id),tokens=new Set(aliases.flatMap(bm25Tokens));
  // Only single-token confirmed names; never conflate components of full names.
  for(const alias of aliases){const ts=bm25Tokens(alias);if(ts.length!==1)continue;const g=groups.get(ts[0]);if(!g)continue;for(const name of aliases){const ns=bm25Tokens(name);if(ns.length===1&&tokens.has(ns[0]))put(g,ns[0],.8)}}
 }
 return [...groups.values()].map(g=>new Map([...g].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,16)));
}
