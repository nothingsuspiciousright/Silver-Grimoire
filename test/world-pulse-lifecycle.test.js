import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {replayAnima,animaPrompt} from '../lib/world-pulse/anima.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
import {verifyEvidence} from '../lib/world-pulse/aeterna.mjs';
const add=(id,kind,text,rest={})=>({op:'ADD',id,kind,text,scope:'KNOWN',known:['Ada'],...rest});
const day=date=>({op:'DAY',date});
const row=(original,recap,ops=[])=>{
 const mes='<ru>'+original+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
 return {mes};
};
const bind=rows=>rows.map((r,i)=>({...r,_memoryRef:{id:'ref'+i,hash:createHash('sha256').update(r.mes).digest('hex')}}));
test('World Pulse retires dated observations, not due obligations, durable knowledge, injury or persistent location',()=>{
 const first=row('Original','The morning passed.',[day('2013-10-07'),
   add('fresh_muffins','state','Muffins were fresh this morning.'),
   add('dog_inside','location','Dog was inside the RV on Oct 7 morning.'),
   add('lamp_lit','state','The desk lamp is lit.',{lifetime:'day'}),
   add('late_courier','task','Deliver the package today.',{due:{date:'2013-10-07',time:'09:00'}}),
   add('secret_code','knowledge','Ada learnt the secret code today.',{scope:'HIDDEN',known:['Ada']}),
   add('broken_gate','state','The gate was broken this morning.'),
   add('home','location','Ada lives in this building.',{lifetime:'persistent'}),
   add('old_snapshot','state','The shutters are closed.',{lifetime:'day',scope:'HIDDEN',known:['Ada']})]);
 const same=row('Same day','Same day.',[day('2013-10-07')]);
 let s=replayAnima([first,same]);
 assert.equal(s.errors.length,0);assert.equal(s.active.length,8);assert.equal(s.archived.length,0);
 const later=row('Next day','Next day.',[day('2013-10-08')]);
 s=replayAnima([first,same,later]);
 assert.equal(s.errors.length,0);
 assert.deepEqual(s.archived.map(r=>r.id),['fresh_muffins','dog_inside','lamp_lit','old_snapshot']);
 assert.ok(s.archived.every(r=>r.archivedReason==='day-observation'&&r.status==='active'));
 assert.deepEqual(s.active.map(r=>r.id),['late_courier','secret_code','broken_gate','home']);
 assert.deepEqual(s.protectedHistory.find(r=>r.id==='old_snapshot').known,['Ada']);
 assert.match(animaPrompt(s),/day-limited observations are retained/);
 assert.match(animaPrompt(s),/OVERDUE — outcome not confirmed/);
 assert.doesNotMatch(animaPrompt(s),/The shutters are closed/);
 assert.match(animaPrompt(s),/private historical day-limited snapshots are omitted/);
 assert.match(animaPrompt(s,{recalledObservations:s.protectedHistory}),/historical-observation/);
 assert.doesNotMatch(animaPrompt(s),/Muffins were fresh/);
 const renewed=row('Fresh bread today','The shutters open.',[day('2013-10-09'),{op:'UPDATE',id:'fresh_muffins',text:'Bread was fresh this morning.'}]);
 s=replayAnima([first,same,later,renewed]);assert.equal(s.errors.length,0);
 assert.equal(s.active.find(r=>r.id==='fresh_muffins').text,'Bread was fresh this morning.');
 assert.equal(s.active.find(r=>r.id==='fresh_muffins').day,'2013-10-09');
 assert.ok(s.history.some(e=>e.id==='fresh_muffins'&&e.before?.text==='Muffins were fresh this morning.'));
});
test('retirement is branch- and selected-swipe-specific; due date never closes an obligation',()=>{
 const first=row('Original','Morning.',[day('2013-10-07'),add('rain','state','It rains this morning.'),add('promise','task','Return a book.',{due:{date:'2013-10-07'}})]);
 const alt=row('Alt.','Another branch.',[{op:'BRANCH',id:'other'},day('2013-10-08'),add('rain_other','state','It is sunny today.')]);
 const back=row('Back.','Original branch.',[{op:'BRANCH',id:'main'}]);
 const next=row('Next.','Next day.',[day('2013-10-08')]);
 let s=replayAnima([first,alt,back]);assert.equal(s.active.length,2);assert.equal(s.archived.length,0);
 const swipes=[next.mes,back.mes];
 s=replayAnima([first,{...next,swipes,swipe_id:0}]);assert.equal(s.archived.length,1);assert.equal(s.active[0].id,'promise');
 s=replayAnima([first,{...back,swipes,swipe_id:1}]);assert.equal(s.archived.length,0);assert.equal(s.active.length,2);
 s=replayAnima([first,{...next,swipes,swipe_id:1}]);assert.equal(s.archived.length,0);assert.equal(s.errors[0].error,'selected swipe mismatch');
});
test('typed original proof is source bound and chapter ACK copies reviewed quote, not unrelated recap text',()=>{
 const quote='Ада принесла старую книгу домой.';
 const raws=bind([row(quote,'Ada returned the borrowed book.'),...Array.from({length:4},()=>row('Unrelated narrative.','Unrelated recap.'))]);
 const proof={ref:0,quote,sourceKind:'original'};
 assert.equal(verifyEvidence(raws,[proof]),true);assert.equal(verifyEvidence(raws,[{ref:0,quote}]),false);
 assert.equal(verifyEvidence(raws,[{...proof,quote:'Ada returned the borrowed book.'}]),false);
 assert.equal(verifyEvidence([{...raws[0],is_hidden:true}],[proof]),false);
 assert.equal(verifyEvidence([{...raws[0],worldPulseSwipeMismatch:true}],[proof]),false);
 const memory={mode:'chronicle',recent:1,volumes:[{id:'vol',approvedAt:'x',source:[raws[0]._memoryRef]}],facts:[{id:'fact',kind:'genesis',category:'object',scope:'current',source:raws[0]._memoryRef,quote,text:'Ada brought the old book home.',hidden:true,knows:['Ada'],volumeId:'vol'}]};
 let p=projectWorldPulse(raws,memory);
 assert.equal(p.diagnostics.hints,1);assert.ok(p.full.includes(quote));assert.match(p.full,/"sourceKind":"original"/u);
 const hint=JSON.parse(p.full.split('\n').find(s=>s.startsWith('{"id":"hint_')));
 assert.deepEqual(hint.ackTemplate.evidence,[proof]);assert.equal(hint.scope,'HIDDEN');assert.deepEqual(hint.holders,['Ada']);
 const updated=bind([...raws,row('Later.','Later recap.',[hint.ackTemplate])]);p=projectWorldPulse(updated,memory);
 assert.equal(p.diagnostics.hints,0);assert.equal(p.diagnostics.rejectedAcks,0);
});
test('native audited obligation closure uses reviewed checkpoint only for matching slot/audience/branch and exact later original',()=>{
 const slot='obligation:ada:return_book',first=row('Ada promised the task.','Ada promised to return the book.',[day('2013-10-07'),add('return_book','task','Return the book.',{scope:'HIDDEN',known:['Ada'],slot})]);
 const quote='Ада вернула книгу владельцу.',second=row(quote,'Ada gave it back.'),third=row('Dawn.','The following day.',[day('2013-10-08')]);
 let rows=bind([first,second,third]);
 const f={kind:'anima',category:'obligation',scope:'current',slot,lifecycle:'fulfilled',historyOnly:true,hidden:true,knows:['Ada'],source:rows[1]._memoryRef,quote,text:'Ada returned the book.',permissionProof:[{name:'Ada',source:rows[1]._memoryRef,quote}],auditRevision:{stateProof:{source:rows[1]._memoryRef,quote,message:2}}};
 const memory={mode:'chronicle',facts:[f]};
 let p=projectWorldPulse(rows,memory);assert.equal(p.diagnostics.reviewedClosures,1);assert.equal(p.diagnostics.active,0);assert.equal(p.diagnostics.archived,1);
 assert.match(p.base,/"status":"done"/u);assert.match(p.base,/"known":\["Ada"\]/u);
 // Identity mismatch, wider/different audience, stale original, future uncertainty,
 // and a later contrary state must never close the task.
 for(const changed of [{slot:'obligation:ada:other'},{knows:['Bea'],permissionProof:[{name:'Bea',source:rows[1]._memoryRef,quote}]},{source:{id:'ref1',hash:'wrong'}},{lifecycle:'unknown',uncertainty:'unknown outcome'},{auditRevision:{}}]){
  const result=projectWorldPulse(rows,{...memory,facts:[{...f,...changed}]});assert.equal(result.diagnostics.reviewedClosures,0);assert.equal(result.diagnostics.active,1);
 }
 const other=bind([first,row('Switched.','Alternate scene.',[{op:'BRANCH',id:'other'}]),second,row('Back.','Main scene.',[{op:'BRANCH',id:'main'}]),third]);
 const foreign={...f,source:other[2]._memoryRef,permissionProof:[{name:'Ada',source:other[2]._memoryRef,quote}],auditRevision:{stateProof:{source:other[2]._memoryRef,quote,message:3}}};
 p=projectWorldPulse(other,{...memory,facts:[foreign]});assert.equal(p.diagnostics.reviewedClosures,0);assert.equal(p.diagnostics.active,1);
});

