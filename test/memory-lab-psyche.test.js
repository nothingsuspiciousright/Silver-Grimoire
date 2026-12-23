import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemory,memoryAction,projectMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {projectLacunaQuestions,applyQuestionUpdates} from '../lib/lacuna.js';
import {echoWritingArchive} from '../lib/echoes.js';
import {inheritStableMemory} from '../lib/stable-memory.js';
const env=(prose,notes='',recap='The scene continued.',delta=[])=>'<ru>'+prose+'</ru>\n'+(notes?'<!--SC_MEMORY\n'+notes+'\n-->\n':'')+(delta.length?'<!--SC_WORLD_DELTA '+JSON.stringify(delta)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
const row=(i,mes,extra={})=>({mes,_memoryRef:{id:'r'+i,hash:'h'+i},...extra});
const memo='Свет⠀в окне ещё не означает, что тебя там ждут.';
const diary='Ада открыла блокнот. Она написала запись на японском языке.\n[DIARY]\n{diary|5 мая|'+memo+'\n\nНо она помнила обещание.|Дом|А.}\nАда закрыла блокнот.';
const lantern='Ada kept the brass lantern on her windowsill.';
const mistaken='Ada believed the masked sailor was Rowan.';
const reconsidered='Ada suspected the masked sailor had borrowed Rowan’s coat.';
const withdrawn='Ada no longer believed the masked sailor was Rowan.';
const question='Who stole the silver compass?';
const actual='The watchman testified that Celia stole the silver compass, and showed her signed confession.';
const arc=(kind,change,text,owner='Ada',key='ada-sailor-identity',item='')=>'INTERIOR ['+kind+' | owner: '+owner+' | known: '+owner+(item?' | item: '+item:'')+' | arc: '+key+' | change: '+change+']: '+text;
const rows=[
 row(0,env(lantern)),
 row(1,env(diary)),
 row(2,env('Ada watched the masked sailor.',arc('BELIEF','observed',mistaken))),
 row(3,env('Ada inspected the coat stitching.',arc('BELIEF','reconsidered',reconsidered))),
 row(4,env('Ada saw Rowan arrive separately.',arc('BELIEF','withdrawn',withdrawn))),
 row(5,env('Ada decided to return the brass lantern.',arc('PRIVATE','observed','Ada decided to return the brass lantern.','Ada','ada-motive'))),
 row(6,env('Ada changed her mind about the lantern.',arc('PRIVATE','changed','Ada decided to preserve the brass lantern as a keepsake.','Ada','ada-motive')+'\n'+arc('RESIDUE','observed','Ada associated the brass lantern with her promise.','Ada','ada-promise','brass-lantern'))),
 row(7,env('The silver compass disappeared.','UNRESOLVED [subject: silver compass | thread: silver-compass-theft]: '+question)),
 row(8,env(actual,'UPDATE [subject: silver compass | thread: silver-compass-theft]: Celia stole the silver compass.',actual)),
 row(9,'Ada looked at the lantern and recalled the masked sailor.',{is_user:true})
];
const refs=rows=>rows.map(r=>r._memoryRef);
const reader=rows=>async ref=>rows.find(row=>row._memoryRef.id===ref.id);
const cfg={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,evidenceConfig:{genesis:true,anima:true},worldPulseEnabled:true,psycheEnabled:true,psycheMotifsEnabled:true,psycheResonanceEnabled:true,stableConfig:{enabled:true,living:true,awakening:true,recallBudget:4000,maxRecall:3},epochConfig:{enabled:true}};
const compress=async (state,rs,from,to)=>{const read=reader(rs),r=refs(rs);let s=await memoryAction(state,{type:'volume-draft',from,to},r,read);s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'An ordinary narrative volume. Its distinct observations remain separately attributed.'},r,read);return memoryAction(s,{type:'volume-apply',id:s.draft.id},r,read);};
async function fixture(rs=rows){
 let s=await compress(cfg,rs,1,8);
 s=await compress(s,rs,9,9);
 const object={id:'lantern',kind:'anima',category:'object',scope:'current',slot:'object:brass-lantern:custody',source:rs[0]._memoryRef,quote:lantern,text:lantern,hidden:false,knows:[]};
 const echo={id:'diary',kind:'genesis',category:'quote',scope:'current',source:rs[1]._memoryRef,quote:memo,text:'Ада → private diary: a personal reflection',hidden:true,knows:['Ада'],permissionProof:[{name:'Ада',source:rs[1]._memoryRef,message:2,quote:'Ада открыла блокнот.'}]};
 echo.echoDocument=echoWritingArchive(echo,rs[1]);
 s={...s,facts:[object,echo]};
 return s;
}
const project=(s,rs=rows,draft='Ada remembers the masked sailor and the brass lantern. Ада перечитала дневник.')=>compile({rows:rs,memory:s,preset:defaultPreset(),draft,settings:{context:100000,output:8000}});
const wire=p=>p.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
test('lab: private writing, mistaken identity, changing motive and item association survive compression and actual compile without promoting belief to objective truth',async()=>{
 const s=await fixture(),before=JSON.stringify(s),p=project(s),w=wire(p);
 assert.equal(p.blocked,false,p.warnings.join(' / '));
 assert.equal(p.memory.psyche.attributed,8);
 assert.equal(p.memory.psyche.metamorphosis.attributedSequences,2);
 assert.equal(p.memory.psyche.metamorphosis.reviewedTransitions,0);
 assert.equal(p.memory.psyche.palimpsest.anchored,1);
 assert.match(w,/SUBJECTIVE BELIEF \(not objective fact\)/);
 assert.match(w,/confirmedKnows":\[\]/);
 assert.match(w,/HIDDEN · KNOWS: Ада/);
 assert.ok(w.includes(memo));
 assert.match(w,/Japanese/);
 assert.equal(JSON.stringify(s),before);
});
test('lab: open question stays open until exact later disposition; changed source reopens it and fork cannot retain future answer',async()=>{
 const s=await fixture();assert.equal(s.questions.length,1);
 assert.equal(projectLacunaQuestions(s.questions,refs(rows))[0].status,'open');
 const update={id:s.questions[0].id,status:'resolved',answer:'Celia stole the silver compass.',message:9,source:rows[8]._memoryRef,sourceKind:'original',quote:actual};
 assert.equal((await applyQuestionUpdates(s,[{...update,quote:'Made-up confession.'}],refs(rows),reader(rows),'v')).length,0);
 assert.equal((await applyQuestionUpdates(s,[update],refs(rows),reader(rows),'v')).length,1);
 assert.equal(projectLacunaQuestions(s.questions,refs(rows))[0].status,'resolved');
 assert.equal(project(s).memory.psyche.lacuna.reviewedClosures,1);
 const edited=rows.map((r,i)=>i===8?row(i,env('The witness denied the allegation.'),{_memoryRef:{id:'r8',hash:'edited'}}):r);
 assert.equal(projectLacunaQuestions(s.questions,refs(edited))[0].status,'open');
 assert.equal(project(s,edited).memory.psyche.lacuna.reviewedClosures,0);
 const fork=inheritStableMemory(s,refs(rows).slice(0,8));
 assert.equal(projectLacunaQuestions(fork.questions,refs(rows).slice(0,8))[0].status,'open');
});
test('lab: active source edits and mismatched swipes do not leak old private writing or psychological arcs',async()=>{
 const s=await fixture();
 for(const mutate of [
  r=>({...r,_memoryRef:{...r._memoryRef,hash:'modified'},mes:env('A different entry.')}),
  r=>({...r,swipes:[env('A different entry.'),r.mes],swipe_id:0,worldPulseSwipeMismatch:true})
 ]){
  const edited=rows.map((r,i)=>i===1?mutate(r):r),p=project(s,edited);
  assert.equal(p.memory.psyche.attributed,1);
  assert.ok(!wire(p).includes(memo),'the stale diary must not enter verified context');
 }
});

test('lab: a branch switch cannot resolve a question from the prior timeline',async()=>{
 const rs=rows.map((r,i)=>i===8?row(i,env(actual,'UPDATE [subject: silver compass | thread: silver-compass-theft]: Celia stole the silver compass.',actual,[{op:'BRANCH',id:'other'}])):r);
 const s=await fixture(rs);
 const update={id:s.questions[0].id,status:'resolved',answer:'Celia stole the silver compass.',message:9,source:rs[8]._memoryRef,sourceKind:'original',quote:actual};
 assert.equal((await applyQuestionUpdates(s,[update],refs(rs),reader(rs),'v')).length,0);
 assert.equal(projectLacunaQuestions(s.questions,refs(rs))[0].status,'open');
});

test('lab: a false belief stays attributed even when archive prose reports the actual identity; ambiguity never becomes a reviewed arc',async()=>{
 for(const change of [
  {name:'alternate branch',delta:[{op:'BRANCH',id:'alternate'}],prefix:'',owner:'Ada',known:'Ada'},
  {name:'dream',delta:[],prefix:'[DREAM]\n',owner:'Ada',known:'Ada'},
  {name:'different owner',delta:[],prefix:'',owner:'Celia',known:'Celia'},
  {name:'different audience',delta:[],prefix:'',owner:'Ada',known:'Ada, Celia'}
 ]){
  const note=arc('BELIEF','reconsidered',change.owner+' suspected the masked sailor was not Rowan.',change.owner).replace('known: '+change.owner,'known: '+change.known);
  const rs=rows.map((r,i)=>i===3?row(i,env(change.prefix+'Celia examined the mask.',note,'Celia examined the mask.',change.delta)):r);
  const s=await fixture(rs),p=project(s,rs);
  assert.equal(p.blocked,false,change.name);
  assert.equal(p.memory.psyche.metamorphosis.reviewedTransitions,0,change.name);
  assert.ok(p.memory.psyche.metamorphosis.ambiguous>=1,change.name);
  assert.equal(p.memory.psyche.metamorphosis.attributedSequences,1,change.name);
 }
});
test('lab: written originals keep exact Unicode and language only if declared; conflicting or absent language stays absent in compile',async()=>{
 for(const [language,recap,expect] of [
  [' Она написала запись на японском языке.','A diary.',true],
  ['', 'In Japanese, she wrote a short entry.',true],
  ['', 'A diary.',false],
  [' Она написала запись на японском языке.','In French, she wrote a short entry.',false],
  ['', 'She spoke in Japanese before writing a diary.',false],
 ]){
  const prose=diary.replace(' Она написала запись на японском языке.',language);
  const rs=rows.map((r,i)=>i===1?row(i,env(prose,'',recap)):r),s=await fixture(rs),p=project(s,rs);
  assert.equal(p.blocked,false);
  const w=wire(p);
  assert.ok(w.includes(memo),'exact Unicode survives');
  assert.equal(w.includes('IN-WORLD WRITING LANGUAGE: Japanese'),expect,recap);
  assert.match(w,/HIDDEN · KNOWS: Ада/);
  assert.ok(!w.includes('IN-WORLD WRITING LANGUAGE: French'));
 }
});

test('lab: dream, flashback, intervening branch, or an ambiguous swipe cannot close the current question; meanwhile can',async()=>{
 for(const [name,mutate,expected] of [
  ['dream',rs=>rs.map((r,i)=>i===8?row(i,env('[DREAM]\n'+actual,'',actual)):r),0],
  ['flashback',rs=>rs.map((r,i)=>i===8?row(i,env('[FLASHBACK]\n'+actual,'',actual)):r),0],
  ['wrong selected swipe',rs=>rs.map((r,i)=>i===8?{...r,swipes:['alternate'],swipe_id:0}:r),0],
  ['meanwhile',rs=>rs.map((r,i)=>i===8?row(i,env('[MEANWHILE]\n'+actual,'',actual)):r),1],
  ['quoted heading',rs=>rs.map((r,i)=>i===8?row(i,env('She read a label saying "[DREAM]". '+actual,'',actual)):r),1],
  ['user quoted BRANCH',rs=>rs.map((r,i)=>i===8?row(i,'She literally wrote "<!--SC_WORLD_DELTA [{\"op\":\"BRANCH\",\"id\":\"other\"}]-->". '+actual,{is_user:true}):r),1],
 ]){
  const rs=mutate(rows);
  if(name==='wrong selected swipe')await assert.rejects(fixture(rs),/Диапазон содержит исключённые сообщения/);
  const s=await fixture(name==='wrong selected swipe'?rows:rs);
  const update={id:s.questions[0].id,status:'resolved',answer:'Celia stole the silver compass.',message:9,source:rs[8]._memoryRef,sourceKind:'original',quote:actual};
  assert.equal((await applyQuestionUpdates(s,[update],refs(rs),reader(rs),'v')).length,expected,name);
 }
});

test('lab: old cross-branch closure is invalidated in actual compile and branch-crossing update remains unlinked',async()=>{
 const rs=rows.map((r,i)=>i===8?row(i,env(actual,'UPDATE [subject: silver compass | thread: silver-compass-theft]: Celia stole the silver compass.',actual,[{op:'BRANCH',id:'other'}])):r);
 const s=await fixture(rs),q=s.questions[0];
 q.status='resolved';q.resolution={answer:'Celia stole the silver compass.',message:9,source:rs[8]._memoryRef,sourceKind:'original',quote:actual};
 const p=project(s,rs);
 assert.equal(p.memory.psyche.lacuna.reviewedClosures,0);
 assert.equal(p.memory.psyche.lacuna.linkedUpdates,0);
 assert.equal(p.memory.evidence.questions,1);
});
