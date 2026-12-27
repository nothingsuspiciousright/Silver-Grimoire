import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveHandProjection} from '../lib/stable-memory.js';
import {balanceLivingMemory} from '../lib/eternal-memory.js';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset,estimate} from '../lib/spectrum-core.js';
import {createHash} from 'node:crypto';

const original='At home, Beatrice straightened the collar of her indigo blazer before visiting the Hart household [m9–m10].';
const protectedLine='Beatrice privately hid the secret collar insignia from Alice behind the cupboard [m7].';
const wrongPerson='Catherine pressed the collar of her velvet blouse before going to work [m8].';
const text=['# Narrative Chronicle',
 '- **E1 (Monday)**: Alice went down to the kitchen and made breakfast [m1].',
 '- **E2 (Tuesday)**: '+protectedLine,
 '- **E3 (Wednesday)**: '+wrongPerson,
 '- **E4 (Thursday)**: Alice walked through the snowy marketplace while Beatrice carried a book [m5–m6]. '+original,
 '# Hidden Knowledge',
 '- HIDDEN [m7] [KNOWS: ["Beatrice"]]: The secret collar insignia is on the inside of the cupboard.',
 '# Unresolved Threads',
 '- Alice and Beatrice discuss whether the library remains open [m10].'
].join('\n\n');
const refs=Array.from({length:10},(_,i)=>({id:'m'+(i+1),hash:'h'+(i+1)}));
const v={id:'v',title:'History',text,source:refs,from:1,to:10};
const entities=[{id:'a',en:'Alice',ru:'Алиса'},{id:'b',en:'Beatrice',ru:'Беатриса'},{id:'c',en:'Catherine',ru:'Кэтрин'}];
const make=(primary,sceneText,extra={})=>archiveHandProjection({stableConfig:{living:true}},[{v,start:0,end:10}],new Map(),estimate,{primary,sceneText,entities,...extra}).cards;
test('exact cited boundary fragment is independently recallable from a shared actor and bilingual topic, never from names alone',()=>{
 const cards=make('Алиса спрашивает, нравятся ли тебе воротнички.','Алиса и Беатриса говорят об одежде.');
 const excerpts=cards.filter(x=>x.archiveFragment);
 assert.equal(excerpts.length,1);
 const e=excerpts[0],parent=cards.find(r=>r.id===e.parentCard);
 assert.equal(e.f.text,original);assert.deepEqual(e.sourceRanges,[[9,10]]);assert.equal(e.f.hidden,true);assert.deepEqual(e.f.knows,[]);
 assert.match(e.line,/not current state or disclosure/);assert(parent.f.text.includes(original));assert(!e.line.includes(protectedLine));assert(!e.line.includes(wrongPerson));
 assert.equal(make('Алиса и Беатриса пьют чай.','Алиса и Беатриса на кухне.').filter(x=>x.archiveFragment).length,0);
 assert.equal(make('Алиса.','Алиса и Беатриса в комнате.').filter(x=>x.archiveFragment).length,0);
 assert.equal(make('Воротнички красивые.','Джон и Роберт в комнате.').filter(x=>x.archiveFragment).length,0);
 assert.equal(make('Воротнички красивые.','Алиса и Беатриса в комнате.',{entities:[...entities,{id:'another',en:'Beatrice',ru:'Беатриса'}]}).filter(x=>x.archiveFragment).length,0);
 assert.equal(v.text,text);
});
test('fragment source boundaries, protected sections, uncertain or dependent sentences and conflicting whole episodes are not split or doubled',()=>{
 const invalid=[
  'They straightened the collar of her indigo blazer before visiting the Hart household [m9–m10].',
  'Beatrice planned to buy another blazer with a large collar next week [m9–m10].',
  'Beatrice straightened the collar of her indigo blazer [m9] while Alice smiled at the parcel [m10].',
  'Beatrice straightened the collar of her blazer [m100].'
 ];
 for(const replacement of invalid){
  const altered={...v,text:text.replace(original,replacement)};
  const cards=archiveHandProjection({stableConfig:{living:true}},[{v:altered,start:0,end:10}],new Map(),estimate,{primary:'Воротнички красивые.',sceneText:'Алиса и Беатриса в комнате.',entities}).cards;
  assert(!cards.some(x=>x.archiveFragment),replacement);
 }
 const cards=make('Алиса спрашивает о воротничках.','Алиса и Беатриса в комнате.');
 const e=cards.find(x=>x.archiveFragment),p=cards.find(x=>x.id===e.parentCard),episode={...e,id:e.fragmentOf,archiveFragment:false,episodeCard:true,line:'Full episode: '+original,score:11};
 for(const indexedMembership of [true,false]){
  const opts={protectedLines:['mandatory'],optionalRecords:[{...e,score:12},episode,{...p,score:10}],render:(b,s)=>[...b,...s.map(r=>r.line)].join('\n'),measure:estimate,target:24000,indexedMembership,archiveOpportunity:true};
  const result=balanceLivingMemory(opts);assert.deepEqual(result.diagnostics.selectedIds,[e.id]);assert(result.diagnostics.selectedTokens<=opts.target);
 }
});
test('real compiler picks a fragment under the existing cap, never the protected neighboring claims',()=>{
 const rows=Array.from({length:10},(_,i)=>({mes:'Alice and Beatrice were discussing a past event '+i+'.',_memoryRef:refs[i]}));
 rows.push({mes:'<ru>Алиса посмотрела на Беатрису в гостиной.</ru><en><details closed><summary>recap</summary>They had a quiet afternoon.</details></en>',_memoryRef:{id:'recent',hash:'recent'}});
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},volumes:[{...v,approvedAt:'reviewed'}],entities};
 const run=draft=>compile({rows,memory,preset:defaultPreset(),persona:{name:'Алиса'},settings:{context:64000,output:1500,recapOnly:true,recapDepth:4},draft});
 const before=JSON.stringify({rows,memory}),p=run('Мне нравятся воротнички. А тебе, Беатриса?');
 assert.equal(p.blocked,false,p.warnings.join(' '));assert(p.budget.memoryBudget.delivered<=24000);
 // Under pressure with a small fixture the archive hand can still admit the
 // full parent if ample space; source-bound text must remain reachable.
 const wire=p.messages.filter((m,i)=>p.trace[i]?.source?.startsWith('memory:')).map(m=>m.content).join('\n');
 assert(wire.includes(original));
 assert.equal(JSON.stringify({rows,memory}),before);
 // Changed source: old volume cannot take part in archive retrieval.
 rows[8]={...rows[8],_memoryRef:{...rows[8]._memoryRef,hash:'changed'}};
 const stale=run('Мне нравятся воротнички. А тебе, Беатриса?');
 assert(!stale.messages.filter((m,i)=>stale.trace[i]?.source?.startsWith('memory:')).some(m=>m.content.includes(original)));
});

