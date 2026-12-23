// Local failure laboratory: every provider request targets an ephemeral loopback
// fixture, and every persisted story lives under an isolated temporary directory.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const jobId=()=>randomUUID().replaceAll('-','');
const app=fileURLToPath(new URL('../server.js',import.meta.url));
async function eventually(fn,description,timeout=15000){
 const end=Date.now()+timeout;
 while(Date.now()<end){const result=await fn();if(result)return result;await pause(50)}
 throw Error('Timeout: '+description);
}
async function local(t){
 const folder=await mkdtemp(join(tmpdir(),'starlight-release-fault-')),data=join(folder,'data');
 let child=null,origin=null,instance=null,log='',calls=0,mode='hold',response=null;
 const provider=createServer(async(req,res)=>{
  assert.equal(req.url,'/v1/chat/completions');for await(const _ of req){}
  calls++;response=res;
  if(mode==='success'){res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({model:'mock',choices:[{message:{content:'Committed answer'},finish_reason:'stop'}]}));return}
  res.writeHead(200,{'content-type':'text/event-stream'});
  res.write('data: '+JSON.stringify({model:'mock',choices:[{delta:{content:'Recovered fragment Ω'}}]})+'\n\n');
  if(mode==='eof')res.end();
 });
 await new Promise((resolve,reject)=>provider.listen(0,'127.0.0.1',resolve).once('error',reject));
 const endpoint='http://127.0.0.1:'+provider.address().port+'/v1';
 const portProbe=createServer();await new Promise(resolve=>portProbe.listen(0,'127.0.0.1',resolve));const port=portProbe.address().port;await new Promise(resolve=>portProbe.close(resolve));
 const stop=async(sig='SIGKILL')=>{if(!child)return;const p=child;child=null;if(p.exitCode===null&&p.signalCode===null){const exiting=once(p,'exit');p.kill(sig);await exiting}};
 const start=async()=>{log='';child=spawn(process.execPath,[app,'--no-open'],{env:{...process.env,PORT:String(port),STARLIGHT_DATA:data,STARLIGHT_NO_OPEN:'1',STARLIGHT_AWAKENING:'0'},stdio:['ignore','pipe','pipe']});for(const stream of [child.stdout,child.stderr])stream.on('data',c=>{log=(log+c).slice(-10000)});
  origin='http://127.0.0.1:'+port;await eventually(async()=>{if(child.exitCode!==null)throw Error('Server exited '+log);try{const r=await fetch(origin+'/api/update/status',{headers:{'X-Starlight-Import':'1'}});const body=await r.json();if(!r.ok||!body.instance)return false;instance=body.instance;return true}catch{return false}},'server start');};
 t.after(async()=>{await stop();provider.closeAllConnections();await new Promise(resolve=>provider.close(resolve));await rm(folder,{recursive:true,force:true})});
 await start();
 const req=async(path,body)=>fetch(origin+path,{headers:{Origin:origin,'X-Starlight-Import':'1','X-Starlight-Instance':instance,...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{method:'POST',body:JSON.stringify(body)}:{})});
 const json=async(path,body,status=200)=>{const r=await req(path,body),value=await r.json();assert.equal(r.status,status,JSON.stringify(value));return value};
 const story=()=>json('/api/stories',{title:'Fault fixture',text:'Unchanged opening'},201);
 const gen=(s,draft='Pending draft',id=jobId())=>({story:s.id,revision:s.revision,mode:'send',jobId:id,draft,connection:{endpoint,model:'mock',stream:mode!=='success',key:'fixture-only'}});
 const receipt=(s,id)=>json('/api/generation-job?story='+s.id+'&id='+id).then(x=>x.job);
 const vault=s=>json('/api/recovery?story='+s.id).then(x=>x.entries);
 const history=async s=>{const r=await req('/api/stories/'+s.id+'/jsonl?revision='+s.revision);assert.equal(r.status,200);return (await r.text()).trim().split('\n').map(JSON.parse)};
 const finish=()=>{response?.end('data: '+JSON.stringify({model:'mock',choices:[{delta:{content:' complete'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')};
 return {data,start,stop,req,get instance(){return instance},get origin(){return origin},json,story,gen,receipt,vault,history,finish,setMode:m=>{mode=m},get calls(){return calls}};
}
test('release fault lab: crash with a durable checkpoint restores once, rejects stale replay and blocks backup/edit during generation',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story(),request=l.gen(s);
 const stream=await l.req('/api/generate',request);assert.equal(stream.status,200);
 const pending=stream.text().catch(()=>null);
 await eventually(()=>l.calls===1,'one provider start');
 const running=await eventually(async()=>{const list=await l.vault(s);return list.find(x=>x.status==='streaming'&&x.chars>0)},'persisted streaming checkpoint');
 assert.equal(running.canRestore,false);
 await l.json('/api/stories/'+s.id,{revision:s.revision,op:'rename',title:'should not mutate'},409);
 await l.json('/api/backup/create',{consent:true,expected:'original'},409);
 await l.json('/api/generate',{...request,jobId:jobId()},409);
 assert.equal(l.calls,1);
 const oldInstance=l.instance;await l.stop();await pending;await l.start();
 const stale=await fetch(l.origin+'/api/stories/'+s.id,{headers:{'X-Starlight-Instance':oldInstance}});assert.equal(stale.status,409);assert.equal((await stale.json()).code,'STALE_LIBRARY_SESSION');
 assert.equal(await l.receipt(s,request.jobId),null); // receipts are process-local, Vault is durable
 const recovered=(await l.vault(s))[0];
 assert.equal(recovered.id,running.id);assert.equal(recovered.status,'interrupted');assert.equal(recovered.canRestore,true);
 const entry=await l.json('/api/recovery?id='+recovered.id);
 assert.equal(entry.text,'Recovered fragment Ω');assert.equal(entry.draft,'Pending draft');
 const saved=await l.json('/api/recovery',{op:'restore',id:entry.id,revision:s.revision});
 assert.equal(saved.revision,s.revision+1);assert.equal(saved.messages,3);
 assert.deepEqual((await l.history(saved)).filter(r=>typeof r.mes==='string').map(r=>r.mes),['Unchanged opening','Pending draft','Recovered fragment Ω']);
 assert.equal((await l.vault(s)).length,0);
 const repeat=await l.req('/api/recovery',{op:'restore',id:entry.id,revision:s.revision});assert([404,409].includes(repeat.status));
 l.setMode('success');
 const duplicate=await l.req('/api/generate',request);const frames=await duplicate.text();
 assert.match(frames,/changed|revision/i);assert.equal(l.calls,1);
 assert.equal((await l.json('/api/stories/'+s.id)).revision,saved.revision);
});
test('release fault lab: provider EOF never commits partial; changing story makes recovery copy-only',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story();l.setMode('eof');const request=l.gen(s);
 const r=await l.req('/api/generate',request),frames=await r.text();assert.match(frames,/Recovered fragment Ω/);assert.match(frames,/before completion/);
 const receipt=await l.receipt(s,request.jobId);assert.equal(receipt.state,'error');assert.equal(receipt.recoverable,true);
 assert.equal((await l.json('/api/stories/'+s.id)).revision,s.revision);
 const entry=(await l.vault(s))[0];assert.equal(entry.canRestore,true);
 const newer=await l.json('/api/stories/'+s.id,{revision:s.revision,op:'rename',title:'Changed elsewhere'});
 assert.equal(newer.revision,s.revision+1);
 assert.equal((await l.vault(s))[0].canRestore,false);
 await l.json('/api/recovery',{op:'restore',id:entry.id,revision:s.revision},409);
 assert.equal((await l.json('/api/recovery?id='+entry.id)).text,'Recovered fragment Ω');
 assert.equal(l.calls,1);assert.equal((await l.json('/api/stories/'+s.id)).revision,newer.revision);
});
test('release fault lab: verified backup restoration is isolated; corrupt backup cannot replace active library',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story();
 const b=await l.json('/api/backup/create',{expected:'original',consent:true});
 assert.ok(b.files>0);
 assert.equal((await l.json('/api/backup/verify',{expected:'original',consent:true,id:b.id})).verified,true);
 const newer=await l.json('/api/stories/'+s.id,{revision:s.revision,op:'rename',title:'New live title'});
 const restored=await l.json('/api/backup/restore',{expected:'original',consent:true,id:b.id});
 assert.match(restored.id,/^restore-/);
 assert.equal((await l.json('/api/stories/'+s.id)).title,'New live title');
 const {createNarrative}=await import('../lib/narrative-store.js'),{createLibrary}=await import('../lib/library-store.js'),{createIdentity}=await import('../lib/identity-store.js');
 const root=join(l.data+'.migrations',restored.id),n=createNarrative(root,createLibrary(root),createIdentity(root));
 assert.equal((await n.snapshot(s.id)).revision,s.revision);assert.equal((await n.snapshot(s.id)).title,'Fault fixture');
 const backup=join(l.data+'.backups',b.id),manifest=JSON.parse(await readFile(join(backup,'manifest.json'),'utf8'));
 const victim=manifest.files.find(f=>f.bytes>0);
 assert.ok(victim);await writeFile(join(backup,victim.path),'damaged');
 const bad=await l.req('/api/backup/verify',{expected:'original',consent:true,id:b.id});assert.ok(bad.status>=400);
 const forbidden=await l.req('/api/backup/restore',{expected:'original',consent:true,id:b.id});assert.ok(forbidden.status>=400);
 assert.equal((await l.json('/api/stories/'+s.id)).revision,newer.revision);
 assert.equal((await l.json('/api/migration/libraries')).active,'original');
});

// Known release gap tracked as an expected-failing test until the HTTP recovery
// mutation shares the same active-story guard as ordinary story mutations.
test('release fault lab: an interrupted fragment cannot be restored while a new provider request is running',{timeout:45000,todo:'Recovery restore should return 409 while generation owns this story'},async t=>{
 const l=await local(t),s=await l.story();l.setMode('eof');
 await (await l.req('/api/generate',l.gen(s,'First request'))).text();
 const entry=(await l.vault(s))[0];assert.equal(entry.canRestore,true);
 l.setMode('hold');const next=l.gen(s,'Second request');
 const running=await l.req('/api/generate',next),pending=running.text().catch(()=>null);
 await eventually(()=>l.calls===2,'second provider start');
 try{
  const response=await l.req('/api/recovery',{op:'restore',id:entry.id,revision:s.revision});
  const value=await response.json();
  // If the bug is present, show both consequences without exposing text/key.
  if(response.status===200){
   l.finish();await pending;
   const terminal=await l.receipt(s,next.jobId);
   t.diagnostic('Observed: restore returned 200 while provider still running; active revision '+value.revision+', second job '+terminal.state+', upstream calls '+l.calls+', second error '+JSON.stringify(terminal.message));
   assert.equal(terminal.state,'error');
   const retained=(await l.vault(s)).find(x=>x.id!==entry.id);assert(retained);assert.equal(retained.canRestore,false);assert.equal((await l.json('/api/recovery?id='+retained.id)).text,'Recovered fragment Ω complete');
   assert.equal((await l.json('/api/stories/'+s.id)).revision,s.revision+1);
  }
  assert.equal(response.status,409,'Recovery restore was not blocked during provider generation');
 }finally{l.finish();await pending}
});

// A server instance pin protects stale browser tabs, but a client which has
// refreshed that pin can repeat an old in-flight ID at the unchanged revision.
// A persisted minimal idempotency receipt would prevent a redundant provider hit.
test('release fault lab: interrupted job ID cannot be replayed after restart before recovery',{timeout:45000,todo:'Server-owned job IDs are currently process-local'},async t=>{
 const l=await local(t),s=await l.story(),b=l.gen(s);
 const first=await l.req('/api/generate',b),pending=first.text().catch(()=>null);
 await eventually(async()=>{return l.calls===1&&(await l.vault(s)).some(e=>e.chars>0)},'durable partial');
 await l.stop();await pending;await l.start();
 l.setMode('eof');
 const repeated=await l.req('/api/generate',b);await repeated.text();
 if(l.calls!==1)t.diagnostic('Observed: same job ID and original revision accepted after new instance pin; provider calls '+l.calls+'; recovery fragments '+(await l.vault(s)).length+'; no automatic request was made by opening the new instance.');
 assert.equal((await l.json('/api/stories/'+s.id)).revision,s.revision);
 assert.equal(l.calls,1,'A reused interrupted generation ID reached provider after restart');
});
