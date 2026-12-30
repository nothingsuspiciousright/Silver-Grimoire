import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {projectWorldPulse,archiveObligationCompanion} from '../lib/world-pulse/adapter.mjs';
import {emptyMemory} from '../lib/memory-core.js';
const envelope=(prose,delta=[])=>'<ru>'+prose+'</ru>\n'+(delta.length?'<!--SC_WORLD_DELTA '+JSON.stringify(delta)+'-->\n':'')+'<en><details closed><summary>recap</summary>'+prose+'</details></en>';
function fixture(){
 const rows=[],add=(text,ops=[])=>{const mes=envelope(text,ops),r={mes,_memoryRef:{id:'r'+rows.length,hash:createHash('sha256').update(mes).digest('hex')}};rows.push(r);return rows.length};
 const memory={...emptyMemory(),mode:'chronicle',budget:24000,recent:4,stableConfig:{living:true}};
 const view=()=>projectWorldPulse(rows,memory,{measure:s=>Math.ceil(s.length/3)+6,projectionBudget:24000,coveredSources:new Set(rows.map(r=>r._memoryRef.id)),query:'Ada quietly waits.',sceneText:'Ada quietly waits.'});
 return {rows,add,memory,view};
}
const card=(n,text)=>({archiveCard:true,archiveFragment:true,sourceRanges:[[n,n]],f:{kind:'archive',text:text+' [m'+n+'].'},line:'Earlier historical scene m'+n});
test('same journal ID reopened and completed twice cannot attach the second result to the first request',()=>{
 const {rows,add,view}=fixture(),id='bea_amber_compass_instructions_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions.',[{op:'ADD',id,kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the original handwritten amber compass instructions.',[{op:'DONE',id,outcome:'Ada gave Bea the original handwritten amber compass instructions.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const second=add('Bea asked Ada for a replacement copy of the amber compass instructions.',[{op:'REOPEN',id,text:'Bea asked Ada for a replacement copy of the amber compass instructions.'}]);
 add('Ada sent Bea the replacement printed amber compass instructions.',[{op:'DONE',id,outcome:'Ada sent Bea the replacement printed amber compass instructions.'}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 assert.equal(replayAnima(rows).errors.length,0);
 const before=JSON.stringify(rows),catalog=view().lifecycleCatalog;
 const old=archiveObligationCompanion(card(first,'Bea asked Ada for the amber compass instructions'),catalog);
 const fresh=archiveObligationCompanion(card(second,'Bea asked Ada for a replacement copy of the amber compass instructions'),catalog);
 assert.match(old.line,/original handwritten/);
 assert.doesNotMatch(old.line,/replacement printed/);
 assert.match(fresh.line,/replacement printed/);
 assert.doesNotMatch(fresh.line,/original handwritten/);
 assert.equal(JSON.stringify(rows),before);
});

test('a reopened active duty does not erase its older closed occurrence or manufacture a new outcome',()=>{
 const {rows,add,view}=fixture(),id='bea_amber_compass_instructions_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions.',[{op:'ADD',id,kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada handed Bea a handwritten copy.',[{op:'DONE',id,outcome:'Ada handed Bea a handwritten copy.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const second=add('Bea asked Ada for another amber compass instructions copy.',[{op:'REOPEN',id,text:'Bea asked Ada for another amber compass instructions copy.'}]);
 const p=view(),old=archiveObligationCompanion(card(first,'Bea asked Ada for the amber compass instructions'),p.lifecycleCatalog),newCard=card(second,'Bea asked Ada for another amber compass instructions copy');
 assert.match(old.line,/handwritten copy/);
 assert.equal(archiveObligationCompanion(newCard,p.lifecycleCatalog),newCard);
 assert.equal(replayAnima(rows).active.find(r=>r.id===id).status,'active');
});

test('a distinct still-open request wins exact origin over a nearby independent completed request',()=>{
 const {add,view}=fixture();
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions.',[{op:'ADD',id:'bea_amber_compass_instructions_request',kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 const second=add('Bea asked Ada for another set of amber compass instructions.',[{op:'ADD',id:'bea_amber_compass_instructions_task',kind:'task',text:'Bea asked Ada for another set of amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the alternative printed instructions.',[{op:'DONE',id:'bea_amber_compass_instructions_task',outcome:'Ada gave Bea the alternative printed instructions.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const catalog=view().lifecycleCatalog,old=card(first,'Bea asked Ada for the amber compass instructions'),newCard=card(second,'Bea asked Ada for another set of amber compass instructions');
 assert.equal(archiveObligationCompanion(old,catalog),old);
 assert.match(archiveObligationCompanion(newCard,catalog).line,/alternative printed instructions/);
});

test('old and new occurrence retain their own holder sets after a separate restriction',()=>{
 const {add,view}=fixture(),id='bea_amber_compass_instructions_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions.',[{op:'ADD',id,kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the first handwritten set.',[{op:'DONE',id,outcome:'Ada gave Bea the first handwritten set.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const second=add('Bea asked Ada for new amber compass instructions.',[{op:'REOPEN',id,text:'Bea asked Ada for new amber compass instructions.'}]);
 const proof='Ada kept the replacement instructions confidential.';
 add(proof,[{op:'RESTRICT',id,scope:'HIDDEN',known:['Ada'],evidence:[{ref:second,quote:proof,sourceKind:'original'}]}]);
 add('Ada prepared the confidential replacement instructions.',[{op:'DONE',id,outcome:'Ada prepared the confidential replacement instructions.'}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 const catalog=view().lifecycleCatalog;
 const old=archiveObligationCompanion(card(first,'Bea asked Ada for the amber compass instructions'),catalog);
 const fresh=archiveObligationCompanion(card(second,'Bea asked Ada for new amber compass instructions'),catalog);
 assert.match(old.line,/"known":\["Ada","Bea"\]/);
 assert.match(fresh.line,/"known":\["Ada"\]/);
 assert.doesNotMatch(fresh.line,/"known":\["Ada","Bea"\]/);
});

test('a same-ID later closure must not pin itself beside a reviewed first occurrence',()=>{
 const {rows,add,memory,view}=fixture(),id='bea_amber_compass_instructions_request',slot='obligation:ada:bea-amber-compass-instructions';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const request='Bea asked Ada for the amber compass instructions.';
 const first=add(request,[{op:'ADD',id,kind:'task',text:request,slot,scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the first handwritten set.',[{op:'DONE',id,outcome:'Ada gave Bea the first handwritten set.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const secondRequest='Bea asked Ada for replacement amber compass instructions.';
 const second=add(secondRequest,[{op:'REOPEN',id,text:secondRequest}]);
 add('Ada sent the second printed set.',[{op:'DONE',id,outcome:'Ada sent the second printed set.'}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 const f=(n,t)=>({id:'o'+n,kind:'anima',category:'obligation',scope:'current',slot,source:rows[n-1]._memoryRef,message:n,quote:t,text:t,hidden:true,knows:['Ada'],historyOnly:true,lifecycle:'unknown',uncertainty:'Later state not established'});
 memory.facts=[f(first,request)];
 assert.equal(view().diagnostics.lifecycleRecall.retained,0);
 memory.facts=[f(second,secondRequest)];
 assert.equal(view().diagnostics.lifecycleRecall.retained,1);
});

test('uncovered older occurrence is not resurrected, even when a later closure exists',()=>{
 const {rows,add,memory}=fixture(),id='bea_amber_compass_instructions_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions.',[{op:'ADD',id,kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the first handwritten set.',[{op:'DONE',id,outcome:'Ada gave Bea the first handwritten set.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 add('Bea asked Ada for replacement amber compass instructions.',[{op:'REOPEN',id,text:'Bea asked Ada for replacement amber compass instructions.'}]);
 add('Ada sent the second printed set.',[{op:'DONE',id,outcome:'Ada sent the second printed set.'}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 const p=projectWorldPulse(rows,memory,{coveredSources:new Set(rows.filter((_,i)=>i!==first-1).map(r=>r._memoryRef.id))});
 const old=card(first,'Bea asked Ada for the amber compass instructions');
 assert.equal(archiveObligationCompanion(old,p.lifecycleCatalog),old);
});

test('a source-verified original excerpt can anchor an outcome without inserting citations into its verbatim prose',()=>{
 const id='bea_amber_compass_instructions_request',closure={id,created:7,source:18,occurrenceStart:7,occurrenceClosedAt:18,status:'done',scope:'HIDDEN',known:['Ada'],result:'Ada handed over the instructions.'};
 const c={archiveCard:true,archiveFragment:true,originalExcerpt:true,originalMessage:8,sourceRanges:[[8,8]],f:{kind:'archive',text:'Bea asked Ada for the amber compass instructions.'},line:'Exact original.'};
 assert.match(archiveObligationCompanion(c,[closure]).line,/handed over the instructions/);
 const other={...c,originalMessage:9,sourceRanges:[[9,9]]};
 assert.equal(archiveObligationCompanion(other,[closure]),other);
 const broad={...c,sourceRanges:[[5,12]]};
 assert.equal(archiveObligationCompanion(broad,[closure]),broad);
});

test('three separate completed repetitions with one ID recall only their own source-bound outcomes',()=>{
 const {add,view}=fixture(),id='bea_amber_compass_instructions_request';
 const requests=[];
 for(let i=0;i<3;i++){
  add('Day '+(i+1),[{op:'DAY',date:'2012-10-0'+(i+5)}]);
  const text='Bea asked Ada for the amber compass instructions.';
  requests.push(add(text,[i?{op:'REOPEN',id,text}:{op:'ADD',id,kind:'task',text,scope:'HIDDEN',known:['Ada','Bea']}]));
  add('Ada gave Bea copy number '+(i+1)+'.',[{op:'DONE',id,outcome:'Ada gave Bea copy number '+(i+1)+'.'}]);
 }
 add('Next day.',[{op:'DAY',date:'2012-10-08'}]);
 const catalog=view().lifecycleCatalog;
 for(let i=0;i<3;i++){
  const r=archiveObligationCompanion(card(requests[i],'Bea asked Ada for the amber compass instructions'),catalog);
  assert.match(r.line,new RegExp('copy number '+(i+1)));
  for(let j=0;j<3;j++)if(j!==i)assert.doesNotMatch(r.line,new RegExp('copy number '+(j+1)));
 }
});

test('duplicate source identity at reopen fails closed instead of using original creation for latest result',()=>{
 const {rows,add,view}=fixture(),id='bea_amber_compass_instructions_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions.',[{op:'ADD',id,kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the first handwritten set.',[{op:'DONE',id,outcome:'Ada gave Bea the first handwritten set.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const second=add('Bea asked Ada for replacement amber compass instructions.',[{op:'REOPEN',id,text:'Bea asked Ada for replacement amber compass instructions.'}]);
 add('Ada sent the second printed set.',[{op:'DONE',id,outcome:'Ada sent the second printed set.'}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 rows[second-1]._memoryRef.id=rows[0]._memoryRef.id;
 const p=view(),old=card(first,'Bea asked Ada for the amber compass instructions');
 assert.doesNotMatch(archiveObligationCompanion(old,p.lifecycleCatalog).line,/second printed/);
});

test('prior branch occurrences cannot be recalled as results in an unrelated current branch',()=>{
 const {add,view}=fixture(),id='bea_amber_compass_instructions_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions.',[{op:'ADD',id,kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the first handwritten set.',[{op:'DONE',id,outcome:'Ada gave Bea the first handwritten set.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 add('Bea asked Ada for replacement amber compass instructions.',[{op:'REOPEN',id,text:'Bea asked Ada for replacement amber compass instructions.'}]);
 add('Ada sent the second printed set.',[{op:'DONE',id,outcome:'Ada sent the second printed set.'}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 add('Alternate story.',[{op:'BRANCH',id:'other'}]);
 const old=card(first,'Bea asked Ada for the amber compass instructions');
 assert.equal(archiveObligationCompanion(old,view().lifecycleCatalog),old);
});

test('unified compiler carries occurrence-bound outcomes in archive cards for send and swipe under 24k',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const {rows,add,memory}=fixture(),id='bea_amber_compass_instructions_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const first=add('Bea asked Ada for the amber compass instructions so she could navigate the northern hills.',[{op:'ADD',id,kind:'task',text:'Bea asked Ada for the amber compass instructions.',scope:'HIDDEN',known:['Ada','Bea']}]);
 add('Ada gave Bea the original handwritten amber compass instructions.',[{op:'DONE',id,outcome:'Ada gave Bea the original handwritten amber compass instructions.'}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const second=add('Bea asked Ada for a replacement copy of the amber compass instructions after losing her papers.',[{op:'REOPEN',id,text:'Bea asked Ada for a replacement copy of the amber compass instructions.'}]);
 add('Ada sent Bea the replacement printed amber compass instructions.',[{op:'DONE',id,outcome:'Ada sent Bea the replacement printed amber compass instructions.'}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 const archived=rows.length;
 for(let i=0;i<8;i++)add('A quiet afternoon passed.');
 // Saved real user cue is the same user turn after the assistant response is
 // removed by the swipe entry point. Here use a trailing user cue plus draft.
 const cue='Bea asks Ada about the original amber compass instructions for navigation through the northern hills.';
 const user={mes:cue,is_user:true,_memoryRef:{id:'cue',hash:createHash('sha256').update(cue).digest('hex')}};rows.push(user);
 memory.worldPulseEnabled=true;memory.sharedAllocatorEnabled=true;
 memory.entities=[{id:'ada',en:'Ada',ru:'Ада'},{id:'bea',en:'Bea',ru:'Беа'}];
 memory.volumes=[{id:'v',title:'Compass',from:1,to:archived,approvedAt:'reviewed',source:rows.slice(0,archived).map(r=>r._memoryRef),text:'# Narrative Chronicle\n- Bea asked Ada for the amber compass instructions so she could navigate the northern hills [m'+first+'].\n- Bea asked Ada for a replacement copy of the amber compass instructions after losing her papers [m'+second+'].'}];
 for(const generationType of ['send','swipe']){
  const p=compile({memory,rows,preset:defaultPreset(),settings:{context:100000,output:15000},draft:generationType==='send'?cue:'',generationType,persona:{name:'Ada'},sharedMemoryAllocator:true});
  assert.equal(p.blocked,false);
  assert.ok(p.budget.memoryBudget.delivered<=24000);
  const wire=p.trace.map((t,i)=>t.source.startsWith('memory:')?p.messages[i]?.content??'':'').join('\n');
  const companions=[...wire.matchAll(/\[LATER JOURNAL OUTCOME[^\]]*\]\n([\s\S]*?)\n\[\/LATER JOURNAL OUTCOME\]/g)].flatMap(m=>m[1].split('\n').map(t=>JSON.parse(t)));
  assert.ok(companions.some(r=>r.requestMessage===first&&r.outcome?.includes('original handwritten')),generationType+' did not deliver old result');
  assert.ok(companions.every(r=>r.requestMessage!==first||!r.outcome?.includes('replacement printed')));
  assert.ok(companions.every(r=>r.requestMessage!==second||!r.outcome?.includes('original handwritten')));
 }
});

test('citation-looking original prose cannot override an independent excerpt source coordinate',()=>{
 const closure={id:'bea_amber_compass_instructions_request',created:15,source:18,occurrenceStart:15,occurrenceClosedAt:18,status:'done',scope:'HIDDEN',known:['Ada'],result:'Ada handed over the second instructions.'};
 const c={archiveCard:true,archiveFragment:true,independentOriginal:true,originalExcerpt:true,originalMessage:8,sourceRanges:[[8,8]],f:{kind:'archive',text:'Bea asked Ada for the amber compass instructions [m16].'},line:'Exact original.'};
 assert.equal(archiveObligationCompanion(c,[closure]),c);
});

test('shared journal cannot deliver an earlier historical request without its exact same-occurrence outcome',()=>{
 const {rows,add,memory}=fixture(),id='ada_relabels_pressed_leaves';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const request='Ada promised Bea to label the pressed leaves.';
 add(request,[{op:'ADD',id,kind:'task',text:request,scope:'HIDDEN',known:['Ada','Bea']}]);
 const progress='Ada began labeling the pressed leaves by the lamp.';
 add(progress,[{op:'UPDATE',id,text:progress}]);
 const done='Ada handed the completed labels to Bea.';
 add(done,[{op:'DONE',id,text:done}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const second='Bea requested a new set of labels for different flowers.';
 const secondMsg=add(second,[{op:'REOPEN',id,text:second}]);
 const proof='Ada alone knew the later replacement request.';
 add(proof,[{op:'RESTRICT',id,scope:'HIDDEN',known:['Ada'],evidence:[{ref:secondMsg,quote:proof,sourceKind:'original'}]}]);
 const progress2='Ada prepared the new labels for different flowers.';
 add(progress2,[{op:'UPDATE',id,text:progress2}]);
 const done2='Ada delivered the second set of labels.';
 add(done2,[{op:'DONE',id,text:done2}]);
 add('Wednesday.',[{op:'DAY',date:'2012-10-09'}]);
 const before=JSON.stringify(rows),query='Ada pressed leaves and labels; Bea asked about flowers.';
 const p=projectWorldPulse(rows,memory,{measure:s=>Math.ceil(s.length/3)+6,projectionBudget:24000,coveredSources:new Set(rows.map(r=>r._memoryRef.id)),query,primary:query,sceneText:query,sharedAllocator:true});
 const offer=p.sharedOffer;assert(offer);const old=offer.items.find(c=>c.text===request),newer=offer.items.find(c=>c.text===second);assert(old&&newer,JSON.stringify(offer.items));
 assert.equal(old.requires.length,1);assert.equal(newer.requires.length,1);assert.notEqual(old.requires[0],newer.requires[0]);
 const required=new Set(offer.required);assert.throws(()=>offer.render(new Set([...required,old.id])),/lacks current version/);
 const first=offer.render(new Set([...required,old.id,...old.requires]));assert(first.includes(done));assert(!first.includes(done2));assert(first.includes(request));
 const latest=offer.render(new Set([...required,newer.id,...newer.requires]));assert(latest.includes(done2));assert(!latest.includes(done));assert(latest.includes(second));
 const firstOutcome=first.split('\n').find(l=>l.includes(done));const secondOutcome=latest.split('\n').find(l=>l.includes(done2));
 assert(firstOutcome.includes('["Ada","Bea"]'));assert(secondOutcome.includes('["Ada"]')&&!secondOutcome.includes('["Ada","Bea"]'));assert.equal(JSON.stringify(rows),before);
});

test('literal Russian independent archive request carries only its source-bound journal outcome',()=>{
 const {rows,add,view}=fixture(),id='ada_amber_compass_request';
 add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
 const request='Ада попросила Беа передать янтарный компас.';
 const n=add(request+'\n\nНа столе лежали свежие письма.',[{op:'ADD',id,kind:'task',text:'Ada asked Bea to pass the amber compass.',scope:'HIDDEN',known:['Ada','Bea']}]);
 const result='Bea handed Ada the amber compass.';
 add(result,[{op:'DONE',id,outcome:result}]);
 add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
 const catalog=view().lifecycleCatalog;
 const c={archiveCard:true,archiveFragment:true,independentOriginal:true,originalExcerpt:true,originalMessage:n,originalSource:rows[n-1]._memoryRef,sourceRanges:[[n,n]],f:{kind:'archive',text:request},line:'Exact original.'};
 assert.match(archiveObligationCompanion(c,catalog).line,/Bea handed Ada the amber compass/);
 assert.match(archiveObligationCompanion(c,catalog).line,/"known":\["Ada","Bea"\]/);
 const wrong={...c,originalSource:{...c.originalSource,hash:'changed'}};
 assert.equal(archiveObligationCompanion(wrong,catalog),wrong);
 const unrelated={...c,f:{...c.f,text:'На столе лежали свежие письма.'}};
 assert.equal(archiveObligationCompanion(unrelated,catalog),unrelated);
});

test('literal multilingual companions decline ambiguous same-source requests and speculative prose',()=>{
 for(const ambiguous of [true,false]){
  const {rows,add,view}=fixture(),id='ada_amber_compass_request';
  add('Monday.',[{op:'DAY',date:'2012-10-07'}]);
  const request=ambiguous?'Ада попросила Беа передать янтарный компас.':'Ада не попросила Беа передать янтарный компас.';
  const op={op:'ADD',id,kind:'task',text:'Ada asked Bea to pass the amber compass.',scope:'HIDDEN',known:['Ada','Bea']};
  const n=add(request,ambiguous?[op,{...op,id:'ada_silver_map_request',text:'Ada asked Bea for a map.'}]:[op]);
  add('Bea handed Ada the amber compass.',[{op:'DONE',id,outcome:'Bea handed Ada the amber compass.'}]);
  add('Tuesday.',[{op:'DAY',date:'2012-10-08'}]);
  const c={archiveCard:true,archiveFragment:true,independentOriginal:true,originalExcerpt:true,originalMessage:n,originalSource:rows[n-1]._memoryRef,sourceRanges:[[n,n]],f:{kind:'archive',text:request},line:'Exact original.'};
  assert.equal(archiveObligationCompanion(c,view().lifecycleCatalog),c);
 }
});