test('multiple relevant cited sentences can coexist in the measured hand, without their whole parent',()=>{
 const second='Beatrice folded the long sleeves of her jacket carefully into the canvas suitcase before the visit [m6].';
 const altered={...v,text:text.replace(original,second+' '+original)};
 const cards=archiveHandProjection({stableConfig:{living:true}},[{v:altered,start:0,end:10}],new Map(),estimate,{primary:'Алиса спрашивает Беатрису про воротнички и рукава.',sceneText:'Алиса и Беатриса выбирают одежду.',entities}).cards;
 const excerpts=cards.filter(c=>c.archiveFragment);assert.equal(excerpts.length,2);
 const parent=cards.find(c=>c.id===excerpts[0].parentCard);
 const result=balanceLivingMemory({protectedLines:['mandatory'],optionalRecords:[...excerpts.map(e=>({...e,score:12})),{...parent,score:10}],render:(b,s)=>[...b,...s.map(r=>r.line)].join('\n'),measure:estimate,target:24000,archiveOpportunity:true});
 assert.deepEqual(new Set(result.diagnostics.selectedIds),new Set(excerpts.map(e=>e.id)));
 assert(result.content.includes(second));assert(result.content.includes(original));
 assert(result.diagnostics.selectedTokens<=24000);
});

