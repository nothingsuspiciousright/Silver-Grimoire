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
 // Exact remeasurement of full rendered layer blocks allows shared headers,
 // grouped scope and dependencies. Within one evidence tier use local rank
 // and marginal cost; do not fill with low-confidence name-only candidates.
 const ordered=[...all.values()].filter(c=>!c.required).sort((a,b)=>b.tier-a.tier||b.normalized-a.normalized||a.id.localeCompare(b.id));
 // Bounded search: evaluate highest ranked candidates per source/tier, not
 // every possible subset. Reject rather than truncating an evidence bundle.
 for(const c of ordered){
  if(selected.has(c.id)||c.tier<=0)continue;
  // Only a projection optimization: skip obviously oversized low-priority
  // optional records once the hand is tight; important evidence still gets
  // an exact trial. This heuristic cannot remove required records.
  if(estimateText&&c.tier<3&&budget-cost<120&&estimateText(c.text??'')>budget-cost+32){log.push({id:c.id,layer:c.layer,reason:'estimated-too-large'});continue;}

  const trial=new Set(selected);if(!add(c.id,trial))continue;
  if(exactTrials>=512){log.push({id:c.id,layer:c.layer,reason:'trial-limit'});continue;}
  exactTrials++;const next=used(trial);
  if(next>budget){log.push({id:c.id,layer:c.layer,reason:'budget',cost:next-cost});continue;}
  selected.clear();for(const id of trial)selected.add(id);
  log.push({id:c.id,layer:c.layer,tier:c.tier,cost:next-cost,reason:'selected'});cost=next;
 }
 return {blocked:false,mandatory,tokens:cost,exactTrials,selected:[...selected],log,layers:Object.fromEntries([...buckets.values()].map(o=>[o.layer,{tokens:(()=>{return resolve(o,selected).tokens})(),ids:[...selected].filter(id=>all.get(id)?.layer===o.layer)}]))};
}
