import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalTokenizer,tokenizerFamily} from '../lib/local-tokenizer.js';
test('SillyTavern model family mapping and local counting cache',async()=>{
 for(const name of ['gemini-4-carbon','gemini-4-argon','google/gemini-4-neon','gemini-4-hydrogen'])assert.equal(tokenizerFamily(name),'gemma');
 assert.equal(tokenizerFamily('claude-opus'), 'claude');assert.equal(tokenizerFamily('gpt-4o'),'gpt');assert.equal(tokenizerFamily('unknown'),null);
 let loads=0,counts=0;
 const t=createLocalTokenizer({loader:async(family)=>{loads++;return {name:family,approximate:true,count:s=>{counts++;return [...s].length}}}});
 const m=[{content:'abc'},{content:'аб'},{content:'abc'}],trace=[{source:'preset'},{source:'history:0'},{source:'memory:verified'}];
 const v=await t.measure('gemini-4-carbon',m,trace);assert.equal(v.textTokens,8);assert.deepEqual(v.layers,{instructions:3,history:2,memory:3,draft:0});assert.equal(counts,2);
 await t.measure('gemini-4-neon',m,trace);assert.equal(loads,1);assert.equal(counts,2);
 await t.measure('claude-opus',m,trace);assert.equal(loads,2);assert.equal(counts,4);
 assert.equal((await t.measure('unknown',m)).status,'unsupported');
 const bad=createLocalTokenizer({loader:async()=>{throw Error('missing')}});
 assert.equal((await bad.measure('gemini-4-carbon',m)).status,'unavailable');
});

test('audit detects exact duplicate blocks and full history embedded in instructions without exporting text',async()=>{
 const t=createLocalTokenizer({loader:async()=>({name:'fixture',approximate:true,count:s=>s.length})});
 const story='Private history '.repeat(12),instruction='Private instruction '.repeat(12),texts=[instruction,instruction,'Repeat: '+story,story];
 const v=await t.measure('gemini-4-carbon',texts.map(content=>({role:'system',content})),[{source:'preset:a'},{source:'preset:b'},{source:'preset:c'},{source:'history:0'}]);
 assert.equal(v.blocks[1].duplicateOf,0);assert.equal(v.blocks[2].containsLastHistory,true);assert.equal(v.blocks[3].containsLastHistory,false);assert.equal(v.blocks.reduce((n,b)=>n+b.tokens,0),v.textTokens);assert(!JSON.stringify(v).includes(story));
});
