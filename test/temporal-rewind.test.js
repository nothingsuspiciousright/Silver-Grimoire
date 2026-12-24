import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createRoleplaySpectrum} from '../lib/spectrum-store.js';
import {createGeneration} from '../lib/generation.js';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {createAnimaReplayCache} from '../lib/world-pulse/replay-cache.mjs';

const scene=(prose,ops=[],annotations=[])=>'<ru>'+prose+'</ru>\n'+(annotations.length?'<!--SC_MEMORY\n'+annotations.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+prose+'</details></en>';
const row=(i,mes)=>({mes,_memoryRef:{id:'rewind-'+i,hash:createHash('sha256').update(mes).digest('hex')}});
const add=(id,kind,text,known)=>({op:'ADD',id,kind,text,scope:'HIDDEN',known});
const anchor='Lena and Oren examined the intact jade seal in the locked cabinet.';
const future='Oren told Tavi that the jade seal had shattered and that the secret signal was BLUE HERON.';
const recalled='Lena privately remembered a different history in which the jade seal had shattered.';
const restored='Lena and Oren saw the intact jade seal in its cabinet again.';
const base=scene(anchor,[{op:'DAY',date:'2019-03-01'},{op:'CLOCK',time:'09:15'},add('seal','item','The jade seal is intact in the cabinet.',['Lena','Oren']),add('duty','task','Return the jade seal at noon.',['Lena','Oren'])]);
const later=scene(future,[{op:'CLOCK',time:'12:10'},{op:'UPDATE',id:'seal',text:'The jade seal shattered.'},{op:'DONE',id:'duty',text:'The jade seal could not be returned.'},add('signal','knowledge','The secret signal is BLUE HERON.',['Oren','Tavi'])]);
const switchTo=id=>scene('The narrative enters the '+id+' timeline.',[{op:'BRANCH',id}]);
const remembered=scene(recalled,[add('memory','belief',recalled,['Lena'])],['INTERIOR [BELIEF | owner: Lena | known: Lena | arc: prior-timeline | change: observed]: '+recalled]);
const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},worldPulseEnabled:true,psycheEnabled:true,evidenceConfig:{genesis:true,anima:true}};
const render=(rows,s=memory)=>compile({rows,memory:s,preset:defaultPreset(),settings:{context:64000,output:1000},draft:'Lena asks about the jade seal and her memory.'});
const wire=p=>p.messages.map(m=>m.content).filter(x=>typeof x==='string').join('\n');
const active=(rows,id)=>replayAnima(rows).active.find(r=>r.id===id);
const proof=(ref,quote)=>[{ref,quote,sourceKind:'original'}];

test('named rewind: no old timeline source can establish new state, audience or ACK',()=>{
 const rows=[row(0,base),row(1,later),row(2,switchTo('rewound')),row(3,scene(restored,[add('seal','item','The jade seal is intact in the cabinet.',['Lena','Oren'])])),row(4,remembered)];
 const before=JSON.stringify(rows);
 const variants=[
  {op:'ADD',id:'future_signal',kind:'knowledge',text:'The secret signal is BLUE HERON.',scope:'HIDDEN',known:['Tavi'],evidence:proof(1,future)},
  {op:'REVEAL',id:'seal',known:['Tavi'],evidence:proof(1,future)},
  {op:'UPDATE',id:'seal',text:'The jade seal shattered.',evidence:proof(1,future)}
 ];
 for(const op of variants){
  const rs=[...rows,row(5,scene('Tavi looked at the door.',[op]))];
  const s=replayAnima(rs);
  assert.equal(s.errors.length,1,op.op);
  assert.equal(active(rs,'seal').text,'The jade seal is intact in the cabinet.');
  assert.deepEqual(active(rs,'seal').known,['Lena','Oren']);
  assert.equal(active(rs,'future_signal'),undefined);
  assert.equal(render(rs).blocked,false);
 }
 const ack=[...rows,row(5,scene('Nothing more happened.',[{op:'ACK',id:'hint_0_abc',evidence:proof(1,future)}]))];
 assert.equal(replayAnima(ack).rejectedAcks.length,1);
 assert.equal(JSON.stringify(rows),before);
});

