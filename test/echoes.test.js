import test from 'node:test';
import assert from 'node:assert/strict';
import {collectEchoCandidates,validEchoSource,echoText,echoCatalog,ECHO_RECAP_RULES,originalDialogueHints,echoResonanceScores,projectEchoPrivacy,diaryContaining,echoWritingArchive,recallEchoWriting,verifiedEchoLanguage} from '../lib/echoes.js';
import {verifyEvidenceBundle,evidenceRowMap} from '../lib/evidence-sources.js';
const marker=(q,extra={})=>'ECHO '+JSON.stringify({source:'self',quote:q,speaker:'Ada',addressee:'Bea',context:'Winter farewell',significance:'A defining promise',scope:'current',hidden:false,knows:[],...extra});
const row=(mes,id='a',is_user=false)=>({mes,is_user,_memoryRef:{id,hash:'h'+id}});
test('Echoes requires marked exact original text, preserves whitespace and ignores ordinary recap',()=>{
 const q='Я⠀вернусь.';
 const r=row('<ru>'+q+'</ru><en>Ordinary recap.\n'+marker(q)+'\n'+marker('Я вернусь.')+'\n'+marker(q)+'</en>');
 const result=collectEchoCandidates([{message:1,row:r}]);
 assert.equal(result.length,1);assert.equal(result[0].quote,q);
 assert.deepEqual(collectEchoCandidates([{message:1,row:row('<ru>'+q+'</ru><en>Ordinary recap.</en>')}]),[]);
 assert.match(ECHO_RECAP_RULES,/No quota/);
});
test('previous user quotes retain their actual source; recap-only or edited originals fail verification',()=>{
 const q='I remember the snow.';
 const u=row(q,'u',true),a=row('<ru>She nodded.</ru><en>'+marker(q,{source:'previous_user'})+'</en>');
 const [c]=collectEchoCandidates([{message:4,row:u},{message:5,row:a}]);
 assert.equal(c.message,4);assert.equal(c.quote,q);
 const f={...c,id:'echo',source:u._memoryRef};
 assert.ok(verifyEvidenceBundle(f,evidenceRowMap([u,a])));
 assert.equal(verifyEvidenceBundle(f,evidenceRowMap([{...u,mes:'Different words'},a])),null);
 assert.equal(validEchoSource({...c,quote:'She nodded.'},a),true);
 assert.equal(validEchoSource({...c,quote:'Winter farewell'},a),false);
});
test('Echoes projection preserves exact original words and excludes private records from author catalog',()=>{
 const f={kind:'genesis',category:'quote',scope:'current',id:'a',quote:'Stay.',text:'Ada → Bea: Farewell',source:{id:'a',hash:'ha'},hidden:false,knows:[]};
 assert.match(echoText(f),/EXACT WORDS: "Stay\."/);
 assert.equal(echoCatalog([f,{...f,id:'b',hidden:true}],new Map([['a',{index:0}]])).total,1);
 assert.equal(echoText({...f,category:'object'}),f.text);
});

test('recap-mode literary hints are literal dialogue from original, not translated recap or display metadata',()=>{
 const r=row('<mobile_header atmosphere="Not dialogue"/><ru>"Я⠀бы⠀выбрала⠀рябину." — сказала она. «Помни меня.»</ru><en>She said "I would choose the rowan."</en>');
 assert.deepEqual(originalDialogueHints(r),['Я⠀бы⠀выбрала⠀рябину.','Помни меня.']);
 assert.deepEqual(originalDialogueHints(r,{max:1}),['Я⠀бы⠀выбрала⠀рябину.']);
 assert.deepEqual(originalDialogueHints({...r,extra:{excludeFromContext:true}}),[]);
});
test('Braille ECHO delimiter is accepted without relaxing the original quote check',()=>{
 const q='Я⠀вернусь.';
 const r=row('<ru>'+q+'</ru><en>Recap.\n'+marker(q).replace('ECHO ','ECHO⠀')+'</en>');
 assert.equal(collectEchoCandidates([{message:1,row:r}])[0].quote,q);
 const bad=row('<ru>'+q+'</ru><en>'+marker('Я вернусь!').replace('ECHO ','ECHO⠀')+'</en>');
 assert.deepEqual(collectEchoCandidates([{message:1,row:bad}]),[]);
});

