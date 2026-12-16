import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {access} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {upstreamRequest,sillyUpstreamFetch} from '../lib/silly-upstream.js';
import {connection,requestCompletion} from '../lib/generation.js';

const original=new URL('../vendor/sillytavern/src/endpoints/backends/chat-completions.js',import.meta.url);
const deps=new URL('../vendor/sillytavern/node_modules/express/package.json',import.meta.url);
const installed=await Promise.all([access(original),access(deps)]).then(()=>true,()=>false);
test('bridge maps standard request fields without arbitrary overrides',()=>{
 const v=upstreamRequest('https://example.invalid/proxy/v1/chat/completions',{headers:{Authorization:'Bearer test'},body:JSON.stringify({model:'mock',messages:[{role:'user',content:'Hello'}],stream:true,logprobs:true,top_logprobs:5,stream_options:{include_usage:true}})});
 assert.equal(v.body.custom_url,'https://example.invalid/proxy/v1');
 assert.equal(v.body.chat_completion_source,'custom');
 assert.equal(v.body.logprobs,5);
 assert.deepEqual(JSON.parse(v.body.custom_include_body),{stream_options:{include_usage:true}});
 assert.equal(v.key,'test');
 assert.throws(()=>upstreamRequest('https://example.invalid/v1/models/mock:generateContent',{body:'{}'}));
 assert.throws(()=>upstreamRequest('https://example.invalid/v1/chat/completions',{headers:{},body:JSON.stringify({messages:[],model:'mock',tools:[]})}),/cannot preserve request field/);
 assert.throws(()=>upstreamRequest('https://example.invalid/v1/chat/completions',{headers:{},body:JSON.stringify({messages:[],model:'mock',custom_include_body:'unexpected'})}),/cannot preserve request field/);
});
test('original router reaches a mock provider, returns streaming and JSON, preserves refusals', {skip:!installed,timeout:180000},async t=>{
 const seen=[],captures=[];
 let refusal=false;
 const provider=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const payload=JSON.parse(raw);seen.push({path:req.url,authorization:req.headers.authorization,payload,raw});
  if(payload.stream){
   res.writeHead(200,{'Content-Type':'text/event-stream'});
   res.end('data: '+JSON.stringify({choices:[refusal?{delta:{refusal:'declined'},finish_reason:'content_filter'}:{delta:{content:'Hello from mock'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
  }else{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({choices:[{message:{content:'Hello from mock'},finish_reason:'stop'}]}))}
 });
 await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>provider.close(resolve)));
 const base={endpoint:'http://127.0.0.1:'+provider.address().port+'/v1',model:'mock',key:'fixture-secret',stream:true,usage:true};
 const run=stream=>requestCompletion(connection({...base,stream}),[{role:'user',content:'Hello'}],80,new AbortController().signal,()=>{},(url,options)=>sillyUpstreamFetch(url,options,{onWire:body=>captures.push(body)}));
 assert.equal((await run(true)).text,'Hello from mock');
 assert.equal(seen[0].path,'/v1/chat/completions');
 assert.equal(seen[0].authorization,'Bearer fixture-secret');
 assert.equal(seen[0].payload.messages[0].content,'Hello');
 assert.equal(seen[0].payload.stream_options.include_usage,true);
 assert.equal((await run(false)).text,'Hello from mock');
 refusal=true;await assert.rejects(run(true),/structured refusal|content_filter/);
 assert.equal(seen.length,3);
 assert.deepEqual(captures,seen.map(s=>s.raw));
 assert(captures.every(s=>!s.includes('fixture-secret')));
 const hash=execFileSync('git',['-C','vendor/sillytavern','hash-object','src/endpoints/backends/chat-completions.js'],{encoding:'utf8'}).trim();
 assert.equal(hash,'22b0f92ecdfc8a72efc04f5cec5c87b78ee70e99');
});

test('original Custom router preserves final Semi-strict text roles in both response modes',{skip:!installed,timeout:180000},async t=>{
 const seen=[];
 const provider=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw);seen.push(body);
  const data={choices:[{[body.stream?'delta':'message']:{content:'Map found'},finish_reason:'stop'}]};
  res.writeHead(200,{'Content-Type':body.stream?'text/event-stream':'application/json'});
  res.end(body.stream?'data: '+JSON.stringify(data)+'\n\ndata: [DONE]\n\n':JSON.stringify(data));
 });
 await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>provider.close(resolve)));
 const leading=Array.from({length:5},(_,i)=>({role:'system',content:'Heading '+i}));
 const tail=Array.from({length:16},(_,i)=>({role:'system',content:'Appendix '+i}));
 const messages=[...leading,{role:'user',content:'Read'},{role:'user',content:'the map'},{role:'assistant',content:'Found it'},{role:'user',content:'Continue'},...tail];
 for(const stream of [true,false]){
  const c=connection({endpoint:'http://127.0.0.1:'+provider.address().port+'/v1',model:'mock',key:'fixture-secret',stream,promptPostProcessing:'semi'});
  await requestCompletion(c,messages,80,new AbortController().signal,()=>{},(url,options)=>sillyUpstreamFetch(url,options));
 }
 for(const body of seen)assert.deepEqual(body.messages,[{role:'system',content:leading.map(m=>m.content).join('\n\n')},{role:'user',content:'Read\n\nthe map'},{role:'assistant',content:'Found it'},{role:'user',content:['Continue',...tail.map(m=>m.content)].join('\n\n')}]);
 assert.equal(seen.length,2);
});

