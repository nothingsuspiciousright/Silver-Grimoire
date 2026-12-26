import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {profileSlot} from '../lib/npc-profiles.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {journalDenseDocuments} from '../lib/world-pulse/journal-resonance.mjs';
const h=s=>createHash('sha256').update(s).digest('hex');
const add=(id,kind,text,known,extra={})=>({op:'ADD',id,kind,text,known,scope:'HIDDEN',...extra});
const row=(i,mes,is_user=false,player='Iris Vale')=>({mes,is_user,_memoryRef:{id:'r'+i,hash:h(mes)},extra:{generation_identity:{user:player}}});
const story=(prose,ops=[],recap=prose,loc='Archive Hall')=>'<mobile_header location="'+loc+'" time="12:00" date="2010-03-27" /><ru>'+prose+'</ru>\n'+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+recap+'</details></en>';
const fillers=['Dorian Lake','Evan Field','Faye Marsh','Galen Wood','Hana Snow','Ivy West','Jona Finch','Kira Bell','Lio Moss','Mina Glass'];
const rows=[],facts=[];
const put=(prose,ops=[],recap=prose,loc='Archive Hall',player='Iris Vale')=>{let n=rows.length, r=row(n,story(prose,ops,recap,loc),false,player);rows.push(r);return r};
const verified=(id,r,text,known=[],extra={})=>facts.push({id,kind:'genesis',category:'secret',scope:'current',source:r._memoryRef,message:rows.length,text,quote:text,hidden:true,knows:known,...extra});
const a='Iris Vale knows that the cobalt wax seal marks the observatory ledger.';
const b='Bela Stone knows that the amber wax seal marks the monastery ledger.';
const c='Ciro Lane knows the password to the concealed drawer beneath the portrait.';
put(a,[add('iris_cobalt','knowledge',a,['Iris Vale'])]);
put(b,[add('bela_amber','knowledge',b,['Bela Stone'])]);
put(c,[add('ciro_password','knowledge',c,['Ciro Lane'])]);
const d='Ronan Frost behaves gently toward Iris Vale.';
let r=put(d);verified('r_iris',r,d,[],{kind:'anima',category:'condition',hidden:false,slot:profileSlot('Ronan Frost','Iris Vale','temperament','manners'),profileBasis:'observed',profileOwner:'Ronan Frost'});
const e='Ronan Frost behaves harshly toward Jules Reed.';
r=put(e,[],e,'Station','Jules Reed');verified('r_jules',r,e,[],{kind:'anima',category:'condition',hidden:false,slot:profileSlot('Ronan Frost','Jules Reed','temperament','manners'),profileBasis:'observed',profileOwner:'Ronan Frost'});
const duty='Iris Vale must return the borrowed silver observatory key to Bela Stone.';
put(duty,[add('return_silver_key','task',duty,['Iris Vale','Bela Stone'],{slot:'obligation:iris:return-key',due:{date:'2010-03-30',time:'18:00'}})]);
const injury='Ciro Lane has a bandaged wrist and is receiving routine treatment.';
put(injury,[add('ciro_wrist','health',injury,['Ciro Lane'],{lifetime:'persistent'})]);
const severe='Bela Stone requires urgent attention due to a critical illness.';
put(severe,[add('bela_urgent','health',severe,['Bela Stone'],{lifetime:'persistent'})]);
const rule='Ronan Frost has a 100 yard restraining order; only Iris Vale knows the court terms.';
put(rule,[add('court_terms','knowledge',rule,['Iris Vale'])]);
const obs='Bela Stone saw Ronan Frost beside the station entrance.';
const mixed='Bela Stone saw Ronan Frost within the 100 yard restraining order zone.';
put(obs,[add('mixed_observation','knowledge',mixed,['Bela Stone'])]);
const parallel='Iris Vale quietly watered plants.\n[MEANWHILE - Ciro Lane workshop]\nCiro Lane hid the ivory compass in a locked cabinet.\n[MEANWHILE - END]\nIris Vale made tea.';
put(parallel,[add('ciro_compass','knowledge','Ciro Lane hid the ivory compass in a locked cabinet.',['Ciro Lane'])],'Iris Vale made tea while Ciro Lane hid the ivory compass in a locked cabinet.');
const pending='Jules Reed intends to revisit the old riddle when an opportunity arises.';
put(pending,[add('jules_thread','thread',pending,['Jules Reed'])]);
const noCue='Ronan Frost recorded the rare mandolin string design in his sealed music notebook.';
put(noCue,[add('ronan_music','knowledge',noCue,['Ronan Frost'])]);
for(let i=0;i<550;i++){
 rows.push(row(rows.length,'A different chapter unfolded.',true));
 const p=fillers[i%fillers.length], item=['tin vase','paper lantern','brass cog','gray book','cedar chest','slate tablet','china teacup'][i%7],detail='Clue '+i+' for '+p+' concerns the '+item+' in the village. The witness independently recorded the inventory markings on a note without sharing with other participants.';
 put(detail,[add('filler_'+i,'knowledge',detail,[p])],detail,'Other village');
}
const vol=[];
for(let i=0;i+80<=rows.length-16;i+=80){const part=rows.slice(i,i+80);vol.push({id:'v'+i,title:'Volume '+i,from:i+1,to:i+80,approvedAt:'reviewed',source:part.map(r=>r._memoryRef),text:'# Narrative Chronicle\nA sequence of scenes [m'+(i+1)+'–m'+(i+80)+'].'});}
const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:2,worldPulseEnabled:true,stableConfig:{enabled:true,living:true},evidenceConfig:{genesis:true,anima:true},volumes:vol,facts};
const snap=JSON.stringify({rows,memory});
function decode(s){let fields=[],a=[],refs={};
for(const l of s.split('\n')){
 if(l.startsWith('Historical /')||l.startsWith('WORLD PULSE:'))break;
 const marker='AUDIENCE REFS (exact [scope, known holders] for each individual active row whose FIELDS includes audienceRef; lookup only that reference, never combine groups or grant knowledge): ';
 if(l.startsWith(marker))refs=JSON.parse(l.slice(marker.length));
 else if(l.startsWith('FIELDS '))fields=JSON.parse(l.slice(7));
 else if(l.startsWith('{"id"'))a.push(JSON.parse(l));
 else if(l.startsWith('["')&&fields.length){const r=Object.fromEntries(JSON.parse(l).map((v,i)=>[fields[i],v]));if(r.audienceRef){[r.scope,r.known]=refs[r.audienceRef];delete r.audienceRef}a.push(r)}
}
return Object.fromEntries(a.map(r=>[r.id,r]));}

