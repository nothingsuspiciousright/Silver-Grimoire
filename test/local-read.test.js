import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {localReadSignal,localReadError,readBarrier,createReadSlot} from '../public/local-read.js';
test('local read deadline covers headers and body and preserves upstream abort',async t=>{
 const server=createServer((req,res)=>{if(req.url==='/body'){res.writeHead(200,{'Content-Type':'text/plain'});res.write('partial')}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>{server.closeAllConnections();server.close()});
 const base='http://127.0.0.1:'+server.address().port;
 await assert.rejects(fetch(base+'/headers',{signal:localReadSignal(100)}),error=>error.name==='TimeoutError');
 const response=await fetch(base+'/body',{signal:localReadSignal(500)});
 await assert.rejects(response.text(),error=>['TimeoutError','AbortError'].includes(error.name));
 const upstream=new AbortController();const signal=localReadSignal(5000,upstream.signal);upstream.abort(new Error('superseded'));
 assert.equal(signal.reason.message,'superseded');
 assert.match(localReadError(new DOMException('timeout','TimeoutError')).message,/Локальный сервер/);
});
test('read barrier times out without cancelling or replaying the preceding write',async()=>{
 let finish,commits=0;const write=new Promise(resolve=>finish=()=>{commits++;resolve('saved')});
 const controller=new AbortController(),wait=readBarrier(write,controller.signal);controller.abort(new Error('read abandoned'));
 await assert.rejects(wait,/read abandoned/);assert.equal(commits,0);
 finish();assert.equal(await write,'saved');assert.equal(commits,1);
});
test('superseded local reads are cancelled and obsolete cleanup cannot cancel successor',()=>{
 const slot=createReadSlot(),first=slot.replace(),second=slot.replace();
 assert.equal(first.signal.aborted,true);assert.equal(second.signal.aborted,false);
 slot.finish(first);slot.cancel();assert.equal(second.signal.aborted,true);
 const third=slot.replace();slot.finish(third);slot.cancel();assert.equal(third.signal.aborted,false);
});
