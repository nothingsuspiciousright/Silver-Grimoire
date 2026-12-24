import test from 'node:test';
import assert from 'node:assert/strict';
import {letters,selectLetter,rollLetter,herbariumSpec,gentleFortune,letterDeliveryScene,LETTER_COOLDOWN_MS,LETTER_ATTEMPT_MS} from '../public/gentle-wonders.js';
test('thirty original letters, unique ids, no repeats while undiscovered remain',()=>{
 assert.equal(letters.length,30);assert.equal(new Set(letters.map(x=>x.body)).size,30);
 const owned=[];for(let i=0;i<30;i++){const next=selectLetter(()=>0,owned);assert(!owned.includes(next.id));owned.push(next.id)}
 assert.equal(rollLetter(()=>.06,[]),null);assert(rollLetter(()=>.04,[]));assert(selectLetter(()=>0,owned));
});
test('herbarium is deterministic and bounded per story and message',()=>{
 const a=herbariumSpec('story',52);assert.deepEqual(a,herbariumSpec('story',52));assert(a.roll>=0&&a.roll<100);assert(a.kind>=0&&a.kind<7);assert(Math.abs(a.tilt)<=8);
});
const start=1700000000000;
test('first letter is guaranteed within three spaced opportunities, not three reloads',()=>{
 let state={};for(let i=0;i<3;i++){const r=gentleFortune(()=>.999,[],state,start+i*LETTER_ATTEMPT_MS);state=r.state;assert.equal(!!r.letter,i===2)}
 assert(state.pending);
});
test('subsequent letters require a full day after receipt and at most one roll per six hours',()=>{
 const noRoll=()=>{throw Error('cooldown must not roll')};
 const state={lastReceived:start,lastAttempt:start,misses:19};
 assert.equal(gentleFortune(noRoll,[1],state,start+LETTER_COOLDOWN_MS-1).letter,null);
 let r=gentleFortune(()=>.999,[1],{...state,misses:0},start+LETTER_COOLDOWN_MS);
 assert.equal(r.letter,null);assert.equal(r.state.misses,1);
 for(let i=0;i<100;i++)assert.deepEqual(gentleFortune(noRoll,[1],r.state,start+LETTER_COOLDOWN_MS+1000).state,r.state);
 r=gentleFortune(()=>0,[1],r.state,start+LETTER_COOLDOWN_MS+LETTER_ATTEMPT_MS);assert(r.letter);assert.notEqual(r.letter.id,1);
});
test('rare-letter pity guarantees a new letter after twenty eligible attempts',()=>{
 let state={lastReceived:start-LETTER_COOLDOWN_MS};for(let i=0;i<20;i++){const r=gentleFortune(()=>.999,[1],state,start+i*LETTER_ATTEMPT_MS);state=r.state;assert.equal(!!r.letter,i===19)}
});
test('unopened envelope survives revisits without rolling or counting, and never repeats an owned letter while missing exist',()=>{
 const r=gentleFortune(()=>0,[],{});const again=gentleFortune(()=>{throw Error('pending must not roll')},[],r.state);
 assert.equal(again.letter.id,r.letter.id);assert.deepEqual(again.state,r.state);
 const next=gentleFortune(()=>0,[r.letter.id],r.state,r.state.lastAttempt+LETTER_ATTEMPT_MS);assert.notEqual(next.letter.id,r.letter.id);
 assert(gentleFortune(()=>0,letters.map(l=>l.id),{}).letter);
});

test('legacy stored receipts are preserved and rapid visit counts do not migrate',async()=>{
 const data=new Map([['starlight-v-letters-v1','[1]'],['starlight-v-correspondence-v1',JSON.stringify({1:{received:new Date(start).toISOString(),favorite:true}})],['starlight-v-fortune-v1',JSON.stringify({misses:9,pending:null})]]);const previous=globalThis.localStorage;globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};try{const {letterFortune,letterRecord,acknowledgeLetter}=await import('../public/v-letter-storage.js');const f=letterFortune();assert.equal(f.lastReceived,start);assert.equal(f.misses,0);assert.equal(letterRecord(1).favorite,true);assert.equal(gentleFortune(()=>{throw Error('must not roll')},[1],f,start+1000).letter,null);}finally{if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous}
});

test('both guardians have six individual delivery scenes for the unchanged letter collection',()=>{
 const v=letters.map(x=>letterDeliveryScene(x.id,'v')),doll=letters.map(x=>letterDeliveryScene(x.id,'doll'));
 assert.equal(new Set(v).size,6);assert.equal(new Set(doll).size,6);
 assert(v.every(s=>s.includes('Ви')||s.includes('Тень')));
 assert(doll.every(s=>s.includes('Кукла')&&!s.includes('Ви')));
});
