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

test('an explicitly linked earlier arrangement is recallable without pretending it happened',()=>{
 const plan='At the station, Alice and Beatrice chose the brass compass for the autumn exhibition and agreed to reserve it for collection on Friday [m5–m6].';
 const topic='- **Autumn railway exhibition**: Alice and Beatrice are preparing the display for the railway exhibition [m5–m6, m9].';
 const src=['# Narrative Chronicle','- '+plan,'- Alice and Beatrice drank tea after their meeting [m7].','# Unresolved Threads',topic].join('\n\n');
 const project=(text=src,query='autumn railway exhibition',sceneText='Alice and Beatrice are discussing the railway exhibition.',primary='That looks elegant, Alice.')=>archiveHandProjection({stableConfig:{living:true}},[{v:{...v,text},start:0,end:10}],new Map(),estimate,{primary,query,sceneText,entities}).cards.filter(c=>c.archivePlan);
 const found=project();assert.equal(found.length,1);const c=found[0];
 assert.equal(c.f.text,plan);assert.deepEqual(c.sourceRanges,[[5,6]]);assert.deepEqual(c.f.knows,[]);assert(c.f.hidden);
 assert.match(c.line,/earlier arrangement, not current state or disclosure/);assert.match(c.line,/newer confirmed facts prevail/);assert(!c.line.includes('preparing the display'));
 assert.equal(project(src,'coffee at home','Alice and Beatrice drink coffee.').length,0);
 assert.equal(project(src,'autumn railway exhibition','Alice and Beatrice are drinking coffee.').length,0);
 assert.equal(project(src,'coffee','Alice and Beatrice are discussing the railway exhibition.').length,0);
 assert.equal(project(src,'autumn railway exhibition','Catherine is discussing the railway exhibition.','That looks elegant, Catherine.').length,0);
 assert.equal(project(src.replace('agreed to reserve','might agree to reserve')).length,0);
 assert.equal(project(src.replace('agreed to reserve','secretly agreed to reserve')).length,0);
 assert.equal(project(src.replace('[m5–m6, m9]','[m8–m9]')).length,0);
 assert.equal(project(src.replace('[m5–m6, m9]','[m5–m6, m99]')).length,0);
 assert.equal(project(src.replace('autumn exhibition','watermill repair')).length,0);
 // A direct detail can also retrieve a joint plan with no topic heading.
 assert.equal(project(src.split('# Unresolved Threads')[0], 'brass compass', 'Alice and Beatrice discuss a brass compass.', 'Alice, shall we collect the brass compass?').length,1);
 assert.equal(src.includes(plan),true);
});

test('shared cap gives a small source-linked plan an opportunity before broad dense recall without displacing due states',()=>{
 const arrangement={id:'plan',index:1,archiveCard:true,archiveFragment:true,archivePlan:true,archiveForeground:true,sceneEligible:true,score:12,line:'P'.repeat(100)};
 const due={id:'due',index:2,sceneEligible:true,score:100,temporalPriority:2,line:'D'.repeat(50)};
 const dense={id:'dense',index:3,sceneEligible:true,score:12,denseForeground:true,denseRank:1,line:'B'.repeat(220)};
 const render=(b,s)=>[...b,...s.map(x=>x.line)].join('');
 const result=balanceLivingMemory({protectedLines:['C'.repeat(11700)],optionalRecords:[arrangement,due,dense],render,measure:x=>x.length,target:12000,archiveOpportunity:true});
 assert(result.diagnostics.selectedIds.includes('due'));assert(result.diagnostics.selectedIds.includes('plan'));assert(result.content.length<=12000);
 const tight=balanceLivingMemory({protectedLines:['C'.repeat(11880)],optionalRecords:[arrangement,due,dense],render,measure:x=>x.length,target:12000,archiveOpportunity:true});
 assert.deepEqual(tight.diagnostics.selectedIds,['due']);assert(tight.content.length<=12000);
});

