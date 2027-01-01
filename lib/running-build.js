import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {realpath} from 'node:fs/promises';
const exec=promisify(execFile);
// Read once, at server start. A later Git fetch/pull is not evidence that the
// already running Node process has loaded that revision. No network or polling.
export async function runningCommit(cwd){
 try{
  const pending=exec('git',['rev-parse','--show-toplevel','HEAD'],{cwd,timeout:2000,maxBuffer:16384,windowsHide:true,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'}});
  pending.child?.stdin?.end();const [top,head,...rest]=(await pending).stdout.trim().split(/\r?\n/);
  if(rest.length||!top||!/^[a-f0-9]{40,64}$/.test(head??'')||await realpath(top)!==await realpath(cwd))return null;
  return head;
 }catch{return null}
}
