// A read-only structural view; no merging, summarization or prompt substitution.
export function navigatorHierarchy(accepted,epochs,hits){
 const volumes=new Map(accepted.map(a=>[a.v.id,a])),membership=new Map(),epochIds=new Map();
 for(const e of epochs){if(!e?.id||!Array.isArray(e.volumes))continue;epochIds.set(e.id,(epochIds.get(e.id)??0)+1);for(const id of new Set(e.volumes)){if(!volumes.has(id))continue;if(!membership.has(id))membership.set(id,[]);membership.get(id).push(e)}}
 const groups=new Map(),issues=[];
 for(const [id,list] of membership)if(list.length>1||epochIds.get(list[0].id)!==1)issues.push({volume:id,reason:'ambiguous-epoch-membership'});
 for(const h of hits){
  const memberships=membership.get(h.volume)??[],e=memberships.length===1&&epochIds.get(memberships[0].id)===1?memberships[0]:null;
  const key=e?'epoch:'+e.id:'unassigned';
  if(!groups.has(key))groups.set(key,{id:key,title:e?e.title:'Unassigned / standalone evidence',volumes:[],best:0});
  const g=groups.get(key),v=volumes.get(h.volume),vk=v?v.v.id:'standalone';
  let bucket=g.volumes.find(x=>x.id===vk);
  if(!bucket){bucket={id:vk,title:v?v.v.title:'Standalone records',from:v?v.start+1:null,to:v?v.end:null,hits:[],best:0};g.volumes.push(bucket)}
  bucket.hits.push(h.id);bucket.best=Math.max(bucket.best,h.score);g.best=Math.max(g.best,h.score);
 }
 return {groups:[...groups.values()].sort((a,b)=>b.best-a.best||a.id.localeCompare(b.id)).map(g=>({...g,volumes:g.volumes.sort((a,b)=>b.best-a.best||a.id.localeCompare(b.id))})),issues};
}
