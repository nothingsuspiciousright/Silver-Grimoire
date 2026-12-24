// Some regression tests necessarily change server-wide Chronicle and preset
// settings. These tests exercise the real compiler and persistence, so each
// needs an independent library (not just a fresh browser context).
import {test as base} from '@playwright/test';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

async function freePort(){
 const probe=createServer();
 await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve)});
 const port=probe.address().port;
 await new Promise((resolve,reject)=>probe.close(error=>error?reject(error):resolve()));
 return port;
}

export const isolatedTest=base.extend({
 baseURL:async({},use)=>{
  const data=await mkdtemp(join(tmpdir(),'starlight-browser-isolated-'));
  let processHandle,closed,output='',startupError;
  try{
   const port=await freePort(),url='http://127.0.0.1:'+port;
   processHandle=spawn(process.execPath,[fileURLToPath(new URL('../server.js',import.meta.url)),'--no-open'],{
    cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,PORT:String(port),STARLIGHT_DATA:data,STARLIGHT_TEST_FIXTURES:'1'},stdio:['ignore','pipe','pipe']
   });
   closed=new Promise(resolve=>processHandle.once('close',resolve));
   processHandle.once('error',error=>{startupError=error});
   for(const pipe of [processHandle.stdout,processHandle.stderr])pipe.on('data',chunk=>{output=(output+chunk.toString()).slice(-8000)});
   const deadline=Date.now()+15000;
   while(!output.includes('First Light: '+url)){
    if(startupError||processHandle.exitCode!==null||Date.now()>deadline)throw Error('Isolated Starlight server failed to start: '+(startupError??output));
    await delay(25);
   }
   await use(url);
  }finally{
   if(processHandle){
    if(processHandle.exitCode===null&&processHandle.signalCode===null)processHandle.kill('SIGTERM');
    const timeout=delay(2000,null,{ref:false}).then(()=>{if(processHandle.exitCode===null&&processHandle.signalCode===null)processHandle.kill('SIGKILL')});
    await Promise.race([closed,timeout]);await closed;
   }
   await rm(data,{recursive:true,force:true});
  }
 }
});
