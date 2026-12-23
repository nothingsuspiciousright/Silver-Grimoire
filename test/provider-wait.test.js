import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {UnboundedResponseAgent,waitForProvider} from '../lib/gateway/provider-wait.js';
async function host(t,handler){
 const server=createServer(handler);server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))});
 return 'http://127.0.0.1:'+server.address().port;
}
test('response wait disables headers and body idle timers but retains native fetch',async t=>{
 const endpoint=await host(t,async(req,res)=>{
  await delay(120);if(res.destroyed)return;
  res.writeHead(200,{'Content-Type':'text/plain'});res.write('First');
  await delay(120);if(!res.destroyed)res.end(' second');
 });
 // Deliberately tiny agent defaults: the override must remove both.
 const dispatcher=new UnboundedResponseAgent({headersTimeout:25,bodyTimeout:25});
 t.after(()=>dispatcher.destroy());
 const response=await fetch(endpoint,{dispatcher,redirect:'error'});
 assert.equal(await response.text(),'First second');
});
test('manual cancellation interrupts an unanswered provider request',async t=>{
 let received;const arrival=new Promise(resolve=>{received=resolve});
 const endpoint=await host(t,(req,res)=>{received()});
 const controller=new AbortController();
 const pending=waitForProvider(endpoint,{signal:controller.signal,redirect:'error'});
 await arrival;controller.abort();
 await assert.rejects(pending,e=>e.name==='AbortError');
});
test('unbounded response waiting does not allow redirects or modify POST payload',async t=>{
 const body='{"messages":[{"role":"user","content":"Hello"}]}';
 const endpoint=await host(t,async(req,res)=>{
  const chunks=[];for await(const c of req)chunks.push(c);
  assert.equal(req.method,'POST');assert.equal(req.headers.authorization,'Bearer fixture');assert.equal(Buffer.concat(chunks).toString(),body);
  res.writeHead(302,{Location:'/other'});res.end();
 });
 await assert.rejects(waitForProvider(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer fixture'},body,redirect:'error'}),TypeError);
});