test('compiler retains arrangement only once on send and saved-user swipe, and respects a new scene',()=>{
 const plan='At the station, Alice and Beatrice chose the brass compass for the autumn exhibition and agreed to reserve it for collection on Friday [m5–m6].';
 const t=['# Narrative Chronicle','- '+('An unrelated description of the landscape and its architecture. '.repeat(1800))+'[m1–m4].','- '+plan,'- Alice and Beatrice drank tea after their meeting [m7].','# Unresolved Threads','- **Autumn railway exhibition**: Alice and Beatrice are preparing the display [m5–m6, m9].'].join('\n\n');
 const archived=refs.map((r,i)=>({mes:'Unrelated source narration '+i,_memoryRef:r}));
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:12000,worldPulseEnabled:false,stableConfig:{living:true},volumes:[{...v,text:t,approvedAt:'reviewed'}],entities};
 const npc={mes:'<mobile_header location="Station" date="1905-10-12" time="10:00" /><ru>Alice and Beatrice discuss the autumn railway exhibition.</ru><en><details closed><summary>recap</summary>Alice and Beatrice discuss the autumn railway exhibition.</details></en>',_memoryRef:{id:'npc',hash:'npc'}};
 const rows=[...archived,npc],draft='That looks elegant, Alice.';
 const run=(rs,d,type)=>compile({rows:rs,memory,preset:defaultPreset(),persona:{name:'Alice'},settings:{context:100000,output:15000,recapOnly:true,recapDepth:4},draft:d,generationType:type,replacementPending:type==='swipe'});
 for(const [rs,d,type] of [[rows,draft,'normal'],[[...rows,{mes:draft,is_user:true,_memoryRef:{id:'usr',hash:'usr'}}],'','swipe']]){
  const p=run(rs,d,type);assert.equal(p.blocked,false);
  assert.equal(p.memory.evidence.hand.planFragmentSelected,1);
  const memoryWire=p.messages.filter((m,i)=>p.trace[i]?.source?.startsWith('memory:')).map(m=>m.content).join('\n');
  assert.equal(memoryWire.split('[ARCHIVED PLAN · ').length-1,1);assert(memoryWire.includes(plan));assert(p.budget.memoryBudget.delivered<=24000);
 }
 const shift=run(rows,'[LOCATION CHANGE - Beach]\nAlice and Beatrice look out at the sea.','normal');
 assert.equal(shift.memory.evidence.hand?.planFragmentCandidates??0,0);
 const stale=rows.slice();stale[4]={...stale[4],_memoryRef:{id:'m5',hash:'changed'}};
 assert.equal(run(stale,draft,'normal').memory.evidence.hand?.planFragmentSelected??0,0);
});

