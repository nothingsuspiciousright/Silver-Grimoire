import test from 'node:test';
import assert from 'node:assert/strict';
import {replayAnima,animaPrompt} from '../lib/world-pulse/anima.mjs';
import {reviewCheckpoint} from '../lib/world-pulse/aeterna.mjs';
import {projectWorldPulse} from '../lib/world-pulse/adapter.mjs';
const add=(id,kind,text,rest={})=>({op:'ADD',id,kind,text,scope:'HIDDEN',known:['Ada','Bea'],...rest});
const row=(original,ops=[])=>({mes:'<ru>'+original+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+original+'</details></en>'});
const secret=add('broken_window_cover','knowledge','To hide the stolen painting, Ada and Bea agreed on a cover story about a broken window.');
const conceal=row('Ada and Bea agreed to hide the stolen painting by reporting a broken window.',[secret]);
const reveal=n=>({op:'REVEAL',id:secret.id,known:[n]});
test('selected legacy cover-story reveals cannot disclose the underlying deception',()=>{
 const rows=[conceal,row('Ada told Cam that the window broke.',[reveal('Cam')]),row('Bea repeated the story to Dan.',[reveal('Dan'),add('separate_report','knowledge','Dan was told the window broke.',{scope:'KNOWN',known:['Bea','Dan']})])];
 const s=replayAnima(rows);
 assert.deepEqual(s.active.find(r=>r.id===secret.id).known,['Ada','Bea']);
 assert.deepEqual(s.active.find(r=>r.id==='separate_report').known,['Bea','Dan']);
 assert.ok(!s.history.some(e=>e.op==='REVEAL'));
 assert.equal(s.errors.length,2);
 const p=projectWorldPulse(rows,{mode:'chronicle',facts:[]});
 assert.match(p.base,/"known":\["Ada","Bea"\]/);
 assert.doesNotMatch(p.base,/"known":\["Ada","Bea","Cam"/);
 assert.match(animaPrompt(s),/Hearing a cover story is not knowing its falsity/);
});
test('independent explicit reviewed original disclosure can extend a compound secret',()=>{
 const truth='Ada confessed the stolen painting and cover story to Cam.';
 const rows=[conceal,row(truth,[reveal('Cam')])];
 const cp=reviewCheckpoint(rows,[{...reveal('Cam'),evidence:[{ref:1,quote:truth,sourceKind:'original'}]}]);
 assert.deepEqual(replayAnima(rows,{checkpoints:[cp]}).active[0].known,['Ada','Bea','Cam']);
 const lie=[conceal,row('Ada told Cam that the window broke.')];
 const lieCp=reviewCheckpoint(lie,[{...reveal('Cam'),evidence:[{ref:1,quote:'Ada told Cam that the window broke.',sourceKind:'original'}]}]);
 assert.deepEqual(replayAnima(lie,{checkpoints:[lieCp]}).active[0].known,['Ada','Bea']);
 const plain=[row('Ada knows the color.',[add('color','knowledge','The window is red.')]),row('Ada told Cam the window is red.',[{op:'REVEAL',id:'color',known:['Cam']}])];
 assert.deepEqual(replayAnima(plain).active[0].known,['Ada','Bea','Cam']);
});
test('a rejected cover-story revelation preserves atomic evidence and branch operations',()=>{
 const rows=[conceal,row('Ada spoke with Cam.',[reveal('Cam'),{op:'BRANCH',id:'other'},add('new','knowledge','Other fact.')])];
 const s=replayAnima(rows);assert.equal(s.branch,'main');assert.equal(s.active.length,1);assert.equal(s.errors.length,1);
});
test('legacy invalid day lifetime on knowledge is removed without dropping valid updates and plans',()=>{
 const first=row('The print is wet.',[{op:'DAY',date:'2001-01-01'},add('print','item','The print is wet.')]);
 const second=row('The print was tinted. Ada learned the address and promised a call.',[{op:'UPDATE',id:'print',text:'The print is tinted.'},add('address','knowledge','Ada learned the address.',{lifetime:'day'}),add('call','task','Call in the evening.')]);
 const third=row('Dawn.',[{op:'DAY',date:'2001-01-02'}]);
 const s=replayAnima([first,second,third]);assert.equal(s.errors.length,0);
 assert.deepEqual(s.active.map(r=>r.id),['print','address','call']);assert.equal(s.active[0].text,'The print is tinted.');assert.equal(s.active[1].lifetime,undefined);
 const invalid=row('Wrong metadata.',[{op:'UPDATE',id:'print',text:'The print is dry.'},add('invalid','knowledge','Ada learned another address.',{lifetime:'day',scope:'KNOWN',known:[]})]);
 const rejected=replayAnima([first,invalid]);assert.equal(rejected.errors.length,1);assert.equal(rejected.active[0].text,'The print is wet.');
});
test('newer explicit exceptions remain separately sourced and prompt states their limited precedence',()=>{
 const rows=[row('Go directly home.',[add('home_rule','state','Go directly home.')]),row('Ada explicitly permitted a supervised visit before dusk.',[add('visit_exception','state','Supervised visit permitted before dusk.')])];
 const s=replayAnima(rows);assert.equal(s.active.length,2);assert.equal(s.active[0].source,0);assert.equal(s.active[1].source,1);
 assert.match(animaPrompt(s),/later explicit exception supersedes only the overlapping earlier rule/);
});
