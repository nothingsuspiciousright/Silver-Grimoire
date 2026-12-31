import test from 'node:test';
import assert from 'node:assert/strict';
import fs,{mkdtemp,mkdir,writeFile,readFile,rm,copyFile} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {inspectUpdate,applyUpdate,registerUpdaterSession,assertExclusiveLauncher,classifyFetchFailure} from '../lib/updater.js';
const exec=promisify(execFile);
const git=async(cwd,...args)=>(await exec('git',args,{cwd,windowsHide:true,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})).stdout.trim();
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'starlight-update-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const remote=join(root,'remote.git'),writer=join(root,'writer'),client=join(root,'client');
 await git(root,'init','--bare',remote);await mkdir(writer);await git(writer,'init','-b','main');
 await git(writer,'config','user.name','Updater Test');await git(writer,'config','user.email','updater@example.invalid');
 await mkdir(join(writer,'scripts'));await writeFile(join(writer,'scripts','launcher.mjs'),'// fixture');
 await writeFile(join(writer,'server.js'),'// first');await writeFile(join(writer,'package.json'),'{"name":"fixture","version":"1.0.0","engines":{"node":">=22"}}');
 await git(writer,'add','.');await git(writer,'commit','-m','initial');await git(writer,'remote','add','origin',remote);await git(writer,'push','-u','origin','main');await git(root,'clone','-b','main',remote,client);
 const session=await registerUpdaterSession(client);assert.ok(session);t.after(()=>session.close().catch(()=>{}));
 const startup='\nconsole.log("First Light: http://127.0.0.1:0");setInterval(()=>{},1000);';
 const publish=async(text,{broken=false}={})=>{await writeFile(join(writer,'server.js'),text+(broken?'':startup));await git(writer,'add','.');await git(writer,'commit','-m','update');await git(writer,'push')};
 return {root,writer,client,session,publish,startup};
}
test('updater only fast-forwards verified current upstream, rejects dirty tree, other sessions and stale target',async t=>{
 const {root,client,session,publish,startup}=await fixture(t);
 const args=v=>({expected:v.head,target:v.target,session:session.id,pid:process.pid});
 const data=join(root,'user-data');await writeFile(data,'private');
 await publish('// second');
 const checkPhases=[];let info=await inspectUpdate(client,{fetchRemote:true,onPhase:(name)=>checkPhases.push(name)});assert.deepEqual(checkPhases,['local-state','git-fetch']);assert.equal(info.available,true);assert.equal(info.behind,1);assert.equal(info.branch,'main');
 await writeFile(join(client,'local.txt'),'local');
 await assert.rejects(applyUpdate(client,args(info)),/working tree changed/);
 await rm(join(client,'local.txt'));
 const second=await registerUpdaterSession(client);
 try{await assert.rejects(applyUpdate(client,args(info)),/Another Starlight instance/)}finally{await second.close()}
 await publish('// third');await assert.rejects(applyUpdate(client,args(info)),/Upstream or working tree changed/);
 info=await inspectUpdate(client,{fetchRemote:true});assert.equal(info.behind,2);
 const phases=[];const result=await applyUpdate(client,args(info),{onPhase:(name,progress)=>phases.push({name,progress})});assert.equal(result.head,info.target);
 assert.deepEqual(phases.map(x=>x.name).filter((n,i,a)=>i===0||n!==a[i-1]),['local-state','git-fetch','compatibility','candidate-worktree','candidate-syntax','candidate-startup','candidate-cleanup','merge']);
 const syntax=phases.filter(x=>x.name==='candidate-syntax').map(x=>x.progress);assert.equal(syntax[0].done,0);assert.equal(syntax.at(-1).done,syntax[0].total);assert(syntax.length<=5);assert.doesNotMatch(JSON.stringify(phases),/server\.js|launcher\.mjs|remote\.git/);
 assert.equal((await readFile(join(client,'server.js'),'utf8')).replace(/\r\n/g,'\n'),'// third'+startup);
 assert.equal(await readFile(data,'utf8'),'private');assert.equal((await inspectUpdate(client)).available,false);
});
test('updater stages new pinned dependencies and promotes only after successful smoke check',async t=>{
 const {writer,client,session,publish}=await fixture(t);
 await writeFile(join(writer,'.gitignore'),'node_modules/\n');
 // Commit the ignore rule first so the old runtime tree is a clean checkout.
 await publish('// ignored packages');let info=await inspectUpdate(client,{fetchRemote:true});
 const args=v=>({expected:v.head,target:v.target,session:session.id,pid:process.pid});await applyUpdate(client,args(info));
 await mkdir(join(client,'node_modules','old'),{recursive:true});await writeFile(join(client,'node_modules','old','sentinel'),'old runtime');
 await writeFile(join(writer,'package.json'),'{"name":"fixture","version":"2.0.0","dependencies":{"new":"1.0.0"},"engines":{"node":">=22"}}');
 await publish("const fs=require('node:fs'); if(!fs.existsSync('node_modules/new/package.json'))throw Error('missing dependency');");
 info=await inspectUpdate(client,{fetchRemote:true});
 await assert.rejects(applyUpdate(client,args(info),{installer:async()=>false}),/dependency installation failed/);
 assert.equal(await git(client,'rev-parse','HEAD'),info.head);assert.equal(await readFile(join(client,'node_modules','old','sentinel'),'utf8'),'old runtime');
 const installer=async tree=>{assert.notEqual(tree,client);await mkdir(join(tree,'node_modules','new'),{recursive:true});await writeFile(join(tree,'node_modules','new','package.json'),'{"name":"new","version":"1.0.0"}');return true};
 const result=await applyUpdate(client,args(info),{installer});assert.equal(result.dependenciesUpdated,true);assert.equal(await git(client,'rev-parse','HEAD'),info.target);assert.equal(JSON.parse(await readFile(join(client,'node_modules','new','package.json'),'utf8')).version,'1.0.0');await assert.rejects(readFile(join(client,'node_modules','old','sentinel')),e=>e.code==='ENOENT');
 await writeFile(join(writer,'package.json'),'{"name":"fixture","version":"3.0.0","dependencies":{"new":"1.0.0"},"engines":{"node":">=99"}}');await publish('// incompatible Node');info=await inspectUpdate(client,{fetchRemote:true});await assert.rejects(applyUpdate(client,args(info)),/Node.js/);assert.equal(await git(client,'rev-parse','HEAD'),info.head);
});
test('launcher restarts child exactly on update exit code',async t=>{
 const {client,root}=await fixture(t);
 await mkdir(join(client,'lib'));await copyFile(fileURLToPath(new URL('../lib/updater.js',import.meta.url)),join(client,'lib','updater.js'));
 await copyFile(fileURLToPath(new URL('../scripts/launcher.mjs',import.meta.url)),join(client,'scripts','launcher.mjs'));
 await copyFile(fileURLToPath(new URL('../lib/runtime-guard.js',import.meta.url)),join(client,'lib','runtime-guard.js'));
 await copyFile(fileURLToPath(new URL('../lib/runtime-dependencies.js',import.meta.url)),join(client,'lib','runtime-dependencies.js'));
 await copyFile(fileURLToPath(new URL('../lib/console-output.js',import.meta.url)),join(client,'lib','console-output.js'));
 // Fixture package lacks type:module; mark it explicitly for Node versions which need it.
 await writeFile(join(client,'package.json'),'{"type":"module"}');
 const marker=join(root,'restart-count');
 await writeFile(join(client,'server.js'),"import {existsSync,writeFileSync} from 'node:fs';const p=process.env.TEST_RESTART_COUNT;if(!existsSync(p)){writeFileSync(p,'first');process.exit(75)}writeFileSync(p,'second');");
 const r=await exec(process.execPath,[join(client,'scripts','launcher.mjs'),'--open'],{cwd:client,env:{...process.env,TEST_RESTART_COUNT:marker},timeout:20000,windowsHide:true});
 assert.match(r.stdout,/Restarting updated Starlight/);assert.equal(await readFile(marker,'utf8'),'second');
});

