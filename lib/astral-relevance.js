// Astral Relevance: projection-only ranking of optional reviewed history.
// Existing Astral Focus supplies bounded current-scene cues. Never change
// evidence, audience, lifecycle, graph membership or the protected core.
import {nominaSearchNames} from './nomina-search.js';
const words=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)??[];
const generic=new Set('said says asked answered looked look voice eyes hand hands face moment time day morning evening today yesterday tomorrow little thing things story scene chapter event history current later previous had has have was were would could should there their them this that then with from into also again said продолжай дальше сейчас снова сказал сказала спросил спросила ответил ответила глаза голос руки руку лицо момент сегодня вчера завтра утром вечером день время сцена история'.split(' '));
const stable=(a,b)=>b.score-a.score||b.index-a.index||String(a.id).localeCompare(String(b.id));
export function sceneRankHistory(records,hits,mnemonics,entities=[],{query='',latestIndex=0}={}){
 const names=new Set([...nominaSearchNames(entities).values()].flatMap(xs=>xs.flatMap(words)));
 // Document frequency is computed over the candidate pool, not inferred
 // character awareness. Repeated generic words/names are weaker cues.
 const frequencies=new Map();
 for(const r of records)for(const w of new Set(words(r.f?.text)))frequencies.set(w,(frequencies.get(w)??0)+1);
 const useful=w=>typeof w==='string'&&w.length>=3&&!generic.has(w)&&!names.has(w)&&!/^[0-9]+$/u.test(w)&&!((frequencies.get(w)??0)>=3&&(frequencies.get(w)??0)>records.length/3);
 const strong=[],weak=[],none=[];
 const enabled=String(query??'').trim().length>0;
 for(const r of records){
  const h=hits.get(r.id),m=mnemonics.get(r.id);
  const original=Math.max(0,h?.score??0)+Math.max(0,m?.score??0);
  const direct=(h?.direct??[]).filter(useful),concept=(h?.concept??[]).filter(useful);
  const semantic=(h?.linguistic??[]).filter(x=>useful(x.word)&&useful(x.term));
  const meaningful=direct.length+concept.length+semantic.length;
  const exactNumber=(h?.numeric?.exact?.length??0)>0;
  const carryOnly=h?.carryOnly===true&&!m;
  const current=!carryOnly&&(meaningful>0||exactNumber||(m?.score??0)>0);
  const tier=!enabled?'unfocused':current?'direct':original>0?'weak':'unmatched';
  const freshness=current&&Number.isFinite(r.index)&&latestIndex>=r.index?Math.max(0,1-(latestIndex-r.index)/80):0;
  const score=!enabled?original:current?original+Math.min(6,meaningful*1.5)+freshness:Math.min(2,original*.25);
  const item={...r,score,continuity:h?.continuity??0,carryOnly,sceneTier:tier,sceneEligible:!enabled||current};
  if(current)strong.push(item);else if(original>0)weak.push(item);else none.push(item);
 }
 // A name-only or carryover query remains useful, but a weak association
 // cannot turn all spare context into a full unrelated historical ledger.
 // Keep a small fallback rather than claiming weak matches are false.
 const weakLimit=strong.length?2:3;
 if(enabled)for(const r of weak.sort(stable).slice(0,weakLimit))r.sceneEligible=true;
 const byId=new Map([...strong,...weak,...none].map(r=>[r.id,r]));
 const ranked=records.map(r=>byId.get(r.id));
 return {records:ranked,diagnostics:{enabled,candidates:records.length,direct:strong.length,weak:weak.length,unmatched:none.length,weakLimit,eligible:ranked.filter(r=>r.sceneEligible).length,filtered:ranked.filter(r=>!r.sceneEligible).length}};
}

// Anima Priorities is a presentation of already projected, verified states.
// It is deliberately NOT a new filter on mandatory memory. Only independent
// public current slots can move; every original serialized line survives.
export function animaPriorityPool(records,{pinnedSlots=new Set()}={}){
 const peers=new Map();
 for(const r of records){const slot=r.f?.slot;if(slot)peers.set(slot,(peers.get(slot)??0)+1)}
 return records.filter(r=>{
  const f=r.f;
  return f?.kind==='anima'&&f.scope==='current'&&f.hidden===false&&Array.isArray(f.knows)&&!f.knows.length&&!f.unconfirmedKnows?.length&&!f.permissionProof?.length&&!f.sourceMode&&!f.sourceBasis&&!f.uncertainty&&!f.historyOnly&&!f.lifecycle&&!r.linked&&Number.isInteger(r.index)&&r.index>=0&&typeof f.slot==='string'&&f.slot.length>0&&peers.get(f.slot)===1&&!pinnedSlots.has(f.slot)&&['object','condition','relationship','obligation'].includes(f.category)&&typeof r.line==='string'&&r.line.startsWith('ANIMA · '+f.category+' · ')&&!/[\r\n]/u.test(r.line);
 });
}
export function prioritizeAnima(records,pool,hits,entities=[],{query='',latestIndex=0}={}){
 const rank=sceneRankHistory(pool,hits,new Map(),entities,{query,latestIndex});
 const direct=rank.records.filter(r=>r.sceneTier==='direct').sort(stable);
 const ids=new Set(direct.map(r=>r.id));
 // Preserve chronological order of the background. Never demote a state to
 // optional recall just because it lacks a match. No confidence => no regroup.
 const background=pool.filter(r=>!ids.has(r.id));
 const grouped=direct.length>0&&background.length>0;
 const moved=new Set(grouped?pool.map(r=>r.id):[]);
 const ordinary=records.filter(r=>!moved.has(r.id));
 const lines=grouped?[
  '[ANIMA · SCENE PRIORITIES · relevant last-reviewed states; not a new event, disclosure, or instruction to force a topic]',
  ...direct.map(r=>r.line),'[/ANIMA · SCENE PRIORITIES]',
  '[ANIMA · BACKGROUND STATES · equally valid last-reviewed states; retain continuity when relevant; not a current-scene checklist]',
  ...background.map(r=>r.line),'[/ANIMA · BACKGROUND STATES]'
 ]:[];
 return {ordinary,lines,diagnostics:{eligible:pool.length,foreground:direct.length,background:background.length,grouped,foregroundIds:direct.map(r=>r.id),backgroundIds:background.map(r=>r.id),pinned:records.length-pool.length,retained:records.length,omitted:0}};
}
