import {nominaSearchNames,matchedSearchNames,searchNameKey} from './nomina-search.js';
import {secretRoutingIndex,groupDormantSeals} from './secret-routing.js';
// Eternal Deck: projection-only seals for explicitly structured, source-bound
// historical private assertions. No semantic equivalence or disclosure inference.
// A seal keeps the exact topic, audience and source position. The full text is
// restored for hard evidence or uncertainty; weaker historical cues compete after Sanctuary.
import {eligiblePrivateAnchor} from './aegis-cross-layer.js';
const linePattern=/^- HIDDEN CARD \[m([1-9]\d*)\] \[KNOWS: (\[.+\])\] \[TOPIC: ("(?:[^"\\]|\\.)+")\]: (.+)$/u;
const legacyPattern=/^- HIDDEN \[m([1-9]\d*)\] \[KNOWS: (\[.+\])\]: (.+)$/u;
function parse(raw){
 const m=linePattern.exec(raw),legacy=m?null:legacyPattern.exec(raw);if(!m&&!legacy)return null;
 try{
  const audience=JSON.parse((m??legacy)[2]),topic=m?JSON.parse(m[3]):null,text=m?m[4]:legacy[3];
  if(!Array.isArray(audience)||!audience.length||!audience.every(n=>typeof n==='string'&&n.trim()&&!/[\r\n<>\[\]]/u.test(n))||new Set(audience).size!==audience.length||JSON.stringify(audience)!==(m??legacy)[2]||topic!==null&&(typeof topic!=='string'||topic.trim()!==topic||topic.length<4||topic.length>120||/[\r\n<>\[\]]/u.test(topic)||JSON.stringify(topic)!==m[3]||!text.includes(topic)||topic===text))return null;
  return {number:Number((m??legacy)[1]),audience,topic,text};
 }catch{return null}
}
export function sealColdSecrets({state,accepted,blocks,records,rowMap,snapshot,measure,rank,query,recentBoundary,recallBudget,maxRecall,sealBudget=Infinity,sceneText='',rawContext=[],entities=[],weakBudget=1536,weakLimit=6,optionalCards=[]}){
 const diag={eligible:0,sealed:0,warm:0,topics:0,saved:0,indexedOnly:0,activeSealTokens:0,sealBudget:Number.isFinite(sealBudget)?Math.max(0,Math.floor(sealBudget)):null};
 if(!query?.trim()||!recallBudget||!maxRecall)return diag;
 const byKey=new Map(),volumes=new Map(accepted.map(a=>[a.v.id,a]));
 for(const r of records){
  const f=r.f;if(r.linked||!eligiblePrivateAnchor(f)||r.line.includes(' · AEGIS ')||!Number.isSafeInteger(r.index)||r.index>=recentBoundary)continue;
  const hit=rowMap.get(f.source.id);if(!hit||hit.hash!==f.source.hash||hit.index!==r.index||r.index<0)continue;
  const key=JSON.stringify([r.index+1,f.knows,f.text]);byKey.set(key,byKey.has(key)?null:r);
 }
 if(!byKey.size)return diag;
 const plans=[],occurrences=new Map();
 for(const b of blocks){
  if(!b.source?.startsWith('memory:epoch:')||!b.content.startsWith('[COLD EPOCH · '))continue;
  const p=snapshot(state,b.source.slice('memory:epoch:'.length));if(!p||!p.volumes.every(v=>volumes.has(v.id)))continue;
  for(const [i,v] of p.volumes.entries()){
   const a=volumes.get(v.id);
   for(const pin of p.partitions[i].pins){
    if(pin.kind!=='section'||v.text.slice(pin.start,pin.end)!==pin.text)continue;
    const lines=[...pin.text.matchAll(/[^\n]+/g)].filter(x=>x[0].trim());
    if(!/^#{1,6} Hidden[ \u2800]+Knowledge$/i.test(lines[0]?.[0]??'')||lines.length<2)continue;
    const parsed=lines.slice(1).map(x=>({...parse(x[0]),raw:x[0],offset:x.index}));
    // A section with dependent narrative, old-format or uncertain claims
    // remains intact rather than guessing their relationship.
    if(parsed.some(x=>!x.number))continue;
    const original='[PROTECTED ORIGINAL · '+v.title+' · #'+v.from+'–'+v.to+'; preserve original restrictions; narrator context, not disclosure]\n'+pin.text+'\n[/PROTECTED ORIGINAL]';
    if(b.content.indexOf(original)<0||b.content.indexOf(original)!==b.content.lastIndexOf(original))continue;
    const cards=[];
    for(const x of parsed){
     const rec=byKey.get(JSON.stringify([x.number,x.audience,x.text]));if(!rec)continue;
     const f=rec.f,ref=v.source[rec.index-a.start];
     if(rec.index<a.start||rec.index>=a.end||ref?.id!==f.source.id||ref?.hash!==f.source.hash||x.topic!==null&&!f.quote.includes(x.topic))continue;
     // Cannot defer a card that would never fit the recall allowance.
     if(measure(rec.line)>recallBudget)continue;
     cards.push({...x,rec});occurrences.set(rec.id,(occurrences.get(rec.id)??0)+1);
    }
    if(cards.length)plans.push({b,v,pin,original,cards});
   }
  }
 }
 const all=plans.flatMap(p=>p.cards).filter(x=>occurrences.get(x.rec.id)===1);
 if(!all.length)return diag;
 // A matching holder/topic/full assertion stays mandatory, not merely a
 // competitor for optional slots. Rank failure also leaves everything warm.
 let hits;try{hits=rank(all.map(x=>({id:x.rec.id,title:x.topic??'',text:x.text+'\n'+x.audience.join(' ')})));if(!Array.isArray(hits))return diag;}catch{return diag}
 const warm=new Set(),weak=new Map(hits.filter(x=>Number.isFinite(x.score)&&x.score>0).map(x=>[x.volume,x.score]));
 // Match observed scene mentions separately from the compact retrieval query.
 // Mention is a conservative routing cue, not proof of physical presence.
 const scene=' '+searchNameKey(sceneText)+' ',nameIndex=nominaSearchNames(entities),sceneIds=matchedSearchNames(sceneText,nameIndex);
 const observed=new Set();
 for(const e of entities){
  const names=[e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])].filter(Boolean).map(searchNameKey);
  // Ambiguous first names are deliberately allowed to warm multiple cards;
  // do not resolve the identity or change anyone's knowledge.
  if(sceneIds.has(e.id)||names.some(n=>n&&scene.includes(' '+n.split(' ')[0]+' ')))for(const n of names)observed.add(n);
 }
 const sceneWarm=new Set();
 for(const x of all)if(x.audience.some(n=>{const k=searchNameKey(n);return !!k&&(scene.includes(' '+k+' ')||observed.has(k))})){weak.set(x.rec.id,Math.max(2,weak.get(x.rec.id)??0));sceneWarm.add(x.rec.id)}
 // Check exact copies outside the candidate's own protected representation.
 // Only remove validated candidate lines from their specific unique wrapper.
 // Any other copy in synthesis, another section or potentially raw history
 // keeps the actual restriction in full. This is not semantic leakage detection.
 const normalize=t=>String(t??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim();
 const visible=new Map(blocks.map(b=>[b,b.content]));
 for(const p of plans){
  const original=visible.get(p.b);
  const remainder=p.cards.reduce((s,c)=>s.replace(c.raw,''),p.original);
  if(original?.includes(p.original))visible.set(p.b,original.replace(p.original,remainder));
 }
 const exposed=[...visible.values(),...rawContext].map(normalize).filter(Boolean);
 const seamWarm=new Set();
 for(const x of all){
  const candidates=[normalize(x.text),normalize(x.rec.f.quote)].filter(t=>t.length>=24);
  if(candidates.some(t=>exposed.some(body=>body.includes(t)))){warm.add(x.rec.id);seamWarm.add(x.rec.id)}
 }
 diag.sceneWarm=sceneWarm.size;diag.seamWarm=seamWarm.size;
 const routing=secretRoutingIndex(records,rowMap);routing.attach(all);
 const normalized=t=>' '+String(t).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
 const focus=normalized(query);
 // Explicit unique topic or exact assertion is a strong cue; common
 // topics and holder mentions alone are weak historical routing cues.
 const topicCount=new Map();
 for(const x of all)if(x.topic){const t=normalized(x.topic);topicCount.set(t,(topicCount.get(t)??0)+1)}
 for(const x of all){
  const id=x.rec.id,t=x.topic?normalized(x.topic):null;
  if(focus.includes(normalized(x.text))||t&&topicCount.get(t)===1&&focus.includes(t))warm.add(id);
  else if(t&&focus.includes(t))weak.set(id,Math.max(8,weak.get(id)??0));
  if(x.audience.some(n=>focus.includes(normalized(n))))weak.set(id,Math.max(2,weak.get(id)??0));
 }
 routing.expand(warm,{includeTopics:false});
 const neighbors=routing.expand(new Set([...warm,...weak.keys()]));
 for(const id of neighbors)if(!warm.has(id)&&!weak.has(id))weak.set(id,1);
 diag.eligible=all.length;diag.warm=all.filter(x=>warm.has(x.rec.id)).length;
 diag.weakEligible=all.filter(x=>!warm.has(x.rec.id)&&weak.has(x.rec.id)).length;
 // These are optional recall blocks, not mandatory warm copies. Reserve
 // actual Psyche first in the existing composer; the caps below are maxima.
 const weakCandidates=new Map();let weakTokens=0;
 for(const x of all.filter(x=>!warm.has(x.rec.id)&&weak.has(x.rec.id)).sort((a,b)=>weak.get(b.rec.id)-weak.get(a.rec.id)||b.rec.index-a.rec.index||String(a.rec.id).localeCompare(String(b.rec.id)))){
  if(weakCandidates.size>=weakLimit)break;
  const content='[RESTRICTED HISTORICAL MEMORY · use only if relevant; do not force callbacks]\n'+x.rec.line+'\n[/RESTRICTED HISTORICAL MEMORY]',cost=measure(content);
  if(weakTokens+cost>Math.min(recallBudget,weakBudget))continue;
  weakCandidates.set(x.rec.id,{content,cost,score:weak.get(x.rec.id)});weakTokens+=cost;
 }
 diag.weakCandidates=0;diag.weakCandidateTokens=0;
 // Obsidian: bounded dormant seals, never a cap on relevant or uncertain
 // assertions. Every card is reconstructed and ranked from validated originals
 // on every compilation, including those not individually projected.
 const sealFor=x=>{
  const ref='S'+x.number+'-'+(x.offset+1);
  return {ref,seal:'GENESIS · HIDDEN · KNOWS: '+x.audience.join(', ')+' · SEAL '+ref+' · m'+x.number+ (x.topic===null?' · restricted historical assertion':' · restricted topic '+JSON.stringify(x.topic))+'; full assertion archived, do not invent its content or infer disclosure.'};
 };
 const keep=new Set();let allowance=0;
 for(const x of all.filter(x=>!warm.has(x.rec.id)).sort((a,b)=>b.rec.index-a.rec.index||String(a.rec.id).localeCompare(String(b.rec.id)))){
  const {seal}=sealFor(x),cost=measure(seal+'\n');
  if(allowance+cost<=sealBudget){keep.add(x.rec.id);allowance+=cost}
 }
 const topics=new Set(),used=new Set(),sealed=new Map();
 const indexedMarker='- HIDDEN: additional restricted historical cards indexed locally; absent content and permissions are unknown.';
 for(const p of plans){
  let cursor=0,body='',changes=[],marked=false;
  for(const x of p.cards){
   if(warm.has(x.rec.id)||occurrences.get(x.rec.id)!==1||used.has(x.rec.id))continue;
   const {ref,seal}=sealFor(x),indexedOnly=weakCandidates.has(x.rec.id)||!keep.has(x.rec.id);
   const short=indexedOnly?(marked?'':indexedMarker):'- HIDDEN SEAL '+ref+' [m'+x.number+']; see mandatory verified seal.';
   const line=indexedOnly?'':seal;
   if(measure(line)+measure(short)>=measure(x.rec.line)+measure(x.raw))continue;
   body+=p.pin.text.slice(cursor,x.offset)+short;cursor=x.offset+x.raw.length;
   if(indexedOnly)marked=true;
   changes.push({x,seal:line,ref,indexedOnly});
  }
  if(!changes.length)continue;
  body+=p.pin.text.slice(cursor);
  const at=p.b.content.indexOf(p.original);if(at<0)continue;
  const replacement='[PROTECTED ARCHIVE · '+p.v.title+' · #'+p.v.from+'–'+p.v.to+'; exact restrictions and sealed historical assertions]\n'+body+'\n[/PROTECTED ARCHIVE]';
  const content=p.b.content.slice(0,at)+replacement+p.b.content.slice(at+p.original.length);
  const saved=measure(p.b.content)-measure(content)+changes.reduce((n,c)=>n+measure(c.x.rec.line)-measure(c.seal),0);
  if(saved<=0)continue;
  p.b.content=content;
  for(const {x,seal,ref,indexedOnly} of changes){
   x.rec.line=seal;used.add(x.rec.id);
   if(indexedOnly){
    diag.indexedOnly++;
    const candidate=weakCandidates.get(x.rec.id);
    if(candidate){
     const volume='deck:'+x.rec.id;
     optionalCards.push({block:{role:'system',source:'memory:recall:'+volume,firstSourceId:p.v.source[0].id,content:candidate.content},recall:{volume,score:candidate.score,cost:candidate.cost,status:'candidate',kind:'restricted-history'}});
     diag.weakCandidates++;diag.weakCandidateTokens+=candidate.cost;
    }
   }
   else {sealed.set(x.rec.id,{...x,ref});diag.activeSealTokens+=measure(seal+'\n');}
   topics.add(JSON.stringify([x.topic,x.audience]));
  }
  diag.sealed+=changes.filter(c=>!c.indexedOnly).length;diag.saved+=saved;
 }
 diag.topics=topics.size;diag.legacy=all.filter(c=>c.topic===null&&used.has(c.rec.id)).length;
 diag.routing=routing.diagnostics();diag.grouped=groupDormantSeals(routing,sealed,measure);diag.saved+=diag.grouped.saved;
 diag.activeSealTokens=[...sealed.values()].reduce((n,c)=>n+(c.rec.line?measure(c.rec.line+'\n'):0),0);
 return diag;
}