test('updater refuses broken candidate syntax and startup without advancing HEAD',async t=>{
 const {root,client,session,publish}=await fixture(t),data=join(root,'sentinel');await writeFile(data,'untouched');
 const args=v=>({expected:v.head,target:v.target,session:session.id,pid:process.pid});
 await publish("const broken = ;",{broken:true});
 let info=await inspectUpdate(client,{fetchRemote:true});
 await assert.rejects(applyUpdate(client,args(info)),/syntax check failed/);
 assert.equal(await git(client,'rev-parse','HEAD'),info.head);
 await publish("throw Error('startup failure')",{broken:true});
 info=await inspectUpdate(client,{fetchRemote:true});
 await assert.rejects(applyUpdate(client,args(info)),/candidate server did not start/);
 assert.equal(await git(client,'rev-parse','HEAD'),info.head);
 assert.equal(await readFile(data,'utf8'),'untouched');
});

test('Termux/Linux recycled launcher PIDs do not block update; genuine sessions still do',{skip:!['linux','android'].includes(process.platform)},async t=>{
 const {client,session}=await fixture(t);
 const dir=join(client,'.git','starlight-sessions');
 const own=JSON.parse(await readFile(join(dir,session.id+'.json'),'utf8'));
 assert.match(own.identity.start,/^\d+$/);
 const legacy=join(dir,'00000000-0000-4000-8000-000000000001.json'),reused=join(dir,'00000000-0000-4000-8000-000000000002.json');
 const unrelated=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{cwd:client,stdio:'ignore'});
 t.after(()=>unrelated.kill());
 await new Promise((resolve,reject)=>{unrelated.once('spawn',resolve);unrelated.once('error',reject)});
 await writeFile(legacy,JSON.stringify({pid:unrelated.pid}));
 await writeFile(reused,JSON.stringify({pid:process.pid,identity:{start:'0',boot:own.identity.boot}}));
 await assertExclusiveLauncher(client,session.id,process.pid);
 await writeFile(legacy,JSON.stringify({pid:process.pid}));
 await assertExclusiveLauncher(client,session.id,process.pid);
 const second=await registerUpdaterSession(client);
 try{await assert.rejects(assertExclusiveLauncher(client,session.id,process.pid),/Another Starlight instance/)}finally{await second.close()}
});