test('ECHO repairs only a unique display-space mismatch in original prose and keeps verification literal',()=>{
 const q='Я⠀вернусь к⠀морю.',plain='Я вернусь к морю.';
 const scan=(body,quote=plain)=>collectEchoCandidates([{message:1,row:row('<ru>'+body+'</ru><en>'+marker(quote)+'</en>')}]);
 const [c]=scan('«'+q+'»');
 assert.equal(c.quote,q);
 assert.equal(validEchoSource({...c,quote:plain},row('<ru>'+q+'</ru>')),false);
 assert.equal(scan(plain,q)[0].quote,plain);
 assert.equal(scan(q+' '+q,q)[0].quote,q);
 for(const body of [q+' '+q,q+' '+q.replace(' к','⠀к'),q.replace('⠀','  '),q.replace('⠀','\t'),q.replace('⠀','\u00a0'),q.toLowerCase(),q.replace('морю','маю'),q.replace('.','!'),''])assert.deepEqual(scan(body),[]);
 const previous=row(q,'u',true),answer=row('<ru>'+plain+'</ru><en>'+marker(plain,{source:'previous_user'})+'</en>');
 const [userQuote]=collectEchoCandidates([{message:2,row:previous},{message:3,row:answer}]);
 assert.equal(userQuote.message,2);assert.equal(userQuote.quote,q);
});

