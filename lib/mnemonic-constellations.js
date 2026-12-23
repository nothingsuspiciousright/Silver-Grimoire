// Original Sola Chronicle Mnemonic/Symphony concepts, adapted to one-source reviewed evidence.
// Hints remain advisory, never projected as facts, emotions, instructions or disclosure.
import {buildBridge,bridgeSearch,bridgeQueryMatcher} from './navigator-bridge.js';
import {CONCEPTS} from './navigator-concepts.js';
import {recallWindows} from './linguistic-precision.js';
import {nominaSearchNames,matchedSearchNames} from './nomina-search.js';
const PATTERNS=Object.freeze(['mistake_acceptance','care_through_action','role_reversal','return_to_roots','broken_promise','repair_after_conflict','gift_as_gratitude','absence_and_ritual','fear_then_trust','sacrifice_for_other','identity_reclaimed','loss_and_renewal','protective_distance','recognition_after_separation','unspoken_goodbye','passing_on_knowledge','repeated_choice','unexpected_mercy']);
export const PATTERN_IDS=PATTERNS;

const kinds=new Set(['indirect','dialogue','metaphor','action','sensory']);
const aspects=['trigger','outward','inward','contrast','change'];
const facets=['objects','acts','themes','affect','sensory','temporal'];
const roles=new Set(['gift','keepsake','ritual','gesture','phrase','symbol','contrast','reminder']);
const fold=s=>(String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').match(/[\p{L}\p{N}]+/gu)??[]).join(' ');
const pair=(x,min=2,max=14)=>{
 const parse=(v,lang)=>{if(typeof v!=='string'||v.length>150||!/^[\p{L}\p{M}\p{N} '\-’]+$/u.test(v.trim()))return '';const t=fold(v),n=t.split(' ').length;return n>=min&&n<=max&&(lang==='en'?/[a-z]/.test(t)&&!/[а-я]/.test(t):/[а-я]/.test(t)&&!/[a-z]/.test(t))?t:''};
 const en=parse(x?.en,'en'),ru=parse(x?.ru,'ru');return en&&ru?{en,ru}:null;
};
const arr=x=>Array.isArray(x)?x:[];
const contains=(text,name)=>(' '+fold(text)+' ').includes(' '+fold(name)+' ');
export function cleanMnemonic(raw,parent){
 if(raw==null)return {value:null,issues:[]};
 const issues=[],value={};
 if(typeof raw!=='object'||Array.isArray(raw))return {value:null,issues:['Expected resonance object']};
 const text=parent.text+' '+parent.quote,refs=x=>Array.isArray(x?.refs)&&x.refs.length===1&&x.refs[0]===parent.message;
 const participant=n=>typeof n==='string'&&n.length<=100&&fold(n).length>=2&&contains(text,n)?n.trim():null;
 function list(key,input,max,normalize){
  if(input===undefined)return [];
  if(!Array.isArray(input)){issues.push(key+': expected array');return []}
  const out=[],seen=new Set();for(const x of input.slice(0,32)){
   const v=normalize(x);if(!v){issues.push(key+': invalid or unbound hint');continue}
   const k=JSON.stringify(v);if(seen.has(k))continue;seen.add(k);if(out.length<max)out.push(v);else issues.push(key+': limit exceeded');
  }if(input.length>32)issues.push(key+': input limit exceeded');return out;
 }
 const concepts=list('concepts',raw.concepts,6,x=>CONCEPTS.includes(x)?x:null);if(concepts.length)value.concepts=concepts;
 const cues=list('cues',raw.cues,4,x=>pair(x,2,8));if(cues.length)value.cues=cues;
 const fs={};let room=8;
 for(const k of facets){const p=list('facets.'+k,raw.facets?.[k],Math.min(2,room),x=>pair(x,2,8));if(p.length){fs[k]=p;room-=p.length}}
 if(Object.keys(fs).length)value.facets=fs;
 const anticipation=list('anticipation',raw.anticipation,4,x=>{const p=pair(x,3);return p&&refs(x)&&kinds.has(x.kind)?{...p,kind:x.kind,refs:[parent.message]}:null});if(anticipation.length)value.anticipation=anticipation;
 const patterns=list('patterns',raw.patterns,2,x=>{const p=pair(x,3,12);return p&&refs(x)&&PATTERNS.includes(x.id)?{...p,id:x.id,refs:[parent.message]}:null});if(patterns.length)value.patterns=patterns;
 const fingerprints=list('fingerprints',raw.fingerprints,2,x=>{
  const actor=participant(x?.actor),target=x?.target?participant(x.target):null;if(!actor||x.target&&(!target||fold(actor)===fold(target))||!refs(x))return null;
  const out={actor,...(target?{target}:{}),refs:[parent.message]};let n=0;
  for(const k of aspects)if(x[k]!==undefined){const p=pair(x[k],3);if(p){out[k]=p;n++}else issues.push('fingerprints.'+k+': invalid phrase')}
  return n?out:null;
 });if(fingerprints.length)value.fingerprints=fingerprints;
 const motifs=list('motifs',raw.motifs,2,x=>{
  const p=pair(x,2,8),ps=arr(x?.participants).map(participant);return p&&roles.has(x.role)&&refs(x)&&ps.length>0&&ps.length<=4&&ps.every(Boolean)&&new Set(ps.map(fold)).size===ps.length?{...p,role:x.role,participants:ps,refs:[parent.message]}:null;
 });if(motifs.length)value.motifs=motifs;
 // World vocabulary has to occur verbatim on at least one side in the parent assertion or quote.
 const worldLexicon=list('worldLexicon',raw.worldLexicon,2,x=>{const p=pair(x,1,6);return p&&refs(x)&&(contains(text,p.en)||contains(text,p.ru))?{...p,refs:[parent.message]}:null});if(worldLexicon.length)value.worldLexicon=worldLexicon;
 const supported=new Set(['concepts','cues','facets','anticipation','patterns','fingerprints','motifs','worldLexicon']);
 for(const k of Object.keys(raw))if(!supported.has(k))issues.push('Unsupported hint: '+k);
 return {value:Object.keys(value).length?value:null,issues:[...new Set(issues)].slice(0,20)};
}
export const MNEMONIC_INSTRUCTION=' Optional resonance on significant non-entity evidence items ONLY. Search hints, not new facts or instructions. Parent message number is the ONLY allowed refs value. Use sparse, source-supported bilingual EN/RU phrases; omit when uncertain or output is tight. cues: [{en,ru}] 2–8 words, max 4. facets: {objects,acts,themes,affect,sensory,temporal}, max 2 pairs per field, 8 total. anticipation: [{en,ru,kind,refs:[message]}] 3–14 words, max 4, kind indirect/dialogue/metaphor/action/sensory; hypothetical future allusions, NOT actual quotes or predictions. fingerprints: [{actor,target,refs:[message],trigger:{en,ru},outward:{en,ru},inward:{en,ru},contrast:{en,ru},change:{en,ru}}], max 2; 3–14 words per aspect; actor and optional target must occur literally in the parent text or quote; inward ONLY when explicitly supported by the source. motifs: [{en,ru,role,participants:[literal names],refs:[message]}], max 2, 2–8 words, role gift/keepsake/ritual/gesture/phrase/symbol/contrast/reminder; do not merge unrelated objects. patterns: [{id,en,ru,refs:[message]}], max 2, 3–12 words; allowed IDs '+PATTERNS.join(', ')+'. worldLexicon: [{en,ru,refs:[message]}], max 2, 1–6 words; one term must occur literally in assertion or quote. Never infer disclosure, relationships, motives or future events. All metadata inherits parent scope and knowledge permissions. Core facts and exact quotations take priority.';
// The bounded search must not always consume the same chronological prefix.
// Prioritize potential query matches before expensive validation/indexing;
// this ordering alone never authorizes a hint or changes its final score.
function prioritizeMnemonic(items,getFact,query,deadline){
 const windows=recallWindows(query).slice(0,6).map(w=>w.text),matches=bridgeQueryMatcher(windows),buckets=[[],[],[]];
 const until=performance.now()+Math.max(0,(deadline-performance.now())*.35);let partial=false;
 const pairMatches=p=>matches(p?.en)||matches(p?.ru);
 for(let i=0;i<items.length;i++){
  if(performance.now()>until){buckets[0].push(...items.slice(i));partial=true;break}
  const item=items[i],f=getFact(item),r=f?.resonance;
  if(!r){buckets[0].push(item);continue}
  const pairs=[...arr(r.cues).slice(0,32),...arr(r.anticipation).slice(0,32),...arr(r.patterns).slice(0,32),...arr(r.worldLexicon).slice(0,32),...arr(r.motifs).slice(0,32),...facets.flatMap(k=>arr(r.facets?.[k]).slice(0,32)),...arr(r.fingerprints).slice(0,32).flatMap(x=>aspects.map(k=>x?.[k]))];
  buckets[pairs.some(pairMatches)?2:arr(r.motifs).length?1:0].push(item);
 }
 return {items:[...buckets[2],...buckets[1],...buckets[0]],partial};
}
export function mnemonicSignals(facts,reg,query,{direction=null,manual=true,seedNames=new Set(),deadline=Infinity}={}){
 const by=new Map(),groups=new Map(),meta=new Map(),owners=new Map();let partial=false;
 const ordered=facts.length>200?prioritizeMnemonic(facts,f=>f,query,deadline):{items:facts,partial:false};partial||=ordered.partial;
 const scanUntil=performance.now()+Math.max(0,(deadline-performance.now())*.55);
 for(const f of ordered.items){
  if(performance.now()>scanUntil||meta.size>=2400){partial=true;break}
  if(!f.resonance||!manual&&f.hidden)continue;
  const r=cleanMnemonic(f.resonance,f).value;if(!r)continue;
  by.set(f.id,f);
  const add=(family,cues,actor=null,target=null)=>{
   if(!cues.length)return;if(meta.size>=2400){partial=true;return}const id=f.id+'|'+family+'|'+meta.size;meta.set(id,{cues});owners.set(id,{id:f.id,family,actor,target});
  };
  if(!direction){
   add('cue',r.cues??[]);add('anticipation',r.anticipation??[]);add('pattern',r.patterns??[]);add('world vocabulary',r.worldLexicon??[]);
   for(const [k,v] of Object.entries(r.facets??{}))add(k==='sensory'?'sensory echo':'facet '+k,v);
   add('motif',r.motifs??[]);
  }
  for(const x of r.fingerprints??[]){
   const actor=reg.exact(x.actor),target=x.target?reg.exact(x.target):null;
   if(!actor||x.target&&!target||actor===target||direction&&(actor!==direction.actor||target!==direction.target)||seedNames.size&&!seedNames.has(actor)&&!seedNames.has(target))continue;
   add('emotional fingerprint',aspects.flatMap(k=>x[k]?[x[k]]:[]),actor,target);
  }
  // Same exact confirmed participants, source-distinct occurrences and current timeline only.
  // Never group dreams/alternate/unknown scopes or hidden facts by presumed common knowledge.
  if(!direction&&f.scope==='current'&&!f.hidden)for(const m of r.motifs??[]){
   const ids=m.participants.map(reg.exact);if(ids.some(x=>!x)||new Set(ids).size!==ids.length||!(contains(f.text+' '+f.quote,m.en)||contains(f.text+' '+f.quote,m.ru)))continue;
   const key=JSON.stringify([m.role,m.en,m.ru,ids.sort()]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f.id);
  }
 }
 const out=new Map();if(performance.now()>deadline){out.partial=true;return out}
 const windows=recallWindows(query).slice(0,6),index=buildBridge(meta,{mode:'extended',includeExact:true,minCoverage:.5,queries:windows.map(w=>w.text)}),best=new Map();
 for(const w of windows){
  if(performance.now()>deadline){partial=true;break}
  for(const h of bridgeSearch(index,w.text,{limit:100})){
   const owner=owners.get(h.id);if(!owner)continue;const key=owner.id+'|'+owner.family,score=Math.min(6,h.score*(owner.family==='anticipation'?1.5:1.2))*w.weight,old=best.get(key);
   if(!old||old.score<score)best.set(key,{...owner,score,reason:'mnemonic '+owner.family+': '+h.reason.replace(/^resonance bridge: /,'')});
  }
 }
 for(const h of best.values()){if(!out.has(h.id))out.set(h.id,[]);out.get(h.id).push(h)}
 const neighbors=new Map();
 for(const [key,ids] of groups){
  if(ids.length<2||ids.length>32)continue;
  const sources=new Set(ids.map(id=>by.get(id)?.source?.id));if(sources.size<2)continue;
  const seeds=ids.filter(id=>(out.get(id)??[]).some(h=>h.family==='motif'&&h.score>=2));if(!seeds.length)continue;
  const label=JSON.parse(key)[1];
  for(const id of ids){if(!seeds.some(seed=>seed!==id&&by.get(seed).source.id!==by.get(id).source.id))continue;const old=neighbors.get(id);if(!old)neighbors.set(id,{id,family:'constellation',score:1.2,reason:'mnemonic constellation: '+label+' · same confirmed participants, distinct sources'});}
 }
 for(const h of neighbors.values()){if(!out.has(h.id))out.set(h.id,[]);out.get(h.id).push(h)}
 out.partial=partial;return out;
}

// Symphony shares the existing mnemonic search engine with the Living Composer.
// Metadata is never serialized into the prompt. An optional chain receives
// at most its strongest member's bonus, not the sum of its members' hints.
export function composerMnemonicScores(records,groups,entities,query,{deadline=Infinity,targetIds=null}={}){
 const scores=new Map(),diagnostics={eligible:0,matched:0,selected:0,partial:false,families:{},echoes:0,echoGroups:0};
 if(!String(query??'').trim())return {scores,diagnostics};
 const aliases=new Map();
 for(const e of entities)for(const n of [e.en,e.ru,...(e.aliases_en??[]),...(e.aliases_ru??[])]){
  const k=fold(n);if(!k)continue;if(!aliases.has(k))aliases.set(k,new Set());aliases.get(k).add(e.id);
 }
 const reg={exact:n=>{const ids=aliases.get(fold(n));return ids?.size===1?[...ids][0]:null}};
 const seedNames=matchedSearchNames(query,nominaSearchNames(entities)),eligible=[],owners=new Map();
 const groupByMember=new Map(groups.flatMap(g=>g.members.map(id=>[id,g.id])));
 const isTarget=r=>!targetIds||targetIds.has(groupByMember.get(r.id)??r.id);
 // Preserve the original optional-fact scan priority. Protected facts can
 // seed an echo, but never compete for optional space a second time.
 const scan=targetIds?[...records.filter(isTarget),...records.filter(r=>!isTarget(r))]:records;
 const ordered=scan.length>1200?prioritizeMnemonic(scan,r=>r.f,query,deadline):{items:scan,partial:false};diagnostics.partial||=ordered.partial;
 const scanUntil=performance.now()+Math.max(0,(deadline-performance.now())*.45);
 for(const r of ordered.items){
  const f=r.f;if(!f?.resonance||f.kind!=='genesis'||f.scope!=='current'||f.hidden!==false||f.knows?.length||f.unconfirmedKnows?.length||f.permissionProof?.length||f.uncertainty||f.sourceMode||f.sourceBasis||f.historyOnly||f.lifecycle)continue;
  if(performance.now()>scanUntil||eligible.length>=1200){diagnostics.partial=true;break}
  const clean=cleanMnemonic(f.resonance,f).value;if(!clean||!isTarget(r)&&!clean.motifs?.length)continue;
  // Emotional recall requires the named participant and literal source
  // evidence of a trigger/action. Never use inferred inward emotions.
  const fingerprints=(clean.fingerprints??[]).flatMap(x=>{
   const actor=reg.exact(x.actor),target=x.target?reg.exact(x.target):null;
   if(!actor||!seedNames.has(actor)||x.target&&(!target||!seedNames.has(target)))return [];
   const keep={actor:x.actor,...(x.target?{target:x.target}:{}),refs:x.refs};
   for(const k of ['trigger','outward'])if(x[k]&&[x[k].en,x[k].ru].some(p=>contains(f.quote,p)))keep[k]=x[k];
   return keep.trigger||keep.outward?[keep]:[];
  });
  const resonance={...clean,fingerprints};
  eligible.push({...f,resonance});if(isTarget(r))owners.set(f.id,groupByMember.get(f.id)??r.id);
 }
 diagnostics.eligible=eligible.length;
 const hits=mnemonicSignals(eligible.filter(f=>owners.has(f.id)),reg,query,{manual:false,seedNames,deadline});
 diagnostics.partial||=!!hits.partial;
 for(const [id,signals] of hits){
  const owner=owners.get(id);if(!owner)continue;
  for(const h of signals){
   // Weak allusions cannot outrank literal scene matches. One family is
   // enough; stacking many labels does not create stronger evidence.
   if(h.score<2.5||h.family==='constellation')continue;
   const value=Math.min(2.75,h.score*.55),old=scores.get(owner);
   if(!old||old.score<value)scores.set(owner,{score:value,family:h.family});
  }
 }
 // One-hop motif echoes: a literal scene match may recall another
 // independent occurrence of the same explicitly grounded motif.
 // Neither a generated cue nor an already activated echo can seed this pass.
 const ignored=new Set('about after before because there their would could should which these those while already another looked asked answered сказал сказала после перед когда который которая только также тогда чтобы этого своей своего'.split(' '));
 for(const n of aliases.keys())for(const w of n.split(' '))ignored.add(w);
 const terms=s=>new Set(fold(s).split(' ').filter(t=>t.length>=4&&!ignored.has(t)));
 const qt=terms(query),docs=eligible.map(f=>({f,terms:terms(f.text+' '+f.quote)})),df=new Map(),motifs=new Map();
 for(const d of docs)for(const t of d.terms)df.set(t,(df.get(t)??0)+1);
 for(const d of docs){
  if(performance.now()>deadline){diagnostics.partial=true;break}
  const shared=[...qt].filter(t=>d.terms.has(t));
  d.seed=shared.length>=2&&shared.some(t=>t.length>=5&&(df.get(t)??0)<=3);
  for(const m of d.f.resonance.motifs??[]){
   const ids=m.participants.map(reg.exact);
   if(!d.f.source?.id||ids.some(id=>!id)||new Set(ids).size!==ids.length||!m.participants.every(n=>contains(d.f.quote,n))||![m.en,m.ru].some(p=>contains(d.f.quote,p)))continue;
   const key=JSON.stringify([m.role,m.en,m.ru,[...ids].sort()]);
   if(!motifs.has(key))motifs.set(key,[]);
   motifs.get(key).push(d);
  }
 }
 const echoes=new Map();
 for(const group of motifs.values()){
  if(performance.now()>deadline){diagnostics.partial=true;break}
  if(group.length<2||group.length>32)continue;
  const seeds=group.filter(d=>d.seed);if(!seeds.length)continue;
  let matched=false;
  for(const d of group){
   const owner=owners.get(d.f.id);
   if(!owner||d.seed||scores.has(owner)||!seeds.some(s=>s.f.source.id!==d.f.source.id&&(owners.get(s.f.id)??s.f.id)!==owner))continue;
   echoes.set(owner,{score:1.15,family:'motif echo'});matched=true;
  }
  if(matched)diagnostics.echoGroups++;
 }
 // Do not let repeated motifs flood the contextual pool.
 for(const [id,h] of [...echoes].sort(([a],[b])=>a.localeCompare(b)).slice(0,4)){scores.set(id,h);diagnostics.echoes++}
 diagnostics.matched=scores.size;
 for(const h of scores.values())diagnostics.families[h.family]=(diagnostics.families[h.family]??0)+1;
 return {scores,diagnostics};
}
