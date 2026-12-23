import test from 'node:test';
import assert from 'node:assert/strict';
import {compileAssistant,compile,defaultPreset} from '../lib/spectrum-core.js';
const freeze=v=>{if(v&&typeof v==='object'){for(const item of Object.values(v))freeze(item);Object.freeze(v)}return v};
const counter={estimate:s=>s.length,method:'fixture'};
test('assistant diagnostics preserve original row positions when excluded records intervene',()=>{
 const rows=freeze([{mes:'Welcome',extra:{assistant_welcome:true}},{mes:'Blue notebook',is_user:true},{mes:'Internal note',is_system:true},{mes:'Excluded',extra:{excludeFromContext:true}},{mes:'On the shelf'},{mes:'Also excluded',extra:{exclude_from_context:true}}]);
 const original=structuredClone(rows);
 const result=compileAssistant(rows,'',{context:2048,output:256},counter);
 assert.deepEqual(result.trace.map(x=>x.source),['history:1','history:4']);
 assert.deepEqual(result.messages,[{role:'user',content:'Blue notebook'},{role:'assistant',content:'On the shelf'}]);
 assert.deepEqual(rows,original);
 assert.deepEqual(result,compileAssistant(rows,'',{context:2048,output:256},counter));
});
test('neutral narrative compilation leaves original rows, variants and speaker names untouched',()=>{
 const rows=freeze([{mes:'Blue notebook',name:'Ada',swipes:['Red notebook','Blue notebook'],swipe_id:1},{mes:'Where?',name:'Mira',is_user:true},{mes:'Excluded',extra:{excludeFromContext:true}},{mes:'On the shelf',name:'Ada'}]);
 const original=structuredClone(rows);
 const input=freeze({rows,preset:defaultPreset(),seed:'integrity-fixture',settings:{context:8192,output:256}});
 const first=compile(input),second=compile(input);
 assert.equal(first.blocked,false);
 assert.deepEqual(rows,original);
 assert.deepEqual(first,second);
});
