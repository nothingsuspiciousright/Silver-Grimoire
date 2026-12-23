import test from 'node:test';
import assert from 'node:assert/strict';
import {applyLoreField,validateAction,loreFieldValue} from '../lib/stscript-actions.js';
import {planScriptCommit} from '../lib/stscript-story-service.js';
test('lore patches preserve unrelated entries and reject invalid fields',()=>{
 const original={entries:{1:{uid:1,content:'old',key:['a']},2:{uid:2,content:'keep'}}};
 const result=applyLoreField(original,'1','key','red, blue');
 assert.deepEqual(result.entries[1].key,['red','blue']);assert.deepEqual(result.entries[2],original.entries[2]);assert.equal(original.entries[1].key[0],'a');
 assert.throws(()=>applyLoreField(original,'1','__proto__','x'));assert.throws(()=>loreFieldValue('sticky','-1'));
});
test('action commits exclude variable writes and aborts discard all actions',()=>{
 const a={kind:'append',role:'user',text:'Hello'};
 assert.deepEqual(planScriptCommit({}, {}, {local:{},global:{},actions:[a]}),{kind:'action',action:a});
 assert.throws(()=>planScriptCommit({}, {}, {local:{x:'1'},global:{},actions:[a]}));
 assert.deepEqual(planScriptCommit({}, {}, {aborted:true,actions:[a]}),{kind:'none'});
 assert.throws(()=>validateAction({kind:'delete-all'}));
});
