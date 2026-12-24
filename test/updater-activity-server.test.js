import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,cp,symlink,rm} from 'node:fs/promises';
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
 const blocked=await apply();assert.equal(blocked.status,409);assert.match(blocked.error,/Операция с историей/);
 save.destroy();await until(async()=>(await status())?.operations.blocking.length===0);
 const search=hold('/api/stories/search');await until(async()=>(await status())?.operations.searches===1);
 // The checkout intentionally has no remote or commits. Reaching its
 // updater validation proves the search settled without granting a write;
 // no actual update or external Git request can occur.
 const result=await apply();assert.equal(result.status,409);assert.doesNotMatch(result.error,/Обновление пока невозможно|Останавливаю поиск/);assert.match(result.error,/branch|Git|HEAD|checkout|revision|upstream/i);
 await until(async()=>(await status())?.operations.searches===0);search.destroy();
 assert.equal((await status()).instance,instance);
});
