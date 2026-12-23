import test from 'node:test';import assert from 'node:assert/strict';import {auxiliaryTokenBudget,legacySummaryMeasure} from '../lib/auxiliary-token-budget.js';import {createLocalTokenizer} from '../lib/local-tokenizer.js';
test('auxiliary counts use their own model and missing pack retains old budget',async()=>{
 const make=()=>createLocalTokenizer({loader:async(family)=>({name:family,approximate:true,count:s=>family==='gemma'?s.length:s.length*2})});
 const g=await auxiliaryTokenBudget('gemini-4-carbon',{tokenizer:make()}),c=await auxiliaryTokenBudget('claude-opus',{tokenizer:make()});const m=[{content:'Привет'},{content:'Hi'}];
 assert.equal(g.measure(m),20);assert.equal(c.measure(m),28);assert.match(g.method,/gemma/);assert.match(c.method,/claude/);g.close();c.close();
 const fallback=await auxiliaryTokenBudget('unknown',{tokenizer:make()});assert.equal(fallback.local,false);assert.equal(fallback.measure(m),legacySummaryMeasure(m));fallback.close();
});
