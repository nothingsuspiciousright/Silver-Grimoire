import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {astralQuery,indexKeys} from '../lib/astral-index.js';
import {bm25QueryGroups} from '../lib/bm25-query.js';
import {buildAstralVolume,astralRank} from '../public/astral-index-core.js';
import {mirrorFixture,entities} from '../scripts/living-world-mirrors.mjs';
const round=n=>Math.round(n*1000)/1000;
const percentile=(xs,p)=>xs.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(xs.length*p)-1)];
function metrics(records){
 const n=records.length,hit=k=>round(records.filter(r=>r.rank!==null&&r.rank<=k).length/n);
 return {queries:n,recallAt1:hit(1),recallAt3:hit(3),recallAt10:hit(10),recallAt220:hit(220),
  mrr:round(records.reduce((s,r)=>s+(r.rank?1/r.rank:0),0)/n),
  decoyAt1:round(records.filter(r=>r.decoyFirst).length/n),
  missing:records.filter(r=>r.rank===null).length,tiedTarget:records.filter(r=>r.tieSize>1).length,
  medianMs:round(percentile(records.map(r=>r.ms),.5)),p95Ms:round(percentile(records.map(r=>r.ms),.95))};
}
test('Living World Trials II · Hall of Mirrors: fixed held-out archive shortlist ablation',{timeout:180000},t=>{
 const {docs,probes,negatives}=mirrorFixture(),byId=new Map(docs.map(d=>[d.id,d]));
 assert.equal(docs.length,810);assert.equal(probes.length,36);assert.equal(byId.size,docs.length);
 const start=performance.now(),entries=docs.map(d=>({id:d.id,index:buildAstralVolume(d.text,indexKeys,d.title)})),buildMs=performance.now()-start;
 const frozen=JSON.stringify(entries),total=entries.reduce((n,e)=>n+e.index.spans.length,0);
 const modes=[['server-base',{bm25:false}],['literal-bm25',{}],['bilingual-bm25',null]];
 const records=Object.fromEntries(modes.map(([m])=>[m,[]]));
 for(const [i,p] of probes.entries()){
  const q=astralQuery(p.query,null,entities),groups=bm25QueryGroups(p.query,null,entities);
  // Rotate execution order to reduce warm-up bias; timings cover ranking only.
  for(let j=0;j<modes.length;j++){
   const [mode,opts]=modes[(i+j)%modes.length],s=performance.now(),r=astralRank(entries,q,total,opts??{queryGroups:groups}),ms=performance.now()-s;
   assert.equal(r.total,total);
   for(const h of r.hits){const d=byId.get(h.id);assert(d);assert(h.span[0]>=0&&h.span[1]<=d.text.length&&h.span[0]<h.span[1]);assert(Number.isFinite(h.score));}
   const k=r.hits.findIndex(h=>h.id===p.targetId&&byId.get(h.id).text.slice(...h.span).includes(byId.get(h.id).target));
   const target=k<0?null:r.hits[k],ties=target?r.hits.filter(h=>Math.abs(h.score-target.score)<1e-9):[];
   const better=target?r.hits.filter(h=>h.score>target.score+1e-9).length:0;
   records[mode].push({id:p.id,category:p.category,rank:k<0?null:k+1,tieSize:ties.length,bestRank:target?better+1:null,worstRank:target?better+ties.length:null,first:r.hits[0]?.id??null,decoyFirst:p.decoys.includes(r.hits[0]?.id),ms});
  }
 }
 const compare=(a,b)=>{let improved=0,worse=0,same=0;for(let i=0;i<a.length;i++){const x=a[i].rank??Infinity,y=b[i].rank??Infinity;if(y<x)improved++;else if(y>x)worse++;else same++;}return {improved,worse,same}};
 const noTarget=negatives.map(query=>{const q=astralQuery(query,null,entities),r=astralRank(entries,q,3,{queryGroups:bm25QueryGroups(query,null,entities)});return {query,matched:r.matched,top:r.hits.map(h=>({id:h.id,score:round(h.score)}))}});
 assert.equal(JSON.stringify(entries),frozen);
 const summary=Object.fromEntries(Object.entries(records).map(([mode,rows])=>[mode,{...metrics(rows),detailRich:metrics(rows.filter(r=>r.category==='detail-rich')),paraphrase:metrics(rows.filter(r=>r.category==='paraphrase-or-cross-language'))}]));
 t.diagnostic('LIVING_WORLD_MIRRORS '+JSON.stringify({documents:docs.length,passages:total,buildMs:round(buildMs),indexBytes:Buffer.byteLength(frozen),summary,comparison:{literalVsBase:compare(records['server-base'],records['literal-bm25']),bilingualVsBase:compare(records['server-base'],records['bilingual-bm25']),bilingualVsLiteral:compare(records['literal-bm25'],records['bilingual-bm25'])},noTarget,perQuery:records}));
 // No quality threshold is fitted to this first held-out run. Structural
 // assertions are hard gates; actual quality regressions remain visible.
});
