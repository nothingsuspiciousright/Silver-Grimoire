import test from 'node:test';
import assert from 'node:assert/strict';
import {sse,connection,requestCompletion} from '../lib/generation.js';
import EventSourceStream,{SmoothEventSourceStream,Stopwatch,power_user} from '../public/silly-streaming.js';

const encode = new TextEncoder();
const frame = value => encode.encode('data: '+JSON.stringify(value)+'\r\n\r\n');

test('original SSE parser yields a real first delta before upstream finishes', async () => {
 let producer;
 const body=new ReadableStream({start(c){producer=c}});
 const iterator=sse(body);
 const pending=iterator.next();
 const first=frame({choices:[{delta:{content:'Первый'}}]});
 // Split CRLF and UTF-8 bytes across network chunks.
 for(let i=0;i<first.length;i+=3)producer.enqueue(first.slice(i,i+3));
 let timer;
 try{
  const received=await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('first frame buffered until EOF')),1000)})]);
  assert.equal(JSON.parse(received.value).choices[0].delta.content,'Первый');
  producer.enqueue(frame({choices:[{delta:{content:' второй'},finish_reason:'stop'}]}));
  producer.close();
  assert.equal(JSON.parse((await iterator.next()).value).choices[0].delta.content,' второй');
  assert.equal((await iterator.next()).done,true);
 }finally{clearTimeout(timer);try{producer.close()}catch{}await iterator.return()}
});

test('original browser SSE stream preserves metadata and text across arbitrary boundaries',async()=>{
 const expected=[{type:'request',model:'fixture'},{type:'delta',choices:[{delta:{content:'Луна ✧'}}]},{type:'saved',revision:1}];
 const source=new ReadableStream({start(c){for(const event of expected){const data=frame(event);for(let i=0;i<data.length;i+=5)c.enqueue(data.slice(i,i+5))}c.close()}});
 const actual=[];
 for await(const event of source.pipeThrough(new EventSourceStream()))actual.push(JSON.parse(event.data));
 assert.deepEqual(actual,expected);
});

test('original smooth stream reconstructs the text without altering the final content',async()=>{
 const previous=globalThis.document;
 globalThis.document={hasFocus:()=>false};
 const expected='Луна, ✧';
 try{
  const source=new ReadableStream({start(c){c.enqueue(frame({type:'delta',choices:[{delta:{content:expected}}]}));c.close()}});
  const actual=[];
  for await(const event of source.pipeThrough(new SmoothEventSourceStream()))actual.push(JSON.parse(event.data).choices[0].delta.content);
  assert.equal(actual.join(''),expected);assert.equal(actual.length,expected.length);
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
});

test('non-streaming provider JSON produces one complete delta',async()=>{
 const c=connection({endpoint:'https://example.invalid/v1',model:'fixture',key:'fixture',stream:false});
 const events=[];
 const result=await requestCompletion(c,[{role:'user',content:'Hello'}],128,new AbortController().signal,e=>events.push(e),async(_,options)=>{
  assert.equal(JSON.parse(options.body).stream,false);
  return Response.json({choices:[{message:{content:'One complete response'},finish_reason:'stop'}]});
 });
 assert.equal(result.text,'One complete response');
 assert.deepEqual(events.filter(e=>e.type==='delta').map(e=>e.text),['One complete response']);
});

test('upstream default cadence and smooth-stream settings are preserved',()=>{
 assert.equal(power_user.streaming_fps,30);assert.equal(power_user.smooth_streaming,false);
 const stopwatch=new Stopwatch(1000/power_user.streaming_fps);assert.ok(stopwatch.interval>33&&stopwatch.interval<34);
});

test('smooth presenter displays burst progressively and never delays saved acknowledgement',async()=>{
 const {createSmoothPresenter}=await import('../public/smooth-presenter.js');
 const seen=[];let now=0,next=null;
 const p=createSmoothPresenter({paint:text=>seen.push(text),now:()=>now,schedule:fn=>{next=fn;return 1},cancel:()=>{next=null},frameMs:33,maxLagMs:660});
 const raw='🌙'.repeat(500)+' end';p.offer(raw);
 assert(seen[0].length>0&&seen[0].length<raw.length);
 assert(!/[\uD800-\uDBFF]$/.test(seen[0]));
 now=33;const callback=next;next=null;callback();assert(seen.at(-1).length>seen[0].length&&seen.at(-1).length<raw.length);
 p.flush();assert.equal(seen.at(-1),raw);assert.equal(next,null);p.dispose();
});
