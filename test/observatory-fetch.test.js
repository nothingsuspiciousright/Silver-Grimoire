import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchDiagnostic} from '../public/observatory-fetch.js';
const waiting=signal=>new Promise((resolve,reject)=>{
 if(signal.aborted){reject(signal.reason);return}
 signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
});
test('diagnostic deadlines cover both headers and unfinished response bodies',async()=>{
 for(const phase of ['headers','body']){
  let signal;
  await assert.rejects(fetchDiagnostic('/journal',{timeout:20,request:async(url,options)=>{
   signal=options.signal;assert.equal(options.headers['X-Starlight-Import'],'1');
   return phase==='headers'?waiting(signal):{ok:true,json:()=>waiting(signal)};
  }}),/Журнал не ответил/);
  assert(signal.aborted);
 }
});
test('cancelled panel aborts its request and a retry is independent',async()=>{
 const controller=new AbortController();let signal;
 const pending=fetchDiagnostic('/journal',{signal:controller.signal,request:async(url,options)=>{signal=options.signal;return waiting(signal)}});
 controller.abort();await assert.rejects(pending,{name:'AbortError'});assert(signal.aborted);
 const result=await fetchDiagnostic('/journal',{request:async()=>({ok:true,json:async()=>({rows:[1]})})});
 assert.deepEqual(result,{rows:[1]});
 await assert.rejects(fetchDiagnostic('/journal',{request:async()=>({ok:false,status:404})}),/HTTP 404/);
});
