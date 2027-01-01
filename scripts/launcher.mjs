// Persistent parent for graceful server restart; works on Windows and Termux.
import {writeDiagnosticConsole,writeDiagnosticError,drainChildConsole} from '../lib/console-output.js';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {registerUpdaterSession} from '../lib/updater.js';
import {ensureRuntimeDependencies} from '../lib/runtime-dependencies.js';
import {runtimeFlags,nativeCrash,createRestartBudget,journalCrash,requestTermuxWakeLock} from '../lib/runtime-guard.js';
const cwd=fileURLToPath(new URL('../',import.meta.url));
let session,child,stopping=false,first=true;const dependencyAbort=new AbortController();
const allowRestart=createRestartBudget(),flags=runtimeFlags();
if(flags.length)writeDiagnosticConsole('✧ V8 Compatibility Guard · WASM code GC disabled for Node 24');
try{session=await registerUpdaterSession(cwd)}catch(e){console.error('Starlight launcher:',e.public?e.message:'Could not register launcher');process.exit(1)}
const stop=signal=>{stopping=true;dependencyAbort.abort();try{child?.kill(signal)}catch{}};
process.on('SIGINT',()=>stop('SIGINT'));process.on('SIGTERM',()=>stop('SIGTERM'));
try{
 const wakeLock=await requestTermuxWakeLock({signal:dependencyAbort.signal});
 if(wakeLock==='requested')writeDiagnosticConsole('✧ Termux wake lock requested (app-wide; release with termux-wake-unlock when no longer needed).');
 else if(wakeLock==='failed'||wakeLock==='unavailable')writeDiagnosticError('✧ Termux wake-lock request '+wakeLock+'; background execution may pause.');
 while(!stopping){
  try{await ensureRuntimeDependencies(cwd,{signal:dependencyAbort.signal,log:writeDiagnosticConsole})}catch{writeDiagnosticError('✧ Runtime dependency check failed; portable fallback remains available.')}
  if(stopping)break;
  if(process.env.STARLIGHT_GATEWAY==='silly-custom'){
   try{const {verifyUpstreamInstallation}=await import('../lib/upstream-installation.js');await verifyUpstreamInstallation(cwd)}
   catch(e){console.error('✧ Original Custom Gateway unavailable: '+e.message+' · Run npm run gateway:install');process.exitCode=1;break}
  }
  const args=first?process.argv.slice(2):[...process.argv.slice(2).filter(x=>x!=='--open'&&x!=='--mobile'&&x!=='--no-open'),'--no-open'];first=false;
  const env={...process.env,STARLIGHT_WAKE_LOCK_RESULT:wakeLock,STARLIGHT_SUPERVISOR_PID:String(process.pid),STARLIGHT_SUPERVISOR_SESSION:session?.id??''};
  const result=await new Promise(resolve=>{
   child=drainChildConsole(spawn(process.execPath,[...flags,'server.js',...args],{cwd,env,stdio:['inherit','pipe','pipe']}));
   child.once('error',()=>resolve({code:1}));child.once('exit',(code,signal)=>resolve({code,signal}));
  });
  child=null;if(stopping)break;
  if(result.code===75&&session){writeDiagnosticConsole('✧ Restarting updated Starlight…');continue}
  if(nativeCrash(result)){
   await journalCrash('server',result);
   if(allowRestart(Date.now())){
    writeDiagnosticError('✧ Native server crash · restarting Starlight (no generation is retried)');
    await new Promise(resolve=>setTimeout(resolve,1000));continue;
   }
   await journalCrash('server',result,'restart-limit');
   writeDiagnosticError('✧ Crash Recovery paused: restart limit reached. See diagnostics/crash-journal.jsonl.');
  }
  process.exitCode=result.code??1;break;
 }
}finally{await session?.close()}