test('launcher lease survives inaccessible process metadata and rejects actual concurrent sessions',async t=>{
 const {client,session}=await fixture(t),dir=join(client,'.git','starlight-sessions');
 const second=await registerUpdaterSession(client),path=join(dir,second.id+'.json'),record=JSON.parse(await readFile(path,'utf8'));
 assert.ok(Number.isInteger(record.lease));await assert.rejects(assertExclusiveLauncher(client,session.id,process.pid),/Another Starlight instance/);
 await second.close();await writeFile(path,JSON.stringify(record)); // same live PID but expired socket
 await assertExclusiveLauncher(client,session.id,process.pid);
 await assert.rejects(readFile(path,'utf8'),e=>e.code==='ENOENT');
});
test('old inaccessible Android PID is not treated as proof of a running launcher',{skip:!['linux','android'].includes(process.platform)},async t=>{
 const {client,session}=await fixture(t),path=join(client,'.git','starlight-sessions','00000000-0000-4000-8000-000000000003.json');
 const fakePid=2147483646,kill=process.kill;
 await writeFile(path,JSON.stringify({pid:fakePid,identity:{unavailable:true}}));
 process.kill=function(pid,...args){if(pid===fakePid)throw Object.assign(Error('Permission denied'),{code:'EPERM'});return kill.call(process,pid,...args)};
 try{await assertExclusiveLauncher(client,session.id,process.pid)}finally{process.kill=kill}
 await assert.rejects(readFile(path,'utf8'),e=>e.code==='ENOENT');
});

