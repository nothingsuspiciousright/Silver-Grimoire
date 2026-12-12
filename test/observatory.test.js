import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createObservatory,cacheState,comparePrefix,auditTotals,requestShape} from '../lib/observatory.js';
import {compile,defaultPreset} from '../lib/spectrum-core.js';
test('cache states require provider evidence and totals preserve missing usage',()=>{
 assert.equal(cacheState({}), 'UNKNOWN');assert.equal(cacheState({cached_tokens:0}), 'MISS');assert.equal(cacheState({cached_tokens:2}), 'HIT');
 const t=auditTotals([{protocol:'openai',status:'saved',usage:{prompt_tokens:20,cached_tokens:0}},{protocol:'openai',status:'error',usage:{}},{protocol:'gemini',status:'saved',usage:{prompt_tokens:10}}]);
 assert.deepEqual(t.openai.fields.prompt_tokens,{sum:20,known:1});assert.equal(t.openai.fields.cached_tokens.known,1);assert.equal(t.gemini.fields.cached_tokens.known,0);
 assert.equal(comparePrefix(null,[]).matched,null);
});
test('local ledger persists only metadata, payload and prefix are process-local',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-obs-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root),context={config:{url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'SECRET_KEY'},story:'a'.repeat(32),revision:0,mode:'send',preview:{budget:{estimated:20}},mediaCount:0};
 const first=JSON.stringify({messages:[{role:'system',content:'PRIVATE_CONTENT'}]});
 const a=await o.begin(context,first);await o.finish(a,'saved',{prompt_tokens:20,cached_tokens:3});
 const b=await o.begin(context,JSON.stringify({messages:[{role:'system',content:'PRIVATE_CONTENT'},{role:'user',content:'Hi'}]}));assert.equal(b.prefix.matched,1);await o.finish(b,'error',null);
 const disk=await Promise.all((await readdir(join(root,'observatory'))).map(n=>readFile(join(root,'observatory',n),'utf8')));
 assert(!disk.join('').includes('SECRET_KEY'));assert(!disk.join('').includes('PRIVATE_CONTENT'));
 const reopened=createObservatory(root),v=await reopened.list(context.story);assert.equal(v.retained,2);assert.equal(v.totals.openai.fields.cached_tokens.sum,3);assert.equal(reopened.payload(context.story),null);assert.equal(o.payload(context.story).id,b.id);
 const historical=await reopened.record(a.id);assert.equal(historical.id,a.id);assert.equal(historical.usage.cached_tokens,3);assert.equal(historical.budget.estimated,20);assert.equal(await reopened.record(b.id),null);assert.equal(await reopened.record('../private'),null);
});

test('request shape persists only allowlisted parameter and role metadata',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-obs-shape-'));t.after(()=>rm(root,{recursive:true,force:true}));const o=createObservatory(root);
 const config={url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'SECRET'};
 const a=await o.begin({config,story:'a'.repeat(32),revision:0,mode:'regenerate',preview:{budget:{estimated:20}},mediaCount:0},JSON.stringify({max_tokens:8000,temperature:0,top_p:.9,unknown:'PRIVATE',messages:[{role:'system',content:'PRIVATE'},{role:'user',content:'hi'}]}));
 assert.equal(a.shape.parameters.temperature,0);assert.equal(a.shape.parameters.max_tokens,8000);assert.equal(a.shape.last,'user');assert.equal(a.shape.roles.system,1);assert(!JSON.stringify(a.shape).includes('PRIVATE'));assert(!JSON.stringify(a.shape).includes('SECRET'));
});

test('compact context meter counts only disjoint allocated savings and never invents unknown archive savings',async()=>{
 const {contextSavings}=await import('../public/context-meter-core.js');
 assert.equal(contextSavings({whole:{recap:9999},allocated:{recap:200,regex:-10},archive:{estimated:500}}),690);
 assert.equal(contextSavings({allocated:{recap:0,regex:-20},archive:null}),-20);
 assert.equal(contextSavings({allocated:{recap:20,regex:10},archive:{estimated:null}}),null);
 assert.equal(contextSavings(null),null);
});

