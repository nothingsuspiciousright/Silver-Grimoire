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

test('Orbit counts only assembled epoch and standalone volume representations, not recalls or stored archive totals',async()=>{
 const {appliedArchiveUnits,appliedArchiveLabel}=await import('../public/context-meter-core.js');
 const state={epochs:[{id:'e'},{id:'unused'}],volumes:[{id:'a'},{id:'b'},{id:'c'},{id:'d'}]};
 const trace=['memory:epoch:e','memory:c','memory:c','memory:recall:a:0','memory:recall:epoch:e:4','memory:verified','memory:psyche'].map(source=>({source}));
 const counts=appliedArchiveUnits(trace,state);assert.deepEqual(counts,{epochs:1,volumes:1});assert.equal(appliedArchiveLabel(counts),'1 эпоха · 1 том');
 assert.equal(appliedArchiveLabel({epochs:2,volumes:14}),'2 эпохи · 14 томов');assert.equal(appliedArchiveLabel({epochs:0,volumes:0}),'0 эпох · 0 томов');assert.equal(appliedArchiveLabel(undefined),null);
});

test('Observatory records request-bound preset identity and wire output cap, not later selection',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-preset-audit-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root),ctx={config:{url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'SECRET_KEY'},story:'a'.repeat(32),revision:1,mode:'regenerate',mediaCount:0,preview:{budget:{estimated:100,output:8000},generationPreset:{id:'preset1',name:'Kindling',revision:4},generationPresetHash:'a'.repeat(64)}};
 const row=await o.begin(ctx,JSON.stringify({max_completion_tokens:4096,messages:[{role:'system',content:'PRIVATE_CONTENT'}]}));
 ctx.preview.generationPreset.name='Nocturne';ctx.preview.generationPresetHash='b'.repeat(64);
 await o.finish(row,'saved',{}, {finish:'stop'});
 const saved=await createObservatory(root).record(row.id);
 assert.equal(saved.preset.name,'Kindling');assert.equal(saved.preset.revision,4);assert.equal(saved.preset.sha256,'a'.repeat(64));assert.equal(saved.shape.parameters.max_completion_tokens,4096);
 assert(!JSON.stringify(saved).includes('PRIVATE_CONTENT'));assert(!JSON.stringify(saved).includes('SECRET_KEY'));
 const legacy=await o.begin({...ctx,preview:{budget:{estimated:1}}},JSON.stringify({messages:[]}));
 assert.equal(legacy.preset,undefined);
});