test('Echoes Resonance recalls original circumstances without requiring the old words or repeating the scene',()=>{
 const quote='Still here.',original='Ada set the brass telescope beside the observatory window. Rowan listened. "'+quote+'"';
 const source=row('<ru>'+original+'</ru><en>Only a short recap.</en>','echo-source');
 const f={id:'echo',kind:'genesis',category:'quote',scope:'current',hidden:false,knows:[],text:'Ada → Rowan: quiet reassurance; significance: a promise.',quote,source:source._memoryRef};
 const records=[{id:f.id,f,index:0}],entities=[{id:'ada',en:'Ada',ru:'Ада'},{id:'rowan',en:'Rowan',ru:'Роуэн'}];
 const cues=['Ada inspects the brass telescope in the observatory.'],map=evidenceRowMap([source]);
 const before=JSON.stringify({records,source});
 const run=(rs=records,ss=map,cs=cues,es=entities,options={})=>echoResonanceScores(rs,es,ss,cs,options);
 const found=run();assert.equal(found.scores.get('echo')?.family,'echo-source-context');assert(found.scores.get('echo').score<=3.2);
 assert.equal(run(records,map,['Ada.']).scores.size,0);
 assert.equal(run(records,map,['Another person inspects the brass telescope in the observatory.']).scores.size,0);
 assert.equal(run(records,map,cues,[...entities,{id:'another-ada',en:'Ada',ru:'Другая'}]).scores.size,0);
 for(const extra of [{hidden:true,knows:['Ada']},{scope:'dream'},{scope:'alternate'},{sourceMode:'belief'},{uncertainty:true},{sourceBasis:'recap'}])assert.equal(run([{...records[0],f:{...f,...extra}}]).scores.size,0);
 const edited={...source,_memoryRef:{...source._memoryRef,hash:'edited'}};
 assert.equal(run(records,evidenceRowMap([edited])).scores.size,0);
 assert.equal(run(records,evidenceRowMap([{...source,swipes:['Different response'],swipe_id:0}])).scores.size,0);
 assert.equal(run(records,evidenceRowMap([{...source,mes:source.mes.replace('Still here.','Different words.')}])).scores.size,0);
 assert.equal(run(records,map,cues,entities,{targetIds:new Set()}).scores.size,0);
 assert.equal(run(records,map,cues,entities,{deadline:0}).scores.size,0);
 assert.equal(JSON.stringify({records,source}),before);
});
test('Echoes source bridge requires a direct verified nearby cue and a shared participant',()=>{
 const quote='Always.',seedQuote='Ada examined the green compass.';
 const source=row('<ru>'+seedQuote+' '+('a '.repeat(210))+'"'+quote+'"</ru><en>Recap.</en>','shared');
 const echo={id:'echo',kind:'genesis',category:'quote',scope:'current',hidden:false,knows:[],text:'Ada → Rowan: a quiet promise.',quote,source:source._memoryRef};
 const seed={...echo,id:'seed',category:'event',text:'Ada examined a green compass.',quote:seedQuote};
 const records=[{id:echo.id,f:echo,index:0},{id:seed.id,f:seed,index:0}],entities=[{id:'ada',en:'Ada',ru:'Ада'},{id:'rowan',en:'Rowan',ru:'Роуэн'}];
 const map=evidenceRowMap([source]),cues=['Ada examines the green compass.'];
 const run=(family,rs=records)=>echoResonanceScores(rs,entities,map,cues,{contextual:new Map([['seed',{score:4,family}]])});
 assert.equal(run('contextual-direct').scores.get('echo')?.family,'echo-shared-source');
 assert.equal(run('contextual-bridge').scores.size,0);
 assert.equal(run('contextual-direct',[records[0],{...records[1],f:{...seed,hidden:true}}]).scores.size,0);
});
test('Echoes Resonance enters the ordinary measured history hand, not a second quote block',async()=>{
 const {emptyMemory,projectMemory}=await import('../lib/memory-core.js');
 const source=row('<ru>Ada set the brass telescope beside the observatory window. Rowan listened. "Still here."</ru><en>Only a short recap.</en>','origin');
 const f={id:'echo',kind:'genesis',category:'quote',scope:'current',hidden:false,knows:[],text:'Ada → Rowan: quiet reassurance; significance: a promise.',quote:'Still here.',source:source._memoryRef};
 const entities=[{id:'ada',en:'Ada',ru:'Ада',aliases_en:[],aliases_ru:[],canonicalByUser:true},{id:'rowan',en:'Rowan',ru:'Роуэн',aliases_en:[],aliases_ru:[],canonicalByUser:true}];
 const state={...emptyMemory(),mode:'chronicle',recent:1,budget:24000,worldPulseEnabled:false,stableConfig:{enabled:true,living:true,recallBudget:0,maxRecall:0},facts:[f],entities};
 const history=[source,row('New scene.','tail',true)],measure=t=>t.length,before=JSON.stringify(state);
 const run=cues=>projectMemory(state,history,'','telescope observatory',null,measure,null,{contextualCues:cues,narrativeDoctrine:false});
 const p=run(['Ada inspects the brass telescope in the observatory.']);
 assert.equal(p.blocked,false,p.notes.join(' / '));assert.equal(p.evidence.echoResonance.matched,1);assert.equal(p.evidence.echoResonance.selected,1);
 assert.equal(p.blocks.map(b=>b.content).join('\n').split('EXACT WORDS: "Still here."').length-1,1);
 assert(p.tokens<=state.budget);assert.equal(p.tokens,p.blocks.reduce((n,b)=>n+measure(b.content),0));
 const unrelated=run(['Ada eats breakfast.']);assert.equal(unrelated.evidence.echoResonance.matched,0);
 assert.equal(JSON.stringify(state),before);
});