test('finish diagnostics distinguish absent, empty and present stop fields without retaining text',()=>{
 const shape=(body,protocol='openai')=>requestShape(body,protocol);
 assert.deepEqual(shape({}).stopFields,{});
 assert.deepEqual(shape({stop:null}).stopFields,{stop:{state:'null',count:0}});
 assert.deepEqual(shape({stop:[]}).stopFields,{stop:{state:'empty',count:0}});
 const a=shape({stop:'PRIVATE_STOP',max_completion_tokens:16000});assert.deepEqual(a.stopFields,{stop:{state:'present',count:1}});assert.equal(a.parameters.max_completion_tokens,16000);assert(!JSON.stringify(a).includes('PRIVATE_STOP'));
 assert.deepEqual(shape({generationConfig:{stopSequences:['a','b'],maxOutputTokens:8000}},'gemini').stopFields,{'generationConfig.stopSequences':{state:'present',count:2}});
 assert.deepEqual(shape({stop_sequences:['']},'anthropic').stopFields,{stop_sequences:{state:'empty',count:1}});
 assert.deepEqual(shape({stop:123}).stopFields,{stop:{state:'invalid',count:null}});
});

test('compact context layers include World Pulse, fallback and draft exactly once',async()=>{
 const {contextLayerTotals}=await import('../public/context-meter-core.js');
 const layers={archive:10,verified:20,summary:30,recall:40,worldPulse:50,history:60,fallback:70,draft:80,other:90};
 const totals=contextLayerTotals(layers);assert.deepEqual(totals,{instructions:90,history:130,memory:150,draft:80});
 assert.equal(Object.values(totals).reduce((a,b)=>a+b,0),Object.values(layers).reduce((a,b)=>a+b,0));
 const {worldPulse,fallback,draft,...legacy}=layers;assert.deepEqual(contextLayerTotals(legacy),{instructions:90,history:60,memory:100,draft:0});
 assert.equal(contextLayerTotals({archive:10}),null);
});

test('Lunar Cache separates narrative prefix from audit and extraction on the same connection',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-lunar-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root),context={config:{url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'fixture'},story:'a'.repeat(32),revision:1,mode:'send',preview:{budget:{estimated:20}},mediaCount:0};
 const send=(mode,content)=>o.begin({...context,mode},JSON.stringify({messages:[{role:'system',content},{role:'user',content:'Hi'}]}));
 const a=await send('send','stable');assert.equal(a.prefix.matched,null);
 const b=await send('memory-auditor','audit');assert.equal(b.prefix.matched,null);
 const c=await send('memory-evidence','extract');assert.equal(c.prefix.matched,null);
 const d=await send('regenerate','stable');assert.equal(d.cacheFamily,'narrative');assert.equal(d.prefix.matched,2);
 const e=await send('memory-auditor','audit');assert.equal(e.prefix.matched,2);
});

test('Orbit cache shows only confirmed positive usage of the latest narrative request',async()=>{
 const {latestNarrativeCache}=await import('../public/context-meter-core.js');
 const hit={mode:'reply',model:'fixture',startedAt:'2026-12-12T17:00:00Z',usage:{cached_tokens:12345}};
 assert.deepEqual(latestNarrativeCache([{mode:'memory-auditor',usage:{cached_tokens:99999}},hit]),{tokens:12345,model:hit.model,startedAt:hit.startedAt});
 for(const usage of [{},{cached_tokens:0},{cached_tokens:-1},{cached_tokens:1.5}])assert.equal(latestNarrativeCache([{...hit,usage},hit]),null);
 assert.equal(latestNarrativeCache([{mode:'memory-auditor',usage:{cached_tokens:99999}}]),null);
 assert.equal(latestNarrativeCache([]),null);
});