test('actual compiler makes private expired observations optional, exact, audience-preserving, and recallable',async()=>{
 const {projectMemory,emptyMemory}=await import('../lib/memory-core.js');
 const rows=bind([row('Ada closed the shutters.','The shutters were shut.',[day('2013-10-07'),add('old_shutters','state','The wooden shutters are closed.',{scope:'HIDDEN',known:['Ada'],lifetime:'day'}),add('durable_secret','knowledge','Ada learnt the secret password.',{scope:'HIDDEN',known:['Ada']})]),row('Dawn.','Next day.',[day('2013-10-08')])]);
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000};
 const off=projectMemory(memory,rows,'','unrelated conversation');
 const on=projectMemory(memory,rows,'','Ada asks about wooden shutters');
 const pulse=x=>x.blocks.find(b=>b.source==='memory:world-pulse').content;
 assert.equal(off.worldPulse.privateObservationsRecalled,0);assert.equal(off.worldPulse.privateObservationsDeferred,1);
 assert.match(pulse(off),/Ada learnt the secret password/);assert.doesNotMatch(pulse(off),/The wooden shutters are closed/);
 assert.equal(on.worldPulse.privateObservationsRecalled,1);assert.equal(on.worldPulse.privateObservationsDeferred,0);assert.match(pulse(on),/The wooden shutters are closed/);
 assert.match(pulse(on),/"status":"historical-observation"/);assert.match(pulse(on),/"scope":"HIDDEN","known":\["Ada"\]/);
 assert.ok(replayAnima(rows).protectedHistory.some(x=>x.id==='old_shutters'&&x.known[0]==='Ada'));
});

