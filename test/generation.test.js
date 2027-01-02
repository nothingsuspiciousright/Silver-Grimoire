import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {connection,auxiliaryConnection,requestCompletion,createGeneration,createMemoryDelivery,confirmMemoryDelivery} from '../lib/generation.js';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createIdentity} from '../lib/identity-store.js';
import {createSpectrum} from '../lib/spectrum-store.js';
import {createRecoveryVault} from '../lib/recovery-vault.js';
const config={endpoint:'https://example.invalid/v1',model:'mock-model',key:'test-key',stream:true,usage:true};
const signal=()=>new AbortController().signal;
function streamResponse(events){
 const bytes=new TextEncoder().encode(events.join(''));return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.slice(i,i+7));c.close()}}),{headers:{'content-type':'text/event-stream'}});
}
const event=v=>'data: '+JSON.stringify(v)+'\r\n\r\n';
const success=()=>streamResponse([event({model:'mock-returned',choices:[{delta:{content:'Привет '}}]}),event({choices:[{delta:{content:'мир',reasoning_content:'fixture'},finish_reason:'stop'}]}),event({choices:[],usage:{prompt_tokens:100,completion_tokens:10,total_tokens:110,prompt_tokens_details:{cached_tokens:30}}}),'data: [DONE]\r\n\r\n']);
test('endpoint validation, fragmented SSE, usage and auth',async()=>{
 assert.throws(()=>connection({...config,endpoint:'http://example.invalid/v1'}));assert.throws(()=>connection({...config,endpoint:'https://user:pass@example.invalid'}));assert.throws(()=>connection({...config,key:''}));
 const c=connection(config),chunks=[];const result=await requestCompletion(c,[{role:'user',content:'hi'}],100,signal(),e=>chunks.push(e),async(url,o)=>{assert.equal(url.href,'https://example.invalid/v1/chat/completions');assert.equal(o.headers.Authorization,'Bearer test-key');assert.equal(o.redirect,'error');assert.equal(JSON.parse(o.body).stream_options.include_usage,true);return success()});
 assert.equal(result.text,'Привет мир');assert.equal(result.model,'mock-returned');assert.equal(result.usage.cached_tokens,30);assert.equal(chunks.map(x=>x.text).join(''),result.text);
});
test('nonstream response, incomplete SSE, error and filter handling',async()=>{
 const run=(c,fetcher)=>requestCompletion(connection(c),[],100,signal(),()=>{},fetcher);
 const v=await run({...config,stream:false},async()=>Response.json({choices:[{message:{content:'Answer'},finish_reason:'stop'}]}));assert.equal(v.text,'Answer');
 await assert.rejects(run(config,async()=>streamResponse([event({choices:[{delta:{content:'unfinished'}}]})])),/before completion/);
 await assert.rejects(run(config,async()=>new Response('private response body',{status:503})),/HTTP 503/);
 await assert.rejects(run(config,async()=>streamResponse([event({choices:[{delta:{content:'partial'},finish_reason:'content_filter'}]}),'data: [DONE]\n\n'])),/content_filter/);
});
async function setup(t){const root=await mkdtemp(join(tmpdir(),'starlight-generation-'));t.after(()=>rm(root,{recursive:true,force:true}));const id=createIdentity(root),lib=createLibrary(root),n=createNarrative(root,lib,id),s=createSpectrum(root,n,id);const story=await n.create({title:'Mock',text:'Opening'});return {root,id,n,s,story,lib}}
async function history(n,story){let text='';for await(const line of n.exportRows(story.id,story.revision))text+=line;return text.trim().split('\n').map(JSON.parse)}
test('atomic send, regenerate and continue preserve old swipes and revision',async t=>{
 const {id,n,s,story}=await setup(t);let outgoing;
 const generate=createGeneration(n,s,id,async(url,o)=>{outgoing=JSON.parse(o.body);return success()});
 let v=await generate({story:story.id,revision:0,connection:config,draft:'Hello'},signal(),()=>{});
 assert.equal(v.messages,3);assert.equal(v.revision,1);assert.equal(outgoing.messages.at(-1).content,'Hello');
 let rows=await history(n,v);assert.equal(rows.at(-1).extra.usage.total_tokens,110);assert.ok(Number.isInteger(rows.at(-1).extra.generation_ms));const firstDuration=rows.at(-1).extra.generation_ms;
 v=await generate({story:v.id,revision:v.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 assert.equal(v.messages,3);assert.equal(outgoing.messages.at(-1).content,'Hello');rows=await history(n,v);assert.equal(rows.at(-1).swipes.length,2);assert.equal(rows.at(-1).swipe_info[0].extra.generation_ms,firstDuration);assert.ok(Number.isInteger(rows.at(-1).swipe_info[1].extra.generation_ms));
 v=await generate({story:v.id,revision:v.revision,connection:config,mode:'continue'},signal(),()=>{});
 rows=await history(n,v);assert.equal(rows.at(-1).swipes.length,3);assert.equal(rows.at(-1).mes,'Привет мирПривет мир');assert.equal(v.messages,3);
});
test('stale revision, failed provider, aborted generation never commit',async t=>{
 const {id,n,s,story}=await setup(t);let calls=0;
 const generate=createGeneration(n,s,id,async()=>{calls++;return new Response('error',{status:503})});
 await assert.rejects(generate({story:story.id,revision:99,connection:config,draft:'Hi'},signal(),()=>{}),/changed/);assert.equal(calls,0);
 await assert.rejects(generate({story:story.id,revision:0,connection:config,draft:'Hi'},signal(),()=>{}),/503/);assert.equal((await n.snapshot(story.id)).revision,0);
 const c=new AbortController();const g=createGeneration(n,s,id,async()=>{c.abort();return success()});
 await assert.rejects(g({story:story.id,revision:0,connection:config,draft:'Hi'},c.signal,()=>{}));assert.equal((await n.snapshot(story.id)).revision,0);
 const race=createGeneration(n,s,id,async()=>{await n.mutate(story.id,{revision:0,op:'rename',title:'Changed'});return success()});
 await assert.rejects(race({story:story.id,revision:0,connection:config,draft:'Hi'},signal(),()=>{}),e=>e.status===409);assert.equal((await n.snapshot(story.id)).messages,1);
});

test('empty character opening uses real generation with no fake user message',async t=>{const {id,n,s}=await setup(t);const card=await id.save({kind:'character',payload:{name:'Star',description:'A traveler'}});const story=await n.create({title:'Empty',empty:true,binding:{character:card.id}});assert.equal(story.messages,0);let outgoing;const generate=createGeneration(n,s,id,async(url,o)=>{outgoing=JSON.parse(o.body);return success()});const v=await generate({story:story.id,revision:0,connection:config,mode:'opening'},signal(),()=>{});assert.equal(v.messages,1);const result=await history(n,v);assert.equal(result[0].is_user,false);assert.equal(result[0].name,'Star');assert.match(outgoing.messages.at(-1).content,/original opening scene/);await assert.rejects(generate({story:v.id,revision:v.revision,connection:config,mode:'opening'},signal(),()=>{}));const undo=await n.mutate(v.id,{revision:v.revision,op:'undo'});assert.equal(undo.messages,0)});

test('timed World Info changes only on successful generation and undo restores state',async t=>{
 const {id,n,s}=await setup(t);const book=await id.save({kind:'lorebook',name:'Moon',payload:{entries:{0:{key:['moon'],sticky:8,cooldown:4,content:'Moon lore'}}}});
 let v=await n.create({title:'Timed',text:'Opening',binding:{lorebooks:[book.id]}});
 const before=await n.snapshot(v.id);const p=await s.preview({story:v.id,revision:v.revision,draft:'moon',generationMode:'send'});assert.equal(p.loreEffects.length,1);assert.deepEqual((await n.snapshot(v.id)).loreEffects,before.loreEffects);
 const bad=createGeneration(n,s,id,async()=>new Response('error',{status:503}));await assert.rejects(bad({story:v.id,revision:v.revision,draft:'moon',connection:config},signal(),()=>{}));assert.deepEqual((await n.snapshot(v.id)).loreEffects,[]);
 const good=createGeneration(n,s,id,async()=>success());v=await good({story:v.id,revision:v.revision,draft:'moon',connection:config},signal(),()=>{});
 assert.equal((await n.snapshot(v.id)).loreEffects[0].phase,'sticky');const clone=await n.mutate(v.id,{revision:v.revision,op:'clone'});assert.deepEqual((await n.snapshot(clone.id)).loreEffects,(await n.snapshot(v.id)).loreEffects);
 v=await n.mutate(v.id,{revision:v.revision,op:'undo'});assert.deepEqual((await n.snapshot(v.id)).loreEffects,[]);
});
test('provider HTTP rejection exposes bounded local diagnostics without key and without retry',async()=>{
 for(const protocol of ['openai','gemini','anthropic']){
  let calls=0;const key='private-secret-123',c={...connection(config),protocol,key,adaptSystem:true,params:{},stream:false};
  await assert.rejects(requestCompletion(c,[{role:'user',content:'hi'}],100,signal(),()=>{},async()=>{calls++;return new Response(JSON.stringify({error:{code:'invalid_request_error',message:'Invalid max_tokens; key='+key}}),{status:400})}),e=>e.message.includes('Provider HTTP 400')&&e.message.includes('Invalid max_tokens')&&!e.message.includes(key));assert.equal(calls,1);
 }
 const c=connection(config);await assert.rejects(requestCompletion(c,[{role:'user',content:'hi'}],100,signal(),()=>{},async()=>new Response('<html>gateway</html>',{status:400})),/Provider HTTP 400.*readable JSON error/);
});

test('first-message swipe sends an opening instruction and preserves the original greeting',async t=>{
 const {id,n,s}=await setup(t);const card=await id.save({kind:'character',payload:{name:'First Star',description:'A traveler',first_mes:'Original greeting'}});
 const story=await n.create({title:'One message',text:'Original greeting',binding:{character:card.id}});
 assert.equal(story.messages,1);
 const preview=await s.preview({story:story.id,revision:story.revision,generationMode:'regenerate'});
 assert.equal(preview.blocked,false);assert.ok(preview.messages.some(m=>m.role==='user'&&m.content.includes('alternative opening scene')));
 let requests=0;
 const generate=createGeneration(n,s,id,async(url,o)=>{requests++;const payload=JSON.parse(o.body);assert.ok(payload.messages.some(m=>m.role==='user'&&m.content.includes('alternative opening scene')));assert.ok(!payload.messages.some(m=>m.content==='Original greeting'));return success()});
 const v=await generate({story:story.id,revision:story.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 assert.equal(requests,1);assert.equal(v.messages,1);const rows=await history(n,v);assert.equal(rows.length,1);assert.equal(rows[0].is_user,false);assert.equal(rows[0].swipes.length,2);assert.equal(rows[0].swipes[0],'Original greeting');
});

test('preset utility prompts are action-specific and never saved as user dialogue',async t=>{
 const {id,n,s}=await setup(t);const card=await id.save({kind:'character',payload:{name:'Utility Star',description:'Traveler'}});
 const {defaultPreset}=await import('../lib/spectrum-core.js');const preset=defaultPreset();preset.extensions.starlight_utility_prompts={opening:'Custom opening instruction',openingSwipe:'Custom alternate greeting',continue:'Custom continuation'};
 const p=await s.save({name:'Utilities',preset});await s.saveShared({settings:{preset:p.id}});
 let story=await n.create({title:'Utilities',empty:true,binding:{character:card.id}});
 let outgoing;const generate=createGeneration(n,s,id,async(url,o)=>{outgoing=JSON.parse(o.body);return success()});
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'opening'},signal(),()=>{});
 assert.ok(outgoing.messages.some(m=>m.role==='user'&&m.content==='Custom opening instruction'));assert.equal(story.messages,1);
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 assert.ok(outgoing.messages.some(m=>m.role==='user'&&m.content==='Custom alternate greeting'));assert.equal(story.messages,1);
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'continue'},signal(),()=>{});
 assert.ok(outgoing.messages.some(m=>m.role==='user'&&m.content==='Custom continuation'));assert.equal(story.messages,1);
 story=await generate({story:story.id,revision:story.revision,connection:config,draft:'Hello'},signal(),()=>{});
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 assert.ok(!outgoing.messages.some(m=>m.content.startsWith('Custom ')));assert.equal(story.messages,3);
 assert.ok(!(await history(n,story)).some(r=>r.is_user&&r.mes.startsWith('Custom ')));
 const invalid=structuredClone(preset);invalid.extensions.starlight_utility_prompts.continue='';await assert.rejects(s.save({name:'Invalid',preset:invalid}),/Utility Prompt/);
});

test('Gemini 4 reasoning capability mapping, official sampler omission and safe defaults',async()=>{
 const {gemini4,reasoningLevels}=await import('../public/reasoning-capabilities.js');
 const {requestShape}=await import('../lib/observatory.js');
 for(const model of ['gemini-4-carbon','gemini-4-argon','gemini-4-neon','gemini-4-hydrogen']){
  const g=gemini4(model);assert.equal(g.defaultLevel,g.levels.includes('xhigh')?'high':'medium');
  const auto=connection({...config,model,reasoning:'auto'});assert.equal(auto.params.reasoning_effort,undefined);
  for(const reasoning of g.levels){
   const c=connection({...config,model,reasoning});assert.equal(c.params.reasoning_effort,reasoning);
   let payload;
   await requestCompletion({...c,protocol:'gemini',stream:false},[{role:'user',content:'hi'}],5000,signal(),()=>{},async(url,o)=>{payload=JSON.parse(o.body);return Response.json({candidates:[{content:{parts:[{text:'Answer'}]},finishReason:'STOP'}],usageMetadata:{candidatesTokenCount:20,thoughtsTokenCount:100,totalTokenCount:150}})});
   assert.equal(payload.generationConfig.thinkingConfig.thinkingLevel,reasoning);assert.equal(requestShape(payload,'gemini').parameters.thinkingLevel,reasoning);
  }
  if(!g.levels.includes('xhigh'))assert.throws(()=>connection({...config,model,reasoning:'xhigh'}),/unsupported/);
 }
 assert.equal(gemini4('google/gemini-4-neon-europapa').name,'neon');assert.deepEqual(reasoningLevels('gemini-2.5-pro','gemini'),[]);
 const direct=connection({...config,endpoint:'https://generativelanguage.googleapis.com/v1beta/openai',model:'gemini-4-neon',temperature:1,top_p:1,reasoning:'xhigh'});assert.equal(direct.params.temperature,undefined);assert.equal(direct.params.top_p,undefined);assert.equal(direct.params.reasoning_effort,'xhigh');
 const proxy=connection({...config,model:'gemini-4-neon',temperature:1,top_p:1,reasoning:'xhigh'});assert.equal(proxy.params.temperature,1);
});

test('provider options are opt-in and route-specific, Claude auto search returns safe citations',async()=>{
 const {providerOptions,safeReferences}=await import('../public/provider-options.js');
 assert.equal(providerOptions('gemini-4-neon','gemini').webSearch,false);
 assert.equal(providerOptions('claude-opus-4-6','openai').webSearch,false);
 assert.equal(providerOptions('claude-opus-4-6','anthropic').webSearch,true);
 const g=connection({...config,model:'gpt-5',verbosity:'high',imageQuality:'low'});assert.equal(g.params.verbosity,'high');assert.equal(g.imageQuality,'low');assert.equal(connection(config).params.verbosity,undefined);
 const c={...connection(config),protocol:'anthropic',stream:false,webSearch:true};
 let calls=0;const r=await requestCompletion(c,[{role:'user',content:'hi'}],100,signal(),()=>{},async(url,o)=>{calls++;assert.deepEqual(JSON.parse(o.body).tools,[{type:'web_search_20250305',name:'web_search',max_uses:3}]);return Response.json({content:[{type:'server_tool_use',name:'web_search'},{type:'web_search_tool_result',content:[]},{type:'text',text:'Answer',citations:[{type:'web_search_result_location',url:'https://example.org/a',title:'Example'},{type:'web_search_result_location',url:'javascript:alert(1)',title:'bad'}]}],stop_reason:'end_turn'})});assert.equal(calls,1);assert.deepEqual(r.references,[{url:'https://example.org/a',title:'Example'}]);assert.equal(r.text,'Answer');assert.deepEqual(safeReferences([{url:'https://user:pass@example.org'}]),[]);
 const gem={...connection(config),protocol:'gemini',model:'gemini-4-neon',stream:false,imageQuality:'medium',requestReasoning:true,params:{reasoning_effort:'high'}};
 await requestCompletion(gem,[{role:'user',content:[{type:'text',text:'hi'},{type:'image_url',image_url:{url:'data:image/png;base64,AAAA'}}]}],100,signal(),()=>{},async(url,o)=>{const p=JSON.parse(o.body);assert.deepEqual(p.generationConfig.thinkingConfig,{thinkingLevel:'high',includeThoughts:true});assert.equal(p.generationConfig.mediaResolution,'MEDIA_RESOLUTION_MEDIUM');assert.equal(p.tools,undefined);return Response.json({candidates:[{content:{parts:[{text:'Answer'}]},finishReason:'STOP'}]})});
});

 test('auxiliary connection strips optional tools and presentation fields even from an explicit profile',async()=>{
 const claude={...config,model:'claude-opus-4-6',endpoint:'https://example.invalid/v1',selection:{id:'claude-opus-4-6',base:'https://example.invalid/v1',protocol:'anthropic'},webSearch:true,media:true};
 assert.equal(connection(claude).webSearch,true);
 const isolated=auxiliaryConnection(claude,{stream:false,webSearch:true,media:true});
 assert.equal(isolated.webSearch,false);assert.equal(isolated.media,false);assert.equal(isolated.stream,false);
 await requestCompletion(isolated,[{role:'user',content:'Summarize supplied source.'}],100,signal(),()=>{},async(url,o)=>{const p=JSON.parse(o.body);assert.equal(p.tools,undefined);return Response.json({content:[{type:'text',text:'Book'}],stop_reason:'end_turn'})});
 const gem={...config,model:'gemini-4-neon',endpoint:'https://example.invalid/v1beta',selection:{id:'gemini-4-neon',base:'https://example.invalid/v1beta',protocol:'gemini'},requestReasoning:true,imageQuality:'high',reasoning:'high',media:true};
 assert.equal(connection(gem).requestReasoning,true);
 const g=auxiliaryConnection(gem,{stream:false});assert.equal(g.requestReasoning,false);assert.equal(g.imageQuality,'');assert.equal(g.params.reasoning_effort,'high');
 await requestCompletion(g,[{role:'user',content:'Source'}],100,signal(),()=>{},async(url,o)=>{const p=JSON.parse(o.body);assert.equal(p.generationConfig.thinkingConfig.thinkingLevel,'high');assert.equal(p.generationConfig.thinkingConfig.includeThoughts,undefined);assert.equal(p.generationConfig.mediaResolution,undefined);return Response.json({candidates:[{content:{parts:[{text:'Book'}]},finishReason:'STOP'}]})});
 const gpt={...config,model:'gpt-5',verbosity:'high',imageQuality:'high'};assert.equal(connection(gpt).params.verbosity,'high');assert.equal(auxiliaryConnection(gpt).params.verbosity,undefined);assert.equal(auxiliaryConnection(gpt).imageQuality,'');
 });