test('named rewind: explicit re-established state and a remembered alternate experience remain separate on return',()=>{
 const rows=[row(0,base),row(1,later),row(2,switchTo('rewound')),row(3,scene(restored,[{op:'DAY',date:'2019-03-01'},{op:'CLOCK',time:'09:15'},add('seal','item','The jade seal is intact in the cabinet.',['Lena','Oren']),add('duty','task','Return the jade seal at noon.',['Lena','Oren'])])),row(4,remembered)];
 const p=render(rows);
 assert.equal(p.blocked,false);
 assert.match(wire(p),/current branch: rewound/);
 assert.equal(active(rows,'duty').status,'active');
 assert.equal(active(rows,'signal'),undefined);
 assert.deepEqual(active(rows,'memory').known,['Lena']);
 assert.equal(active(rows,'memory').kind,'belief');
 const back=[...rows,row(5,switchTo('main')),row(6,scene('The original timeline continued.'))];
 assert.equal(replayAnima(back).time,'12:10');
 assert.equal(active(back,'duty').status,'done');
 assert.equal(active(back,'seal').text,'The jade seal shattered.');
 assert.deepEqual(active(back,'signal').known,['Oren','Tavi']);
 assert.equal(active(back,'memory'),undefined);
 const again=[...back,row(7,switchTo('rewound')),row(8,scene('Lena looked at the cabinet.'))];
 assert.equal(replayAnima(again).time,'09:15');
 assert.equal(active(again,'duty').status,'active');
 assert.deepEqual(active(again,'memory').known,['Lena']);
 assert.equal(active(again,'signal'),undefined);
});

