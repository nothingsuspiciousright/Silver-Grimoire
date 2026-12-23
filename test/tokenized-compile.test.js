import test from 'node:test';
import assert from 'node:assert/strict';
import {tokenizedCompile} from '../lib/tokenized-compile.js';
import {createLocalTokenizer} from '../lib/local-tokenizer.js';
import {defaultPreset} from '../lib/spectrum-core.js';
test('selected tokenizer governs allocation and diagnostics; absent pack falls back consistently',async()=>{
 const input={rows:[{mes:'А'.repeat(3300),is_user:false}],draft:'next',settings:{context:2048,output:256},preset:defaultPreset(),tokenizerModel:'gemini-4-carbon',localTokenizer:true};
 const tokenizer=createLocalTokenizer({loader:async()=>({name:'fixture',approximate:true,count:s=>Math.ceil(s.length/10)})});
 const a=await tokenizedCompile(input,{tokenizer});
 assert(!a.blocked,a.warnings.join('; '));assert.equal(a.budget.tokenizerStatus,'local');assert.equal(a.budget.estimated,a.tokenization.textTokens+6*a.messages.length);assert.equal(a.budget.kept,2);assert.equal(a.budget.safety,0);assert.equal(a.budget.available,1792);
 const bad=createLocalTokenizer({loader:async()=>{throw Error('missing')}});
 const b=await tokenizedCompile(input,{tokenizer:bad});assert.equal(b.budget.tokenizerStatus,'fallback');assert.equal(b.budget.safety,0);assert.equal(b.budget.kept,1);
});

test('context allocation uses the full configured input budget with a local counter',async()=>{
 const tokenizer=createLocalTokenizer({loader:async()=>({name:'fixture',approximate:true,count:s=>s.length})});
 const input={assistantOnly:true,rows:[{mes:'x'.repeat(1740),is_user:false}],draft:'',settings:{context:2048,output:256},tokenizerModel:'gemini-4-carbon',localTokenizer:true};
 const result=await tokenizedCompile(input,{tokenizer});
 assert.equal(result.budget.safety,0);
 assert.equal(result.budget.available,1792);
 assert.equal(result.budget.kept,1);
 assert.equal(result.budget.estimated,1746);
 assert.equal(result.blocked,false);
 const overflow=await tokenizedCompile({...input,rows:[{mes:'x'.repeat(1793),is_user:false}]},{tokenizer});
 assert.equal(overflow.budget.kept,0);
 assert.equal(overflow.blocked,true);
});
