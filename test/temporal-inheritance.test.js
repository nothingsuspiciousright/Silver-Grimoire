import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {sourceTimeline} from '../lib/world-pulse/source-timeline.mjs';
import {createAnimaReplayCache} from '../lib/world-pulse/replay-cache.mjs';
import {emptyMemory,projectMemory} from '../lib/memory-core.js';
const day='2020-03-12',clock=time=>({op:'CLOCK',time}),date={op:'DAY',date:day};
const add=(id,kind,text,known)=>({op:'ADD',id,kind,text,scope:'HIDDEN',known});
const prose=['Irina showed Pavel the brass compass in her desk.','Irina promised to bring the compass to the observatory.','The compass was dropped and broke.','Irina told Vera the private route to the observatory.'];
function row(i,time,text,ops=[],d=day){
 const mes='<mobile_header location="OBSERVATORY" time="'+time+'" date="'+d+'" /><ru>'+text+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>Historical scene.</details></en>';
 return {mes,_memoryRef:{id:'inheritance-'+i,hash:createHash('sha256').update(mes).digest('hex')}};
}
const genesis=(r,i,text,more={})=>({id:'f'+i,kind:'genesis',category:'event',scope:'current',hidden:false,knows:[],text,quote:text,source:r._memoryRef,message:i+1,...more});
const source=(rows,i)=>({ref:i,quote:prose[i],sourceKind:'original'});
const base=()=>[
 row(0,'08:00',prose[0],[date,clock('08:00'),add('compass','item',prose[0],['Irina','Pavel']),add('route','knowledge','Irina knows a private route.',['Irina'])]),
 row(1,'09:00',prose[1],[clock('09:00'),add('delivery','task',prose[1],['Irina','Pavel'])]),
 row(2,'10:20',prose[2],[clock('10:20'),{op:'UPDATE',id:'compass',text:prose[2]},{op:'DONE',id:'delivery'}]),
 row(3,'12:00',prose[3],[clock('12:00'),{op:'REVEAL',id:'route',known:['Vera']}])
];
const jump=(i,id,target,origin='12:00',ops=[],d=day)=>row(i,target,'Irina rewound time.\n[TIMESKIP - '+d+' '+origin+' → '+d+' '+target+']\nShe arrived.',[{op:'BRANCH',id},{op:'DAY',date:d},clock(target),...ops],d);
const active=(s,id)=>s.active.find(x=>x.id===id);

