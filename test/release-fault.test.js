// Local failure laboratory: every provider request targets an ephemeral loopback
// fixture, and every persisted story lives under an isolated temporary directory.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,rm,writeFile,readFile,readdir,lstat} from 'node:fs/promises';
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
  if(mode==='quiet')return; // provider received request, but no output yet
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
 return {data,start,stop,req,signal:sig=>child.kill(sig),get instance(){return instance},get origin(){return origin},json,story,gen,receipt,vault,history,finish,setMode:m=>{mode=m},get calls(){return calls}};
}
test('release fault lab: crash with a durable checkpoint restores once, rejects stale replay and blocks backup/edit during generation',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story(),request=l.gen(s);
 const stream=await l.req('/api/generate',request);assert.equal(stream.status,200);
 const pending=stream.text().catch(()=>null);
 await eventually(()=>l.calls===1,'one provider start');
 const operations=(await l.json('/api/update/status')).operations;assert.ok(operations.blocking.some(x=>x.label==='Генерация ответа'));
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
 assert.equal(duplicate.status,409);assert.match(frames,/already used/i);assert.equal(l.calls,1);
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

test('release fault lab: an interrupted fragment cannot be restored while a new provider request is running',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story(),other=await l.story();l.setMode('eof');
 await (await l.req('/api/generate',l.gen(s,'First request'))).text();
 await (await l.req('/api/generate',l.gen(other,'Other request'))).text();
 const entry=(await l.vault(s))[0],otherEntry=(await l.vault(other))[0];
 assert.equal(entry.canRestore,true);
 l.setMode('hold');const next=l.gen(s,'Second request');
 const running=await l.req('/api/generate',next),pending=running.text().catch(()=>null);
 await eventually(()=>l.calls===3,'third provider start');
 try{
  await l.json('/api/recovery',{op:'restore',id:entry.id,revision:s.revision},409);
  assert.equal((await l.json('/api/stories/'+s.id)).revision,s.revision);
  const restored=await l.json('/api/recovery',{op:'restore',id:otherEntry.id,revision:other.revision});
  assert.equal(restored.revision,other.revision+1);
  assert.equal((await l.receipt(s,next.jobId)).state,'running');
  assert.equal(l.calls,3);
 }finally{l.finish();await pending}
 const terminal=await l.receipt(s,next.jobId);assert.equal(terminal.state,'saved');
 assert.equal((await l.json('/api/stories/'+s.id)).revision,s.revision+1);
 const oldEntry=await l.json('/api/recovery?id='+entry.id);
 assert.equal(oldEntry.canRestore,false);assert.equal(oldEntry.text,'Recovered fragment Ω');
 assert.equal(l.calls,3);
});
test('release fault lab: interrupted job ID cannot be replayed after restart before recovery',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story(),b=l.gen(s);
 const first=await l.req('/api/generate',b),pending=first.text().catch(()=>null);
 await eventually(async()=>{return l.calls===1&&(await l.vault(s)).some(e=>e.chars>0)},'durable partial');
 const dir=join(l.data,'generation-start-receipts'),filename=createHash('sha256').update(b.jobId).digest('hex')+'.started';
 assert.deepEqual(await readdir(dir),[filename]);assert.equal((await lstat(join(dir,filename))).size,0);
 await l.stop();await pending;await l.start();
 l.setMode('eof');
 await l.json('/api/generate',b,409);
 assert.equal((await l.json('/api/stories/'+s.id)).revision,s.revision);
 assert.equal((await l.vault(s)).length,1);
 assert.equal(l.calls,1,'A reused interrupted generation ID reached provider after restart');
 // A genuinely new ID can request a fresh reply; an old fragment remains copyable.
 l.setMode('success');const retry=l.gen(s,'Retry with new ID');
 assert.match(await (await l.req('/api/generate',retry)).text(),/"type":"saved"/);
 assert.equal(l.calls,2);assert.equal((await l.vault(s))[0].canRestore,false);
});
test('release fault lab: explicit abort persists provider-start receipt; preflight failure does not',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story();
 // A revision failure must never start a provider or consume a durable ID.
 const bad=l.gen({...s,revision:s.revision+1});
 assert.match(await (await l.req('/api/generate',bad)).text(),/changed|revision/i);
 assert.equal(l.calls,0);
 const dir=join(l.data,'generation-start-receipts');
 assert.deepEqual(await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e}),[]);
 const request=l.gen(s);
 const first=await l.req('/api/generate',request),pending=first.text();
 await eventually(async()=>{return l.calls===1&&(await l.vault(s)).some(e=>e.chars>0)},'durable partial');
 await l.json('/api/generation-job/stop',{story:s.id,id:request.jobId});
 await pending;
 assert.equal((await l.receipt(s,request.jobId)).state,'stopped');
 assert.equal((await l.vault(s))[0].canRestore,true);
 await l.stop();await l.start();
 await l.json('/api/generate',request,409);assert.equal(l.calls,1);
 // The previously rejected preflight ID, never sent upstream, is safe to use.
 l.setMode('success');
 assert.match(await (await l.req('/api/generate',l.gen(s,'Valid retry',bad.jobId))).text(),/"type":"saved"/);
 assert.equal(l.calls,2);
});