test('returned timeline uses its own earlier evidence; new and ambiguous sources fail closed across cache reload',async t=>{
 const root=await mkdtemp(join(tmpdir(),'rewind-cache-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const storage={root,story:'1'.repeat(32)};
 const rs=[row(0,base),row(1,later),row(2,switchTo('rewound')),row(3,scene(restored,[add('seal','item','The jade seal is intact in the cabinet.',['Lena','Oren'])]))];
 for(let i=4;i<135;i++)rs.push(row(i,scene('The hall remained quiet.')));
 function cached(rows){return replayAnima(rows,{cache:createAnimaReplayCache(storage)})}
 cached(rs);
 const rejected=row(135,scene('Tavi waited.',[{op:'REVEAL',id:'seal',known:['Tavi'],evidence:proof(1,future)}]));
 const valid=row(135,scene('Lena showed Tavi the cabinet.',[{op:'REVEAL',id:'seal',known:['Tavi'],evidence:proof(135,'Lena showed Tavi the cabinet.')}]));
 const resumed=row(135,switchTo('main'));
 const local=row(136,scene('Oren recalled the discussion.',[{op:'ACK',id:'hint_0_abc',evidence:proof(1,future)}]));
 const mixed=row(135,scene('Two timelines crossed.',[{op:'BRANCH',id:'main'},{op:'BRANCH',id:'third'}]));
 const ambiguous=row(136,scene('The hall remained quiet.',[{op:'ADD',id:'bad_source',kind:'knowledge',scope:'HIDDEN',known:['Lena'],text:'A transition is a fact.',evidence:proof(135,'The narrative enters the main timeline.')}]));
 for(const [rows,expected] of [
  [[...rs,rejected],{errors:1,branch:'rewound',known:['Lena','Oren']}],
  [[...rs,valid],{errors:0,branch:'rewound',known:['Lena','Oren','Tavi']}],
  [[...rs,resumed,local],{errors:0,branch:'main',known:['Lena','Oren']}],
  [[...rs,mixed],{errors:1,branch:'rewound',known:['Lena','Oren']}],
  [[...rs,resumed,ambiguous],{errors:1,branch:'main',known:['Lena','Oren']}]
 ]){
  const cold=replayAnima(rows),warm=cached(rows);
  assert.deepEqual(warm,cold);
  assert.equal(warm.errors.length,expected.errors);
  assert.equal(warm.branch,expected.branch);
  assert.deepEqual(warm.active.find(r=>r.id==='seal').known,expected.known);
 }
 assert.equal(cached([...rs,resumed,local]).rejectedAcks.length,0);
});

test('actual stored prefix fork restores old physical state and sends only new source-bound traveler memory',async t=>{
 const root=await mkdtemp(join(tmpdir(),'rewind-lab-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const identity=createIdentity(root),n=createNarrative(root,createLibrary(root),identity),s=createRoleplaySpectrum(root,n,identity);
 await s.saveShared({settings:{context:64000,output:1000}});
 let v=await n.create({title:'Jade seal laboratory',text:base});
 const mutate=async body=>{v=await n.mutate(v.id,{revision:v.revision,...body});return v};
 await mutate({op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:24000}});
 await mutate({op:'memory',action:{type:'stable-config',enabled:true,living:true,recallBudget:4000,maxRecall:3}});
 await mutate({op:'append',text:'Lena waited by the cabinet.'});
 await mutate({op:'append',text:later});
 await mutate({op:'append',text:'The original history continued.'});
 for(const [message,text] of [[1,'The jade seal was intact and a return duty was open.'],[3,'The seal shattered and the secret signal was BLUE HERON.']]){
  await mutate({op:'memory',action:{type:'volume-draft',from:message,to:message}});
  const draft=(await n.memory(v.id)).memory.draft;
  await mutate({op:'memory',action:{type:'draft-edit',id:draft.id,text}});
  await mutate({op:'memory',action:{type:'volume-apply',id:draft.id}});
 }
 const parent=v, snap=await n.snapshot(parent.id,parent.revision);
 assert.equal((await n.memory(parent.id)).memory.volumes.length,2);
 const fork=await n.mutate(parent.id,{revision:parent.revision,op:'branch',message:snap.rowIds[1]});
 assert.equal((await n.memory(fork.id)).memory.volumes.length,1);
 const own=await n.mutate(fork.id,{revision:fork.revision,op:'append',text:remembered});
 const requests=[];
 const g=createGeneration(n,s,identity,async(_url,options)=>{requests.push(JSON.parse(options.body).messages);return Response.json({choices:[{message:{content:scene('Lena considered what to do next.'),},finish_reason:'stop'}]})});
 const next=await g({story:own.id,revision:own.revision,draft:'Lena looks at the jade seal.',connection:{endpoint:'https://example.invalid/v1',key:'',keyless:true,model:'synthetic',stream:false}},new AbortController().signal,()=>{});
 assert.equal(requests.length,1);
 const pulse=requests[0].find(m=>m.role==='system'&&typeof m.content==='string'&&m.content.includes('[SOLA ANIMA | CURRENT WORLD STATE]')).content;
 assert.match(pulse,/The jade seal is intact in the cabinet/);
 assert.match(pulse,/"id":"duty".*?"status":"active"/);
 assert.match(pulse,/"id":"memory".*?"kind":"belief".*?"known":\["Lena"\]/);
 assert.ok(!JSON.stringify(requests[0]).includes('BLUE HERON'));
 const original=[];for await(const r of n.contextRows(parent.id,parent.revision))original.push(r);
 assert.equal(active(original,'duty').status,'done');
 assert.deepEqual(active(original,'signal').known,['Oren','Tavi']);
 assert.equal(active(original,'memory'),undefined);
 assert.notEqual(next.id,parent.id);
});

test('accepted narrated rewind ignores repeated or renamed BRANCH, including after cache reload',async t=>{
 const {sourceTimeline}=await import('../lib/world-pulse/source-timeline.mjs');
 const {namedTemporalSegments}=await import('../lib/psyche-marker-hints.js');
 const root=await mkdtemp(join(tmpdir(),'rewind-duplicate-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const rs=[row(0,base),row(1,later),row(2,scene('Lena rewound time.\n[TIMESKIP - 2019-03-01 12:10 → 2019-03-01 09:15]\nShe arrived.',[{op:'BRANCH',id:'rewind_first'},{op:'DAY',date:'2019-03-01'},{op:'CLOCK',time:'09:15'}])),row(3,scene(restored,[add('seal','item','The jade seal is intact in the cabinet.',['Lena','Oren'])]))];
 for(let i=4;i<135;i++)rs.push(row(i,scene('The hall remained quiet.')));
 const storage={root,story:'4'.repeat(32)},cached=rows=>replayAnima(rows,{cache:createAnimaReplayCache(storage)});
 cached(rs);
 const continued=[...rs,row(135,scene('Lena told Oren she was going to the pier.',[{op:'BRANCH',id:'renamed_rewind'},{op:'CLOCK',time:'09:16'},add('outing','task','Lena plans to visit the pier.',['Lena','Oren'])])),row(136,scene('Lena reached for the door.',[{op:'BRANCH',id:'rewind_first'},{op:'CLOCK',time:'09:17'}]))];
 const c=cached(continued),cold=replayAnima(continued);
 assert.equal(c.branch,'rewind_first');assert.equal(c.time,'09:17');assert.ok(!c.branches.has('renamed_rewind'));
 assert.equal(c.active.find(x=>x.id==='seal').text,'The jade seal is intact in the cabinet.');
 assert.equal(c.active.find(x=>x.id==='outing').text,'Lena plans to visit the pier.');
 assert.equal(c.ignoredBranches.length,2);assert.deepEqual(c.history,cold.history);assert.deepEqual(c.ignoredBranches,cold.ignoredBranches);
 const timeline=sourceTimeline(continued,c);
 assert.equal(timeline.branches[135],'rewind_first');assert.equal(timeline.branches[136],'rewind_first');
 assert.equal(timeline.changes.has(135),false);assert.equal(timeline.ignored.has(135),true);
 assert.ok(namedTemporalSegments(continued,timeline)[135]);
 const p=render(continued);assert.match(wire(p),/current branch: rewind_first/);assert.doesNotMatch(wire(p),/current branch: renamed_rewind/);
 const second=[...continued,row(137,scene('Lena rewound time again.\n[TIMESKIP - 2019-03-01 09:17 → 2019-03-01 09:10]\nShe arrived.',[{op:'BRANCH',id:'rewind_second'},{op:'DAY',date:'2019-03-01'},{op:'CLOCK',time:'09:10'}]))];
 assert.equal(replayAnima(second).branch,'rewind_second');assert.equal(replayAnima(second).time,'09:10');assert.equal(active(second,'seal'),undefined);
 const back=[...continued,row(137,switchTo('main'))];assert.equal(replayAnima(back).branch,'main');
});

test('interrupted first jump is not committed; subsequent complete registration is allowed once',()=>{
 const initial=[row(0,base),row(1,later)];
 const incomplete=scene('Lena rewound time.\n[TIMESKIP - 2019-03-01 12:10 → 2019-03-01 09:15]\nShe arrived.',[{op:'BRANCH',id:'planned_rewind'}]).replace('</details></en>','');
 const pending=[...initial,row(2,incomplete)];
 assert.equal(replayAnima(pending).branch,'main');
 const p=compile({rows:pending,memory:{...memory,temporalTravelEnabled:true},preset:defaultPreset(),settings:{context:64000,output:1000},draft:'Continue.'});
 assert.match(wire(p),/Reuse the proposed branch ID "planned_rewind"/);
 const completed=[...pending,row(3,scene('Lena dialed Oren.',[{op:'BRANCH',id:'registered_rewind'},{op:'DAY',date:'2019-03-01'},{op:'CLOCK',time:'09:16'},add('call','knowledge','Lena told Oren what she remembered.',['Lena','Oren'])]))];
 assert.equal(replayAnima(completed).branch,'registered_rewind');assert.ok(!replayAnima(completed).branches.has('planned_rewind'));
 const repeat=[...completed,row(4,scene('Oren answered her.',[{op:'BRANCH',id:'another_name'},{op:'CLOCK',time:'09:17'}]))];
 assert.equal(replayAnima(repeat).branch,'registered_rewind');assert.ok(active(repeat,'call'));assert.equal(replayAnima(repeat).time,'09:17');
});
