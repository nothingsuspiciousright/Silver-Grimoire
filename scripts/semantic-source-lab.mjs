// Reproducible, synthetic bilingual source-view comparison. No provider calls.
// Run with the existing local E5 server on loopback; no downloads performed.
import {pathToFileURL} from 'node:url';
import {buildDenseIndex,prepareDense,prepareDenseMapping,localE5} from '../lib/semantic-resonance.js';
import {buildAstralFocus} from '../lib/astral-focus.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';
import {createContinuum} from '../lib/astral-continuum.js';
export async function runSourceLab({embed=localE5}={}){
const targets=[
 ['bell','At the second chime of the bronze tower bell, Evan quietly crossed the courtyard: the night watch had just changed.','Evan uses the tower bell to identify the guard rotation.', 'Как Эван понял, что смена караула уже прошла?'],
 ['debt','The innkeeper Mara marked a blue circle on the ledger, telling Ivo that the room would be paid for once spring arrived.','Mara allowed Ivo to defer the lodging payment until spring.', 'Какую отсрочку хозяин гостиницы дал путнику?'],
 ['route','Lina unfolded the creased railway timetable and traced the abandoned branch behind the old mill. She told Sam that would be the safer way into town.','Lina shared an alternative approach to town with Sam.', 'Which way did Lina suggest avoiding the busy road?'],
 ['identity','During their private exchange, Dr. Rhee told Sol that her childhood name was Jihye, but asked him never to use it around the crew.','Sol learned Dr. Rhee’s confidential former name Jihye.', 'Как на самом деле звали доктора в детстве?'],
 ['motif','Ada placed a paper swallow on the windowsill, remembering the folded bird her brother made when she was unable to leave the hospital.','A paper swallow reminds Ada of her brother’s support during illness.', 'Почему фигурка птицы так много значила для Ады?'],
 ['lost','The blue ceramic key lay in shards at the bottom of the cistern; Orin knew the door could no longer be opened with it.','Orin’s ceramic key was destroyed and no longer functional.', 'What happened to the object Orin needed to unlock the door?'],
 ['letter','Jonas received a letter on his doorstep saying that the committee had postponed the hearing until the next moon. He put it in his desk.','The committee delayed Jonas’s hearing.', 'Когда теперь должно состояться разбирательство по делу Йонаса?'],
 ['opinion','In her journal, Mei called Viktor arrogant after their dispute. Elsewhere, Nora thanked him for his quiet patience with her.', 'Mei considers Viktor arrogant, whereas Nora considers him patient.', 'Как отличаются личные впечатления Мэй и Норы о Викторе?']
];
const d=Array.from({length:200},(_,i)=>{const subjects=['Evan','Mara','Lina','Sol','Ada','Orin','Jonas','Nora'],places=['station','tower','library','market','inn','mill','courtyard','hospital'],verbs=['checked the timetable','paid for a meal','heard the bell','wrote a letter','met a guard','read a note','opened a drawer','called a doctor'];return [i+'',subjects[i%8]+' '+verbs[(i*3)%8]+' at the '+places[(i*5)%8]+' on day '+(i+1)+'.',null,null]});
const all=[...targets,...d],rows=all.map(([id,quote])=>({mes:quote,_memoryRef:{id,hash:'hash:'+id}}));rows.push({mes:'The station platform was crowded, and the train conductor announced a delay while the travelers tried to find their tickets.'});
const base={...emptyMemory(),mode:'chronicle',recent:1,budget:4500,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:700,maxRecall:3},facts:all.map(([id,quote,text],i)=>({id:'fact:'+id,kind:'genesis',category:'event',scope:'current',text:text??quote,quote,source:rows[i]._memoryRef,message:i+1,hidden:id==='identity',knows:id==='identity'?['Dr. Rhee','Sol']:[]}))};
 const index=await buildDenseIndex(base,rows,{embed,includeSources:true});
 const results=[];
 for(const [id,quote,text,q] of targets)for(const [arm,prep] of [['fact',prepareDense],['source',prepareDenseMapping]]){
 const focus=buildAstralFocus(rows,q,base),session=createContinuum({index,preparePrimary:(q,i)=>prep(q,i,{embed}),prepareBackground:(q,i)=>prepareDense(q,i,{embed})});
 const dense=await session.prepare(focus.query,{...focus.denseCues,...focus.continuum});
 const c=compile({rows,memory:base,preset:defaultPreset(),draft:q,settings:{context:100000,output:15000},linguistic:{dense}});
 const wire=c.messages.map(m=>m.content).join('\n');const r={id,arm,hit:dense.hits.some(h=>h.id==='fact:'+id),delivered:wire.includes(text),correctAudience:id!=='identity'||!wire.includes(text)||wire.split('\n').some(l=>l.includes(text)&&l.includes('HIDDEN')&&l.includes('Sol')),budget:c.budget.memoryBudget.delivered,blocked:c.blocked};
 results.push(r);
 }
 return results;

}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const results=await runSourceLab();
 console.log(JSON.stringify({cases:results,summary:Object.fromEntries(['fact','source'].map(arm=>[arm,{delivered:results.filter(r=>r.arm===arm&&r.delivered).length,total:results.filter(r=>r.arm===arm).length}]))},null,2));
 if(results.some(r=>r.blocked||!r.correctAudience||r.budget>4500))process.exitCode=1;
}
