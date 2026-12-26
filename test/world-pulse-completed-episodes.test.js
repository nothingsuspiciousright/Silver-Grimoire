import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {completedEpisodeIds} from '../lib/world-pulse/completed-episodes.mjs';
import {animaPrompt,replayAnima} from '../lib/world-pulse/anima.mjs';
import {sourceTimeline,journalRows,journalEligible} from '../lib/world-pulse/source-timeline.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,estimate,defaultPreset} from '../lib/spectrum-core.js';

const make=(i,mes,is_user=false)=>({mes,is_user,_memoryRef:{id:'row_'+i,hash:createHash('sha256').update(mes).digest('hex')}});
const wrap=(i,prose,ops=[],recap=prose)=>make(i,'<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>'+recap+'</details></en>');
const add=(id,text,extra={})=>({op:'ADD',id,kind:'state',text,scope:'HIDDEN',known:['Ada North'],lifetime:'persistent',...extra});
const replay=(rows,covered=new Set(rows.map(r=>r._memoryRef.id)))=>{
 const chat=journalRows(rows),state=replayAnima(chat),timeline=sourceTimeline(chat,state);
 const ids=completedEpisodeIds(state,chat,{coveredAt:(i,branch)=>branch===state.branch&&covered.has(rows[i]?._memoryRef.id)&&timeline.current[i],sourceOK:i=>timeline.current[i]===true&&journalEligible(rows[i])});
 return {state,ids};
};

test('source-bound past episodes have historical rendering but journal IDs, audiences and status are unchanged',()=>{
 const rows=[];
 const cases=[
  [add('old_photo','Ada North photographed the amber engraving.'),null],
  [add('old_poem','Ada North wrote a short poem.'),null],
  [add('old_russian','Ада Норт написала акварельный пейзаж.',{known:['Ада Норт']}),null],
  [add('old_recap','Ada North painted a blue landscape.'),'Она нарисовала голубой пейзаж.','Ada North painted a blue landscape.'],
  [add('medical','Ada North visited the doctor.'),null],
  [add('object','Ada North handed the keys to Bela South.'),null],
  [add('mixed','Ada North baked cookies and still owes Bela South a favor.'),null],
  [add('uncertain','Ada North might have painted the lake.'),null],
  [add('quoted','Ada North wrote a cryptic letter.'),'Bela falsely claimed Ada North wrote a cryptic letter.'],
  [add('substring','Ada North played the piano.'),'Bela denied that Ada North played the piano.'],
  [add('private_clue','Ada North wrote a password.'),null],
  [add('legal','Ada North published a legal rule.'),null],
  [add('duty','Ada North wrote a poem.',{kind:'task',due:{date:'2010-03-01',time:'10:00'}}),null],
  [add('health','Ada North baked a cake.',{kind:'health'}),null],
  [add('thread','Ada North visited the library.',{kind:'thread'}),null],
  [add('slot','Ada North visited the library.',{slot:'location:ada'}),null],
  [add('updated','Ada North played a violin.'),null],
  [add('uncovered','Ada North played a flute.'),null],
 ];
 for(const [op,prose,recap] of cases)rows.push(wrap(rows.length,prose??op.text,[op],recap??prose??op.text));
 rows.push(wrap(rows.length,'Ada North played a cello.',[{op:'UPDATE',id:'updated',text:'Ada North played a cello.'}]));
 for(let i=0;i<40;i++)rows.push(make(rows.length,'A new scene.',true));
 rows.push(wrap(rows.length,'Ada North visited the harbor.',[add('recent','Ada North visited the harbor.')]));
 const covered=new Set(rows.filter((_,i)=>i!==17).map(r=>r._memoryRef.id));
 const before=JSON.stringify(rows),{state,ids}=replay(rows,covered);
 assert.deepEqual([...ids],['old_photo','old_poem','old_russian','old_recap']);
 const oldJournal=structuredClone(state.active);
 const rendered=animaPrompt({...state,completedEpisodeIds:ids},{guidance:false});
 const [live,historical]=rendered.split('Historical completed episodes');
 for(const id of ids){assert(!live.includes('"'+id+'"'));assert(historical.includes('"'+id+'"'));}
 for(const id of ['medical','object','mixed','uncertain','quoted','substring','private_clue','legal','duty','health','thread','slot','updated','uncovered','recent'])assert(live.includes('"'+id+'"'),id);
 assert(historical.includes('"scope":"HIDDEN","known":["Ada North"]'));
 assert.deepEqual(state.active,oldJournal);assert.equal(JSON.stringify(rows),before);
 assert.equal(state.archived.length,0);
 assert(state.active.every(r=>r.status==='active'));
});