test('shared allocator reaches the exact historical plan on send and swipe, never an invented completion, and abstains on a shifted scene',()=>{
 const plan='At the station, Alice and Beatrice chose the brass compass for the autumn exhibition and agreed to reserve it for collection on Friday [m5–m6].';
 const t=['# Narrative Chronicle','- '+('An unrelated description of the landscape and its architecture. '.repeat(1800))+'[m1–m4].','- '+plan,'- Alice and Beatrice drank tea after their meeting [m7].','# Unresolved Threads','- **Autumn railway exhibition**: Alice and Beatrice are preparing the display [m5–m6, m9].'].join('\n\n');
 const archived=refs.map((r,i)=>({mes:'Unrelated source narration '+i,_memoryRef:r}));
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:12000,worldPulseEnabled:false,stableConfig:{living:true},volumes:[{...v,text:t,approvedAt:'reviewed'}],entities};
 const npc={mes:'<mobile_header location="Station" date="1905-10-12" time="10:00" /><ru>Alice and Beatrice discuss the autumn railway exhibition.</ru><en><details closed><summary>recap</summary>Alice and Beatrice discuss the autumn railway exhibition.</details></en>',_memoryRef:{id:'npc',hash:'npc'}};
 const rows=[...archived,npc],draft='That looks elegant, Alice.';
 const run=(rs,d,type)=>compile({rows:rs,memory:{...memory,sharedAllocatorEnabled:true},preset:defaultPreset(),persona:{name:'Alice'},settings:{context:100000,output:15000,recapOnly:true,recapDepth:4},draft:d,generationType:type,replacementPending:type==='swipe'});
 const before=JSON.stringify({rows,memory});
 const wire=c=>c.messages.filter((m,i)=>c.trace[i]?.source?.startsWith('memory:')).map(m=>m.content).join('\n');
 for(const [rs,d,type] of [[rows,draft,'normal'],[[...rows,{mes:draft,is_user:true,_memoryRef:{id:'usr',hash:'usr'}}],'','swipe']]){
  const p=run(rs,d,type);
  assert.equal(p.memory.evidence.sharedAllocation?.status,'selected',JSON.stringify(p.memory.evidence.sharedAllocation));
  assert.equal(p.blocked,false,p.warnings.join(' '));assert(p.budget.memoryBudget.delivered<=12000);
  assert.equal(p.memory.evidence.hand.planFragmentSelected,1);
  assert.equal(wire(p).split('[ARCHIVED PLAN · ').length-1,1);
  assert(wire(p).includes(plan));assert.match(wire(p),/not current state or disclosure/);
 }
 const shift=run(rows,'[LOCATION CHANGE - Beach]\nAlice and Beatrice look out at the sea.','normal');
 assert.equal(shift.memory.evidence.sharedAllocation?.status,'selected');
 assert.equal(shift.memory.evidence.hand?.planFragmentSelected??0,0);
 assert(!wire(shift).includes(plan));
 const stale=rows.slice();stale[4]={...stale[4],_memoryRef:{id:'m5',hash:'changed'}};
 assert.equal(run(stale,draft,'normal').memory.evidence.hand?.planFragmentSelected??0,0);
 assert.equal(JSON.stringify({rows,memory}),before);
});

test('shared allocator keeps a later selected-branch cancellation with an older plan; a proposal and sibling cancellation do not create a result',()=>{
 const plan='At the station, Alice and Beatrice chose the brass compass for the autumn exhibition and agreed to reserve it for collection on Friday [m5–m6].';
 const add={op:'ADD',id:'brass_compass_exhibition',kind:'task',text:'Alice and Beatrice agreed to reserve the brass compass for the autumn exhibition.',scope:'HIDDEN',known:['Alice','Beatrice']};
 const cancel={op:'CANCEL',id:add.id,text:'Alice and Beatrice explicitly cancelled the brass compass reservation for the exhibition.'};
 const replacement={op:'ADD',id:'silver_compass_exhibition',kind:'task',text:'Alice and Beatrice agreed to reserve the silver compass instead for the autumn exhibition.',scope:'HIDDEN',known:['Alice','Beatrice']};
 const envelope=(text,ops=[])=>'<ru>'+text+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+text+'</details></en>';
 const make=(kind)=>{
  const rows=refs.map((r,i)=>({mes:envelope('Unrelated source narration '+i),_memoryRef:r}));
  rows[4].mes=envelope(add.text,[add]);rows[5].mes=envelope('Alice and Beatrice discussed the chosen brass compass.');
  const current=kind==='cancel'||kind==='replace'?envelope(cancel.text+(kind==='replace'?' '+replacement.text:''),kind==='replace'?[cancel,replacement]:[cancel]):envelope('Alice wondered whether the reservation might be cancelled, but neither made a decision.');
  rows[7].mes=current;
  if(kind==='sibling'){rows[7].swipes=[current,envelope(cancel.text,[cancel])];rows[7].swipe_id=0;}
  const text=['# Narrative Chronicle','- '+plan,'- '+('An unrelated description of scenery. '.repeat(2000))+'[m1–m4].','# Unresolved Threads','- **Autumn exhibition**: Alice and Beatrice discussed the exhibition [m5–m6, m9].'].join('\n\n');
  const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:12000,worldPulseEnabled:true,stableConfig:{living:true},volumes:[{...v,text,approvedAt:'reviewed'}],entities};
  rows.push({mes:envelope('Alice and Beatrice discuss the autumn exhibition and the brass compass.'),_memoryRef:{id:'npc',hash:'npc'}});
  return {rows,memory};
 };
 for(const kind of ['cancel','replace','proposal','sibling']){
  const {rows,memory}=make(kind),before=JSON.stringify({rows,memory});
  for(const swipe of [false,true]){
   const draft='Alice, what about the brass compass for the exhibition?',rs=swipe?[...rows,{mes:draft,is_user:true,_memoryRef:{id:'usr',hash:'usr'}}]:rows;
   const c=compile({sharedMemoryAllocator:true,rows:rs,memory,preset:defaultPreset(),persona:{name:'Alice'},settings:{context:100000,output:15000,recapOnly:true,recapDepth:4},draft:swipe?'':draft,generationType:swipe?'swipe':'normal',replacementPending:swipe});
   const wire=c.messages.filter((m,i)=>c.trace[i]?.source?.startsWith('memory:')).map(m=>m.content).join('\n');
   assert.equal(c.memory.evidence.sharedAllocation?.status,'selected',kind+JSON.stringify(c.memory.evidence.sharedAllocation));assert(!c.blocked,kind+c.warnings.join(' '));assert(c.budget.memoryBudget.delivered<=12000);
   assert(wire.includes(plan),kind);assert(wire.includes('original knowledge restrictions remain'));
   assert.equal(wire.includes(cancel.text),kind==='cancel'||kind==='replace',kind);
   assert.equal(wire.includes(replacement.text),kind==='replace',kind);
  }
  assert.equal(JSON.stringify({rows,memory}),before);
 }
});