test('bounded journal reads preserve order, story totals and unreadable record handling',async t=>{
 const {mkdir,writeFile}=await import('node:fs/promises');
 const root=await mkdtemp(join(tmpdir(),'starlight-obs-batch-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const dir=join(root,'observatory');await mkdir(dir);
 const story='a'.repeat(32),other='b'.repeat(32);
 for(let i=0;i<40;i++){
  const id=String(1700000000000+i)+'-00000000-0000-0000-0000-000000000000';
  await writeFile(join(dir,id+'.json'),i===19?'invalid JSON':JSON.stringify({id,story:i%2?other:story,protocol:'openai',status:'saved',usage:{prompt_tokens:i}}));
 }
 const o=createObservatory(root),all=await o.list(),selected=await o.list(story);
 assert.equal(all.retained,39);assert.equal(selected.retained,20);
 assert.equal(selected.latest.usage.prompt_tokens,38);
 assert.deepEqual(selected.rows.map(r=>r.usage.prompt_tokens),Array.from({length:20},(_,i)=>38-2*i));
 assert.equal(selected.totals.openai.fields.prompt_tokens.sum,380);
});

test('Raw response is one-shot, story-scoped, cancellable and does not export the outgoing credential',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-obs-raw-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const o=createObservatory(root),story='a'.repeat(32),row={id:'fixture',story,model:'fixture',protocol:'openai'},config={key:'TEST_PRIVATE_KEY',stream:false},meta={status:200,bytes:40,contentType:'application/json'};
 assert.equal(o.rawResponseObserver(row,config),null);
 o.armRawResponse(story);
 assert.equal(o.rawResponseObserver({...row,story:'b'.repeat(32)},config),null);
 assert.equal(o.rawResponseObserver(row,{...config,stream:true}),null);
 assert.equal(o.rawResponseObserver(row,{...config,originalCustom:true}),null);
 const first=o.rawResponseObserver(row,config);assert.equal(typeof first,'function');assert.equal(o.rawResponseStatus(story).pending,true);
 o.clearRawResponse(story);first('{"test":"TEST_PRIVATE_KEY"}',meta);assert.equal(o.rawResponse(story),null);
 o.armRawResponse(story);const second=o.rawResponseObserver(row,config);
 second('{"test":"TEST_PRIVATE_KEY"}',meta);
 assert.equal(o.rawResponse(story).credentialRedacted,true);
 assert(!JSON.stringify(o.rawResponse(story)).includes('TEST_PRIVATE_KEY'));
 assert.equal(o.rawResponseObserver(row,config),null);
 o.armRawResponse(story);assert.equal(o.rawResponse(story),null);
});

test('slow optional cache measurement never holds a saved reply or a stopped request',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-obs-release-'));t.after(()=>rm(root,{recursive:true,force:true}));
 let calls=[],release=[];
 const tokenizer={measure(model,messages,trace,{signal}={}){calls.push(signal);return new Promise((resolve,reject)=>{const aborted=()=>reject(signal.reason);signal.addEventListener('abort',aborted,{once:true});release.push(()=>{signal.removeEventListener('abort',aborted);resolve({status:'local-text',textTokens:77,engine:'fixture'})})})}};
 const o=createObservatory(root,{tokenizer}),ctx={config:{url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'fixture'},story:'b'.repeat(32),revision:0,mode:'send',preview:{budget:{estimated:20}},mediaCount:0};
 const payload=JSON.stringify({messages:[{role:'system',content:'Same system'},{role:'user',content:'Stable user'}]});
 const first=await o.begin(ctx,payload);await o.finish(first,'saved',{});
 const second=await o.begin(ctx,payload);
 let timer;const finishFast=async(row,status)=>{try{return await Promise.race([o.finish(row,status,{}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Optional measurement blocked terminal receipt')),1000)})])}finally{clearTimeout(timer)}};
 await finishFast(second,'saved');
 assert.equal((await o.record(second.id)).status,'saved');assert.equal(calls.length,1);
 release.shift()();while(release.length===0)await new Promise(r=>setImmediate(r));release.shift()();
 for(let i=0;i<100&&(await o.record(second.id)).cachePrecision?.status!=='local-text';i++)await new Promise(r=>setTimeout(r,10));
 assert.equal((await o.record(second.id)).cachePrecision.systemTokens,77);
 const third=await o.begin(ctx,payload);await finishFast(third,'stopped');assert(calls.at(-1).aborted);assert.equal((await o.list(ctx.story)).latest.status,'stopped');
});

test('shadow audit view survives follow-up recovery, other chats, and the 60-row display window',async t=>{
 const {mkdir,writeFile}=await import('node:fs/promises');
 const root=await mkdtemp(join(tmpdir(),'starlight-obs-shadow-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const dir=join(root,'observatory');await mkdir(dir);
 const story='a'.repeat(32),other='b'.repeat(32);
 for(let i=0;i<80;i++){
  const id=String(1700000000000+i)+'-00000000-0000-0000-0000-000000000000';
  const shadowKeysOfferStatus=i<15?'no-eligible-source':'excluded-audit-type';
  await writeFile(join(dir,id+'.json'),JSON.stringify({id,story:i===14?other:story,protocol:'openai',mode:'memory-auditor',status:'completed',budget:{shadowKeysOfferStatus},usage:{}}));
 }
 const result=await createObservatory(root).list(story);
 assert.equal(result.rows.length,60);
 assert(result.rows.every(r=>r.budget.shadowKeysOfferStatus==='excluded-audit-type'));
 assert.equal(result.shadowAuditRows.length,12);
 assert(result.shadowAuditRows.every(r=>r.story===story&&r.budget.shadowKeysOfferStatus==='no-eligible-source'));
 assert.equal(result.shadowAuditRows[0].id.startsWith('1700000000013-'),true);
});

test('diagnostic pause cancels optional precision and leaves actual provider receipts and cache metadata intact',async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-obs-pause-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const calls=[],tokenizer={measure(model,messages,trace,{signal}={}){calls.push(signal);return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))}};
 const o=createObservatory(root,{tokenizer}),ctx={config:{url:new URL('https://proxy.invalid/v1/chat/completions'),model:'fixture',key:'fixture'},story:'a'.repeat(32),revision:0,mode:'send',preview:{budget:{estimated:20}},mediaCount:0};
 const payload=JSON.stringify({messages:[{role:'system',content:'Stable fixture'}]});
 await o.finish(await o.begin(ctx,payload),'saved',{cached_tokens:9});
 const running=await o.begin(ctx,payload);assert.equal(calls.length,1);
 o.pausePrecision(true);assert(calls[0].aborted);await o.finish(running,'saved',{cached_tokens:9});
 const next=await o.begin(ctx,payload);await o.finish(next,'saved',{cached_tokens:9});
 assert.equal(calls.length,1);assert.equal((await o.record(next.id)).usage.cached_tokens,9);assert.equal(next.prefix.matched,1);
 o.pausePrecision(false);const resumed=await o.begin(ctx,payload);assert.equal(calls.length,2);
 o.pausePrecision(true);await o.finish(resumed,'stopped',{});assert(calls[1].aborted);
});
