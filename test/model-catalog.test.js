import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverModels,resolveModelEndpoint,normalizeBase} from '../lib/model-catalog.js';
import {connection,requestCompletion} from '../lib/generation.js';
const base='https://proxy.example',body={endpoint:base,key:'fixture',mode:'proxy'};
test('multi-route discovery, unique route identity, no foreign origins or generation calls',async()=>{
 const calls=[];const v=await discoverModels(body,new AbortController().signal,async(url,o)=>{
  calls.push([String(url),o]);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(new URL(url).origin,base);
  if(String(url).endsWith('/status')){assert(!o.headers.Authorization);return new Response('<a href="/proxy/custom/v1/models">route</a><a href="https://other.invalid/proxy/foreign">x</a>')}
  if(String(url).includes('/proxy/google-ai/v1beta/models'))return Response.json({models:[{name:'models/gemini-test',displayName:'Gemini Test',supportedGenerationMethods:['generateContent']}]});
  if(/\/proxy\/(?:moonshot|custom)\/v1\/models$/.test(String(url)))return Response.json({data:[{id:'same',name:'Same ID'}]});
  return new Response('',{status:404});
 });
 assert.equal(v.models.length,3);assert.equal(new Set(v.models.map(m=>m.key)).size,3);
 const gem=v.models.find(x=>x.protocol==='gemini');assert.equal(gem.id,'gemini-test');assert.equal(gem.base,base+'/proxy/google-ai/v1beta');
 assert(calls.every(([url])=>!url.includes('chat/completions')));
 const config={endpoint:base,key:'fixture',model:gem.id,selection:gem,discoveryMode:'proxy'};
 assert.equal(connection(config).url.href,base+'/proxy/google-ai/v1beta/models/gemini-test:streamGenerateContent?alt=sse');
 assert.throws(()=>resolveModelEndpoint({...config,selection:{...gem,base:'https://other.invalid/v1beta'}}));
 assert.equal(normalizeBase(base+'/proxy/google-ai/v1','auto').base,base);
});
test('direct API preserves custom prefix',async()=>{
 const v=await discoverModels({endpoint:base+'/api/v1',key:'fixture',mode:'direct'},new AbortController().signal,async(url)=>{assert.equal(url,base+'/api/v1/models');return Response.json({data:[{id:'m'}]})});
 assert.equal(v.models.length,1);assert.equal(connection({endpoint:base+'/api/v1',key:'fixture',model:'m',selection:v.models[0],discoveryMode:'direct'}).url.href,base+'/api/v1/chat/completions');
});
test('native Gemini role adaptation is explicit; usage and thought parts separate',async()=>{
 const model='gemini-test',selection={id:model,base:base+'/proxy/google-ai/v1beta',protocol:'gemini'};
 const c=connection({endpoint:base,model,selection,discoveryMode:'proxy',key:'fixture',stream:false});
 const messages=[{role:'system',content:'Leading'},{role:'user',content:'Hello'},{role:'system',content:'Late'}],signal=new AbortController().signal;
 let calls=0;const mock=async(url,o)=>{calls++;assert.equal(o.headers['x-goog-api-key'],'fixture');const b=JSON.parse(o.body);assert.equal(b.systemInstruction.parts[0].text,'Leading');assert.equal(b.contents[0].parts[0].text,'Hello\n\n[System instruction]\nLate\n[/System instruction]');return Response.json({candidates:[{content:{parts:[{text:'thought',thought:true},{text:'Answer'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:11,candidatesTokenCount:4,cachedContentTokenCount:3}})};
 await assert.rejects(requestCompletion(c,messages,50,signal,()=>{},mock),/system roles/);assert.equal(calls,0);
 const v=await requestCompletion({...c,adaptSystem:true},messages,50,signal,()=>{},mock);assert.equal(v.text,'Answer');assert.equal(v.reasoning,'thought');assert.equal(v.usage.cached_tokens,3);
});
test('native Anthropic uses messages endpoint and mapped usage',async()=>{
 const c=connection({endpoint:base,model:'claude-test',key:'fixture',stream:false,discoveryMode:'proxy',selection:{id:'claude-test',base:base+'/proxy/anthropic/v1',protocol:'anthropic'}});
 const v=await requestCompletion(c,[{role:'system',content:'System'},{role:'user',content:'User'}],50,new AbortController().signal,()=>{},async(url,o)=>{assert.equal(url.href,base+'/proxy/anthropic/v1/messages');assert.equal(o.headers['anthropic-version'],'2023-06-01');return Response.json({content:[{type:'text',text:'Hi'}],stop_reason:'end_turn',usage:{input_tokens:10,output_tokens:2}})});assert.equal(v.text,'Hi');assert.equal(v.usage.prompt_tokens,10);
});

test('Google AI exposes both protocol routes for the same model without switching the saved choice',async()=>{
 const model='gemini-test',calls=[];
 const result=await discoverModels({...body,endpoint:base+'/proxy/google-ai'},new AbortController().signal,async(url,options)=>{
  calls.push(String(url));assert.equal(options.method,'GET');
  if(String(url)===base+'/proxy/google-ai/v1/models')return Response.json({data:[{id:model}]});
  if(String(url)===base+'/proxy/google-ai/v1beta/models')return Response.json({models:[{name:'models/'+model,supportedGenerationMethods:['generateContent']}]});
  return new Response('',{status:404});
 });
 const choices=result.models.filter(m=>m.id===model);
 assert.equal(choices.length,2);assert.equal(new Set(choices.map(m=>m.key)).size,2);
 for(const choice of choices){
  const config=connection({endpoint:base+'/proxy/google-ai',discoveryMode:'proxy',model,key:'fixture',selection:choice,stream:false});
  assert.equal(config.protocol,choice.protocol);
  assert.equal(config.url.href,choice.protocol==='gemini'?base+'/proxy/google-ai/v1beta/models/'+model+':generateContent':base+'/proxy/google-ai/v1/chat/completions');
 }
 assert(calls.includes(base+'/proxy/google-ai/v1beta/models'));
});

test('a gateway with a stuck response-body cancellation cannot hold model discovery open',async()=>{
 const cancelNever=()=>new Response(new ReadableStream({cancel(){return new Promise(()=>{})}}),{status:503});
 const r=await Promise.race([discoverModels({...body,mode:'direct'},new AbortController().signal,async()=>cancelNever()),new Promise((_,reject)=>setTimeout(()=>reject(Error('catalog remained locked by response cancellation')),250))]);
 assert.deepEqual(r.models,[]);assert(r.errors.length);
});
