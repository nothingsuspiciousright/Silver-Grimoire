import {echoText} from './echoes.js';
import {bm25QueryGroups} from './bm25-query.js';
import {bm25DocumentScores,bm25Bonus} from '../public/bm25f-core.js';
// Read-only retrieval over currently validated sources. A passage is a literal
// excerpt of a reviewed volume, not an independently verified original message.
import {lexicalTerms,lexicalForms,precisionPrepare,precisionRecall,numericKeys} from './linguistic-precision.js';
import {conceptHits,expandConcepts,cognitionTags,cognitionRelation} from './navigator-concepts.js';
import {buildBridge,bridgeSearch} from './navigator-bridge.js';
import {mnemonicSignals} from './mnemonic-constellations.js';
import {transferOrder} from './transfer-order.js';
import {evidenceRowMap,verifyEvidenceBundle} from './evidence-sources.js';
import {evidenceProjection} from './evidence-core.js';
import {navigatorHierarchy} from './navigator-hierarchy.js';
import {astralCandidates} from './astral-index.js';
import {passageAt} from '../public/astral-index-core.js';
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\u2800/g,' ');
const tokens=s=>norm(s).match(/[\p{L}\p{N}]+/gu)??[];
const phrase=s=>tokens(s).join(' ');
const MAX_PASSAGES=2400,MAX_CANDIDATES=96;
export const NAVIGATOR_SCOPES=['all','current','flashback','dream','meanwhile','interlude','alternate','unknown'];
const same=(a,b)=>a?.id===b?.id&&a?.hash===b?.hash;
const eligible=r=>r&&!r.is_system&&r.extra?.excludeFromContext!==true&&r.extra?.exclude_from_context!==true;
function registry(entities){
 const names=new Map();
 for(const e of entities)for(const a of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){const k=phrase(a);if(!k)continue;if(!names.has(k))names.set(k,new Set());names.get(k).add(e.id)}
 const exact=s=>{const ids=names.get(phrase(s));return ids?.size===1?[...ids][0]:null};
 const match=s=>{const p=' '+phrase(s)+' ',out=new Set();for(const [k,ids] of names)if(ids.size===1&&p.includes(' '+k+' '))out.add([...ids][0]);return out};
 return {exact,match};
}
function direction(s,reg){
 const m=String(s).match(/^\s*([^\n:→]{1,100})\s*→\s*([^\n:→]{1,100}):\s*([^]*)$/u);
 if(!m)return null;
 const actor=reg.exact(m[1]),target=reg.exact(m[2]);return {actor,target,text:m[3],valid:!!actor&&!!target&&actor!==target};
}
export function verifiedNavigatorFacts(facts,rows){
 const map=evidenceRowMap(rows),staleSlots=new Set();
 const verified=facts.flatMap(f=>{const proof=verifyEvidenceBundle(f,map);if(!proof){if(f.kind==='anima'&&f.scope==='current'&&f.slot)staleSlots.add(f.slot);return []}return [{...f,sourceNumber:proof[0].number,proof}]});
 // Same current-state rules as the Composer. Historical records remain
 // searchable by the author, but cannot seed automatic archive recall.
 const historical=new Set(evidenceProjection(verified,map,{staleSlots}).historical.map(f=>f.id));
 return verified.map(f=>historical.has(f.id)?{...f,navigatorHistorical:true}:f);
}
function documents(accepted,facts,{scope='all',manual=true,selection=null}={}){
 const docs=[],owners=new Map();
 for(const a of accepted)for(const s of a.v.source)owners.set(s.id,a.v.id);
 for(const f of facts){
  if(scope!=='all'&&(f.scope??'unknown')!==scope||!manual&&(f.hidden||f.historyOnly||f.navigatorHistorical||!owners.has(f.source.id)))continue;
  docs.push({id:'fact:'+f.id,kind:'fact',volume:owners.get(f.source.id)??null,fact:f,from:f.sourceNumber,to:f.sourceNumber,scope:f.scope??'unknown',hidden:!!f.hidden,knows:f.knows??[],text:(f.historyOnly||f.navigatorHistorical?'[HISTORICAL ONLY] ':'')+(f.sourceBasis==='recap'?'[RECAP-ONLY] ':'')+echoText(f)+(f.uncertainty?' · UNKNOWN: '+f.uncertainty:''),quote:f.quote});
 }
 if(selection&&(scope==='all'||scope==='unknown')){
  const byId=new Map(accepted.map(a=>[a.v.id,a]));
  for(const h of selection.hits){const a=byId.get(h.id);if(!a)continue;const v=a.v,[start,end]=h.span,text=v.text.slice(start,end);if(text.trim())docs.push({id:'volume:'+v.id+':'+start,kind:'passage',volume:v.id,title:v.title,from:a.start+1,to:a.end,scope:'unknown',hidden:null,text,offset:[start,end]})}
  return {docs,partial:selection.stats.partial,passages:selection.hits.length};
 }
 const cursors=scope==='all'||scope==='unknown'?accepted.map(a=>({a,at:0})):[];let scanned=0;
 // Round-robin across volumes; no newest-only or earliest-only truncation.
 while(cursors.length&&scanned<MAX_PASSAGES){
  const cur=cursors.shift(),{a}=cur,v=a.v,pass=passageAt(v.text,cur.at);cur.at=pass.end;scanned++;
  if(pass.text.trim())docs.push({id:'volume:'+v.id+':'+pass.start,kind:'passage',volume:v.id,title:v.title,from:a.start+1,to:a.end,scope:'unknown',hidden:null,text:pass.text,offset:[pass.start,pass.end]});
  if(cur.at<v.text.length)cursors.push(cur);
 }
 return {docs,partial:cursors.length>0,passages:scanned};
}
const round=n=>Math.round(n*100)/100;
export function searchNavigator({accepted=[],facts=[],entities=[],links=[],epochs=[],query='',linguistic=null,scope='all',manual=true,limit=24,astral=null}={}){
 const reg=registry(entities),dir=direction(query,reg),empty={hits:[],hierarchy:{groups:[],issues:[]},scanned:0,passages:0,partial:false,direction:dir?dir.valid?'confirmed query':'ambiguous or unknown identity':'none',linguistic:linguistic?.status??{state:'core only'}};
 if(!String(query).trim()||dir&&!dir.valid)return empty;
 let timedOut=false,scanned=0;
 const q=dir?.valid?dir.text:query,prepared=precisionPrepare(q,linguistic),terms=[...new Set(lexicalTerms(q))].slice(0,64),qnames=reg.match(query);
 const qconcept=conceptHits(q),related=expandConcepts(qconcept),qtags=cognitionTags(q),qnum=numericKeys(q);
 const variants=new Map();
 for(const w of prepared.windows)for(const a of w.anchors){if(!variants.has(a.word))variants.set(a.word,new Set());const set=variants.get(a.word);for(const v of a.variants){const t=phrase(v.term);if(t)for(const form of t.includes(' ')?[t]:lexicalForms(t))if(form.length>=3)set.add(form)}}
 let selection=null;
 if(astral&&accepted.length&&(scope==='all'||scope==='unknown')&&!dir)try{selection=astralCandidates(accepted,q,linguistic,entities,astral,{manual})}catch{}
 const {docs,partial,passages}=documents(accepted,facts,{scope,manual,selection});
 const deadline=performance.now()+(manual?3000:850);
 const allowedFacts=new Set(facts.map(f=>f.id)),ranked=[],df=new Map();
 // Fact/passage reranking is scoped to this validated candidate corpus;
 // Astral already used corpus-wide passage statistics before shortlisting.
 const lexical=bm25DocumentScores(docs.map(d=>({id:d.id,body:d.text,title:d.title??''})),q,bm25QueryGroups(q,linguistic,entities));
 const mn=mnemonicSignals(docs.filter(d=>d.kind==='fact').map(d=>d.fact),reg,q,{direction:dir?.valid?dir:null,manual,seedNames:qnames,deadline:Math.min(deadline,performance.now()+(manual?1000:300))});
 for(const d of docs){
  if(performance.now()>deadline){timedOut=true;break}scanned++;
  const actual=d.kind==='fact'&&d.fact.category==='relationship'?direction(d.fact.text,reg):null;
  const hints=d.kind==='fact'?mn.get(d.fact.id)??[]:[];
  const fingerprint=!!(dir?.valid&&hints.some(h=>h.family==='emotional fingerprint'&&h.actor===dir.actor&&h.target===dir.target));
  if(dir?.valid&&(!actual?.valid||actual.actor!==dir.actor||actual.target!==dir.target)&&!fingerprint)continue;
  const text=d.text,ts=tokens(text),literal=new Set(ts),forms=new Set(ts.flatMap(lexicalForms)),p=' '+ts.join(' ')+' ';
  const direct=terms.filter(t=>literal.has(t)),near=[...variants].filter(([,vs])=>[...vs].some(v=>v.includes(' ')?p.includes(' '+v+' '):forms.has(v))).map(([k])=>k);
  for(const k of direct)df.set(k,(df.get(k)??0)+1);
  const tags=cognitionTags(text),rel=cognitionRelation(qtags,tags),concepts=conceptHits(text);
  const exactConcepts=[...qconcept].filter(k=>concepts.has(k)),graph=[...related].filter(([k])=>concepts.has(k)&&!qconcept.has(k)).sort((a,b)=>b[1].weight-a[1].weight).slice(0,2);
  const names=qnames.size?[...reg.match(text)].filter(x=>qnames.has(x)):[],nums=numericKeys(text),exactNum=[...qnum.typed].filter(k=>nums.typed.has(k));
  const directional=!!(dir?.valid&&actual?.valid&&actual.actor===dir.actor&&actual.target===dir.target);
  const rough=Math.min(4,near.length)+rel.same.length*4+exactConcepts.length*2+graph.reduce((n,[,v])=>n+v.weight,0)+names.length*2+exactNum.length*3+(directional?5:0)+Math.min(6,hints.reduce((n,h)=>n+h.score,0));
  // Literal search may span more clauses than the contextual windows.
  if(rough||direct.length)ranked.push({d,direct,near,rel,exactConcepts,graph,names,exactNum,directional,hints,rough:rough+bm25Bonus(lexical.get(d.id)??0)});
 }
 // Original Semantic Bridge matches local bilingual phrase anchors, not whole-volume bags.
 // Run it on the bounded shortlist, so long chats do not build a giant persistent index.
 // Apply the same literal weights before the cutoff and at final scoring.
 // Counting frequent words equally at the first stage can discard a rare
 // match before the local proof check ever sees it.
 const weights=new Map();
 for(const [word,count] of df)weights.set(word,Math.min(2.4,Math.log(1+(docs.length+1)/(count+1))));
 for(const h of ranked){
  h.literal=Math.min(8,h.direct.reduce((n,k)=>n+weights.get(k),0));
  h.rough+=h.literal;
 }
 ranked.sort((a,b)=>b.rough-a.rough||a.d.id.localeCompare(b.d.id));
 const pool=ranked.slice(0,MAX_CANDIDATES),meta=new Map();
 for(const h of pool){if(performance.now()>deadline){timedOut=true;break}const t=h.d.text.slice(0,1100),parts=t.split(/[.!?;\n]+/u).map(x=>x.trim()).filter(x=>lexicalTerms(x).length>=2).slice(0,6);if(parts.length)meta.set(h.d.id,{cues:parts.map(en=>({en,ru:en}))})}
 const bridge=new Map(performance.now()>deadline?[]:bridgeSearch(buildBridge(meta,{mode:'symphony',includeExact:true,minCoverage:2/3}),q,{limit:MAX_CANDIDATES}).map(x=>[x.id,x]));
 const hits=[],rejected={weakEvidence:0,competingSense:0,typedConflict:0,scope:0,lowScore:0};let mixedAdmitted=0;
 const sameTransfer=dir?null:transferOrder(q,entities);
 for(const h of pool){
  if(performance.now()>deadline){timedOut=true;break}
  const {d}=h,p=precisionRecall(prepared,d.text),b=bridge.get(d.id),reasons=[];
  let score=h.literal+Math.min(8,p?.score??0)+Math.min(6,h.rel.same.length*4)+Math.min(4,h.exactConcepts.length*2)+Math.min(1.5,h.graph.reduce((n,[,v])=>n+v.weight*2,0))+Math.min(4,h.names.length*2)+Math.min(6,h.exactNum.length*4)+(h.directional?5:0)+Math.min(4,b?.score??0);
  const bonus=bm25Bonus(lexical.get(d.id)??0);score+=bonus;
  if(bonus)reasons.push('BM25F: '+round(bonus)+' (lexical ranking only)');
  if(h.direct.length)reasons.push('literal: '+h.direct.join(', '));
  if(p?.hits.length)reasons.push(...p.hits.slice(0,4).map(x=>x.why+': '+x.word+' → '+x.term));
  if(h.rel.same.length)reasons.push('cognition: '+h.rel.same.join(', '));
  if(h.exactConcepts.length)reasons.push('resonance: '+h.exactConcepts.join(', '));
  for(const [,g] of h.graph)reasons.push('association only: '+g.label);
  if(h.names.length)reasons.push('confirmed participant names');
  if(h.exactNum.length)reasons.push('typed detail: '+h.exactNum.join(', '));
  if(h.directional)reasons.push('explicit reviewed direction');
  if(b)reasons.push(b.reason);
  if(h.hints.length){score+=Math.min(6,h.hints.reduce((n,x)=>n+x.score,0));reasons.push(...h.hints.slice(0,5).map(x=>x.reason+' (search hint only)'))}
  if(h.rel.rivals.length&&!h.rel.same.length){score*=.25;reasons.push('competing sense: '+h.rel.rivals.join(', '))}
  if(p?.numbers.competing.length&&!p.numbers.exact.length){score*=.45;reasons.push('competing typed detail')}
  const senseOK=!h.rel.rivals.length||h.rel.same.length>0;
  const typedConflict=!!(p?.numbers.competing.length&&!p.numbers.exact.length);
  // Precision's historical hits list contains only nonliteral matches.
  // A literal + an independently matched translation in the SAME window
  // is real two-anchor evidence, not a graph-only or single-word association.
  // Positions are assigned exclusively by precisionRecall; no token reuse.
  // Do not count a known participant's name as the second content anchor.
  const local=p?.matchedAnchors??[],mixed=!!(local.length>=2&&!p.polarity&&!typedConflict&&local.some(x=>x.why==='literal')&&local.some(x=>x.why!=='literal')&&local.filter(x=>!reg.exact(x.word)&&!reg.exact(x.term)).length>=2);
  const previousStrong=h.direct.length>=2||h.rel.same.length>0||h.exactNum.length>0||h.directional||p?.hits.length>=2||p?.hits.some(x=>x.why.includes('phrase'))||h.hints.some(x=>x.family!=='constellation'&&x.score>=2.5)&&(h.direct.length>0||h.names.length>0||h.rel.same.length>0);
  const strong=senseOK&&(previousStrong||mixed);
  if(score<.35){rejected.lowScore++;continue}
  // A graph-only association is visible to the author; it never triggers archive injection alone.
  if(!manual&&d.kind==='fact'&&d.scope!=='current'&&d.scope!=='unknown'){rejected.scope++;continue}
  if(!manual&&!strong){rejected[!senseOK?'competingSense':typedConflict?'typedConflict':'weakEvidence']++;continue}
  if(d.kind==='passage'&&strong&&!typedConflict&&!p?.polarity&&sameTransfer?.(d.text)){
   score+=1;
   reasons.push('matching transfer order (ranking only)');
  }
  if(mixed&&!previousStrong){mixedAdmitted++;reasons.push('local mixed-language evidence: '+local.map(x=>x.word+' → '+x.term).join(', '));}
  const relations=d.kind==='fact'?links.filter(l=>[l.from,l.to,l.evidence].every(id=>allowedFacts.has(id))&&(l.from===d.fact.id||l.to===d.fact.id)).map(({kind,from,to,evidence})=>({kind,from,to,evidence})).slice(0,8):[];
  hits.push({id:d.id,kind:d.kind,volume:d.volume,title:d.title??null,from:d.from,to:d.to,scope:d.scope,hidden:d.hidden,knows:d.knows??[],text:d.text,quote:d.quote??null,proof:d.fact?.proof??[],offset:d.offset??null,score:round(score),reasons,autoEligible:!!strong,relations});
 }
 // Avoid letting one volume monopolize manual results, while retaining multiple events.
 hits.sort((a,b)=>b.score-a.score||a.from-b.from||a.id.localeCompare(b.id));
 const picked=[],seen=new Set(),counts=new Map();
 for(const h of hits){const k=h.volume??h.id;if(seen.has(h.id)||(counts.get(k)??0)>=4)continue;seen.add(h.id);counts.set(k,(counts.get(k)??0)+1);picked.push(h);if(picked.length>=Math.min(60,limit))break}
 return {...empty,hits:picked,hierarchy:manual?navigatorHierarchy(accepted,epochs,picked):empty.hierarchy,scanned,passages,partial:partial||timedOut||!!mn.partial||ranked.length>MAX_CANDIDATES,timedOut,shortlisted:pool.length,mnemonicMatches:mn.size,eligibility:{...rejected,mixedAdmitted},astral:selection?.stats??null};
}