test('a large archive with a distant relevant sentence exposes only bounded topic-matched fragment candidates',()=>{
 const count=1000,source=Array.from({length:count+2},(_,i)=>({id:'r'+(i+1),hash:'h'+(i+1)}));
 const last='Beatrice adjusted the collar of her indigo blazer before the visit [m1001–m1002].';
 const body=['# Narrative Chronicle',...Array.from({length:count},(_,i)=>'- **E'+(i+1)+' (Old scene)**: Alice and Beatrice admired the arrangement of the wooden furniture and ceramic plates at the market as the daylight faded beyond the windows [m'+(i+1)+'].'),
 '- **E1001 (Evening)**: '+last].join('\n\n');
 const cards=archiveHandProjection({stableConfig:{living:true}},[{v:{id:'long',title:'Long history',text:body,source},start:0,end:count+2}],new Map(),estimate,{primary:'Мне нравится воротничок, Беатриса.',sceneText:'Алиса и Беатриса дома.',entities}).cards;
 const fragments=cards.filter(x=>x.archiveFragment);assert(fragments.length<=6);assert(fragments.some(x=>x.f.text===last));assert(!fragments.some(x=>x.f.text.includes('ceramic plates')));
});

test('independently recalled small archive excerpt receives a bounded opportunity before dense optional records saturate the hand',()=>{
 const fragment=make('Алиса спрашивает про воротнички.','Алиса и Беатриса дома.').find(x=>x.archiveFragment);
 const protectedLine='P'.repeat(100),dense={id:'dense',index:12,line:'D'.repeat(1300),f:{kind:'genesis'},score:30,denseForeground:true,denseRank:1};
 const opts={protectedLines:[protectedLine],optionalRecords:[dense,{...fragment,score:12,archiveForeground:true}],render:(b,s)=>[...b,...s.map(r=>r.line)].join('\n'),measure:s=>s.length,target:24000,fixed:22500,archiveOpportunity:true};
 for(const indexedMembership of [true,false]){
  const result=balanceLivingMemory({...opts,indexedMembership});
  assert.equal(result.diagnostics.archiveFirst?.id,fragment.id);
  assert(result.diagnostics.selectedIds.includes(fragment.id));
  assert(!result.diagnostics.selectedIds.includes(dense.id));
  assert(result.diagnostics.selectedTokens+opts.fixed<=opts.target);
  const unmatched=balanceLivingMemory({...opts,indexedMembership,optionalRecords:[dense]});
  assert.deepEqual(unmatched.diagnostics.selectedIds,[dense.id]);
  const due={id:'due',index:11,line:'T'.repeat(1200),score:100,temporalPriority:true,denseForeground:false};
  const tight=balanceLivingMemory({...opts,indexedMembership,optionalRecords:[due,{...fragment,score:12,archiveForeground:true}]});
  assert(tight.diagnostics.selectedIds.includes(due.id));
  assert(!tight.diagnostics.selectedIds.includes(fragment.id));
  assert(tight.diagnostics.selectedTokens+opts.fixed<=opts.target);
 }
});