test('fetch failure classification is actionable and never discloses raw Git output',()=>{
 const cases=[
  [{stderr:'fatal: Could not resolve host: private.example'},'dns',true],
  [{stderr:'RPC failed; curl 56 Recv failure: Connection reset by peer'},'network',true],
  [{stderr:'fatal: Authentication failed for https://secret-token@private.example'},'authentication',false],
  [{stderr:"fatal: could not read Username for 'https://private.example': terminal prompts disabled"},'authentication',false],
  [{stderr:'fatal: unable to access URL: SSL certificate problem'},'tls',false],
  [{stderr:'fatal: repository not found'},'remote-access',false],
  [{stderr:'error: cannot lock ref refs/remotes/origin/main'},'git-lock',false],
  [{stderr:'No space left on device'},'storage',false],
  [{killed:true},'timeout',true],
  [{code:'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'},'output-limit',false],
  [{stderr:'unrecognized failure secret-token private.example'},'unknown',false]
 ];
 for(const [input,reason,retry] of cases){
  const actual=classifyFetchFailure(input);
  assert.equal(actual.reason,reason);assert.equal(actual.retry,retry);
  assert.doesNotMatch(JSON.stringify(actual),/secret-token|private\.example/);
 }
});
test('failed remote fetch does not advance the checked-out branch',async t=>{
 const {root,client}=await fixture(t);
 const head=await git(client,'rev-parse','HEAD');
 await git(client,'remote','set-url','origin',join(root,'missing-remote.git'));
 await assert.rejects(inspectUpdate(client,{fetchRemote:true}),/Fetch failed \[remote-access\]/);
 assert.equal(await git(client,'rev-parse','HEAD'),head);
});


test('updater restores prior runtime packages when fast-forward fails after package promotion',async t=>{
 const {root,writer,client,session,publish}=await fixture(t),args=v=>({expected:v.head,target:v.target,session:session.id,pid:process.pid});
 await writeFile(join(writer,'.gitignore'),'node_modules/\n');
 await publish('// ignored packages');await applyUpdate(client,args(await inspectUpdate(client,{fetchRemote:true})));
 const sentinel=join(root,'synthetic-data');await writeFile(sentinel,'must remain untouched');
 const modules=join(client,'node_modules'),indexLock=join(client,'.git','index.lock');
 await mkdir(join(modules,'old'),{recursive:true});await writeFile(join(modules,'old','sentinel'),'previous packages');
 await writeFile(join(writer,'package.json'),'{"name":"fixture","version":"2.0.0","dependencies":{"new":"1.0.0"},"engines":{"node":">=22"}}');
 await publish("const fs=require('node:fs'); if(!fs.existsSync('node_modules/new/package.json'))throw Error('missing dependency');");
 const info=await inspectUpdate(client,{fetchRemote:true});
 const installer=async tree=>{await mkdir(join(tree,'node_modules','new'),{recursive:true});await writeFile(join(tree,'node_modules','new','package.json'),'{"name":"new","version":"1.0.0"}');return true};
 const rename=fs.rename;let promoted=0;
 // Reproduce a Git lock race in the disposable checkout only after the
 // staged runtime is promoted; Git itself must reject the fast-forward.
 fs.rename=async function(from,to){await rename(from,to);if(to===modules&&from.endsWith('staged-modules')){promoted++;await writeFile(indexLock,'synthetic external Git lock',{flag:'wx'})}};
 syncBuiltinESMExports();
 try{
  await assert.rejects(applyUpdate(client,args(info),{installer}),/Fast-forward failed/);
  assert.equal(promoted,1);
 }finally{fs.rename=rename;syncBuiltinESMExports();await rm(indexLock,{force:true})}
 assert.equal(await git(client,'rev-parse','HEAD'),info.head);
 assert.equal(await readFile(join(modules,'old','sentinel'),'utf8'),'previous packages');
 await assert.rejects(readFile(join(modules,'new','package.json')),e=>e.code==='ENOENT');
 assert.equal(await readFile(sentinel,'utf8'),'must remain untouched');
 assert.equal((await inspectUpdate(client)).dirty,false);
 const result=await applyUpdate(client,args(info),{installer});
 assert.equal(result.head,info.target);assert.equal(result.dependenciesUpdated,true);
 assert.equal(JSON.parse(await readFile(join(modules,'new','package.json'),'utf8')).version,'1.0.0');
 assert.equal(await readFile(sentinel,'utf8'),'must remain untouched');
});