test('release fault lab: crash before first provider token still prevents duplicate charge',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story();l.setMode('quiet');const request=l.gen(s);
 const stream=await l.req('/api/generate',request),pending=stream.text().catch(()=>null);
 await eventually(()=>l.calls===1,'quiet provider received request');
 assert.equal((await l.vault(s)).length,0);
 await l.stop();await pending;await l.start();
 await l.json('/api/generate',request,409);
 assert.equal(l.calls,1);
 assert.equal((await l.vault(s)).length,0);
 l.setMode('success');
 assert.match(await (await l.req('/api/generate',l.gen(s))).text(),/"type":"saved"/);
 assert.equal(l.calls,2);
});

test('explicit cache-prefix calculation is local, scoped to the latest saved payload and never automatic',{timeout:45000},async t=>{
 const l=await local(t);let s=await l.story();l.setMode('success');
 for(let i=0;i<2;i++){
  const result=await l.req('/api/generate',l.gen(s,'Test prompt '+i));assert.match(await result.text(),/"type":"saved"/);s=await l.json('/api/stories/'+s.id);
 }
 const journal=await l.json('/api/observatory?story='+s.id),latest=journal.rows.find(r=>r.id===journal.payloadId);
 assert(latest);assert.equal(latest.status,'saved');assert.equal(latest.cachePrecision,undefined);
 const path='/api/observatory/precision?'+new URLSearchParams({story:s.id,audit:latest.id});
 assert.equal((await l.req(path)).status,403);
 const result=await l.json(path,{});
 assert(['local-text','unavailable'].includes(result.status));assert.equal(l.calls,2);
 const other=await l.story();const wrong=await l.json('/api/observatory/precision?'+new URLSearchParams({story:other.id,audit:latest.id}),{});
 assert.equal(wrong.status,'unavailable');assert.equal(l.calls,2);
});

test('paid generation owns the full local compute window, including provider wait',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story(),body=l.gen(s);
 const r=await l.req('/api/generate',body),pending=r.text();
 await eventually(()=>l.calls===1,'provider waiting');
 const preview={story:s.id,revision:s.revision,tokenizerModel:'gemini-4-neon',localTokenizer:true};
 for(const [path,data] of [
  ['/api/spectrum/preview',preview],
  ['/api/observatory/preview-swipe',{story:s.id,revision:s.revision,connection:body.connection}],
  ['/api/spectrum/preview',{...preview,navigatorQuery:'compass'}]
 ]){
  const blocked=await l.json(path,data,409);assert.match(blocked.error,/Дождись завершения генерации/);
 }
 assert.deepEqual(await l.json('/api/spectrum/tokens',{model:'gemini-4-neon',texts:['A small test']}),{status:'fallback',reason:'generation-active'});
 assert.equal(l.calls,1);
 l.finish();assert.match(await pending,/"type":"saved"/);
 const latest=await l.json('/api/stories/'+s.id);
 const ready=await l.json('/api/spectrum/preview',{...preview,revision:latest.revision});
 assert.equal(ready.providerSent,false);assert.equal(l.calls,1);
 const counted=await l.json('/api/spectrum/tokens',{model:'gemini-4-neon',texts:['A small test']});
 assert.ok(['local-text','fallback'].includes(counted.status));assert.notEqual(counted.reason,'generation-active');
});

test('stability recorder captures real suspended server during mock provider wait and credential switch',{timeout:45000,skip:process.platform==='win32'},async t=>{
 const l=await local(t),s=await l.story(),body=l.gen(s);
 const id=randomUUID(),endpoint=body.connection.endpoint,key='TRACE-TEST-KEY';
 await l.json('/api/credentials',{op:'set',id,endpoint,key});
 await l.json('/api/credentials',{op:'list',id,endpoint});
 await l.json('/api/models/health',{endpoint,profileId:id});
 const r=await l.req('/api/generate',body),pending=r.text();
 await eventually(()=>l.calls===1,'provider waiting');
 const before=await l.json('/api/diagnostics/stability');
 assert.ok(before.active.some(x=>x.operation==='generation'&&['provider-wait','provider-headers','first-delta'].includes(x.phase)));
 assert.equal(before.instance,l.instance);
 assert.ok(before.events.some(x=>x.operation==='credentials'&&x.phase==='credentials'));
 assert.ok(before.events.some(x=>x.operation==='model-health'&&x.phase==='health-lookup'));
 assert.equal(l.calls,1);
 l.signal('SIGSTOP');try{await pause(3800)}finally{l.signal('SIGCONT')}
 const after=await eventually(async()=>{
  const report=await l.json('/api/diagnostics/stability');
  return report.gaps.some(x=>x.monotonicMs>=3500&&x.active.some(v=>v.operation==='generation'))?report:null
 },'suspension report');
 assert.doesNotMatch(JSON.stringify(after),/TRACE-TEST-KEY|fixture-only|Pending draft|Recovered fragment|Fault fixture|localhost|127\.0\.0\.1/);
 l.finish();assert.match(await pending,/"type":"saved"/);assert.equal(l.calls,1);
 const completed=await l.json('/api/diagnostics/stability');
 assert.ok(completed.events.some(x=>x.operation==='generation'&&x.phase==='saved'));
 assert.equal(completed.active.some(x=>x.operation==='generation'),false);
});

