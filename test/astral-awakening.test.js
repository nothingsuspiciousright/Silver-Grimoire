import test from 'node:test';
import assert from 'node:assert/strict';
import {awaken} from '../lib/astral-awakening.js';
test('Awakening skips disabled, paused, assistant and utility compilation',async()=>{
 const memory={mode:'chronicle',stableConfig:{living:true},facts:[{id:'one'}]};
 const embed=async()=>{throw Error('must not call')};
 for(const [input,enabled] of [[{memory},false],[{memory:{...memory,memoryPaused:true}},true],[{memory,assistantOnly:true},true],[{memory,utilityMode:'continue'},true]]){
  const out=await awaken(input,{enabled,embed});assert.equal(out.status,'inactive');assert.equal(out.input,input);
 }
});
test('Awakening failure retains the exact original compilation input',async()=>{
 const input={memory:{mode:'chronicle',stableConfig:{living:true},facts:[{id:'one'}]},rows:null,draft:'test'};
 const out=await awaken(input,{enabled:true,embed:async()=>{throw Error('offline')}});
 assert.equal(out.status,'fallback');assert.equal(out.input,input);
});