test('updater accepts verified lock introduction, exact override and lock-only changes in a staged checkout',async t=>{
 const {writer,client,session,publish}=await fixture(t);
 await writeFile(join(writer,'.gitignore'),'node_modules/\n');await publish('// ignore modules');
 const args=v=>({expected:v.head,target:v.target,session:session.id,pid:process.pid});
 let info=await inspectUpdate(client,{fetchRemote:true});await applyUpdate(client,args(info));
 await mkdir(join(client,'node_modules','old'),{recursive:true});await writeFile(join(client,'node_modules','old','sentinel'),'old runtime');
 const pkg={name:'fixture',version:'2.0.0',engines:{node:'>=22'},dependencies:{example:'1.2.3'},overrides:{example:'1.2.3'}};
 const lock={lockfileVersion:3,packages:{'':{name:'fixture',version:'2.0.0',dependencies:pkg.dependencies},'node_modules/example':{version:'1.2.3',resolved:'https://registry.npmjs.org/example/-/example-1.2.3.tgz',integrity:'sha512-'+'A'.repeat(86)+'=='}}};
 await writeFile(join(writer,'package.json'),JSON.stringify(pkg));await writeFile(join(writer,'package-lock.json'),JSON.stringify(lock));
 await publish("const fs=require('node:fs');if(!fs.existsSync('node_modules/example/package.json'))throw Error('missing locked dependency');");
 info=await inspectUpdate(client,{fetchRemote:true});
 await assert.rejects(applyUpdate(client,args(info),{installer:async()=>false}),/dependency installation failed/);
 assert.equal(await git(client,'rev-parse','HEAD'),info.head);assert.equal(await readFile(join(client,'node_modules','old','sentinel'),'utf8'),'old runtime');
 let calls=0;const installer=async (tree,options)=>{calls++;assert.notEqual(tree,client);assert.equal(options.locked,true);assert.equal(options.force,true);await mkdir(join(tree,'node_modules','example'),{recursive:true});await writeFile(join(tree,'node_modules','example','package.json'),JSON.stringify({version:'1.2.3'}));return true};
 assert.equal((await applyUpdate(client,args(info),{installer})).dependenciesUpdated,true);assert.equal(calls,1);
 // A new lock can change transitive requirements without an altered direct dependency.
 lock.packages['node_modules/other']={version:'2.0.0',resolved:'https://registry.npmjs.org/other/-/other-2.0.0.tgz',integrity:'sha512-'+'B'.repeat(86)+'=='};
 await writeFile(join(writer,'package-lock.json'),JSON.stringify(lock));await publish('// lock only');
 info=await inspectUpdate(client,{fetchRemote:true});assert.equal((await applyUpdate(client,args(info),{installer})).dependenciesUpdated,true);assert.equal(calls,2);
 // Unsafe lock URL must be rejected before installer or changing live state.
 lock.packages['node_modules/other'].resolved='https://example.invalid/other.tgz';
 await writeFile(join(writer,'package-lock.json'),JSON.stringify(lock));await publish('// bad registry');
 info=await inspectUpdate(client,{fetchRemote:true});await assert.rejects(applyUpdate(client,args(info),{installer}),/npm lockfile contains unsupported/);assert.equal(calls,2);assert.equal(await git(client,'rev-parse','HEAD'),info.head);
 lock.packages['node_modules/other'].resolved='https://registry.npmjs.org/other/-/other-2.0.0.tgz';
 await writeFile(join(writer,'package-lock.json'),JSON.stringify(lock));await writeFile(join(writer,'package.json'),JSON.stringify({...pkg,overrides:{example:{other:'2.0.0'}}}));await publish('// nested override');
 info=await inspectUpdate(client,{fetchRemote:true});await assert.rejects(applyUpdate(client,args(info),{installer}),/unsupported npm overrides/);assert.equal(calls,2);
 await writeFile(join(writer,'package.json'),JSON.stringify(pkg));await rm(join(writer,'package-lock.json'));await publish('// removed lock');
 info=await inspectUpdate(client,{fetchRemote:true});await assert.rejects(applyUpdate(client,args(info),{installer}),/verifiable lockfile/);assert.equal(calls,2);
});

test('cancelled update check releases the fetch lock and leaves working tree unchanged',async t=>{
 const {client,publish}=await fixture(t);await publish('// check cancellation fixture');
 const head=await git(client,'rev-parse','HEAD'),c=new AbortController();
 await assert.rejects(inspectUpdate(client,{fetchRemote:true,signal:c.signal,onPhase:name=>{if(name==='git-fetch')c.abort()}}),/Проверка обновлений остановлена/);
 assert.equal(await git(client,'rev-parse','HEAD'),head);
 const next=await inspectUpdate(client,{fetchRemote:true});assert.equal(next.available,true);
 assert.equal(await git(client,'rev-parse','HEAD'),head);
});
