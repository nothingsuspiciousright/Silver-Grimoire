import test from 'node:test';
import assert from 'node:assert/strict';
import {candidateRules} from '../lib/candidate-contract.js';
import {EVIDENCE_START,EVIDENCE_END,combinedInstruction,splitCombined} from '../lib/chronicle-evidence.js';
import {buildEvidenceInput,parseEvidenceResponse} from '../lib/evidence-service.js';
import {emptyMemory,memoryAction,recapEnvelope} from '../lib/memory-core.js';
import {readPsycheAnnotations} from '../lib/psyche-recap.js';
import {collectVolumePsyche,psycheSource,verifiedVolumePsyche} from '../lib/psyche-ledger.js';

const quote='Ada⠀kept the letter.';
const row=body=>({mes:'<ru>'+quote+'</ru><en><details closed><summary>recap</summary>\n'+body+'\n</details></en>',_memoryRef:{id:'a',hash:'ha'}});
const fact={type:'Fact',message_id:'#1',source_quote:quote,statement:'Ada kept the letter.',category:'Item',scope:'Main',known_by:[],is_hidden:false};
const appendix=v=>splitCombined(['Volume',EVIDENCE_START,'\x60\x60\x60json',JSON.stringify(v),'\x60\x60\x60',EVIDENCE_END].join('\n'));
test('Same candidate templates in volume and separate requests for every mode',async()=>{
 const story={snapshot:async()=>({id:'s',revision:2,messages:1,rowIds:['a']}),memory:async()=>({memory:emptyMemory()}),async *contextRows(){yield row('A letter.')}};
 for(const kind of ['both','genesis','anima']){
  const input=await buildEvidenceInput(story,{story:'s',revision:2,from:1,to:1,kind,context:100000,maxOutput:1500});
  for(const prompt of [input.messages[0].content,combinedInstruction(kind)]){
   assert.ok(prompt.includes(candidateRules(kind)));
   assert.match(prompt,/hidden:false ALWAYS has knows:\[\]/);
   assert.equal(prompt.includes('Genesis slot='),kind!=='anima');
   assert.equal(prompt.includes('Psychology: "<named NPC>'),kind!=='genesis');
  }
 }
});
test('Both decoders preserve source blanks and normalize a closed set of variants',()=>{
 const state={...fact,type:'state',category:'Psychology',state_key:'condition:psyche:ada:trust',known_by:['Ada'],source_mode:'Belief',statement:'Ada suspected forgery.'};
 const data={candidates:[fact,state],questions:[{messageId:'m1',question:'Where was the letter?'}]};
 const parsed=parseEvidenceResponse(JSON.stringify(data));
 assert.deepEqual(appendix(data).evidence,parsed);
 assert.deepEqual(parsed.items[0],{kind:'genesis',message:1,quote,text:fact.statement,category:'object',scope:'current',slot:'',due:'',hidden:false,knows:[]});
 assert.deepEqual(parsed.items[1],{kind:'anima',message:1,quote,text:state.statement,category:'condition',scope:'current',slot:state.state_key,due:'',hidden:true,knows:['Ada'],sourceMode:'belief'});
 assert.deepEqual(parsed.questions,[{message:1,text:data.questions[0].question}]);
 assert.equal(appendix({items:[{...fact,known_by:['Bea']}],questions:[]}).evidence.items[0].hidden,true);
});
test('Bad optional names and questions cannot erase neighboring proposals',()=>{
 const name={messageId:'#1',english:'Ada',russian:'Ада',quote:'Ada',ru_quote:'Ада'};
 const data={items:[fact],questions:[null,{message:1,text:'Where?'}],nomina:[null,name]};
 const {evidence}=appendix(data);
 assert.equal(evidence.items[0].text,fact.statement);
 assert.deepEqual(evidence.names[1],{message:1,en:'Ada',ru:'Ада',quote:'Ada',ruQuote:'Ада'});
 assert.deepEqual(evidence.names,parseEvidenceResponse(JSON.stringify({names:data.nomina}),{nomina:true}).items);
 assert.equal(evidence.questions[0].text,undefined);
 assert.equal(evidence.questions[1].text,'Where?');
 for(const bad of [{items:[],candidates:[fact]},{items:Array(41).fill(fact)},{items:[{kind:'entity'}]}]){
  const result=appendix({questions:[],...bad});
  assert.equal(result.text,'Volume');assert.equal(result.evidence,null);
 }
});
test('Format conflicts do not become public claims or disable exact-source checks',async()=>{
 const r=row('A letter.');
 const invalid=[{hidden:true},{category:'psychology'},{scope:'made-up'},{type:'state'},{is_hidden:'maybe'},{knows:['Ada']},{statement:'First\nSecond'},{permission:true}];
 const {items}=parseEvidenceResponse(JSON.stringify({items:[fact,...invalid.map(x=>({...fact,...x})),{...fact,source_quote:'Invented text.'}]}));
 for(const x of items.slice(1,-1)){assert.ok(x.formatIssue);assert.equal(x.text,undefined)}
 const out=await memoryAction({...emptyMemory(),mode:'chronicle'},{type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items},[r._memoryRef],async()=>r);
 assert.equal(out.candidates.length,1);assert.equal(out.candidates[0].quote,quote);
 assert.equal(out.facts.length,0);
 assert.equal(out.evidenceChecks[0].extractionResults.filter(x=>x.status==='rejected').length,invalid.length+1);
});
const parse=body=>{const r=row(body);return readPsycheAnnotations(r,recapEnvelope(r.mes),{diagnostics:true})};
test('Private variants preserve attribution, exact source and uncertainty with no disclosure',()=>{
 const belief='Ada⠀privately⠀guessed⠀the⠀letter⠀was⠀lost.';
 const body=['At dusk, '+belief+' Bea left.','Private thought (Bea): felt worried about the seal.',
 'hidden [belief | owner=Ada | known_by=none]: Ada believed the seal was false.',
 'Bea nodded calmly, privately agreeing the letter was lost—then left.',
 'Glancing away while privately struck by the seal, Ada mentioned the letter.',
 'Privately, Bea guessed it was late.'].join('\n');
 const {records,warnings}=parse(body);
 assert.deepEqual(records.map(r=>[r.owner,r.kind]),[['Ada','belief'],['Bea','private'],['Ada','belief'],['Bea','private'],['Ada','private'],['Bea','belief']]);
 assert.equal(records[0].quote,belief);
 assert.equal(records[2].readerVisibility,'withheld');
 assert.equal(records[3].text,'agreeing the letter was lost');
 assert.ok(records.every(r=>r.hidden&&r.recovered&&r.variant&&!r.declaredAudience.length&&body.includes(r.quote)));
 assert.ok(warnings.every(w=>w.code==='psyche-recovered'));
 assert.equal(parse(belief+'\nHIDDEN [BELIEF | owner: Ada | known: none]: Ada guessed the letter was lost.').records.length,1);
});
test('Variants skip pronouns, multiple owners, examples and unsupported labels',()=>{
 for(const body of ['He privately guessed it was late.','Ada and Bea privately guessed it was late.','Ada, Bea privately guessed it was late.',
 'Private thought (Ada): Bea felt worried.','hidden [belief | owner=Ada | known_by=none]: Bea suspected a forgery.','Ada privately closed the door.','Ada told Bea that she privately hoped for rain.',
 'hidden [belief | owner=Ada | known_by=everyone]: Ada suspected forgery.',
 'ECHO {"quote":"Ada privately guessed wrong."}','~~~\nAda privately guessed wrong.\n~~~','"Ada privately guessed wrong."']){
  assert.deepEqual(parse(body).records,[],body);
 }
});
test('Earlier schema 6 ledger authenticates before source-only recovery, without rewriting the original',async()=>{
 const r=row('Private to Bea, she felt cold.\nAda privately guessed the letter was lost.'),source=[r._memoryRef];
 const old={schema:6,...psycheSource(r,source[0],recapEnvelope,{schema:6})};
 const fresh=await collectVolumePsyche(source,async()=>r,recapEnvelope);
 assert.equal(fresh.schema,7);assert.equal(old.records.length,1);assert.equal(fresh.records.length,2);
 const original=structuredClone(r);
 for(const psyche of [old,fresh]){
  const v={id:'v',source,psyche},before=structuredClone(v);
  const check=verifiedVolumePsyche([{v,start:0,end:1}],[r],recapEnvelope);
  assert.deepEqual(check.invalidVolumes,[]);
  // The old parser authenticates the stored record before the current
  // parser can recover the second exact source declaration. No new authority.
  assert.equal(check.records.length,2);
  assert.deepEqual(check.recoveredVolumes??[],psyche===old?['v']:[]);
  assert.deepEqual(check.records.map(x=>x.id),fresh.records.map(x=>x.id));
  assert.ok(check.records.every(x=>x.status==='attributed'&&!x.confirmedKnows.length&&r.mes.includes(x.quote)));
  assert.deepEqual(v,before);assert.deepEqual(r,original);
 }
 const corrupt={...old,records:old.records.map(x=>({...x,text:'Invented claim.'}))};
 const v={id:'bad',source,psyche:corrupt},bad=verifiedVolumePsyche([{v,start:0,end:1}],[r],recapEnvelope);
 assert.deepEqual(bad.invalidVolumes,['bad']);assert.deepEqual(bad.records,[]);
});
