// Lacuna: question threads are attributed historical observations, never facts.
// Derived from already source-validated active-volume episodes. No provider
// calls, no persistent secondary ledger, no automatic closure or disclosure.
const normalize=s=>String(s??'').normalize('NFKC').replace(/[\s\u2800]+/gu,' ').trim();
export function linkLacuna(history){
 const groups=new Map(),links=new Map();
 const diagnostics={questions:0,keyedQuestions:0,linkedUpdates:0,unlinkedUpdates:0,ambiguousThreads:0,unverifiedThreads:0,verifiedClosures:0};
 for(const e of history.episodes){
  if(e.kind==='unresolved')diagnostics.questions++;
  if(!['unresolved','update'].includes(e.kind)||!e.threadKey)continue;
  let g=groups.get(e.threadKey);
  if(!g){g={questions:[],updates:[]};groups.set(e.threadKey,g)}
  g[e.kind==='unresolved'?'questions':'updates'].push(e);
 }
 for(const [key,g] of groups){
  if(!g.questions.length)continue;
  diagnostics.keyedQuestions++;
  const first=g.questions[0];
  // Reusing a key for another wording/subject is ambiguous: no guessed merge.
  if(g.questions.some(q=>q.subject!==first.subject||normalize(q.text)!==normalize(first.text))){
   diagnostics.ambiguousThreads++;
   for(const q of g.questions)links.set(q.id,{threadKey:key,status:'ambiguous-key',updateCount:0});
   continue;
  }
  const updates=g.updates.filter(u=>u.subject===first.subject&&u.message>first.message);
  const info={threadKey:key,status:updates.length?'later-declarations-unreviewed':'last-declared-unanswered',firstMessage:first.message,updateCount:updates.length,
   // Bound the prompt payload. Full declarations remain in verified history.
   recentUpdates:updates.slice(-3).map(u=>({message:u.message,text:u.text,status:'attributed-unreviewed',confirmedKnows:[]}))};
  diagnostics.unverifiedThreads++;
  for(const q of g.questions)links.set(q.id,info);
  for(const u of updates){links.set(u.id,{threadKey:key,status:'linked-proposal',firstMessage:first.message});diagnostics.linkedUpdates++}
 }
 const episodes=history.episodes.map(e=>{
  const link=links.get(e.id);
  if(e.kind==='update'){if(!link)diagnostics.unlinkedUpdates++;return link?{...e,lacuna:link,transitionStatus:'linked-proposal'}:e}
  if(e.kind!=='unresolved')return e;
  return {...e,lacuna:link??{status:'last-declared-unanswered',updateCount:0}};
 });
 return {...history,episodes,unlinkedUpdates:diagnostics.unlinkedUpdates,lacuna:diagnostics};
}