const request=(player,scene,linguistic=null)=>{
 const rs=[...rows,row(rows.length,story(scene,[],scene,'New scene'),false,player)];
 const x=compile({rows:rs,memory,preset:defaultPreset(),persona:{name:player},settings:{context:120000,output:3000,recapOnly:true,recapDepth:4},draft:'.',linguistic});
 assert.equal(x.blocked,false,x.warnings.join('\n'));assert(x.budget.memoryBudget.delivered<=24000);
 const body=x.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n'),wp=x.messages.find(m=>m.content?.includes?.('[SOLA ANIMA | CURRENT WORLD STATE]'))?.content??'',decoded=decode(wp);
 assert.deepEqual(decoded.return_silver_key?.known,['Iris Vale','Bela Stone']);
 assert.deepEqual(decoded.bela_urgent?.known,['Bela Stone']);
 assert.deepEqual(decoded.mixed_observation?.known,[]);
 assert.equal(decoded.mixed_observation?.scope,'HIDDEN');
 assert.equal(JSON.stringify({rows,memory}),snap);
 return {x,body,wp,decoded};
}
test('multi-person scenes, observed topics, role switch and separate audiences in actual compiler',()=>{
 const p=request('Iris Vale','Iris Vale, Bela Stone, Ciro Lane, and Ronan Frost gather at the observatory. Iris eyes the cobalt seal and asks about the ledger. Bela glances at an amber wax seal from the monastery.');
 assert.deepEqual(p.decoded.iris_cobalt?.known,['Iris Vale']);
 assert.deepEqual(p.decoded.bela_amber?.known,['Bela Stone']);
 assert.deepEqual(p.decoded.ciro_wrist?.known,['Ciro Lane']);
 assert(!p.decoded.ronan_music,'a wax seal is not a sealed music notebook');
 assert(!p.decoded.ciro_password,'the name of a participant is not the password topic');
 assert.match(p.body,/PERSONAE · PLAYER VIEW: iris vale[^\n]+gently toward Iris Vale/i);
 assert.doesNotMatch(p.body,/PERSONAE · PLAYER VIEW: jules reed/i);
 const q=request('Jules Reed','Jules Reed, Iris Vale, and Ronan Frost discuss their relationships in the garden. Ronan approaches Jules.');
 assert.match(q.body,/PERSONAE · PLAYER VIEW: jules reed[^\n]+harshly toward Jules Reed/i);
 assert.doesNotMatch(q.body,/PERSONAE · PLAYER VIEW: iris vale/i);
 for(const k of ['iris_cobalt','bela_amber','ciro_password','ronan_music','ciro_compass','ciro_wrist','jules_thread'])assert(!q.decoded[k],k);
 const garden=request('Iris Vale','Iris Vale and Bela Stone enjoy a completely ordinary garden picnic. The clouds pass and the wind blows.');
 for(const k of ['iris_cobalt','bela_amber','ciro_password','ronan_music','ciro_compass','ciro_wrist','jules_thread'])assert(!garden.decoded[k],k);
 const rejoin=request('Iris Vale','Ciro Lane returns to Iris Vale from his workshop. His wrist is still wrapped. They discuss the ivory compass and locked cabinet.');
 assert.deepEqual(rejoin.decoded.ciro_compass?.known,['Ciro Lane']);
 assert.deepEqual(rejoin.decoded.ciro_wrist?.known,['Ciro Lane']);
 const legal=request('Iris Vale','Iris Vale and Bela Stone wait outside the railway station. Bela notices Ronan Frost near the entrance to the platform and looks at the 100 yard restraining order form Iris alone holds.');
 assert.deepEqual(legal.decoded.court_terms?.known,['Iris Vale']);
 assert.deepEqual(legal.decoded.mixed_observation?.known,[]);
});
test('source-bound dense foreground can restore an offscreen past observation without transferring knowledge',()=>{
 const player='Iris Vale',scene='Iris Vale and Bela Stone pause to examine a navigation device and wonder where such a relic could be concealed.';
 const rs=[...rows,row(rows.length,story(scene,[],scene,'New scene'),false,player)];
 const focus=buildAstralFocus(rs,'.',memory),target=journalDenseDocuments(rs).find(x=>x.text.includes('hid the ivory compass'));
 const hit={id:target.id,digest:target.digest,foreground:true,score:8,contrast:.03,similarity:.91,rank:1};
 const miss=request(player,scene);
 assert(!miss.decoded.ciro_compass);
 const recalled=request(player,scene,{journalDense:{query:focus.query,hits:[hit]}});
 assert.deepEqual(recalled.decoded.ciro_compass?.known,['Ciro Lane']);
 assert.equal(recalled.decoded.ciro_compass?.scope,'HIDDEN');
 assert(recalled.wp.indexOf('"ciro_compass"')>recalled.wp.indexOf('Background continuity'));
 const stale=request(player,scene,{journalDense:{query:focus.query,hits:[{...hit,digest:'stale'}]}});
 assert(!stale.decoded.ciro_compass);
 const flat=request(player,scene,{journalDense:{query:focus.query,hits:[{...hit,contrast:.001}]}});
 assert(!flat.decoded.ciro_compass);
});