// Synthetic fixture, not a user's story. The diary uses a five-field block
// and the closing paragraph is not enclosed in quotation marks.
const diaryQuote='Даже⠀в⠀пустой комнате тишина иногда звучит как обещание.';
const diaryRow=(mark='',before='Ада раскрыла блокнот.',after='Ада закрыла тетрадь.',sig='А.')=>row('<ru>'+before+'\n[DIARY]\n{diary|2 марта|Я запомню этот день.\n\n'+diaryQuote+'|Дом|'+sig+'}\n'+after+'</ru><en>She wrote a reflection.\n'+mark+'</en>');
test('Unmarked structured diary survives recap-only extraction and is proposed privately with literal spelling',()=>{
 const r=diaryRow(),[c]=collectEchoCandidates([{message:1,row:r}]);
 assert.equal(c.quote,diaryQuote);assert.equal(c.hidden,true);assert.deepEqual(c.knows,['Ада']);assert.match(c.text,/Ада/);
 assert.equal(originalDialogueHints(r)[0],diaryQuote);
 assert.equal(validEchoSource(c,r),true);assert.equal(validEchoSource({...c,hidden:false,knows:[]},r),false);
 assert.equal(diaryContaining(r,'2 марта'),null);
 assert.equal(diaryContaining(r,'Дом'),null);
 assert.equal(validEchoSource({...c,quote:'2 марта'},r),false);
 assert.equal(validEchoSource({...c,quote:diaryQuote+'|Дом|А.'},r),false);
 assert.deepEqual(originalDialogueHints(row('<ru>He wrote a letter. <letter>May⠀the wind remember.</letter></ru><en>A letter.</en>')),['May⠀the wind remember.']);
 assert.equal(collectEchoCandidates([{message:1,row:diaryRow('', 'Ада и Анна раскрыли тетрадь.', 'Ада и Анна закрыли тетрадь.')}]).length,0);
 assert.equal(collectEchoCandidates([{message:1,row:diaryRow('', '[FLASHBACK] Ада раскрыла блокнот.')}]).length,0);
 assert.equal(collectEchoCandidates([{message:1,row:{...r,worldPulseSwipeMismatch:true}}]).length,0);
});
test('A public diary marker is narrowed, never repeated as a second fallback; projection strips its public grant',()=>{
 const r=diaryRow(marker(diaryQuote,{speaker:'Ада',addressee:'Борис'}));
 const c=collectEchoCandidates([{message:1,row:r}]);assert.equal(c.length,1);assert.equal(c[0].hidden,true);assert.deepEqual(c[0].knows,['Ада']);
 const projected=projectEchoPrivacy(r,r.mes);assert.match(projected,/"hidden":true,"knows":\[\]/);assert.match(r.mes,/"hidden":false/);
 const privateRow=diaryRow(marker(diaryQuote,{speaker:'Ада',addressee:'unknown',hidden:true,knows:['Ада']}));
 assert.deepEqual(collectEchoCandidates([{message:1,row:privateRow}])[0].knows,['Ада']);
});


test('other explicit writings keep their exact multiline original without inheriting public or uncertain readers',()=>{
 const quote='The lantern will always remember.';
 const body='Dear friend,\n\n'+quote+'\n\nAda';
 const r=row('<ru>Ada wrote the letter. <letter>'+body+'</letter> Ada sealed it.</ru><en>A private note.</en>','letter');
 const base={id:'f',kind:'genesis',category:'quote',scope:'current',quote,text:'Ada → private letter: remembrance',source:r._memoryRef,hidden:true,knows:['Ada'],permissionProof:[{name:'Ada',message:1,quote:'Ada wrote the letter.',source:r._memoryRef}]};
 const document=echoWritingArchive(base,r);
 assert.deepEqual(document,{kind:'letter',body,author:'Ada'});
 const f={...base,echoDocument:document},map=evidenceRowMap([r]);
 const plan=recallEchoWriting([f],map,'Ada rereads her letter.',{budget:1000,measure:s=>s.length});
 assert.equal(plan.diagnostics.recalled,1);assert.match(plan.content,/HIDDEN · KNOWS: Ada/);
 const publicDocument=echoWritingArchive({...base,hidden:false,knows:[],permissionProof:[]},r);
 assert.equal(publicDocument.author,null);assert.equal(publicDocument.body,body);
 assert.equal(recallEchoWriting([{...base,echoDocument:{...document,body:'Forged'}}],map,'Ada rereads her letter.',{budget:1000,measure:s=>s.length}).content,'');
 assert.equal(recallEchoWriting([f],map,'Bea rereads her letter.',{budget:1000,measure:s=>s.length}).content,'');
 assert.equal(recallEchoWriting([f],map,'Ada rereads her letter.',{budget:10,measure:s=>s.length}).content,'');
});


