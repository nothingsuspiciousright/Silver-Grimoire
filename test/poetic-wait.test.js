import test from 'node:test';
import assert from 'node:assert/strict';
import {poems,createVerseSequence,showPoeticWait} from '../public/poetic-wait.js';
const passages=poems.flatMap(p=>p.passages.map(lines=>({author:p.author,title:p.title,lines})));
const lines=poems.flatMap(p=>p.lines);
function cycle(seq){return Array.from({length:lines.length},(_,i)=>i===0?seq.current():seq.advance())}
test('large pool of contiguous excerpts retains both poets and attribution',()=>{
 assert(poems.length>=30);assert(lines.length>=180);
 assert.equal(new Set(poems.map(p=>p.title)).size,poems.length);
 for(const p of poems){assert.deepEqual(p.lines,p.passages.flat());assert(p.passages.every(x=>x.length>0&&!/[;,:—–-]$/.test(x.at(-1))))}
 assert(poems.filter(p=>p.author==='William Blake').flatMap(p=>p.lines).length>poems.filter(p=>p.author==='W. B. Yeats').flatMap(p=>p.lines).length);
});
test('shuffle bag exhausts complete excerpts in author order, never splits a passage',()=>{
 const seq=createVerseSequence(()=>0),first=cycle(seq);
 const remaining=passages.slice();let offset=0;
 while(offset<first.length){
  const v=first[offset],i=remaining.findIndex(p=>p.title===v.title&&p.lines[0]===v.text);assert(i>=0);
  const [p]=remaining.splice(i,1);
  assert.deepEqual(first.slice(offset,offset+p.lines.length),p.lines.map(text=>({text,author:p.author,title:p.title})));
  offset+=p.lines.length;
 }
 assert.equal(remaining.length,0);const next=seq.advance();assert.notEqual(next.title,first.at(-1).title);
 assert.notDeepEqual(cycle(createVerseSequence(()=>.91)),first);
});
test('Heaven cloths colon leads to the real next lines, including the final line',()=>{
 const seq=createVerseSequence(()=>0);let v=seq.current();
 for(let i=0;i<lines.length&&!v.text.endsWith('cloths under your feet:');i++)v=seq.advance();
 assert.equal(v.text,'I would spread the cloths under your feet:');
 assert.equal(seq.advance().text,'But I, being poor, have only my dreams;');
 assert.equal(seq.advance().text,'I have spread my dreams under your feet;');
 assert.equal(seq.advance().text,'Tread softly because you tread on my dreams.');
});
test('new short sessions share shuffled excerpt starts, never begin in a half-read excerpt',()=>{
 const starts=Array.from({length:passages.length},()=>createVerseSequence().current());
 assert.equal(new Set(starts.map(x=>x.title+'|'+x.text)).size,passages.length);
 for(const v of starts)assert(passages.some(p=>p.title===v.title&&p.lines[0]===v.text));
});
test('waiting is only for an empty pending non-streaming assistant turn',()=>{
 assert.equal(showPoeticWait({role:'assistant',poeticWaiting:true}),true);
 for(const row of [null,{role:'user',poeticWaiting:true},{role:'assistant',poeticWaiting:false},{role:'assistant',poeticWaiting:true,failure:'stopped'}])assert.equal(showPoeticWait(row),false);
});
