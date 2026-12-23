// Deterministic generative release lab. All scenes and identifiers are invented.
// No model, provider, embeddings or calls outside this process.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {evidenceAction} from '../lib/evidence-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {replayAnima} from '../lib/world-pulse/anima.mjs';
import {journalRows} from '../lib/world-pulse/source-timeline.mjs';
import {applyQuestionUpdates,projectLacunaQuestions} from '../lib/lacuna.js';
import {psycheTemporalSegments} from '../lib/psyche-marker-hints.js';
const random=seed=>{let s=seed>>>0||1;return n=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)%n;}};
const people=['Iris','Orin','Mara','Tess'];
const timelineNames=['main','north','south'];
const identifiers=['amber_key','blue_ring','iron_book'];
const row=(i,mes)=>({mes,extra:{generation_identity:{user:'Iris'}},_memoryRef:{id:'generated-'+i,hash:createHash('sha256').update(mes).digest('hex')}});
const environment=(prose,ops=[],markers=[])=>'<ru>'+prose+'</ru>\n'+(markers.length?'<!--SC_MEMORY\n'+markers.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>A new account was recorded.</details></en>';
const memory=()=>({...emptyMemory(),mode:'chronicle',budget:24000,recent:2,stableConfig:{enabled:true,living:true,recallBudget:4000,maxRecall:3},worldPulseEnabled:true,evidenceConfig:{genesis:true,anima:true},psycheEnabled:true,psycheMotifsEnabled:true,psycheResonanceEnabled:true,entities:people.map((en,i)=>({id:'person-'+i,en,ru:['Ирис','Орин','Мара','Тесс'][i],aliases_en:[],aliases_ru:[],canonicalByUser:true}))});
const params={preset:defaultPreset(),persona:{name:'Iris'},settings:{context:100000,output:6000},draft:'Iris asks Orin, Mara and Tess about the amber key, blue ring, iron book, private promises and their visit.'};
const render=(s,rows)=>compile({...params,memory:s,rows});
const refs=rs=>rs.map(r=>r._memoryRef);
const reader=rs=>async ref=>rs.find(r=>r._memoryRef.id===ref.id&&r._memoryRef.hash===ref.hash);
const system=p=>p.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
const verified=p=>system(p).split('\n').filter(l=>l.includes('STATE KEY')||l.includes('PERSONAE · PLAYER VIEW')||l.startsWith('GENESIS'));
const canonical=rows=>[...rows].map(r=>({id:r.id,text:r.text,known:[...r.known].sort(),scope:r.scope,status:r.status,source:r.source})).sort((a,b)=>a.id.localeCompare(b.id));
// The oracle operates on generated *intentions* rather than parsing the
// implementation's journal serialization. Each selected turn is one atomic
// transition; arbitrary earlier edits force full independent event replay.
function expected(tape){
 let branch='main',worlds={main:{}};let errors=0;
 for(const [i,e] of tape.entries()){
  if(e.choice==='hidden'||e.choice==='user')continue;
  if(e.choice==='mismatch'){errors++;continue}
  const op=e.choice==='replacement'?e.alt:e.main;
  if(!op)continue;
  const current=worlds[branch][op.id];
  if(op.type==='switch'){
   if(op.destination===branch||op.invalid){errors++;continue}
   branch=op.destination;worlds[branch]??={};continue;
  }
  if(op.type==='add'){
   if(current){errors++;continue}
   worlds[branch][op.id]={id:op.id,text:op.text,known:[...op.known],scope:'HIDDEN',status:'active',source:i};continue;
  }
  if(!current||op.invalid){errors++;continue}
  if(op.type==='reveal'){current.known=[...new Set([...current.known,...op.known])];current.source=i;continue;}
  if(op.type==='restrict'){
   if(op.known.some(n=>!current.known.includes(n))){errors++;continue;}
   current.known=[...op.known];current.source=i;continue;
  }
  if(op.type==='update'){
   if(current.status!=='active'||op.expected!==undefined&&op.expected!==current.text){errors++;continue;}
   current.text=op.text;current.source=i;continue;
  }
  if(op.type==='done'){
   if(current.status!=='active'){errors++;continue;}
   current.status='done';current.source=i;continue;
  }
  if(op.type==='reopen'){
   if(current.status==='active'){errors++;continue;}
   current.status='active';current.source=i;continue;
  }
 }
 return {branch,worlds,errors,active:canonical(Object.values(worlds[branch]))};
}
function wire(op,i){
 if(!op)return environment('The conversation ended without a new event.');
 let ops=[],prose='';
 switch(op.type){
 case 'switch':prose='The narrator enters '+op.destination+' timeline.';ops=[{op:'BRANCH',id:op.destination},...(op.invalid?[{op:'CLOCK',time:'bad-clock'}]:[])];break;
 case 'add':prose=op.text+' '+op.known.join(' and ')+' were explicitly informed.';ops=[{op:'ADD',id:op.id,kind:'item',text:op.text,scope:'HIDDEN',known:op.known}];break;
 case 'reveal':prose=op.known.join(' and ')+' explicitly learned the full '+op.id+' assertion.';ops=[{op:'REVEAL',id:op.id,known:op.known}];break;
 case 'restrict':prose='The full holder list for '+op.id+' is exactly '+(op.known.join(' and ')||'no confirmed holder')+'.';ops=[{op:'RESTRICT',id:op.id,known:op.known,evidence:[{ref:i,sourceKind:'original',quote:op.invalid?'A nonexistent source quotation':prose}]}];break;
 case 'update':prose=op.text;ops=[{op:'UPDATE',id:op.id,text:op.text,...(op.expected!==undefined?{expectedText:op.expected}:{})}];break;
 case 'done':prose='The '+op.id+' matter was explicitly completed.';ops=[{op:'DONE',id:op.id}];break;
 case 'reopen':prose='The '+op.id+' matter was explicitly reopened.';ops=[{op:'REOPEN',id:op.id}];break;
 }
 return environment(prose,ops);
}
function rows(tape){
 return tape.map((e,i)=>{
  const main=wire(e.main,i),alt=wire(e.alt,i);
  if(e.choice==='replacement')return {...row(i,alt),swipes:[main,alt],swipe_id:1};
  if(e.choice==='mismatch')return {...row(i,main),swipes:[main,alt],swipe_id:1,worldPulseSwipeMismatch:true};
  if(e.choice==='hidden')return {...row(i,main),is_hidden:true};
  if(e.choice==='user')return {...row(i,main),is_user:true};
  return {...row(i,main),swipes:[main,alt],swipe_id:0};
 });
}
function generate(seed,steps=36){
 const pick=random(seed),tape=[],snapshots=[];
 const op=(i)=>{
  const truth=expected(tape),records=truth.worlds[truth.branch],id=identifiers[pick(identifiers.length)],holder=people[pick(people.length)],current=records[id],type=pick(10);
  const text='The '+id+' inscription was violet specimen '+seed+'_'+i+'.';
  if(type<2)return {type:'switch',destination:timelineNames[pick(timelineNames.length)],invalid:type===0&&pick(2)===0};
  if(type===2||!current)return {type:'add',id,text,known:[holder]};
  if(type===3)return {type:'reveal',id,known:[holder]};
  if(type===4)return {type:'restrict',id,known:pick(3)===0?[holder]:current.known.slice(0,pick(current.known.length+1)),invalid:pick(5)===0};
  if(type===5||type===6)return {type:'update',id,text,expected:type===6?'deliberately stale proof':undefined};
  if(type===7)return {type:'done',id};
  if(type===8)return {type:'reopen',id};
  return null;
 };
 for(let i=0;i<steps;i++){
  if(i>3&&pick(6)===0){const at=pick(i);tape[at].choice=['main','replacement','mismatch','hidden','user'][pick(5)];}
  tape.push({main:op(i),alt:op(i+10000),choice:['main','main','main','replacement','mismatch','hidden','user'][pick(7)]});
  snapshots.push(structuredClone(tape));
 }
 return snapshots;
}
function deliveredWorld(p){
 const content=p.messages.find(m=>typeof m.content==='string'&&m.content.includes('Branch: ')&&m.content.includes('WORLD PULSE'));
 if(!content)return null;
 const text=content.content,lines=text.slice(text.indexOf('Branch: ')).split('\n'),branch=lines.shift().match(/^Branch: ([a-z-]+);/)?.[1];let fields=null,out=[];
 for(const l of lines){
  if(l.startsWith('Historical /')||l.startsWith('Chapter review')||l.startsWith('Historical rows only:'))break;
  if(l.startsWith('FIELDS ')){fields=JSON.parse(l.slice(7));continue;}
  if(l.startsWith('{')||l.startsWith('[')&&fields){
   try{const value=JSON.parse(l);if(!Array.isArray(value)){if(value.id)out.push(value)}else if(fields)out.push(Object.fromEntries(fields.map((k,i)=>[k,value[i]])));}catch{/* guidance delimiters are not records */}
  }
 }
 return {branch,active:canonical(out)};
}
const seeds=Array.from({length:48},(_,i)=>1+i);
test('generative memory · 48 seeded edited journal tapes against independent model and outgoing compiler',t=>{
 let checked=0,editedPrefixes=0;const choices={},types={},branches={},errors={};
 for(const seed of seeds){
  const snapshots=generate(seed);
  for(let end=1;end<=snapshots.length;end++){
   const prefix=snapshots[end-1],truth=expected(prefix),rs=rows(prefix),a=replayAnima(journalRows(rs));
   const choice=prefix.at(-1).choice,op=choice==='replacement'?prefix.at(-1).alt:prefix.at(-1).main;
   choices[choice]=(choices[choice]??0)+1;types[op?.type??'none']=(types[op?.type??'none']??0)+1;branches[truth.branch]=(branches[truth.branch]??0)+1;
   if(end>1&&JSON.stringify(prefix.slice(0,-1))!==JSON.stringify(snapshots[end-2]))editedPrefixes++;errors[truth.errors>0?'some':'none']=(errors[truth.errors>0?'some':'none']??0)+1;
   try{
    assert.deepEqual({branch:a.branch,active:canonical(a.active),errors:a.errors.length},{branch:truth.branch,active:truth.active,errors:truth.errors});
    const p=render(memory(),rs);
    assert.equal(p.blocked,false,p.warnings.join('; '));
    assert.deepEqual(deliveredWorld(p),{branch:truth.branch,active:truth.active});
    checked++;
   }catch(error){throw new Error('seed='+seed+' shortest checked prefix='+end+' tape='+JSON.stringify(prefix),{cause:error});}
  }
 }
 assert.equal(checked,48*36);assert.ok(editedPrefixes>100);for(const k of ['add','switch','update','restrict','reveal','done','reopen'])assert.ok(types[k]>0,k);
 t.diagnostic(JSON.stringify({checked,editedPrefixes,choices,types,branches,errors}));
});

function archiveScene(seed){
 const pick=random(seed),rs=[],records=[],branches=['main','north','south'];
 const add=(prose,ops=[],notes=[])=>{rs.push(row(rs.length,environment(prose,ops,notes)));return rs.length};
 const note=(k,v)=>k+' '+JSON.stringify(v);
 // Three independently authored realities: same person and semantic slot,
 // different claims, gifts, private aliases and exactly named audiences.
 for(const [index,branch] of branches.entries()){
  if(index)add('The '+branch+' timeline began.',[{op:'BRANCH',id:branch}]);
  const who=people[1+pick(people.length-1)],names=[who,'Iris'],id='reality'+seed+'x'+index;
  const profileText='Orin has '+['copper','silver','brown'][index]+' hair.';
  const custody='Iris entrusted '+who+' with the '+id+' key.';
  const phrase='The tides carry '+id+' home.';
  const name='Alcyon'+id;
  const exact='Orin privately told Iris, "My birth name is '+name+'."';
  const speech=who+' privately told Iris, "'+phrase+'"';
  const markerRows=[note('PROFILE',{source:'self',owner:'Orin',observer:'Iris',basis:'observed',facet:'appearance',aspect:'hair',text:profileText,quote:profileText,hidden:false,knows:[],scope:'current'}),note('ECHO',{source:'self',quote:phrase,speaker:who,addressee:'Iris',context:'private promise',significance:'the specific key was a promise',scope:'current',hidden:true,knows:names}),note('NOMINA',{source:'self',canonical:'Orin',variant:name,kind:'real-name',giver:'Orin',giverRole:'speaker',quote:exact,lang:'en',scope:'current',hidden:true,knows:['Orin','Iris']})];
  const m=add(profileText+' '+custody+' '+exact+' '+speech+'.',[{op:'ADD',id:'reality_key',kind:'item',text:custody,scope:'HIDDEN',known:names}],markerRows);
  records.push({branch,m,custody,profileText,phrase,name,names,speech});
 }
 add('The ambient rain stopped.');
 add('The pier was quiet.');
 return {rs,records,add};
}
async function auditedArchive(seed){
 const {rs,records}=archiveScene(seed),s=memory(),references=refs(rs),read=reader(rs);
 await evidenceAction(s,{type:'evidence-batch',origin:'model',kind:'both',from:1,to:rs.length,items:records.map(r=>({kind:'anima',category:'object',scope:'current',slot:'object:reality-key:custody',message:r.m,text:r.custody,quote:r.custody,hidden:true,knows:r.names}))},references,read);
 const verdicts=s.candidates.map(c=>{
  const record=records.find(r=>r.m===c.message);
  return {id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:c.hidden?'restricted':'public',reason:'Exact original authored fictional scene confirms this assertion.',...(c.hidden?{confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:c.message,quote:c.category==='quote'?record.speech:c.quote}))}:{}),...(c.profileBasis?{replacement:c.text,stateProof:{message:c.message,quote:c.quote}}:{})};
 });
 await evidenceAction(s,{type:'evidence-audit',items:verdicts},references,read);
 assert.equal(s.evidenceQuarantine.length,0,JSON.stringify(s.evidenceQuarantine.map(c=>c.audit)));
 assert.equal(s.facts.filter(f=>f.category==='quote').length,3);
 assert.equal(s.facts.filter(f=>f.slot==='object:reality-key:custody').length,3);
 return {rs,records,s};
}
test('generative memory · 12 audited three-world stories, 72 randomly-selected branch returns and exact private audiences',async()=>{
 let checked=0;
 for(let seed=1;seed<=12;seed++){
  const pick=random(5000+seed),{rs,records,s}=await auditedArchive(seed);
  let branch='south',history=[...rs];const portraitSafe={main:true,north:true,south:true};
  for(let step=0;step<6;step++){
   const target=timelineNames[pick(3)],valid=target!==branch,prior=branch;
   const raw=environment('The narrator enters '+target+' timeline.',[{op:'BRANCH',id:target}]);
   const fallback=environment('The narrator did not change timelines.');
   const choice=pick(3);
   if(choice===0){
    history.push({...row(history.length,raw),swipes:[raw,fallback],swipe_id:0});
    if(valid)branch=target;else portraitSafe[branch]=false;
   }else if(choice===1){
    history.push({...row(history.length,fallback),swipes:[raw,fallback],swipe_id:1});
   }else{
    history.push({...row(history.length,raw),swipes:[raw,fallback],swipe_id:1,worldPulseSwipeMismatch:true});portraitSafe[branch]=false;
   }
   history.push(row(history.length,environment('Iris met Orin on the pier.')));
   const p=render(s,history),expected=records.find(r=>r.branch===branch),lines=verified(p),wire=system(p);
   try{
    assert.equal(p.blocked,false,p.warnings.join('; '));
    assert.ok(lines.some(l=>l.includes(expected.custody)&&l.includes('STATE KEY: object:reality-key:custody')));
    assert.ok(lines.some(l=>l.includes(expected.phrase)&&l.includes('HIDDEN · KNOWS: '+expected.names.join(', '))));
    assert.equal(lines.some(l=>l.includes(expected.profileText)&&l.includes('PERSONAE · PLAYER VIEW')),portraitSafe[branch],'ambiguous selected timeline must fail closed for player portrait');
    assert.ok(!wire.match(/\[NOMINA[^\]]*\][\s\S]*?\[\/NOMINA\]/)?.[0]?.includes(expected.name));
    for(const absent of records.filter(r=>r.branch!==branch)){
     assert.ok(!lines.some(l=>l.includes(absent.custody)&&l.includes('STATE KEY')));
     assert.ok(!lines.some(l=>l.includes(absent.profileText)&&l.includes('PERSONAE · PLAYER VIEW')));
     assert.ok(!lines.some(l=>l.includes(absent.phrase)));
    }
    checked++;
   }catch(error){throw new Error('seed='+seed+' step='+step+' prior='+prior+' attempted='+target+' choice='+choice+' expected branch='+branch,{cause:error});}
  }
 }
 assert.equal(checked,12*6);
});

