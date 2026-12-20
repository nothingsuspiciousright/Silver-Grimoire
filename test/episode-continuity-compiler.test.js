import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory} from '../lib/memory-core.js';

function school(){
 const rows=[],volumes=[],facts=[];
 function add(mes){
  const ref={id:'m'+(rows.length+1),hash:createHash('sha256').update(mes).digest('hex')};
  rows.push({name:'Narrator',is_user:false,mes,_memoryRef:ref});
  return ref;
 }
 function fact(id,text,extra={}){
  const source=add(text);
  facts.push({id,kind:'genesis',category:'event',scope:'current',message:rows.length,source,text,quote:text,hidden:false,knows:[],...extra});
 }
 function archive(id,text){
  const from=(volumes.at(-1)?.to??0)+1;
  volumes.push({id,title:'Chapter '+id,from,to:rows.length,source:rows.slice(from-1).map(r=>r._memoryRef),text,approvedAt:'fixture'});
 }
 const location={kind:'anima',category:'object',slot:'object:case:location'};
 fact('early','Ada Vale successfully practiced playing the violin with a shoulder rest.');
 fact('other','Max Vale practiced playing the violin with a shoulder rest.');
 fact('past','The wooden case was in the attic.',location);
 fact('secret','Ada privately feared the winter crossing.',{hidden:true,knows:['Ada Vale']});
 archive('one','A pupil attended the first lesson. [m1–m4]');
 add('Breakfast began.');add('Breakfast ended.');
 add('Ada Vale, Oren and Mira discussed the Thursday flying inspection, crosswind and broom selection.');
 add('The three walked together.');add('They opened the door.');
 add('They visited the Trophy Room.');
 fact('shield','The older brother Ivo Vale played as a Falcon Beater and earned a Bludger plaque.');
 add('They moved on.');add('Dinner began.');add('The day ended.');
 archive('two',[
  '# Narrative Chronicle','### Sunday, September 7, 1890',
  '* **E1 (Breakfast)**: Ada ate porridge. [m5–m6]',
  '* **E2 (Gallery)**: Ada, Oren and Mira discussed the Thursday flying inspection, crosswind and broom selection. [m7–m9]',
  '* **E3 (Trophy Room)**: Ada, Oren and Mira found Ivo Vale’s Falcon Beater shield and Bludger plaque. [m9–m12]',
  '* **E4 (Dinner)**: Ada drank tea. [m13–m14]'
 ].join('\n'));
 // Force the compiler to choose episodes under both budgets. A whole
 // archive fitting into the request would make this test meaningless.
 for(let n=0;n<18;n++){
  const notes=Array.from({length:50},(_,i)=>'During round '+n+' the attendant sorted letters for route '+i+' at the post office, visited the side building, registered the packages at the counter and returned at dusk.');
  for(const note of notes)add(note);
  archive('round'+n,notes.join('\n'));
 }
 fact('current','The wooden case is now in the music room.',location);
 fact('latest','Ada Vale performed a violin exercise using the shoulder rest at the summer recital.');
 archive('three','A pupil finished the afternoon class and left the instrument at school.');
 for(let i=0;i<14;i++)add('The morning was calm.');
 const memory={...emptyMemory(),mode:'chronicle',recent:14,worldPulseEnabled:false,volumes,facts,
  entities:[{id:'ada',en:'Ada Vale',ru:'Ада Вейл',aliases_en:['Ada'],aliases_ru:['Ада'],canonicalByUser:true}],
  stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3}};
 return {rows,memory};
}

test('under 10k and 30k memory caps a Russian cue reaches the bridge and its reviewed endpoint in the compiled request',()=>{
 const {rows,memory}=school(),original=structuredClone(memory);
 function request(draft,budget){
  const c=compile({rows,memory:{...memory,budget},preset:defaultPreset(),settings:{context:100000,output:8000},draft});
  assert.equal(c.blocked,false,c.warnings.join(', '));
  assert.ok(c.budget.memoryBudget.delivered<=budget);
  const wire=c.messages.map(m=>m.content).join('\n');
  assert.ok(wire.includes('BUDGETED HAND'));
  return {wire,paths:c.memory.evidence.relevanceSnapshot.constellations.foreground.paths};
 }
 for(const budget of [10000,30000]){
  const {wire,paths}=request('В четверг состоится проверка полётов. Напомнили о боковом ветре и выборе метлы.',budget);
  assert.ok(paths.some(p=>p.path.length===3&&p.path.at(-1)==='shield'));
  assert.match(wire,/flying inspection[\s\S]*Trophy Room[\s\S]*The older brother Ivo Vale/);
  assert.doesNotMatch(wire,/winter crossing/);
  const controls=request('Кладовщик взял метлу и пошёл убирать пыль.',budget);
  assert.doesNotMatch(controls.wire,/Trophy Room|Ivo Vale/);
  const lesson=request('Ада Вейл вернулась на второй урок скрипки после летнего концерта.',budget);
  assert.match(lesson.wire,/Ada Vale successfully practiced[\s\S]*Ada Vale performed a violin exercise/);
  assert.match(lesson.wire,/HIDDEN · KNOWS: Ada Vale[^\n]*winter crossing/);
  assert.doesNotMatch(lesson.wire,/Ada Vale (?:has )?mastered/);
  const state=request('Where is the wooden case now?',budget);
  assert.match(state.wire,/The wooden case is now in the music room/);
  assert.doesNotMatch(state.wire,/The wooden case was in the attic/);
 }
 assert.deepEqual(memory,original);
});

test('punctuation-only replies and their swipes recall the linked episode from the ongoing scene',()=>{
 const {rows,memory}=school();
 const turn=(id,mes,is_user)=>({name:is_user?'Player':'Narrator',mes,is_user,_memoryRef:{id,hash:createHash('sha256').update(mes).digest('hex')}});
 const scene='В четверг состоится проверка полётов. Напомнили о боковом ветре и выборе метлы.';
 const prior=rows.slice(0,-1).concat(turn('ending','<mobile_header location="Школа" date="1890-09-06" /><ru>'+scene+'</ru>',false));
 for(const budget of [10000,30000])for(const marker of ['.','...','…'])for(const swipe of [false,true]){
  const result=compile({rows:swipe?prior.concat(turn('reply',marker,true)):prior,memory:{...memory,budget},
   preset:defaultPreset(),settings:{context:100000,output:8000},draft:swipe?'':marker,generationType:swipe?'swipe':'normal'});
  assert.equal(result.blocked,false);
  assert.ok(result.budget.memoryBudget.delivered<=budget);
  assert.equal(result.messages.filter(m=>m.role==='user').at(-1).content,marker);
  const wire=result.messages.map(m=>m.content).join('\n');
  assert.ok(wire.includes(scene));
  assert.match(wire,/flying inspection[\s\S]*Trophy Room[\s\S]*The older brother Ivo Vale/);
  assert.doesNotMatch(wire,/winter crossing/);
 }
});
