import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
import {emptyMemory,recapEnvelope} from '../lib/memory-core.js';
import {readPsycheAnnotations,PSYCHE_GENERATION_RULES} from '../lib/psyche-recap.js';
import {RECAP_GENERATION_RULES} from '../lib/recap-source.js';
import {ANIMA_GUIDANCE,replayAnima,awarenessAuditLocators,stripDelta} from '../lib/world-pulse/anima.mjs';
import {REVIEW_GUIDANCE,reviewCheckpoint} from '../lib/world-pulse/aeterna.mjs';
import {DISTILLATION_RULES} from '../lib/narrative-distillation.js';
import {buildAuxiliaryInput} from '../lib/memory-auxiliary.js';
import {combinedInstruction,splitCombined,EVIDENCE_START,EVIDENCE_END} from '../lib/chronicle-evidence.js';

const row=(mes,index=0,is_user=false)=>({mes,is_user,name:is_user?'Bela':'Narrator',_memoryRef:{id:'r'+index,hash:createHash('sha256').update(mes).digest('hex')}});
const turn=(prose,recap=prose,notes=[],ops=[])=>row('<ru>'+prose+'</ru>\n'+(notes.length?'<!--SC_MEMORY\n'+notes.join('\n')+'\n-->\n':'')+(ops.length?'<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n':'')+'<en><details closed><summary>recap</summary>\n'+recap+'\n</details></en>');
const add=(id,text,scope='HIDDEN',known=['Ada'])=>({op:'ADD',id,kind:'knowledge',text,scope,known});

test('actual Chronicle compilation delivers compatible recap, Psyche and World Pulse instructions on send and swipe',()=>{
 const r=turn('Ada closed the window.');
 const mem={...emptyMemory(),mode:'chronicle',worldPulseEnabled:true,sharedAllocatorEnabled:true,psycheEnabled:true,budget:24000,recent:2,evidenceConfig:{genesis:true,anima:true}};
 const input={memory:mem,preset:defaultPreset(),persona:{name:'Bela'},settings:{context:100000,output:16000,recapDepth:2,recapOnly:true}};
 for(const mode of ['send','swipe']){
  const rows=mode==='swipe'?[r,row('What next?',1,true)]:[r];
  const result=compile({...input,rows,draft:mode==='send'?'What next?':'',generationType:mode,replacementPending:mode==='swipe'});
  assert(!result.blocked,result.warnings.join('\n'));
  const prompt=result.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
  assert.match(prompt,/Recap shown psychology naturally/);
  assert.match(prompt,/one qualifying INTERIOR may mark the same new durable development in SC_MEMORY/);
  assert.match(prompt,/No duplicates within either format/);
  assert.match(prompt,/Do not reveal hidden information there/);
  assert.match(prompt,/recap event and actual audience, not reader-hidden details/);
  assert.match(prompt,/1–16 total ops incl\. AWARENESS/);
  assert.match(prompt,/state changes outrank optional AWARENESS\/ACK/);
  assert.doesNotMatch(prompt,/once across the literary recap and SC_MEMORY|requires a delta, not recap|\[\] nobody/);
 }
});

test('a shown enduring choice can be in literary recap and one structured arc; hidden and fleeting controls stay separate',()=>{
 const visible='Ada resolved to keep the letter.';
 const marker='INTERIOR [PRIVATE | owner: Ada | known: Ada | arc: ada-letter | change: observed]: '+visible;
 const secret='HIDDEN [BELIEF | owner: Ada | known: Ada]: Ada suspected the seal was forged.';
 const recap='Private to Ada: '+visible+'\nBela entered the room.';
 const r=turn(visible+' Bela entered the room.',recap,[marker,secret]);
 const before=JSON.stringify(r),envelope=recapEnvelope(r.mes),parsed=readPsycheAnnotations(r,envelope);
 assert.equal(envelope.text,recap);
 assert.equal(parsed.records.length,2);
 assert.equal(parsed.records[0].readerVisibility,'revealed');
 assert.deepEqual(parsed.records[0].declaredAudience,['Ada']);
 assert.equal(parsed.records[0].quote,marker);
 assert.equal(parsed.records[1].readerVisibility,'withheld');
 assert.doesNotMatch(envelope.text,/seal was forged|SC_MEMORY|INTERIOR|HIDDEN/);
 assert.equal(JSON.stringify(r),before);
 const fleeting=turn('Ada winced for a moment.','Ada winced for a moment.');
 assert.equal(readPsycheAnnotations(fleeting,recapEnvelope(fleeting.mes)).records.length,0);
 assert.match(PSYCHE_GENERATION_RULES,/Keep immediate feelings, thoughts, motives and reactions in chronological prose only/);
 assert.match(RECAP_GENERATION_RULES,/without making them public knowledge/);
});

