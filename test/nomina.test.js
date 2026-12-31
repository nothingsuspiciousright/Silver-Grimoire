import test from 'node:test';
import assert from 'node:assert/strict';
import {nominaHints,nominaProof,importNomina,nominaProjection} from '../lib/nomina.js';
import {emptyMemory,memoryAction} from '../lib/memory-core.js';
import {auditFingerprint} from '../lib/astral-auditor.js';
import {splitCombined,EVIDENCE_START,EVIDENCE_END} from '../lib/chronicle-evidence.js';
const row={mes:'<ru>Оминис⠀Мракс остановился.</ru><en>Ominis⠀Gaunt stopped.</en>'};
const ref={id:'one',hash:'a'};
const pair={message:1,en:'Ominis Gaunt',ru:'Оминис Мракс',quote:'Ominis⠀Gaunt',ruQuote:'Оминис⠀Мракс'};
test('Nomina hints and proof preserve exact original and recap names',()=>{
 assert.deepEqual(nominaHints(row),{en:['Ominis⠀Gaunt'],ru:['Оминис⠀Мракс']});
 assert.deepEqual(nominaProof(row,pair),{ruQuote:pair.ruQuote});
 assert.equal(nominaProof(row,{...pair,ru:'Оминус Мракс'}),null);
 assert.equal(nominaProof(row,{...pair,ruQuote:'Оминис Мракс'}),null);
});
test('Nomina appendix is optional and separate from facts',()=>{
 const v=splitCombined('Volume\n'+EVIDENCE_START+'\n'+JSON.stringify({items:[],questions:[],names:[pair]})+'\n'+EVIDENCE_END);
 assert.deepEqual(v.evidence.names,[pair]);assert.equal(v.text,'Volume');
});
test('Nomina bundled proposal is audited with exact source and never inserted as a fact',async()=>{
 const rows=[ref,{id:'recent',hash:'b'}],read=async r=>r.id==='one'?row:{mes:'Latest'};
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},rows,read);
 s=await memoryAction(s,{type:'volume-generated-apply',id:s.draft.id,text:'History [m1]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:[pair]}},rows,read);
 assert.equal(s.candidates.length,1);
 const c=s.candidates[0];assert.equal(c.kind,'entity');assert(c.nominaProof);
 s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Public same name',privacy:'public'}]},rows,read);
 assert.equal(s.facts.length,0);assert.equal(s.entities.length,1);assert.equal(s.entities[0].ru,'Оминис Мракс');
 assert.match(nominaProjection(s.entities),/Оминис Мракс/);
});
test('author dictionary can correct spelling without API, and conflicts are atomic',()=>{
 const s=emptyMemory();importNomina(s,'Ominis Gaunt — Оминис Мракс\nGarreth Weasley — Гарет Уизли');
 importNomina(s,'Garreth Weasley — Гаррет Уизли');assert.equal(s.entities.length,2);assert.equal(s.entities[1].ru,'Гаррет Уизли');
 const before=structuredClone(s.entities);assert.throws(()=>importNomina(s,'Other Person — Оминис Мракс'));assert.deepEqual(s.entities,before);
});

test('Nomina backfill uses an archived source only, preserves exact hints, and rejects a changed source',async()=>{
 const {buildNominaBackfillInput}=await import('../lib/evidence-service.js');
 const second={id:'recent',hash:'b'};
 const memory={...emptyMemory(),mode:'chronicle',recent:1,volumes:[{id:'old',from:1,to:1,source:[ref],text:'Do not rewrite this volume'}]};
 const n={snapshot:async()=>({id:'s',revision:1,messages:2,rowIds:['one','recent']}),memory:async()=>({memory}),async *contextRows(){yield {...row,_memoryRef:ref};yield {mes:'Recent',_memoryRef:second}}};
 const body={story:'s',revision:1,nominaVolume:'old',from:1,to:1,context:20000,maxOutput:1000};
 const p=await buildNominaBackfillInput(n,body);
 assert.equal(p.kind,'nomina');assert.equal(p.volumeId,'old');assert.equal(p.noHints,false);
 assert.deepEqual(JSON.parse(p.messages[1].content).records[0].nameHints,{en:['Ominis Gaunt'],ru:['Оминис Мракс']});
 assert(!p.messages[1].content.includes('\u2800'));
 assert.equal(memory.volumes[0].text,'Do not rewrite this volume');
 await assert.rejects(buildNominaBackfillInput(n,{...body,to:2}));
 await assert.rejects(buildNominaBackfillInput({...n,async *contextRows(){yield {...row,_memoryRef:{...ref,hash:'changed'}};yield {mes:'Recent',_memoryRef:second}}},body),/source changed/);
 const empty=await buildNominaBackfillInput({...n,async *contextRows(){yield {mes:'<ru>Тихо.</ru><en>Silence.</en>',_memoryRef:ref};yield {mes:'Recent',_memoryRef:second}}},body);
 assert.equal(empty.noHints,true);
});

