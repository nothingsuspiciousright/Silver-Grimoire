import test from 'node:test';
import assert from 'node:assert/strict';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
const a=(id,kind='task',text='Deliver the sealed envelope',known=['Ada'])=>({op:'ADD',id,kind,text,scope:'HIDDEN',known});
const clock=time=>({op:'CLOCK',time});
const done=(id,text='The envelope was delivered.')=>({op:'DONE',id,text});
const reply=(time,prose,ops=[],date='September 1846')=>({mes:'<mobile_header location="Cabin" time="'+time+'" date="'+date+'" /><ru>'+prose+'</ru>'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->':'')+'\n<en><details><summary>recap</summary>Scene.</details></en>'});
const memory={mode:'chronicle',recent:2,budget:24000,evidenceConfig:{anima:true},volumes:[],facts:[],candidates:[]};
test('explicit overnight skip without delta resets the stale clock and later exact closure, without fabricating a date or audience',()=>{
 const rows=[reply('21:15','Ada promises to deliver the sealed envelope.',[clock('21:15'),a('sealed_letter')]),
 reply('09:10','[TIMESKIP - Ночь прошла]\n[TIME OF DAY CHANGE - Утро]\nAda rose.'),
 reply('13:25','Ada delivered the envelope.',[clock('13:25'),done('sealed_letter')])];
 const s=replayAnima(rows);
 assert.equal(s.time,'13:25');assert.match(s.day,/date unspecified/);assert.equal(s.errors.length,0);
 const item=s.active.find(r=>r.id==='sealed_letter');assert.equal(item.status,'done');assert.deepEqual(item.known,['Ada']);
 assert.equal(s.history.filter(e=>e.sceneTransition).length,2);
 const wire=projectWorldPulse(rows,memory).base;
 assert.match(wire,/time: 13:25/);assert.match(wire,/"status":"done"/);
 assert.equal(replayAnima(rows,{excludeLast:true}).active.find(r=>r.id==='sealed_letter').status,'active');
});
test('second explicit day and archived repeated receipt do not lose an unrelated update or invent new knowers',()=>{
 const rows=[reply('21:15','A plan was completed.',[clock('21:15'),a('first_task'),a('second_task'),]),
 reply('09:10','[TIMESKIP - До утра следующего дня]\nA task was done.',[clock('09:10'),done('first_task')]),
 reply('20:34','The party retired.',[clock('20:34')]),
 {mes:'На следующий день Ада открыла дверь.',is_user:true},
 reply('08:50','[TIMESKIP - Ночь и раннее утро пятницы]\nAda delivered the second envelope.',[clock('08:50'),done('first_task','Rephrased prior outcome'),done('second_task')])];
 const s=replayAnima(rows);
 assert.equal(s.time,'08:50');assert.equal(s.active.find(r=>r.id==='second_task').status,'done');
 const archived=s.archived.find(r=>r.id==='first_task');assert.equal(archived.result,'The envelope was delivered.');assert.equal(archived.source,1);assert.deepEqual(archived.known,['Ada']);
 assert(s.errors.some(e=>e.partial&&e.error.includes('Repeated DONE')));
});
test('ordinary backward clock, same-day contradiction, flashback, invalid/mismatched swipe, and ambiguous markup cannot authorize a rollover',()=>{
 const first=reply('21:15','A plan is pending.',[clock('21:15'),a('sealed_letter')]);
 for(const next of [
 reply('09:10','She recalled the previous morning.',[clock('09:10'),done('sealed_letter')]),
 reply('09:10','[FLASHBACK - Yesterday]\n[TIMESKIP - Next morning]',[clock('09:10'),done('sealed_letter')]),
 reply('09:10','[TIMESKIP - Next morning]',[clock('09:15'),done('sealed_letter')]),
 {...reply('09:10','[TIMESKIP - Next morning]',[clock('09:10'),done('sealed_letter')]),worldPulseSwipeMismatch:true},
 reply('09:10','[TIMESKIP - Next morning]',[clock('09:10'),done('sealed_letter')]).mes.replace('</details></en>','')].map(x=>typeof x==='string'?{mes:x}:x)){
  const s=replayAnima([first,next]);assert.equal(s.time,'21:15');assert.equal(s.active.find(r=>r.id==='sealed_letter').status,'active');assert.equal(s.history.filter(e=>e.sceneTransition).length,0);
 }
 const datedFirst=reply('21:15','Evening.',[clock('21:15'),a('sealed_letter')],'17 September 1846');
 const datedNext=reply('09:10','[TIMESKIP - Next morning]',[clock('09:10'),done('sealed_letter')],'17 September 1846');
 assert.equal(replayAnima([datedFirst,datedNext]).time,'21:15');
});
test('explicit complete calendar date advances without a DAY annotation; a previous day cannot',()=>{
 const first=reply('21:15','Evening.',[clock('21:15'),a('sealed_letter')],'17 September 1846');
 const next=reply('09:10','Ada delivered the envelope.',[clock('09:10'),done('sealed_letter')],'18 September 1846');
 const s=replayAnima([first,next]);assert.equal(s.day,'1846-09-18');assert.equal(s.time,'09:10');assert.equal(s.active.find(r=>r.id==='sealed_letter').status,'done');
 assert.equal(replayAnima([first,reply('09:10','Earlier.',[clock('09:10'),done('sealed_letter')],'16 September 1846')]).time,'21:15');
});
test('invalid optional health lifetime retains independent terminal outcomes and matched clock, never the malformed record or other pending changes',()=>{
 const start=reply('08:50','Two plans and an old state exist.',[clock('08:50'),a('first_task'),a('second_task'),a('other_state','state')]);
 const ops=[clock('09:05'),done('first_task'),done('second_task'),{op:'UPDATE',id:'other_state',text:'An unrelated claim.'},{...a('health_today','health','A morning observation.'),lifetime:'day'}];
 const s=replayAnima([start,reply('09:05','The two tasks were finished.',ops)]);
 assert.equal(s.time,'09:05');assert.equal(s.active.find(r=>r.id==='first_task').status,'done');assert.equal(s.active.find(r=>r.id==='second_task').status,'done');assert.equal(s.active.find(r=>r.id==='other_state').text,'Deliver the sealed envelope');assert(!s.active.find(r=>r.id==='health_today'));
 assert.deepEqual(s.active.find(r=>r.id==='first_task').known,['Ada']);
 const bad=structuredClone(ops);bad[2]={...bad[2],id:'unknown_task'};
 const rejected=replayAnima([start,reply('09:05','Invalid sibling.',bad)]);
 assert.equal(rejected.time,'08:50');assert.equal(rejected.active.find(r=>r.id==='first_task').status,'active');
 const conflict=structuredClone(ops);conflict[4].known=[];
 // An unspecified hidden audience is not a widening, but an invalid additional field rolls back.
 conflict[4].scope='KNOWN';
 assert.equal(replayAnima([start,reply('09:05','Invalid audience.',conflict)]).active.find(r=>r.id==='first_task').status,'active');
});
test('conflicting cancellation or evidence-bearing repeat stays atomic',()=>{
 const rows=[reply('09:10','The task is pending.',[clock('09:10'),a('first_task'),a('second_task')]),reply('10:00','The first task was finished.',[clock('10:00'),done('first_task')])];
 for(const invalid of [{op:'CANCEL',id:'first_task',text:'Counterclaim'},{...done('first_task'),known:['Other']},{...done('first_task'),evidence:[{ref:1,quote:'invalid proof',sourceKind:'original'}]}]){
  const s=replayAnima([...rows,reply('10:30','Contradiction.',[clock('10:30'),invalid,done('second_task')])]);assert.equal(s.time,'10:00');assert.equal(s.active.find(r=>r.id==='second_task').status,'active');assert.equal(s.active.find(r=>r.id==='first_task').status,'done');
 }
});