test('a negated agreement cannot enter the historical plan lane; an explicit negative decision retains its own meaning',()=>{
 const topic='- **Выставка железной дороги**: Алиса и Беатриса обсуждают экспозицию выставки [m5–m6, m9].';
 const project=sentence=>archiveHandProjection({stableConfig:{living:true}},[{v:{...v,text:['# Narrative Chronicle','- '+sentence,'# Unresolved Threads',topic].join('\n\n')},start:0,end:10}],new Map(),estimate,{primary:'Алиса, что насчёт латунного компаса на выставке?',query:'Алиса Беатриса латунный компас выставка',sceneText:'Алиса и Беатриса обсуждают латунный компас на выставке.',entities}).cards.filter(c=>c.archivePlan);
 assert.equal(project('Алиса и Беатриса не договорились забрать латунный компас для выставки в пятницу [m5–m6].').length,0);
 const negative=project('Алиса и Беатриса решили не бронировать латунный компас для выставки в пятницу [m5–m6].');
 assert.equal(negative.length,1);assert.match(negative[0].line,/earlier decision not to proceed, not a completed cancellation/);assert.match(negative[0].f.text,/решили не бронировать/);
});

test('dated epoch sections must not disable original member detail recall',async()=>{
 const {archiveProjection,epochSnapshot}=await import('../lib/stable-memory.js');
 const first={id:'first',title:'Early volume',from:1,to:5,source:refs.slice(0,5),text:'# Narrative Chronicle\n\n- '+('Alice walked down an ordinary road. '.repeat(180))+'[m1–m5].'};
 const second={id:'second',title:'Later volume',from:6,to:10,source:refs.slice(5),text:'# Narrative Chronicle\n\n- **E1 (Thursday)**: '+original+'\n\n- '+('Alice watched the rain. '.repeat(180))+'[m6–m8].'};
 const epoch={id:'epoch',title:'Epoch',volumes:[first.id,second.id],partitionVersion:2};
 const state={...emptyMemory(),epochConfig:{enabled:true},stableConfig:{living:true},volumes:[first,second],epochs:[epoch]};
 const snap=epochSnapshot(state,epoch.id);
 epoch.distillation={signature:snap.signature,approvedAt:'reviewed',protectionVersion:2,text:'# Narrative Chronicle\n\n## Monday, 5 March\n\n- Alice took a walk [m1–m5].\n\n## Thursday, 8 March\n\n- Alice and Beatrice visited the Hart household [m9–m10].'};
 const accepted=[{v:first,start:0,end:5},{v:second,start:5,end:10}];
 const request=primary=>archiveProjection(state,accepted,primary,entities,null,[],estimate,null,{deckPressure:true,primary,sceneText:'Алиса и Беатриса разговаривают дома.'});
 const p=request('Алиса спрашивает Беатрису про воротнички.');
 assert.equal(p.diag.epochs,1);
 const fragment=p.cards.find(x=>x.id.startsWith('archive-card:member:second:fragment:'));
 assert(fragment,'compressed dated sections lost source member detail');
 assert.equal(fragment.f.text,original);
 assert.deepEqual(fragment.sourceRanges,[[9,10]]);
 assert.deepEqual(fragment.f.knows,[]);
 const parent=p.cards.find(x=>x.id===fragment.parentCard);
 assert(parent?.f.text.includes('Thursday, 8 March'));
 assert(!parent.f.text.includes('Monday, 5 March'));
 const before=JSON.stringify(state);
 const rows=refs.map(ref=>({mes:'Ordinary historical scene.',_memoryRef:ref}));
 rows.push({mes:'<ru>Алиса и Беатриса разговаривают дома.</ru><en>They talk at home.</en>',_memoryRef:{id:'npc',hash:'npc'}});
 const cue='Алиса спрашивает Беатрису про воротнички.';
 const memory={...state,mode:'chronicle',recent:1,budget:16000,worldPulseEnabled:false,sharedAllocatorEnabled:true,entities};
 const last={mes:cue,is_user:true,_memoryRef:{id:'cue',hash:'cue'}};
 for(const generationType of ['send','swipe']){
  const c=compile({rows:generationType==='send'?rows:[...rows,last],memory,preset:defaultPreset(),persona:{name:'Алиса'},settings:{context:64000,output:1500,recapOnly:true,recapDepth:2},draft:generationType==='send'?cue:'',generationType,replacementPending:generationType==='swipe'});
  assert.equal(c.blocked,false);
  assert(c.messages.some(m=>m.content.includes(original)),generationType+' lost the exact member fragment');
  assert(c.budget.memoryBudget.delivered<=16000);
 }
 assert.equal(JSON.stringify(state),before);
 // The synthesis is allowed to omit the old date entirely. The exact
 // source still exists, but must not be assigned to an unrelated parent.
 epoch.distillation.text=epoch.distillation.text.replace('[m9–m10]','[m6–m8]');
 const orphan=request(cue).cards.find(x=>x.id.startsWith('archive-card:member:second:fragment:'));
 assert(orphan);assert.equal(orphan.parentCard,undefined);
 assert(!request('Алиса просит Беатрису налить чаю.').cards.some(x=>x.archiveFragment));
});