test('discovery is retained in literary recap and the journal grants only the established audience',()=>{
 const text='Bela read the letter and learned that her brother was alive.';
 const revealed=turn(text,text,[],[add('brother_alive','Bela learned that her brother was alive.','HIDDEN',['Bela'])]);
 const parsed=recapEnvelope(revealed.mes),state=replayAnima([revealed]);
 assert.equal(parsed.text,text);
 assert.equal(state.errors.length,0);
 assert.deepEqual(state.active.map(r=>[r.id,r.scope,r.known]),[['brother_alive','HIDDEN',['Bela']]]);
 assert.match(stripDelta(revealed.mes),/Bela read the letter and learned that her brother was alive/);
 const sealed=turn('Bela found a sealed letter but did not open it.');
 assert.equal(replayAnima([sealed]).active.length,0);
});

test('unknown HIDDEN audience grants nobody permission, without rewriting the scope or asserting universal ignorance',()=>{
 const r=turn('An unopened letter lay out of sight.','An unopened letter lay out of sight.',[],[
  add('letter_secret','The letter contains a confidential clue.','HIDDEN',[]),
  add('unknown_audience','A note was left on the desk.','UNSPECIFIED',[])
 ]);
 const s=replayAnima([r]);
 assert.equal(s.errors.length,0);
 assert.deepEqual(s.active.map(r=>[r.scope,r.known]),[['HIDDEN',[]],['UNSPECIFIED',[]]]);
 assert.match(ANIMA_GUIDANCE,/no confirmed holders, not proof of ignorance/);
 assert.match(ANIMA_GUIDANCE,/UNSPECIFIED: \[\], audience uncertain, no public access/);
});

test('review guidance excludes BRANCH while live BRANCH remains legal and a reviewed switch is rejected atomically',()=>{
 const text='Ada found a silver key at the door.';
 const rows=[turn(text)];
 const evidence=[{ref:0,quote:text,sourceKind:'original'}];
 const good={...add('silver_key',text),evidence};
 const plain=replayAnima(rows,{checkpoints:[reviewCheckpoint(rows,[good])]});
 assert.equal(plain.acceptedCheckpoints.length,1);
 assert.equal(plain.active.length,1);
 const bad=replayAnima(rows,{checkpoints:[reviewCheckpoint(rows,[good,{op:'BRANCH',id:'other',evidence}])]});
 assert.equal(bad.acceptedCheckpoints.length,0);
 assert.equal(bad.active.length,0);
 assert.match(bad.errors.map(e=>e.error).join(' '),/reviewed branch switch/);
 const live=replayAnima([turn('An alternate timeline began.','An alternate timeline began.',[],[{op:'BRANCH',id:'other'}])]);
 assert.equal(live.branch,'other');
 assert.match(REVIEW_GUIDANCE,/never emit BRANCH in a reviewed checkpoint/);
 assert.match(ANIMA_GUIDANCE,/BRANCH actual timeline change only/);
});

test('combined volume prose and separately qualifying evidence are distinct formats, with exact citations and restrictions',async()=>{
 const text='Ada received the silver key from Bela in private.';
 const r=turn(text),draft={id:'d',source:[r._memoryRef]};
 const story={snapshot:async()=>({id:'s',revision:4,messages:2,rowIds:['r0','r1']}),memory:async()=>({memory:{recent:1,draft,volumes:[],questions:[]}}),async *contextRows(){yield r;yield row('later',1,true)}};
 const built=await buildAuxiliaryInput(story,{story:'s',revision:4,kind:'chronicle',draftId:'d',context:100000,maxOutput:16000,includeEvidence:true});
 assert.ok(built.messages[0].content.includes(DISTILLATION_RULES));
 assert.match(built.messages[0].content,/within the Chronicle prose/);
 assert.match(built.messages[0].content,/A separately requested evidence appendix may encode independently qualifying assertions/);
 assert.match(combinedInstruction('both'),/Write the complete Chronicle first/);
 const volume='# Hidden Knowledge\n- '+text+' [m1]';
 const response=splitCombined([volume,EVIDENCE_START,JSON.stringify({items:[{type:'Fact',message_id:'#1',source_quote:text,statement:text,category:'Item',scope:'Main',known_by:['Ada','Bela'],is_hidden:true}],questions:[]}),EVIDENCE_END].join('\n'));
 assert.equal(response.text,volume);
 assert.equal(response.evidence.items.length,1);
 assert.equal(response.evidence.items[0].quote,text);
 assert.equal(response.evidence.items[0].hidden,true);
 assert.deepEqual(response.evidence.items[0].knows,['Ada','Bela']);
});

