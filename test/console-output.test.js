import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createAsyncConsoleWriter} from '../lib/console-output.js';
const until=async fn=>{for(let i=0;i<1000;i++){if(fn())return;await delay(5)}assert.fail('Output did not settle')};
test('terminal queue retains exact UTF-8 bytes and order through partial writes',async()=>{
 const calls=[],chunks=[];const w=createAsyncConsoleWriter({writeBytes(fd,buf,offset,length,position,cb){calls.push(()=>{const n=Math.min(3,length);chunks.push(buf.subarray(offset,offset+n));cb(null,n)})}});
 assert(w.write('первая'));assert(w.write('second'));assert(w.stats().retainedBytes>0);
 while(calls.length)calls.shift()();
 assert.equal(Buffer.concat(chunks).toString('utf8'),'первая\nsecond\n');assert.deepEqual(w.stats(),{retainedBytes:0,queuedRecords:0,dropped:0,disabled:false});
});
test('queue is bounded during backpressure and reports whole omitted records after draining',()=>{
 const calls=[],chunks=[];const w=createAsyncConsoleWriter({maxBytes:160,writeBytes(fd,b,o,l,p,cb){calls.push(()=>{chunks.push(b.subarray(o,o+l));cb(null,l)})}});
 assert(w.write('a'.repeat(100)));assert(!w.write('b'.repeat(100)));assert(w.write('tail'));assert.equal(w.stats().dropped,1);assert(w.stats().retainedBytes<=160);
 while(calls.length)calls.shift()();const output=Buffer.concat(chunks).toString();assert.match(output,/^a{100}\ntail\n/);assert.match(output,/1 diagnostic record\(s\) omitted/);assert(!output.includes('b'.repeat(100)));assert.equal(w.stats().retainedBytes,0);
});
test('nonblocking pipe backpressure retries without spinning and broken terminal releases memory',async()=>{
 let attempt=0,done=[];const w=createAsyncConsoleWriter({retryMs:5,writeBytes(fd,b,o,l,p,cb){attempt++;setImmediate(()=>{if(attempt===1)cb(Object.assign(new Error(),{code:'EAGAIN'}));else if(attempt===2){done.push(b.toString());cb(null,l)}else cb(Object.assign(new Error(),{code:'EPIPE'}))})}});
 assert(w.write('one'));await until(()=>w.stats().queuedRecords===0);assert.deepEqual(done,['one\n']);assert(w.write('two'));await until(()=>w.stats().disabled);assert(!w.write('three'));assert.equal(w.stats().retainedBytes,0);assert.equal(w.stats().dropped,2);
});
test('a real undrained terminal pipe cannot hold local HTTP or filesystem requests',{timeout:30000},async t=>{
 const url=new URL('../lib/console-trace.js',import.meta.url).href;
 const source=`import {createConsoleTrace} from ${JSON.stringify(url)};import http from 'node:http';import {readFile} from 'node:fs/promises';const trace=createConsoleTrace({enabled:true,colors:false});const server=http.createServer(async(req,res)=>{if(req.url==='/dump')trace.request(JSON.stringify({messages:[{role:'user',content:'x'.repeat(1000000)}]}));await readFile(new URL('package.json',${JSON.stringify(new URL('../',import.meta.url).href)}));res.end('ok')});server.listen(0,'127.0.0.1',()=>process.send(server.address().port));`;
 const child=spawn(process.execPath,['--input-type=module','-e',source],{stdio:['ignore','pipe','pipe','ipc']});t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL')});
 const [port]=await once(child,'message');const origin='http://127.0.0.1:'+port;
 // Intentionally do not consume stdout until the HTTP operations finish.
 for(const path of ['/dump','/health','/health']){const r=await fetch(origin+path,{signal:AbortSignal.timeout(5000)});assert.equal(await r.text(),'ok')}
 let output='';child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{output+=chunk});await until(()=>output.includes('x'.repeat(1000000)));assert.match(output,/PROMPT · provider payload/);child.kill('SIGTERM');await once(child,'exit');
});

test('raw child output preserves byte boundaries, split UTF-8 and absence of injected newlines',()=>{
 const pending=[],out=[];const w=createAsyncConsoleWriter({writeBytes(fd,b,o,l,p,cb){pending.push(()=>{out.push(b.subarray(o,o+l));cb(null,l)})}});
 const full=Buffer.from('До\nпосле');assert(w.writeRaw(full.subarray(0,1)));assert(w.writeRaw(full.subarray(1,5)));assert(w.writeRaw(full.subarray(5)));
 while(pending.length)pending.shift()();assert.deepEqual(Buffer.concat(out),full);
});
test('launcher-style pipe forwarding drains noisy child even when supervisor console is not read',{timeout:15000},async t=>{
 const url=new URL('../lib/console-output.js',import.meta.url).href;
 const nested="process.stdout.write('x'.repeat(12*1024*1024),()=>process.stderr.write('done'))";
 const source=`import {spawn} from 'node:child_process';import {drainChildConsole} from ${JSON.stringify(url)};const child=drainChildConsole(spawn(process.execPath,['-e',${JSON.stringify(nested)}],{stdio:['ignore','pipe','pipe']}));child.on('close',code=>process.send({code}));`;
 const parent=spawn(process.execPath,['--input-type=module','-e',source],{stdio:['ignore','pipe','pipe','ipc']});
 t.after(()=>{if(parent.exitCode===null&&parent.signalCode===null)parent.kill('SIGKILL')});
 // No reads of the supervisor's output until the nested child has exited.
 const [message]=await once(parent,'message');assert.equal(message.code,0);
 parent.kill('SIGTERM');await once(parent,'exit');
});
