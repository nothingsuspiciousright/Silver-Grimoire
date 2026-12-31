// Retrieval policy only. A quiet scene is not evidence of resolution,
// ignorance, changed location or permission. Never edit the source journal.
import {sceneMarkerMatches} from '../../public/scene-markers.js';
import {primaryProse} from '../audit-source-packet.js';
import {nominaSearchNames,searchNameKey} from '../nomina-search.js';
import {lexicalTerms,lexicalForms,localTerms} from '../linguistic-precision.js';
const kindAllowed=new Set(['thread','state','knowledge','belief']);
const marker=/^\s*\[MEANWHILE\s*[-–—:]\s*([^\]\r\n]+)\]\s*$/gimu;
function sections(row){
 const prose=primaryProse(row).replaceAll('\u2800',' ');if(!prose||prose.length>256000)return null;
 let main='',parallel='',at=0,inside=false,count=0;
 for(const m of sceneMarkerMatches(prose,marker)){
  const end=/^END$/iu.test(m[1].trim());if(end!==inside)return null;
  const text=prose.slice(at,m.index);
  if(inside){parallel+=text+'\n';count++}else main+=text+'\n';
  inside=!end;at=m.index+m[0].length;
 }
 if(inside||!count)return null;
 return {main:main+prose.slice(at),parallel};
}
const phrase=s=>' '+searchNameKey(s)+' ';
const stop=new Set('told informed said learned heard knows observed thought thinks believes believed wants wants planned plans intends intent still already later today tonight tomorrow yesterday morning evening afternoon time day quietly stood stood looking looked voice world story matter thing felt from about since after before toward away back under around current recent previous last new first second because чтобы просто опять снова пока сегодня завтра вчера вечером утром сказал сказала узнал узнала видел видела думает думал хотел хочет планирует по-прежнему всегда потом'.split(' '));
const forms=s=>new Set(lexicalTerms(s).filter(w=>!stop.has(w)).flatMap(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)]));
export function sceneBackground(state,rows,{sceneText='',playerName='',recent=14,sourceOK=()=>false,coveredAt=()=>false,projectAudience=r=>r,journalMatch=()=>null}={}){
 const backgroundIds=new Set(),deferredIds=new Set();
 if(!String(sceneText).trim())return {backgroundIds,deferredIds};
 const namesCache=new Map(),sectionsCache=new Map(),scene=phrase(sceneText+' '+playerName),cueForms=forms(sceneText),oldestRecent=Math.max(0,rows.length-Math.max(6,Number(recent)||14));
 const alias=n=>{if(!namesCache.has(n)){const parts=searchNameKey(n).split(' '),last=parts.at(-1),forms=nominaSearchNames([{id:n,en:n,ru:n}]).get(n)??[];if(parts.length>1&&last.length>=4)forms.push(...(nominaSearchNames([{id:n,en:last,ru:last}]).get(n)??[]));namesCache.set(n,[...new Set(forms)]);}return namesCache.get(n)};
 const has=(text,names)=>names.some(n=>alias(n).some(k=>text.includes(' '+k+' ')));
 const allNames=[...new Set(state.active.flatMap(r=>r.known??[]))],nameTerms=new Set(allNames.flatMap(n=>alias(n).flatMap(x=>lexicalTerms(x).flatMap(lexicalForms))));
 const historicalIds=new Set(state.protectedHistory.filter(r=>r.branch===state.branch).map(r=>r.id));
 for(const row of state.active){
  if(row.status!=='active'||!kindAllowed.has(row.kind)||row.due||row.source>=oldestRecent||!sourceOK(row.source))continue;
  const isThread=row.kind==='thread',holders=row.known??[];
  if(!isThread&&(row.scope!=='HIDDEN'||!holders.length))continue;
  if(!sectionsCache.has(row.source))sectionsCache.set(row.source,sections(rows[row.source]));const source=sectionsCache.get(row.source);
  // Unscheduled threads are background by default when not scene-cued.
  // Other facts need an explicit completed parallel segment with a named holder.
  const offscreen=!!source&&has(phrase(source.parallel),holders),exclusive=offscreen&&!has(phrase(source.main),holders);
  if(!isThread&&!offscreen)continue;
  const ownedBy=holders.filter(n=>has(phrase(row.subject??row.id),[n]));
  if(scene.includes(' '+searchNameKey(row.id)+' ')||has(scene,isThread?ownedBy.filter(n=>!has(phrase(playerName),[n])):ownedBy)||(!isThread&&row.kind!=='state'&&has(scene,holders)))continue;
  const topics=[...new Set(lexicalTerms(row.text).filter(w=>w.length>=4&&!stop.has(w)&&!lexicalForms(w).some(x=>nameTerms.has(x))))];
  const matched=topics.filter(w=>[...lexicalForms(w),...localTerms(w).flatMap(lexicalForms)].some(x=>cueForms.has(x)));
  if(matched.length>=2)continue;
  backgroundIds.add(row.id);
  // A bound, high-confidence semantic foreground match may bring back an
  // offscreen observation before the pressure hand ranks it. Keep the row
  // background-labeled; a match is not a disclosure or new current event.
  const dense=journalMatch(row);
  const semantic=!!dense?.foreground&&dense.score>=6&&Number.isFinite(dense.contrast)&&dense.contrast>=.012;
  // Due/slot/persistent states remain delivered. Only old, independent
  // private observations or unscheduled offscreen threads with covered
  // sources may rotate; they remain open in replay and return on a cue.
  if(!semantic&&exclusive&&!has(scene,holders)&&row.scope==='HIDDEN'&&['knowledge','thread'].includes(row.kind)&&!row.slot&&!row.lifetime&&!historicalIds.has(row.id)&&!projectAudience(row).audienceWarning&&coveredAt(row.source,state.branch)&&coveredAt(row.created,state.branch))deferredIds.add(row.id);
 }
 return {backgroundIds,deferredIds};
}