test('certified rewind restores common prefix, exact audiences, prior duties, and verified facts, not the abandoned future',()=>{
 const r=base(),before=JSON.stringify(r);
 const facts=[genesis(r[0],0,prose[0]),genesis(r[1],1,prose[1],{kind:'anima',category:'obligation',slot:'obligation:irina:bring-compass'}),genesis(r[2],2,prose[2]),genesis(r[3],3,prose[3],{hidden:true,knows:['Irina','Vera']})];
 // A later fact may rely on a pre-fork assertion, but cannot revive the
 // later version by reusing a pre-fork source ID.
 const rows=[...r,jump(4,'new_line','10:00'),row(5,'10:05','Irina saw the compass still in its desk.',[clock('10:05')])];
 facts.push(genesis(rows[5],5,'Irina saw the compass still in its desk.',{id:'mixed',support:[{source:r[3]._memoryRef,quote:prose[3],message:4}]}));
 const s=replayAnima(rows),t=sourceTimeline(rows,s);
 assert.equal(s.branch,'new_line');assert.equal(t.forks.get('new_line').cutoff,2);
 assert.deepEqual(t.current,[true,true,false,false,false,true]);
 assert.equal(active(s,'compass').text,prose[0]);assert.equal(active(s,'delivery').status,'active');
 assert.deepEqual(active(s,'route').known,['Irina']);assert.equal(s.branches.get('main').rows.get('delivery').status,'done');
 assert.deepEqual(s.branches.get('main').rows.get('route').known,['Irina','Vera']);
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:1,stableConfig:{enabled:true,living:true},worldPulseEnabled:true,facts,entities:[{id:'pre-name',en:'Irina',ru:'Ирина',aliases_en:[],aliases_ru:[],source:r[0]._memoryRef},{id:'future-name',en:'Vera',ru:'Вера',aliases_en:[],aliases_ru:[],source:r[3]._memoryRef}]};
 const p=projectMemory(memory,rows,'','What about the compass?',null,undefined,null,{contextualCues:[{text:'What about the compass?'}],adaptiveMandatoryBudget:true});
 assert.equal(p.blocked,false);assert.equal(p.evidence.inherited,2);assert.equal(p.evidence.otherTimeline,3);assert.match(p.blocks.find(b=>b.source==='memory:branch-boundary').content,/m1–m2/);
 const verified=p.blocks.find(b=>b.source==='memory:verified').content;
 assert.match(verified,/Irina|Ирина/);assert.doesNotMatch(verified,/compass was dropped|Vera.*private route/);
 assert.equal(JSON.stringify(r),before);
 const bad=row(6,'10:06','Vera looked at her notebook.',[{op:'REVEAL',id:'route',known:['Vera'],evidence:[source(r,3)]}]);
 const refused=replayAnima([...rows,bad]);assert.equal(refused.errors.length,1);assert.deepEqual(active(refused,'route').known,['Irina']);
 const good=row(6,'10:06','Irina told Pavel the private route.',[{op:'REVEAL',id:'route',known:['Pavel']}]);
 assert.deepEqual(active(replayAnima([...rows,good]),'route').known,['Irina','Pavel']);
});

test('nested rewinds choose their parent ancestry and never inherit abandoned sibling events',()=>{
 const r=[...base(),jump(4,'new_line','10:00'),row(5,'10:05','Pavel repaired the desk.',[clock('10:05'),add('repair','state','Pavel repaired the desk.',['Pavel'])]),row(6,'10:35','Irina handed the compass to Vera.',[clock('10:35'),{op:'UPDATE',id:'compass',text:'Vera has the compass.'},{op:'REVEAL',id:'compass',known:['Vera']}])];
 const past=[...r,jump(7,'earlier_line','10:15','10:35')];
 const a=replayAnima(past);assert.equal(a.forks.get('earlier_line').cutoff,6);
 assert.equal(active(a,'compass').text,prose[0]);assert.ok(active(a,'repair'));assert.deepEqual(active(a,'compass').known,['Irina','Pavel']);
 const evenEarlier=[...past,jump(8,'before_split','08:30','10:15')];const b=replayAnima(evenEarlier);
 assert.equal(b.forks.get('before_split').cutoff,1);assert.ok(active(b,'compass'));assert.equal(active(b,'repair'),undefined);assert.equal(active(b,'delivery'),undefined);
 const back=[...evenEarlier,row(9,'10:35','The narrative enters the new_line timeline.',[{op:'BRANCH',id:'new_line'}])];
 const restored=replayAnima(back);assert.equal(restored.branch,'new_line');assert.equal(active(restored,'compass').text,'Vera has the compass.');
 assert.deepEqual(active(restored,'compass').known,['Irina','Pavel','Vera']);
});

