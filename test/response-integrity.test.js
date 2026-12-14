import test from 'node:test';
import assert from 'node:assert/strict';
import {complete} from '../lib/gateway/openai.js';
import {responseShape} from '../lib/response-integrity.js';
const signal=new AbortController().signal;
const config={model:'fixture',url:new URL('https://fixture.invalid/v1/chat/completions'),stream:true};
const frame=(content,finish_reason=null)=>'data: '+JSON.stringify({choices:[{delta:{content},finish_reason}]})+'\r\n\r\n';
const full='<mobile_header location="garden"/><ru>Цветы 🌱</ru>\n[CURRENT POSES AND PHYSICAL CONTACT]\nStanding.\n[/CURRENT POSES AND PHYSICAL CONTACT]\n<en><details closed><summary>recap</summary>Flowers.</details></en>';
test('fragmented SSE retains exact text and measures the parsed response without persisting content',async()=>{
 const bytes=new TextEncoder().encode(frame(full.slice(0,52))+frame(full.slice(52),'stop')+'data: [DONE]\r\n\r\n');
 const stream=new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=3)c.enqueue(bytes.slice(i,i+3));c.close()}});
 const emitted=[];const r=await complete(config,{},signal,e=>emitted.push(e.text),async()=>new Response(stream,{headers:{'content-type':'text/event-stream'}}));
 assert.equal(r.text,full);assert.equal(emitted.join(''),full);assert.equal(r.finish,'stop');
 assert.equal(r.transportMetrics.receivedBytes,bytes.length);assert.equal(r.transportMetrics.events,3);assert.equal(r.transportMetrics.textChunks,2);assert.equal(r.transportMetrics.endSignal,'done-marker');assert.equal(r.transportMetrics.explicitFinish,true);
 assert.equal(responseShape(r.text).recapClose,true);assert(!JSON.stringify(responseShape(r.text)).includes('Цветы'));
});
test('nonstream incomplete structure remains unmodified and is observable',async()=>{
 const content='<ru>Garden.';const body=JSON.stringify({choices:[{message:{content},finish_reason:'stop'}]});
 const r=await complete({...config,stream:false},{},signal,()=>{},async()=>new Response(body));
 assert.equal(r.text,content);assert.equal(r.finish,'stop');assert.equal(r.transportMetrics.endSignal,'json-eof');assert.equal(r.transportMetrics.receivedBytes,Buffer.byteLength(body));assert.equal(responseShape(r.text).ruClose,false);assert.equal(responseShape(r.text).recapOpen,false);
});
test('explicit refusal is not converted to completion',async()=>{
 await assert.rejects(complete({...config,stream:false},{},signal,()=>{},async()=>new Response(JSON.stringify({choices:[{message:{refusal:'declined'},finish_reason:'stop'}]}))),e=>e.providerOutcome==='structured_refusal');
});

test('metadata distinguishes silent reasoning and alternate text events without changing completion',async()=>{
 const sse=value=>'data: '+JSON.stringify(value)+'\n\n';
 const body=frame('Garden.')+sse({choices:[{delta:{reasoning:'private reasoning'}}]})+sse({choices:[{delta:{text:'alternate text'}}]})+frame('', 'stop')+'data: [DONE]\n\n';
 const r=await complete(config,{},signal,()=>{},async()=>new Response(body,{headers:{'content-type':'text/event-stream'}}));
 assert.equal(r.text,'Garden.');assert.equal(r.transportMetrics.reasoningEvents,1);assert.equal(r.transportMetrics.reasoningChars,17);
 assert.equal(r.transportMetrics.alternateTextEvents,1);assert.equal(r.transportMetrics.alternateTextChars,14);
 assert(r.transportMetrics.lastReasoningMs>=r.transportMetrics.lastTextMs);assert(r.transportMetrics.lastEventMs>=r.transportMetrics.finishMs);assert(!JSON.stringify(r.transportMetrics).includes('private reasoning'));
});

test('structure diagnostics distinguish truncated prose, missing recap, empty recap and both complete layouts',()=>{
 const check=s=>responseShape(s).structure;
 assert.equal(check(full).status,'complete');
 assert.equal(check('<ru><statblock>Header</statblock>Prose<statblock>Pose</statblock></ru><en><details closed><summary>recap</summary>Recap.</details></en>').status,'complete');
 assert.deepEqual(check('<mobile_header/><ru>Unfinished').missing,['</ru>','<en>','</en>']);
 assert.equal(check('<ru>Prose</ru>').status,'incomplete');
 assert.equal(check('<ru>Prose</ru><en><details closed><summary>recap</summary></details></en>').status,'incomplete');
 assert.equal(check('<ru>Prose<en>Recap</en></ru>').status,'malformed');
 assert.equal(check('Plain text').status,'not-tagged');
 assert(!JSON.stringify(check(full)).includes('Цветы'));
});