test('a writing language is optional, source-attributed and distinct from the displayed exact text',()=>{
 const quote='Там⠀где тепло, даже тишина становится светлее.';
 const original='Ада достала блокнот.\n[DIARY]\n{diary|2 марта|'+quote+'|Дом|А.}\nАда закрыла блокнот.';
 const create=(recap,before=original)=>row('<ru>'+before+'</ru><en>'+recap+'</en>','language');
 const fact=r=>({id:'f',kind:'genesis',category:'quote',scope:'current',quote,text:'Ада → private diary: reflection',source:r._memoryRef,hidden:true,knows:['Ада'],permissionProof:[{name:'Ада',message:1,quote:'Ада закрыла блокнот.',source:r._memoryRef}]});
 const r=create('In⠀Japanese,⠀she⠀wrote⠀a⠀short⠀entry⠀about⠀the⠀evening.');
 const f=fact(r),d=echoWritingArchive(f,r);
 assert.equal(d.inWorldLanguage,'Japanese');assert.equal(d.body,quote);assert.equal(d.languageEvidence.basis,'recap');assert.equal(d.languageEvidence.quote,'In⠀Japanese,⠀she⠀wrote⠀a⠀short⠀entry');
 const archived={...f,echoDocument:d},map=evidenceRowMap([r]);
 assert.match(verifiedEchoLanguage(archived,map),/Japanese \(declared in recap; not independently verified\)/);
 const plan=recallEchoWriting([archived],map,'Ада перечитала дневник.',{budget:1000,measure:s=>s.length});assert.equal(JSON.parse(plan.content.split('\n')[2]).inWorldLanguage,'Japanese');
 for(const recap of ['She wrote a private diary.','She used vertical ideographs in the diary.','She spoke in Japanese. She wrote a diary.','She wrote a short entry about Japanese maple.']){
  const no=create(recap),doc=echoWritingArchive(fact(no),no);assert(!Object.hasOwn(doc,'inWorldLanguage'));assert(!Object.hasOwn(doc,'languageEvidence'));
 }
 const exact=create('Ada wrote a diary.',original.replace('Ада достала блокнот.','Ада достала блокнот. Она написала запись на японском языке.'));
 assert.equal(echoWritingArchive(fact(exact),exact).languageEvidence.basis,'original');
 const conflict=create('In French, she wrote a short entry.',exact.mes.match(/<ru>([\s\S]*)<\/ru>/)[1]);assert(!Object.hasOwn(echoWritingArchive(fact(conflict),conflict),'inWorldLanguage'));
 const languageTampered={...archived,echoDocument:{...d,inWorldLanguage:'French'}};assert.equal(verifiedEchoLanguage(languageTampered,map),'');
});

test('distinctive private banter merits a verbatim Echo despite no plot consequence',async()=>{
 const {ECHO_EXTRACT_RULES,ECHO_AUDIT_RULES}=await import('../lib/echoes.js');
 assert.match(ECHO_RECAP_RULES,/inside jokes, playful metaphors, nicknames, shared vocabulary and memorable banter equal priority/);
 assert.match(ECHO_EXTRACT_RULES,/even without immediate plot significance/);
 assert.match(ECHO_AUDIT_RULES,/relationship significance; immediate plot consequences or repeated occurrence are not required/);
 const quote='The kettle has declared independence.';
 const user=row('Ada pointed at the borrowed kettle. "'+quote+'"','u',true);
 const answer=row('<ru>Bea laughed at the joke.</ru>\n<!--SC_MEMORY\n'+marker(quote,{source:'previous_user',context:'Ada joked about the borrowed kettle',significance:'Their playful metaphor for borrowing household things',hidden:true,knows:['Ada','Bea']})+'\n-->\n<en><details closed><summary>recap</summary>They joked about the kettle.</details></en>','a');
 const [c]=collectEchoCandidates([{message:4,row:user},{message:5,row:answer}]);
 assert.equal(c.message,4);assert.equal(c.quote,quote);
 assert.equal(c.hidden,true);assert.deepEqual(c.knows,['Ada','Bea']);
 assert.equal(validEchoSource(c,user),true);assert.equal(validEchoSource({...c,quote:'They joked about the kettle.'},answer),false);
 assert.deepEqual(originalDialogueHints(user),[quote]);
});