test('single names are separately auditable and exact name proofs reject partial words and mixed full names',()=>{
 const single={mes:'<ru>Вошёл Оминис и сел.</ru><en>Then Ominis sat down.</en>'};
 const p={en:'Ominis',ru:'Оминис',quote:'Ominis',ruQuote:'Оминис'};
 assert(nominaHints(single).en.includes('Ominis'));assert(nominaHints(single).ru.includes('Оминис'));
 assert.deepEqual(nominaProof(single,p),{ruQuote:'Оминис'});
 assert.equal(nominaProof({mes:'<ru>Оминиса позвали.</ru><en>Ominis arrived.</en>'},p),null);
 assert.equal(nominaProof(row,{...pair,en:'Ominis',quote:'Ominis'}),null);
 assert.equal(nominaProof({mes:'<ru>ОминисМракс встал.</ru><en>Ominis sat.</en>'},p),null);
});
test('single name overlap with a full registered name remains ambiguous, not an automatic identity merge',async()=>{
 const {nameConflict}=await import('../lib/nomina.js');
 assert(nameConflict({en:'Ominis Gaunt',ru:'Оминис Мракс'},{en:'Ominis',ru:'Оминис'}));
 assert(!nameConflict({en:'Ominis Gaunt',ru:'Оминис Мракс'},{en:'Ominis Other',ru:'Оминис Другой'}));
});
test('Nomina search recognizes inflected registered names across languages without storing aliases',async()=>{
 const {nominaSearchNames,matchedSearchNames}=await import('../lib/nomina-search.js');
 const {recallRank}=await import('../lib/stable-memory.js');
 const {astralQuery}=await import('../lib/astral-index.js');
 const es=[{id:'o',en:'Ominis Gaunt',ru:'Оминис Мракс'}],snapshot=structuredClone(es);
 for(const q of ['Оминис','Оминиса','Оминисом','Ominis']){
  assert.deepEqual([...matchedSearchNames(q,nominaSearchNames(es))],['o']);
  assert(recallRank(q,[{id:'v',title:'',text:'Ominis Gaunt sent a letter.'}],es)[0].entities.includes('o'));
  assert(astralQuery(q,null,es).has('w:ominis'));
 }
 const ambiguous=[...es,{id:'other',en:'Ominis Other',ru:'Оминис Другой'}];
 assert.equal(matchedSearchNames('Оминисом',nominaSearchNames(ambiguous)).size,0);
 assert.deepEqual([...matchedSearchNames('Ominis Gaunt',nominaSearchNames(ambiguous))],['o']);
 assert.deepEqual(es,snapshot);
});

test('Nomina Autopilot plans only unprocessed exact source ranges and resumes saved prefixes',async()=>{
 const {planNominaBackfill}=await import('../lib/evidence-core.js');
 const {createHash}=await import('node:crypto');
 const refs=Array.from({length:230},(_,i)=>({id:'r'+i,hash:'h'+i}));
 const signature=(a,b)=>createHash('sha256').update(JSON.stringify(refs.slice(a-1,b).map(r=>[r.id,r.hash]))).digest('hex');
 const v={id:'old',from:1,to:210,source:refs.slice(0,210)};
 const s={...emptyMemory(),mode:'chronicle',recent:14,volumes:[v]};
 assert.deepEqual(planNominaBackfill(s,refs).ranges,[{volume:'old',from:1,to:200}]);
 s.evidenceChecks=[{kind:'nomina',volumeId:'old',from:1,to:40,signature:signature(1,40)},{kind:'both',volumeId:'old',from:41,to:50,signature:signature(41,50)}];
 assert.deepEqual(planNominaBackfill(s,refs).ranges,[{volume:'old',from:41,to:210}]);
 s.evidenceChecks.push({kind:'nomina',volumeId:'old',from:41,to:210,signature:signature(41,210)});
 assert.deepEqual(planNominaBackfill(s,refs).ranges,[]);
 const changed=[...refs];changed[5]={...refs[5],hash:'changed'};
 assert.deepEqual(planNominaBackfill(s,changed),{ranges:[],unavailable:['old']});
 s.evidenceChecks[0].signature='invalid';
 assert.deepEqual(planNominaBackfill(s,refs).ranges,[{volume:'old',from:1,to:40}]);
 assert.deepEqual(planNominaBackfill({...s,memoryPaused:true},refs).ranges,[]);
});