test('NPC fallback recalls a connected cited excerpt only when direct player search is empty',()=>{
 const npcCue='Беатриса говорила, что воротнички и рукава старинной одежды ей нравятся.';
 const scene='Алиса и Беатриса беседуют в комнате.';
 const pull=primary=>make(primary,scene,{npcCue}).filter(x=>x.archiveFragment);
 for(const reply of ['Расскажи подробнее.','"Расскажи подробнее, пожалуйста", — попросила Алиса.','Tell me more.']){
  const excerpts=pull(reply);
  assert.equal(excerpts.length,1,reply);
  assert.equal(excerpts[0].f.text,original);
  assert.equal(excerpts[0].fragmentCue,'npc');
  assert.deepEqual(excerpts[0].f.knows,[]);
  assert(!excerpts[0].line.includes(protectedLine));
 }
 for(const reply of ['Алиса.','Давай заварим чай.','Поговорим о работе.'])assert.equal(pull(reply).length,0,reply);
 const direct=pull('Мне нравятся воротнички, Беатриса.');
 assert.equal(direct.length,1);
 assert.equal(direct[0].fragmentCue,undefined);
 const related=make('Что сказала портниха?',scene,{npcCue:'Портниха показала Беатрисе воротнички. Алиса налила чай.'}).filter(x=>x.archiveFragment);
 assert.equal(related.length,1);
 assert.equal(related[0].f.text,original);
 assert.equal(related[0].fragmentCue,'npc');
});

test('compiler carries the adjacent NPC fallback into the bounded archive hand for send and swipe',()=>{
 const rows=Array.from({length:10},(_,i)=>({mes:'Alice and Beatrice were discussing a past event '+i+'.',_memoryRef:refs[i]}));
 rows.push({mes:'<mobile_header location="Home" date="2005-02-15"/><ru>Беатриса сказала Алисе, что воротнички на старых жакетах очень красивы.</ru><en><details closed><summary>recap</summary>They admired old clothing.</details></en>',_memoryRef:{id:'npc',hash:'npc'}});
 // Force the full parent to exceed the configured hand without inventing a
 // new source. Ordinary irrelevant text deliberately has no candidate citation.
 const large=text.replace(original,('An unrelated description of a landscape and its architecture. '.repeat(1800))+'[m5–m6]. '+original);
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:12000,worldPulseEnabled:false,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},volumes:[{...v,text:large,approvedAt:'reviewed'}],entities};
 const run=(rows,draft,mode)=>compile({rows,memory,preset:defaultPreset(),persona:{name:'Алиса'},settings:{context:64000,output:1500,recapOnly:true,recapDepth:4},draft,generationType:mode,replacementPending:mode==='swipe'});
 const user={mes:'Расскажи подробнее.',is_user:true,_memoryRef:{id:'reply',hash:'reply'}};
 for(const p of [run(rows,user.mes,'normal'),run([...rows,user],'','swipe')]){
  assert.equal(p.blocked,false,p.warnings.join(' '));
  assert(p.budget.memoryBudget.delivered<=12000);
  assert(p.memory.evidence.hand.npcFragmentCandidates>0);
  assert(p.memory.evidence.hand.npcFragmentSelected>0);
  assert(p.memory.evidence.sceneRecall.selected>0);
  const sceneAt=p.trace.findIndex(x=>x.source==='memory:scene-recall');
  assert(sceneAt>p.trace.findIndex(x=>x.source==='memory:verified'));
  assert(p.messages[sceneAt].content.includes(original));
  const wire=p.messages.filter((m,i)=>p.trace[i]?.source?.startsWith('memory:')).map(m=>m.content).join('\n');
  assert(wire.includes(original));
  assert.equal(wire.split(original).length-1,1);
 }
 const unrelated=run(rows,'Алиса, давай выпьем чай.','normal');
 assert.equal(unrelated.memory.evidence.hand.npcFragmentCandidates,0);
});