test('a retrospective witness claim in ECHO metadata is never evidence of who learned the words',async()=>{
 const {safeEchoDescription}=await import('../lib/echoes.js');
 const quote='Ни⠀единой⠀звёздочки на шарфе.';
 const earlier=row('<ru>Ада шепнула Беа, что хочет шарф со звёздочками. Ночной пост держал Олег; Иво сменит его позднее.</ru><en>A private joke.</en>','earlier');
 const mark=marker(quote,{speaker:'Иво',addressee:'Ада',context:'At the market, Ivo smilingly offered the parcel',significance:'Callback to her overheard private joke last night',hidden:true,knows:['Иво','Ада']});
 const response=row('<ru>Иво протянул ей свёрток. «'+quote+'»</ru>\n<!--SC_MEMORY\n'+mark+'\n-->\n<en><details closed><summary>recap</summary>He offered a parcel.</details></en>','reply');
 const before=JSON.stringify([earlier,response]),warnings=[];
 const [candidate]=collectEchoCandidates([{message:1,row:earlier},{message:2,row:response}],w=>warnings.push(w));
 assert.equal(candidate.quote,quote);assert.deepEqual(candidate.knows,['Иво','Ада']);
 assert.match(candidate.text,/At the market, Ivo smilingly offered the parcel/);
 assert.doesNotMatch(candidate.text,/overheard|private joke last night/);
 assert(warnings.some(w=>w.code==='echo-acquisition-unverified'));
 const projected=projectEchoPrivacy(response,response.mes);
 assert.doesNotMatch(projected,/overheard/);assert.match(projected,/Ни⠀единой/);
 assert.match(projected,/"knows":\["Иво","Ада"\]/);
 // Existing reviewed text is projected conservatively, never rewritten.
 const legacy={...candidate,text:'Иво → Ада: offered a parcel; significance: callback to her overheard private joke last night'};
 assert.doesNotMatch(echoText(legacy),/overheard/);assert.match(echoText(legacy),/EXACT WORDS/);
 assert.match(legacy.text,/overheard/);
 assert.equal(safeEchoDescription('Ivo → Ada: a gift; significance: playful reference to their shared joke'),'Ivo → Ada: a gift; significance: playful reference to their shared joke');
 assert.equal(safeEchoDescription('Ivo → Ada: a gift; significance: he had heard her comment during a previous watch'),'Ivo → Ada: a gift; significance: prior acquisition needs separate original evidence');
 assert.match(safeEchoDescription('Иво → Ада: подслушал разговор; significance: тёплое воспоминание'),/Иво → Ада: prior acquisition needs separate original evidence; significance: тёплое воспоминание/);
 // Literal words about perception are still preserved as words, not filtered.
 const actual='I overheard music from the hallway.';
 const genuine=row('<ru>Ivo said, "'+actual+'"</ru><en>'+marker(actual,{context:'A direct report of music',significance:'Report to Ada'})+'</en>');
 assert.equal(collectEchoCandidates([{message:3,row:genuine}])[0].quote,actual);
 assert.equal(JSON.stringify([earlier,response]),before);
});

test('compiled recent history and verified memory do not carry the invented Echo backstory',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const {emptyMemory}=await import('../lib/memory-core.js');
 const quote='The scarf has no stars.';
 const fake='invented overheard private conversation at midnight';
 const note=marker(quote,{speaker:'Ivo',addressee:'Ada',context:'A market gift',significance:fake,hidden:true,knows:['Ivo','Ada']});
 const source=row('<ru>Ivo spoke to Ada. "'+quote+'"</ru>\n<!--SC_MEMORY\n'+note+'\n-->\n<en><details closed><summary>recap</summary>Ivo gave Ada a gift.</details></en>','origin');
 const fact={id:'echo',kind:'genesis',scope:'current',category:'quote',hidden:true,knows:['Ivo','Ada'],quote,source:source._memoryRef,text:'Ivo → Ada: A market gift; significance: '+fake};
 const rows=[source,row('New scene.','tail',true)],memory={...emptyMemory(),mode:'chronicle',recent:4,budget:24000,worldPulseEnabled:false,facts:[fact]},before=JSON.stringify({rows,memory});
 const c=compile({rows,memory,preset:defaultPreset(),persona:{name:'Ada'},settings:{context:64000,output:1000,recapOnly:false,recapDepth:4},draft:'Continue the market conversation.'});
 assert.equal(c.blocked,false);
 const wire=c.messages.map(m=>m.content).join('\n');assert(wire.includes(quote));assert(!wire.includes(fake));
 assert.equal(JSON.stringify({rows,memory}),before);
});

