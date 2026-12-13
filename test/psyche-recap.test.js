import test from 'node:test';
import assert from 'node:assert/strict';
import {readPsycheAnnotations} from '../lib/psyche-recap.js';
import {recapEnvelope} from '../lib/memory-core.js';
import {buildAuxiliaryInput} from '../lib/memory-auxiliary.js';
const privateLine='HIDDEN [PRIVATE | owner: Al | known: Al]: Felt jealousy; suppressed an impulse to break the cup.';
const belief='HIDDEN [BELIEF | owner: Al | known: Al]: Suspected Edward was happier in Munich.';
const residue='RESIDUE [owner: Edward | known: Edward, Al]: The cup recalled their first winter.';
const unknown='UNRESOLVED [subject: Edward’s smile]: Its cause had not been established.';
const make=(body,extra={})=>({mes:'<ru>'+privateLine+'</ru><en><details closed><summary>recap</summary>\n'+body+'\n</details></en>',...extra});
const parse=row=>readPsycheAnnotations(row,recapEnvelope(row.mes));
test('Psyche parses attributed deltas, preserves raw evidence and does not conflate beliefs with fact',()=>{
 const row=make([privateLine.replace(/ /g,'\u2800'),belief,residue,unknown,'UPDATE [subject: the cup]: The association changed.'].join('\n'));
 const {records,warnings}=parse(row);assert.equal(warnings.length,0);assert.deepEqual(records.map(x=>x.kind),['private','belief','residue','unresolved','update']);
 assert.equal(records[0].quote,privateLine.replace(/ /g,'\u2800'));assert.equal(records[0].sourceBasis,'recap');assert.deepEqual(records[0].declaredAudience,['Al']);assert.equal(records[1].hidden,true);assert.equal(records[2].hidden,false);assert.deepEqual(records[2].declaredAudience,['Edward','Al']);assert.equal(records[3].subject,'Edward’s smile');
});
test('only eligible complete recaps; quoted/fenced imitations and malformed metadata are not records',()=>{
 const row=make(['> '+privateLine,'~~~',privateLine,'~~~','HIDDEN [PRIVATE | owner: | known: Al]: dubious',unknown].join('\n'));
 assert.equal(parse(row).records.length,1);assert.equal(parse(row).warnings.length,1);
 for(const extra of [{is_user:true},{is_system:true},{extra:{excludeFromContext:true}}])assert.deepEqual(parse({...row,...extra}).records,[]);
 assert.deepEqual(parse({mes:row.mes.replace('</en>','')}).records,[]);
 assert.deepEqual(parse({mes:row.mes+' trailing prose'}).records,[]);
 assert.deepEqual(parse({mes:'<ru>'+privateLine+'</ru><en>ordinary recap</en>'}).records,[]);
});
test('original Chronicle source keeps Psyche excerpts attributed to recap, with no protected-tail leakage',async()=>{
 const ref={id:'a',hash:'h'},draft={id:'d',source:[ref]};
 const story={snapshot:async()=>({id:'s',revision:4,messages:2,rowIds:['a','b']}),memory:async()=>({memory:{recent:1,draft,chronicleAux:{originalVolumes:true}}}),async *contextRows(){yield make(belief,{_memoryRef:ref});yield make('HIDDEN [PRIVATE | owner: Tail | known: Tail]: PROTECTED',{_memoryRef:{id:'b',hash:'j'}})}};
 const x=await buildAuxiliaryInput(story,{story:'s',revision:4,kind:'chronicle',draftId:'d',context:10000,maxOutput:1000});
 const packet=JSON.parse(x.messages[1].content);const records=Array.isArray(packet)?packet:packet.records;
 assert.equal(records.length,1);assert.equal(records[0].sourceKind,'original');assert.ok(!records[0].text.includes(belief));assert.equal(records[0].psycheAnnotations[0].quote,belief);assert.equal(records[0].psycheAnnotations[0].sourceBasis,'recap');assert.match(x.messages[0].content,/not original-prose evidence/);assert.doesNotMatch(x.messages[1].content,/PROTECTED/);
});

test('Reader Veil separates revealed interiority, declared secrets and character permissions',()=>{
 const row={mes:'<ru>He disliked the letter.</ru><en><details closed><summary>recap</summary>\n'+[
  'INTERIOR [PRIVATE | owner: Ada | known: Ada]: He disliked the letter.',
  'HIDDEN [BELIEF | owner: Ada | known: Ada]: Suspected a different sender.',
  'HIDDEN [PRIVATE | owner: Ada | known: Ada]: He disliked the letter.',
  'INTERIOR [RESIDUE | owner: Bea | known: none]: The coat recalled winter.'
 ].join('\n')+'\n</details></en>'};
 const {records,warnings}=parse(row);assert.equal(warnings.length,0);
 assert.deepEqual(records.map(x=>x.readerVisibility),['revealed','withheld','revealed','revealed']);
 assert.deepEqual(records.map(x=>x.visibilityBasis),['declared','declared','literal-match','declared']);
 assert.ok(records.every(x=>x.hidden===true));
 assert.deepEqual(records[3].declaredAudience,[]);
 const legacy=readPsycheAnnotations(row,recapEnvelope(row.mes),{legacy:true});
 assert.equal(legacy.records.length,2);assert.ok(legacy.records.every(x=>x.readerVisibility===undefined));
});
