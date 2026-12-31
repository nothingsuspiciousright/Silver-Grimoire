import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {socialEpisodeIds,socialEpisodeExcerpts} from '../lib/world-pulse/social-episodes.mjs';
import {animaPrompt,replayAnima} from '../lib/world-pulse/anima.mjs';
import {sourceTimeline,journalRows,journalEligible} from '../lib/world-pulse/source-timeline.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,estimate,defaultPreset} from '../lib/spectrum-core.js';
const make=(i,mes,is_user=false)=>({mes,is_user,_memoryRef:{id:'row_'+i,hash:createHash('sha256').update(mes).digest('hex')}});
const wrap=(i,prose,ops=[],recap=prose)=>make(i,'<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+recap+'</details></en>');
const add=(id,text,extra={})=>({op:'ADD',id,kind:'state',text,scope:'HIDDEN',known:['Ada North','Bela South'],lifetime:'persistent',...extra});
const rows=[];
const addCase=(id,text,extra={},source=text)=>rows.push(wrap(rows.length,source,[add(id,text,extra)]));
addCase('glare','Ada North stared angrily at Bela South.');
addCase('mixed','Ada North complained bitterly about the missing medicine and told Bela South about the stolen key.');
addCase('resentment','Ada North expressed deep resentment toward Bela South in the courtyard.');
addCase('threat','Ada North grumbled to Bela South about the captain and threatened another sailor.');
addCase('durable','Ada North still resents Bela South and keeps complaining about her.');
addCase('trait','Ada North expressed deep resentment toward Bela South.',{kind:'trait'});
addCase('duty','Ada North complained bitterly about the missing medicine.',{kind:'task',due:{date:'2010-03-01',time:'10:00'}});
addCase('health','Ada North complained bitterly about her wrist injury.',{kind:'health'});
addCase('slot','Ada North complained bitterly about the captain.',{slot:'condition:ada'});
addCase('uncertain','Ada North might have complained bitterly about Bela South.');
addCase('defective','Ada North complained bitterly about Bela South in the courtyard.',{},'Bela South denied that Ada North complained bitterly about Bela South in the courtyard.');
addCase('unmatched','Ada North complained bitterly about Bela South in the courtyard.',{},'Cora West complained about the boiler.');
addCase('uncovered','Ada North stared coldly at Bela South.');
addCase('updated','Ada North stared coldly at Bela South.');
rows.push(wrap(rows.length,'Ada North now trusts Bela South.',[{op:'UPDATE',id:'updated',text:'Ada North now trusts Bela South.'}]));
for(let i=0;i<50;i++)rows.push(make(rows.length,'A later scene.',true));
rows.push(wrap(rows.length,'Ada North glared angrily at Bela South.',[add('recent','Ada North glared angrily at Bela South.')]));

test('dated emotional conduct is not a permanent state; mixed disclosures remain intact and true dispositions remain current',()=>{
 const snapshot=JSON.stringify(rows),chat=journalRows(rows),state=replayAnima(chat),timeline=sourceTimeline(chat,state);
 const sourceOK=i=>timeline.current[i]&&journalEligible(chat[i]);
 const coveredAt=i=>i!==12;
 const {dated,optional}=socialEpisodeIds(state,chat,{sourceOK,coveredAt});
 assert.deepEqual([...dated],['glare','mixed','resentment','threat','uncovered']);
 assert.deepEqual([...optional],['glare']);
 const original=JSON.stringify(state.active),prompt=animaPrompt({...state,socialEpisodeIds:dated},{guidance:false});
 const [current,history]=prompt.split('Dated social conduct');
 for(const id of dated){assert(!current.includes('"'+id+'"'));assert(history.includes('"'+id+'"'));}
 for(const id of ['durable','trait','duty','health','slot','uncertain','defective','unmatched','updated','recent'])assert(current.includes('"'+id+'"'),id);
 assert(history.includes('"status":"historical-observation","journalStatus":"active","journalLifetime":"persistent"'));
 assert(history.includes('"scope":"HIDDEN","known":["Ada North","Bela South"]'));
 assert(history.includes('missing medicine and told Bela South about the stolen key'));
 assert(history.includes('threatened another sailor'));
 assert.equal(JSON.stringify(state.active),original);assert.equal(JSON.stringify(rows),snapshot);
 assert.equal(socialEpisodeIds(state,chat,{sourceOK:()=>false,coveredAt}).dated.size,0);
 assert.equal(socialEpisodeIds(state,chat,{sourceOK,coveredAt,projectAudience:r=>({...r,audienceWarning:'ambiguous'})}).dated.size,0);
});

test('world-pulse compiler preserves the separate dated conduct section on send and swipe, without modifying source or psyche',()=>{
 const covered=new Set(rows.slice(0,40).map(r=>r._memoryRef.id));
 const memory={...emptyMemory(),mode:'chronicle',worldPulseEnabled:true,sharedAllocatorEnabled:true,budget:24000,recent:2,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes:[{id:'v0',title:'Volume 0',from:1,to:40,approvedAt:'reviewed',source:rows.slice(0,40).map(r=>r._memoryRef),text:'# Narrative Chronicle\nA sequence of scenes [m1–m40].'}]};
 const before=JSON.stringify({rows,memory});
 for(const mode of ['send','swipe']){
  const cue='Bela South asks about the stolen key.';
  const input={rows:mode==='swipe'?[...rows,make(rows.length,cue,true)]:rows,memory,draft:mode==='send'?cue:'',replacementPending:mode==='swipe',generationType:mode,preset:defaultPreset(),persona:{name:'Bela South'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:2}};
  const c=compile(input);
  const wp=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
  assert(!c.blocked,c.warnings.join('\n'));
  assert(c.memory.worldPulse.socialEpisodes.classified>=5);
  const [active,dated]=wp.split('Dated social conduct');
  assert(!active.includes('"mixed"'));assert(dated.includes('"mixed"'));assert(dated.includes('stolen key'));assert(active.includes('"health"'));assert(active.includes('"duty"'));
 }
 assert.equal(JSON.stringify({rows,memory}),before);
});

test('a later conditional warning cannot turn an already observed complaint into an active emotional loop',()=>{
 const reaction='On the lower deck Ada North overheard the carpenter and bitterly complained to Bela South about the drafty cabin and the extra blankets, falling quiet when Bela South warned her.';
 const positive='At noon the carpenter walked past the berth; Ada North grumbled bitterly to Bela South about the drafty cabin and the extra blankets, going quiet only when Bela South warned her that the officer would send her upstairs.';
 const makeCase=(id,source,text=reaction,extra={})=>({id,source,op:add(id,text,extra)});
 const cases=[
  makeCase('warned_after',positive),
  makeCase('warning_denied','Bela South denied the account; Ada North grumbled bitterly to Bela South about the drafty cabin and the extra blankets, going quiet only when Bela South warned her that the officer would send her upstairs.'),
  makeCase('hypothetical','Ada North might have complained bitterly about the drafty cabin and the extra blankets, then Bela South warned her that the officer would send her upstairs.'),
  makeCase('wrong_actor','At noon the carpenter walked past the berth; Cora West grumbled bitterly to Bela South about the drafty cabin and the extra blankets, going quiet only when Bela South warned her that the officer would send her upstairs.'),
  makeCase('forecast',positive,'Ada North complained that the officers would distribute the extra blankets unfairly.'),
  makeCase('report',positive,'Ada North reported witnessing the carpenter inspect the drafty cabin and predicted the officer would send her upstairs.',{kind:'knowledge'}),
  makeCase('short_exact','Ada glared angrily at Bo.','Ada glared angrily at Bo.',{known:['Ada','Bo']})
 ];
 const rows=cases.map((c,i)=>wrap(i,c.source,[c.op]));for(let i=0;i<45;i++)rows.push(make(rows.length,'Later scene.',true));
 const before=JSON.stringify(rows),chat=journalRows(rows),state=replayAnima(chat),timeline=sourceTimeline(chat,state);
 const {dated,optional}=socialEpisodeIds(state,chat,{sourceOK:i=>timeline.current[i]&&journalEligible(chat[i]),coveredAt:()=>true});
 assert.deepEqual([...dated],['warned_after','short_exact']);assert.deepEqual([...optional],['short_exact']);
 const [live,historical]=animaPrompt({...state,socialEpisodeIds:dated},{guidance:false}).split('Dated social conduct');
 for(const id of ['warning_denied','hypothetical','wrong_actor','forecast','report'])assert(live.includes('"'+id+'"'),id);
 assert(!live.includes('"warned_after"'));assert(historical.includes(reaction));assert(historical.includes('"journalStatus":"active"'));assert(historical.includes('"known":["Ada North","Bela South"]'));
 assert.equal(JSON.stringify(rows),before);
});

const recur=[
 ['look','Ada stared leeringly at Bela while hauling rope until Doctor Cora sharply ordered her back to work.'],
 ['gossip',"Ada muttered a leering remark by the hatch about the bolt on Bela's cabin and officers lining up for her; Commander Cora overheard the tail end and quietly reassigned Ada to chip ice."],
 ['resent','Ada expressed deep resentment to Cora about the officers guarding Bela, muttering that sentries freeze first.'],
 ['comparison',"Ada smelled the fresh lemon slice Cora carried upstairs and grumbled bitterly to Cora comparing the officers' pampering of Bela with the crew's foul, sedimented lime juice."],
 ['threat','Ada grumbled to Cora about Bela and threatened another sailor.'],
 ['unique','Dora stared furiously at Bela until Doctor Cora ordered her outside.']
];
function recurrenceFixture(items=recur){
 const old=items.map(([id,text],i)=>wrap(i,text,[add(id,text,{known:[id==='unique'?'Dora':'Ada','Bela','Cora']})]));
 const rows=[...old];for(let i=0;i<60;i++)rows.push(make(rows.length,'Later scene.',true));
 const chat=journalRows(rows),state=replayAnima(chat),timeline=sourceTimeline(chat,state),sourceOK=i=>timeline.current[i]&&journalEligible(chat[i]);
 const coveredAt=()=>true;
 const {dated}=socialEpisodeIds(state,chat,{sourceOK,coveredAt});
 return {rows,chat,state,dated,coveredAt};
}
test('repeated attributable social wording is deferred only as exact historical excerpts; material clauses, threats and holders survive',()=>{
 const {rows,state,dated,coveredAt}=recurrenceFixture();const before=JSON.stringify({rows,active:state.active});
 const result=socialEpisodeExcerpts(state,dated,{coveredAt,latestSource:rows.length-1});
 assert.equal(result.recurring,1);assert.deepEqual([...result.excerpts.keys()],['look','gossip','resent','comparison']);
 const prompt=animaPrompt({...state,socialEpisodeIds:dated,socialExcerpts:result.excerpts},{guidance:false});
 for(const text of ['Doctor Cora sharply ordered her back to work','Commander Cora overheard the tail end and quietly reassigned Ada to chip ice','muttering that sentries freeze first','fresh lemon slice Cora carried upstairs',"crew's foul, sedimented lime juice",'threatened another sailor'])assert(prompt.includes(text),text);
 assert(!prompt.includes('stared leeringly at Bela'));assert(!prompt.includes('officers lining up for her'));assert(!prompt.includes("officers' pampering of Bela"));
 assert(prompt.includes('"scope":"HIDDEN","known":["Ada","Bela","Cora"]'));
 assert.equal(JSON.stringify({rows,active:state.active}),before);
 assert.equal(socialEpisodeExcerpts(state,dated,{coveredAt:()=>false,latestSource:rows.length-1}).excerpts.size,0);
 const few=recurrenceFixture(recur.slice(0,2));assert.equal(socialEpisodeExcerpts(few.state,few.dated,{coveredAt,latestSource:rows.length-1}).recurring,0);
 const named=socialEpisodeExcerpts(state,dated,{coveredAt,latestSource:rows.length-1,primary:'Ada Bela'});assert.equal(named.excerpts.size,4);
 const direct=socialEpisodeExcerpts(state,dated,{coveredAt,latestSource:rows.length-1,primary:'Why did Ada stare leeringly at Bela?'});assert(!direct.excerpts.has('look'));assert(direct.excerpts.has('gossip'));
 const cue=socialEpisodeExcerpts(state,dated,{coveredAt,latestSource:rows.length-1,primary:'Вспомни, что Ада говорила раньше.',entities:[{id:'a',en:'Ada',ru:'Ада'},{id:'b',en:'Bela',ru:'Бела'}]});assert.equal(cue.excerpts.size,0);
 const ambiguous=socialEpisodeExcerpts(state,dated,{coveredAt,latestSource:rows.length-1,entities:[{id:'one',en:'Ada',ru:'Ада'},{id:'two',en:'Ada',ru:'Другая Ада'}]});assert.equal(ambiguous.excerpts.size,0);
});
test('recurring social cue reaches the current compiled message on send/swipe without naming characters or expanding permissions',()=>{
 const {rows}=recurrenceFixture();const memory={...emptyMemory(),mode:'chronicle',worldPulseEnabled:true,sharedAllocatorEnabled:true,budget:24000,recent:2,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes:[{id:'v0',title:'Volume 0',from:1,to:40,approvedAt:'reviewed',source:rows.slice(0,40).map(r=>r._memoryRef),text:'# Narrative Chronicle\nHistorical episodes [m1–m40].'}]};
 const before=JSON.stringify({rows,memory});
 for(const mode of ['send','swipe']){
  const cue='A quiet meal.';
  const c=compile({rows:mode==='swipe'?[...rows,make(rows.length,cue,true)]:rows,memory,draft:mode==='send'?cue:'',replacementPending:mode==='swipe',generationType:mode,preset:defaultPreset(),persona:{name:'Bela'},settings:{context:100000,output:16000,recapOnly:true,recapDepth:2}});
  assert(!c.blocked,c.warnings.join(' '));
  assert.equal(c.memory.worldPulse.socialEpisodes.excerpts,4);assert.equal(c.memory.narrativeLoops.socialCueDelivered,true);
  const x=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('RECURRENT SOCIAL BEAT'));
  assert(x);assert(!x.content.match(/Ada|Bela/));assert(x.content.includes('real new causes'));
  const wp=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
  assert(wp.includes('crew\'s foul, sedimented lime juice'));assert(wp.includes('threatened another sailor'));assert(!wp.includes('stared leeringly at Bela'));
 }
 assert.equal(JSON.stringify({rows,memory}),before);
});