test('validated cited original prose can replace an unfocused summary at no greater measured cost',()=>{
 const actual='Beatrice adjusted her indigo blazer collar beside the mirror.';
 const rows=refs.map((r,i)=>({mes:'<ru>Unrelated source narration.</ru>',_memoryRef:r}));
 rows[8]={...rows[8],mes:'<ru>'+actual+' Alice went outside.</ru>'};
 const context={primary:'Беатриса, мне нравятся воротнички.',sceneText:'Алиса и Беатриса дома.',entities};
 const pull=(rs,extra={})=>archiveHandProjection({stableConfig:{living:true}},[{v,start:0,end:10}],new Map(),estimate,{...context,rows:rs,...extra}).cards.find(x=>x.archiveFragment);
 const base=pull([]),source=pull(rows);
 assert(source.originalExcerpt);assert.equal(source.originalMessage,9);
 assert(source.line.includes(actual));assert(!source.line.includes('Alice went outside.'));
 assert.equal(source.f.text,base.f.text);assert.deepEqual(source.f.knows,[]);
 assert(estimate(source.line)<=estimate(base.line));
 assert.equal(source.id,base.id);assert.equal(source.parentCard,base.parentCard);
 assert.equal(source.line.includes('not current state or disclosure'),true);
 const braille=rows.slice();braille[8]={...rows[8],mes:'<ru>'+actual.replaceAll(' ','\u2800')+'</ru>'};
 assert(pull(braille).line.includes(actual.replaceAll(' ','\u2800')));
 const reject=(bad,extra={})=>{const copy=rows.slice();copy[8]=bad;const x=pull(copy,extra);assert.equal(x.originalExcerpt,undefined);assert.equal(x.line,base.line)};
 reject({...rows[8],_memoryRef:{id:'m9',hash:'changed'}});
 reject({...rows[8],swipes:['different'],swipe_id:0});
 reject({...rows[8],is_user:true});
 reject({...rows[8],is_hidden:true});
 reject({...rows[8],mes:'<ru>[MEANWHILE - elsewhere]\n'+actual+'</ru>'});
 reject({...rows[8],mes:'<ru>[TIMESKIP - tomorrow]\n'+actual+'</ru>'});
 reject({...rows[8],mes:'<ru>Unrelated.</ru><en>'+actual+'</en>'});
 reject({...rows[8],mes:'<ru>Beatrice secretly adjusted her indigo blazer collar beside the mirror.</ru>'});
 reject({...rows[8],mes:'<ru>Beatrice imagined adjusting her indigo blazer collar beside the mirror.</ru>'});
 reject({...rows[8],mes:'<ru>Catherine adjusted her indigo blazer collar beside the mirror.</ru>'});
 reject(rows[8],{current:Array(10).fill(true).map((x,i)=>i!==8)});
 const outside=rows.slice();outside[8]={...rows[8],mes:'<ru>Unrelated.</ru>'};outside[3]={...rows[3],mes:'<ru>'+actual+'</ru>'};
 assert.equal(pull(outside).line,base.line);
 assert.equal(v.text,text);
});
test('original source refinement works for a non-clothing detail and does not widen the source range',()=>{
 const sentence='Alice tucked her brass compass into the canvas satchel on the station bench.';
 const summary='At the station Alice discussed timetables with Beatrice while straightening her brass compass before boarding [m9–m10].';
 const altered={...v,text:text.replace(original,summary)};
 const rows=refs.map((r,i)=>({mes:'<ru>Unrelated.</ru>',_memoryRef:r}));
 rows[9]={...rows[9],mes:'<ru>'+sentence+'</ru>'};
 const p=archiveHandProjection({stableConfig:{living:true}},[{v:altered,start:0,end:10}],new Map(),estimate,{primary:'brass compass',sceneText:'Alice and Beatrice travel by train.',entities,rows}).cards.find(x=>x.archiveFragment);
 assert(p.originalExcerpt);assert.equal(p.originalMessage,10);assert(p.line.includes(sentence));
 assert.deepEqual(p.f.knows,[]);
});

