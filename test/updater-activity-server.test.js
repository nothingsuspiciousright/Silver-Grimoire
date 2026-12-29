import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,cp,symlink,rm,readFile,writeFile,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {request} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {missingRuntimeDependencies} from '../lib/runtime-dependencies.js';
const project=fileURLToPath(new URL('../',import.meta.url));

test('supervised updater reports a real pending save and cancels an unfinished read-only search',{timeout:45000},async t=>{
 const root=await mkdtemp(join(tmpdir(),'starlight-updater-activity-')),app=join(root,'app'),data=join(root,'data');await mkdir(app);await mkdir(data);
 let child,closed;const held=new Set();
 t.after(async()=>{for(const q of held)q.destroy();if(child?.exitCode===null){child.kill('SIGTERM');await closed}await rm(root,{recursive:true,force:true})});
 for(const file of ['server.js','package.json'])await cp(join(project,file),join(app,file));
 for(const dir of ['lib','public','node_modules','vendor','tokenizer-local','linguistic-bundled'])await symlink(join(project,dir),join(app,dir),'junction');
 await cp(join(project,'scripts'),join(app,'scripts'),{recursive:true});execFileSync('git',['init','-q',app]);
 assert.deepEqual(await missingRuntimeDependencies(app),[]);
 // Test-only module substitution exercises the real HTTP handler and real
 // archive cursor while deterministically pausing a read before its first
 // complete JSONL row. No timing dependence on the runner's disk speed.
 const serverPath=join(app,'server.js');
 const serverSource=await readFile(serverPath,'utf8');
 await writeFile(serverPath,serverSource.replace("from './lib/scene-finder.js'","from './fixture-scene-finder.mjs'").replace("from './lib/updater.js'","from './fixture-updater.mjs'"));
 await writeFile(join(app,'fixture-scene-finder.mjs'),`
 import {createSceneFinder as original} from './lib/scene-finder.js';
 import {createArchiveSearchCursor} from './lib/archive-search-cursor.js';
 import {PassThrough} from 'node:stream';
 import {writeFileSync,existsSync} from 'node:fs';
 import {setTimeout as delay} from 'node:timers/promises';
 import {join} from 'node:path';
 export function createSceneFinder(narrative,root,options){
  const finder=original(narrative,root,options);
  const marker=join(root,'fixture-search-ready');
  return {...finder,async waitForBackground(){while(existsSync(join(root,'fixture-hold-drain')))await delay(20);await finder.waitForBackground()},async search(body,signal){
   if(body.query!=='fixture-stall')return finder.search(body,signal);
   const stream=new PassThrough(),st={dev:1n,ino:2n,size:100n,mtimeNs:3n,ctimeNs:4n};
   const read=createArchiveSearchCursor({openFile:async()=>({stat:async()=>st,createReadStream(){stream.write('{"mes":"partial');writeFileSync(marker,'ready');return stream},async close(){writeFileSync(marker,'closed')}})});
   for await(const row of read('fixture.jsonl',st,0,signal))throw Error('Unexpected partial row');
   return {hits:[],next:null};
  }};
 }
 `);
 // This seam exercises the real HTTP success/restart continuation without
 // asking the fixture's intentionally unconfigured checkout to pull anything.
 // Other apply attempts still enter the production updater implementation.
 await writeFile(join(app,'fixture-updater.mjs'),`
 import {applyUpdate as originalApply} from './lib/updater.js';
 export {inspectUpdate,assertExclusiveLauncher} from './lib/updater.js';
 export async function applyUpdate(cwd,args,options){
  if(args.expected==='c'.repeat(40))return {head:args.target,branch:'fixture',dependenciesUpdated:false};
  return originalApply(cwd,args,options);
 }
 `);
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const origin='http://127.0.0.1:'+port;let output='';
 child=spawn(process.execPath,['scripts/launcher.mjs','--no-open'],{cwd:app,env:{...process.env,PORT:String(port),STARLIGHT_DATA:data,STARLIGHT_TEST_FIXTURES:'1',STARLIGHT_AWAKENING:'0'},stdio:['ignore','pipe','pipe']});closed=new Promise(r=>child.once('close',r));
 for(const p of [child.stdout,child.stderr])p.on('data',b=>output=(output+b.toString()).slice(-3000));
 const status=async()=>{try{const r=await fetch(origin+'/api/update/status',{headers:{'X-Starlight-Import':'1'}});return r.ok?await r.json():null}catch{return null}};
 async function until(fn){const t=Date.now();while(true){const v=await fn();if(v)return v;if(child.exitCode!==null||Date.now()-t>10000)throw Error('Expected state not observed: '+output);await delay(30)}}
 const {instance}=await until(async()=>{const v=await status();return v?.supervised?v:null});
 const headers={Origin:origin,'X-Starlight-Import':'1','Content-Type':'application/json','X-Starlight-Instance':instance};
 function hold(path){const q=request(origin+path,{method:'POST',headers:{...headers,'Content-Length':'1000'}});q.on('error',()=>{});q.on('response',r=>r.resume());q.write('{');held.add(q);return q}
 const fake={consent:true,expected:'a'.repeat(40),target:'b'.repeat(40)};
 async function apply(){const r=await fetch(origin+'/api/update/apply',{method:'POST',headers,body:JSON.stringify(fake)});return {status:r.status,...await r.json()}}
 const save=hold('/api/stories');
 await until(async()=> (await status())?.operations.blocking.some(x=>x.label==='Операция с историей'));
 const watch=async()=>await (await fetch(origin+'/api/runtime-watch',{headers})).json();
 await writeFile(join(data,'fixture-hold-drain'),'hold');
 // The updater must reject a stale instance without entering the drain or
 // creating a phase for an unadmitted request (status remains a restart probe).
 const stale=await fetch(origin+'/api/update/apply',{method:'POST',headers:{...headers,'X-Starlight-Instance':'stale'},body:JSON.stringify(fake),signal:AbortSignal.timeout(3000)});
 assert.equal(stale.status,409);assert.equal((await stale.json()).code,'STALE_LIBRARY_SESSION');
 assert(!(await watch()).events.some(e=>e.kind==='server-updater-phase'));
 const blockedPromise=apply();
 const accepted=await until(async()=>{const r=await watch();return r.events.some(e=>e.kind==='server-updater-phase'&&e.phase==='apply-accepted')?r:null});
 assert(!accepted.events.some(e=>e.kind==='server-updater-phase'&&e.phase==='background-drained'));
 await rm(join(data,'fixture-hold-drain'));const blocked=await blockedPromise;assert.equal(blocked.status,409);assert.match(blocked.error,/Операция с историей/);
 save.destroy();await until(async()=>(await status())?.operations.blocking.length===0);
 const search=hold('/api/stories/search');await until(async()=>(await status())?.operations.searches===1);
 // The checkout intentionally has no remote or commits. Reaching its
 // updater validation proves the search settled without granting a write;
 // no actual update or external Git request can occur.
 const result=await apply();assert.equal(result.status,409);assert.doesNotMatch(result.error,/Обновление пока невозможно|Останавливаю поиск/);assert.match(result.error,/branch|Git|HEAD|checkout|revision|upstream/i);
 await until(async()=>(await status())?.operations.searches===0);search.destroy();
 // The complete request body has already arrived, so destroying the
 // incoming request alone cannot release this search. It must cancel the
 // pending raw archive read and close its handle before applying the update.
 const stalled=fetch(origin+'/api/stories/search',{method:'POST',headers,body:JSON.stringify({query:'fixture-stall'})});
 await until(async()=>{try{await access(join(data,'fixture-search-ready'));return (await status())?.operations.searches===1}catch{return false}});
 const second=await apply();assert.equal(second.status,409);assert.doesNotMatch(second.error,/Обновление пока невозможно|Останавливаю поиск/);assert.match(second.error,/branch|Git|HEAD|checkout|revision|upstream/i);
 const stopped=await stalled;assert.equal(stopped.status,409);assert.equal((await stopped.json()).error,'Поиск остановлен.');
 assert.equal(await readFile(join(data,'fixture-search-ready'),'utf8'),'closed');
 assert.equal((await status()).operations.searches,0);
 assert.equal((await status()).instance,instance);
 const phases=(await watch()).events.filter(e=>e.kind==='server-updater-phase');
 assert(phases.some(e=>e.phase==='background-drained'));assert(phases.some(e=>e.phase==='local-state'));assert(phases.some(e=>e.phase==='finished-error'&&e.outcome==='error'));
 assert.doesNotMatch(JSON.stringify(phases),/fixture-hold-drain|fixture-search|\.git|api\/update/);
 // Actual server restart and reopen of Runtime Watch. In normal graceful
 // shutdown the previous instance's restart breadcrumb is persisted.
 const applied=await fetch(origin+'/api/update/apply',{method:'POST',headers,body:JSON.stringify({...fake,expected:'c'.repeat(40)})});
 assert.equal(applied.status,200);assert.equal((await applied.json()).restarting,true);
 const next=await until(async()=>{const v=await status();return v?.supervised&&v.instance!==instance?v:null});
 const restartedWatch=await (await fetch(origin+'/api/runtime-watch',{headers:{...headers,'X-Starlight-Instance':next.instance}})).json();
 const reopened=restartedWatch.events.filter(e=>e.kind==='server-updater-phase');
 assert(reopened.some(e=>e.phase==='apply-finished'&&e.outcome==='ok'));
 assert(reopened.some(e=>e.phase==='restart'));assert(restartedWatch.events.some(e=>e.kind==='server-start'));
});