test('material alone does not establish an archive topic in a different scene',()=>{
 const detail='Beatrice placed the photographic negative inside an archival plastic sleeve [m9–m10].';
 const modified={...v,text:text.replace(original,detail)};
 const pull=(primary,sceneText)=>archiveHandProjection({stableConfig:{living:true}},[{v:modified,start:0,end:10}],new Map(),estimate,{primary,sceneText,entities}).cards.filter(x=>x.archiveFragment);
 assert(!pull('Beatrice, did you win the golden plastic onion prize for mitosis slides?','Alice and Beatrice talk about biology.').some(x=>x.f.text===detail));
 assert(pull('Beatrice, did you put the negative in a plastic sleeve?','Alice and Beatrice discuss the photography archive.').some(x=>x.f.text===detail));
});

test('calendar-labeled historical events are searchable without altering cooling or source permissions',async()=>{
 const {livingVolumeProjection,archiveProjection,epochSnapshot}=await import('../lib/stable-memory.js');
 const detail='In the workshop, Beatrice and Alice examined a cracked porcelain astrolabe with a missing brass needle [m9–m10].';
 const cue='Beatrice, what happened to the cracked porcelain astrolabe?';
 const sceneText='Alice and Beatrice are discussing the workshop.';
 const project=t=>archiveHandProjection({stableConfig:{living:true}},[{v:{...v,text:t},start:0,end:10}],new Map(),estimate,{primary:cue,sceneText,entities}).cards.filter(x=>x.archiveFragment);
 const chronicle=(label,body=detail,section='Narrative Chronicle')=>['### Entities','- Alice and Beatrice are residents [m1].','### '+section,'- Alice watched the weather from the window [m1].','- **'+label+'**: '+body,'- Beatrice walked to the river [m8].'].join('\n\n');
 for(const label of ['March 8, 2005 (Tuesday, fourth period)','Tuesday afternoon, Mar 8, 2005 (E3)','March 8, 2005']){
  const t=chronicle(label),cards=project(t);
  const c=cards.find(x=>x.f.text===detail);
  assert(c,label);assert.deepEqual(c.sourceRanges,[[9,10]]);assert(c.f.hidden);assert.deepEqual(c.f.knows,[]);
  assert.equal(livingVolumeProjection({...v,text:t},0,10)?.deferred.some(p=>p.text.includes('astrolabe'))??false,false);
  assert.equal(project(chronicle(label,detail.replace('m9–m10','m99'))).length,0);
  assert.equal(project(chronicle(label,'Beatrice privately concealed the cracked porcelain astrolabe from Alice [m9–m10].')).length,0);
  assert.equal(project(chronicle(label,detail,'Hidden Knowledge')).length,0);
  assert.equal(project(chronicle(label,detail,'Unresolved Threads')).length,0);
 }
 for(const label of ['Workshop notes','March 8, 2005 (Tuesday, hypothetical outcome)','March 8, 2005 (Tuesday, private meeting)']){
  assert.equal(project(chronicle(label)).length,0,label);
 }
 const first={id:'first',title:'Early volume',from:1,to:5,source:refs.slice(0,5),text:'# Narrative Chronicle\n\n- '+('Alice watched the rain. '.repeat(200))+'[m1–m5].'};
 const second={id:'second',title:'Later volume',from:6,to:10,source:refs.slice(5),text:'### Narrative Chronicle\n\n- **March 8, 2005 (Tuesday, fourth period)**: '+detail};
 const epoch={id:'epoch',title:'Epoch',volumes:[first.id,second.id],partitionVersion:2};
 const state={...emptyMemory(),epochConfig:{enabled:true},stableConfig:{living:true},volumes:[first,second],epochs:[epoch]};
 epoch.distillation={signature:epochSnapshot(state,epoch.id).signature,approvedAt:'reviewed',protectionVersion:2,text:'# Narrative Chronicle\n\n## Monday, 7 March\n\n- Alice took a walk [m1–m5].\n\n## Tuesday, 8 March\n\n- Alice and Beatrice visited the workshop [m9–m10].'};
 const memory={...state,mode:'chronicle',recent:1,budget:16000,worldPulseEnabled:false,sharedAllocatorEnabled:true,entities};
 const accepted=[{v:first,start:0,end:5},{v:second,start:5,end:10}];
 const a=archiveProjection(state,accepted,cue,entities,null,[],estimate,null,{deckPressure:true,primary:cue,sceneText});
 assert.equal(a.diag.epochs,1);
 assert(a.cards.some(c=>c.id.startsWith('archive-card:member:second:')&&c.f.text===detail));
 const rows=refs.map(ref=>({mes:'Ordinary historical scene.',_memoryRef:ref}));
 rows.push({mes:'<ru>'+sceneText+'</ru><en>'+sceneText+'</en>',_memoryRef:{id:'npc',hash:'npc'}});
 const before=JSON.stringify(memory);
 for(const generationType of ['send','swipe']){
  const c=compile({rows:generationType==='send'?rows:[...rows,{mes:cue,is_user:true,_memoryRef:{id:'cue',hash:'cue'}}],memory,preset:defaultPreset(),persona:{name:'Alice'},settings:{context:64000,output:1500,recapOnly:true,recapDepth:2},draft:generationType==='send'?cue:'',generationType,replacementPending:generationType==='swipe'});
  assert.equal(c.blocked,false);assert(c.messages.some(m=>m.content.includes(detail)),generationType);
  assert(c.budget.memoryBudget.delivered<=16000);
 }
 assert.equal(JSON.stringify(memory),before);
});