test('stable location ID survives same-turn date change and is current on the observation day',()=>{
 const first=row('Ada at home.','A morning at home.',[day('2013-10-07'),add('ada_location','location','Ada is at home.',{lifetime:'day'}),add('home_address','location','Ada lives in the old house.',{lifetime:'persistent'})]);
 for(const ops of [[day('2013-10-08'),{op:'UPDATE',id:'ada_location',text:'Ada is at school.'}],[{op:'UPDATE',id:'ada_location',text:'Ada is at school.'},day('2013-10-08')]]){
  const next=row('Ada at school.','Another day.',ops);
  let s=replayAnima([first,next]);assert.equal(s.errors.length,0);
  assert.equal(s.active.find(r=>r.id==='ada_location').day,'2013-10-08');assert.equal(s.active.find(r=>r.id==='ada_location').text,'Ada is at school.');
  s=replayAnima([first,next,row('Same day.','Same day.',[day('2013-10-08')])]);assert.equal(s.active.length,2);
  s=replayAnima([first,next,row('Later.','Another day.',[day('2013-10-09')])]);assert.equal(s.active.length,1);assert.equal(s.active[0].id,'home_address');assert.equal(s.archived[0].day,'2013-10-08');
 }
});

test('legacy date suffix matches exact observation day only and never ends lasting facts or due obligations',()=>{
 const first=row('At the diner.','The first day.',[day('2013-10-07'),
  add('pompidou_in_rv_oct7','location','Pompidou is shut in the parked RV.'),
  add('mell_entry_oct7','knowledge','Mell was told the secret.'),
  add('ongoing_gate_oct7','state','The gate is broken.'),
  add('not_today_oct8','location','Ada is in town.'),
  add('guard_oct7','state','Ada is on duty.',{due:{date:'2013-10-08'}}),
  add('permanent_house_oct7','location','Ada lives in the house.',{lifetime:'persistent'})]);
 const second=row('The next day.','Day two.',[day('2013-10-08')]);
 let s=replayAnima([first,second]);assert.equal(s.errors.length,0);
 assert.deepEqual(s.archived.map(r=>r.id),['pompidou_in_rv_oct7']);
 assert.equal(s.active.length,5);assert.equal(s.archived[0].status,'active');
 const sameTurn=row('Ada found Pompidou.','Day two.',[{op:'UPDATE',id:'pompidou_in_rv_oct7',text:'Pompidou is asleep outside.'},day('2013-10-08')]);
 s=replayAnima([first,sameTurn]);assert.equal(s.errors.length,0);
 assert.equal(s.active.find(r=>r.id==='pompidou_in_rv_oct7').day,'2013-10-08');assert.equal(s.archived.length,0);
});

test('expired observation permits same-audience stable ID renewal without reintroducing mandatory private snapshots',()=>{
 const first=row('The shutters were closed.','The shutters were closed.',[day('2013-10-07'),add('shutters','state','The shutters were closed.',{scope:'HIDDEN',known:['Ada'],lifetime:'day'})]);
 const second=row('The shutters are open.','The shutters opened.',[day('2013-10-08'),add('shutters','state','The shutters are open.',{scope:'HIDDEN',known:['Ada'],lifetime:'day'})]);
 const s=replayAnima([first,second]);assert.equal(s.errors.length,0);assert.equal(s.active[0].day,'2013-10-08');assert.equal(s.active[0].text,'The shutters are open.');
 assert.ok(s.history.some(e=>e.before?.text==='The shutters were closed.'));
 assert.doesNotMatch(animaPrompt(s),/The shutters were closed\./);
 const bad=row('Someone guessed.','Someone guessed.',[day('2013-10-08'),add('shutters','state','The shutters are open.',{scope:'HIDDEN',known:['Ada','Bea'],lifetime:'day'})]);
 const invalid=replayAnima([first,bad]);assert.ok(invalid.errors.length);assert.deepEqual(invalid.active[0].known,['Ada']);
 const later=row('Later','Later.',[day('2013-10-09')]);assert.equal(replayAnima([first,second,later]).active.length,0);
});