test('a source gap, guarded audience or abandoned branch cannot certify a historical episode',()=>{
 const first=wrap(0,'Ada North wrote a short poem.',[add('poem','Ada North wrote a short poem.')]);
 const rows=[first,...Array.from({length:40},(_,i)=>make(i+1,'Later scene.',true))];
 const {state}=replay(rows);
 assert.equal(completedEpisodeIds(state,rows,{sourceOK:()=>true,coveredAt:()=>true,projectAudience:r=>({...r,audienceWarning:'Unknown qualifier'})}).size,0);
 const switched=[first,wrap(1,'Another timeline begins.',[{op:'BRANCH',id:'alternate'}]),...rows.slice(2)];
 assert.equal(replay(switched).ids.size,0);
 const sibling={...first,mes:'Ada North did not write the poem.',swipes:[first.mes,'Ada North did not write the poem.'],swipe_id:1};
 assert.equal(replay([sibling,...rows.slice(1)]).ids.size,0);
});

function fixture(n=1000){
 const rows=[],volumes=[];
 const emit=(text,op)=>{rows.push(wrap(rows.length,text,[op]))};
 for(let turn=0;rows.length<n;turn++){
  rows.push(make(rows.length,'The next scene with Ada North and Bela South in the quiet courtyard.',true));
  if(rows.length>=n)break;
  if(turn===0){emit('Ada North photographed the rare ivory engraving.',add('ivory_engraving','Ada North photographed the rare ivory engraving.'));continue}
  if(turn===1){emit('Ada North suffers an enduring wrist injury.',add('wrist_injury','Ada North suffers an enduring wrist injury.',{kind:'health'}));continue}
  if(turn===2){emit('Ada North must return the borrowed silver key.',add('return_key','Ada North must return the borrowed silver key.',{kind:'task',slot:'task:ada:return_key',due:{date:'2010-03-01',time:'10:00'}}));continue}
  if(turn===3){emit('Ada North visited the doctor.',add('doctor_visit','Ada North visited the doctor.'));continue}
  const text='Ada North painted the elaborate ceremonial illustration number '+turn+' depicting a golden forest beneath an azure mountain ridge.';
  emit(text,add('painting_'+turn,text));
 }
 for(let i=0;i+80<rows.length-14;i+=80){
  const part=rows.slice(i,i+80);
  volumes.push({id:'v'+i,title:'Volume '+i,from:i+1,to:i+80,approvedAt:'reviewed',source:part.map(r=>r._memoryRef),text:'# Narrative Chronicle\nA sequence of ordinary independent scenes [m'+(i+1)+'–m'+(i+80)+'].'});
 }
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,worldPulseEnabled:true,stableConfig:{enabled:false,living:true,recallBudget:4000,maxRecall:3},evidenceConfig:{genesis:true,anima:true},volumes};
 return {rows,memory,covered:new Set(volumes.flatMap(v=>v.source.map(r=>r.id)))};
}

test('the real compiler recalls a source-covered historical episode without crowding the active health and duty budget',()=>{
 const {rows,memory,covered}=fixture(),before=JSON.stringify({rows,memory});
 const cue='Ada North asks about the rare ivory engraving.';
 const c=compile({rows,memory,preset:defaultPreset(),persona:{name:'Ada North'},settings:{context:120000,output:3000,recapOnly:true,recapDepth:4},draft:cue});
 const wp=c.messages.find(m=>typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'';
 assert.equal(c.blocked,false,c.warnings.join('\n'));
 assert(c.budget.memoryBudget.delivered<=24000);
 const [live,historical]=wp.split('Historical completed episodes');
 assert(live.includes('"wrist_injury"'));assert(live.includes('"return_key"'));assert(live.includes('"doctor_visit"'));
 assert(historical.includes('"ivory_engraving"'));
 const all=projectWorldPulse(rows,memory,{measure:estimate,coveredSources:covered,query:'',projectionBudget:null});
 assert(estimate(wp)<estimate(all.base));
 assert(c.memory.worldPulse.coldHand.activeDeferred>0);
 assert.equal(JSON.stringify({rows,memory}),before);
});