test('explicit Nomina correction of a sourced name survives an earlier fork without importing scene aliases',async()=>{
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 const s={...emptyMemory(),mode:'chronicle',entities:[{id:'name',en:'Ominis Gaunt',ru:'Оминис Гонт',aliases_en:['Future alias'],aliases_ru:[],source:ref,quote:'Ominis Gaunt',nominaProof:{ruQuote:'Оминис Гонт'},volumeId:'later',origin:'model'}]};
 importNomina(s,'Ominis Gaunt — Оминис Мракс');
 assert.equal(s.entities[0].id,'name');assert.equal(s.entities[0].source,undefined);assert.equal(s.entities[0].volumeId,undefined);assert.deepEqual(s.entities[0].aliases_en,[]);
 const branch=inheritStableMemory(s,[{id:'earlier',hash:'b'}]);
 assert.equal(branch.entities.length,1);assert.equal(branch.entities[0].ru,'Оминис Мракс');
 assert.doesNotMatch(nominaProjection(branch.entities),/Future alias/);
 assert.equal(branch.entities[0].sourcedAliases,undefined);
 assert.deepEqual(s.entities[0].sourcedAliases.aliases_en,['Future alias']);
 const {projectMemory}=await import('../lib/memory-core.js');
 const activeRow={mes:'Ominis Gaunt publicly uses the alias Future alias.',_memoryRef:ref};
 const earlier={mes:'Before the introduction.',_memoryRef:{id:'earlier',hash:'b'}};
 const tail={mes:'Latest scene.',_memoryRef:{id:'tail',hash:'c'}};
 const compiled=(memory,rows)=>projectMemory({...memory,evidenceConfig:{genesis:true,anima:true}},rows,'','Ominis Gaunt').blocks.map(b=>b.content).join('\n');
 assert.match(compiled(s,[earlier,activeRow,tail]),/Future alias/);
 assert.doesNotMatch(compiled(s,[earlier,{...activeRow,_memoryRef:{...ref,hash:'changed'}},tail]),/Future alias/);
 assert.doesNotMatch(compiled(branch,[earlier,tail]),/Future alias/);
 assert.match(compiled(branch,[earlier,tail]),/Оминис Мракс/);
});

test('explicit author-reviewed variants remain available after correction and an earlier fork',async()=>{
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 let s={...emptyMemory(),mode:'chronicle',entities:[{id:'name',en:'Ominis Gaunt',ru:'Оминис Гонт',aliases_en:['Scene alias'],aliases_ru:[],source:ref,quote:'Ominis Gaunt'}]};
 s=await memoryAction(s,{type:'evidence-entity-aliases',id:'name',reviewed:true,aliases_en:['Omi'],aliases_ru:['Оми']},[ref],async()=>row);
 assert.equal(s.entities[0].aliasesByUser,true);
 importNomina(s,'Ominis Gaunt — Оминис Мракс');
 const branch=inheritStableMemory(s,[{id:'earlier',hash:'b'}]);
 assert.match(nominaProjection(branch.entities),/Omi/);assert.match(nominaProjection(branch.entities),/Оми/);
 assert.doesNotMatch(nominaProjection(branch.entities),/Scene alias/);
});