test('deferred branch registration, cache and changed source keep exact common-prefix behavior',async t=>{
 const r=base(),pending=jump(4,'new_line','10:00');pending.mes=pending.mes.replace('</details></en>','');
 const registered=row(5,'10:05','Irina spoke after arriving.',[{op:'BRANCH',id:'new_line'},date,clock('10:05')]);
 const rows=[...r,pending,registered];assert.equal(replayAnima(rows.slice(0,5)).branch,'main');
 assert.equal(replayAnima(rows).forks.get('new_line').cutoff,2);
 for(let i=6;i<140;i++)rows.push(row(i,'10:05','The observatory was quiet.'));
 const root=await mkdtemp(join(tmpdir(),'ancestry-cache-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const storage={root,story:'7'.repeat(32)},cached=()=>replayAnima(rows,{cache:createAnimaReplayCache(storage)});
 const first=cached(),second=cached();assert.deepEqual(second.history,first.history);assert.deepEqual(second.forks,first.forks);assert.deepEqual(second.active,first.active);
 const edited=row(1,'10:05',prose[1],[clock('10:05'),add('delivery','task',prose[1],['Irina','Pavel'])]);rows[1]=edited;
 const changed=cached();assert.equal(changed.forks.get('new_line').cutoff,1);assert.equal(active(changed,'delivery'),undefined);
});

test('an ordinary branch, an unbracketed rewind, and a mixed source at the boundary never guess inheritance',()=>{
 const r=base(),ordinary=row(4,'10:00','The narrative enters another timeline.',[{op:'BRANCH',id:'separate'}]);
 assert.equal(replayAnima([...r,ordinary]).forks.size,0);assert.equal(replayAnima([...r,ordinary]).active.length,0);
 const unbounded=jump(4,'unbounded','07:00');assert.equal(replayAnima([...r,unbounded]).forks.size,0);
 const mixed=row(1,'09:00',prose[1]+'\n[MEANWHILE - Town square · 10:10]\nA bell rings.',[clock('09:00'),add('delivery','task',prose[1],['Irina','Pavel'])]);
 const p=replayAnima([r[0],mixed,r[2],r[3],jump(4,'mixed_line','10:00')]);assert.equal(p.forks.get('mixed_line').cutoff,1);assert.equal(active(p,'delivery'),undefined);
});

test('certified rewind restores the original short Nomina card, never its future surname; return restores full spelling',async()=>{
 const {promoteNominaFullSpelling}=await import('../lib/nomina.js');
 const r=base();
 r[0]=row(0,'08:00','Мира кивнула.',[date,clock('08:00')]);r[0].mes=r[0].mes.replace('Historical scene.','Mira nodded.');
 r[2]=row(2,'10:20','Мира Вейл вошла.',[clock('10:20')]);r[2].mes=r[2].mes.replace('Historical scene.','Mira Vale entered.');
 for(const i of [0,2])r[i]._memoryRef.hash=createHash('sha256').update(r[i].mes).digest('hex');
 const name={id:'mira',en:'Mira',ru:'Мира',source:r[0]._memoryRef,quote:'Mira',nominaProof:{ruQuote:'Мира'},aliases_en:[],aliases_ru:[]};
 promoteNominaFullSpelling(name,{entity:{en:'Mira Vale',ru:'Мира Вейл'},source:r[2]._memoryRef,quote:'Mira Vale',nominaProof:{ruQuote:'Мира Вейл'}},'astral-auditor');
 const memory={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,entities:[name],evidenceConfig:{genesis:true,anima:true}};
 const block=rows=>projectMemory(memory,rows,'','Mira').blocks.map(b=>b.content).join('\n').match(/\[NOMINA · CANONICAL SPELLINGS\][\s\S]*?\[\/NOMINA\]/)?.[0]??'';
 assert.match(block(r),/Mira Vale/);
 const rs=[...r,jump(4,'new_line','10:00'),row(5,'10:05','The observatory was quiet.',[clock('10:05')])];
 assert.deepEqual(sourceTimeline(rs).current,[true,true,false,false,false,true]);
 assert.match(block(rs),/"en":"Mira","ru":"Мира"/);assert.doesNotMatch(block(rs),/Mira Vale|Мира Вейл/);
 const unrelated=[...r,row(4,'10:00','A separate world begins.',[{op:'BRANCH',id:'other'}]),row(5,'10:05','The observatory was quiet.')];
 assert.equal(block(unrelated),'');
 assert.match(block([...rs,row(6,'12:01','Main timeline resumes.',[{op:'BRANCH',id:'main'}]),row(7,'12:05','The observatory was quiet.')]),/Mira Vale/);
 assert.equal(memory.entities[0].en,'Mira Vale');
});
