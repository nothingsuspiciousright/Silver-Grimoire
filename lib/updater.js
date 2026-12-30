// Local, current-branch-only updater. No shell, force, arbitrary remote, or secret output.
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {createServer,createConnection} from 'node:net';
import {mkdir,mkdtemp,open,readFile,readdir,realpath,rm,symlink,stat,lstat,rename} from 'node:fs/promises';
import {ensureRuntimeDependencies,missingRuntimeDependencies,validRegistryOverrides,validateRegistryLock} from './runtime-dependencies.js';
import {tmpdir} from 'node:os';
import {resolve,join,dirname} from 'node:path';
const exec=promisify(execFile);
const reportPhase=(report,name,progress)=>{try{report?.(name,progress)}catch{}};
const shaOK=s=>typeof s==='string'&&/^[a-f0-9]{40,64}$/.test(s);
const error=(message,status=409)=>Object.assign(new Error(message),{status,public:true});
// Classify known Git failures without returning stderr, URLs, credentials,
// helper output, or arbitrary remote-controlled text to the browser.
export function classifyFetchFailure(e){
 const detail=String(e?.stderr??'')+'\n'+String(e?.message??'');
 if(e?.code==='ERR_CHILD_PROCESS_STDIO_MAXBUFFER')return {reason:'output-limit',retry:false,detail:'Git output exceeded the updater limit'};
 if(e?.killed||e?.code==='ETIMEDOUT')return {reason:'timeout',retry:true,detail:'Git fetch timed out'};
 if(/could not resolve (?:host|proxy)|temporary failure in name resolution|name or service not known|getaddrinfo/i.test(detail))return {reason:'dns',retry:true,detail:'Git could not resolve the host or proxy (DNS)'};
 if(/authentication failed|could not read (?:username|password)|terminal prompts disabled|permission denied \(publickey\)|invalid username or (?:token|password)|(?:returned error: |HTTP )401/i.test(detail))return {reason:'authentication',retry:false,detail:'Git authentication failed in non-interactive mode'};
 if(/repository not found|does not appear to be a git repository|not a git repository|does not exist|(?:returned error: |HTTP )(?:403|404)/i.test(detail))return {reason:'remote-access',retry:false,detail:'Git remote is missing or access is denied'};
 if(/certificate (?:verify|verification|problem|has expired)|SSL certificate|self.signed certificate|unable to get local issuer/i.test(detail))return {reason:'tls',retry:false,detail:'Git TLS certificate verification failed'};
 if(/could not lock|cannot lock ref|unable to create .*\.lock|unable to update local ref/i.test(detail))return {reason:'git-lock',retry:false,detail:'Git could not update a local reference; check for another Git operation'};
 if(/no space left|disk quota exceeded|read-only file system/i.test(detail))return {reason:'storage',retry:false,detail:'Git could not write to local storage'};
 if(/failed to connect|connection (?:reset|refused|timed out)|operation timed out|network is unreachable|unexpected disconnect|early EOF|RPC failed|HTTP\/?[\d.]* stream|(?:returned error: |HTTP )(?:429|5\d\d)|TLS connection was non-properly terminated/i.test(detail))return {reason:'network',retry:true,detail:'Git reported a temporary network or remote transport failure'};
 return {reason:'unknown',retry:false,detail:'Git fetch exited unsuccessfully; run the equivalent non-interactive command in the terminal for details'};
}
async function git(cwd,args,{timeout=12000,message='Git command failed',diagnoseFetch=false,signal}={}){
 try{
  signal?.throwIfAborted();
  const pending=exec('git',args,{cwd,timeout,signal,maxBuffer:2*1024*1024,windowsHide:true,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}});
  // All updater commands are non-interactive. Do not leave a child waiting
  // on an open stdin pipe for input the server can never provide.
  pending.child?.stdin?.end();
  return (await pending).stdout.trim();
 }catch(e){
  if(signal?.aborted)throw error('Проверка обновлений остановлена; код не изменён',409);
  if(e.code==='ENOENT')throw error('Git is not installed',503);
  if(diagnoseFetch){
   const failure=classifyFetchFailure(e);
   throw Object.assign(error('Fetch failed ['+failure.reason+']. '+failure.detail+'; no forced update performed.'),{fetchRetry:failure.retry});
  }
  throw error(message);
 }
}
async function checkout(cwd,signal){
 let top,dir;
 try{top=await git(cwd,['rev-parse','--show-toplevel'],{signal});dir=await git(cwd,['rev-parse','--absolute-git-dir'],{signal})}
 catch(e){if(e.status===503||signal?.aborted)throw e;throw error('This is not a Git checkout; use a Git clone to update')}
 if(await realpath(top)!==await realpath(cwd))throw error('Application directory is not the Git checkout root');
 return {dir,top};
}
async function lock(dir,fn){
 const path=join(dir,'starlight-update.lock');let h;
 try{h=await open(path,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw error('Another update or launcher is active; retry after it finishes');throw e}
 try{await h.writeFile(String(process.pid));return await fn()}
 finally{await h.close();await rm(path,{force:true})}
}
function processStatus(pid){if(!Number.isSafeInteger(pid)||pid<1)return 'absent';try{process.kill(pid,0);return 'alive'}catch(e){return e.code==='ESRCH'?'absent':e.code==='EPERM'?'denied':'unknown'}}
function alive(pid){return processStatus(pid)==='alive'}
// A process-owned loopback endpoint identifies the actual launcher session.
// The OS closes it even on SIGKILL; it does not rely on readable /proc files.
async function createSessionLease(id){
 const server=createServer(socket=>{socket.on('error',()=>{});socket.end(id+'\n')});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.removeListener('error',reject);resolve()})});
 server.unref();
 return {port:server.address().port,close:()=>new Promise(resolve=>server.close(()=>resolve()))};
}
async function probeSession(port,id){
 if(!Number.isInteger(port)||port<1||port>65535)throw error('Invalid launcher session endpoint');
 return new Promise(resolve=>{
  let result='',done=false;
  const socket=createConnection({host:'127.0.0.1',port});
  const finish=value=>{if(done)return;done=true;socket.destroy();resolve(value)};
  socket.setTimeout(1000);
  socket.on('data',b=>{result+=b.toString('utf8');if(result.includes('\n'))finish(result===id+'\n'?'alive':'absent');else if(result.length>100)finish('absent')});
  socket.on('end',()=>finish(result===id+'\n'?'alive':'absent'));
  socket.on('error',e=>finish(e.code==='ECONNREFUSED'?'absent':'unknown'));
  socket.on('timeout',()=>finish('unknown'));
 });
}
const procPlatform=process.platform==='linux'||process.platform==='android';
// Linux/Termux can reuse a PID after a launcher is killed. Match its birth
// tick and boot ID instead of treating every live process as Starlight.
async function processIdentity(pid){
 if(!procPlatform||!Number.isSafeInteger(pid)||pid<1)return null;
 try{
  const stat=await readFile('/proc/'+pid+'/stat','utf8'),end=stat.lastIndexOf(')');
  if(end<0)return null;
  const fields=stat.slice(end+1).trim().split(/\s+/),start=fields[19];
  if(!/^\d+$/.test(start??''))return null;
  let boot=null;try{boot=(await readFile('/proc/sys/kernel/random/boot_id','utf8')).trim()||null}catch{}
  return {start,boot,dead:fields[0]==='Z'||fields[0]==='X'};
 }catch{return null}
}
async function sessionAlive(v,ownPid,top,id){
 if(v.lease!==undefined){const result=await probeSession(v.lease,id);if(result==='unknown')throw error('Cannot verify another launcher session; stop other instances first');return result==='alive'}
 const status=processStatus(v.pid);
 if(status==='absent')return false;
 // On Android a recycled PID may belong to an inaccessible foreign app.
 // EPERM is not proof that a Termux-owned launcher exists.
 if(status==='denied'&&procPlatform)return false;
 if(status!=='alive')throw error('Cannot verify another launcher session; stop other instances first');
 const current=await processIdentity(v.pid);
 if(current?.dead)return false;
 if(v.identity?.start&&current){
  if(v.identity.start!==current.start||v.identity.boot&&current.boot&&v.identity.boot!==current.boot)return false;
  return true;
 }
 // Legacy files contained only a PID. A different old ID pointing to
 // the current parent is a recycled PID, not a second launcher.
 if(v.pid===ownPid)return false;
 if(procPlatform){
  try{
   const args=(await readFile('/proc/'+v.pid+'/cmdline','utf8')).split('\0').filter(Boolean);
   if(args.length&&!args.slice(1).some(a=>/(?:^|\/)scripts\/launcher\.mjs$/.test(a)))return false;
   // Compare checkout when the kernel permits reading the target cwd.
   // A different cwd alone is not proof if an absolute launcher path is used.
   const launcher=args.slice(1).find(a=>/(?:^|\/)scripts\/launcher\.mjs$/.test(a));
   if(launcher){
    try{const cwd=await realpath('/proc/'+v.pid+'/cwd');if(await realpath(resolve(cwd,launcher))!==await realpath(join(top,'scripts','launcher.mjs')))return false}catch{}
   }
  }catch{}
 }
 // On unsupported platforms or unreadable process metadata fail closed.
 return true;
}
export async function registerUpdaterSession(cwd){
 let c;try{c=await checkout(cwd)}catch(e){if(e.public)return null;throw e}
 const sessions=join(c.dir,'starlight-sessions'),id=randomUUID(),path=join(sessions,id+'.json');
 const identity=await processIdentity(process.pid),lease=await createSessionLease(id);
 try{await lock(c.dir,async()=>{await mkdir(sessions,{recursive:true});const h=await open(path,'wx',0o600);try{await h.writeFile(JSON.stringify({pid:process.pid,lease:lease.port,identity:identity?{start:identity.start,boot:identity.boot}:{unavailable:true}}));await h.sync()}finally{await h.close()}})}
 catch(e){await lease.close();await rm(path,{force:true});throw e}
 let closed=false;
 return {id,close:async()=>{if(closed)return;closed=true;try{await rm(path,{force:true})}finally{await lease.close()}}};
}
async function checkSessions(dir,id,pid,top){
 if(!id||!Number.isSafeInteger(pid)||pid<1||!/^[a-f0-9-]{36}$/.test(id))throw error('Start Starlight with its launcher to enable automatic restart');
 const sessions=join(dir,'starlight-sessions');let names;try{names=await readdir(sessions)}catch{throw error('Launcher session is unavailable')}
 let own=false;
 for(const n of names){
  if(!/^[a-f0-9-]{36}\.json$/.test(n))continue;
  let v;try{v=JSON.parse(await readFile(join(sessions,n),'utf8'))}catch{throw error('Cannot verify all launcher sessions; stop other instances first')}
  if(n===id+'.json'){own=v.pid===pid&&alive(pid)&&(v.lease===undefined||await probeSession(v.lease,id)==='alive');continue}
  if(await sessionAlive(v,pid,top,n.slice(0,-5)))throw error('Another Starlight instance is running from this checkout; close it first');
  // Only remove the record after its session is positively ruled out.
  await rm(join(sessions,n),{force:true});
 }
 if(!own)throw error('Launcher session is not valid');
}
export async function assertExclusiveLauncher(cwd,session,pid){const c=await checkout(cwd);return checkSessions(c.dir,session,pid,c.top)}
async function state(cwd,signal){
 const branch=await git(cwd,['symbolic-ref','--quiet','--short','HEAD'],{signal,message:'Detached HEAD; switch to a branch first'});
 const head=await git(cwd,['rev-parse','--verify','HEAD'],{signal});
 const upstream=await git(cwd,['rev-parse','--abbrev-ref','--symbolic-full-name','@{upstream}'],{signal,message:'Current branch has no tracking branch'});
 const target=await git(cwd,['rev-parse','--verify','@{upstream}'],{signal,message:'Tracking branch unavailable'});
 const remote=await git(cwd,['config','--get','branch.'+branch+'.remote'],{signal,message:'Current branch has no remote'});
 if(!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(remote)||!shaOK(head)||!shaOK(target))throw error('Unsupported Git tracking configuration');
 const counts=(await git(cwd,['rev-list','--left-right','--count',head+'...'+target],{signal})).split(/\s+/).map(Number);
 if(counts.length!==2||counts.some(n=>!Number.isSafeInteger(n)||n<0))throw error('Unable to verify branch history');
 const dirty=!!await git(cwd,['status','--porcelain=v1','--untracked-files=normal'],{signal,message:'Unable to check local changes'});
 return {branch,head,upstream,target,remote,ahead:counts[0],behind:counts[1],dirty};
}
const publicState=({remote,...s})=>({...s,available:s.behind>0&&s.ahead===0,blocked:s.dirty?'Local changes must be committed or removed manually':s.ahead>0?'Local branch has commits not present upstream':null});
async function fetchTracked(cwd,remote,signal){
 const args=['fetch','--no-tags','--no-recurse-submodules',remote];
 for(let attempt=0;attempt<2;attempt++){
  try{await git(cwd,args,{timeout:180000,diagnoseFetch:true,signal});return}
  catch(e){if(attempt||!e.fetchRetry||signal?.aborted)throw e;await new Promise(resolve=>setTimeout(resolve,750))}
 }
}
export async function inspectUpdate(cwd,{fetchRemote=false,onPhase,signal}={}){
 reportPhase(onPhase,'local-state');const c=await checkout(cwd,signal);
 if(!fetchRemote)return publicState(await state(cwd,signal));
 return lock(c.dir,async()=>{const before=await state(cwd,signal);reportPhase(onPhase,'git-fetch');await fetchTracked(cwd,before.remote,signal);return publicState(await state(cwd,signal))});
}
const dependencyFields=['dependencies','devDependencies'];
const manualFields=['optionalDependencies','peerDependencies','engines','packageManager','workspaces','bundledDependencies','bundleDependencies','os','cpu','libc'];
const sameField=(a,b,k)=>JSON.stringify(a[k]??null)===JSON.stringify(b[k]??null);
async function compatible(cwd,head,target){
 let before,after;
 try{before=JSON.parse(await git(cwd,['show',head+':package.json']));after=JSON.parse(await git(cwd,['show',target+':package.json']))}catch{throw error('Cannot verify target package; update manually')}
 if(manualFields.some(k=>!sameField(before,after,k)))throw error('This update changes Node.js, package manager or unsupported dependency requirements; use the documented manual update');
 const depsChanged=dependencyFields.some(k=>!sameField(before,after,k)),overridesChanged=!sameField(before,after,'overrides');
 for(const [name,version] of Object.entries(after.dependencies??{}))if(!/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/.test(name)||typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw error('Update blocked: runtime dependencies must use exact registry versions. Current version unchanged.');
 const registryLayout=ref=>git(cwd,['ls-tree',ref,'--','npm-shrinkwrap.json','.npmrc']);
 if(await registryLayout(head)!==await registryLayout(target))throw error('This update changes npm registry configuration or shrinkwrap; use the documented manual update');
 const lockLayout=ref=>git(cwd,['ls-tree',ref,'--','package-lock.json']);
 const oldLock=await lockLayout(head),targetLock=await lockLayout(target),lockChanged=oldLock!==targetLock;
 const install=depsChanged||overridesChanged||lockChanged,locked=!!targetLock;
 if(overridesChanged&&!validRegistryOverrides(after.overrides))throw error('Update blocked: unsupported npm overrides; use the documented manual update.');
 if(install){
  if((oldLock&&!targetLock)||overridesChanged&&!locked)throw error('Update blocked: changed npm overrides require a verifiable lockfile; use the documented manual update.');
  if(locked){
   if(!/^100644 blob [a-f0-9]{40,64}\tpackage-lock\.json$/.test(targetLock))throw error('Update blocked: npm lockfile is not a regular tracked file.');
   let lock;try{lock=JSON.parse(await git(cwd,['show',target+':package-lock.json']))}catch{throw error('Update blocked: npm lockfile is invalid.')}
   if(!validateRegistryLock(after,lock))throw error('Update blocked: npm lockfile contains unsupported or unverified dependencies; use the documented manual update.');
  }
 }
 // Never silently fast-forward across changed vendor pins or remote definitions.
 const upstreamLayout=ref=>git(cwd,['ls-tree',ref,'--','.gitmodules','vendor/sillytavern'],{message:'Cannot verify pinned upstream layout'});
 if(await upstreamLayout(head)!==await upstreamLayout(target))throw error('This update changes the pinned SillyTavern source; use the documented manual update');
 await git(cwd,['cat-file','-e',target+':scripts/launcher.mjs'],{message:'Target does not contain the supported launcher'});
 await git(cwd,['cat-file','-e',target+':server.js'],{message:'Target server is missing'});
 return {install,locked};
}
// Check the exact upstream tree in an isolated checkout before changing HEAD.
async function candidateStartup(cwd,target,{install,locked,installer,activate,onPhase}){
 // A dependency transaction must remain on the same filesystem as the live
 // checkout so promotion and restoration are directory renames, not copies.
 const temp=await mkdtemp(join(install?dirname(cwd):tmpdir(),'.starlight-update-check-')),tree=join(temp,'checkout'),data=join(temp,'data');
 let added=false,preserve=false;
 try{
  reportPhase(onPhase,'candidate-worktree');await git(cwd,['worktree','add','--detach',tree,target],{timeout:180000,message:'Cannot prepare isolated update check'});added=true;
  const paths=(await git(tree,['ls-files','--','server.js','lib','public','scripts'])).split('\n').filter(p=>/\.(?:mjs|cjs|js)$/.test(p));
  if(!paths.includes('server.js')||paths.length>1000)throw error('Cannot verify candidate source list');
  const stride=Math.max(1,Math.ceil(paths.length/4));let done=0;reportPhase(onPhase,'candidate-syntax',{done,total:paths.length});
  for(const path of paths){
   try{await exec(process.execPath,['--check',path],{cwd:tree,timeout:10000,windowsHide:true,maxBuffer:65536})}
   catch{throw error('Update blocked: syntax check failed in '+path.slice(0,200)+'. Current version unchanged.')}
   done++;if(done%stride===0||done===paths.length)reportPhase(onPhase,'candidate-syntax',{done,total:paths.length});
  }
  const modules=join(cwd,'node_modules');
  if(install){
   reportPhase(onPhase,'candidate-dependencies');
   // Never run npm against the live installation. No lifecycle scripts.
   let ok=false;try{ok=await installer(tree,{log:()=>{},force:true,locked})}catch{}
   if(!ok||(await missingRuntimeDependencies(tree)).length)throw error('Update blocked: dependency installation failed. Current version unchanged.');
   await mkdir(join(tree,'node_modules'),{recursive:true});
  }else{
   try{if((await stat(modules)).isDirectory())await symlink(await realpath(modules),join(tree,'node_modules'),process.platform==='win32'?'junction':'dir')}catch(e){if(e.code!=='ENOENT')throw error('Cannot link installed dependencies for candidate verification')}
  }
  // The actual server uses loopback only; PORT=0 requests an ephemeral port.
  // Never give the candidate access to the selected library or its launcher.
  const env={...process.env,PORT:'0',STARLIGHT_DATA:data,STARLIGHT_LIBRARY_BASE_ONLY:'1',STARLIGHT_SUPERVISOR_PID:'',STARLIGHT_SUPERVISOR_SESSION:''};
  reportPhase(onPhase,'candidate-startup');
  await new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,['server.js','--no-open'],{cwd:tree,env,stdio:['ignore','pipe','pipe'],windowsHide:true});
   let ready=false,output='',failed=false;
   const timer=setTimeout(()=>{failed=true;child.kill('SIGKILL')},30000);
   child.stdout.on('data',b=>{output=(output+b.toString()).slice(-8192);if(!ready&&output.includes('First Light: http://127.0.0.1:')){ready=true;child.kill('SIGKILL')}});
   child.stderr.resume();
   child.once('error',()=>{clearTimeout(timer);reject(error('Update blocked: candidate process failed to start. Current version unchanged.'))});
   child.once('close',()=>{clearTimeout(timer);if(ready&&!failed)resolve();else reject(error('Update blocked: candidate server did not start. Current version unchanged.'))});
  });
  // Keep the staged modules outside the disposable Git worktree. Remove the
  // worktree before promoting anything; cleanup failure cannot advance HEAD.
  reportPhase(onPhase,'candidate-cleanup');
  const staged=join(temp,'staged-modules'),backup=join(temp,'previous-modules');
  if(install)await rename(join(tree,'node_modules'),staged);else await rm(join(tree,'node_modules'),{force:true});
  await git(cwd,['worktree','remove','--force',tree],{timeout:30000,message:'Candidate check cleanup failed; current version unchanged'});added=false;
  try{return await activate(install?{staged,backup}:null)}catch(e){if(e.preserveUpdateBackup)preserve=true;throw e}
 }finally{
  if(added){await rm(join(tree,'node_modules'),{recursive:install,force:true}).catch(()=>{});await git(cwd,['worktree','remove','--force',tree],{timeout:30000,message:'Candidate check cleanup failed; current version unchanged'}).catch(()=>{})}
  if(!preserve)await rm(temp,{recursive:true,force:true}).catch(()=>{});
 }
}
// The optional installer is an internal test seam, never exposed to HTTP.
export async function applyUpdate(cwd,{expected,target,session,pid}={}, {installer=ensureRuntimeDependencies,onPhase}={}){
 if(!shaOK(expected)||!shaOK(target))throw error('Check for updates first',400);
 reportPhase(onPhase,'local-state');const c=await checkout(cwd);
 return lock(c.dir,async()=>{
  await checkSessions(c.dir,session,pid,c.top);
  let s=await state(cwd);
  if(s.head!==expected||s.target!==target||s.dirty||s.ahead||!s.behind)throw error('Branch or working tree changed; check again. No update performed.');
  reportPhase(onPhase,'git-fetch');await fetchTracked(cwd,s.remote);
  s=await state(cwd);
  if(s.head!==expected||s.target!==target||s.dirty||s.ahead||!s.behind)throw error('Upstream or working tree changed; check again. No update performed.');
  reportPhase(onPhase,'compatibility');const {install,locked}=await compatible(cwd,expected,target);
  return candidateStartup(cwd,target,{install,locked,installer,onPhase,activate:async transaction=>{
   s=await state(cwd);
   if(s.head!==expected||s.target!==target||s.dirty||s.ahead||!s.behind)throw error('Branch changed during candidate verification; no update performed.');
   const modules=join(cwd,'node_modules');let backed=false,promoted=false;
   try{
    if(transaction){
     const existing=await lstat(modules).catch(e=>{if(e.code==='ENOENT')return null;throw e});
     if(existing){if(!existing.isDirectory()&&!existing.isSymbolicLink())throw error('Unexpected node_modules layout; update manually');await rename(modules,transaction.backup);backed=true}
     await rename(transaction.staged,modules);promoted=true;
    }
    // No reset, stash, rebase or arbitrary browser-provided ref.
    reportPhase(onPhase,'merge');await git(cwd,['merge','--ff-only','--no-edit','--no-autostash',target],{timeout:180000,message:'Fast-forward failed. Inspect Git status manually; no forced reset performed.'});
   }catch(e){
    try{if(promoted)await rename(modules,transaction.staged);if(backed)await rename(transaction.backup,modules)}catch{throw Object.assign(error('Dependency restoration failed. Previous packages retained in '+dirname(transaction.backup)+'; inspect the terminal before restarting.'),{preserveUpdateBackup:true})}
    throw e;
   }
   return {head:target,branch:s.branch,dependenciesUpdated:install};
  }});
 });
}