test('Nomina avoids paid backfill for wholly registered exact pairs, never for ambiguous or novel hints',async()=>{
 const {onlyRegisteredNominaHints}=await import('../lib/nomina.js');
 const hints=nominaHints(row),entities=[{en:pair.en,ru:pair.ru}];
 assert.equal(onlyRegisteredNominaHints(hints,entities),true);
 assert.equal(onlyRegisteredNominaHints({...hints,en:[...hints.en,'New Person']},entities),false);
 assert.equal(onlyRegisteredNominaHints(hints,[...entities,{en:pair.en,ru:'Другой Человек'}]),false);
 assert.equal(onlyRegisteredNominaHints(hints,[]),false);
});

test('normalized model name pairs restore both original language citations before audit',async()=>{
 const rows=[ref,{id:'recent',hash:'b'}],read=async r=>r.id==='one'?row:{mes:'Latest'};
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'volume-draft',from:1,to:1},rows,read);
 s=await memoryAction(s,{type:'volume-generated-apply',id:s.draft.id,text:'History [m1]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:[{...pair,quote:'Ominis Gaunt',ruQuote:'Оминис Мракс'}]}},rows,read);
 assert.equal(s.candidates.length,1);
 assert.equal(s.candidates[0].quote,pair.quote);
 assert.equal(s.candidates[0].nominaProof.ruQuote,pair.ruQuote);
});

