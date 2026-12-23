import test from 'node:test';
import assert from 'node:assert/strict';
import {providerAdapter,providerBody,requestCompletion} from '../lib/gateway/index.js';
import {requestCompletion as legacyCompletion,sse} from '../lib/generation.js';
import {convertNative} from '../lib/gateway/native.js';

const messages=[{role:'system',content:'Scene context'},{role:'user',content:'Hello'}];
const base={model:'fixture',key:'fixture-key',url:new URL('https://example.invalid/api'),params:{temperature:0.8,top_p:0.9},geminiOptions:{},promptPostProcessing:'none',saveReasoning:true,stream:false};
const replies={
 openai:{model:'fixture',choices:[{message:{content:'Hello',reasoning_content:'thought'},finish_reason:'stop'}],usage:{prompt_tokens:4,completion_tokens:2}},
 gemini:{modelVersion:'fixture',candidates:[{content:{parts:[{text:'thought',thought:true},{text:'Hello'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:4,candidatesTokenCount:2}},
 anthropic:{model:'fixture',content:[{type:'thinking',thinking:'thought'},{type:'text',text:'Hello'}],stop_reason:'end_turn',usage:{input_tokens:4,output_tokens:2}},
};
const frames={
 openai:[{choices:[{delta:{content:'Hel'}}]},{choices:[{delta:{content:'lo'},finish_reason:'stop'}]}],
 gemini:[{candidates:[{content:{parts:[{text:'Hel'}]}}]},{candidates:[{content:{parts:[{text:'lo'}]},finishReason:'STOP'}]}],
 anthropic:[{type:'content_block_delta',delta:{type:'text_delta',text:'Hel'}},{type:'content_block_delta',delta:{type:'text_delta',text:'lo'}},{type:'message_delta',delta:{stop_reason:'end_turn'}},{type:'message_stop'}],
};
function mock(value,stream=false){
 const wire=[];
 return {wire,fetcher:async(url,options)=>{wire.push({url:String(url),...options});return new Response(stream?value.map(v=>'data: '+JSON.stringify(v)+'\n\n').join(''):JSON.stringify(value),{headers:{'content-type':stream?'text/event-stream':'application/json'}})}};
}
test('legacy generation exports resolve to gateway and unknown protocol fails closed',()=>{
 assert.equal(legacyCompletion,requestCompletion);assert.equal(typeof sse,'function');
 assert.equal(providerAdapter(),providerAdapter('openai'));
 assert.throws(()=>providerAdapter('unknown'),/Unsupported provider protocol/);
});
test('wire builders preserve protocol-specific shapes and do not mutate messages',()=>{
 const original=JSON.stringify(messages);
 const o=providerBody({...base,protocol:'openai'},messages,128);
 assert.deepEqual(o.messages,messages);assert.equal(o.max_tokens,128);
 const g=providerBody({...base,protocol:'gemini'},messages,128);
 assert.equal(g.contents[0].parts[0].text,'Hello');assert.equal(g.systemInstruction.parts[0].text,'Scene context');assert.equal(g.generationConfig.maxOutputTokens,128);
 const a=providerBody({...base,protocol:'anthropic'},messages,128);
 assert.equal(a.system,'Scene context');assert.equal(a.messages[0].content[0].text,'Hello');assert.equal(a.max_tokens,128);
 assert.equal(JSON.stringify(messages),original);
});
for(const protocol of Object.keys(replies)){
 test(protocol+' JSON result, usage and request headers',async()=>{
  const c={...base,protocol},events=[],usage=[],m=mock(replies[protocol]);
  const r=await requestCompletion(c,messages,128,new AbortController().signal,e=>events.push(e),m.fetcher,u=>usage.push(u));
  assert.equal(r.text,'Hello');assert.equal(r.reasoning,'thought');assert.equal(r.reportedModel,'same');
  assert.equal(r.usage.prompt_tokens,4);assert.equal(usage.at(-1).completion_tokens,2);
  assert.deepEqual(events,[{type:'delta',text:'Hello'}]);assert.equal(m.wire.length,1);
  assert.equal(m.wire[0].headers.Authorization,'Bearer fixture-key');assert.equal(m.wire[0].redirect,'error');
  if(protocol==='gemini')assert.equal(m.wire[0].headers['x-goog-api-key'],'fixture-key');
  if(protocol==='anthropic')assert.equal(m.wire[0].headers['anthropic-version'],'2023-06-01');
 });
 test(protocol+' streaming sends distinct chunks and returns complete text',async()=>{
  const c={...base,protocol,stream:true},events=[],m=mock(frames[protocol],true);
  const r=await requestCompletion(c,messages,128,new AbortController().signal,e=>events.push(e),m.fetcher);
  assert.equal(r.text,'Hello');assert.deepEqual(events.map(e=>e.text),['Hel','lo']);
  assert.equal(m.wire[0].headers.Accept,'text/event-stream');
 });
}
test('structured provider outcomes remain errors, with no retry',async()=>{
 for(const [protocol,value,expected] of [
  ['openai',{choices:[{message:{refusal:'Unavailable'},finish_reason:'stop'}]},'structured_refusal'],
  ['gemini',{promptFeedback:{blockReason:'SAFETY'}},'provider_block'],
  ['anthropic',{stop_reason:'refusal',content:[]},'provider_block'],
  ['openai',{choices:[{message:{content:''},finish_reason:'stop'}]},'empty_response'],
 ]){
  const m=mock(value);
  await assert.rejects(requestCompletion({...base,protocol},messages,128,new AbortController().signal,()=>{},m.fetcher),e=>e.providerOutcome===expected);
  assert.equal(m.wire.length,1);
 }
});
test('already aborted request never reaches the provider',async()=>{
 const controller=new AbortController();controller.abort();
 let calls=0;
 await assert.rejects(requestCompletion({...base,protocol:'openai'},messages,128,controller.signal,()=>{},async()=>{calls++;throw Error('Unexpected fetch')}));
 assert.equal(calls,0);
});

test('pinned original native converters preserve explicit role and media boundary',()=>{
 const rows=[{role:'system',content:'context'},{role:'user',content:'first'},{role:'user',content:'second'},{role:'assistant',content:'answer'}],source=JSON.stringify(rows);
 assert.deepEqual(convertNative({protocol:'gemini',model:'fixture'},rows),{gem:true,system:['context'],turns:[{role:'user',parts:[{text:'first\n\nsecond'}]},{role:'model',parts:[{text:'answer'}]}]});
 assert.deepEqual(convertNative({protocol:'anthropic',model:'fixture'},rows),{gem:false,system:['context'],turns:[{role:'user',content:[{type:'text',text:'first'},{type:'text',text:'second'}]},{role:'assistant',content:[{type:'text',text:'answer'}]}]});
 assert.equal(JSON.stringify(rows),source);
 for(const protocol of ['gemini','anthropic']){
  const c={protocol,model:'fixture'};
  assert.throws(()=>convertNative(c,[{role:'user',content:'hello'},{role:'system',content:'later'}]),/interleaved system roles/);
  assert(JSON.stringify(convertNative({...c,adaptSystem:true},[{role:'user',content:'hello'},{role:'system',content:'later'}])).includes('[System instruction]'));
  assert.throws(()=>convertNative(c,[{role:'user',content:[{type:'image_url',image_url:{url:'https://example.invalid/a.png'}}]}]),/Unsupported inline media/);
  assert(JSON.stringify(convertNative(c,[{role:'user',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]}])).includes('AA=='));
  assert.throws(()=>convertNative(c,[{role:'system',content:'only'}]),/requires a conversation/);
 }
 assert.equal(convertNative({protocol:'gemini',model:'gemini-3.8-flash'},rows).turns.at(-1).role,'model');
 assert(convertNative({protocol:'anthropic',model:'fixture'},[{role:'user',content:'hi'},{role:'assistant',content:[{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]},{role:'assistant',content:'next'}]).turns.some(t=>t.role==='user'&&t.content.some(p=>p.type==='image')));
});

test('native Gemini conversion retains the order of text and images across merged turns',()=>{
 const image={type:'image_url',image_url:{url:'data:image/png;base64,AA=='}};
 const rows=[{role:'user',content:[{type:'text',text:'before'},image]},{role:'user',content:'after'}];
 const v=convertNative({protocol:'gemini',model:'fixture'},rows);
 assert.deepEqual(v.turns,[{role:'user',parts:[{text:'before'},{inlineData:{mimeType:'image/png',data:'AA=='}},{text:'after'}]}]);
});
for(const protocol of ['gemini','anthropic']){
 test(protocol+' incomplete native SSE is not accepted',async()=>{
  const c={...base,protocol,stream:true},m=mock(frames[protocol].slice(0,1),true);
  await assert.rejects(requestCompletion(c,messages,128,new AbortController().signal,()=>{},m.fetcher),/Stream ended before completion/);
  assert.equal(m.wire.length,1);
 });
 test(protocol+' malformed native JSON does not trigger retry',async()=>{
  let calls=0;
  await assert.rejects(requestCompletion({...base,protocol},messages,128,new AbortController().signal,()=>{},async()=>{calls++;return new Response('{invalid',{headers:{'Content-Type':'application/json'}})}),/Invalid provider JSON/);
  assert.equal(calls,1);
 });
}

test('empty response diagnostics retain counts without exposing reasoning or alternate text',async()=>{
 const m=mock({choices:[{message:{content:'',reasoning_content:'private thought',text:'private alternate'},finish_reason:'length'}],usage:{completion_tokens:16,completion_tokens_details:{reasoning_tokens:16}}});
 await assert.rejects(requestCompletion({...base,protocol:'openai',saveReasoning:false},messages,16384,new AbortController().signal,()=>{},m.fetcher),err=>{
  assert.equal(err.providerOutcome,'empty_response');assert.equal(err.providerDiagnostic.finish,'length');assert.equal(err.providerDiagnostic.reasoningChars,15);assert.equal(err.providerDiagnostic.alternateTextChars,17);assert(!JSON.stringify(err.providerDiagnostic).includes('private'));return true;
 });assert.equal(m.wire.length,1);
});