test('a crowded low-contrast ranking can recover one independently matched topic, never a stale or name-only hit',()=>{
 const player='Iris Vale',scene='Ирис вошла в обсерваторию и осмотрелась.';
 const rs=[...rows,row(rows.length,story(scene,[],scene,'New scene'),false,player)];
 const focus=buildAstralFocus(rs,'.',memory),docs=journalDenseDocuments(rs),target=docs.find(x=>x.text.includes('cobalt wax seal'));
 const distractors=docs.filter(d=>d!==target).slice(0,41).map((d,i)=>({id:d.id,digest:d.digest,similarity:.86-i*.0005}));
 const ranked=[...distractors,{id:target.id,digest:target.digest,similarity:.831}];
 const linguistic={anchors:[{word:'обсерваторию',variants:[{term:'observatory',weight:.75}]}],journalDense:{query:focus.query,foregroundRanked:true,hits:[],ranked}};
 const recalled=request(player,scene,linguistic);
 assert.deepEqual(recalled.decoded.iris_cobalt?.known,['Iris Vale']);assert.equal(recalled.x.memory.worldPulse.coldHand.topicRescued,1);
 for(const k of ['bela_amber','ciro_password','ronan_music'])assert(!recalled.decoded[k],k);
 const stale=request(player,scene,{...linguistic,journalDense:{...linguistic.journalDense,ranked:[...distractors,{...ranked.at(-1),digest:'stale'}]}});
 assert(!stale.decoded.iris_cobalt);assert.equal(stale.x.memory.worldPulse.coldHand.topicRescued,0);
 const unrelated='Ирис и Бела выбрали яблоки на рынке.';
 const otherRows=[...rows,row(rows.length,story(unrelated,[],unrelated,'New scene'),false,player)];
 const otherFocus=buildAstralFocus(otherRows,'.',memory);
 const miss=request(player,unrelated,{...linguistic,journalDense:{...linguistic.journalDense,query:otherFocus.query}});
 assert(!miss.decoded.iris_cobalt);assert.equal(miss.x.memory.worldPulse.coldHand.topicRescued,0);
 const bg=request(player,scene,{...linguistic,journalDense:{...linguistic.journalDense,foregroundRanked:false}});
 assert(!bg.decoded.iris_cobalt);
});
