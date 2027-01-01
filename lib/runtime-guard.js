import {execFile} from 'node:child_process';
import {appendFile,mkdir,stat,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
// Match the native Android launcher environment, not the browser viewport.
export function isTermuxRuntime(platform=process.platform,env=process.env){
 return platform==='android'||(platform==='linux'&&(/(?:^|\/)com\.termux(?:\/|$)/.test(env.PREFIX??'')||!!env.TERMUX_VERSION));
}
// Termux has a single app-wide wake lock shared by all sessions. Request
// once at launch, never release another program's lock automatically.
export async function requestTermuxWakeLock({platform=process.platform,env=process.env,signal,run=execFile,timeoutMs=4000}={}){
 if(!isTermuxRuntime(platform,env))return 'not-termux';
 if(env.STARLIGHT_TERMUX_WAKE_LOCK==='off')return 'disabled';
 if(signal?.aborted)return 'failed';
 return new Promise(resolve=>{
  let settled=false;const finish=status=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);resolve(status)};
  const cancel=()=>finish('failed'),timer=setTimeout(cancel,timeoutMs+100);
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted){cancel();return}
  try{run('termux-wake-lock',[],{timeout:timeoutMs,killSignal:'SIGKILL',maxBuffer:4096,signal},error=>finish(!error?'requested':error.code==='ENOENT'?'unavailable':'failed'))}
  catch{finish('failed')}
 });
}
export function termuxWakeLockStatus(env=process.env,platform=process.platform){
 if(!isTermuxRuntime(platform,env))return 'not-termux';
 return ['requested','failed','unavailable','disabled'].includes(env.STARLIGHT_WAKE_LOCK_RESULT)?env.STARLIGHT_WAKE_LOCK_RESULT:'unknown';
}
export function runtimeFlags(version=process.versions.node,env=process.env){
 return Number(String(version).split('.')[0])===24&&env.STARLIGHT_WASM_GUARD!=='off'?['--no-wasm-code-gc']:[];
}
export function nativeCrash({code,signal}={}){
 return ['SIGABRT','SIGSEGV','SIGILL','SIGBUS','SIGTRAP'].includes(signal)||[134,139,132,135,133,3221225477,3221226505,-1073741819,-1073740791].includes(code);
}
export function createRestartBudget({max=2,windowMs=300000}={}){
 let times=[];return now=>{times=times.filter(t=>now-t<windowMs);if(times.length>=max)return false;times.push(now);return true};
}
const root=()=>process.env.STARLIGHT_DATA||fileURLToPath(new URL('../.starlight-data/',import.meta.url));
let writes=Promise.resolve();
export function journalCrash(component,{code=null,signal=null}={},event='native-crash'){
 const entry={at:new Date().toISOString(),component:['server','tokenizer','compiler','summary-lore'].includes(component)?component:'runtime',event:['native-crash','restart-limit','child-exit'].includes(event)?event:'child-exit',node:process.versions.node,v8:process.versions.v8,platform:process.platform,arch:process.arch,code:Number.isInteger(code)?code:null,signal:typeof signal==='string'&&/^SIG[A-Z0-9]+$/.test(signal)?signal:null,wasmGuard:runtimeFlags().length>0};
 // Bounded local metadata only: never capture stderr, prompts, keys or stack data.
 writes=writes.catch(()=>{}).then(async()=>{const dir=join(root(),'diagnostics'),path=join(dir,'crash-journal.jsonl');await mkdir(dir,{recursive:true,mode:0o700});try{if((await stat(path)).size>256*1024)await rename(path,path+'.previous')}catch(e){if(e.code!=='ENOENT')throw e}await appendFile(path,JSON.stringify(entry)+'\n',{mode:0o600})}).catch(()=>{});
 return writes;
}