test('Original Custom receives all five modes with the same transport headers as Semi-strict',{skip:!installed,timeout:180000},async t=>{
 const seen=[];
 const provider=createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw);seen.push({body,headers:req.headers,path:req.url,method:req.method,bytes:Buffer.byteLength(raw)});
  const data={choices:[{[body.stream?'delta':'message']:{content:'Map found'},finish_reason:'stop'}]};
  res.writeHead(200,{'Content-Type':body.stream?'text/event-stream':'application/json'});
  res.end(body.stream?'data: '+JSON.stringify(data)+'\n\ndata: [DONE]\n\n':JSON.stringify(data));
 });
 await new Promise(resolve=>provider.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>provider.close(resolve)));
 const msg=(role,content)=>({role,content});
 const raw=[msg('system','S1'),msg('system','S2'),msg('assistant','Opening'),msg('system','Memory'),msg('user','U1'),msg('user','U2'),msg('assistant','A'),msg('system','Tail')];
 const expected={
  semi:[msg('system','S1\n\nS2'),msg('assistant','Opening'),msg('user','Memory\n\nU1\n\nU2'),msg('assistant','A'),msg('user','Tail')],
  none:raw,
  merge:[msg('system','S1\n\nS2'),msg('assistant','Opening'),msg('system','Memory'),msg('user','U1\n\nU2'),msg('assistant','A'),msg('system','Tail')],
  strict:[msg('system','S1\n\nS2'),msg('user','[Start a new chat]'),msg('assistant','Opening'),msg('user','Memory\n\nU1\n\nU2'),msg('assistant','A'),msg('user','Tail')],
  single:[msg('user','S1\n\nS2\n\nOpening\n\nMemory\n\nU1\n\nU2\n\nA\n\nTail')]
 };
 const comparable=headers=>Object.fromEntries(Object.entries(headers).filter(([k])=>k!=='content-length').sort(([a],[b])=>a.localeCompare(b)));
 for(const stream of [true,false]){
  let reference;
  for(const mode of Object.keys(expected)){
   const c=connection({endpoint:'http://127.0.0.1:'+provider.address().port+'/v1',model:'mock',key:'fixture-secret',stream,promptPostProcessing:mode});
   await requestCompletion(c,raw,80,new AbortController().signal,()=>{},(url,options)=>sillyUpstreamFetch(url,options));
   const actual=seen.at(-1);
   assert.equal(actual.path,'/v1/chat/completions');assert.equal(actual.method,'POST');
   assert.equal(actual.headers.authorization,'Bearer fixture-secret');
   assert.match(actual.headers['content-type'],/^application\/json\b/);
   assert.equal(actual.headers.accept,'*/*');
   assert.equal(Number(actual.headers['content-length']),actual.bytes);
   assert.deepEqual(actual.body.messages,expected[mode]);
   assert.equal(actual.body.stream,stream);
   if(mode==='semi')reference=comparable(actual.headers);
   else assert.deepEqual(comparable(actual.headers),reference,mode+' changed HTTP headers relative to Semi-strict');
  }
 }
 assert.equal(seen.length,10);
});
