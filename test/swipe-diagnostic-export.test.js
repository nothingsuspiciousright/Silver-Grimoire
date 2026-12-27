import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {Readable} from 'node:stream';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {createLibrary} from '../lib/library-store.js';
import {createNarrative} from '../lib/narrative-store.js';
import {createObservatory} from '../lib/observatory.js';
import {openZip} from '../lib/zip-reader.js';

test('ZIP downloads exact pinned swipe comparison, preserves missing snapshots and never reads credentials',{timeout:30000},async t=>{
 const root=await mkdtemp(join(tmpdir(),'swipe-export-')),lib=createLibrary(root),narrative=createNarrative(root,lib),obs=createObservatory(root);
 t.after(()=>rm(root,{recursive:true,force:true}));
 const swipes=Array.from({length:7},(_,i)=>'Ответ '+i+' ✦\n'+'содержимое '.repeat(1000)),info=[];
 for(let i=0;i<7;i++){
  const memory=i===4?null:await narrative.saveMemoryDelivery({mode:'chronicle',generationMode:'regenerate',wireObserved:i!==5,entries:[{source:'memory:verified',text:'Скрытая память '+i+'\n'+'событие '.repeat(5000),confirmed:i!==5,tokens:123}],relevance:{version:1,items:[],fixture:i}});
  info.push({send_date:'2026-01-0'+(i+1),extra:{model:'fixture-'+i,memory_trace_ref:memory,usage:{prompt_tokens:100+i},api_key:'PRIVATE_KEY_SENTINEL',reasoning:'PRIVATE_REASONING_SENTINEL'}});
 }
 const audit=await obs.begin({config:{url:new URL('https://example.invalid/v1/chat/completions'),model:'fixture',key:'SECRET',protocol:'openai'},story:'a'.repeat(32),revision:0,mode:'regenerate',preview:{budget:{estimated:20}},mediaCount:0},JSON.stringify({messages:[{role:'user',content:'PRIVATE_PAYLOAD_SENTINEL'}]}));
 await obs.finish(audit,'saved',{prompt_tokens:123},{savedRevision:1,finish:'stop'});
 info[1].extra.audit_id=audit.id;
 const {entry}=await lib.importStream(Readable.from([Buffer.from(JSON.stringify({name:'Narrator',is_user:false,mes:swipes[1],swipes,swipe_id:1,swipe_info:info,extra:info[1].extra})+'\n')]),'Compare.jsonl');
 const story=await narrative.create({source:entry.id}),snapshot=await narrative.snapshot(story.id),message=snapshot.rowIds[0];
 const revision=snapshot.revision;
 await narrative.mutate(story.id,{revision,op:'select',message,variant:6});
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const origin='http://127.0.0.1:'+port,child=spawn(process.execPath,['server.js','--no-open'],{cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,PORT:String(port),STARLIGHT_DATA:root,STARLIGHT_LIBRARY_BASE_ONLY:'1',STARLIGHT_TEST_FIXTURES:'1',STARLIGHT_AWAKENING:'0'},stdio:['ignore','pipe','pipe']});
 let output='';for(const p of [child.stdout,child.stderr])p.on('data',b=>output=(output+b).slice(-4000));
 const closed=new Promise(r=>child.once('close',r));t.after(async()=>{if(child.exitCode===null){child.kill('SIGTERM');await closed}});
 let instance;for(let i=0;i<200;i++){try{const r=await fetch(origin+'/api/update/status',{headers:{'X-Starlight-Import':'1'}});if(r.ok){instance=(await r.json()).instance;break}}catch{}if(child.exitCode!==null)break;await delay(50)}
 assert.ok(instance,output);
 const url=origin+'/api/memory-swipe-comparison?'+new URLSearchParams({story:story.id,message,revision:String(revision)});
 const headers={'X-Starlight-Import':'1','X-Starlight-Instance':instance},direct={'Sec-Fetch-Site':'same-origin'};
 const zipURL=url+'&format=zip&instance='+instance;
 assert.equal((await fetch(url+'&format=zip')).status,409);
 assert.equal((await fetch(zipURL)).status,403);
 assert.equal((await fetch(url+'&format=zip&instance=stale',{headers:direct})).status,409);
 assert.equal((await fetch(zipURL+'&variants=1,1',{headers:direct})).status,400);
 assert.equal((await fetch(zipURL+'&variants=999',{headers:direct})).status,400);
 assert.equal((await fetch(url+'&format=exe',{headers})).status,400);
 for(const [selection,expected] of [['&variants=1',[1]],['',[2,3,4,5,6]],['&variants=6,0',[0,6]]]){
  const json=await(await fetch(url+selection,{headers})).json(),r=await fetch(zipURL+selection,{headers:direct});
  assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/zip');assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('content-disposition'),/attachment; filename="starlight-swipe-comparison-.*\.zip"/);
  const raw=Buffer.from(await r.arrayBuffer()),file=join(root,'comparison.zip');await writeFile(file,raw);
  const zip=await openZip(file);let data;try{assert.equal(zip.entries.length,1);assert.match(zip.entries[0].name,/\.json$/);data=JSON.parse(await zip.buffer(zip.entries[0],16*1024*1024))}finally{await zip.close()}
  assert.deepEqual(data,json);assert.deepEqual(data.variants.map(x=>x.variant),expected);assert.equal(data.chosen,1);assert.equal(data.revision,revision);
  for(const v of data.variants){assert.equal(v.text,swipes[v.variant]);if(v.variant===4){assert.equal(v.delivery,null);assert.equal(v.memoryStatus,'unavailable')}else{assert.equal(v.delivery.entries[0].text.startsWith('Скрытая память '+v.variant+'\n'),true);assert.equal(v.memoryStatus,v.variant===5?'compiler-only':'wire-observed')}}
  if(selection==='&variants=1')assert.equal(data.variants[0].diagnostic.id,audit.id);
  assert(!JSON.stringify(data).includes('PRIVATE_KEY_SENTINEL'));assert(!JSON.stringify(data).includes('PRIVATE_REASONING_SENTINEL'));assert(!JSON.stringify(data).includes('PRIVATE_PAYLOAD_SENTINEL'));
  assert(raw.length<Buffer.byteLength(JSON.stringify(data))/4);
 }
 const live=await(await fetch(origin+'/api/stories/'+story.id,{headers})).json();assert.equal(live.revision,revision+1);
});
