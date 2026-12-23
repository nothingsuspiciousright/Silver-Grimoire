import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startCapture} from '../scripts/capture_parity.mjs';
import {loadDump,diff,variants,replay,responseText} from '../scripts/replay_parity.mjs';

test('two real local HTTP captures, private dumps, offline diff, five replay variants',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'parity-'));
  const seen=[];
  const upstream=http.createServer(async(req,res)=>{
    const chunks=[];for await(const c of req) chunks.push(c);
    const bytes=Buffer.concat(chunks);
    seen.push({path:req.url,headers:req.rawHeaders,bytes,body:JSON.parse(bytes)});
    res.setHeader('Content-Type','text/event-stream');
    res.write('data: {"choices":[{"delta":{"content":"hel');
    res.write('lo"}}]}\r\n\r\n');
    res.end('data: {"choices":[{"delta":{"content":" world"}}]}\n\ndata: [DONE]\n\n');
  });
  const close=s=>new Promise(ok=>s.close(ok));
  let servers=[];
  try{
    await new Promise(ok=>upstream.listen(0,'127.0.0.1',ok));
    const target='http://127.0.0.1:'+upstream.address().port;
    servers=await startCapture({target,dir,stPort:0,slPort:0,log:()=>{}});
    const send=async(s,body,auth)=>{const result=await fetch('http://127.0.0.1:'+s.address().port+'/v1/chat/completions?x=1',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body});await result.text();};
    const a=' { "model":"test", "logprobs":true, "top_logprobs":5, "stream":true, "messages":[{"role":"user","content":"private-A"}] } ';
    const b=JSON.stringify({model:'test',stream:true,messages:[{role:'user',content:'private-B'}]});
    await send(servers[0],a,'Bearer fake-a');await send(servers[1],b,'Bearer fake-b');
    const st=loadDump(dir,'st'),sl=loadDump(dir,'sl');
    assert.equal(st.url,target+'/v1/chat/completions?x=1');
    assert.deepEqual(st.raw,seen[0].headers);
    assert.deepEqual(st.bytes,seen[0].bytes);
    assert.equal(st.bytes.toString(),a);
    assert.equal(Object.keys(JSON.parse(await readFile(join(dir,'dump_st.json'),'utf8'))).length,4);
    const lines=[];diff(st,sl,x=>lines.push(x));
    assert.equal(seen.length,2);
    assert.match(lines.join('\n'),/authorization.*\*\*\*.*DIFF/i);
    assert.match(lines.join('\n'),/indices \(0-based\): 0/);
    assert.doesNotMatch(lines.join('\n'),/fake-a|fake-b|private-A|private-B/);
    for(const v of Object.values(variants(st,sl))) assert.deepEqual(await replay(v),{status:200,text:'hello world'});
    assert.equal(seen.length,7);
    assert.deepEqual(seen[2].bytes,seen[0].bytes);
    assert.deepEqual(seen[2].headers,seen[0].headers);
    assert.deepEqual(seen[3].bytes,seen[1].bytes);
    assert.deepEqual(seen[3].headers,seen[1].headers);
    assert.equal(Object.hasOwn(seen[4].body,'logprobs'),false);
    assert.equal(Object.hasOwn(seen[4].body,'top_logprobs'),false);
    assert.deepEqual(seen[5].bytes,seen[0].bytes);
    assert.equal(seen[5].headers[seen[5].headers.findIndex(x=>x.toLowerCase()==='authorization')+1],'Bearer fake-b');
    assert.deepEqual(seen[6].body.messages,sl.body.messages);
    assert.equal(responseText('{"choices":[{"message":{"content":"plain JSON"}}]}','application/json'),'plain JSON');
  }finally{await Promise.all(servers.map(close));await close(upstream);await rm(dir,{recursive:true,force:true});}
});
