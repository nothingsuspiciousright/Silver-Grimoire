import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {localE5} from '../lib/semantic-resonance.js';
import {localRerank} from '../lib/semantic-reranker.js';
import {localModelKey} from '../lib/semantic-cache.js';
import {localRerankerKey} from '../lib/reranker-cache.js';
import {createAwakeningStatus} from '../lib/awakening-models.js';
import {awaken} from '../lib/astral-awakening.js';
import {warmOriginalIndexInput} from '../lib/original-index-worker.js';
import {emptyMemory} from '../lib/memory-core.js';

// A real HTTP server with deliberately unfinished bodies, on a private
// ephemeral port. No actual model process, external API, or global model port.
async function fixture(t){
 const active=new Set(),requests=[];let status=()=>503;
 const server=createServer((req,res)=>{
  const path=req.url;requests.push(path);req.resume();
  const code=status(path);if(code===0){res.setHeader('content-type','application/json');return res.end(JSON.stringify({data:[{index:0,embedding:[1,...Array(383).fill(0)]}],results:[{index:0,relevance_score:1}]}))}
  active.add(res);res.on('close',()=>active.delete(res));res.writeHead(code,{'content-type':'application/json'});res.write('{"unfinished":');
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const original=globalThis.fetch,port=server.address().port;
 const fetcher=(url,options)=>{const u=new URL(url);assert.equal(u.hostname,'127.0.0.1');assert(['18765','18766'].includes(u.port));u.port=String(port);return original(u,options)};
 t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))});
 return {active,requests,fetcher,setStatus:fn=>{status=fn}};
}
async function released(active){for(let i=0;i<100&&active.size;i++)await delay(10);assert.equal(active.size,0,'unused response must close without waiting for its timeout')}
const prose='The brass compass was stored in the oak cabinet.';
const row={is_user:true,mes:prose,_memoryRef:{id:'r',hash:'h'}};
const state={...emptyMemory(),mode:'chronicle',stableConfig:{living:true},facts:[{id:'a',kind:'genesis',scope:'current',category:'object',text:prose,quote:prose,source:row._memoryRef,hidden:false,knows:[]}]};

test('all local inference and property clients release unfinished HTTP errors', {timeout:10000},async t=>{
 const f=await fixture(t);t.mock.method(globalThis,'fetch',f.fetcher);
 await assert.rejects(localE5(['query: compass']),/HTTP 503/);await released(f.active);
 await assert.rejects(localRerank('compass',['oak cabinet']),/HTTP 503/);await released(f.active);
 await assert.rejects(localModelKey({fetcher:f.fetcher}),/Cannot inspect/);await released(f.active);
 await assert.rejects(localRerankerKey({fetcher:f.fetcher}),/Cannot inspect/);await released(f.active);
 const input={memory:state,rows:[row],draft:'Where is the brass compass?'};
 const result=await awaken(input,{enabled:true,bge:false,timeout:5000});assert.equal(result.status,'fallback');assert.equal(result.input,input);await released(f.active);
 const rows=Array.from({length:9},(_,i)=>{const mes='The travelers rested in town by the compass display, visit '+i+'.';return {mes:'<ru>'+mes+'</ru>',_memoryRef:{id:'m'+i,hash:createHash('sha256').update(mes).digest('hex')}}});
 const memory={...emptyMemory(),mode:'chronicle',recent:3,budget:24000,sharedAllocatorEnabled:true,stableConfig:{living:true},volumes:[{id:'early',title:'Early history',text:'# Narrative Chronicle\n\n- The compass was stored [m1–m6].',source:rows.slice(0,6).map(r=>r._memoryRef),from:1,to:6,approvedAt:'reviewed'}]};
 const n=f.requests.length;
 await assert.rejects(warmOriginalIndexInput({memory,rows,semanticStory:'a'.repeat(32)},{timeout:5000,identify:async({embed})=>{await embed(['passage: probe']);throw Error('must not succeed')}}),/Local E5 unavailable/);assert.equal(f.requests.length,n+1);await released(f.active);
});

test('readiness releases unused health bodies and rejects failed inference without waiting for EOF',{timeout:10000},async t=>{
 const f=await fixture(t);
 const svc=createAwakeningStatus({fetcher:f.fetcher,bgeEnabled:()=>false,timeout:5000});
 for(const [health,expected] of [[503,'loading'],[500,'unavailable'],[404,'ready'],[405,'ready'],[200,'ready']]){
  f.setStatus(path=>path==='/health'?health:0);
  assert.equal((await svc.read({refresh:true})).e5,expected);await released(f.active);
 }
 for(const [code,expected] of [[503,'loading'],[500,'incompatible']]){
  f.setStatus(path=>path==='/health'?200:code);assert.equal((await svc.read({refresh:true})).e5,expected);await released(f.active);
 }
});

test('model identity probes inherit cancellation through default E5 and BGE clients',{timeout:10000},async t=>{
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const f=await fixture(t);f.setStatus(()=>200);t.mock.method(globalThis,'fetch',f.fetcher);
 const dir=await mkdtemp(join(tmpdir(),'local-model-http-')),path=join(dir,'fixture.gguf');t.after(()=>rm(dir,{recursive:true,force:true}));await writeFile(path,'synthetic model');
 const fetcher=async()=>Response.json({model_path:path});
 for(const identity of [localModelKey,localRerankerKey]){
  const cancel=new AbortController(),pending=identity({signal:cancel.signal,fetcher});
  const rejected=assert.rejects(pending,{name:'AbortError'});
  for(let i=0;i<100&&!f.active.size;i++)await delay(10);
  assert.equal(f.active.size,1,'identity must reach the real local probe');cancel.abort();
  await rejected;await released(f.active);
 }
});