test('opt-in terminal trace logs actual provider request, answer and failure without credentials',async t=>{
 const {id,n,s,story}=await setup(t);const logs=[],key='private-console-key';let calls=0;
 const generate=createGeneration(n,s,id,async(url,o)=>{calls++;assert.equal(o.headers.Authorization,'Bearer '+key);return calls===1?success():streamResponse([event({choices:[{delta:{content:'Interrupted '+key}}]})])},null,line=>logs.push(line));
 let v=await generate({story:story.id,revision:story.revision,draft:'Console prompt '+key,connection:{...config,key,consoleTrace:true}},signal(),()=>{});
 assert(logs.some(x=>x.includes('PROMPT')&&x.includes('Console prompt')));assert(logs.some(x=>x.includes('RESPONSE')&&x.includes('Привет мир')));assert(logs.some(x=>x.includes('SAVED')));assert(logs.some(x=>x.includes('REASONING')&&x.includes('not_reported')&&x.includes('provider_default')));assert(!logs.join('').includes(key));
 logs.length=0;await assert.rejects(generate({story:v.id,revision:v.revision,draft:'Again',connection:{...config,key,consoleTrace:true}},signal(),()=>{}),/before completion/);assert(logs.some(x=>x.includes('ERROR')&&x.includes('Interrupted')));assert(!logs.join('').includes(key));
 logs.length=0;await assert.rejects(generate({story:v.id,revision:v.revision,draft:'Silent',connection:{...config,key}},signal(),()=>{}));assert.equal(logs.length,1);assert.match(logs[0],/GENERATION ERROR/);assert(!logs[0].includes('Silent'));assert(!logs[0].includes(key));
});
test('terminal trace hides inline images across provider payload shapes',async()=>{
 const {createConsoleTrace}=await import('../lib/console-trace.js');const logs=[];const trace=createConsoleTrace({enabled:true,key:'test-key',write:x=>logs.push(x)});
 trace.request(JSON.stringify({messages:[{content:[{image_url:{url:'data:image/png;base64,AAAASECRET'}},{source:{data:'BBBBSECRET'}}]}],contents:[{parts:[{inlineData:{data:'CCCCSECRET'}}]}]}));
 assert(!/AAAASECRET|BBBBSECRET|CCCCSECRET/.test(logs.join('')));assert.match(logs.join(''),/omitted/);
});

test('provider rejection always prints nonsecret request diagnostics even with full trace disabled',async t=>{
 const {id,n,s,story}=await setup(t);const logs=[],key='private-test-key',draft='PRIVATE STORY SENTINEL';
 const generate=createGeneration(n,s,id,async()=>Response.json({error:{type:'invalid_request_error',message:'Rejected '+draft+' '+key}},{status:422}),null,line=>logs.push(line));
 await assert.rejects(generate({story:story.id,revision:story.revision,draft,connection:{...config,key}},signal(),()=>{}),/Provider HTTP 422/);
 assert.equal(logs.length,1);assert.match(logs[0],/"httpStatus":422/);assert.match(logs[0],/"stage":"provider"/);assert.match(logs[0],/"roles":/);assert(!logs[0].includes(key));assert(!logs[0].includes(draft));
 assert.equal((await n.snapshot(story.id)).revision,story.revision);
});

test('provider error frames retain reported usage without saving a failed answer',async()=>{
 const seen=[];const c=connection(config);await assert.rejects(requestCompletion(c,[],100,signal(),()=>{},async()=>streamResponse([event({error:{message:'failure'},usage:{prompt_tokens:120,prompt_tokens_details:{cached_tokens:40}}})]),u=>seen.push(u)),/Provider returned an error/);assert.deepEqual(seen.at(-1),{prompt_tokens:120,cached_tokens:40,cacheAudit:{events:1,cacheEvents:1,first:40,last:40,changes:0,lastEventHasCache:true,nested:40,flat:null,gemini:null,conflicts:0}});
 const gem={...c,protocol:'gemini',stream:false};await assert.rejects(requestCompletion(gem,[{role:'user',content:'hi'}],100,signal(),()=>{},async()=>Response.json({promptFeedback:{blockReason:'SAFETY'},usageMetadata:{promptTokenCount:120,cachedContentTokenCount:0,toolUsePromptTokenCount:5}}),u=>seen.push(u)),/Provider blocked request/);assert.deepEqual(seen.at(-1),{prompt_tokens:120,cached_tokens:0,tool_input_tokens:5,cacheAudit:{events:1,cacheEvents:1,first:0,last:0,changes:0,lastEventHasCache:true}});
});
test('already aborted and malformed provider requests fail safely',async()=>{
 const c=connection({...config,stream:false}),controller=new AbortController();controller.abort();let calls=0;await assert.rejects(requestCompletion(c,[],100,controller.signal,()=>{},async()=>{calls++;return Response.json({})}));assert.equal(calls,0);
 await assert.rejects(requestCompletion(c,[],100,signal(),()=>{},async()=>Response.json(null)),/Invalid provider response object/);
 await assert.rejects(requestCompletion(c,[],100,signal(),()=>{},async()=>Response.json({choices:[{message:{content:'Partial answer'},finish_reason:'error'}]})),/Provider ended with error/);
});

test('prompt post-processing preserves all source text and order, including system injections and inline media',async()=>{
 const {postProcessMessages}=await import('../lib/prompt-postprocessing.js');const messages=[{role:'system',content:'S1'},{role:'system',content:'S2'},{role:'assistant',content:'Greeting'},{role:'system',content:'HIDDEN: NOBODY'},{role:'user',content:'U1'},{role:'user',content:[{type:'text',text:'U2'},{type:'image_url',image_url:{url:'data:image/png;base64,AA=='}}]},{role:'assistant',content:'A'}];const original=structuredClone(messages);
 assert.equal(postProcessMessages(messages,'none'),messages);
 for(const [mode,roles] of [['merge',['system','assistant','system','user','assistant']],['semi',['system','assistant','user','assistant']],['strict',['system','user','assistant','user','assistant']],['single',['user']]]){
  const processed=postProcessMessages(messages,mode);assert.deepEqual(processed.map(m=>m.role),roles);assert.deepEqual(messages,original);
  const serialized=JSON.stringify(processed);let last=-1;for(const s of ['S1','S2','Greeting','HIDDEN: NOBODY','U1','U2','data:image/png;base64,AA==']){const index=serialized.indexOf(s);assert.ok(index>last,s);last=index}
  assert.equal(serialized.split('HIDDEN: NOBODY').length,2);
 }
 assert.throws(()=>connection({...config,promptPostProcessing:'unknown'}),/Invalid Prompt/);
 assert.throws(()=>postProcessMessages([{role:'tool',content:'data'}],'strict'),/tool-call history/);
});
test('strict mode shapes actual OpenAI and native requests; default does not modify role sequence',async()=>{
 const input=[{role:'system',content:'Instructions'},{role:'assistant',content:'Greeting'},{role:'system',content:'Memory'},{role:'user',content:'Go'}];
 for(const protocol of ['openai','gemini','anthropic']){const c={...connection({...config,promptPostProcessing:'strict',stream:false}),protocol,params:{}};let actual;
  await requestCompletion(c,input,100,signal(),()=>{},async(url,o)=>{actual=JSON.parse(o.body);return Response.json(protocol==='gemini'?{candidates:[{content:{parts:[{text:'OK'}]},finishReason:'STOP'}]}:protocol==='anthropic'?{content:[{type:'text',text:'OK'}],stop_reason:'end_turn'}:{choices:[{message:{content:'OK'},finish_reason:'stop'}]})});
  const turns=actual.messages??actual.contents;assert.deepEqual(turns.map(t=>t.role),protocol==='openai'?['system','user','assistant','user']:protocol==='gemini'?['user','model','user']:['user','assistant','user']);assert.ok(JSON.stringify(actual).includes('Memory'));assert.ok(JSON.stringify(actual).includes('[Start a new chat]'));
 }
});

test('native Gemini sends explicit protective thresholds and records them in request diagnostics',async()=>{
 const {requestShape}=await import('../lib/observatory.js');
 const categories=['HARM_CATEGORY_HARASSMENT','HARM_CATEGORY_HATE_SPEECH','HARM_CATEGORY_SEXUALLY_EXPLICIT','HARM_CATEGORY_DANGEROUS_CONTENT'];
 for(const protocol of ['gemini','openai','anthropic']){
  const c={...connection({...config,stream:false}),protocol,params:{}};
  await requestCompletion(c,[{role:'user',content:'Hello'}],100,signal(),()=>{},async(url,o)=>{
   const p=JSON.parse(o.body);
   if(protocol==='gemini'){assert.deepEqual(p.safetySettings,categories.map(category=>({category,threshold:'BLOCK_MEDIUM_AND_ABOVE'})));assert.deepEqual(requestShape(p,protocol).safetySettings,p.safetySettings)}else assert.equal(p.safetySettings,undefined);
   return Response.json(protocol==='gemini'?{candidates:[{content:{parts:[{text:'OK'}]},finishReason:'STOP'}]}:protocol==='anthropic'?{content:[{type:'text',text:'OK'}],stop_reason:'end_turn'}:{choices:[{message:{content:'OK'},finish_reason:'stop'}]});
  });
 }
});

test('profile Gemini safety thresholds are serialized on native JSON, SSE and auxiliary requests',async()=>{
 const {geminiSafetyCategories}=await import('../public/gemini-safety.js');
 const [category,second,third]=geminiSafetyCategories,settings={[category]:'BLOCK_LOW_AND_ABOVE',[second]:'BLOCK_ONLY_HIGH',[third]:'OFF',extra:'invalid'};
 const body={...config,endpoint:'https://example.invalid/v1beta',model:'gemini-test',selection:{id:'gemini-test',base:'https://example.invalid/v1beta',protocol:'gemini'},geminiSafety:settings};
 const {requestShape}=await import('../lib/observatory.js');
 for(const c of [connection(body),connection({...body,stream:false}),auxiliaryConnection(body,{stream:false})]){
  await requestCompletion(c,[{role:'user',content:'Hello'}],100,signal(),()=>{},async(url,o)=>{
   const p=JSON.parse(o.body);assert.equal(p.safetySettings.length,4);assert.deepEqual(p.safetySettings[0],{category,threshold:'BLOCK_LOW_AND_ABOVE'});assert.deepEqual(p.safetySettings[1],{category:second,threshold:'BLOCK_ONLY_HIGH'});assert.deepEqual(p.safetySettings[2],{category:third,threshold:'OFF'});assert.equal(p.safetySettings[3].threshold,'BLOCK_MEDIUM_AND_ABOVE');assert.deepEqual(requestShape(p,'gemini').safetySettings,p.safetySettings);
   const result={candidates:[{content:{parts:[{text:'OK'}]},finishReason:'STOP'}]};
   return c.stream?streamResponse([event(result)]):Response.json(result);
  });
 }
 const c=connection({...body,selection:undefined,stream:false});
 await requestCompletion(c,[],100,signal(),()=>{},async(url,o)=>{assert.equal(JSON.parse(o.body).safetySettings,undefined);return Response.json({choices:[{message:{content:'OK'},finish_reason:'stop'}]})});
});

test('native Gemini optional generation parameters are typed and route-scoped',async()=>{
 const body={...config,endpoint:'https://example.invalid/v1beta',model:'gemini-test',selection:{id:'gemini-test',base:'https://example.invalid/v1beta',protocol:'gemini'},stream:false,top_k:32,seed:42,stopSequences:['END']};
 const {requestShape}=await import('../lib/observatory.js');
 await requestCompletion(connection(body),[{role:'user',content:'Describe a garden.'}],100,signal(),()=>{},async(url,o)=>{
  const p=JSON.parse(o.body);assert.equal(p.generationConfig.topK,32);assert.equal(p.generationConfig.seed,42);assert.deepEqual(p.generationConfig.stopSequences,['END']);assert.equal(requestShape(p,'gemini').parameters.stopSequenceCount,1);return Response.json({candidates:[{content:{parts:[{text:'A garden.'}]},finishReason:'STOP'}]});
 });
 assert.throws(()=>connection({...body,top_k:1.5}),/Top K/);assert.throws(()=>connection({...body,seed:-1}),/Seed/);assert.throws(()=>connection({...body,stopSequences:Array(6).fill('x')}),/Stop Sequences/);
 assert.deepEqual(connection({...body,selection:undefined}).geminiOptions,{});
 const newer={...body,model:'gemini-3.6-flash',selection:{...body.selection,id:'gemini-3.6-flash'},temperature:.5,top_p:.8};
 const c=connection(newer);assert.equal(c.geminiOptions.topK,undefined);assert.equal(c.params.temperature,undefined);assert.equal(c.params.top_p,undefined);
});

test('blocked compiler exposes actual local reasons without sending or committing',async t=>{
 const {id,n,story}=await setup(t);let calls=0;
 const spectrum={preview:async()=>({blocked:true,warnings:['Unsupported macro: example','Mandatory layers exceed context budget','fixture '+config.key],budget:{mandatory:3000,available:2000}})};
 const generate=createGeneration(n,spectrum,id,async()=>{calls++;return success()});
 await assert.rejects(generate({story:story.id,revision:0,connection:config,draft:'Hello'},signal(),()=>{}),e=>e.status===422&&e.message.includes('Unsupported macro: example')&&e.message.includes('Mandatory layers exceed context budget')&&!e.message.includes(config.key));
 assert.equal(calls,0);assert.equal((await n.snapshot(story.id)).revision,0);
});

test('neutral imported preset preserves exact compiled OpenAI wire payload',async t=>{
 const {id,n,s,story}=await setup(t);
 const block=(identifier,content,extra={})=>({identifier,name:identifier,role:'system',content,enabled:true,...extra});
 const prompts=[
  block('main','{{// Fixture comment}}{{setvar::setting::library}}Location: {{getvar::setting}}.'),
  block('style','Keep the narration in past tense.'),
  block('chatHistory','',{marker:true}),
  block('post','Keep established names unchanged.'),
  block('disabled','This disabled block must not appear.',{enabled:false})
 ];
 const preset={prompts,prompt_order:[{character_id:100001,order:prompts.map(p=>({identifier:p.identifier,enabled:p.enabled}))}]};
 const record=await s.save({name:'Neutral wire fixture',preset});
 await s.saveShared({settings:{preset:record.id,context:10000,output:512}});
 const expected={model:'mock-model',messages:[
  {role:'system',content:'Location: library.'},
  {role:'system',content:'Keep the narration in past tense.'},
  {role:'assistant',content:'Opening'},
  {role:'user',content:'The librarian opened a book.'},
  {role:'system',content:'Keep established names unchanged.'}
 ],max_tokens:512,stream:true,stream_options:{include_usage:true}};
 let calls=0;
 const generate=createGeneration(n,s,id,async(url,o)=>{
  calls++;
  assert.equal(url.href,'https://example.invalid/v1/chat/completions');
  assert.deepEqual(JSON.parse(o.body),expected);
  return success();
 });
 await generate({story:story.id,revision:story.revision,connection:{...config,promptPostProcessing:'none'},draft:'The librarian opened a book.'},signal(),()=>{});
 assert.equal(calls,1);
});

