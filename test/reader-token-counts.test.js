import test from 'node:test';
import assert from 'node:assert/strict';
import {createPostTokenCounter,postTokenTexts,localPostTokenLabel,providerPostTokenUsage} from '../public/reader-token-counts.js';
import {parseMessage} from '../public/reader-core.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await wait(5)}assert.fail('Timed out')}
const row=(text,extra={})=>({text,...extra});
const entry=(r,model='gemini-4-carbon')=>({row:r,model});
test('whole raw message contains recap already; provider output is independent and follows the selected variant',()=>{
 const raw='<ru>Слова⠀вот</ru><!--SC_MEMORY A--><en><details><summary>recap</summary>Past.</details></en>';
 assert.deepEqual(postTokenTexts(raw),{raw,recap:'recapPast.'});
 assert.equal(localPostTokenLabel({total:77,recap:11}),'≈77t (recap: ≈11t)');
 const record=JSON.stringify({mes:raw,swipes:[raw,'other'],swipe_id:0,extra:{model:'gemini-4-carbon',usage:{completion_tokens:8058,reasoning_tokens:75}},swipe_info:[{}, {extra:{model:'gemini-4-neon',usage:{completion_tokens:91}}}]});
 const a=providerPostTokenUsage(parseMessage(record,0)),b=providerPostTokenUsage(parseMessage(record,0,1));
 assert.equal(parseMessage(record,0,0).model,'gemini-4-carbon');assert.deepEqual(providerPostTokenUsage(parseMessage(record,0,0)),a);
 assert.equal(a.label,'API: 8058t');assert.match(a.title,/reasoning_tokens = 75/);
 assert.equal(b.label,'API: 91t');assert.match(b.title,/не сообщено/);
 assert.equal(providerPostTokenUsage({temporary:true,usage:{completion_tokens:91}}),null);
 assert.equal(providerPostTokenUsage({usage:{}}),null);
});
test('explicitly returning to selected variant retains top-level usage only if its source text matches',()=>{
 const row={mes:'A',swipes:['A','B','C'],swipe_id:0,extra:{model:'gemini-4-carbon',usage:{completion_tokens:100}},swipe_info:[{}, {extra:{model:'gemini-4-neon',usage:{completion_tokens:200}}},{}]};
 const r=JSON.stringify(row);
 assert.equal(providerPostTokenUsage(parseMessage(r,0,0)).label,'API: 100t');
 assert.equal(providerPostTokenUsage(parseMessage(r,0,1)).label,'API: 200t');
 assert.equal(providerPostTokenUsage(parseMessage(r,0,2)),null);
 const mismatched=JSON.stringify({...row,mes:'Unmatched import'});
 assert.equal(providerPostTokenUsage(parseMessage(mismatched,0,0)),null);
 assert.equal(parseMessage(mismatched,0,0).text,'A');
});
test('visible batches use the correct model, preserve whole text and cache exact content without a history scan',async()=>{
 const a=row('<ru>Слова⠀вот</ru><en>Recap A.</en>'),b=row('Another'),c=row('Claude text'),d=row('partial',{temporary:true});
 let visible=[entry(a),entry(b),entry(c,'claude-sonnet-4'),entry(d)],calls=[];
 const counter=createPostTokenCounter({collect:()=>visible,delay:1,measure:async(model,texts)=>{calls.push({model,texts});return {status:'local-text',engine:model,approximate:true,counts:texts.map(t=>t.length*2)}}});
 counter.schedule();await until(()=>counter.read(c,'claude-sonnet-4'));
 assert.equal(calls.length,2);assert.deepEqual(calls[0],{model:'gemini-4-carbon',texts:[a.text,'Recap A.',b.text]});assert.deepEqual(calls[1].texts,[c.text]);
 assert.deepEqual(counter.read(a,'gemini-4-carbon'),{total:a.text.length*2,recap:'Recap A.'.length*2,engine:'gemini-4-carbon',approximate:true});
 counter.cancel({retryFailures:true});counter.schedule();await wait(20);assert.equal(calls.length,2);
 // A different version of the same visible message, or another model,
 // cannot reuse the old text's result. Reopening unchanged text can.
 const edited=row(a.text+' edit');visible=[entry(edited),entry(a,'claude-sonnet-4')];assert.equal(counter.read(edited,'gemini-4-carbon'),null);counter.schedule();await until(()=>counter.read(a,'claude-sonnet-4'));assert.equal(calls.length,4);counter.cancel();
});
test('one bounded request, no retries during generation or after unavailable tokenizer, and stale responses cannot paint a new row',async()=>{
 const a=row('original'),b=row('new variant');let visible=[entry(a)],resolve,signals=[],updates=0;
 const counter=createPostTokenCounter({collect:()=>visible,delay:1,measure:(model,texts,signal)=>{signals.push(signal);return new Promise(r=>resolve=r)},onUpdate:()=>updates++});
 counter.schedule();await until(()=>signals.length===1);
 visible=[];counter.cancel();assert(signals[0].aborted);resolve({status:'local-text',engine:'Gemma',counts:[7]});await wait(20);
 assert.equal(updates,0);assert.equal(counter.read(a,'gemini-4-carbon'),null);
 visible=[entry(b)];counter.schedule();await until(()=>signals.length===2);resolve({status:'fallback'});await wait(20);
 counter.schedule();await wait(20);assert.equal(signals.length,2);counter.cancel({retryFailures:true});counter.schedule();await until(()=>signals.length===3);
 resolve({status:'local-text',engine:'Gemma',counts:[8]});await until(()=>counter.read(b,'gemini-4-carbon'));assert.equal(updates,1);counter.cancel();
});
test('oversized raw text is skipped, small visible batches are limited independently of history length',async()=>{
 const visible=Array.from({length:15},(_,i)=>entry(row('Text '+i)));
 visible.unshift(entry(row('x'.repeat(65000))));
 let calls=[];const counter=createPostTokenCounter({collect:()=>visible,delay:1,maxRows:4,measure:async(model,texts)=>{calls.push(texts);return {status:'local-text',engine:'Gemma',counts:texts.map(t=>t.length)}}});
 counter.schedule();await until(()=>counter.read(visible.at(-1).row,'gemini-4-carbon'));assert.equal(calls.length,4);assert(calls.every(x=>x.length<=4));assert(!calls.flat().some(t=>t.length>64000));counter.cancel();
});
