import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAuxiliaryInput,createMemoryAuxiliary} from '../lib/memory-auxiliary.js';
const ref={id:'a',hash:'h'};
const draft={id:'d',source:[ref]};
const narrative={snapshot:async()=>({id:'s',revision:4,messages:2,rowIds:['a','b']}),memory:async()=>({memory:{volumes:[],questions:[],recent:1,draft,summaryDraft:draft}}),async *contextRows(){yield {mes:'<ru>LONG BODY</ru><en>SHORT RECAP</en>',_memoryRef:ref};yield {mes:'PROTECTED SECRET',_memoryRef:{id:'b',hash:'j'}}}};
const body={story:'s',revision:4,kind:'summary',draftId:'d',context:10000,maxOutput:1000,connection:{endpoint:'https://example.test/v1',model:'gpt-5',key:'test-key',verbosity:'high',webSearch:true,media:true,requestReasoning:true}};
test('auxiliary uses exact selected source, excludes protected tail, and rejects invalid budgets',async()=>{
 const x=await buildAuxiliaryInput(narrative,body);assert.match(x.messages[1].content,/SHORT RECAP/);assert.doesNotMatch(x.messages[1].content,/LONG BODY|PROTECTED SECRET/);
 await assert.rejects(buildAuxiliaryInput(narrative,{...body,revision:3}),e=>e.status===409);
 await assert.rejects(buildAuxiliaryInput(narrative,{...body,context:1024,maxOutput:1000}),e=>e.status===422);
});
test('auxiliary provider returns review text without any narrative writes',async()=>{
 let calls=0;
 const generate=createMemoryAuxiliary(narrative,null,async(url,options)=>{calls++;const payload=JSON.parse(options.body);assert.equal(payload.stream,false);assert.equal(payload.verbosity,undefined);assert.equal(payload.tools,undefined);assert.equal(payload.max_tokens,1000);return Response.json({model:'test-model',choices:[{message:{content:'REVIEW TEXT'},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:10}})});
 const r=await generate(body,new AbortController().signal);assert.equal(r.text,'REVIEW TEXT');assert.equal(r.draftId,'d');assert.equal(calls,1);
});

test('auxiliary normalizes selected source before token measurement without touching stored row',async()=>{
 const raw='<ru>Длинный\u2800текст.</ru><en>SHORT\u2800RECAP</en>';
 const n={...narrative,async *contextRows(){yield {mes:raw,_memoryRef:ref};yield {mes:'PROTECTED SECRET',_memoryRef:{id:'b',hash:'j'}}}};
 let measured=false;
 const counter={local:true,method:'fixture',measure:async messages=>{assert(!messages[1].content.includes('\u2800'));measured=true;return 100;}};
 const x=await buildAuxiliaryInput(n,body,counter);
 assert(measured);assert.match(x.messages[1].content,/SHORT RECAP/);
 assert(raw.includes('\u2800'));
});

test('combined Chronicle labels recap source and does not require absent original wording',async()=>{
 const {combinedInstruction}=await import('../lib/chronicle-evidence.js');
 const x=await buildAuxiliaryInput(narrative,{...body,kind:'chronicle',includeEvidence:true});
 const record=JSON.parse(x.messages[1].content)[0];
 assert.equal(record.sourceKind,'recap');
 assert.equal(record.text,'SHORT RECAP');
 assert.match(combinedInstruction('both'),/source locator/);
});

test('combined Chronicle recap input carries bounded original dialogue separately from recap',async()=>{
 const raw='<ru>"Я⠀бы⠀выбрала⠀рябину."</ru><en>She preferred the rowan.</en>';
 const n={...narrative,async *contextRows(){yield {mes:raw,_memoryRef:ref};yield {mes:'PROTECTED SECRET',_memoryRef:{id:'b',hash:'j'}}}};
 const x=await buildAuxiliaryInput(n,{...body,kind:'chronicle',includeEvidence:true,context:100000});
 const record=JSON.parse(x.messages[1].content)[0];
 assert.equal(record.text,'She preferred the rowan.');
 assert.deepEqual(record.originalDialogueHints,['Я бы выбрала рябину.']);
 assert.equal(record.sourceKind,'recap');
 assert(raw.includes('\u2800'));
});

test('Chronicle recap-only source retains literal unquoted written diary hints without replacing the recap',async()=>{
 const quote='Свет⠀за окном напомнил мне тепло прежних дней.';
 const raw='<ru>Ада раскрыла блокнот.\n[DIARY]\n{diary|Tomorrow|'+quote+'|Home|А.}\nАда закрыла блокнот.</ru><en>Ada wrote a private diary.</en>';
 const n={...narrative,async *contextRows(){yield {mes:raw,_memoryRef:ref};yield {mes:'PROTECTED SECRET',_memoryRef:{id:'b',hash:'j'}}}};
 const x=await buildAuxiliaryInput(n,{...body,kind:'chronicle',includeEvidence:true});
 const [source]=JSON.parse(x.messages[1].content);assert.equal(source.text,'Ada wrote a private diary.');assert.deepEqual(source.originalDialogueHints,[quote.replaceAll('⠀',' ')]);
});

test('combined Chronicle supplies legacy outcome locators to the existing evidence pass, not as approved facts',async()=>{
 const outcome='Ada delivered the map to Bea.';
 const raw='<ru>'+outcome+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([{op:'DONE',id:'deliver_map',outcome}])+'-->\n<en><details closed><summary>recap</summary>'+outcome+'</details></en>';
 const n={...narrative,async *contextRows(){yield {mes:raw,_memoryRef:ref};yield {mes:'PROTECTED SECRET',_memoryRef:{id:'b',hash:'j'}}}};
 const x=await buildAuxiliaryInput(n,{...body,kind:'chronicle',includeEvidence:true});
 const [r]=JSON.parse(x.messages[1].content);
 assert.deepEqual(r.obligationOutcomeHints,[{id:'deliver_map',operation:'DONE',outcome}]);assert.equal(r.text,outcome);
 const y=await buildAuxiliaryInput(n,{...body,kind:'chronicle',includeEvidence:false});assert.equal(JSON.parse(y.messages[1].content)[0].obligationOutcomeHints,undefined);
});

test('auxiliary fallback uses its advertised estimator and reserves the same headroom without a native tokenizer',async()=>{
 const {auxiliaryTokenBudget,approximateAuxMeasure,APPROXIMATE_AUX_METHOD}=await import('../lib/auxiliary-token-budget.js');
 const counter=await auxiliaryTokenBudget('gemini-4-helium',{createClient:()=>({async budget(){return {status:'unavailable'}},close(){}})});
 try{
  const text='Обычное предложение из истории. '.repeat(130);
  const n={...narrative,async *contextRows(){yield {mes:text,is_user:true,_memoryRef:ref};yield {mes:'PROTECTED SECRET',_memoryRef:{id:'b',hash:'j'}}}};
  const x=await buildAuxiliaryInput(n,{...body,context:10000},counter);
  assert.equal(x.budget.estimated,approximateAuxMeasure(x.messages));assert.equal(x.budget.method,APPROXIMATE_AUX_METHOD);assert.equal(x.budget.safety,1128);
  assert.equal(JSON.parse(x.messages[1].content)[0].text,text);
  // One source may not be clipped merely to fit a truly insufficient context.
  await assert.rejects(buildAuxiliaryInput(n,{...body,context:4096},counter),e=>e.status===422&&e.message.includes('Approximate UTF-8 bytes / 3'));
 }finally{counter.close()}
});