test('provider refusal metadata is distinct from ordinary response text; no automatic retry',async()=>{
 for(const stream of [false,true]){
  const c=connection({...config,stream});
  const fixtures=[
   [{content:null,refusal:'Request declined'},'stop',/structured refusal/],
   [{content:null},'content_filter',/content_filter/],
   [{content:'A partial answer',refusal:'Request declined'},'stop',/structured refusal/]
  ];
  for(const [message,finish,pattern] of fixtures){
   let calls=0;
   await assert.rejects(requestCompletion(c,[{role:'user',content:'Library fixture'}],100,signal(),()=>{},async()=>{
    calls++;
    return stream?streamResponse([event({choices:[{delta:message,finish_reason:finish}]}),'data: [DONE]\r\n\r\n']):Response.json({choices:[{message,finish_reason:finish}]});
   }),pattern);
   assert.equal(calls,1);
  }
  const reply='I cannot find that book.';
  const result=await requestCompletion(c,[{role:'user',content:'Library fixture'}],100,signal(),()=>{},async()=>stream?streamResponse([event({choices:[{delta:{content:reply},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']):Response.json({choices:[{message:{content:reply},finish_reason:'stop'}]}));
  assert.equal(result.text,reply);assert.equal(result.finish,'stop');
 }
});

test('provider rejection audit records only outcome category and does not commit or retry',async t=>{
 const {id,n,s,story}=await setup(t);
 const cases=[
  [{message:{refusal:'PRIVATE_FIXTURE'},finish_reason:'stop'},'structured_refusal'],
  [{message:{content:null},finish_reason:'content_filter'},'provider_block'],
  [{message:{content:''},finish_reason:'stop'},'empty_response']
 ];
 for(const [choice,outcome] of cases){
  let calls=0,record=null;
  const observatory={begin:async()=>({id:'fixture'}),finish:async(row,status,usage,details)=>{record={status,details}}};
  const generate=createGeneration(n,s,id,async()=>{calls++;return Response.json({choices:[choice]})},observatory,()=>{});
  await assert.rejects(generate({story:story.id,revision:story.revision,connection:{...config,stream:false},draft:'Library fixture'},signal(),()=>{}),e=>e.providerOutcome===outcome);
  assert.deepEqual(record,{status:'error',details:{providerOutcome:outcome}});
  assert.equal(calls,1);assert.equal((await n.snapshot(story.id)).revision,story.revision);
 }
});

test('SillyTavern preset formats the request at fetch and keeps the editable history verbatim', async t => {
 const {id,n,s} = await setup(t);
 const persona = await id.save({kind:'persona', name:'Mira', description:'  A reader  '});
 const card = await id.save({kind:'character', payload:{name:'Archivist'}});
 const prompts = [
  {identifier:'intro', role:'system', content:'Reader: {{persona}}'},
  {identifier:'chatHistory', role:'system', marker:true},
  {identifier:'end', role:'system', content:'End. '},
 ];
 const preset = {prompts, new_chat_prompt:'New story for {{user}}.', custom_prompt_post_processing:'semi',
  openai_max_tokens:8000, openai_max_context:100000, temperature:1, top_p:1, frequency_penalty:0, presence_penalty:0, seed:-1};
 const saved = await s.save({name:'Parity',preset});
 await s.saveShared({settings:{preset:saved.id, output:8500}});
 let story = await n.create({empty:true,title:'Parity',binding:{persona:persona.id,character:card.id}});
 // Byte-exact SillyTavern parity is measured with native memory explicitly off.
 assert.equal((await n.memory(story.id)).memory.mode,'chronicle');
 story = await n.mutate(story.id,{op:'memory',revision:story.revision,action:{type:'chronicle-enable',enabled:false}});
 assert.equal((await n.memory(story.id)).memory.memoryPaused,true);
 story = await n.mutate(story.id,{op:'spectrum',revision:story.revision,settings:{note:{enabled:true,text:'Genre.',role:'user',depth:4}}});
 const draft = 'Привет. ';
 const capture = async (profile) => {
  let sent;
  const generate = createGeneration(n,s,id,async(_url,options)=>{sent=JSON.parse(options.body);return success()});
  story = await generate({story:story.id,revision:story.revision,connection:profile,mode:'send',draft},signal(),()=>{});
  return sent;
 };
 const profile = {...config, promptPostProcessing:'preset', usage:false};
 const body = await capture(profile);
 assert.deepEqual(body, {messages:[
  {role:'system',content:'Reader: A reader\n\nNew story for Mira.'},
  {role:'user',content:'Genre.\n\nПривет. \n\nEnd. '}
 ],model:config.model,temperature:1,max_tokens:8500,stream:true,presence_penalty:0,frequency_penalty:0,top_p:1});
 const stored = await history(n,story);
 assert.deepEqual(stored.map(m=>m.mes),[draft,'Привет мир']);
 const override = await capture({...profile,temperature:0.5});
 assert.equal(override.temperature,0.5);
 const {promptPostProcessing:ignoredMode,...legacyProfile}=profile;
  const inherited=await capture({...legacyProfile,profileId:'legacy-fixture'});
  assert.equal(inherited.messages.filter(m=>m.role==='system').length,1);
  assert.equal(inherited.messages.at(-1).role,'user');
  assert.ok(inherited.messages.at(-1).content.endsWith('End. '));
  const independent=await capture({...profile,promptPostProcessing:'merge',inheritPresetSettings:true,temperature:0.6});
  assert.equal(independent.max_tokens,8500);
  assert.equal(independent.temperature,0.6);
  assert.equal(independent.top_p,1);
  assert.equal(independent.presence_penalty,0);
  assert.equal(independent.frequency_penalty,0);
  const independentOff=await capture({...profile,inheritPresetSettings:false});
  assert.equal(independentOff.max_tokens,8500);
  assert.equal(independentOff.temperature,undefined);
  const manual = await capture({...profile,promptPostProcessing:'none'});
 assert.equal(manual.max_tokens,8500);
 assert.equal(manual.temperature,undefined);
 assert.equal(manual.messages.at(-1).content,'End. ');
 assert.equal(auxiliaryConnection(profile).promptPostProcessing,'none');
});


test('generation records actual preset revision without changing message or provider history',async t=>{
 const {id,n,s}=await setup(t);const card=await id.save({kind:'character',payload:{name:'Star',description:'Traveler'}});
 const {defaultPreset}=await import('../lib/spectrum-core.js');const p=await s.save({name:'Ars Poetica v0.3',preset:defaultPreset()});await s.saveShared({settings:{preset:p.id}});
 let story=await n.create({title:'Test',empty:true,binding:{character:card.id}});let payload;
 const generate=createGeneration(n,s,id,async(url,o)=>{payload=JSON.parse(o.body);return success()});
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'opening'},signal(),()=>{});
 let rows=await history(n,story);assert.equal(rows[0].mes,'Привет мир');assert.deepEqual(rows[0].extra.generation_preset,{id:p.id,name:p.name,revision:p.revision});
 const q=await s.save({name:'Ars Poetica v0.4',preset:defaultPreset()});await s.saveShared({settings:{preset:q.id}});
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'regenerate'},signal(),()=>{});rows=await history(n,story);
 assert.equal(rows[0].swipe_info[0].extra.generation_preset.name,p.name);assert.equal(rows[0].extra.generation_preset.name,q.name);assert.ok(!JSON.stringify(payload.messages).includes('[Starlight · Preset:'));
});


test('opening swipes record the resolved persona and facet of each generation',async t=>{
 const {id,n,s}=await setup(t);const card=await id.save({kind:'character',payload:{name:'Star',description:'Traveler'}});
 const persona=await id.save({kind:'persona',name:'Alba',description:'Original persona',facets:[{name:'Iris',description:'Alternate persona'}]});
 let story=await n.create({title:'Facet diagnostics',empty:true,binding:{character:card.id,persona:persona.id,facet:persona.facets[0].id}});
 const generate=createGeneration(n,s,id,async()=>success());
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'opening'},signal(),()=>{});
 assert.deepEqual((await history(n,story))[0].extra.generation_identity,{persona:'Alba',facet:'Iris',user:'Iris'});
 story=await n.mutate(story.id,{revision:story.revision,op:'identity',binding:{...story.identity,facet:null}});
 story=await generate({story:story.id,revision:story.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 const row=(await history(n,story))[0];assert.deepEqual(row.extra.generation_identity,{persona:'Alba',facet:null,user:'Alba'});assert.equal(row.swipe_info[0].extra.generation_identity.facet,'Iris');assert.equal(row.mes,'Привет мир');
});

test('reply to an existing final user row appends exactly one assistant response',async t=>{
 const {id,n,s,story}=await setup(t);
 let v=await n.mutate(story.id,{revision:0,op:'append',role:'user',text:'Already saved user turn'});
 assert.equal((await n.snapshot(v.id)).lastRole,'user');
 const old=await history(n,v);let calls=0;
 const generate=createGeneration(n,s,id,async(url,o)=>{calls++;const payload=JSON.parse(o.body);assert.equal(payload.messages.filter(m=>m.role==='user'&&m.content==='Already saved user turn').length,1);return success()});
 v=await generate({story:v.id,revision:v.revision,connection:config,mode:'reply'},signal(),()=>{});
 assert.equal(v.messages,old.length+1);assert.equal((await n.snapshot(v.id)).lastRole,'assistant');
 const rows=await history(n,v);assert.deepEqual(rows.slice(0,-1),old);assert.equal(rows.at(-1).mes,'Привет мир');assert.equal(rows.at(-1).extra.generation_mode,'reply');
 await assert.rejects(generate({story:v.id,revision:v.revision,connection:config,mode:'reply'},signal(),()=>{}),/Last message must be a user message/);assert.equal(calls,1);
});

 
test('reasoning retention is optional and never changes OpenAI-compatible request or usage',async()=>{
 for(const stream of [true,false])for(const saveReasoning of [true,false]){
  let request;
  const data={choices:[{[stream?'delta':'message']:{content:'Story',reasoning_content:'private summary'},finish_reason:'stop'}],usage:{completion_tokens:9,completion_tokens_details:{reasoning_tokens:5}}};
  const result=await requestCompletion(connection({...config,stream,saveReasoning}),[{role:'user',content:'hi'}],100,signal(),()=>{},async(url,o)=>{request=JSON.parse(o.body);return stream?streamResponse([event(data),'data: [DONE]\r\n\r\n']):Response.json(data)});
  assert.equal(result.text,'Story');assert.equal(result.reasoning,saveReasoning?'private summary':'');assert.equal(result.usage.reasoning_tokens,5);assert.equal(request.saveReasoning,undefined);assert.equal(request.reasoning_effort,undefined);
 }
});
test('documented native Off and omission are explicit; proxy aliases never receive guessed fields',async()=>{
 const gem={...config,stream:false,endpoint:'https://generativelanguage.googleapis.com/v1beta',model:'gemini-2.5-flash',selection:{id:'gemini-2.5-flash',base:'https://generativelanguage.googleapis.com/v1beta',protocol:'gemini'},reasoning:'off',saveReasoning:false};
 await requestCompletion(connection(gem),[{role:'user',content:'hi'}],100,signal(),()=>{},async(url,o)=>{assert.deepEqual(JSON.parse(o.body).generationConfig.thinkingConfig,{thinkingBudget:0});return Response.json({candidates:[{content:{parts:[{text:'thought',thought:true},{text:'Story'}]},finishReason:'STOP'}]})}).then(r=>{assert.equal(r.text,'Story');assert.equal(r.reasoning,'')});
 const claude={...config,stream:false,endpoint:'https://api.anthropic.com/v1',model:'claude-opus-5-5',selection:{id:'claude-opus-5-5',base:'https://api.anthropic.com/v1',protocol:'anthropic'},saveReasoning:false};
 assert.throws(()=>connection({...claude,reasoning:'off'}),/unsupported/);
 assert.throws(()=>connection({...config,model:'claude-opus-5-5-salf',reasoning:'off'}),/unsupported/);
 await requestCompletion(connection(claude),[{role:'user',content:'hi'}],100,signal(),()=>{},async(url,o)=>{assert.deepEqual(JSON.parse(o.body).thinking,{type:'adaptive',display:'omitted'});return Response.json({content:[{type:'thinking',thinking:'thought'},{type:'text',text:'Story'}],stop_reason:'end_turn'})}).then(r=>{assert.equal(r.text,'Story');assert.equal(r.reasoning,'')});
 const haiku={...claude,model:'claude-haiku-5-5',selection:{...claude.selection,id:'claude-haiku-5-5'},reasoning:'off'};
 await requestCompletion(connection(haiku),[{role:'user',content:'hi'}],100,signal(),()=>{},async(url,o)=>{assert.deepEqual(JSON.parse(o.body).thinking,{type:'disabled'});return Response.json({content:[{type:'text',text:'Story'}],stop_reason:'end_turn'})});
});
test('reasoning stays out of subsequent context and disabled retention preserves earlier swipes',async t=>{
 const {id,n,s,story}=await setup(t);let outgoing;
 const generate=createGeneration(n,s,id,async(url,o)=>{outgoing=JSON.parse(o.body);return success()});
 let v=await generate({story:story.id,revision:0,connection:config,draft:'Hello'},signal(),()=>{});
 let rows=await history(n,v);assert.equal(rows.at(-1).extra.reasoning,'fixture');
 v=await generate({story:v.id,revision:v.revision,connection:{...config,saveReasoning:false},mode:'regenerate'},signal(),()=>{});
 rows=await history(n,v);assert.equal(rows.at(-1).extra.reasoning,'');assert.equal(rows.at(-1).swipe_info[0].extra.reasoning,'fixture');
 v=await generate({story:v.id,revision:v.revision,connection:{...config,saveReasoning:false},draft:'Next'},signal(),()=>{});
 assert.ok(!JSON.stringify(outgoing.messages).includes('fixture'));assert.equal((await history(n,v)).at(-1).extra.reasoning,'');
});

test('error diagnostics count serialized roles after merging, and omit the private text',async t=>{
 const {id,n,s,story}=await setup(t);
 const logs=[];
 const generate=createGeneration(n,s,id,async(_url,opts)=>{
  assert.deepEqual(JSON.parse(opts.body).messages.map(m=>m.role),['user']);
  return Response.json({error:{message:'unavailable'}},{status:503});
 },null,line=>logs.push(line));
 await assert.rejects(generate({story:story.id,revision:0,draft:'Private text',connection:{...config,promptPostProcessing:'single'}},signal(),()=>{}),/HTTP 503/);
 assert.equal(logs.length,1);
 const row=JSON.parse(logs[0].slice(logs[0].indexOf('{')));
 assert.deepEqual(row.roles,{system:0,user:1,assistant:0,model:0,other:0});
 assert.equal(row.params.include_usage,true);
 assert.equal(logs[0].includes('Private text'),false);
});

test('swipe trigger leaves explicit opening overrides, manual regeneration and native routes intact',async t=>{
 const {s,story}=await setup(t);
 const {defaultPreset}=await import('../lib/spectrum-core.js');
 const preset=defaultPreset();
 const active=await s.save({name:'Neutral',preset});
 await s.saveShared({settings:{preset:active.id}});
 const preview=extra=>s.preview({story:story.id,revision:0,generationMode:'regenerate',swipe:true,protocol:'openai',promptPostProcessing:'preset',...extra});
 assert.equal((await preview({swipe:false})).utilityMode,'openingSwipe');
 assert.equal((await preview({protocol:'gemini'})).utilityMode,'openingSwipe');
 assert.equal((await preview({promptPostProcessing:'none'})).utilityMode,'openingSwipe');
 preset.extensions.starlight_utility_prompts={openingSwipe:'Use a different map.'};
 await s.save({name:'Neutral',revision:active.revision,preset},active.id);
 const current=await preview({});
 assert.equal(current.utilityMode,'openingSwipe');
 assert.equal(current.messages.at(-1).content,'Use a different map.');
});

test('imported swipe generation clears stale ST metadata and restores older variant on selection',async t=>{
 const {id,n,s,lib}=await setup(t);
 const oldExtra={api:'legacy',model:'legacy-model',reasoning:'',reasoning_duration:null,reasoning_signature:null,time_to_first_token:123};
 const oldInfo={send_date:'2026-01-01T00:00:03.000Z',gen_started:'2026-01-01T00:00:00.000Z',gen_finished:'2026-01-01T00:00:03.000Z',extra:oldExtra};
 const original={name:'Guide',is_user:false,mes:'Old answer',swipes:['Old answer'],swipe_id:0,swipe_info:[oldInfo],...oldInfo,extra:{...oldExtra,tag:'keep'}};
 const {entry}=await lib.importStream(Readable.from([JSON.stringify({chat_metadata:{}})+'\n'+JSON.stringify({name:'Reader',is_user:true,mes:'A garden'})+'\n'+JSON.stringify(original)+'\n']),'Fixture.jsonl');
 let v=await n.create({source:entry.id});
 const before=await history(n,v);
 const generate=createGeneration(n,s,id,async()=>success());
 v=await generate({story:v.id,revision:v.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 let rows=await history(n,v),last=rows.at(-1),fresh=last.swipe_info[1];
 assert.deepEqual(rows.slice(0,-1),before.slice(0,-1));
 assert.deepEqual(last.swipes,['Old answer','Привет мир']);
 assert.deepEqual(last.swipe_info[0],oldInfo);
 assert.equal(last.swipe_id,1);assert.equal(last.mes,last.swipes[1]);
 for(const k of ['api','time_to_first_token','reasoning_duration','reasoning_signature'])assert(!Object.hasOwn(last.extra,k));
 assert.equal(last.extra.tag,'keep');assert.equal(last.gen_started,fresh.gen_started);assert.equal(last.gen_finished,fresh.gen_finished);
 assert(Number.isFinite(Date.parse(fresh.gen_started)));assert(Number.isFinite(Date.parse(fresh.gen_finished)));
 assert(Date.parse(fresh.gen_finished)>=Date.parse(fresh.gen_started));
 const message=(await n.snapshot(v.id)).rowIds.at(-1);
 v=await n.mutate(v.id,{revision:v.revision,op:'select',message,variant:0});
 last=(await history(n,v)).at(-1);
 for(const k of Object.keys(oldExtra))assert.deepEqual(last.extra[k],oldExtra[k]);
 assert.equal(last.gen_started,oldInfo.gen_started);
 v=await n.mutate(v.id,{revision:v.revision,op:'select',message,variant:1});
 last=(await history(n,v)).at(-1);
 for(const k of ['api','time_to_first_token','reasoning_duration','reasoning_signature'])assert(!Object.hasOwn(last.extra,k));
 assert.equal(last.gen_started,fresh.gen_started);assert.deepEqual(last.swipe_info,[oldInfo,fresh]);
});

test('global macro transaction is preview-pure, fails without writes and commits after a saved reply',async t=>{
 const {id,n,s,story}=await setup(t);
 const preset=await s.save({name:'Neutral global macro',preset:{prompts:[{identifier:'vars',name:'Vars',role:'system',content:'{{incglobalvar::counter}}'},{identifier:'chatHistory',name:'History',role:'system',marker:true}]}});
 await s.saveShared({settings:{preset:preset.id}});
 await s.variableStore.save({revision:0,values:{counter:'4'}});
 const preview=await s.preview({story:story.id,revision:story.revision,draft:'Hello'});
 assert.equal(preview.blocked,false,preview.warnings.join(';'));assert.equal(preview.globalVariableChanges.counter,'5');
 assert.equal((await s.variableStore.get()).values.counter,'4');
 const bad=createGeneration(n,s,id,async()=>new Response('unavailable',{status:503}),null,()=>{});
 await assert.rejects(bad({story:story.id,revision:story.revision,connection:config,draft:'Hello'},signal(),()=>{}));
 assert.equal((await s.variableStore.get()).values.counter,'4');
 const good=createGeneration(n,s,id,async()=>success(),null,()=>{});
 await good({story:story.id,revision:story.revision,connection:config,draft:'Hello'},signal(),()=>{});
 assert.equal((await s.variableStore.get()).values.counter,'5');
});

test('Semi-strict final wire merges five leading systems, adjacent users and sixteen late systems',async t=>{
 const {id,n,story}=await setup(t);
 const leading=Array.from({length:5},(_,i)=>({role:'system',content:'Heading '+i}));
 const tail=Array.from({length:16},(_,i)=>({role:'system',content:'Appendix '+i}));
 const raw=[...leading,{role:'user',content:'Read'},{role:'user',content:'the map'},{role:'assistant',content:'Found it'},{role:'user',content:'Continue'},...tail];
 const expected=[{role:'system',content:leading.map(m=>m.content).join('\n\n')},{role:'user',content:'Read\n\nthe map'},{role:'assistant',content:'Found it'},{role:'user',content:['Continue',...tail.map(m=>m.content)].join('\n\n')}];
 const original=structuredClone(raw);
 let current=story;
 for(const stream of [true,false])for(const profileMode of ['semi','preset']){
  const spectrum={preview:async input=>{
   assert.equal(input.promptPostProcessing,profileMode);
   return {messages:raw,transport:{mode:profileMode==='preset'?'semi':'none'},budget:{estimated:100,available:4000},settings:{output:256},versions:{preset:{id:'fixture',revision:0}}};
  }};
  let sent;
  const generate=createGeneration(n,spectrum,id,async(_url,o)=>{
   sent=JSON.parse(o.body);
   return stream?success():Response.json({choices:[{message:{content:'Map found'},finish_reason:'stop'}]});
  });
  current=await generate({story:current.id,revision:current.revision,connection:{...config,stream,promptPostProcessing:profileMode},draft:'Read the map'},signal(),()=>{});
  assert.deepEqual(sent.messages,expected);
  assert.equal(sent.stream,stream);
  assert.equal(sent.messages.filter(m=>m.role==='system').length,1);
  assert.equal(sent.messages.filter((m,i)=>i>0&&m.role===sent.messages[i-1].role).length,0);
  assert.deepEqual(raw,original);
 }
});

test('legacy profile inherits preset; explicit None and empty same-role turns remain distinct cases',async()=>{
 const {profilePromptMode,postProcessMessages}=await import('../public/prompt-transport.js');
 assert.equal(profilePromptMode(undefined),'preset');
 assert.equal(profilePromptMode(''),'preset');
 assert.equal(profilePromptMode('none'),'none');
 assert.equal(profilePromptMode('semi_tools'),'semi');
 assert.equal(connection({...config,profileId:'legacy-fixture'}).promptPostProcessing,'preset');
 assert.equal(connection({...config,profileId:'legacy-fixture',promptPostProcessing:'none'}).promptPostProcessing,'none');
 const raw=[{role:'system',content:'Heading'},{role:'system',content:''},{role:'user',content:'Read'},{role:'system',content:''},{role:'user',content:'Map'}];
 assert.deepEqual(postProcessMessages(raw,'semi'),[{role:'system',content:'Heading\n\n'},{role:'user',content:'Read\n\n\n\nMap'}]);
 assert.equal(postProcessMessages(raw,'none'),raw);
});

test('ST prompt order and preset settings are independent of message formatting mode',async t=>{
 const {id,n,s}=await setup(t);
 const card=await id.save({kind:'character',payload:{name:'Guide',description:'A traveler'}});
 const block=(identifier,content,extra={})=>({identifier,name:identifier,role:'system',content,enabled:true,...extra});
 const prompts=[block('tail','Keep the map on the desk.'),block('chatHistory','',{marker:true}),block('style','Use past tense.'),block('main','A library.')];
 const preset={prompts,prompt_order:[{character_id:100001,order:['main','style','chatHistory','tail'].map(identifier=>({identifier,enabled:true}))}],custom_prompt_post_processing:'semi',temperature:0.8,top_p:0.9,frequency_penalty:0,presence_penalty:0,openai_max_context:10000,openai_max_tokens:512};
 const record=await s.save({name:'Library order fixture',preset});
 await s.saveShared({settings:{preset:record.id,context:12000,output:1024}});
 let baseline=null,semiWire=null;
 for(const mode of ['preset','semi','strict','merge','none']){
  const story=await n.create({title:'Library fixture',text:'Opening',binding:{character:card.id}});
  const preview=await s.preview({story:story.id,revision:story.revision,draft:'Read the map.',generationMode:'send',protocol:'openai',promptPostProcessing:mode,inheritPresetSettings:true});
  assert.equal(preview.stPreset,true);
  assert.equal(preview.blocked,false,preview.warnings.join('; '));
  assert.equal(preview.settings.output,1024);
  assert.equal(preview.settings.context,12000);
  assert.equal(preview.budget.output,1024);
  assert.equal(preview.budget.context,12000);
  assert.deepEqual(preview.messages.slice(0,2).map(m=>m.content),['A library.','Use past tense.']);
  assert.ok(preview.messages.some(m=>m.content==='A traveler'),'missing dynamic character marker');
  if(baseline)assert.deepEqual(preview.messages,baseline);else baseline=preview.messages;
  let payload;
  const generate=createGeneration(n,s,id,async(_url,o)=>{assert.equal(o.headers.Accept,'*/*');payload=JSON.parse(o.body);return success()});
  await generate({story:story.id,revision:story.revision,draft:'Read the map.',connection:{...config,promptPostProcessing:mode,inheritPresetSettings:true}},signal(),()=>{});
  for(const [k,v] of Object.entries({temperature:0.8,top_p:0.9,frequency_penalty:0,presence_penalty:0,max_tokens:1024}))assert.equal(payload[k],v);
  if(mode==='preset')semiWire=payload;
  if(mode==='semi'){
   assert.deepEqual(payload,semiWire);
   assert.equal(payload.messages.filter(m=>m.role==='system').length,1);
   assert.equal(payload.messages.filter((m,i)=>i>0&&m.role===payload.messages[i-1].role).length,0);
  }
  if(mode==='none')assert.deepEqual(payload.messages,baseline);
 }
});

test('memory reasoning is isolated per stage and serialized through supported routes',async()=>{
 const {memoryConnection}=await import('../lib/generation.js');
 const base={endpoint:'https://example.invalid/v1',key:'fixture',model:'gemini-4-argon',reasoning:'high',stream:false};
 assert.equal(connection(base).params.reasoning_effort,'high');
 for(const [stage,level] of [['audit','low'],['extraction','low'],['chronicle','medium'],['epoch','medium']]){
  const c=memoryConnection(base,stage);
  assert.equal(c.params.reasoning_effort,level);
  await requestCompletion(c,[{role:'user',content:'Source'}],16000,signal(),()=>{},async(url,o)=>{const p=JSON.parse(o.body);assert.equal(p.reasoning_effort,level);assert.equal(p.max_tokens,16000);return Response.json({choices:[{message:{content:'OK'},finish_reason:'stop'}]})});
 }
 const native={...base,endpoint:'https://example.invalid/v1beta',selection:{id:base.model,base:'https://example.invalid/v1beta',protocol:'gemini'}};
 await requestCompletion(memoryConnection(native,'audit'),[{role:'user',content:'Source'}],16000,signal(),()=>{},async(url,o)=>{const p=JSON.parse(o.body);assert.equal(p.generationConfig.thinkingConfig.thinkingLevel,'low');assert.equal(p.generationConfig.maxOutputTokens,16000);return Response.json({candidates:[{content:{parts:[{text:'OK'}]},finishReason:'STOP'}]})});
 assert.equal(memoryConnection(base,'audit',{audit:'inherit'}).params.reasoning_effort,'high');
 assert.equal(memoryConnection(base,'audit',{audit:'xhigh'}).params.reasoning_effort,undefined);
 assert.equal(memoryConnection({...base,model:'unknown-model',reasoning:''},'audit').params.reasoning_effort,undefined);
 assert.equal(base.reasoning,'high');
});

test('console reasoning diagnostics distinguish actual wire settings and missing, zero or positive provider counts',async()=>{
 const {createConsoleTrace,reasoningDiagnostic,reasoningWire}=await import('../lib/console-trace.js');
 const logs=[],trace=createConsoleTrace({enabled:true,colors:false,requestedReasoning:'high',write:x=>logs.push(x)});
 const payload={generationConfig:{thinkingConfig:{thinkingLevel:'low',includeThoughts:false}}};
 trace.request(JSON.stringify(payload));trace.response({text:'Story',usage:{completion_tokens:3425},finish:'STOP'});
 const metric=()=>JSON.parse(logs.filter(x=>x.includes(' · REASONING]')).at(-1).split('\n').slice(1).join('\n'));
 assert.equal(metric().requested,'high');assert.equal(metric().wire_mode,'low');assert.equal(metric().reasoning_tokens,null);assert.equal(metric().reasoning_status,'not_reported');
 trace.request(JSON.stringify({generationConfig:{thinkingConfig:{thinkingBudget:0}}}));trace.response({text:'Story',usage:{reasoning_tokens:0}});
 assert.equal(metric().wire_mode,'off');assert.equal(metric().reasoning_status,'reported_zero');
 trace.request(JSON.stringify({reasoning_effort:'medium'}));trace.usage({reasoning_tokens:32000});trace.error(Error('length'),'provider',false);
 assert.equal(metric().wire_mode,'medium');assert.equal(metric().reasoning_tokens,32000);assert.equal(metric().reasoning_status,'reported');
 assert.equal(reasoningDiagnostic('high',null,null).wire_mode,'unavailable');
 assert.equal(reasoningWire({thinking:{type:'disabled'}}).mode,'off');
 assert.equal(reasoningWire({}).mode,'provider_default');
 assert.equal(reasoningDiagnostic('auto',reasoningWire({}),{reasoning_tokens:-1}).reasoning_tokens,null);
});

test('continue an earlier assistant reply without sending future history or changing its later rows',async t=>{
 const {id,n,s,story}=await setup(t);
 let v=await n.mutate(story.id,{revision:0,op:'append',role:'user',text:'Previous question'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:'<ru>Earlier scene</ru><en>Incomplete recap '});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'user',text:'FUTURE_USER_SENTINEL'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:'FUTURE_ASSISTANT_SENTINEL'});
 const original=await history(n,v),snap=await n.snapshot(v.id);let calls=0;
 const generate=createGeneration(n,s,id,async(url,o)=>{
  calls++;const wire=JSON.stringify(JSON.parse(o.body).messages);
  assert(wire.includes('Incomplete recap'));assert(wire.includes('Previous question'));
  assert(!wire.includes('FUTURE_USER_SENTINEL'));assert(!wire.includes('FUTURE_ASSISTANT_SENTINEL'));
  return success();
 });
 await assert.rejects(generate({story:v.id,revision:v.revision,mode:'continue',message:snap.rowIds[1],connection:config},signal(),()=>{}));assert.equal(calls,0);
 const updated=await generate({story:v.id,revision:v.revision,mode:'continue',message:snap.rowIds[2],connection:config},signal(),()=>{});
 const rows=await history(n,updated);
 assert.equal(calls,1);assert.equal(updated.messages,v.messages);
 assert.deepEqual(rows.slice(3),original.slice(3));assert.deepEqual(rows.slice(0,2),original.slice(0,2));
 assert.equal(rows[2].mes,original[2].mes+'Привет мир');assert(rows[2].swipes.includes(original[2].mes));
 assert.deepEqual((await n.snapshot(v.id)).rowIds,snap.rowIds);
 const undo=await n.mutate(v.id,{revision:updated.revision,op:'undo'});assert.deepEqual(await history(n,undo),original);
});

test('audit of the current revision reads the completed historical recap, never the old swipe',async t=>{
 const {id,n,s,story}=await setup(t);
 const {buildAuditInput}=await import('../lib/evidence-service.js');
 let v=await n.mutate(story.id,{revision:0,op:'append',role:'user',text:'Look at the door.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:'<ru>The door opened.</ru><en>The door '});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'user',text:'Walk on.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:'<ru>They walked on.</ru><en>They walked on.</en>'});
 const snap=await n.snapshot(v.id);
 const generate=createGeneration(n,s,id,async()=>streamResponse([event({choices:[{delta:{content:'opened. COMPLETE_RECAP_SENTINEL</en>'},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']));
 const updated=await generate({story:v.id,revision:v.revision,mode:'continue',message:snap.rowIds[2],connection:config},signal(),()=>{});
 const read=async revision=>{const rows=[];for await(const row of n.contextRows(v.id,revision))rows.push(row);return rows};
 const before=await read(v.revision),after=await read(updated.revision);
 assert.equal(before[2]._memoryRef.id,after[2]._memoryRef.id);
 assert.notEqual(before[2]._memoryRef.hash,after[2]._memoryRef.hash);
 assert.equal(after[2].mes,before[2].mes+'opened. COMPLETE_RECAP_SENTINEL</en>');
 assert(after[2].swipes.includes(before[2].mes));
 const make=async revision=>{
  const record=await n.memory(v.id,revision);
  record.memory={...record.memory,candidates:[{id:'candidate',origin:'model',kind:'anima',category:'object',scope:'current',slot:'object:door',message:1,source:before[0]._memoryRef,quote:before[0].mes,text:'Opening',hidden:false,knows:[]}]};
  const input=await buildAuditInput(n,{story:v.id,context:100000,maxOutput:32000},{method:'fixture',measure:async m=>JSON.stringify(m).length},record);
  return JSON.parse(input.messages[1].content).records.find(row=>row.message===3);
 };
 const oldPacket=await make(v.revision),newPacket=await make(updated.revision);
 assert.equal(oldPacket.sourceKind,'original');
 assert.equal(newPacket.sourceKind,'recap');
 assert.equal(newPacket.text,'The door opened. COMPLETE_RECAP_SENTINEL');
 assert(!oldPacket.text.includes('COMPLETE_RECAP_SENTINEL'));
});

test('open recap Continue requests only a suffix and rejects a restarted structured message without replacing the original swipe',async t=>{
 const {id,n,s,story}=await setup(t);
 const initial='<ru>A door opened.</ru><en><details closed><summary>Recap</summary>The door ';
 let v=await n.mutate(story.id,{revision:0,op:'append',role:'user',text:'Look at the door.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:initial});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'user',text:'Walk on.'});
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'assistant',text:'Later scene'});
 const snap=await n.snapshot(v.id),original=await history(n,v);let restart=true,calls=0;
 const generate=createGeneration(n,s,id,async(url,o)=>{
  calls++;assert(JSON.stringify(JSON.parse(o.body).messages).includes('Continue the already open English recap only.'));
  const content=restart?'<mobile_header location="Test"/><ru>A different scene.</ru><en>A different recap.</en>':'opened.</details></en>';
  return streamResponse([event({choices:[{delta:{content},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const body={story:v.id,revision:v.revision,mode:'continue',message:snap.rowIds[2],connection:config};
 await assert.rejects(generate(body,signal(),()=>{}),/restarted the message/);
 assert.equal((await n.snapshot(v.id)).revision,v.revision);assert.deepEqual(await history(n,v),original);
 restart=false;const updated=await generate(body,signal(),()=>{});
 const after=await history(n,updated);assert.equal(after[2].mes,initial+'opened.</details></en>');
 assert.deepEqual(after.slice(3),original.slice(3));assert.equal(calls,2);
});

test('memory delivery confirms exact text only in actual provider content',()=>{
 const d=createMemoryDelivery({memory:{mode:'chronicle'},messages:[{role:'system',content:'HIDDEN · only James knows'},{role:'system',content:'The ship left Calais'},{role:'user',content:'not a memory'}],trace:[{source:'memory:verified',role:'system',estimatedTokens:8},{source:'memory:recall:volume:0',role:'system',estimatedTokens:7},{source:'history:1',role:'user'}]},'send');
 assert.equal(d.entries.length,2);assert.equal(d.wireObserved,false);
 confirmMemoryDelivery(d,JSON.stringify({systemInstruction:{parts:[{text:'Prefix\\nHIDDEN · only James knows'}]},contents:[{role:'user',parts:[{text:'not a memory'}]}],unused:'The ship left Calais'}));
 assert.equal(d.wireObserved,true);assert.equal(d.entries[0].confirmed,true);assert.equal(d.entries[1].confirmed,false);
});
test('memory delivery is saved per generation variant and remains immutable after memory changes',async t=>{
 const {id,n,s,story}=await setup(t);
 let current=await n.mutate(story.id,{op:'memory',revision:story.revision,action:{type:'summary-only'}});
 current=await n.mutate(story.id,{op:'memory',revision:current.revision,action:{type:'summary-current-edit',text:'Historical anchor one.'}});
 const generate=createGeneration(n,s,id,async()=>success());
 current=await generate({story:story.id,revision:current.revision,connection:config,draft:'Hello'},signal(),()=>{});
 const snapshot=await n.snapshot(story.id),message=snapshot.rowIds.at(-1);
 const first=await n.readMemoryDelivery(story.id,message,snapshot.revision,0);
 assert.ok(first?.entries.some(e=>e.text.includes('Historical anchor one.')&&e.confirmed));
 current=await n.mutate(story.id,{op:'memory',revision:current.revision,action:{type:'summary-current-edit',text:'Historical anchor two.'}});
 current=await generate({story:story.id,revision:current.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 const after=await n.snapshot(story.id);
 assert.deepEqual(await n.readMemoryDelivery(story.id,message,after.revision,0),first);
 const second=await n.readMemoryDelivery(story.id,message,after.revision,1);
 assert.ok(second?.entries.some(e=>e.text.includes('Historical anchor two.')&&e.confirmed));
 assert.ok(!second.entries.some(e=>e.text.includes('Historical anchor one.')));
 const branch=await n.mutate(story.id,{revision:after.revision,op:'branch',message,title:'Historical branch'});
 assert.notEqual(branch.id,story.id);
 assert.deepEqual(await n.readMemoryDelivery(branch.id,message,branch.revision,0),first);
 assert.deepEqual(await n.readMemoryDelivery(branch.id,message,branch.revision,1),second);
});

test('memory delivery snapshots relevance independently of later compiler changes',async t=>{
 const {n,story}=await setup(t);
 const preview={memory:{mode:'chronicle',evidence:{relevanceSnapshot:{version:1,counts:{'direct-history':1},total:1,items:[{id:'f1',reason:'direct-history',chosen:true}],truncated:false}}},messages:[{role:'system',content:'A lantern was found.'}],trace:[{source:'memory:verified',role:'system'}]};
 preview.memory.awakening={version:1,status:'local-e5',ms:125,ranking:{items:[{id:'f1',e5Rank:1,similarity:.8,admitted:true}]}};
 preview.memory.narrativeLoops={arcs:1,annotationsDeferred:6,historicalPoses:2};
 const d=createMemoryDelivery(preview,'send');preview.memory.narrativeLoops.annotationsDeferred=0;assert.equal(d.narrativeLoops.annotationsDeferred,6);preview.memory.evidence.relevanceSnapshot.items[0].reason='budget';preview.memory.awakening.ranking.items[0].similarity=.1;
 assert.equal(d.awakening.ranking.items[0].similarity,.8);
 assert.equal(d.relevance.items[0].reason,'direct-history');
 confirmMemoryDelivery(d,JSON.stringify({messages:[{role:'system',content:'A lantern was found.'}]}));
 const ref=await n.saveMemoryDelivery(d);assert(ref?.hash);
 const saved=await n.commitGeneration(story.id,{revision:story.revision,mode:'send',draft:'Hello',result:{text:'A reply.',model:'fixture',memoryTraceRef:ref}});
 const snap=await n.snapshot(story.id),loaded=await n.readMemoryDelivery(story.id,snap.rowIds.at(-1),saved.revision,0);
 assert.deepEqual(loaded.relevance,d.relevance);assert.deepEqual(loaded.awakening,d.awakening);assert.deepEqual(loaded.narrativeLoops,d.narrativeLoops);assert.equal(loaded.entries[0].confirmed,true);
});

test('All explicit and inherited prompt modes reach final OpenAI requests with invariant HTTP headers',async t=>{
 const {id,n,story}=await setup(t);
 const msg=(role,content)=>({role,content});
 const raw=[msg('system','S1'),msg('system','S2'),msg('assistant','Opening'),msg('system','Memory'),msg('user','U1'),msg('user','U2'),msg('assistant','A'),msg('system','Tail')];
 const expected={
  none:raw,
  merge:[msg('system','S1\n\nS2'),msg('assistant','Opening'),msg('system','Memory'),msg('user','U1\n\nU2'),msg('assistant','A'),msg('system','Tail')],
  semi:[msg('system','S1\n\nS2'),msg('assistant','Opening'),msg('user','Memory\n\nU1\n\nU2'),msg('assistant','A'),msg('user','Tail')],
  strict:[msg('system','S1\n\nS2'),msg('user','[Start a new chat]'),msg('assistant','Opening'),msg('user','Memory\n\nU1\n\nU2'),msg('assistant','A'),msg('user','Tail')],
  single:[msg('user','S1\n\nS2\n\nOpening\n\nMemory\n\nU1\n\nU2\n\nA\n\nTail')]
 };
 const before=structuredClone(raw);let current=story;
 for(const mode of Object.keys(expected))for(const inherited of [false,true])for(const stream of [false,true]){
  const profileMode=inherited?'preset':mode;
  const spectrum={preview:async input=>{
   assert.equal(input.promptPostProcessing,profileMode);
   return {messages:raw,transport:{mode:inherited?mode:'semi'},budget:{estimated:100,available:4000},settings:{output:256},versions:{preset:{id:'fixture',revision:0}}};
  }};
  let calls=0;
  const generate=createGeneration(n,spectrum,id,async(url,o)=>{
   calls++;const actual=JSON.parse(o.body),headers=new Headers(o.headers);
   assert.deepEqual(actual.messages,expected[mode],mode+' inherited='+inherited+' stream='+stream);
   assert.equal(actual.stream,stream);
   assert.equal(url.href,'https://example.invalid/v1/chat/completions');
   assert.equal(o.method,'POST');assert.equal(o.redirect,'error');
   assert.equal(headers.get('authorization'),'Bearer test-key');
   assert.equal(headers.get('content-type'),'application/json');
   assert.equal(headers.get('accept'),stream?'text/event-stream':'application/json');
   assert.equal(headers.get('x-api-key'),null);assert.equal(headers.get('x-goog-api-key'),null);
   return stream?success():Response.json({choices:[{message:{content:'Map found'},finish_reason:'stop'}]});
  });
  current=await generate({story:current.id,revision:current.revision,connection:{...config,stream,promptPostProcessing:profileMode,inheritPresetSettings:false},draft:'Read the map'},signal(),()=>{});
  assert.equal(calls,1);assert.deepEqual(raw,before);
 }
});
test('Single retains empty blocks in exactly one user turn',async()=>{
 const {postProcessMessages}=await import('../lib/prompt-postprocessing.js');
 const raw=[{role:'system',content:'Instructions'},{role:'user',content:'Read'},{role:'assistant',content:'Opening'},{role:'system',content:''}];
 assert.deepEqual(postProcessMessages(raw,'single',{user:'Ada',char:'Rowan'}),[{role:'user',content:'Instructions\n\nAda: Read\n\nRowan: Opening\n\n'}]);
});
test('All native prompt modes keep their protocol headers and explicit adaptation boundary',async()=>{
 const input=[{role:'system',content:'S1'},{role:'system',content:'S2'},{role:'user',content:'U1'},{role:'user',content:'U2'},{role:'assistant',content:'A'},{role:'system',content:'Memory'},{role:'user',content:'Go'}];
 for(const protocol of ['gemini','anthropic'])for(const mode of ['none','merge','semi','strict','single'])for(const stream of [false,true]){
  const c={...connection({...config,promptPostProcessing:mode,stream}),protocol,params:{},adaptSystem:false};
  let calls=0;
  const fetcher=async(_url,o)=>{
   calls++;const p=JSON.parse(o.body),turns=p.messages??p.contents,headers=new Headers(o.headers);
   assert.deepEqual(turns.map(x=>x.role),mode==='single'?['user']:['user',protocol==='gemini'?'model':'assistant','user']);
   for(const value of ['S1','S2','U1','U2','Memory','Go'])assert(JSON.stringify(p).includes(value));
   assert.equal(o.method,'POST');assert.equal(o.redirect,'error');
   assert.equal(headers.get('authorization'),'Bearer test-key');assert.equal(headers.get('content-type'),'application/json');
   assert.equal(headers.get('accept'),stream?'text/event-stream':'application/json');
   assert.equal(headers.get('x-goog-api-key'),protocol==='gemini'?'test-key':null);
   assert.equal(headers.get('x-api-key'),protocol==='anthropic'?'test-key':null);
   assert.equal(headers.get('anthropic-version'),protocol==='anthropic'?'2023-06-01':null);
   const result=protocol==='gemini'?{candidates:[{content:{parts:[{text:'OK'}]},finishReason:'STOP'}]}:{content:[{type:'text',text:'OK'}],stop_reason:'end_turn'};
   return stream?streamResponse([event(result)]):Response.json(result);
  };
  if(['none','merge'].includes(mode)){
   await assert.rejects(requestCompletion(c,input,100,signal(),()=>{},fetcher),/cannot preserve interleaved system roles/);
   assert.equal(calls,0);
   c.adaptSystem=true;
  }
  await requestCompletion(c,input,100,signal(),()=>{},fetcher);
  assert.equal(calls,1);
 }
});

test('Armed raw JSON capture preserves every provider field before extraction and never changes generation',async t=>{
 const {id,n,s,story}=await setup(t);
 const {createObservatory}=await import('../lib/observatory.js');
 const root=await mkdtemp(join(tmpdir(),'starlight-raw-response-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const obs=createObservatory(root);
 const original='{\n "choices":[{"message":{"content":"<ru>Incomplete."},"finish_reason":"stop"},{"message":{"content":"Other choice"},"finish_reason":"length"}],\n "usage":{"prompt_tokens":50,"completion_tokens":10},"upstream":{"finishReason":"MAX_TOKENS","extra":"unknown"}\n}';
 const requests=[];
 const generate=createGeneration(n,s,id,async(url,options)=>{requests.push(JSON.parse(options.body));return new Response(original,{status:200,headers:{'content-type':'application/json'}})},obs);
 const connectionConfig={...config,stream:false};
 assert.equal(obs.rawResponse(story.id),null);
 obs.armRawResponse(story.id);
 const saved=await generate({story:story.id,revision:0,connection:connectionConfig,draft:'Hello'},signal(),()=>{});
 const capture=obs.rawResponse(story.id);
 assert.ok(capture);assert.equal(capture.body,original);assert.equal(capture.receivedBytes,Buffer.byteLength(original));assert.equal(capture.httpStatus,200);assert.equal(capture.credentialRedacted,false);
 assert.equal(JSON.parse(capture.body).upstream.finishReason,'MAX_TOKENS');
 const record=await obs.record(capture.id);assert.equal(record.finish,'stop');assert.equal(record.integrity.provider.structure.status,'incomplete');
 const rows=await history(n,saved);assert.equal(rows.at(-1).mes,'<ru>Incomplete.');
 assert.equal(requests.length,1);assert.equal(requests[0].stream,false);
 assert.equal(obs.rawResponseStatus(story.id).armed,false);assert.equal(obs.rawResponseStatus(story.id).pending,false);
 assert.equal(obs.rawResponse('b'.repeat(32)),null);
 assert.equal(createObservatory(root).rawResponse(story.id),null);
 obs.clearRawResponse(story.id);assert.equal(obs.rawResponse(story.id),null);
});

test('close-relationship continuity reaches the real Chronicle generation request without extra calls',async t=>{
 const {id,n,s}=await setup(t);
 const card=await id.save({kind:'character',payload:{name:'Alec',description:'An adult character.'}});
 let story=await n.create({title:'Relationship continuity fixture',text:'<ru>Two adult partners had tea.</ru><en><details closed><summary>recap</summary>Two adult partners had tea.</details></en>',binding:{character:card.id}});
 const preference={op:'ADD',id:'alec_prefers_quiet_affection',kind:'preference',text:'Alec explicitly prefers quiet affection with Robin.',scope:'HIDDEN',known:['Alec','Robin']};
 const namedPreference={op:'ADD',id:'alec_named_preference',kind:'preference',text:'Alec stated that he has a foot fetish.',scope:'HIDDEN',known:['Alec','Robin']};
 const reply='<ru>Alec told Robin that he prefers quiet affection and has a foot fetish.</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([preference,namedPreference])+'-->\n<en><details closed><summary>recap</summary>Alec told Robin about his preferences, quiet affection and a foot fetish.</details></en>';
 let requests=0,sent;
 const generate=createGeneration(n,s,id,async(_url,o)=>{
  requests++; sent=JSON.parse(o.body);
  return Response.json({choices:[{message:{content:reply},finish_reason:'stop'}]});
 });
 story=await generate({story:story.id,revision:story.revision,connection:{...config,stream:false},draft:'Continue their conversation.'},signal(),()=>{});
 assert.equal(requests,1);
 const instruction=sent.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 assert.match(instruction,/Preserve in the recap explicitly established or changed adult relationship preferences/);
 assert.match(instruction,/never prescribe a repeated scene, imply present consent/);
 assert.match(instruction,/NPC INITIATIVE: Let NPCs initiate conversations, proposals and shared activities/);
 assert.match(instruction,/without automatic escalation or forced novelty/);
 assert.match(instruction,/Distinguish wish or fantasy, proposal, experience and confirmed preference/);
 assert.match(instruction,/partner-specific or situational qualifiers, and meaningful shared rituals, nicknames or jokes/);
 assert.match(instruction,/Unfulfilled wishes and proposals may be remembered when relevant, never treated as completed events, obligations or consent/);
 assert.match(instruction,/Let each character use only what they actually know about the other/);
 assert.match(instruction,/free to accept, decline or redirect; remember only what actually happens/);
 assert.match(instruction,/never assume a lasting liking from one scene or compliance/);
 assert.match(instruction,/Name established adult sexual preferences or fetishes using precise neutral terminology without euphemisms/);
 assert.match(instruction,/For consequential adult intimate encounters, preserve the specific non-graphic episode/);
 assert.match(instruction,/not merely that intimacy occurred/);
 assert.match(instruction,/Distinguish giving from receiving whenever the roles are meaningful and explicitly supported/);
 assert.match(instruction,/leave unestablished roles unknown/);
 assert.match(instruction,/retain the precise neutral name of an established adult sexual preference or fetish rather than generalizing it to affection/);
 const p=await s.preview({story:story.id,revision:story.revision,draft:'A new day',generationMode:'send'});
 const wire=p.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 assert.match(wire,/"id":"alec_prefers_quiet_affection"[^\n]*"kind":"preference"[^\n]*"scope":"HIDDEN"[^\n]*"known":\["Alec","Robin"\]/);
 assert.match(wire,/"id":"alec_named_preference"[^\n]*"text":"Alec stated that he has a foot fetish\."[^\n]*"scope":"HIDDEN"[^\n]*"known":\["Alec","Robin"\]/);
 assert.equal(requests,1);
});

test('relationship preferences remain restricted, and later evidence updates rather than duplicates them',async()=>{
 const {replayAnima,animaPrompt}=await import('../lib/world-pulse/anima.mjs');
 const {HISTORICAL_CHRONICLE_RULES,EVIDENCE_LAYER_RULES,ANIMA_CONTINUITY_RULES}=await import('../lib/memory-layers.js');
 const {combinedInstruction}=await import('../lib/chronicle-evidence.js');
 const {AUDIT_INSTRUCTION}=await import('../lib/astral-auditor.js');
 for(const prompt of [HISTORICAL_CHRONICLE_RULES,EVIDENCE_LAYER_RULES,combinedInstruction('both')]){
  assert.match(prompt,/only repeated distinct original episodes can support an inferred tendency/);
  assert.match(prompt,/Keep private details in restricted records with actual confirmed knowers/);
  assert.match(prompt,/No explicit sexual descriptions or sexual details involving minors/);
  assert.match(prompt,/foot fetish/);
  assert.match(prompt,/A neutral name alone is not an explicit description/);
  assert.match(prompt,/Record what made this occasion different from earlier ones/);
  assert.match(prompt,/a privately expressed wish or fantasy, a proposal, an attempted or experienced event, and an explicitly confirmed lasting preference/);
  assert.match(prompt,/Retain expressed decisions to repeat, reconsider or decline/);
  assert.match(prompt,/partner-specific versus general preferences and temporary context/);
  assert.match(prompt,/Preserve distinctive shared nicknames, private jokes, rituals/);
  assert.match(prompt,/Keep each private episode and any distinct preference disclosures restricted/);
  assert.match(prompt,/Distinguish giving from receiving whenever the roles are meaningful and explicitly supported/);
  assert.match(prompt,/mutual only if both directions are established/);
 }
 assert.match(ANIMA_CONTINUITY_RULES,/specific to owner, counterpart \(if relevant\) and aspect/);
 assert.match(ANIMA_CONTINUITY_RULES,/Keep giving and receiving preferences separate/);
 assert.match(AUDIT_INSTRUCTION,/Verify the direction against the original source/);
 const {ANIMA_GUIDANCE}=await import('../lib/world-pulse/anima.mjs');
 assert.match(ANIMA_GUIDANCE,/Keep distinct directions separate/);
 assert.match(ANIMA_GUIDANCE,/leave unestablished roles unknown/);
 assert.match(AUDIT_INSTRUCTION,/do not promote a single encounter, compliance, silence or retelling to a stable liking/);
 assert.match(AUDIT_INSTRUCTION,/A factual name alone is not an explicit sexual description/);
 assert.match(AUDIT_INSTRUCTION,/retain supported distinguishing non-graphic details and consequences rather than reducing the whole event to generic intimacy/);
 assert.match(AUDIT_INSTRUCTION,/do not infer a reaction, promise or stable preference from the event alone/);
 const {CHRONOS_RULES,AWARENESS_PROJECTION_RULES}=await import('../lib/chronos.js');
 assert.match(CHRONOS_RULES,/relationship, shared experience or narrator access alone does not establish knowledge/);
 assert.match(AWARENESS_PROJECTION_RULES,/private disclosures remain limited to their evidenced audience/);
 const row=(prose,ops)=>({mes:'<ru>'+prose+'</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify(ops)+'-->\n<en><details closed><summary>recap</summary>'+prose+'</details></en>'});
 const id='alec_prefers_quiet_affection',first='Alec told Robin he prefers quiet affection.',later='Alec told Robin he now prefers more spontaneous affection.';
 const old=row(first,[{op:'ADD',id,kind:'preference',text:first,scope:'HIDDEN',known:['Alec','Robin']}]);
 const invalid=row('A visitor arrived.',[{op:'UPDATE',id,text:later,known:['Alec','Robin','Visitor']}]);
 const updated=row(later,[{op:'UPDATE',id,text:later}]);
 const denied=replayAnima([old,invalid]);
 assert.equal(denied.errors.length,1);
 assert.equal(denied.active[0].text,first);
 const replay=replayAnima([old,updated]);
 assert.equal(replay.errors.length,0);
 assert.equal(replay.active.length,1);
 assert.equal(replay.active[0].text,later);
 assert.deepEqual(replay.active[0].known,['Alec','Robin']);
 assert.equal(replay.protectedHistory[0].text,first);
 assert.match(animaPrompt(replay),/Historical \/ other-branch HIDDEN evidence \(not current\)/);
});

test('Chronicle input preserves distinct sourced relationship episodes for compression',async t=>{
 const {id,n}=await setup(t);
 const card=await id.save({kind:'character',payload:{name:'Alec',description:'An adult character.'}});
 const first='On Monday Alec proposed a quiet evening with Robin; Robin accepted. They discussed a boundary and afterward shared tea by the window.';
 const second='On Friday Robin suggested another evening; Alec agreed and explained his changed preference for spontaneous affection.';
 const envelope=prose=>'<ru>'+prose+'</ru><en><details closed><summary>recap</summary>'+prose+'</details></en>';
 let story=await n.create({title:'Distinct episode fixture',text:envelope(first),binding:{character:card.id}});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'Later that week.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text:envelope(second)});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'The next morning.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'volume-draft',from:1,to:3}});
 const {memory}=await n.memory(story.id,story.revision);
 const {buildAuxiliaryInput}=await import('../lib/memory-auxiliary.js');
 const input=await buildAuxiliaryInput(n,{story:story.id,revision:story.revision,kind:'chronicle',draftId:memory.draft.id,context:100000,maxOutput:8000});
 assert.match(input.messages[0].content,/Record what made this occasion different from earlier ones/);
 assert.match(input.messages[0].content,/Keep each private episode and any distinct preference disclosures restricted/);
 const data=JSON.parse(input.messages[1].content);
 const records=Array.isArray(data)?data:data.records;
 assert.ok(records.some(r=>r.message===1&&r.text.includes(first)));
 assert.ok(records.some(r=>r.message===3&&r.text.includes(second)));
});

test('private inside joke can be recovered from an old player turn without a new model call',async t=>{
 const {id,n,s}=await setup(t);
 const character=await id.save({kind:'character',payload:{name:'Bea',description:'A traveler'}});
 const persona=await id.save({kind:'persona',name:'Ada',description:'A traveler'});
 let story=await n.create({title:'Joke fixture',text:'<ru>Bea lent Ada a kettle.</ru><en><details closed><summary>recap</summary>Bea lent Ada a kettle.</details></en>',binding:{character:character.id,persona:persona.id}});
 const quote='The kettle has declared independence.';
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'"'+quote+'"'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text:'<ru>Bea laughed.</ru><en><details closed><summary>recap</summary>Bea laughed at Ada’s political joke.</details></en>'});
 const candidate={kind:'genesis',category:'quote',message:2,quote,text:'Ada → Bea: joking about the borrowed kettle; significance: political metaphor for borrowed household objects',scope:'current',slot:'',due:'',hidden:true,knows:['Ada','Bea']};
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'manual',from:2,to:2,items:[candidate]}});
 let memory=(await n.memory(story.id,story.revision)).memory;
 assert.equal(memory.candidates.length,1);
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-review',items:[{id:memory.candidates[0].id,decision:'approve'}]}});
 memory=(await n.memory(story.id,story.revision)).memory;
 assert.equal(memory.facts.length,1);assert.equal(memory.facts[0].quote,quote);assert.deepEqual(memory.facts[0].knows,['Ada','Bea']);
 const p=await s.preview({story:story.id,revision:story.revision,draft:'Ada returns the kettle.',generationMode:'send'});
 const wire=p.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
 assert.match(wire,/inside jokes, playful metaphors, nicknames, shared vocabulary and memorable banter equal priority/);
 assert.match(wire,/For any relationship, briefly retain the concrete premise and occasion of a distinctive joke/);
 assert.match(wire,/HIDDEN · KNOWS: Ada, Bea[^\n]*ECHO[^\n]*EXACT WORDS: "The kettle has declared independence\."/);
});

test('manual Anima review repairs recap citations with exact same-source original proof, independently per candidate',async t=>{
 const {n}=await setup(t);
 const originalA='Ада подозревала, что ключ украли.',recapA='Ada suspected the key was stolen.';
 const originalB='Беа больше не доверяла проводнику.',recapB='Bea doubted the guide.';
 const row=(a,b,owner)=>'<ru>'+a+'</ru>\n<!--SC_MEMORY\nINTERIOR [BELIEF | owner: '+owner+' | known: '+owner+']: '+b+'\n-->\n<en><details closed><summary>recap</summary>The afternoon passed.</details></en>';
 const {mirrorIssue}=await import('../lib/psyche-mirror.js');
 assert.match(mirrorIssue({quote:recapA},{mes:row(originalA,recapA,'Ada')}),/psychological recap annotation is attribution/);
 let story=await n.create({title:'Source repair fixture',text:row(originalA,recapA,'Ada')});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text:row(originalB,recapB,'Bea')});
 const proposal=(message,quote,owner,slot)=>({kind:'anima',category:'condition',scope:'current',message,quote,text:quote,slot:'condition:psyche:'+slot,hidden:true,knows:[owner]});
 const items=[proposal(1,recapA,'Ada','ada:key'),proposal(2,recapB,'Bea','bea:guide')];
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',from:1,to:2,kind:'anima',origin:'model',items}});
 let m=(await n.memory(story.id,story.revision)).memory;
 assert.equal(m.candidates.length,2);
 const [a,b]=m.candidates;
 const review=async items=>{story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-review',items}});return (await n.memory(story.id,story.revision)).memory};
 m=await review([a,b].map(c=>({id:c.id,decision:'approve'})));
 assert.equal(m.candidates.length,2);assert.equal(m.facts.length,0);
 assert.ok(m.evidenceReport.results.every(r=>r.status==='error'&&r.needsOriginal===true));
 let sources=await n.originalCitations(story.id,story.revision,a.id);
 assert.equal(sources.missing.length,1);assert.equal(sources.missing[0].message,1);assert.equal(sources.missing[0].text,originalA);
 m=await review([{id:a.id,decision:'approve',citationProofs:[{message:2,quote:originalB}]},{id:b.id,decision:'approve',citationProofs:[{message:2,quote:originalB}]}]);
 assert.equal(m.candidates.length,1);assert.equal(m.candidates[0].id,a.id);
 assert.equal(m.facts.length,1);assert.deepEqual(m.facts[0].knows,['Bea']);assert.equal(m.facts[0].quote,originalB);
 assert.equal(m.evidenceReport.results[0].status,'error');assert.equal(m.evidenceReport.results[1].status,'approve');
 m=await review([{id:a.id,decision:'approve',citationProofs:[{message:1,quote:recapA}]}]);
 assert.equal(m.candidates.length,1);
 m=await review([{id:a.id,decision:'approve',citationProofs:[{message:1,quote:originalA}]}]);
 assert.equal(m.candidates.length,0);assert.equal(m.facts.length,2);
 assert.equal(m.facts[1].quote,originalA);assert.deepEqual(m.facts[1].knows,['Ada']);assert.equal(m.facts[1].hidden,true);
 assert.equal(m.facts[1].auditRevision.previousCitations[0].quote,recapA);
});

test('manual review consolidates only an identical already verified Anima assertion',async()=>{
 const {evidenceAction}=await import('../lib/evidence-core.js');
 const {emptyMemory}=await import('../lib/memory-core.js');
 const quote='Ada distrusted the messenger.',source={id:'row',hash:'hash'},refs=[source],read=async()=>({mes:'<ru>'+quote+'</ru><en><details closed><summary>recap</summary>Ada distrusted the messenger.</details></en>'});
 const record={kind:'anima',category:'condition',scope:'current',slot:'condition:psyche:ada:messenger',hidden:true,knows:['Ada'],message:1,source,quote,text:quote,due:''};
 const state=emptyMemory();state.mode='chronicle';
 const old={...record,id:'saved',approvedAt:'2026-01-01'};
 state.facts=[old];state.candidates=[{...record,id:'duplicate'},{...record,id:'different',uncertainty:'later state unknown'}];
 await evidenceAction(state,{type:'evidence-review',items:[{id:'duplicate',decision:'approve'},{id:'different',decision:'approve'}]},refs,read);
 assert.deepEqual(state.facts,[old]);assert.deepEqual(state.candidates.map(c=>c.id),['different']);
 assert.equal(state.evidenceReport.results[0].status,'consolidated');assert.equal(state.evidenceReport.results[0].duplicateOf,'saved');
 assert.equal(state.evidenceReport.results[1].status,'error');
 assert.equal(state.evidenceAuditLog[0].duplicateOf,'saved');
});

test('ordinary and explicit Manual-mode Anima audits repair old Psyche annotations in one provider request',async t=>{
 const {n}=await setup(t);
 const {createEvidenceService,buildAuditInput}=await import('../lib/evidence-service.js');
 const original='Ада подозревала,⠀что ключ украли.',recap='Ada suspected the key was stolen.';
 const absent='Bea believed the guide was lying.';
 const storyRow=(prose,annotation,owner)=>'<ru>'+prose+'</ru>\n<!--SC_MEMORY\nINTERIOR [BELIEF | owner: '+owner+' | known: '+owner+']: '+annotation+'\n-->\n<en><details closed><summary>recap</summary>They walked home.</details></en>';
 for(const manual of [false,true]){
  const shared=await n.chronicleSettings.get();
  await n.chronicleSettings.save({revision:shared.revision,settings:{auditorMode:manual?'manual':'intelligent',recent:1,budget:20000,recapsPerVolume:20,volumesPerEpoch:5,reservePercent:10,context:100000,maxOutput:8192}});
  let story=await n.create({title:'Audit repair fixture '+manual,text:storyRow(original,recap,'Ada')});
  story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text:storyRow('Беа открыла дверь.',absent,'Bea')});
  story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
  const candidate=(message,quote,owner,slot)=>({kind:'anima',category:'condition',scope:'current',message,quote,text:quote,slot:'condition:psyche:'+slot,hidden:true,knows:[owner]});
  const items=[candidate(1,recap,'Ada','ada:key'),candidate(2,absent,'Bea','bea:guide')];
  if(manual)story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'anima',from:1,to:2,items}});
  else{
   // Exercise the automatic post-volume entry point with an actual applied
   // Chronicle volume carrying the bundled extraction proposals.
   story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'They rested.'});
   story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'volume-draft',from:1,to:2}});
   const draft=(await n.memory(story.id,story.revision)).memory.draft;
   story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'volume-generated-edit',id:draft.id,text:'Two historical scenes.',jobId:'fixture-job',finish:'stop',bundledEvidence:{kind:'anima',items,questions:[]}}});
   story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'volume-apply',id:draft.id}});
  }
  const record=await n.memory(story.id,story.revision);
  assert.equal(record.memory.candidates.length,2);assert.ok(record.memory.candidates.every(c=>!c.citationRepair));
  const input=await buildAuditInput(n,{story:story.id,context:100000,maxOutput:8192},{method:'fixture',measure:async m=>JSON.stringify(m).length},record);
  const packet=JSON.parse(input.messages[1].content);
  assert.ok(packet.candidates.every(c=>c.psycheCitation&&c.citationRepair?.[0]===c.message));
  assert.match(input.messages[0].content,/restricted psychological Anima with citationRepair/);
  assert.ok(packet.evidence.some(e=>e.message===1&&e.original?.complete&&e.original.text.includes('Ада подозревала,')));
  if(manual){
   const {auditFingerprint}=await import('../lib/astral-auditor.js');
   const candidates=record.memory.candidates;
   story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Recap annotation not independently verified'}))}});
   for(const c of candidates)story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-quarantine-restore',id:c.id}});
   const restored=await n.memory(story.id,story.revision);
   assert.ok(restored.memory.candidates.every(c=>c.auditRestored));
   assert.equal(await buildAuditInput(n,{story:story.id,context:100000,maxOutput:8192},{method:'fixture',measure:async m=>JSON.stringify(m).length},restored),null);
  }
  let calls=0;
  const extract=createEvidenceService(n,null,async(url,o)=>{
   calls++;
   const sent=JSON.parse(o.body),p=JSON.parse(sent.messages.at(-1).content);
   assert.equal(p.candidates.length,2);
   const a=p.candidates.find(c=>c.message===1),b=p.candidates.find(c=>c.message===2);
   const normalized=original.replaceAll('⠀',' ');
   const decisions=[{id:a.id,decision:'approve',reason:'Same state visible in original',privacy:'restricted',confirmedKnows:['Ada'],permissionProof:[{name:'Ada',message:1,quote:normalized}],citationProofs:[{message:1,quote:normalized}]},{id:b.id,decision:'quarantine',reason:'Only the annotation supports this belief'}];
   return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
  });
  const body={story:story.id,revision:story.revision,auditOnly:true,connection:config,context:100000,maxOutput:8192};
  if(manual){const no=await extract(body,signal());assert.equal(no.auditStatus,'manual');assert.equal(calls,0);}
  const result=await extract({...body,...(manual?{psycheRepairOnly:true}:{automaticVolumeAudit:true})},signal());
  assert.equal(calls,1);assert.equal(result.auditStatus,'completed');
  const m=(await n.memory(story.id,result.revision)).memory;
  assert.equal(m.candidates.length,0);assert.equal(m.facts.length,1);assert.equal(m.evidenceQuarantine.length,1);
  assert.equal(m.facts[0].quote,original);assert.deepEqual(m.facts[0].knows,['Ada']);assert.equal(m.facts[0].hidden,true);
  assert.equal(m.facts[0].permissionProof[0].quote,original);assert.equal(m.facts[0].auditRevision.previousCitations[0].quote,recap);
  assert.equal((await n.chronicleSettings.get()).settings.auditorMode,manual?'manual':'intelligent');
 }
});