test('manual quarantine confirmation checks the Russian original and the English Nomina proof separately',async()=>{
 const rows=[ref,{id:'recent',hash:'b'}],read=async r=>r.id==='one'?row:{mes:'Latest'};
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 const apply=async action=>s=await memoryAction(s,action,rows,read);
 await apply({type:'volume-draft',from:1,to:1});
 await apply({type:'volume-generated-apply',id:s.draft.id,text:'History [m1]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:[pair]}});
 const c=s.candidates[0];
 await apply({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Review spelling'}]});
 await apply({type:'evidence-quarantine-review',items:[{id:c.id,decision:'approve'}]});
 assert.deepEqual(s.evidenceReport.results,[{id:c.id,status:'approve'}]);
 assert.equal(s.facts.length,0);assert.equal(s.evidenceQuarantine.length,0);
 assert.equal(s.entities[0].ru,pair.ru);assert.equal(s.entities[0].en,pair.en);
});

test('Nomina source-bound aliases follow the selected named timeline and restore on return',async()=>{
 const {projectMemory}=await import('../lib/memory-core.js');
 const {addNominaVariants,publicVariantProof}=await import('../lib/nomina.js');
 const envelope=(text,ops)=>'<ru>'+text+'</ru>\n'+(ops?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details><summary>recap</summary>Story continues.</details></en>';
 const make=(id,text,ops)=>({mes:envelope(text,ops),_memoryRef:{id,hash:id}});
 const first=make('first','Анна Мэй публично сказала всем: «Зовите меня Верба».');
 const north=make('north','The north timeline began.',[{op:'BRANCH',id:'north'}]);
 const alias=make('alias','Анна Мэй публично сказала всем: «Зовите меня Сова».');
 const third=make('return','The main timeline resumed.',[{op:'BRANCH',id:'main'}]);
 const fourth=make('north-again','Return north.',[{op:'BRANCH',id:'north'}]);
 const user={is_user:true,mes:'What name is appropriate?',_memoryRef:{id:'last',hash:'last'}};
 const e={id:'a',en:'Anna May',ru:'Анна Мэй',aliases_en:[],aliases_ru:['Сова'],source:alias._memoryRef};
 const proof=publicVariantProof(first,e,{lang:'ru',name:'Верба',quote:'Анна Мэй публично сказала всем: «Зовите меня Верба».'});
 assert(proof);addNominaVariants(e,{variants:[proof]},first._memoryRef);
 const s={...emptyMemory(),mode:'chronicle',budget:24000,entities:[e],evidenceConfig:{genesis:true,anima:true}};
 importNomina(s,'Anna May — Анна Мей');
 const block=rows=>projectMemory(s,[...rows,user],'','Anna May').blocks.map(b=>b.content.match(/\[NOMINA[\s\S]*?\[\/NOMINA\]/)?.[0]??'').join('');
 const inNorth=block([first,north,alias]);assert.match(inNorth,/Сова/);assert.doesNotMatch(inNorth,/Верба/);
 const inMain=block([first,north,alias,third]);assert.match(inMain,/Верба/);assert.doesNotMatch(inMain,/Сова/);
 const northAgain=block([first,north,alias,third,fourth]);assert.equal(northAgain,inNorth);
 assert.equal(s.entities[0].aliasProofs.length,1);assert.deepEqual(s.entities[0].sourcedAliases.aliases_ru,['Сова']);
});

test('Nomina author spelling persists while a reset removes only aliases owned by that volume',async()=>{
 const {removeVolumeEvidence}=await import('../lib/volume-evidence.js');
 const {addNominaVariants}=await import('../lib/nomina.js');
 const s={...emptyMemory(),entities:[{id:'a',en:'Anna May',ru:'Анна Мэй',aliases_en:['Owl'],aliases_ru:[],source:ref,volumeId:'v'}]};
 addNominaVariants(s.entities[0],{variants:[{name:'Willow',lang:'en',quote:'Anna May publicly said call me Willow.'}]},{id:'other',hash:'other'},'independent');
 importNomina(s,'Anna May — Анна Мей');
 const v={id:'v',source:[ref]};removeVolumeEvidence(s,v,[ref],{resetApproved:true});
 assert.equal(s.entities[0].canonicalByUser,true);assert.equal(s.entities[0].id,'a');assert.equal(s.entities[0].sourcedAliases,undefined);assert.equal(s.entities[0].aliasProofs[0].name,'Willow');
});

test('Nomina public bilingual single-name overlap is covered after full pair approval, in either verdict order',async()=>{
 const originals=[{mes:'<ru>Оливер улыбнулся. Мира кивнула.</ru><en>Oliver smiled. Mira nodded.</en>'},{mes:'<ru>Оливер⠀Грей и Мира⠀Вейл вошли.</ru><en>Oliver⠀Gray and Mira⠀Vale entered.</en>'},{mes:'Latest'}];
 const refs=originals.map((_,i)=>({id:'r'+i,hash:'h'+i})),read=async r=>originals[refs.indexOf(refs.find(x=>x.id===r.id))];
 const pairs=[{message:1,en:'Oliver',ru:'Оливер',quote:'Oliver',ruQuote:'Оливер'},{message:1,en:'Mira',ru:'Мира',quote:'Mira',ruQuote:'Мира'},{message:2,en:'Oliver Gray',ru:'Оливер Грей',quote:'Oliver Gray',ruQuote:'Оливер Грей'},{message:2,en:'Mira Vale',ru:'Мира Вейл',quote:'Mira Vale',ruQuote:'Мира Вейл'}];
 for(const reverse of [false,true]){
  let s={...emptyMemory(),mode:'chronicle',recent:1};
  const act=async a=>s=await memoryAction(s,a,refs,read);
  await act({type:'volume-draft',from:1,to:2});
  await act({type:'volume-generated-apply',id:s.draft.id,text:'History [m1] [m2]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:pairs}});
  assert.equal(s.candidates.length,4);
  const items=s.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Public spelling',privacy:'public'}));
  await act({type:'evidence-audit',items:reverse?items.reverse():items});
  assert.equal(s.evidenceQuarantine.length,0);
  assert.deepEqual(s.entities.map(e=>e.en).sort(),['Mira Vale','Oliver Gray']);
  assert(s.entities.every(e=>!e.aliases_en.length&&!e.aliases_ru.length&&e.aliasProofs.length===2));
  const {validatedNominaAliases}=await import('../lib/nomina.js');
  const map=new Map(refs.map((r,i)=>[r.id,{row:originals[i],hash:r.hash,index:i}]));
  const mell=s.entities.find(e=>e.en==='Mira Vale');
  assert.deepEqual(validatedNominaAliases(mell,map).aliases_ru,['Мира']);
  assert.deepEqual(validatedNominaAliases(mell,map).aliases_en,['Mira']);
  assert.deepEqual(validatedNominaAliases(mell,new Map()).aliases_ru,[]);
  assert.doesNotMatch(nominaProjection([validatedNominaAliases(mell,map),{id:'other',en:'Mira West',ru:'Мира Уэст'}]),/"variants":\["Mira"/);
  assert.equal(s.evidenceReport.results.filter(x=>x.status==='consolidated').length,2);
  assert.equal(s.facts.length,0);
 }
});

test('manual approval resolves already covered Nomina spelling without a duplicate or API call, but genuine ambiguity stays',async()=>{
 const source={mes:'<ru>Мира кивнула.</ru><en>Mira nodded.</en>'};
 const p={message:1,en:'Mira',ru:'Мира',quote:'Mira',ruQuote:'Мира'};
 const refs=[ref,{id:'recent',hash:'b'}],read=async r=>r.id==='one'?source:{mes:'Latest'};
 async function setup(dictionary){
  let s={...emptyMemory(),mode:'chronicle',recent:1};importNomina(s,dictionary);
  const act=async a=>s=await memoryAction(s,a,refs,read);
  await act({type:'volume-draft',from:1,to:1});
  await act({type:'volume-generated-apply',id:s.draft.id,text:'History [m1]',jobId:'fixture',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[],names:[p]}});
  const c=s.candidates[0];
  await act({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Name overlap'}]});
  return {s,c};
 }
 for(const [dict,covered] of [['Mira Vale — Мира Вейл',true],['Mira Vale — Мира Вейл\nMira West — Мира Уэст',false],['Mira Vale — Майра Вейл',false]]){
  const {s,c}=await setup(dict),before=structuredClone(s.entities);
  const next=await memoryAction(s,{type:'evidence-quarantine-review',items:[{id:c.id,decision:'approve'}]},refs,read);
  if(covered){assert.equal(next.entities.length,1);assert.equal(next.entities[0].id,before[0].id);assert.deepEqual(next.entities[0].aliasProofs.map(p=>p.name),['Mira','Мира']);}else assert.deepEqual(next.entities,before);
  assert.equal(next.evidenceReport.results[0].status,covered?'consolidated':'error');
  assert.equal(next.evidenceQuarantine.length,covered?0:1);
 }
 const {s,c}=await setup('Mira Vale — Мира Вейл');
 const stale=await memoryAction(s,{type:'evidence-quarantine-review',items:[{id:c.id,decision:'approve'}]},[{...ref,hash:'changed'},refs[1]],read);
 assert.equal(stale.evidenceReport.results[0].status,'error');
 assert.equal(stale.evidenceQuarantine.length,1);
});

test('reviewed later public full name promotes a verified short card without changing identity or short owner slot',async()=>{
 const {evidenceAction}=await import('../lib/evidence-core.js');
 const {verifiedProfileEntities,canonicalProfileSlot,profileSlot}=await import('../lib/npc-profiles.js');
 const {sourceTimeline}=await import('../lib/world-pulse/source-timeline.mjs');
 const rows=[{mes:'<ru>Мира кивнула.</ru><en>Mira nodded.</en>'},{mes:'<ru>Мира Вейл вошла.</ru><en>Mira Vale entered.</en>'},{mes:'<ru>Мира Уэст вошла.</ru><en>Mira West entered.</en>'}];
 const refs=rows.map((_,i)=>({id:'p'+i,hash:'h'+i})),read=async r=>rows[refs.findIndex(x=>x.id===r.id)];
 const s={...emptyMemory(),mode:'chronicle',entities:[{id:'original',en:'Mira',ru:'Мира',aliases_en:[],aliases_ru:[],source:refs[0],quote:'Mira',nominaProof:{ruQuote:'Мира'},approval:'astral-auditor'}]};
 const c={id:'new',kind:'entity',entity:{en:'Mira Vale',ru:'Мира Вейл',aliases_en:[],aliases_ru:[]},nominaProof:{ruQuote:'Мира Вейл'},source:refs[1],quote:'Mira Vale',scope:'current',text:'Mira Vale / Мира Вейл',hidden:false,knows:[],origin:'model'};
 const verdict={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Public name'};
 const base=structuredClone(s);
 s.candidates=[c];await evidenceAction(s,{type:'evidence-audit',items:[verdict]},refs,read);
 assert.equal(s.entities.length,1);assert.equal(s.entities[0].id,'original');assert.equal(s.entities[0].en,'Mira Vale');assert.equal(s.evidenceQuarantine.length,0);
 assert.deepEqual(s.entities[0].aliasProofs.map(p=>[p.name,p.source.id]),[['Mira','p0'],['Мира','p0']]);
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 const fork=inheritStableMemory(s,refs.slice(0,1));
 assert.deepEqual(fork.entities.map(e=>[e.id,e.en,e.ru]),[['original','Mira','Мира']]);
 assert.equal(fork.entities[0].source.id,'p0');
 assert.doesNotMatch(nominaProjection(fork.entities),/Mira Vale|Мира Вейл/);
 const map=new Map(refs.map((r,i)=>[r.id,{row:rows[i],hash:r.hash,index:i}]));
 const verified=verifiedProfileEntities(s.entities,map,sourceTimeline(rows));
 assert.equal(canonicalProfileSlot(profileSlot('Мира','Nora','appearance','eyes'),verified),profileSlot('Mira Vale','Nora','appearance','eyes'));
 const legacy=structuredClone(base);legacy.evidenceQuarantine=[{...c,audit:{status:'quarantine',reason:'Nomina: name overlap · Public name'},auditPolicy:5}];
 await evidenceAction(legacy,{type:'evidence-requeue-verdict-repair'},refs,read);
 assert.equal(legacy.entities[0].en,'Mira Vale');assert.equal(legacy.candidates.length,0);
 const competing=structuredClone(base);
 competing.candidates=[c,{...c,id:'other',entity:{en:'Mira West',ru:'Мира Уэст'},quote:'Mira West',nominaProof:{ruQuote:'Мира Уэст'},source:refs[2]}];
 await evidenceAction(competing,{type:'evidence-audit',items:[verdict]},refs,read);
 assert.equal(competing.entities[0].en,'Mira');assert.equal(competing.evidenceQuarantine.length,1);
 const stale=structuredClone(base);stale.candidates=[c];await evidenceAction(stale,{type:'evidence-audit',items:[verdict]},[{...refs[0],hash:'other'},...refs.slice(1)],read);
 assert.equal(stale.entities[0].en,'Mira');assert.equal(stale.evidenceQuarantine.length,1);
});

test('regular declined full Russian canonical names are local search handles, not new aliases or surnames',async()=>{
 const {nominaSearchNames,matchedSearchNames}=await import('../lib/nomina-search.js');
 const es=[{id:'i',en:'Ilya Frost',ru:'Илья Фрост'},{id:'s',en:'Sofia Reed',ru:'Софья Рид'},{id:'m',en:'Maria Hill',ru:'Мария Хилл'},{id:'x',en:'Yuri Smith',ru:'Юрий Смит'}],before=structuredClone(es),idx=nominaSearchNames(es);
 for(const [q,id] of [['Илье Фросту','i'],['Илью Фроста','i'],['Ильёй Фростом','i'],['Софье Рид','s'],['Софью Рид','s'],['Марии Хилл','m'],['Марию Хилл','m']])assert.deepEqual([...matchedSearchNames(q,idx)],[id],q);
 for(const q of ['Илье','Фросту','Рид','Хилл','Илье Рид','Илью Фросту'])assert.equal(matchedSearchNames(q,idx).size,0,q);
 assert.equal(idx.get('i').includes('илье'),false);assert.equal(idx.get('i').includes('фросту'),false);
 // A conflicting full form cannot assign both registered identities.
 const conflict=nominaSearchNames([...es,{id:'j',en:'Ilye Frostu',ru:'Илье Фросту'}]);assert(!conflict.get('i').includes('илье фросту'));
 const twoJames=nominaSearchNames([{id:'f',en:'James Fitzjames',ru:'Джеймс Фицджеймс'},{id:'r',en:'James Reid',ru:'Джеймс Рид'}]);
 assert.deepEqual([...matchedSearchNames('Джеймсу Фицджеймсу',twoJames)],['f']);assert.deepEqual([...matchedSearchNames('Джеймсу Риду',twoJames)],['r']);
 assert.equal(matchedSearchNames('Джеймсу',twoJames).size,0);assert.equal(matchedSearchNames('Риду',twoJames).size,0);
 const one=nominaSearchNames([{id:'k',en:'Konstantin Petrov',ru:'Константин Петров'}]);assert.deepEqual([...matchedSearchNames('Константином Петровым',one)],['k']);assert.equal(matchedSearchNames('Константиным Петровым',one).size,0);
 assert.deepEqual(es,before);
});
