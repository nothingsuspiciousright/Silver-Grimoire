import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCognitiveCall,cognitiveCompletion,executeCognitiveCall} from '../lib/cognitive-tools.js';
const call=(name,args)=>({id:'call_1',type:'function',function:{name,arguments:JSON.stringify(args)}});
test('strict registry rejects unknown tools, extra arguments and multiple calls',()=>{
 assert.throws(()=>validateCognitiveCall([call('write_file',{})]));
 assert.throws(()=>validateCognitiveCall([call('current_story_info',{extra:1})]));
 assert.throws(()=>validateCognitiveCall([call('current_story_info',{}),call('current_story_info',{})]));
});
test('one read-only call produces linked tool message and final response',async()=>{
 const requests=[],events=[],signal=new AbortController().signal;
 const result=await cognitiveCompletion({config:{},messages:[{role:'user',content:'Find the gate'}],max:100,signal,emit:e=>events.push(e),context:{story:{id:'a',title:'Garden',messages:1},documents:{search:async(id,q)=>{assert.equal(id,'a');assert.equal(q,'gate');return {hits:[{title:'Map',start:0,content:'Blue gate'}]}}}},complete:async(c,m,max,s,emit)=>{requests.push({c,m});if(requests.length===1)return {text:'',toolCalls:[call('search_reference_documents',{query:'gate'})]};emit({type:'delta',text:'Blue gate.'});return {text:'Blue gate.'}}});
 assert.equal(result.text,'Blue gate.');assert.equal(requests.length,2);assert.equal(requests[0].c.cognitiveOffer,true);assert.equal(requests[1].c.cognitiveOffer,false);assert.equal(requests[1].m.at(-1).tool_call_id,'call_1');assert(events.some(e=>e.type==='cognitive-tool'));
});
test('provider failure is propagated without another request',async()=>{
 let n=0;await assert.rejects(cognitiveCompletion({config:{},messages:[],max:100,signal:new AbortController().signal,emit:()=>{},context:{},complete:async()=>{n++;throw Error('provider refusal')}}),/refusal/);assert.equal(n,1);
});
test('tool result is bounded',async()=>{
 const c=validateCognitiveCall([call('search_reference_documents',{query:'gate'})]);
 const v=await executeCognitiveCall(c,{story:{id:'a'},documents:{search:async()=>({hits:Array.from({length:3},()=>({title:'x'.repeat(160),start:0,content:'雪'.repeat(2000)}))})},signal:new AbortController().signal});
 assert(Buffer.byteLength(v)<=3000);
});
