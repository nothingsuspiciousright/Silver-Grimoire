import test from 'node:test';
import assert from 'node:assert/strict';
import {sse} from '../lib/generation.js';

async function collect(wire,size){
 const bytes=new TextEncoder().encode(wire);
 const body=new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=size)c.enqueue(bytes.slice(i,i+size));c.close()}});
 const frames=[];for await(const frame of sse(body))frames.push(frame);
 return frames;
}
test('SSE accepts LF, CRLF and CR across fragmented UTF-8 chunks',async()=>{
 const frames=['{"text":"Снег"}','{"text":"Чай"}','[DONE]'];
 for(const ending of ['\n','\r\n','\r']){
  const wire=frames.map(frame=>'data: '+frame+ending+ending).join('');
  for(const size of [1,2,3,7,64,4096])assert.deepEqual(await collect(wire,size),frames);
 }
});
test('SSE preserves multiline data and ignores comments with mixed endings',async()=>{
 for(const size of [1,2,7,64])assert.deepEqual(await collect('data: one\r\ndata: two\r\n\r\n: comment\rdata: three\n\n',size),['one\ntwo','three']);
});
