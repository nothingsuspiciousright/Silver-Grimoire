import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
const port=18787;
const child=spawn('cmd.exe',['/d','/c','Start-Starlight.bat --no-browser'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe'],windowsHide:true});
let logs='',exit=null;child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);child.on('exit',code=>exit=code);
try{
 let ready=false;
 for(let i=0;i<100;i++){if(exit!==null)break;try{const r=await fetch('http://127.0.0.1:'+port);if(r.ok){assert.match(await r.text(),/<title>Starlight Constellations/);ready=true;break}}catch{}await delay(100)}
 assert(ready,'Windows BAT server did not start: '+logs);
 for(const file of ['reader.js','reader-worker.js','reader-core.js','style.css','mobile','mobile.css','mobile.js'])assert.equal((await fetch('http://127.0.0.1:'+port+'/'+file)).status,200);
 assert.equal((await fetch('http://127.0.0.1:'+port+'/package.json')).status,404);
 console.log('Windows launcher/server HTTP smoke passed.');
}finally{await new Promise(resolve=>{const kill=spawn('taskkill',['/pid',String(child.pid),'/T','/F'],{stdio:'ignore'});kill.on('close',resolve);kill.on('error',resolve)})}