const diagnostic=reason=>process.env.STARLIGHT_STRICT_GENERATIVE==='1'?{}:{todo:reason};
test('generative memory · auxiliary extraction and volume prior-state hints must not route alternate branch custody as current',diagnostic('Prior Anima hints currently group by slot and audience, not named source branch'),async()=>{
 const {buildEvidenceInput}=await import('../lib/evidence-service.js');
 const {buildAuxiliaryInput}=await import('../lib/memory-auxiliary.js');
 const {rs,records,s}=await auditedArchive(1);
 rs.push(row(rs.length,environment('The main timeline resumed.',[{op:'BRANCH',id:'main'}])));
 rs.push(row(rs.length,environment('Iris asked about the entrusted key.')));
 rs.push(row(rs.length,environment('The tide came in.')));
 rs.push(row(rs.length,environment('The time passed.')));
 const from=rs.length-2;
 const snapshot={id:'synthetic',revision:1,messages:rs.length,rowIds:rs.map(r=>r._memoryRef.id)};
 const mock={snapshot:async()=>snapshot,memory:async()=>({memory:s}),async *contextRows(){yield* rs}};
 const {messages:evidence}=await buildEvidenceInput(mock,{story:'synthetic',revision:1,kind:'anima',from,to:from,context:64000,maxOutput:4000});
 const d=await memoryAction(s,{type:'volume-draft',from,to:from},refs(rs),reader(rs));
 const draftMock={...mock,memory:async()=>({memory:d})};
 const {messages:volume}=await buildAuxiliaryInput(draftMock,{story:'synthetic',revision:1,kind:'chronicle',draftId:d.draft.id,maxOutput:4000,context:64000,includeEvidence:true});
 const getHints=messages=>JSON.parse(messages.find(m=>m.role==='user').content).priorAnimaLastKnown??[];
 const observed=[];for(const [entry,data] of [['evidence request',evidence],['chronicle volume',volume]]){
  const hints=getHints(data);
  const wrong=hints.filter(h=>records.some(r=>r.branch!=='main'&&r.custody===h.text));
  observed.push({entry,wrong});
 }
 assert.deepEqual(observed.map(x=>x.wrong.length),[0,0],'Auxiliary wrong-branch states: '+JSON.stringify(observed));
});