test('Astral Cache identifies partial system prefix without retaining private content',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-cache-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root),ctx={config:{url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'fixture'},story:'a'.repeat(32),revision:1,mode:'send',preview:{budget:{estimated:20}},mediaCount:0};
 const send=content=>o.begin(ctx,JSON.stringify({messages:[{role:'system',content},{role:'user',content:'Hi'}]}));
 const stable='x'.repeat(800),a=await send(stable+'PRIVATE_FIRST');
 assert.equal(a.cacheDetail,null);
 const b=await send(stable+'PRIVATE_SECOND');
 assert.equal(b.prefix.matched,0);assert.equal(b.cacheDetail.firstChangedUnit,1);
 assert.equal(b.cacheDetail.currentRole,'system');assert.equal(b.cacheDetail.partialUnitBytesLowerBound,768);
 assert.equal(b.cacheDetail.change,'changed');assert(b.cacheDetail.matchedBytePercent>80);
 const c=await send(stable+'PRIVATE_SECOND');assert.equal(c.cacheDetail.change,'identical');assert.equal(c.cacheDetail.matchedBytePercent,100);
 const d=await o.begin(ctx,JSON.stringify({messages:[{role:'system',content:stable+'PRIVATE_SECOND'},{role:'user',content:'Hi'},{role:'assistant',content:'Hello'}]}));
 assert.equal(d.cacheDetail.change,'appended');assert.equal(d.cacheDetail.firstChangedUnit,null);
 const disk=await Promise.all((await readdir(join(root,'observatory'))).map(n=>readFile(join(root,'observatory',n),'utf8')));
 assert(!disk.join('').includes('PRIVATE_SECOND'));assert(!disk.join('').includes('chunks'));
});

test('Origin Trace identifies changed history inside merged wire user block without storing text',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-origin-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root),config={url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'fixture'};
 const stable='PRIVATE stable compiler instruction',before='PRIVATE history with old statblock',after='PRIVATE history without old statblock';
 const send=(content,changed,depth)=>o.begin({config,story:'a'.repeat(32),revision:1,mode:'send',mediaCount:0,preview:{budget:{estimated:20},messages:[{role:'system',content:stable},{role:'user',content}],trace:[{role:'system',source:'preset:main'},{role:'user',source:'history:7',depth,regexChanged:changed,recapChanged:false}]}},JSON.stringify({messages:[{role:'user',content:stable+'\n\n'+content}]}));
 await send(before,false,3);
 const b=await send(after,true,4);
 assert.equal(b.cacheDetail.origin.coverage,'partial-verified-text');
 assert.deepEqual(b.cacheDetail.origin.changed,[{sources:['history:7'],depth:4,regexChanged:true,recapChanged:false}]);
 assert.deepEqual(b.cacheDetail.origin.removed,[{sources:['history:7'],depth:3,regexChanged:false,recapChanged:false}]);
 assert.equal(b.cacheDetail.origin.current.length,2);
 const disk=await Promise.all((await readdir(join(root,'observatory'))).map(n=>readFile(join(root,'observatory',n),'utf8')));
 assert(!disk.join('').includes('PRIVATE'));assert(!disk.join('').includes('preset:main'));
});

test('Cache Stability: native Gemini preserves historical wire prefix across moving live-tail instructions',async t=>{
 const {providerBody}=await import('../lib/gateway/index.js');
 const root=await mkdtemp(join(tmpdir(),'starlight-cache-stability-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root,{tokenizer:{measure:async()=>({status:'unavailable'})}});
 const config={url:new URL('https://proxy.invalid/v1beta/models/gemini-test:generateContent'),protocol:'gemini',model:'gemini-test',key:'fixture',stream:false,promptPostProcessing:'semi',params:{},geminiOptions:{}};
 const context={config,story:'a'.repeat(32),revision:1,mode:'send',preview:{budget:{estimated:90000}},mediaCount:0};
 const messages=n=>{
  const result=[{role:'system',content:'Stable instruction '.repeat(1000)}];
  for(let i=0;i<n;i++){
   if(i===n-2)result.push({role:'system',content:'Live memory and note revision '+n});
   result.push({role:'user',content:('User turn '+i+' ').repeat(200)},{role:'assistant',content:('Model turn '+i+' ').repeat(200)});
  }
  result.push({role:'user',content:'Next turn '+n});return result;
 };
 let previous=null;
 for(let n=40;n<=48;n++){
  const payload=providerBody(config,messages(n),4096);
  const row=await o.begin(context,JSON.stringify(payload));
  if(previous){
   assert.deepEqual(payload.systemInstruction,previous.systemInstruction);
   assert.equal(row.successComparison.otherChangedCount,0);
   assert.deepEqual(row.successComparison.changedFields,[]);
   assert(row.successComparison.prefix.matched>=1+2*(n-3));
  }
  row.httpStatus=200;await o.finish(row,'saved',{prompt_tokens:80000,completion_tokens:1000});previous=payload;
 }
});
test('Cache Stability: failed request cannot replace successful baseline; extra fields are compared without exposing values',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-cache-baseline-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root,{tokenizer:{measure:async()=>({status:'unavailable'})}});
 const context={config:{url:new URL('https://proxy.invalid/v1beta/models/gemini-test:generateContent'),protocol:'gemini',model:'gemini-test',key:'fixture'},story:'a'.repeat(32),revision:1,mode:'send',preview:{budget:{estimated:20}},mediaCount:0};
 const payload=(text,seed)=>JSON.stringify({systemInstruction:{parts:[{text:'stable'}]},contents:[{role:'user',parts:[{text}]}],generationConfig:{seed},customField:'PRIVATE_EXTRA_'+seed});
 const a=await o.begin(context,payload('original',1));a.httpStatus=200;await o.finish(a,'saved',{prompt_tokens:20,completion_tokens:3});
 const b=await o.begin(context,payload('failed',2));b.httpStatus=503;await o.finish(b,'error',null);
 const c=await o.begin(context,payload('original',3));
 assert.equal(c.prefix.matched,1);
 assert.equal(c.successComparison.baselineId,a.id);
 assert.equal(c.successComparison.prefix.matched,2);
 assert.deepEqual(c.successComparison.changedFields,['generationConfig']);
 assert.equal(c.successComparison.otherChangedCount,1);
 assert(!JSON.stringify(c).includes('PRIVATE_EXTRA'));
});