test('distilled Chronicle accepts plain cited historical bullets and compound headings without exposing neighboring sections',()=>{
 const plain=['# Entities','Beatrice and Alice.','# Narrative Chronicle','- **Volume 1 [m1–m10]:**',
  '- '+original,
  '- Beatrice privately hid the secret collar insignia behind the cupboard [m7].',
  '- Beatrice sorted stone samples at the station; Alice wrote a letter; Catherine bought a new hat [m3–m4].',
  '- Beatrice left her green velvet handbag on the table before returning home [m2].',
  '# Relationships, Preferences & World Rules','- Beatrice enjoys secret silk collar insignias [m7].',
  '# Hidden Knowledge','- HIDDEN [m7]: private collar insignia [m7].','# Unresolved Threads','An outstanding matter.'].join('\n\n');
 const read=primary=>archiveHandProjection({stableConfig:{living:true}},[{v:{...v,text:plain},start:0,end:10}],new Map(),estimate,{primary,sceneText:'Алиса и Беатриса дома.',entities}).cards;
 const cards=read('Алиса спрашивает Беатрису про воротнички.');const fragments=cards.filter(x=>x.archiveFragment);
 assert.equal(fragments.length,1);assert.equal(fragments[0].f.text,original);assert.deepEqual(fragments[0].sourceRanges,[[9,10]]);
 assert.equal(fragments[0].f.hidden,true);assert.deepEqual(fragments[0].f.knows,[]);
 assert(cards.some(x=>x.f.text.startsWith('# Relationships, Preferences & World Rules')));
 assert(!read('Беатриса смотрела с каменным лицом.').some(x=>x.archiveFragment));
 assert(!read('Беатриса.').some(x=>x.archiveFragment));
 assert(!read('Беатриса, выпьем чай.').some(x=>x.archiveFragment));
 assert(!read('Беатриса, выпьем зелёный чай.').some(x=>x.archiveFragment));
});

test('a compressed epoch keeps original member excerpts searchable when the distilled text omits the detail',async()=>{
 const {archiveProjection,epochSnapshot}=await import('../lib/stable-memory.js');
 const first={id:'first',title:'Early volume',from:1,to:5,source:refs.slice(0,5),text:'# Narrative Chronicle\n\n- '+('Alice walked down an ordinary road. '.repeat(180))+'[m1–m5].'};
 const second={id:'second',title:'Later volume',from:6,to:10,source:refs.slice(5),text:'# Narrative Chronicle\n\n- **E1 (Thursday)**: '+original+'\n\n- '+('Alice watched the rain. '.repeat(180))+'[m6–m8].'};
 const epoch={id:'epoch',title:'Epoch',volumes:[first.id,second.id],partitionVersion:2};
 const state={...emptyMemory(),epochConfig:{enabled:true},stableConfig:{living:true},volumes:[first,second],epochs:[epoch]};
 const snap=epochSnapshot(state,epoch.id);epoch.distillation={signature:snap.signature,approvedAt:'reviewed',protectionVersion:2,text:'# Narrative Chronicle\n\n- Alice and Beatrice visited the Hart household [m9–m10].'};
 const accepted=[{v:first,start:0,end:5},{v:second,start:5,end:10}];
 const request=primary=>archiveProjection(state,accepted,primary,entities,null,[],estimate,null,{deckPressure:true,primary,sceneText:'Алиса и Беатриса разговаривают дома.'});
 const p=request('Алиса спрашивает Беатрису про воротнички.');
 assert.equal(p.diag.epochs,1);
 const fragment=p.cards.find(x=>x.id.startsWith('archive-card:member:second:fragment:'));
 assert(fragment);assert.equal(fragment.f.text,original);assert.deepEqual(fragment.f.knows,[]);
 assert(!p.cards.some(x=>x.id==='archive-card:volume:second:0'));
 const parent=p.cards.find(x=>x.id===fragment.parentCard);assert(parent);
 const hand=balanceLivingMemory({protectedLines:['core'],optionalRecords:[{...fragment,score:12,archiveForeground:true},{...parent,score:10}],render:(b,s)=>[...b,...s.map(r=>r.line)].join('\n'),measure:estimate,target:24000,archiveOpportunity:true});
 assert(hand.diagnostics.selectedIds.includes(fragment.id));assert(!hand.diagnostics.selectedIds.includes(parent.id));
 assert(!request('Алиса просит Беатрису налить чаю.').cards.some(x=>x.archiveFragment));
});