test('restricted spoken ECHO can use its exact immediate reply as independent listener proof; no transfer across edits or forks',async()=>{
 const {emptyMemory,memoryAction,projectMemory}=await import('../lib/memory-core.js');
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const {narrowEchoReplyPermissions}=await import('../lib/evidence-sources.js');
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 const {echoReplyCandidate,echoReplyEvidence}=await import('../lib/echoes.js');
 const quote='A cup of tea is my lighthouse.';
 const reply='Bea laughed at Ada’s words and replied, “Then I shall bring the kettle.”';
 const rows=[row('Ada said, "'+quote+'"','speaker',true),row('<ru>'+reply+'</ru><en>Bea answered the metaphor.</en>','answer'),row('Later in the park.','tail',true)];
 const refs=rows.map(r=>r._memoryRef),read=async r=>rows.find(x=>x._memoryRef.id===r.id&&x._memoryRef.hash===r.hash);
 const item={kind:'genesis',category:'quote',scope:'current',message:1,quote,text:'Ada → Bea: A quiet conversation; significance: A personal metaphor.',hidden:true,knows:['Ada','Bea']};
 let s={...emptyMemory(),mode:'chronicle',recent:1,budget:24000};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[item]},refs,read);
 const c=s.candidates[0];assert(echoReplyCandidate(c,rows[0],rows[1]));
 assert(!echoReplyEvidence(c,rows[0],row('<ru>Bea sat beside the window.</ru>','b'),'Bea sat beside the window.'));
 assert(!echoReplyCandidate(c,rows[0],row('<ru>[MEANWHILE] '+reply+'</ru>','other')));
 assert(!echoReplyCandidate(c,row('<ru>Ada wrote a note: "'+quote+'"</ru>','note',true),rows[1]));
 const verdict={id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'The original words and the immediate reply establish receipt.',confirmedKnows:['Ada','Bea'],permissionProof:[{name:'Ada',message:1,quote:'Ada said, "'+quote+'"'},{name:'Bea',message:2,quote:reply}]};
 const good=await memoryAction(s,{type:'evidence-audit',items:[verdict]},refs,read);
 assert.equal(good.facts.length,1);const f=good.facts[0];assert.deepEqual(f.knows,['Ada','Bea']);assert.equal(f.permissionProof[1].reply,true);assert.equal(f.quote,quote);assert.deepEqual(f.source,refs[0]);assert.equal(f.support?.length??0,0);
 assert(verifyEvidenceBundle(f,evidenceRowMap(rows)));
 const badRows=[rows[0],{...rows[1],mes:'<ru>Bea sat beside the window.</ru>',_memoryRef:{id:'answer',hash:'changed'}},rows[2]];
 const narrowed=narrowEchoReplyPermissions(f,evidenceRowMap(badRows));
 assert.deepEqual(narrowed.knows,['Ada']);assert.deepEqual(narrowed.unconfirmedKnows,['Bea']);assert(verifyEvidenceBundle(narrowed,evidenceRowMap(badRows)));
 const projected=projectMemory(good,badRows,'','lighthouse tea');
 assert.match(projected.blocks.find(b=>b.source==='memory:verified').content,/HIDDEN · KNOWS: Ada/);
 assert.doesNotMatch(projected.blocks.find(b=>b.source==='memory:verified').content,/KNOWS: Ada, Bea/);
 const fork=inheritStableMemory(good,[refs[0]]);
 assert.equal(fork.facts.length,1);assert.deepEqual(fork.facts[0].knows,['Ada']);assert.equal(fork.facts[0].quote,quote);
 const stolen=await memoryAction(s,{type:'evidence-audit',items:[{...verdict,confirmedKnows:['Ada','Cora'],permissionProof:[verdict.permissionProof[0],{...verdict.permissionProof[1],name:'Cora'}]}]},refs,read);
 assert.equal(stolen.facts.length,0);
 const wrong=await memoryAction(s,{type:'evidence-audit',items:[{...verdict,permissionProof:[verdict.permissionProof[0],{name:'Bea',message:3,quote:'Later in the park.'}]}]},refs,read);
 assert.equal(wrong.facts.length,0);
 assert.deepEqual(f.knows,['Ada','Bea']);
});