test('16 total operations including four optional awareness records are valid; 17 reject the block',()=>{
 const ordinary=Array.from({length:12},(_,i)=>add('clue_'+i,'Ada learned clue number '+i+'.'));
 const awareness=Array.from({length:4},(_,i)=>({op:'AWARENESS',version:'synthetic-version-'+i,subject:'Ada',state:'known',basis:'read',quote:'Ada read a note.'}));
 const r=turn('Ada read a note.','Ada read a note.',[],[...ordinary,...awareness]);
 const good=replayAnima([r]);
 assert.equal(good.errors.length,0);
 assert.equal(good.active.length,12);
 assert.equal(awarenessAuditLocators(r).length,4);
 const over=turn('Ada read a note.','Ada read a note.',[],[...ordinary,...awareness,add('extra_clue','Ada learned a further clue.')]);
 assert.equal(replayAnima([over]).active.length,0);
 assert.equal(awarenessAuditLocators(over).length,0);
 assert.match(replayAnima([over]).errors.map(e=>e.error).join(' '),/invalid delta JSON/);
});

test('review checklist: overdue book remains pending until explicitly returned',()=>{
 const first=turn('Ada promised to return the book on May 12.','Ada promised to return the book on May 12.',[],[
  {op:'DAY',date:'2020-05-12'},{op:'ADD',id:'book_return',kind:'task',text:'Return the book.',scope:'KNOWN',known:['Ada','Bela'],due:{date:'2020-05-12',time:null}}
 ]);
 const later=turn('May 13 arrived.','May 13 arrived.',[],[{op:'DAY',date:'2020-05-13'}]);
 const waiting=replayAnima([first,later]);
 assert.equal(waiting.active[0].status,'active');
 const finished=turn('Ada returned the book to Bela.','Ada returned the book to Bela.',[],[{op:'DONE',id:'book_return',text:'Ada returned the book to Bela.'}]);
 const s=replayAnima([first,later,finished]);
 assert.equal(s.active.find(r=>r.id==='book_return').status,'done');
 assert.equal(s.active.find(r=>r.id==='book_return').result,'Ada returned the book to Bela.');
 const retired=replayAnima([first,later,finished,turn('May 14 arrived.','May 14 arrived.',[],[{op:'DAY',date:'2020-05-14'}])]);
 assert.equal(retired.active.length,0);assert.equal(retired.archived[0].status,'done');
 assert.match(recapEnvelope(first.mes).text,/promised to return/);
});

test('review checklist: a private diary retains exact original words; a translation and stitched excerpt fail',async()=>{
 const {collectEchoCandidates,validEchoSource}=await import('../lib/echoes.js');
 const quote='Даже⠀тишина в пустой комнате иногда звучит как обещание.';
 const r=turn('Ада раскрыла блокнот.\n[DIARY]\n{diary|2 марта|Я запомню этот день.\n\n'+quote+'|Дом|А.}\nАда закрыла тетрадь.','Ada wrote a reflection.');
 const [c]=collectEchoCandidates([{message:1,row:r}]);
 assert.equal(c.quote,quote);assert.equal(c.hidden,true);assert.deepEqual(c.knows,['Ада']);
 assert(validEchoSource(c,r));
 assert(!validEchoSource({...c,quote:'Even silence in an empty room sometimes sounds like a promise.'},r));
 assert(!validEchoSource({...c,quote:'Я запомню этот день. '+quote},r));
});