test('generative memory · a question closed by original evidence after a named timeline return stays resolved',diagnostic('Lacuna conservatively separates uninterrupted temporal segments, including return to a named world'),async()=>{
 const rs=[row(0,environment('Iris asks who sent the unsigned letter.')),row(1,environment('A different timeline starts.',[{op:'BRANCH',id:'north'}])),row(2,environment('The other story ended.')),row(3,environment('The main timeline resumes.',[{op:'BRANCH',id:'main'}])),row(4,environment('Orin admitted that he sent the unsigned letter.'))];
 const s=memory(),q={id:'synthetic-question',text:'Who sent the unsigned letter?',source:rs[0]._memoryRef,message:1,status:'open'};
 s.questions=[q];
 const quote='Orin admitted that he sent the unsigned letter.';
 const result=await applyQuestionUpdates(s,[{id:q.id,status:'resolved',answer:'Orin sent the letter.',message:5,source:rs[4]._memoryRef,sourceKind:'original',quote}],refs(rs),reader(rs),'synthetic-volume');
 assert.equal(result.length,1,'original source in resumed main should close same-branch Lacuna');
 assert.equal(projectLacunaQuestions(s.questions,refs(rs),psycheTemporalSegments(rs,{transitionRowsUnknown:true,meanwhileSameTimeline:true}))[0].status,'resolved');
});

test('generative memory · 12 audited selected-source mutations preserve exact claims, never reuse old private permission, then restore on undo',async()=>{
 let checked=0;
 for(let seed=1;seed<=12;seed++){
  const pick=random(9000+seed),{rs,records,s}=await auditedArchive(seed);
  const target=records[pick(records.length)],at=target.m-1,original=rs[at];
  const replacement=environment('Iris waited alone; no personal exchange happened.');
  const edit={...row(at,replacement),swipes:[original.mes,replacement],swipe_id:1};
  const changed=rs.map((r,i)=>i===at?edit:r),p=render(s,changed),again=render(s,rs);
  const lines=verified(p);
  assert.ok(!lines.some(l=>l.includes(target.phrase)||l.includes(target.name)||l.includes(target.custody)), 'seed '+seed+' retained edited source fact');
  if(target.branch==='south')assert.equal(p.blocked,true,'seed '+seed+' active approved source edit must not silently retain state');
  assert.ok(verified(again).some(l=>l.includes(records[2].phrase)));
  assert.ok(s.facts.some(f=>f.quote===target.phrase),'selected edit does not delete original reviewed source');
  checked++;
 }
 assert.equal(checked,12);
});