test('explicit ECHO listener repair queues an independent verdict and updates the same reviewed quote without duplication',async()=>{
 const {emptyMemory,memoryAction}=await import('../lib/memory-core.js');
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 const quote='The lantern is our little sunrise.';
 const reply='Bea heard Ada’s words and replied that she liked the metaphor.';
 const rows=[row('Ada said, "'+quote+'"','source',true),row('<ru>'+reply+'</ru><en>Bea replied.</en>','reply'),row('Later.','tail',true)];
 const refs=rows.map(r=>r._memoryRef),read=async r=>rows.find(x=>x._memoryRef.id===r.id&&x._memoryRef.hash===r.hash);
 let s={...emptyMemory(),mode:'chronicle',recent:1};
 s=await memoryAction(s,{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[{kind:'genesis',category:'quote',scope:'current',message:1,quote,text:'Ada → Bea: A quiet conversation; significance: A personal metaphor.',hidden:true,knows:['Ada','Bea']}]},refs,read);
 const c=s.candidates[0],speaker={name:'Ada',message:1,quote:'Ada said, "'+quote+'"'};
 s=await memoryAction(s,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'restricted',reason:'Only speaker initially proved.',confirmedKnows:['Ada'],permissionProof:[speaker]}]},refs,read);
 const old=structuredClone(s.facts[0]);assert.deepEqual(old.unconfirmedKnows,['Bea']);
 s=await memoryAction(s,{type:'evidence-recover-echo-listeners'},refs,read);
 assert.equal(s.candidates.length,1);const repair=s.candidates[0];assert.equal(repair.echoListenerRecovery.id,old.id);assert.deepEqual(s.facts[0],old);
 const prepared=await buildAuditInput({async *contextRows(){yield* rows}},{story:'s',context:100000,maxOutput:16000},{method:'fixture',measure:async m=>m.reduce((n,r)=>n+r.content.length,0)},{memory:s,revision:1,messages:3});
 const data=JSON.parse(prepared.messages[1].content);assert.deepEqual(data.candidates[0].echoReplySources,[2]);assert.equal(data.evidence.find(x=>x.message===2).original.text,reply);
 const item={id:repair.id,fingerprint:auditFingerprint(repair),decision:'approve',privacy:'restricted',reason:'Explicit response confirms receipt.',confirmedKnows:['Bea'],permissionProof:[{name:'Bea',message:2,quote:reply}]};
 const rejected=await memoryAction(s,{type:'evidence-audit',items:[{...item,decision:'reject',reason:'No additional proof.'}]},refs,read);assert.deepEqual(rejected.facts,[old]);assert.equal(rejected.candidates.length,0);
 const fixed=await memoryAction(s,{type:'evidence-audit',items:[item]},refs,read);
 assert.equal(fixed.facts.length,1);assert.equal(fixed.facts[0].id,old.id);assert.equal(fixed.facts[0].quote,old.quote);assert.equal(fixed.facts[0].text,old.text);assert.deepEqual(fixed.facts[0].source,old.source);assert.deepEqual(fixed.facts[0].knows,['Ada','Bea']);assert.deepEqual(fixed.facts[0].unconfirmedKnows,[]);
 assert.equal(fixed.candidates.length,0);
 const again=await memoryAction(fixed,{type:'evidence-recover-echo-listeners'},refs,read);assert.equal(again.candidates.length,0);
});

test('a later scene cut preserves the opening response proof but never allows a proof from beyond that cut',async()=>{
 const {echoReplyCandidate,echoReplyEvidence}=await import('../lib/echoes.js');
 const quote='The lantern is our little sunrise.',source=row('Ada said, "'+quote+'"','source',true);
 const before='Bea heard Ada’s words and replied that she liked the metaphor.';
 const after='Cora heard the story later and replied to Dana.';
 const r=row('<ru>'+before+'\n[LOCATION CHANGE - Another room]\n'+after+'</ru>','answer');
 const c={kind:'genesis',category:'quote',scope:'current',hidden:true,knows:['Ada','Bea'],quote};
 assert(echoReplyCandidate(c,source,r));assert(echoReplyEvidence(c,source,r,before));assert(!echoReplyEvidence(c,source,r,after));
 assert(!echoReplyCandidate(c,source,row('<ru>[MEANWHILE - Another room]'+after+'</ru>','cut')));
 assert(!echoReplyCandidate(c,source,row('<ru>'+before+'</ru><!--SC_WORLD_DELTA [{"op":"BRANCH","id":"other"}]-->','branch')));
});