test('local pulse requires pinned instance, creates no work, and does not interfere with a paid generation',{timeout:45000},async t=>{
 const l=await local(t),s=await l.story(),body=l.gen(s);
 const p='/api/diagnostics/pulse';
 assert.equal((await fetch(l.origin+p)).status,403);
 assert.equal((await fetch(l.origin+p,{headers:{'X-Starlight-Import':'1','X-Starlight-Instance':'stale'}})).status,409);
 const first=await l.req(p);assert.equal(first.status,204);assert.equal(await first.text(),'');assert.equal(first.headers.get('cache-control'),'no-store');
 const r=await l.req('/api/generate',body),pending=r.text();
 await eventually(()=>l.calls===1,'provider waiting');
 for(let i=0;i<25;i++)assert.equal((await l.req(p)).status,204);
 const trace=await l.json('/api/diagnostics/stability');
 assert.equal(trace.pulse.received,26);assert.equal(trace.active.length,1);
 assert.equal(trace.active[0].operation,'generation');assert.equal(l.calls,1);
 l.finish();assert.match(await pending,/"type":"saved"/);assert.equal(l.calls,1);
 const latest=await l.json('/api/stories/'+s.id);assert.equal(latest.messages,3);
});
test('browser pulse times out against an actually suspended server and resumes without generation',{timeout:15000,skip:process.platform==='win32'},async t=>{
 const l=await local(t),{createLocalPulse}=await import('../public/stability-trace.js');
 let task=null;
 const pulse=createLocalPulse({visible:()=>true,deadline:180,schedule:fn=>{task=fn;return 1},cancel:()=>{task=null},fetcher:(path,opt)=>fetch(l.origin+path,{...opt,headers:{...opt.headers,'X-Starlight-Instance':l.instance}})});
 const fire=()=>{assert.equal(typeof task,'function');const fn=task;task=null;fn()};
 pulse.setEnabled(true);
 l.signal('SIGSTOP');try{fire();await eventually(()=>pulse.report().failed===1,'bounded pulse timeout',3000)}finally{l.signal('SIGCONT')}
 assert.equal(pulse.report().sent,1);assert.equal(l.calls,0);
 fire();await eventually(()=>pulse.report().ok===1,'resumed pulse',3000);
 assert.equal(pulse.report().sent,2);assert.equal(l.calls,0);pulse.setEnabled(false);
});

test('owned audit live snapshot survives original response detach and remains read-only and cancellable',{timeout:45000},async t=>{
 const l=await local(t);let s=await l.story();s=await l.json('/api/stories/'+s.id,{revision:s.revision,op:'append',text:'Tail'});
 const mutate=async action=>{s=await l.json('/api/stories/'+s.id,{revision:s.revision,op:'memory',action})};
 await mutate({type:'settings',mode:'chronicle',recent:1,budget:20000});
 await l.json('/api/chronicle/settings',{revision:0,settings:{profile:'fixture',context:100000,maxOutput:8192,prompt:'',recent:1,budget:20000,recapsPerVolume:1,autoPrepare:false,autoGenerate:false,autoApplyVolumes:false,askBeforeGeneration:true,autoExtractEvidence:false,autoEpoch:false,volumesPerEpoch:5,reservePercent:0,auditorMode:'intelligent'}});
 await mutate({type:'evidence-batch',origin:'model',kind:'both',from:1,to:1,items:[{kind:'genesis',category:'event',scope:'current',message:1,quote:'Unchanged opening',text:'Unchanged opening'}]});
 const runId=jobId(),path='/api/chronicle?story='+s.id,body={story:s.id,revision:s.revision,runId,auditOnly:true,progress:true,context:100000,maxOutput:8192,connection:l.gen(s).connection};
 const r=await l.req('/api/evidence/extract',body);assert.equal(r.status,200);await r.body.cancel();
 const first=await eventually(async()=>{const v=await l.json(path+'&live=1');return v.runId===runId&&v.evidence.live?.text.includes('Recovered fragment')?v:null},'detached audit live fragment');
 assert.equal(first.busy,true);assert.equal(first.evidence.stage,'audit');assert.equal(first.evidence.live.metrics.requestedModel,'mock');assert.equal(first.evidence.live.batch.sent,1);assert.equal((await l.json(path)).evidence.live,undefined);
 const later=await l.json(path+'&live=1');assert.equal(later.runId,runId);assert(later.evidence.live.metrics.elapsedMs>=first.evidence.live.metrics.elapsedMs);assert.equal(l.calls,1);
 await l.json('/api/evidence/extract',{...body,runId:jobId()},409);assert.equal(l.calls,1);
 await l.json('/api/chronicle',{op:'stop',story:s.id,runId});await eventually(async()=>!(await l.json(path)).busy,'audit stopped');assert.equal((await l.json(path+'&live=1')).evidence.live,undefined);assert.equal(l.calls,1);
});
