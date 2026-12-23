import test from 'node:test';
import assert from 'node:assert/strict';
import {letters,letterMessages,recentCorrespondence,LETTER_PRESET} from '../public/v-letters-core.js';
import {collected,rememberLetter,letterRecord,patchLetter} from '../public/v-letter-storage.js';
test('letter prompt uses only selected catalog entry and its alternating correspondence',()=>{
 const m=letterMessages(1,[{role:'user',text:'A question'},{role:'assistant',text:'An answer'}],'Another question');
 assert.equal(m[0].content,LETTER_PRESET);assert(m[2].content.includes(letters[0].body));assert(!m.some(x=>x.content.includes(letters[1].body)));assert.equal(m.at(-1).content,'Another question');
 assert.throws(()=>letterMessages(99,[],'Hi'));assert.throws(()=>letterMessages(1,[{role:'system',text:'bad'},{role:'assistant',text:'bad'}],'Hi'));assert.throws(()=>letterMessages(1,[],'   '));
 const history=Array.from({length:30},(_,i)=>({role:i%2?'assistant':'user',text:String(i)}));assert.equal(recentCorrespondence(history).length,24);assert.equal(recentCorrespondence(history)[0].text,'6');
});
test('legacy collected ids survive; new letters gain dates and separate drafts',()=>{
 const db=new Map([['starlight-v-letters-v1','[1,2]']]);
 const prior=globalThis.localStorage;Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}});
 try{assert.deepEqual(collected(),[1,2]);assert.equal(letterRecord(1).received,null);assert(rememberLetter(3));assert(letterRecord(3).received);assert(patchLetter(1,{draft:'One',favorite:true}));assert.equal(letterRecord(2).draft,'');assert.equal(letterRecord(1).draft,'One');assert.equal(patchLetter(30,{draft:'unfound'}),false);assert.deepEqual(collected(),[1,2,3]);}finally{if(prior===undefined)delete globalThis.localStorage;else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:prior})}
});
