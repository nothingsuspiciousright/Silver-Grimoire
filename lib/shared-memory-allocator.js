// A compilation-local shared allocator. Source layers own validation and rendering.
// Uses layer-specific exact renderers, a common evidence tier and marginal cost.
// All per-layer scores are normalized ordinally, never compared as raw numbers.
export function allocateShared({offers,budget,measure,fixed=0,estimateText=null,measureAll=null}){
 const buckets=new Map(),all=new Map(),selected=new Set(),log=[];
 for(const offer of offers){
  const items=offer.items.filter(c=>c.required||c.eligible!==false).map(c=>({...c}));
  // Within a comparable evidence tier, order via each existing source rank.
  for(const tier of new Set(items.map(c=>c.tier))){
   const group=items.filter(c=>c.tier===tier).sort((a,b)=>(b.score??0)-(a.score??0)||a.id.localeCompare(b.id));
   for(let i=0;i<group.length;i++)group[i].normalized=1-i/Math.max(1,group.length);
  }
  buckets.set(offer.layer,{...offer,items});
  for(const c of items){if(all.has(c.id))throw Error('duplicate candidate id '+c.id);all.set(c.id,{...c,layer:offer.layer});}
 }
 const renders=new Map();
 const resolve=(o,ids)=>{
  const relevant=[...ids].filter(id=>all.get(id)?.layer===o.layer).sort(),key=JSON.stringify([o.layer,relevant]);
  if(!renders.has(key)){const value=o.render(new Set(relevant));const parts=Array.isArray(value)?value:[value];renders.set(key,{value,tokens:parts.reduce((n,t)=>n+(t?measure(t):0),0)});}
  return renders.get(key);
 };
 const used=ids=>{
  const parts=new Map([...buckets.values()].map(o=>[o.layer,resolve(o,ids)]));
  for(const [layer,p] of parts){const cap=buckets.get(layer).maxTokens;if(Number.isFinite(cap)&&p.tokens>cap)return Infinity;}
  return fixed+(measureAll?measureAll(parts,ids):[...parts.values()].reduce((sum,p)=>sum+p.tokens,0));
 };
 const add=(id,ids,trace=new Set())=>{
  if(ids.has(id))return true;if(trace.has(id))return false;const c=all.get(id);if(!c)return false;trace.add(id);
  for(const dep of c.requires??[])if(!add(dep,ids,trace))return false;
  if((c.excludes??[]).some(x=>ids.has(x))||[...ids].some(x=>all.get(x)?.excludes?.includes(id)))return false;
  if(c.mutex&&[...ids].some(x=>all.get(x)?.mutex===c.mutex))return false;
  const o=buckets.get(c.layer);if(Number.isInteger(o.maxRecords)&&[...ids].filter(x=>all.get(x)?.layer===c.layer).length>=o.maxRecords)return false;
  ids.add(id);trace.delete(id);return true;
 };
 for(const c of all.values())if(c.required&&!add(c.id,selected))throw Error('mandatory conflict '+c.id);
 const mandatory=used(selected);
 if(mandatory>budget)return {blocked:true,mandatory,tokens:mandatory,selected:[...selected],log};
 let cost=mandatory,exactTrials=0;
 // Cost is a property of the complete selectable package, not just a
 // candidate's own text. Count a shared/required dependency only if it
 // is absent from the current hand. Text estimates are used to order
 // trials; the full measured renderer remains the authority to admit.
 const textCosts=new Map(),packages=new Map(),adjustments=new Map();
 function packageFor(id,trace=new Set()){
  if(packages.has(id))return packages.get(id);
  const c=all.get(id);if(!c||trace.has(id))return null;
  trace.add(id);const ids=new Set([id]);
  for(const dep of c.requires??[]){const part=packageFor(dep,trace);if(!part){trace.delete(id);return null;}for(const member of part)ids.add(member);}
  trace.delete(id);packages.set(id,ids);return ids;
 }
 function packageEstimate(c){
  const ids=packageFor(c.id);if(!ids)return Infinity;
  let n=0;for(const id of ids){if(selected.has(id))continue;if(!textCosts.has(id))textCosts.set(id,(estimateText??measure)(all.get(id).text??''));n+=textCosts.get(id);}
  return n;
 }
 // Strict evidence tiers still win before cost is considered. Within a
 // tier, use ordinal confidence and a diminishing cost penalty, rather
 // than treating a whole chapter as equally cheap as one exact sentence.
 // A source-fingerprint-validated semantic foreground rank retains its
 // independent evidence strength even if its wording has weak literal
 // overlap. It can compete within its tier, never bypass eligibility.
 const confidence=c=>Math.max(.25+.75*c.normalized,Number.isInteger(c.semanticRank)&&c.semanticRank>=1&&c.semanticRank<=8?.25+.75/Math.sqrt(c.semanticRank):0);
 const priority=(c,delta)=>confidence(c)/Math.sqrt(1+Math.max(0,delta)/256);
 const compare=(a,b)=>b.priority-a.priority||b.c.normalized-a.c.normalized||a.delta-b.delta||a.c.id.localeCompare(b.c.id);
 const tiers=[...new Set([...all.values()].filter(c=>!c.required&&c.tier>0).map(c=>c.tier))].sort((a,b)=>b-a);
 for(const tier of tiers){
  const pending=new Map([...all.values()].filter(c=>!c.required&&c.tier===tier).map(c=>[c.id,c]));
  while(pending.size){
   for(const id of pending.keys())if(selected.has(id))pending.delete(id);
   if(!pending.size)break;
   if(exactTrials>=512){for(const c of pending.values())log.push({id:c.id,layer:c.layer,reason:'trial-limit'});break;}
   const ranked=[...pending.values()].map(c=>{
    const estimate=packageEstimate(c),delta=Math.max(0,estimate+(adjustments.get(c.id)??0));
    return {c,estimate,delta,priority:priority(c,delta)};
   }).sort(compare);
   let best=null,validProbes=0;
   for(let i=0;i<ranked.length&&exactTrials<512;i++){
    const {c,estimate}=ranked[i];
    if(!Number.isFinite(estimate)){pending.delete(c.id);log.push({id:c.id,layer:c.layer,reason:'dependency-unavailable'});continue;}
    const trial=new Set(selected);if(!add(c.id,trial)){pending.delete(c.id);log.push({id:c.id,layer:c.layer,reason:'bundle-conflict'});continue;}
    exactTrials++;const next=used(trial),delta=next-cost;
    if(!Number.isFinite(next)||next>budget){pending.delete(c.id);log.push({id:c.id,layer:c.layer,reason:Number.isFinite(next)?'budget':'layer-cap',cost:delta});continue;}
    adjustments.set(c.id,delta-estimate);
    const candidate={c,trial,next,delta,priority:priority(c,delta)};
    if(!best||compare(candidate,best)<0)best=candidate;
    validProbes++;
    // Use the actual rendered marginal cost to challenge the first
    // estimate when shared headers, grouping or scope change it. Bound
    // lookahead to two fitting packages; no quadratic exact search.
    if(validProbes>=2||i===ranked.length-1||best.priority>=ranked[i+1].priority)break;
   }
   if(!best){if(exactTrials>=512)for(const c of pending.values())log.push({id:c.id,layer:c.layer,reason:'trial-limit'});break;}
   selected.clear();for(const id of best.trial)selected.add(id);
   pending.delete(best.c.id);
   log.push({id:best.c.id,layer:best.c.layer,tier,cost:best.delta,reason:'selected'});cost=best.next;
  }
 }
 return {blocked:false,mandatory,tokens:cost,exactTrials,selected:[...selected],log,layers:Object.fromEntries([...buckets.values()].map(o=>[o.layer,{tokens:(()=>{return resolve(o,selected).tokens})(),ids:[...selected].filter(id=>all.get(id)?.layer===o.layer)}]))};
}
