import test from 'node:test';
import assert from 'node:assert/strict';
import {letters,letterForGuardian,letterIdentity,letterMessages,recentCorrespondence,LETTER_PRESET} from '../public/v-letters-core.js';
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

test('Doll has a distinct bounded epistolary preset; old V prompt is unchanged',()=>{
 const v=letterMessages(1,[],'Hello'),d=letterMessages(1,[],'Hello','doll');
 assert.equal(v[0].content,LETTER_PRESET);assert.match(d[0].content,/Doll from Bloodborne/);
 assert(d[2].content.includes(letterForGuardian(1,'doll').body));assert(!d[2].content.includes(letters[0].body));assert(d[2].content.endsWith('Plain Doll'));
 assert.equal(d.at(-1).content,'Hello');assert.throws(()=>letterMessages(1,[],'Hello','wrong'));
});
test('guardian correspondence keeps existing V history and shared collection independent',()=>{
 const db=new Map([['starlight-v-letters-v1','[1]']]);const before=globalThis.localStorage;
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)}});
 try{
  const turns=[{role:'user',text:'To V'},{role:'assistant',text:'From V'}];
  assert(patchLetter(1,{draft:'V draft',favorite:true,turns}));assert(patchLetter(1,{draft:'Doll draft',turns:[{role:'user',text:'To Doll'},{role:'assistant',text:'From Doll'}]},'doll'));
  assert.equal(letterRecord(1).draft,'V draft');assert.deepEqual(letterRecord(1).turns,turns);
  assert.equal(letterRecord(1,'doll').draft,'Doll draft');assert.equal(letterRecord(1,'doll').turns[1].text,'From Doll');
  assert(letterRecord(1,'doll').favorite);assert.deepEqual(collected(),[1]);
 }finally{if(before===undefined)delete globalThis.localStorage;else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:before})}
});

test('all 30 Doll letters preserve the shared IDs and themes but have independent text and signature',()=>{
 const doll=letters.map(l=>letterForGuardian(l.id,'doll'));
 assert.deepEqual(doll.map(x=>[x.id,x.title]),letters.map(x=>[x.id,x.title]));
 assert.equal(new Set(doll.map(x=>x.body)).size,30);
 assert(doll.every((d,i)=>d.body!==letters[i].body));
 assert.equal(letterIdentity('doll').signature,'Plain Doll');assert.equal(letterIdentity('v').signature,'V.');
 assert.equal(letterForGuardian(14,'v').body,letters[13].body);
 assert.match(letterForGuardian(14,'doll').body,/warm tea/);
});