test('review checklist: historical ring gift survives unknown fate without claiming current ownership',async()=>{
 const {memoryAction}=await import('../lib/memory-core.js');
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const quote='Bela gave Ada a silver ring.';
 const rows=[turn(quote),...Array.from({length:300},(_,i)=>row('A later scene without mention of the ring.',i+1,true))];
 const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
 let m={...emptyMemory(),mode:'chronicle'};
 m=await memoryAction(m,{type:'evidence-batch',origin:'model',from:1,to:1,items:[{kind:'genesis',message:1,quote,text:quote+' Ada still owns it.',category:'event',scope:'current'}]},refs,read);
 const c=m.candidates[0];
 m=await memoryAction(m,{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Gift is established, later fate unknown',replacement:quote,uncertainty:'Later fate is unknown.'}]},refs,read);
 assert.equal(m.facts.length,1);assert.equal(m.facts[0].kind,'genesis');
 assert.equal(m.facts[0].text,quote);assert.match(m.facts[0].uncertainty,/unknown/);
 assert.equal(m.facts.some(f=>f.kind==='anima'),false);
});

test('review checklist: a private real name is historical only; explicit public naming can propose a registry variant',async()=>{
 const {nominaMarkerCandidates,publicVariantProof}=await import('../lib/nomina.js');
 const entity={id:'lyra',en:'Lyra',ru:'Лира'};
 const hidden='Лира наедине сказала Орину: «Моё настоящее имя Элиана».';
 const publicQuote='Лира публично сказала всем: «Зовите меня Луна».';
 const marker=(quote,variant,extra)=>'NOMINA '+JSON.stringify({source:'self',canonical:'Лира',variant,giver:'Лира',giverRole:'speaker',quote,scope:'current',lang:'ru',...extra});
 const secret=turn(hidden,'They spoke.',[marker(hidden,'Элиана',{kind:'real-name',hidden:true,knows:['Лира','Орин']})]);
 const items=nominaMarkerCandidates([{message:1,row:secret}],[entity]);
 assert.equal(items.length,1);assert.equal(items[0].kind,'genesis');assert.equal(items[0].hidden,true);
 assert.deepEqual(items[0].knows,['Лира','Орин']);assert(!publicVariantProof(secret,entity,{lang:'ru',name:'Элиана',quote:hidden,giver:'Лира',giverRole:'speaker'}));
 const publicRow=turn(publicQuote,'Lyra addressed the group.',[marker(publicQuote,'Луна',{kind:'nickname',hidden:false,knows:[]})]);
 const proposals=nominaMarkerCandidates([{message:1,row:publicRow}],[entity]);
 assert(proposals.some(p=>p.kind==='entity'&&p.variantOnly));
 assert.equal(proposals.find(p=>p.kind==='entity').variants[0].name,'Луна');
});

test('review checklist: sequence alone does not create a causal link; explicit original relation can be reviewed',async()=>{
 const {memoryAction}=await import('../lib/memory-core.js');
 const {auditFingerprint,GRAPH_AUDIT_INSTRUCTION}=await import('../lib/astral-auditor.js');
 for(const explicit of [false,true]){
  const a='Ada left the room.',b=explicit?'Bela was upset because Ada left the room.':'Bela was upset.';
  const rows=[row('<ru>'+a+'</ru><en>'+a+'</en>',0),row('<ru>'+b+'</ru><en>Bela was upset.</en>',1)];
  const refs=rows.map(r=>r._memoryRef),read=async ref=>rows.find(r=>r._memoryRef.id===ref.id);
  let s={...emptyMemory(),mode:'chronicle',stableConfig:{enabled:true,living:true}};
  s=await memoryAction(s,{type:'evidence-batch',origin:'model',from:1,to:2,items:[a,b].map((text,i)=>({kind:'genesis',message:i+1,text,quote:text,category:'event',scope:'current'}))},refs,read);
  const [first,second]=s.candidates;
  const verdict=c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Supported'});
  const modelOutput=[verdict(first),{...verdict(second),...(explicit?{graphLink:{from:first.id,kind:'causes',quote:b}}:{})}];
  const reviewed=await memoryAction(s,{type:'evidence-audit',items:modelOutput},refs,read);
  assert.equal(reviewed.facts.length,2);assert.equal(reviewed.memoryLinks.length,explicit?1:0);
  if(explicit)assert.equal(reviewed.memoryLinks[0].proof.quote,b);
 }
 assert.match(GRAPH_AUDIT_INSTRUCTION,/original prose of this event directly establishes the relation/);
});

test('review checklist: NPC invitation cannot substitute for explicit player resolve',async()=>{
 const {playerMeaningCandidate}=await import('../lib/player-meaning.js');
 const invitation=turn('Bela asked Ada: "Will you come with us to protect the stranded crew?"');
 assert.equal(playerMeaningCandidate({message:1,row:invitation}),null);
 const user={...row('Ada looked up. "I promise to protect my friends." ',1,true),name:'Ada'};
 const c=playerMeaningCandidate({message:2,row:user},{message:1,row:invitation});
 assert(c);assert.equal(c.quote,'I promise to protect my friends.');assert.equal(c.kind,'genesis');
 assert.match(c.text,/not a confirmed outcome/);assert.deepEqual(c.knows,['Ada']);
 const ambiguous={...row('Ada wondered what to do. "Could we discuss it first?"',1,true),name:'Ada'};
 assert.equal(playerMeaningCandidate({message:2,row:ambiguous}),null);
});
