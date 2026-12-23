import test from 'node:test';
import assert from 'node:assert/strict';
import {Message,MessageCollection,ChatCompletion,Prompt,PromptCollection} from '../lib/silver-spectrum-engine.js';
import {presetCollection,createSpectrumBudget,allocateHistory,allocateOptional,assembleSpectrum} from '../lib/silver-spectrum.js';
import {compile,compileAssistant,defaultPreset} from '../lib/spectrum-core.js';

const cost=m=>m.content.length;
const rows=[{role:'user',source:'old',content:'0123456789'},{role:'assistant',source:'recent',content:'abc'},{role:'user',source:'draft',content:'xy',completionName:'Alice'}];
test('native preset order uses original PromptCollection and preserves imported fields',()=>{
 const c=presetCollection([{identifier:'a',role:'system',content:'one',custom:'preserve'},{identifier:'b',role:'user',content:'two'}]);
 assert.ok(c instanceof PromptCollection);assert.ok(c.get('a') instanceof Prompt);
 assert.equal(c.index('b'),1);assert.equal(c.get('a').native.custom,'preserve');
 assert.throws(()=>presetCollection([{identifier:'a'},{identifier:'a'}]),/duplicate/);
});
test('mandatory reserve precedes contiguous newest history, optional recall and documents',()=>{
 const budget=createSpectrumBudget(15,5,4),selected=allocateHistory(budget,rows,cost);
 assert.deepEqual(selected.map(x=>x.source),['recent','draft']);assert.equal(budget.tokenBudget,1);
 assert.equal(allocateOptional(budget,{role:'system',source:'recall',content:'z'},1),true);
 assert.equal(budget.tokenBudget,0);
 assert.equal(allocateOptional(budget,{role:'system',source:'doc',content:'x'},1),false);
 assert.deepEqual(allocateHistory(createSpectrumBudget(15,5,4),[rows[1],rows[0]],cost),[]);
});
test('original message serialization preserves order, names, empty native history and overflow preview',()=>{
 const result=assembleSpectrum(rows.slice(1),cost,10,5);
 assert.deepEqual(result,{messages:[{role:'assistant',content:'abc'},{role:'user',content:'xy',name:'Alice'}],tokens:5,fits:true});
 assert.equal(assembleSpectrum(rows,cost,10,5).fits,false);
 assert.deepEqual(assembleSpectrum([{role:'system',source:'empty',content:''}],cost,10,5).messages,[{role:'system',content:''}]);
});
test('upstream budget and collection operations remain available',()=>{
 const c=new ChatCompletion();c.setTokenBudget(100,10);
 const x=new Message('system','x','x');x.tokens=20;
 c.reserveBudget(x);assert.equal(c.tokenBudget,70);c.freeBudget(x);assert.equal(c.tokenBudget,90);
 assert.equal(c.canAffordAll([x,x]),true);
 c.add(new MessageCollection('root-history'));c.insertAtEnd(x,'root-history');
 assert.equal(c.getTotalTokenCount(),20);assert.equal(c.tokenBudget,70);
 c.removeLastFrom('root-history');assert.equal(c.tokenBudget,90);
});
test('native compiler and assistant path publish the collection budget contract',()=>{
 const counter={name:'fixture',estimate:s=>s.length+6,method:'fixture'};
 const history=[{is_user:true,mes:'old '.repeat(1000)},{is_user:false,mes:'recent'},{is_user:true,mes:'newest'}];
 const settings={context:2048,output:512};
 const rp=compile({rows:history,draft:'next',settings,preset:defaultPreset()},counter);
 assert.equal(rp.budget.engine,'silver-spectrum');
 assert.equal(rp.budget.remaining,rp.budget.available-rp.budget.estimated);
 assert.equal(rp.budget.estimated,rp.trace.reduce((n,m)=>n+m.estimatedTokens,0));
 assert.equal(rp.messages.at(-1).content,'next');
 const assistant=compileAssistant(history,'next',settings,counter);
 assert.equal(assistant.budget.engine,'silver-spectrum');
 assert.equal(assistant.budget.dropped,1);
 assert.equal(assistant.messages.at(-1).content,'next');
});
