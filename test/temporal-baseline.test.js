import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {sourceTimeline} from '../lib/world-pulse/source-timeline.mjs';
import {temporalBaseline} from '../lib/temporal-baseline.js';

const row=(i,location,date,time,prose,ops=[])=>{
 const mes='<mobile_header location="'+location+'" date="'+date+'" time="'+time+' · Evening" />\n<ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>A scene.</details></en>';
 return {mes,_memoryRef:{id:'baseline-'+i,hash:createHash('sha256').update(mes).digest('hex')}};
};
const originalDate='Sat, 12 | Oct',futureDate='Tue, 15 | Oct';
const event='At 16:00 the stationmaster dropped a brass lantern while locking the window. "I should have fixed that latch," she said.';
const rs=[
 row(0,'North Station',originalDate,'16:00',event),
 row(1,'South Library',originalDate,'16:00','A clerk opened the ledger. UNRELATED_SCENE.'),
 row(2,'North Station',originalDate,'17:10','The evening carriage arrived. TOO_LATE.'),
 row(3,'Home',futureDate,'13:00','The traveler considered the photograph.'),
 row(4,'Home',originalDate,'15:50','The traveler rewound time.\n[TIMESKIP - Tue 15 Oct 13:00 → Sat 12 Oct 15:50]\nShe arrived.',[{op:'BRANCH',id:'rewound'},{op:'DAY',date:'2013-10-12'},{op:'CLOCK',time:'15:50'}]),
 row(5,'Market courtyard',originalDate,'16:00','The traveler stood in the courtyard.')
];
const measure=s=>Math.ceil(Buffer.byteLength(s)/3);
const baseline=(rows=rs,draft='Rin enters North Station.')=>temporalBaseline(rows,draft,measure,1600,sourceTimeline(rows),rows.length-1);
const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:1,temporalTravelEnabled:true,worldPulseEnabled:true,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
const compileScene=(rows,s=memory,draft='Rin enters North Station.')=>compile({rows,memory:s,preset:defaultPreset(),settings:{context:64000,output:1000},draft});
const get=p=>p.messages.find(m=>typeof m.content==='string'&&m.content.includes('[TEMPORAL BASELINE'));

test('independent old event is recalled in continuing rewind when player enters the original place',async()=>{
 const refs=rs.map(x=>x._memoryRef),read=async q=>rs.find(r=>r._memoryRef.id===q.id);
 let s=structuredClone(memory);
 s=await memoryAction(s,{type:'volume-draft',from:1,to:3},refs,read);
 s=await memoryAction(s,{type:'draft-edit',id:s.draft.id,text:'A brief earlier overview.'},refs,read);
 s=await memoryAction(s,{type:'volume-apply',id:s.draft.id},refs,read);
 const before=JSON.stringify({rs,s}),p=compileScene(rs,s);
 const b=get(p);assert.ok(b);assert.match(b.content,/source m1/);
 assert.ok(b.content.includes(event));assert.doesNotMatch(b.content,/UNRELATED_SCENE|TOO_LATE/);
 assert.match(b.content,/even if the player was absent in the original/);
 assert.match(b.content,/If an intervention changes a cause/);
 assert.match(b.content,/never force an old outcome/);
 assert.match(b.content,/No character learns anything merely because/);
 assert.equal(JSON.stringify({rs,s}),before);assert.equal(p.blocked,false);
 assert.ok(p.memory.budgetAllocation.mandatory<=24000);
 assert.ok(!get(compileScene(rs,{...s,temporalTravelEnabled:false})));
});
test('source is conditional on time and place, and already replayed material is not repeated',()=>{
 assert.equal(baseline(rs,'Rin studies the clouds.'),null);
 const altered=baseline(rs,'Rin enters North Station and catches the lantern before it falls.');
 assert.ok(altered.content.includes(event));assert.match(altered.content,/let its consequences diverge/);
 const samePlace=[...rs.slice(0,-1),row(6,'North Station',originalDate,'16:00','Rin looked at the window.')];
 assert.ok(baseline(samePlace,'Continue.').content.includes(event));
 const tooLate=[...rs.slice(0,-1),row(7,'North Station',originalDate,'16:35','Rin returned.')];
 assert.equal(baseline(tooLate,'Continue.'),null);
 const already=[...rs.slice(0,-1),row(8,'North Station',originalDate,'16:00',event)];
 assert.equal(baseline(already,'Continue.'),null);
 const ordinary=rs.slice(0,4);
 assert.equal(baseline(ordinary,'Rin enters North Station.'),null);
});
test('only original timeline, unique place-clock and explicit internal marked scene can supply baseline',()=>{
 const internal=row(9,'Other plaza',originalDate,'16:05','A crowd waited.\n[MEANWHILE - North Station · 16:00]\n'+event+'\n[MEANWHILE - END]\n[LOCATION CHANGE - Other plaza · 16:05]\nThe crowd moved.');
 const marked=[internal,...rs.slice(1)];
 assert.ok(baseline(marked).content.includes(event));
 assert.doesNotMatch(baseline(marked).content,/The crowd moved/);
 const conflict=[rs[0],row(10,'North Station',originalDate,'16:00','A different scene at the same place and clock.'),...rs.slice(1)];
 assert.equal(baseline(conflict),null);
 const otherOrigin=[rs[0],row(11,'North Station',originalDate,'16:00','A foreign line scene.',[{op:'BRANCH',id:'other'}]),row(12,'North Station',originalDate,'16:00','WRONG_TIMELINE.'),row(13,'Home',futureDate,'12:55','The original timeline resumed.',[{op:'BRANCH',id:'main'}]),...rs.slice(3)];
 const b=baseline(otherOrigin);assert.ok(b.content.includes(event));assert.doesNotMatch(b.content,/WRONG_TIMELINE/);
});
test('next matching original clock is only a conditional future comparison, not accelerated',()=>{
 const early=[...rs.slice(0,-1),row(14,'North Station',originalDate,'15:55','Rin waited by the window.')];
 const b=baseline(early,'Continue.');assert.ok(b.content.includes(event));assert.match(b.content,/later original clock; do not accelerate/);
});

test('explicit movement clock matches a later independent scene, including Russian morphology',()=>{
 const event='В 16:00 старый часовой механизм прозвенел, и мастер отложил кисточку.';
 const workshop=row(18,'Гончарная мастерская',originalDate,'16:00',event);
 const later=[workshop,...rs.slice(1,-1),row(19,'Двор',originalDate,'15:51','Мира стоит во дворе.')];
 const b=baseline(later,'В 16:00 Мира заходит в мастерскую.');
 assert.ok(b.content.includes(event));assert.match(b.content,/16:00/);
 assert.equal(baseline(later,'Мира думает, что в 16:00 планирует зайти в мастерскую.'),null);
});
