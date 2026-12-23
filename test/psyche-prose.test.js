import test from 'node:test';
import assert from 'node:assert/strict';
import {readPsycheAnnotations,PSYCHE_GENERATION_RULES,PSYCHE_RECAP_RULES} from '../lib/psyche-recap.js';
import {verifiedVolumePsyche,psycheSource} from '../lib/psyche-ledger.js';
import {mirrorIssue} from '../lib/psyche-mirror.js';
import {inspectRecaps} from '../lib/recap-diagnostics.js';
import {emptyMemory,memoryAction,projectMemory,recapEnvelope} from '../lib/memory-core.js';
import {buildAuxiliaryInput} from '../lib/memory-auxiliary.js';
const old='Private to Ada, she resolved to keep the letter.'.replaceAll(' ','\u2800');
const standard='INTERIOR [PRIVATE | owner: Ada | known: Ada]: Ada resolved to keep the letter.';
const row=(body,id='a')=>({mes:'<ru>She put the letter down.</ru><en><details closed><summary>recap</summary>\n'+body+'\n</details></en>',_memoryRef:{id,hash:'h'+id}});
const parse=r=>readPsycheAnnotations(r,recapEnvelope(r.mes));
test('Story and Chronicle share one parseable Psyche grammar',()=>{
 for(const prompt of [PSYCHE_GENERATION_RULES,PSYCHE_RECAP_RULES]){
  const examples=prompt.split('\n').filter(s=>/^(?:HIDDEN|INTERIOR) \[/.test(s));
  const expected=[['private','revealed'],['belief','withheld']];
  if(prompt===PSYCHE_GENERATION_RULES)expected.push(['belief','revealed'],['residue','revealed']);
  assert.deepEqual(parse(row(examples.join('\n'))).records.map(r=>[r.kind,r.readerVisibility]),expected);
 }
});
test('Recovered observations keep the literal span and owner without absorbing nearby prose',()=>{
 const r=row('At dusk.⠀'+old+'⠀Then Bea arrived. Internally, Bea suspected the seal was forged.');
 const before=JSON.stringify(r),{records}=parse(r);
 assert.deepEqual(records.map(x=>[x.owner,x.kind,x.readerVisibility]),[['Ada','private','unspecified'],['Bea','belief','unspecified']]);
 assert.deepEqual(records.map(x=>x.declaredAudience),[['Ada'],[]]);
 assert.equal(records[0].quote,old);assert.equal(records[0].text,'she resolved to keep the letter.');
 assert.ok(records.every(x=>x.hidden&&x.recovered&&x.sourceBasis==='recap'&&r.mes.includes(x.quote)));
 assert.match(mirrorIssue({quote:old},r),/Mirror/);
 assert.equal(JSON.stringify(r),before);
 assert.equal(parse(row('Privately wondering why, Ada asked Bea to stay; Bea left.')).records[0].text,'wondering why');
 const hidden=parse(row('HIDDEN (known only to Ada): Ada believed the seal was forged.')).records[0];
 assert.equal(hidden.readerVisibility,'withheld');assert.equal(hidden.kind,'belief');
 const repeat=parse(row(old+'\nPrivate to Ada: Ada resolved to keep the letter.\n'+standard)).records;
 assert.equal(repeat.length,1);assert.equal(repeat[0].quote,standard);
});
test('No ambiguous owners, quoted instructions, other speakers, non-recaps or hidden diagnostic content',async()=>{
 for(const body of ['Privately, she hoped for rain.','Privately, Ada and Bea hoped for rain.',
  'Private to Ada and Bea: They felt cold.','Private to Ada: Bea decided to leave.',
  'HIDDEN (known only to Ada): Bea decided to leave.','Private to the player: He resolved to stay.',
  '> '+old,'~~~\n'+old+'\n~~~','A letter read "One. '+old+'"','ECHO {"quote":"One. '+old+'"}',
  'Privately wondering why, she asked Ada.','Ada looked sad.','Private to Ada: She closed the door.']){
  assert.deepEqual(parse(row(body)).records,[],body);
 }
 for(const extra of [{is_user:true},{is_system:true},{extra:{excludeFromContext:true}},{mes:row(old).mes+' more'}])
  assert.deepEqual(parse({...row(old),...extra}).records,[]);
 const scan=await inspectRecaps(emptyMemory(),[row(old+'\nPrivate to Ada: Bea decided to leave.')],1);
 assert.equal(scan.psyche,1);assert.deepEqual(scan.issues.map(i=>i.code).sort(),['psyche-plain','psyche-recovered']);
 assert.doesNotMatch(JSON.stringify(scan),/Ada|Bea|letter/);
});
test('Chronicle automatically preserves recovered attribution without granting knowledge or creating facts',async()=>{
 const rows=[row(old),row('Internally, Bea wanted to leave.','tail')],refs=rows.map(r=>r._memoryRef);
 const read=async ref=>rows[refs.indexOf(ref)];
 const s={...emptyMemory(),mode:'chronicle',recent:1};
 const d=await memoryAction(s,{type:'volume-draft',from:1,to:1},refs,read);
 const out=await memoryAction(d,{type:'volume-generated-apply',id:d.draft.id,jobId:'test',text:'A meeting.',finish:'stop',bundledEvidence:{kind:'both',items:[],questions:[]}},refs,read);
 const [v]=out.volumes;assert.equal(v.psyche.schema,6);assert.equal(v.psyche.records.length,1);
 const [a]=v.psyche.records;assert.equal(a.quote,old);assert.equal(a.status,'attributed');assert.deepEqual(a.confirmedKnows,[]);
 assert.equal(out.candidates.length,0);assert.equal(out.facts.length,0);
 assert.equal(projectMemory(JSON.parse(JSON.stringify(out)),rows).psyche.attributed,1);
 const check=()=>verifiedVolumePsyche([{v,start:0,end:1}],rows,recapEnvelope);
 assert.equal(check().records.length,1);a.owner='Bea';assert.deepEqual(check().invalidVolumes,[v.id]);
 a.owner='Ada';rows[0].mes=row('Different answer.').mes;assert.deepEqual(check().invalidVolumes,[v.id]);
});
test('Earlier schemas replay unchanged beside newly recognised prose',()=>{
 const r=row(standard+'\n'+old),source=[r._memoryRef];
 for(const schema of [1,2,3,4,5]){
  const data=psycheSource(r,source[0],recapEnvelope,{schema,legacy:schema===1});
  const v={id:'v',source,psyche:{schema,...data}};
  const check=verifiedVolumePsyche([{v,start:0,end:1}],[r],recapEnvelope);
  assert.deepEqual(check.invalidVolumes,[]);assert.equal(check.records.length,schema===1?0:1);
  assert.ok(check.records.every(x=>!x.recovered));
 }
});
test('One volume request carries the same restricted fields in both source modes without the protected tail',async()=>{
 for(const originalVolumes of [true,false]){
  const r=row(old),draft={id:'d',source:[r._memoryRef]};
  const story={snapshot:async()=>({id:'s',revision:4,messages:2,rowIds:['a','b']}),memory:async()=>({memory:{volumes:[],questions:[],recent:1,draft,chronicleAux:{originalVolumes}}}),async *contextRows(){yield r;yield row('Private to Bea: She felt PROTECTED.','b')}};
  const x=await buildAuxiliaryInput(story,{story:'s',revision:4,kind:'chronicle',draftId:'d',includeEvidence:true,context:16000,maxOutput:1000});
  const payload=JSON.parse(x.messages[1].content),[record]=payload.records??payload;
  assert.equal(record.psycheAnnotations.length,1);
  const [a]=record.psycheAnnotations;
  assert.equal(a.owner,'Ada');assert.equal(a.kind,'private');assert.equal(a.sourceBasis,'recap');assert.equal(a.hidden,true);
  assert.equal(a.recovered,true);assert.doesNotMatch(x.messages[1].content,/PROTECTED/);
 }
});
test('Tight auxiliary budgets can drop redundant derived hints while retaining literal sources and explicit annotations',async()=>{
 const r=row(old+'\nHIDDEN [BELIEF | owner: Bea | known: Bea]: Bea suspected a forgery.'),draft={id:'d',source:[r._memoryRef]};
 const story={snapshot:async()=>({id:'s',revision:4,messages:2,rowIds:['a','b']}),memory:async()=>({memory:{volumes:[],questions:[],recent:1,draft,chronicleAux:{originalVolumes:true}}}),async *contextRows(){yield r}};
 const counter={local:true,method:'fixture',measure:async msgs=>msgs[1].content.includes('"recovered":true')?9000:500};
 const x=await buildAuxiliaryInput(story,{story:'s',revision:4,kind:'chronicle',draftId:'d',context:4096,maxOutput:1024},counter);
 assert.match(x.messages[1].content,/She put the letter down/);
 const [p]=JSON.parse(x.messages[1].content);
 assert.deepEqual(p.psycheAnnotations.map(a=>a.kind),['belief']);
 assert.equal(parse(r).records.length,2);
});