test('Lacuna closes only evidenced later questions in the normal Chronicle volume request',async t=>{
 const {n}=await setup(t);
 const {createChronicleService}=await import('../lib/chronicle-service.js');
 const {EVIDENCE_START,EVIDENCE_END}=await import('../lib/chronicle-evidence.js');
 const root=await mkdtemp(join(tmpdir(),'lacuna-volume-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const answer='Ada won the Lantern Contest.',cancel='Cara learned that the Spring Concert was permanently cancelled.';
 const qWin='Will Ada win the Lantern Contest?',qCancel='Will Cara attend the Spring Concert?',qOpen='Will Bea discover the missing parcel?',qFalse='Will Dan visit the library?';
 const row=text=>'<ru>'+text+'</ru><en><details closed><summary>recap</summary>'+text+'</details></en>';
 let story=await n.create({title:'Lacuna fixture',text:row('Ada entered the Lantern Contest. Cara planned to attend the Spring Concert.')});
 const append=async text=>{story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text:row(text)})};
 const memory=async action=>{story=await n.mutate(story.id,{revision:story.revision,op:'memory',action});return (await n.memory(story.id,story.revision)).memory};
 await append('Bea looked for the missing parcel. Dan considered visiting the library.');
 await append(answer);
 await append(cancel);
 await append('Bea asked about the parcel but received no answer.');
 await append('They rested.');
 await memory({type:'settings',mode:'chronicle',recent:1,budget:20000});
 let m=await memory({type:'evidence-batch',origin:'model',from:1,to:2,kind:'both',items:[],questions:[{message:1,text:qWin},{message:1,text:qCancel},{message:2,text:qOpen},{message:2,text:qFalse}]});
 const qid=Object.fromEntries(m.questions.map(q=>[q.text,q.id]));
 m=await memory({type:'volume-draft',from:1,to:3});
 m=await memory({type:'volume-apply',id:m.draft.id});
 m=await memory({type:'volume-draft',from:4,to:5});
 let calls=0;
 const service=createChronicleService(root,n,null,async(url,o)=>{
  calls++;
  const wire=JSON.parse(o.body),packet=JSON.parse(wire.messages.at(-1).content);
  assert.equal(packet.openQuestions.length,4);
  assert.ok(packet.questionHistory.some(r=>r.message===3&&r.text.includes(answer)));
  assert.ok(packet.records.some(r=>r.message===4&&r.text.includes(cancel)));
  assert.match(wire.messages[0].content,/Lacuna review/);
  const questionUpdates=[{id:qid[qWin],status:'resolved',answer:'Ada won.',message:3,quote:answer},{id:qid[qCancel],status:'obsolete',answer:'The concert was cancelled.',message:4,quote:cancel},{id:qid[qOpen],status:'resolved',answer:'Bea found it.',message:5,quote:'Invented answer.'},{id:qid[qFalse],status:'resolved',answer:'Dan visited.',message:2,quote:'Dan considered visiting the library.'}];
  const text='- The concert was cancelled. [m4]\n\n- Bea still had no answer. [m5]\n<<<CHRONICLE_COMPLETE_4_5>>>\n'+EVIDENCE_START+'\n'+JSON.stringify({items:[],questions:[{message:4,text:qWin}],names:[],questionUpdates})+'\n'+EVIDENCE_END;
  return streamResponse([event({choices:[{delta:{content:text},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const generated=await service.generate({story:story.id,revision:story.revision,op:'start',kind:'chronicle',draftId:m.draft.id,includeEvidence:true,connection:config,context:100000,maxOutput:8192},signal(),()=>{});
 assert.equal(calls,1);assert.ok(generated.id);
 const saved=await service.mutate({story:story.id,revision:story.revision,op:'commit',jobId:generated.id,autoApply:true});
 m=(await n.memory(story.id,saved.revision)).memory;
 assert.equal(calls,1);assert.equal(m.volumes.length,2);assert.equal(m.questions.length,4);assert.equal(m.facts.length,0);
 const byText=Object.fromEntries(m.questions.map(q=>[q.text,q]));
 assert.equal(byText[qWin].status,'resolved');assert.equal(byText[qWin].resolution.message,3);assert.equal(byText[qWin].resolution.quote,answer);
 assert.equal(byText[qCancel].status,'obsolete');assert.equal(byText[qCancel].resolution.message,4);
 assert.equal(byText[qOpen].status,'open');assert.equal(byText[qFalse].status,'open');
 assert.ok(!m.volumes.at(-1).text.includes('questionUpdates'));
 // Explicit removal of the review volume reopens older questions; originals remain untouched.
 const removed=await n.mutate(story.id,{revision:saved.revision,op:'memory',action:{type:'volume-remove',id:m.volumes.at(-1).id}});
 m=(await n.memory(story.id,removed.revision)).memory;
 assert.equal(m.questions.filter(q=>q.status==='open').length,4);
});

test('Lacuna links keyed narrative annotations to the same question, and reopens a stale answer',async()=>{
 const {collectLacunaQuestions,projectLacunaQuestions,applyQuestionUpdates,linkLacuna}=await import('../lib/lacuna.js');
 const source={id:'origin',hash:'old'},later={id:'later',hash:'current'},refs=[source,later];
 const text='Will Ada find the key?',answer='Ada found the key.';
 const annotation={id:'psyche:fixture',kind:'unresolved',threadKey:'key',text,subject:'Ada',source,message:1,status:'attributed'};
 const s={questions:[{id:'legacy',text,source,message:1}]};
 collectLacunaQuestions(s,[annotation],refs,'volume-one');
 assert.equal(s.questions.length,1);assert.equal(s.questions[0].threadKey,'key');
 await applyQuestionUpdates(s,[{id:'legacy',status:'resolved',answer,quote:answer,message:2,source:later,sourceKind:'original'}],refs,async()=>({mes:'<ru>'+answer+'</ru>'}),'volume-two');
 const questions=projectLacunaQuestions(s.questions,refs);
 assert.equal(questions[0].status,'resolved');
 const linked=linkLacuna({episodes:[annotation]},questions);
 assert.equal(linked.episodes[0].lacuna.status,'resolved');
 assert.equal(linked.lacuna.reviewedClosures,1);
 assert.equal(projectLacunaQuestions(s.questions,[source,{...later,hash:'changed'}])[0].status,'open');
});

test('a branch inherits only Lacuna questions and closures from its retained source prefix',async()=>{
 const {emptyMemory}=await import('../lib/memory-core.js');
 const {inheritStableMemory}=await import('../lib/stable-memory.js');
 const source={id:'m1',hash:'one'},later={id:'m2',hash:'two'};
 const s=emptyMemory();s.mode='chronicle';s.questions=[{id:'q',text:'Will Ada find the key?',source,message:1,status:'resolved',resolution:{source:later,message:2,answer:'Ada found it.'}},{id:'future',text:'Will Bea open the lock?',source:later,message:2,status:'open'}];
 const clone=inheritStableMemory(s,[source,later],{clone:true});
 assert.deepEqual(clone.questions,s.questions);
 const branch=inheritStableMemory(s,[source]);
 assert.equal(branch.questions.length,1);assert.equal(branch.questions[0].status,'open');assert.equal(branch.questions[0].resolution,undefined);
 assert.equal(s.questions[0].status,'resolved');
});

test('archive recovery applies a verified dialogue context in one ordinary audit, never another candidate’s context',async t=>{
 const {n}=await setup(t);
 const {createEvidenceService}=await import('../lib/evidence-service.js');
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const shared=await n.chronicleSettings.get();
 await n.chronicleSettings.save({revision:shared.revision,settings:{auditorMode:'intelligent',recent:1,budget:20000,recapsPerVolume:20,volumesPerEpoch:5,reservePercent:10,context:100000,maxOutput:8192}});
 const before='Rosa asked Eli whether he had sent the sealed letter.',reply='To the council only.',after='Rosa heard Eli’s answer and postponed the hearing.';
 let story=await n.create({title:'Dialogue recovery fixture',text:before});
 for(const [role,text] of [['user',reply],['assistant',after],['assistant','Kai asked Bea whether the parcel arrived.'],['user','Yes, yesterday.'],['assistant','Kai thanked Bea.'],['assistant','Rian asked Tess whether the gate was locked.'],['user','The gate is locked.'],['assistant','Rian heard Tess’s reply and checked his notes.']])story=await n.mutate(story.id,{revision:story.revision,op:'append',role,text});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'both',from:1,to:9,items:[
  {kind:'genesis',message:2,quote:reply,text:'Eli told Rosa he sent the letter to the council.',category:'event',scope:'current',hidden:true,knows:['Eli','Rosa']},
  {kind:'genesis',message:5,quote:'Yes, yesterday.',text:'Bea told Kai the parcel arrived yesterday.',category:'event',scope:'current',hidden:true,knows:['Bea','Kai']},
  {kind:'genesis',message:8,quote:'The gate is locked.',text:'Tess told Rian the gate was locked.',category:'event',scope:'current',hidden:true,knows:['Tess','Rian']}
 ]}});
 let m=(await n.memory(story.id,story.revision)).memory;
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:m.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Bare quote lacks speaker and addressee'}))}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{
  calls++;
  const p=JSON.parse(JSON.parse(o.body).messages.at(-1).content);
  const a=p.candidates.find(c=>c.message===2),b=p.candidates.find(c=>c.message===5),c=p.candidates.find(c=>c.message===8);
  assert.deepEqual(a.dialogueSources,[1,3]);assert.deepEqual(b.dialogueSources,[4,6]);assert.deepEqual(c.dialogueSources,[7,9]);
  const ref=(message,text)=>{const e=p.evidence.find(x=>x.message===message),span=e.proofSpans.find(x=>e.original.text.slice(x.from,x.to).includes(text));assert(span);return {message,quote:span.id}};
  const decisions=[
   {id:a.id,decision:'approve',reason:'Original question, reply and received disclosure',privacy:'restricted',supportProof:[ref(1,before)],disclosureProof:ref(3,after),confirmedKnows:['Eli','Rosa'],permissionProof:[{name:'Eli',...ref(2,reply)},{name:'Rosa',...ref(3,after)}]},
   {id:b.id,decision:'approve',reason:'Incorrectly uses unrelated adjacent context',privacy:'restricted',supportProof:[{message:3,quote:after}],confirmedKnows:['Kai'],permissionProof:[{name:'Kai',message:3,quote:after}]},
   {id:c.id,decision:'approve',reason:'Original question and answer support disclosure but one recipient quotation was mistyped',privacy:'restricted',supportProof:[ref(7,'Rian asked Tess whether the gate was locked.')],disclosureProof:ref(9,'Rian heard Tess’s reply and checked his notes.'),confirmedKnows:['Tess','Rian'],permissionProof:[{name:'Tess',...ref(8,'The gate is locked.')},{name:'Rian',message:9,quote:'A made-up citation.'}]}
  ];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,recoveryOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 assert.equal(calls,1);assert.equal(out.auditStatus,'completed');
 m=(await n.memory(story.id,out.revision)).memory;
 assert.equal(m.facts.length,2);const eli=m.facts.find(f=>f.message===3),tess=m.facts.find(f=>f.message===9);assert.deepEqual(eli.knows,['Eli','Rosa']);assert.deepEqual(tess.knows,['Tess']);assert.deepEqual(tess.unconfirmedKnows,['Rian']);assert(tess.hidden);
 assert.equal(m.evidenceQuarantine.length,1);assert.match(m.evidenceQuarantine[0].audit.reason,/not supplied in original prose/);
});

test('explicit Psyche-only audit closes a source-verified transient candidate with no repeat request',async t=>{
 const {n}=await setup(t);
 const {createEvidenceService}=await import('../lib/evidence-service.js');
 const original='Ада подумала,⠀что могла ошибиться, и ощутила короткое беспокойство.',annotation='Ada doubted the archivist.';
 let story=await n.create({title:'Transient Psyche fixture',text:'<ru>'+original+'</ru>\n<!--SC_MEMORY\nINTERIOR [BELIEF | owner: Ada | known: Ada]: '+annotation+'\n-->\n<en><details closed><summary>recap</summary>They spoke.</details></en>'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'We continued.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'anima',from:1,to:1,items:[{kind:'anima',category:'condition',scope:'current',message:1,quote:annotation,text:'Ada permanently distrusts the archivist.',slot:'condition:psyche:ada:archivist-doubt',hidden:true,knows:['Ada']}]}});
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{
  calls++;const packet=JSON.parse(JSON.parse(o.body).messages.at(-1).content);assert.equal(packet.candidates.length,1);
  const c=packet.candidates[0],decisions=[{id:c.id,decision:'reject',reason:'The original confirms only a short-lived concern.',privacy:'restricted',psycheOnlyProof:{message:1,quote:original.replaceAll('⠀',' ')}}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const result=await extract({story:story.id,revision:story.revision,auditOnly:true,psycheRepairOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 assert.equal(result.auditStatus,'completed');assert.equal(result.report.results[0].status,'psyche-only');
 const saved=(await n.memory(story.id,result.revision)).memory;
 assert.equal(saved.candidates.length,0);assert.equal(saved.facts.length,0);assert.equal(saved.evidenceQuarantine.length,0);assert.equal(saved.evidenceAuditLog[0].psycheOnlyProof.quote,original);
 const next=await extract({story:story.id,revision:result.revision,auditOnly:true,psycheRepairOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 assert.equal(next.auditStatus,'no-candidates');assert.equal(calls,1);
});

test('ordinary audit offers a bounded previous object-state option and binds exact later handoff proof',async t=>{
 const {n}=await setup(t);
 const {createEvidenceService}=await import('../lib/evidence-service.js');
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const old='Alice and Boris saw the engraved key K-731 inside the desk drawer.',later='Alice saw Carol take the same engraved key K-731 from the desk drawer and place it in the archive safe.';
 const wrap=prose=>'<ru>'+prose+'</ru>\n<en><details closed><summary>recap</summary>They proceeded.</details></en>';
 let story=await n.create({title:'Object relation fixture',text:wrap(old)});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text:wrap(later)});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'We waited.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 const mutate=async action=>{story=await n.mutate(story.id,{revision:story.revision,op:'memory',action})};
 const candidate=(message,quote,slot,knows)=>({kind:'anima',category:'object',scope:'current',message,quote,text:quote,slot,hidden:true,knows});
 await mutate({type:'evidence-batch',origin:'model',kind:'anima',from:1,to:1,items:[candidate(1,old,'object:engraved-key:location',['Alice','Boris'])]});
 let state=(await n.memory(story.id,story.revision)).memory;const c=state.candidates[0];
 await mutate({type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',reason:'Verified original.',privacy:'restricted',confirmedKnows:c.knows,permissionProof:c.knows.map(name=>({name,message:1,quote:old}))}]});
 state=(await n.memory(story.id,story.revision)).memory;const prior=state.facts[0];assert.ok(prior);
 await mutate({type:'evidence-batch',origin:'model',kind:'anima',from:2,to:2,items:[candidate(2,later,'object:archive-engraved-key:custody',['Alice','Carol'])]});
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{
  calls++;const packet=JSON.parse(JSON.parse(o.body).messages.at(-1).content),c=packet.candidates[0];
  assert.ok(c.objectSupersessionOptions.includes(prior.id));assert.ok(packet.existing.some(x=>x.id===prior.id&&x.quote===old));
  const decisions=[{id:c.id,decision:'approve',reason:'Exact handoff with unchanged identity.',privacy:'restricted',confirmedKnows:['Alice','Carol'],permissionProof:['Alice','Carol'].map(name=>({name,message:2,quote:later})),objectSupersession:{from:prior.id,proof:{message:2,quote:later}}}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const result=await extract({story:story.id,revision:story.revision,auditOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 assert.equal(calls,1);assert.equal(result.auditStatus,'completed');state=(await n.memory(story.id,result.revision)).memory;
 assert.equal(state.facts.length,2);assert.equal(state.facts[1].objectSupersession?.from,prior.id);assert.equal(state.facts[1].objectSupersession?.quote,later);
 assert.deepEqual(state.facts[0].knows,['Alice','Boris']);assert.deepEqual(state.facts[1].knows,['Alice','Carol']);
});

test('stop during preflight forwards the exact abort signal and never calls the provider',async t=>{
 const {id,n,s}=await setup(t);const story=await n.create({title:'Preflight stop',text:'Opening'});
 const stop=new AbortController();let calls=0,started;
 const entered=new Promise(r=>{started=r});
 const spectrum={...s,preview:async(body,{signal:received}={})=>{
  assert.equal(received,stop.signal);
  started();
  return new Promise((_,reject)=>received.addEventListener('abort',()=>reject(received.reason),{once:true}));
 }};
 const generate=createGeneration(n,spectrum,id,async()=>{calls++;throw Error('Provider must not be called')});
 const pending=generate({story:story.id,revision:story.revision,draft:'Stop before transport',connection:config},stop.signal,()=>{});
 await entered;stop.abort(new Error('explicit preflight stop'));
 await assert.rejects(pending,/explicit preflight stop/);
 assert.equal(calls,0);
 assert.equal((await n.snapshot(story.id)).revision,story.revision);
});


test('provider error after narrative bytes preserves recoverable text; explicit safety outcome remains copy-only',async t=>{
 const {root,id,n,s,story}=await setup(t),vault=createRecoveryVault(root,n,{interval:5});
 const fragment='<ru>Already received text';
 let calls=0,kind='network';
 const generate=createGeneration(n,s,id,async()=>{calls++;return streamResponse([event({choices:[{delta:{content:fragment}}]}),event({error:kind==='network'?{code:'server_error',message:'upstream disconnected'}:{code:'content_filter',message:'request blocked by safety policy'}})])},null,()=>{},vault);
 await assert.rejects(generate({story:story.id,revision:story.revision,draft:'Original draft',connection:config},signal(),()=>{}),e=>e.providerStreamInterrupted===true&&e.vaultRecoverable===true);
 let entry=(await vault.list(story.id)).entries[0];assert.equal(entry.canRestore,true);assert.equal((await vault.get(entry.id)).text,fragment);assert.equal((await n.snapshot(story.id)).revision,story.revision);
 const saved=await vault.restore(entry.id,{revision:story.revision});assert.equal(calls,1);assert.equal((await history(n,saved)).at(-1).mes,fragment);
 kind='block';
 await assert.rejects(generate({story:story.id,revision:saved.revision,draft:'Another draft',connection:config},signal(),()=>{}),e=>e.providerOutcome==='provider_block');
 entry=(await vault.list(story.id)).entries[0];assert.equal(entry.status,'copy-only');assert.equal(entry.canRestore,false);assert.equal(entry.canRestoreLegacy,false);
 await assert.rejects(vault.restore(entry.id,{revision:saved.revision,restoreLegacyCopyOnly:true}),e=>e.status===409);
 assert.equal(calls,2);
});

test('Assistant uses current shared response ceiling for preview and outgoing requests without changing its local context',async t=>{
 const {id,n,s,story}=await setup(t);
 let assistant=await n.create({title:'Assistant output fixture',assistant:true});
 // Legacy assistants have a local saved 4096 limit and different context.
 assistant=await n.mutate(assistant.id,{revision:assistant.revision,op:'spectrum',settings:{context:64000,output:4096}});
 assert.equal((await s.preview({story:assistant.id,revision:assistant.revision,draft:'First'})).settings.output,4096);
 await s.saveShared({settings:{context:100000,output:15000}});
 const rp=await s.preview({story:story.id,revision:story.revision,draft:'RP'});
 const plain=await s.preview({story:assistant.id,revision:assistant.revision,draft:'Question'});
 assert.equal(rp.settings.context,100000);assert.equal(rp.settings.output,15000);
 assert.equal(plain.settings.context,64000);assert.equal(plain.settings.output,15000);assert.equal(plain.budget.output,15000);
 assert.equal(plain.settings.preset,null);assert.equal(plain.settings.recapOnly,false);
 assert.equal((await s.preview({story:assistant.id,revision:assistant.revision,settings:{context:64000,output:4096},draft:'Old client'})).settings.output,15000);
 const outgoing=[];
 const generate=createGeneration(n,s,id,async(url,o)=>{outgoing.push(JSON.parse(o.body));return success()});
 assistant=await generate({story:assistant.id,revision:assistant.revision,draft:'Question',connection:config},signal(),()=>{});
 assert.equal(outgoing.at(-1).max_tokens,15000);
 assert.equal((await n.snapshot(assistant.id)).spectrum.context,64000);
 assert.equal((await s.shared()).context,100000);
 await s.saveShared({settings:{...(await s.shared()),output:12000}});
 assistant=await generate({story:assistant.id,revision:assistant.revision,draft:'Another',connection:config},signal(),()=>{});
 assert.equal(outgoing.at(-1).max_tokens,12000);
 assert.equal((await s.preview({story:story.id,revision:story.revision,draft:'RP again'})).settings.output,12000);
 const fresh=await n.create({title:'Fresh Assistant',assistant:true});
 const freshPreview=await s.preview({story:fresh.id,revision:fresh.revision,draft:'New'});
 assert.equal(freshPreview.settings.context,100000);assert.equal(freshPreview.settings.output,12000);
});

test('Astral Recovery wire offers historical observation repair after a semantic quarantine and uses one audit',async t=>{
 const {n}=await setup(t);
 const {createEvidenceService}=await import('../lib/evidence-service.js');
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const original='Ada told Ben, "I think the guard accepted the explanation."';
 const recap='The guard believed the explanation.';
 let story=await n.create({title:'Report recovery',text:'<ru>'+original+'</ru><en><details closed><summary>recap</summary>'+recap+'</details></en>'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'We left.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'anima',from:1,to:1,items:[{kind:'anima',category:'condition',scope:'current',message:1,quote:recap,text:'The guard definitely believed the explanation.',slot:'condition:psyche:guard:cover-belief',hidden:true,knows:['Ada','Ben','Guard']}]}});
 let m=(await n.memory(story.id,story.revision)).memory;
 assert.equal(m.candidates.length,1);
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:m.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Only a speaker’s tentative report is established'}))}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{
  calls++;const req=JSON.parse(o.body),packet=JSON.parse(req.messages.at(-1).content),c=packet.candidates[0];
  assert.equal(c.observationRecovery,true);assert.deepEqual(c.citationRepair,[1]);assert.match(req.messages[0].content,/FINAL RECOVERY EXCEPTION/);
  const p={message:1,quote:original};
  const decisions=[{id:c.id,decision:'approve',reason:'Only past attributed report',privacy:'restricted',observationOnly:true,replacement:'Ada told Ben she thought the guard accepted the explanation.',originalProof:p,citationProofs:[p],confirmedKnows:[],permissionProof:[]}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,recoveryOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 assert.equal(calls,1);assert.equal(out.auditStatus,'completed');m=(await n.memory(story.id,out.revision)).memory;
 assert.equal(m.evidenceQuarantine.length,0);assert.equal(m.facts.length,1);assert.equal(m.facts[0].kind,'genesis');assert.equal(m.facts[0].slot,'');assert.equal(m.facts[0].hidden,true);assert.deepEqual(m.facts[0].knows,[]);
 assert.equal(m.facts[0].quote,original);
});

for(const repeat of ['missing','mistyped','unrelated-source'])test('Astral Recovery reuses a verified primary proof and never grants unproved holders: '+repeat,async t=>{
 const {n}=await setup(t);
 const {createEvidenceService}=await import('../lib/evidence-service.js');
 const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const original='Ada told Ben, "I think the guard accepted the explanation."';
 const recap='The guard believed the explanation.';
 let story=await n.create({title:'Report recovery',text:'<ru>'+original+'</ru><en><details closed><summary>recap</summary>'+recap+'</details></en>'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'We left.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'anima',from:1,to:1,items:[{kind:'anima',category:'condition',scope:'current',message:1,quote:recap,text:'The guard definitely believed the explanation.',slot:'condition:psyche:guard:cover-belief',hidden:true,knows:['Ada','Ben','Guard']}]}});
 let m=(await n.memory(story.id,story.revision)).memory;
 assert.equal(m.candidates.length,1);
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:m.candidates.map(c=>({id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Only a speaker’s tentative report is established'}))}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{
  calls++;const req=JSON.parse(o.body),packet=JSON.parse(req.messages.at(-1).content),c=packet.candidates[0];
  assert.equal(c.observationRecovery,true);assert.deepEqual(c.citationRepair,[1]);assert.match(req.messages[0].content,/FINAL RECOVERY EXCEPTION/);
  const p={message:1,quote:original};
  const decisions=[{id:c.id,decision:'approve',reason:'Only past attributed report',privacy:'restricted',observationOnly:true,replacement:'Ada told Ben she thought the guard accepted the explanation.',originalProof:p,...(repeat==='missing'?{}:{citationProofs:[{message:repeat==='unrelated-source'?2:1,quote:'a paraphrased quotation'}]}),confirmedKnows:['Ben'],permissionProof:[{name:'Ben',message:1,quote:'Ben heard the guard accepted the explanation.'}]}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,recoveryOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 assert.equal(calls,1);assert.equal(out.auditStatus,'completed');m=(await n.memory(story.id,out.revision)).memory;
 if(repeat==='unrelated-source'){assert.equal(m.facts.length,0);assert.equal(m.evidenceQuarantine.length,1);return;}
 assert.equal(m.evidenceQuarantine.length,0);assert.equal(m.facts.length,1);assert.equal(m.facts[0].kind,'genesis');assert.equal(m.facts[0].slot,'');assert.equal(m.facts[0].hidden,true);assert.deepEqual(m.facts[0].knows,[]);assert(m.facts[0].unconfirmedKnows.includes('Ben'));
 assert.equal(m.facts[0].quote,original);
});

test('unilateral relationship labels remain sourced events, not mutual status, in the real generation request',async t=>{
 const {id,n,s}=await setup(t);
 const {auditFingerprint,AUDIT_INSTRUCTION}=await import('../lib/astral-auditor.js');
 const {HISTORICAL_CHRONICLE_RULES,EVIDENCE_LAYER_RULES}=await import('../lib/memory-layers.js');
 const {ECHO_RECAP_RULES,ECHO_EXTRACT_RULES,ECHO_AUDIT_RULES}=await import('../lib/echoes.js');
 const card=await id.save({kind:'character',payload:{name:'Jo',description:'Jo lives with Mira, a family friend.'}});
 const quote='You upset my sister... I mean Jo.';
 const wp={op:'ADD',id:'mira_calls_jo_sister',kind:'relationship',text:'Mira accidentally called Jo her sister, then corrected herself.',scope:'KNOWN',known:['Mira','Jo']};
 const original='<ru>Mira said, "'+quote+'" Jo blinked and continued reading.</ru>\n<!--SC_WORLD_DELTA '+JSON.stringify([wp])+'-->\n<en><details closed><summary>recap</summary>Mira called Jo her sister, then corrected herself.</details></en>';
 let story=await n.create({title:'Unilateral label fixture',text:original,binding:{character:card.id}});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'We left.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[{kind:'genesis',category:'quote',scope:'current',message:1,quote,text:'ECHO · Mira → Jo: Mira used a familial label and immediately corrected it.'}]}});
 let m=(await n.memory(story.id,story.revision)).memory;
 assert.equal(m.candidates.length,1);
 const c=m.candidates[0];story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'approve',privacy:'public',reason:'Independent original proof of the utterance'}]}});
 m=(await n.memory(story.id,story.revision)).memory;assert.equal(m.facts.length,1);
 let calls=0,wire;
 const generate=createGeneration(n,s,id,async(url,o)=>{calls++;wire=JSON.parse(o.body).messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');return Response.json({choices:[{message:{content:'Jo looked up from the book.'},finish_reason:'stop'}]});});
 await generate({story:story.id,revision:story.revision,connection:{...config,stream:false},draft:'Jo looks at Mira.'},signal(),()=>{});
 assert.equal(calls,1);
 assert.match(wire,/RELATIONSHIP DIRECTION: A calling B a sister, friend, rival or lover establishes neither B’s reciprocal viewpoint nor actual kinship\/status/);
 assert.match(wire,/new NPC viewpoint develop naturally as an attributed current perception, not an unqualified narrator label/);
 assert.match(wire,/One-sided labels prove no reciprocity or kinship\/status/);
 assert.match(wire,/Mira accidentally called Jo her sister, then corrected herself/);
 assert(wire.includes(quote),'exact quoted wording remains delivered');
 assert.match(wire,/Keep one-sided labels and viewpoints attributed/);
 assert.match(wire,/Attribute significance to the evidenced person/);
 for(const p of [HISTORICAL_CHRONICLE_RULES,EVIDENCE_LAYER_RULES])assert.match(p,/ALL relationships, attribute labels, feelings and viewpoints to owner\/counterpart/);
 assert.match(AUDIT_INSTRUCTION,/never infer the reverse view or a shared relationship from a unilateral designation/);
 assert.match(ECHO_RECAP_RULES,/relational label or slip does not prove reciprocal feelings or actual status/);
 assert.match(ECHO_EXTRACT_RULES,/speaker-specific significance/);
 assert.match(ECHO_AUDIT_RULES,/verify significance only for the evidenced speaker\/viewpoint/);
});

test('historical memory delivery records a separate final scene excerpt exactly once',()=>{
 const line='[ARCHIVED EXCERPT · volume · m9 · historical narrator context, not current state or disclosure]\nAlice held her brass compass.\n[/ARCHIVED EXCERPT]';
 const messages=[{role:'system',content:'Verified historical facts.'},{role:'system',content:'World state.'},{role:'system',content:line},{role:'system',content:'Roleplay format.'}];
 const trace=['memory:verified','memory:world-pulse','memory:scene-recall','preset:main'].map(source=>({source,role:'system',estimatedTokens:30}));
 const d=createMemoryDelivery({memory:{mode:'chronicle'},messages,trace},'regenerate');
 confirmMemoryDelivery(d,JSON.stringify({messages:[{role:'system',content:messages.map(x=>x.content).join('\n\n')}]}));
 assert(d.wireObserved);assert.equal(d.entries.at(-1).source,'memory:scene-recall');assert.equal(d.entries.at(-1).text,line);assert(d.entries.at(-1).confirmed);
 assert.equal(d.entries.filter(x=>x.text.includes(line)).length,1);
});

test('connection profile name is captured per generated variant and never enters the prompt or exposes connection fields',async t=>{
 const {id,n,s,story}=await setup(t);let wire;
 const {readerRow,diagnosticCopy}=await import('../public/reader-core.js');
 const generate=createGeneration(n,s,id,async(url,o)=>{wire=JSON.parse(o.body);return success()});
 const first={...config,profileId:'profile-1',name:'Silver first'};
 const second={...config,profileId:'profile-1',name:'Silver renamed'};
 let v=await generate({story:story.id,revision:story.revision,connection:first,draft:'Hello'},signal(),()=>{});
 let row=(await history(n,v)).at(-1);assert.equal(row.extra.generation_connection_profile,'Silver first');
 v=await generate({story:v.id,revision:v.revision,connection:second,mode:'regenerate'},signal(),()=>{});
 row=(await history(n,v)).at(-1);assert.equal(row.extra.generation_connection_profile,'Silver renamed');assert.equal(row.swipe_info[0].extra.generation_connection_profile,'Silver first');
 assert(!JSON.stringify(wire).includes('Silver first'));assert(!JSON.stringify(wire).includes('Silver renamed'));
 for(const forbidden of ['test-key','example.invalid','profile-1'])assert(!JSON.stringify(row).includes(forbidden));
 const message=(await n.snapshot(v.id)).rowIds.at(-1);
 v=await n.mutate(v.id,{revision:v.revision,op:'select',message,variant:0});row=(await history(n,v)).at(-1);
 assert.equal(row.extra.generation_connection_profile,'Silver first');assert.match(diagnosticCopy(readerRow(JSON.stringify(row),0)),/Connection profile: Silver first\]$/);
 v=await n.mutate(v.id,{revision:v.revision,op:'select',message,variant:1});row=(await history(n,v)).at(-1);
 assert.equal(row.extra.generation_connection_profile,'Silver renamed');
 v=await generate({story:v.id,revision:v.revision,connection:config,mode:'regenerate'},signal(),()=>{});
 row=(await history(n,v)).at(-1);assert(!Object.hasOwn(row.extra,'generation_connection_profile'));assert.doesNotMatch(diagnosticCopy(readerRow(JSON.stringify(row),0)),/Connection profile:/);
 v=await n.mutate(v.id,{revision:v.revision,op:'select',message,variant:0});row=(await history(n,v)).at(-1);assert.equal(row.extra.generation_connection_profile,'Silver first');
 v=await n.mutate(v.id,{revision:v.revision,op:'select',message,variant:2});row=(await history(n,v)).at(-1);assert(!Object.hasOwn(row.extra,'generation_connection_profile'));
});

test('impersonate sends one budgeted player-only draft command and preserves story including lore and macros',async t=>{
 const {root,id,n,s}=await setup(t);let outgoing,calls=0;
 const persona=await id.save({kind:'persona',name:'Original Persona',description:'Original identity',facets:[{name:'Gretel',description:'Quiet thoughtful persona'}]});
 const story=await n.create({title:'Impersonate facet',text:'<ru>Original narrator words.</ru><en><details closed><summary>recap</summary>Old recap.</details></en>',binding:{persona:persona.id,facet:persona.facets[0].id}});
 const v=await n.snapshot(story.id),before=await history(n,v);
 const {createDraftStore}=await import('../lib/draft-store.js');const drafts=createDraftStore(root);
 const expected={text:'',role:'user',updatedAt:0};
 const generate=createGeneration(n,s,id,async(url,o)=>{calls++;outgoing=JSON.parse(o.body);return streamResponse([event({choices:[{delta:{content:'Она тихо улыбнулась. “Да.”'},finish_reason:'stop'}]}),'data: [DONE]\n\n'])});
 const events=[];
 const result=await generate({story:v.id,revision:v.revision,connection:config,mode:'impersonate',draft:''},signal(),e=>events.push(e),{commitDraft:(snap,text)=>drafts.replaceIfCurrent(snap.id,expected,text)});
 assert.equal(result.draftReady,true);assert.equal(calls,1);assert.equal(result.revision,v.revision);
 const after=await n.snapshot(v.id);assert.equal(after.revision,v.revision);assert.deepEqual(await history(n,after),before);assert.deepEqual(after.loreEffects,v.loreEffects);assert.deepEqual(after.macroVariables,v.macroVariables);
 assert.equal((await drafts.read(v.id)).text,'Она тихо улыбнулась. “Да.”');
 assert(events.some(e=>e.type==='draft-ready'));assert(!events.some(e=>e.type==='saved'||e.type==='vault'));
 const wire=outgoing.messages.map(m=>m.content).join('\n');
 assert.match(wire,/third person and past tense/);assert.match(wire,/Original narrator words/);assert.match(wire,/No NPC actions/);assert.match(wire,/paired guillemets/);assert.match(wire,/bare dialogue dash/);assert.match(wire,/player character "Gretel"/);assert.match(wire,/Quiet thoughtful persona/);assert.equal(outgoing.messages.at(-1).role,'user');
 assert.match(outgoing.messages.at(-1).content,/last narrator message/);
 assert.doesNotMatch(wire,/CURRENT POSES AND PHYSICAL CONTACT/);
});

test('impersonate refuses a final user turn or stale story before provider',async t=>{
 const {id,n,s,story}=await setup(t);let calls=0;
 const v=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'My turn'});
 const g=createGeneration(n,s,id,async()=>{calls++;return success()});
 await assert.rejects(g({story:v.id,revision:v.revision,connection:config,mode:'impersonate'},signal(),()=>{}),/narrator reply/);
 await assert.rejects(g({story:v.id,revision:story.revision,connection:config,mode:'impersonate'},signal(),()=>{}),/Story changed/);
 assert.equal(calls,0);assert.equal((await n.snapshot(v.id)).revision,v.revision);
});

test('impersonate rejects technical or incomplete reply and never writes an executable slash command',async t=>{
 const {id,n,s,story}=await setup(t);let commits=0;
 for(const [text,finish] of [['/send something','stop'],['<en>recap only</en>','stop'],['A half-written reply','length']]){
  const g=createGeneration(n,s,id,async()=>Response.json({choices:[{message:{content:text},finish_reason:finish}]}));
  await assert.rejects(g({story:story.id,revision:story.revision,connection:{...config,stream:false},mode:'impersonate'},signal(),()=>{},{commitDraft:async()=>{commits++;return {}}}),/черновик не изменён/i);
 }
 assert.equal(commits,0);assert.equal((await n.snapshot(story.id)).revision,story.revision);
});

test('impersonate keeps the latest original with recap-only enabled and omits narrator formatting instructions',async()=>{
 const {compile,defaultPreset}=await import('../lib/spectrum-core.js');
 const rows=[{mes:'<ru>Old scene original.</ru><en>Old recap.</en>'},{is_user:true,mes:'Earlier player turn.'},{mes:'<ru>Last exact narrator scene.</ru><en>Last recap.</en>'}];
 const input={rows,preset:defaultPreset(),settings:{recapOnly:true,recapDepth:0,context:64000,output:1000},storyFormat:true,utilityMode:'impersonate',generationType:'impersonate',persona:{name:'Gretel',description:'Reserved literary character'}};
 const a=compile(input);assert.equal(a.blocked,false,a.warnings.join('; '));
 assert(a.messages.some(x=>x.content.includes('Last exact narrator scene.')));
 assert(!a.messages.some(x=>x.content.includes('Old scene original.')));
 assert(!a.trace.some(x=>x.source==='utility:story-format'||x.source==='utility:final-output-reminder'||x.source==='memory:recap-instruction'));
 assert.equal(a.trace.at(-1).source,'utility:impersonate');
 const ordinary=compile({...input,utilityMode:null,generationType:'normal',draft:'Next'});
 assert(!ordinary.trace.some(x=>x.source.startsWith('utility:impersonate')));
});

test('generated player draft has authentic model metadata even after changing the reply model; manual rows do not',async t=>{
 const {root,id,n,s,story}=await setup(t);
 const {createDraftStore}=await import('../lib/draft-store.js');const drafts=createDraftStore(root);
 const suggest=createGeneration(n,s,id,async()=>Response.json({model:'persona-model',choices:[{message:{content:'Она кивнула.'},finish_reason:'stop'}]}));
 const result=await suggest({story:story.id,revision:story.revision,connection:{...config,stream:false},mode:'impersonate'},signal(),()=>{},{commitDraft:(snap,text,abort,model)=>drafts.replaceIfCurrent(snap.id,{text:'',role:'user',updatedAt:0},text,()=>{},model)});
 assert.equal(result.draftReady,true);
 const origin=await drafts.read(story.id);assert.equal(origin.impersonate.model,'persona-model');
 const prov=await drafts.impersonationProvenance(story.id,origin.updatedAt,origin.text,origin.impersonate.id);
 const reply=createGeneration(n,s,id,async()=>Response.json({model:'narrator-model',choices:[{message:{content:'He nodded.'},finish_reason:'stop'}]}));
 let v=await reply({story:story.id,revision:story.revision,connection:{...config,stream:false},mode:'send',draft:origin.text},signal(),()=>{},{draftProvenance:prov});
 let rows=await history(n,v);assert.equal(rows.at(-2).extra.model,'persona-model');assert.equal(rows.at(-2).extra.generation_mode,'impersonate');assert.equal(rows.at(-1).extra.model,'narrator-model');
 const {parseMessage}=await import('../public/reader-core.js');const shown=parseMessage(JSON.stringify(rows.at(-2)),1);assert.equal(shown.role,'user');assert.equal(shown.model,'persona-model');
 v=await n.mutate(v.id,{revision:v.revision,op:'append',role:'user',text:'Ordinary',draftProvenance:{model:'forged'}});
 rows=await history(n,v);assert.equal(rows.at(-1).extra.model,undefined);
 v=await n.appendImpersonated(v.id,{revision:v.revision,text:'Edited suggestion'},{model:'persona-model',edited:true});
 rows=await history(n,v);assert.equal(rows.at(-1).extra.model,'persona-model');assert.equal(rows.at(-1).extra.impersonate_edited,true);
});

test('ECHO ordinary and explicit listener repair send only candidate-bound immediate response proof, preserving the existing quote',async t=>{
 const {n}=await setup(t);
 const {createEvidenceService}=await import('../lib/evidence-service.js');
 const quote='This lantern is our little sunrise.',speaker='Ada said, "'+quote+'"',reply='Bea heard Ada’s words and replied that the metaphor made her smile.';
 let story=await n.create({title:'ECHO listener fixture',text:'Bea asked Ada about the lantern.'});
 for(const [role,text] of [['user',speaker],['assistant','<ru>'+reply+'</ru><en><details closed><summary>recap</summary>They talked about the lantern.</details></en>'],['user','Later.']])story=await n.mutate(story.id,{revision:story.revision,op:'append',role,text});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:3,items:[{kind:'genesis',message:2,quote,text:'Ada → Bea: A conversation; significance: A personal metaphor.',category:'quote',scope:'current',hidden:true,knows:['Ada','Bea']}]}});
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{
  calls++;const p=JSON.parse(JSON.parse(o.body).messages.at(-1).content),c=p.candidates[0];
  assert.equal(c.message,2);assert.deepEqual(c.echoReplySources,[3]);
  const e=p.evidence.find(x=>x.message===3);assert.equal(e.original.text,reply);
  const proof=calls===1?{name:'Ada',message:2,quote:speaker}:{name:'Bea',message:3,quote:reply};
  const decisions=[{id:c.id,decision:'approve',reason:'Exact original confirms this listener.',privacy:'restricted',confirmedKnows:[proof.name],permissionProof:[proof]}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 let out=await extract({story:story.id,revision:story.revision,auditOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 const old=(await n.memory(story.id,out.revision)).memory.facts[0];assert.deepEqual(old.knows,['Ada']);assert.deepEqual(old.unconfirmedKnows,['Bea']);
 story=await n.mutate(story.id,{revision:out.revision,op:'memory',action:{type:'evidence-recover-echo-listeners'}});
 out=await extract({story:story.id,revision:story.revision,auditOnly:true,recoveryOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 const memory=(await n.memory(story.id,out.revision)).memory;assert.equal(calls,2);assert.equal(memory.facts.length,1);
 const fixed=memory.facts[0];assert.equal(fixed.id,old.id);assert.equal(fixed.quote,old.quote);assert.deepEqual(fixed.source,old.source);assert.deepEqual(fixed.knows,['Ada','Bea']);assert.equal(fixed.permissionProof[1].reply,true);assert.equal(memory.candidates.length,0);
});

test('an explicitly approved exact hidden ECHO survives missing or bad audience formatting without creating permissions',async t=>{
 const {n}=await setup(t);const {createEvidenceService}=await import('../lib/evidence-service.js');
 const q1='The lantern is our little sunrise.',q2='The old chair remembers winter.',u1='Ada said, "'+q1+'"',u2='Ada said, "'+q2+'"';
 let story=await n.create({title:'ECHO verdict format fixture',text:'Bea sat down.'});
 for(const [role,text] of [['user',u1],['assistant','Bea heard Ada’s words and replied.'],['user',u2],['assistant','Bea smiled at the remark.'],['user','Later.']])story=await n.mutate(story.id,{revision:story.revision,op:'append',role,text});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:5,items:[{kind:'genesis',message:2,quote:q1,text:'Ada → Bea: A conversation; significance: A metaphor.',category:'quote',scope:'current',hidden:true,knows:['Ada','Bea']},{kind:'genesis',message:4,quote:q2,text:'Ada → Bea: Another conversation; significance: Another metaphor.',category:'quote',scope:'current',hidden:true,knows:['Ada','Bea']}]}});
 const extract=createEvidenceService(n,null,async(url,o)=>{
  const p=JSON.parse(JSON.parse(o.body).messages.at(-1).content),a=p.candidates.find(c=>c.message===2),b=p.candidates.find(c=>c.message===4);
  const decisions=[{id:a.id,decision:'approve',reason:'The original words are exactly supported, audience fields omitted.'},{id:b.id,decision:'approve',reason:'The original words are supported but one proof is fabricated.',privacy:'restricted',confirmedKnows:['Ada','Bea'],permissionProof:[{name:'Ada',message:4,quote:u2},{name:'Bea',message:5,quote:'Fabricated reply.'}]}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 const m=(await n.memory(story.id,out.revision)).memory;assert.equal(m.facts.length,2);assert.equal(m.evidenceQuarantine.length,0);
 const a=m.facts.find(f=>f.quote===q1),b=m.facts.find(f=>f.quote===q2);
 assert.equal(a.hidden,true);assert.deepEqual(a.knows,[]);assert.deepEqual(a.unconfirmedKnows,['Ada','Bea']);
 assert.equal(b.hidden,true);assert.deepEqual(b.knows,['Ada']);assert.deepEqual(b.unconfirmedKnows,['Bea']);
 assert.equal(out.auditAccepted,2);assert.equal(out.auditTechnicalFailures,0);
});

for(const technical of [true,false])test('Recovery stops on no resolved candidates · '+(technical?'technical verdict':'unfamiliar quarantine reason'),async t=>{
 const {n}=await setup(t);const {createEvidenceService}=await import('../lib/evidence-service.js');const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const text='Ada privately told Bea that the box was blue.';
 let story=await n.create({title:'Technical recovery stall',text:'<ru>'+text+'</ru><en><details closed><summary>recap</summary>Ada disclosed the color.</details></en>'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'Later.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,items:[{kind:'genesis',message:1,quote:text,text:'Ada disclosed the box color to Bea.',category:'secret',scope:'current',hidden:true,knows:['Ada','Bea']}]}});
 const c=(await n.memory(story.id,story.revision)).memory.candidates[0];
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Secret requires an explicit restricted verdict: Missing audience.'}]}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{calls++;const p=JSON.parse(JSON.parse(o.body).messages.at(-1).content);return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions:[{id:p.candidates[0].id,decision:technical?'approve':'quarantine',reason:technical?'Source confirmed but proof fields again omitted.':'Original scene omitted from retrieved excerpts.'}]})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n'])});
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,recoveryOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 assert.equal(calls,1);assert.equal(out.auditAccepted,0);assert.equal(out.auditReturned,1);assert.equal(out.auditTechnicalFailures,technical?1:0);assert.equal(out.auditProgress,false);assert.match(out.auditError,/no automatic continuation/i);
 const memory=(await n.memory(story.id,out.revision)).memory;assert.equal(memory.facts.length,0);assert.equal(memory.evidenceQuarantine.length,1);
});

for(const recovery of [false,true])test('approved ECHO retains exact words when a final local listener check rejects a passage · '+(recovery?'recovery':'ordinary audit'),async t=>{
 const {n}=await setup(t);const {createEvidenceService}=await import('../lib/evidence-service.js');const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const quote='The lantern is our little sunrise.',source='Ada said, "'+quote+'"';
 const direct='Bea heard Ada’s words and replied that the metaphor made her smile.';
 const unrelated='Cara was present in the room.';
 let story=await n.create({title:'Final listener gate',text:'Bea asked about the lantern.'});
 for(const [role,text] of [['user',source],['assistant','<ru>'+direct+'\n'+unrelated+'</ru>'],['user','Later.']])story=await n.mutate(story.id,{revision:story.revision,op:'append',role,text});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:3,items:[{kind:'genesis',message:2,quote,text:'Ada → Bea: A conversation; significance: A metaphor.',category:'quote',scope:'current',hidden:true,knows:['Ada','Bea','Cara']}]}});
 const candidate=(await n.memory(story.id,story.revision)).memory.candidates[0];
 if(recovery){
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:[{id:candidate.id,fingerprint:auditFingerprint(candidate),decision:'quarantine',reason:'Secret requires an explicit restricted verdict: earlier attempt.'}]}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 }
 let calls=0;
 const extract=createEvidenceService(n,null,async(url,o)=>{
  calls++;const p=JSON.parse(JSON.parse(o.body).messages.at(-1).content),c=p.candidates[0];assert.deepEqual(c.echoReplySources,[3]);
  const decisions=[{id:c.id,decision:'approve',reason:'The exact words are supported; each proposed holder is independently submitted.',privacy:'restricted',confirmedKnows:['Ada','Bea','Cara'],permissionProof:[{name:'Ada',message:2,quote:source},{name:'Bea',message:3,quote:direct},{name:'Cara',message:3,quote:unrelated}]}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,...(recovery?{recoveryOnly:true}:{}),connection:config,context:100000,maxOutput:8192},signal());
 const m=(await n.memory(story.id,out.revision)).memory;assert.equal(calls,1);assert.equal(m.facts.length,1);assert.equal(m.evidenceQuarantine.length,0);
 const f=m.facts[0];assert.equal(f.hidden,true);assert.equal(f.quote,quote);assert.deepEqual(f.knows,['Ada','Bea']);assert.deepEqual(f.unconfirmedKnows,['Cara']);assert.equal(f.permissionProof.length,2);assert.equal(f.permissionProof[1].reply,true);assert.match(m.evidenceReport.results[0].reason,/withheld 1 unproven listener permission/);
});

test('Impersonate preempts a detached Orbit preview and sends exactly one real request after compiler cleanup',async t=>{
 const {id,n,s,story}=await setup(t);
 const original=n.contextRows.bind(n);let first=true,enteredResolve,releaseResolve,abortedResolve;
 const entered=new Promise(r=>{enteredResolve=r}),release=new Promise(r=>{releaseResolve=r}),aborted=new Promise(r=>{abortedResolve=r});
 n.contextRows=async function*(storyId,revision,options){
  if(first){first=false;enteredResolve();const sig=options.signal;if(!sig.aborted)await new Promise(r=>sig.addEventListener('abort',r,{once:true}));abortedResolve();await release;sig.throwIfAborted();}
  yield* original(storyId,revision,options);
 };
 const orbit=s.preview({story:story.id,revision:story.revision,draft:'',localTokenizer:true,tokenizerModel:'mock-model'});
 const cancelled=assert.rejects(orbit,/interrupted by foreground/);await entered;
 let calls=0,commits=0,wire;
 const generate=createGeneration(n,s,id,async(url,o)=>{calls++;wire=JSON.parse(o.body);return Response.json({choices:[{message:{content:'Она улыбнулась.'},finish_reason:'stop'}],model:'mock-model'})});
 const job=generate({story:story.id,revision:story.revision,connection:{...config,stream:false},mode:'impersonate'},signal(),()=>{},{commitDraft:async(snap,text)=>{commits++;return {text,role:'user',updatedAt:1}}});
 await aborted;assert.equal(calls,0);assert.equal(s.compilerBusy(),true);
 await assert.rejects(s.preview({story:story.id,revision:story.revision,draft:'another local preview'}),/already running/);
 releaseResolve();await cancelled;await job;
 assert.equal(calls,1);assert.equal(commits,1);assert(wire.messages.some(m=>String(m.content).includes('Original')||String(m.content).includes('Opening')));
 const after=await n.snapshot(story.id);assert.equal(after.revision,story.revision);assert.equal(after.messages,story.messages);assert.equal(s.compilerBusy(),false);
});

 test('recovery reuses exact primary proof supplied under the citation field without inventing audiences',async t=>{
 const {n}=await setup(t);const {createEvidenceService}=await import('../lib/evidence-service.js');const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const original='Ада наедине сказала Беа, что карта спрятана в шкафу.',recap='Ada told Bea that the map was hidden in the cabinet.';
 let story=await n.create({title:'Recap proof alias fixture',text:'<ru>'+original+'</ru><en><details closed><summary>recap</summary>'+recap+'</details></en>'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'Later.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'genesis',from:1,to:1,bundled:true,items:[{kind:'genesis',message:1,quote:recap,text:recap,category:'secret',scope:'current',hidden:true,knows:[]}]}});
 const candidate=(await n.memory(story.id,story.revision)).memory.candidates[0];assert(candidate);
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:[{id:candidate.id,fingerprint:auditFingerprint(candidate),decision:'quarantine',reason:'Bundled recap locator requires original primary proof: Missing field'}]}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 let calls=0;const extract=createEvidenceService(n,null,async(url,o)=>{calls++;const p=JSON.parse(JSON.parse(o.body).messages.at(-1).content),c=p.candidates[0];assert.equal(c.recapLocator,true);assert(c.approvalFields.some(k=>k.startsWith('originalProof')));assert(c.approvalFields.includes('permissionProof'));
  const decisions=[{id:c.id,decision:'approve',reason:'Verified exact original; no holders asserted.',confirmedKnows:[],citationProofs:[{message:1,quote:original}]}];
  return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,recoveryOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 const m=(await n.memory(story.id,out.revision)).memory;assert.equal(calls,1);assert.equal(out.auditAccepted,1);assert.equal(out.auditReturned,0);assert.equal(m.facts.length,1);assert.equal(m.facts[0].quote,original);assert.equal(m.facts[0].hidden,true);assert.deepEqual(m.facts[0].knows,[]);assert.equal(m.evidenceQuarantine.length,0);
 });

test('recovery sends explicit earlier source options and verifies corrected locator through provider receipt',async t=>{
 const {n}=await setup(t);const {createEvidenceService}=await import('../lib/evidence-service.js');const {auditFingerprint}=await import('../lib/astral-auditor.js');
 const exact='Ада сказала Беа: "Я подам квитанцию в понедельник."';
 const row=(prose,recap)=>'<ru>'+prose+'</ru><en><details closed><summary>recap</summary>'+recap+'</details></en>';
 let story=await n.create({title:'Wrong locator fixture',text:row(exact,'Ada promised Bea to file the receipt Monday.')});
 for(const text of [row('Беа взяла сумку.','Bea took her bag.'),row('Беа проверила квитанцию.','Bea checked the receipt.')])story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'Later.'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'volume-draft',from:1,to:3}});
 const draft=(await n.memory(story.id,story.revision)).memory.draft,items=[{kind:'anima',message:3,quote:'Ada will file the receipt Monday.',text:'Ada will file the receipt Monday.',category:'obligation',scope:'current',due:'Monday',hidden:true,knows:[]}];
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'volume-generated-edit',id:draft.id,text:'Three scenes.',jobId:'fixture-job',finish:'stop',bundledEvidence:{kind:'anima',items,questions:[]}}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'volume-apply',id:draft.id}});
 const c=(await n.memory(story.id,story.revision)).memory.candidates[0];assert(c?.citationRepair?.length);
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-audit',items:[{id:c.id,fingerprint:auditFingerprint(c),decision:'quarantine',reason:'Citation repair failed: message 3 lacks the exact original'}]}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-requeue-recovery'}});
 let calls=0;const extract=createEvidenceService(n,null,async(url,o)=>{calls++;const packet=JSON.parse(JSON.parse(o.body).messages.at(-1).content),claim=packet.candidates[0];assert.deepEqual(claim.primaryRepairSources,[1,2]);assert(packet.evidence.some(e=>e.message===1&&e.original?.complete&&e.original.text.includes(exact)));
 const decisions=[{id:claim.id,decision:'approve',reason:'Original clearly contains the same obligation',privacy:'restricted',confirmedKnows:[],permissionProof:[],primaryRepairProof:{message:1,quote:exact}}];
 return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,recoveryOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 const m=(await n.memory(story.id,out.revision)).memory;assert.equal(calls,1);assert.equal(out.auditAccepted,1,JSON.stringify(m.evidenceReport));assert.equal(out.auditReturned,0);assert.equal(m.facts[0].message,1);assert.equal(m.facts[0].quote,exact);assert.equal(m.facts[0].hidden,true);assert.deepEqual(m.facts[0].knows,[]);
});

test('ordinary compact Genesis disclosure selects exact adjacent listener proof in one request',async t=>{
 const {n}=await setup(t);const {createEvidenceService}=await import('../lib/evidence-service.js');
 let story=await n.create({title:'Compact disclosure fixture',text:'Ada and Bea sat down.'});
 const spoken='I hid the lantern in the cupboard.';
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'user',text:'"'+spoken+'"'});
 story=await n.mutate(story.id,{revision:story.revision,op:'append',role:'assistant',text:'<ru>Bea heard the secret about the lantern and replied: "I will remember."</ru>'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',kind:'genesis',from:2,to:2,items:[{kind:'genesis',message:2,quote:spoken,text:'Ada told Bea where the lantern was hidden.',category:'event',scope:'current',hidden:true,knows:['Ada','Bea']}]}});
 let calls=0;const extract=createEvidenceService(n,null,async(url,o)=>{calls++;const packet=JSON.parse(JSON.parse(o.body).messages.at(-1).content),claim=packet.candidates[0];assert(claim.compactReview);assert.deepEqual(claim.echoReplySources,[3]);assert(packet.evidence.some(e=>e.message===3&&e.proofSpans?.length));
 const decisions=[{id:claim.id,decision:'approve',reason:'Speaker and listener established',review:{audience:[['Ada','2:1'],['Bea','3:1']]}}];
 return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 const m=(await n.memory(story.id,out.revision)).memory;assert.equal(calls,1);assert.equal(out.auditAccepted,1,JSON.stringify(m.evidenceReport));assert.equal(m.facts[0].message,2);assert.deepEqual(m.facts[0].knows,['Ada','Bea']);assert.equal(m.facts[0].permissionProof.find(p=>p.name==='Bea').reply,true);assert.equal(m.evidenceQuarantine.length,0);
});

test('bad compact proof leaves only the technical candidate pending without quarantining or retrying it',async t=>{
 const {n}=await setup(t);const {createEvidenceService}=await import('../lib/evidence-service.js');
 const exact='Ada found the lantern. Bea found a key.';
 let story=await n.create({title:'Compact partial receipt fixture',text:'<ru>'+exact+'</ru><en>Ada found a lantern. Bea found a key.</en>'});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'settings',mode:'chronicle',recent:1,budget:20000}});
 story=await n.mutate(story.id,{revision:story.revision,op:'memory',action:{type:'evidence-batch',origin:'model',bundled:true,kind:'genesis',from:1,to:1,items:[{kind:'genesis',message:1,quote:'Ada found a lantern.',text:'Ada found a lantern.',category:'event',scope:'current',hidden:true,knows:['Ada']},{kind:'genesis',message:1,quote:'Bea found a key.',text:'Bea found a key.',category:'event',scope:'current',hidden:true,knows:['Bea']}]}});
 let calls=0;const extract=createEvidenceService(n,null,async(url,o)=>{calls++;const packet=JSON.parse(JSON.parse(o.body).messages.at(-1).content);assert(packet.candidates.every(c=>c.compactReview));
 const [a,b]=packet.candidates,decisions=[{id:a.id,decision:'approve',reason:'Exact proof',review:{source:'1:1',audience:[['Ada','1:1']]}},{id:b.id,decision:'approve',reason:'Reference typo',review:{audience:[['Bea','1:999']]}}];
 return streamResponse([event({choices:[{delta:{content:JSON.stringify({decisions})},finish_reason:'stop'}]}),'data: [DONE]\r\n\r\n']);
 });
 const out=await extract({story:story.id,revision:story.revision,auditOnly:true,connection:config,context:100000,maxOutput:8192},signal());
 const m=(await n.memory(story.id,out.revision)).memory;assert.equal(calls,1);assert.equal(out.auditAccepted,1);assert.equal(out.auditPending,1);assert.equal(m.facts.length,1);assert.equal(m.evidenceQuarantine.length,0);assert(out.auditInvalidVerdicts.some(v=>v.field==='compact proof reference'));assert.equal(m.candidates[0].text,'Bea found a key.');
});
