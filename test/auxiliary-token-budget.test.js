import test from 'node:test';import assert from 'node:assert/strict';import {auxiliaryTokenBudget,approximateAuxMeasure} from '../lib/auxiliary-token-budget.js';import {createLocalTokenizer} from '../lib/local-tokenizer.js';
test('auxiliary counts use their own model and missing pack uses shared approximate budget',async()=>{
 const make=()=>createLocalTokenizer({loader:async(family)=>({name:family,approximate:true,count:s=>family==='gemma'?s.length:s.length*2})});
 const g=await auxiliaryTokenBudget('gemini-4-carbon',{tokenizer:make()}),c=await auxiliaryTokenBudget('claude-opus',{tokenizer:make()});const m=[{content:'Привет'},{content:'Hi'}];
 assert.equal(g.measure(m),20);assert.equal(c.measure(m),28);assert.match(g.method,/gemma/);assert.match(c.method,/claude/);g.close();c.close();
 const fallback=await auxiliaryTokenBudget('unknown',{tokenizer:{async prepare(){return null}}});assert.equal(fallback.local,false);assert.equal(fallback.measure(m),approximateAuxMeasure(m));fallback.close();
 const surrogate=await auxiliaryTokenBudget('unknown',{tokenizer:make()});assert.equal(surrogate.tokenizerModel,'gemini-4-neon');assert.equal(surrogate.measure(m),23);surrogate.close();
});

test('abort propagates to the isolated auxiliary tokenizer probe and every count',async()=>{
 const controller=new AbortController();let closed=false;
 const pending=signal=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 let seen;
 const createClient=()=>({budget(model,messages,{signal}){seen=signal;return pending(signal)},close(){closed=true}});
 const probe=auxiliaryTokenBudget('gemini-4-carbon',{signal:controller.signal,createClient});controller.abort(Error('Stopped'));
 await assert.rejects(probe,/Stopped/);assert.equal(seen,controller.signal);assert.equal(closed,true);
 const again=new AbortController();closed=false;
 const counter=await auxiliaryTokenBudget('gemini-4-carbon',{signal:again.signal,createClient:()=>({budget(model,messages,{signal}){seen=signal;return messages.length?pending(signal):Promise.resolve({status:'local-text',engine:'fixture'})},close(){closed=true}})});
 const measure=counter.measure([{content:'A'}]);again.abort(Error('Stopped count'));await assert.rejects(measure,/Stopped count/);assert.equal(seen,again.signal);counter.close();assert.equal(closed,true);
});

test('all auxiliary stages use an existing local Gemma surrogate with explicit margin, not one byte per token',async()=>{
 const probes=[];
 const counter=await auxiliaryTokenBudget('unknown-model',{createClient:()=>({async budget(model,messages){
  probes.push(model);if(model==='unknown-model')return {status:'unsupported'};
  return {status:'local-text',engine:'Gemma fixture',estimated:messages.length?100:0};
 },close(){}})});
 assert.equal(counter.local,true);assert.match(counter.method,/surrogate.*15%/);assert.equal(await counter.measure([{content:'Пример'.repeat(100)}]),115);assert.deepEqual(probes,['unknown-model','gemini-4-neon','gemini-4-neon']);
 const missing=await auxiliaryTokenBudget('unknown-model',{createClient:()=>({async budget(){return {status:'unsupported'}},close(){}})});
 const m=[{content:'Пример '.repeat(100)}];assert.equal(missing.local,false);assert.match(missing.method,/Approximate UTF-8 bytes \/ 3/);assert.equal(missing.measure(m),approximateAuxMeasure(m));assert(missing.measure(m)<Buffer.byteLength(m[0].content));
});

 test('unavailable Gemma family is not probed twice, and fallback retains context reserve',async()=>{
 const probes=[];const model='gemini-4-helium';
 const counter=await auxiliaryTokenBudget(model,{createClient:()=>({async budget(id){probes.push(id);return {status:'unavailable'}},close(){}})});
 const messages=[{content:'Русский текст '.repeat(1000)},{content:'English text '.repeat(1000)}];
 assert.deepEqual(probes,[model]);assert.equal(counter.tokenizerModel,null);assert.equal(counter.local,false);assert.match(counter.method,/10% reserve \+ 128/);
 assert.equal(counter.measure(messages),approximateAuxMeasure(messages));assert(counter.measure(messages)<messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0));counter.close();
 });