test('Nexus Resonance usage aliases preserve zero, missing and native precedence',async()=>{
 const {usageOf,geminiUsageOf,recordCacheCount}=await import('../lib/gateway/transport.js');
 assert.deepEqual(usageOf({prompt_tokens:20,prompt_cache_hit_tokens:12}),{prompt_tokens:20,cached_tokens:12});
 assert.deepEqual(usageOf({prompt_tokens_details:{cached_tokens:0},cached_tokens:12}),{cached_tokens:0});
 assert.equal(usageOf({cached_tokens:null}),null);
 assert.deepEqual(geminiUsageOf({usage_metadata:{prompt_token_count:30,cached_content_token_count:19}}),{prompt_tokens:30,cached_tokens:19});
 assert.deepEqual(geminiUsageOf({usageMetadata:{promptTokenCount:30},usage:{cached_tokens:8}}),{prompt_tokens:30,cached_tokens:8});
 assert.deepEqual(geminiUsageOf({usageMetadata:{cachedContentTokenCount:0},usage:{cached_tokens:8}}),{cached_tokens:0});
 assert.equal(geminiUsageOf({usageMetadata:{}}),null);
 const a={first:null,last:null,max:null,cacheEvents:0,changes:0};
 for(const n of [120,200,undefined,90])recordCacheCount(a,n);
 assert.equal(a.first,120);assert.equal(a.last,90);assert.equal(a.max,200);assert.equal(a.cacheEvents,3);assert.equal(a.changes,2);
 recordCacheCount(a,undefined);assert.equal(a.lastEventHasCache,false);assert.equal(a.last,90);
});

test('Nexus Resonance II preserves separate Gemini text parts without changing default',async()=>{
 const {providerBody,compareGeminiParts}=await import('../lib/gateway/index.js');
 const config={protocol:'gemini',model:'gemini-4-neon',params:{},promptPostProcessing:'semi'};
 const messages=[{role:'system',content:'Rules'},{role:'user',content:'A'},{role:'user',content:'B'},{role:'assistant',content:'C'},{role:'user',content:'.'}];
 const a=providerBody(config,messages,64),b=providerBody({...config,geminiPartsMode:'separate'},messages,64);
 assert.deepEqual(a.contents[0].parts,[{text:'A\n\nB'}]);
 assert.deepEqual(b.contents[0].parts,[{text:'A'},{text:'B'}]);
 assert.deepEqual(a.systemInstruction,b.systemInstruction);
 const report=compareGeminiParts(config,messages,64);
 assert.equal(report.sameRoles,true);assert.equal(report.sameParameters,true);assert.equal(report.changedTurns,1);
 const grown=providerBody({...config,geminiPartsMode:'separate'},[...messages,{role:'assistant',content:'D'},{role:'user',content:'.'}],64);
 assert.deepEqual(grown.contents.slice(0,b.contents.length),b.contents);
 assert.equal(messages[1].content,'A');
});
