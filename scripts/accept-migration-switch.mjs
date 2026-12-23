// Real supervised HTTP restart acceptance. Linux CI only; uses synthetic data.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {scanMigration} from '../lib/migration-scan.js';
import {createMigrationSnapshot} from '../lib/migration-copy.js';
const temp=await mkdtemp(join(tmpdir(),'starlight-switch-accept-')),base=join(temp,'base'),source=join(temp,'source');
let child,closed,logs='';
try{
 await mkdir(base);await mkdir(join(source,'characters'),{recursive:true});await mkdir(join(source,'chats/A'),{recursive:true});
 await writeFile(join(base,'sentinel'),'original');await writeFile(join(source,'settings.json'),'{}');
 await writeFile(join(source,'characters/A.json'),'{"name":"A","description":"fixture"}');
 const raw='{"name":"A","mes":"Only in migrated library"}\n';await writeFile(join(source,'chats/A/one.jsonl'),raw);
 const scan=await scanMigration(source,{validate:true}),snapshot=await createMigrationSnapshot(base,{source,fingerprint:scan.validation.fingerprint,lazy:true}),target=scan.validation.fingerprint+'-lazy';
 const sock=createServer();await new Promise((resolve,reject)=>{sock.once('error',reject);sock.listen(0,'127.0.0.1',resolve)});
 const port=sock.address().port;await new Promise(resolve=>sock.close(resolve));
 const origin='http://127.0.0.1:'+port,headers={'X-Starlight-Import':'1','Content-Type':'application/json',Origin:origin};
 child=spawn(process.execPath,['scripts/launcher.mjs'],{env:{...process.env,PORT:String(port),STARLIGHT_DATA:base,STARLIGHT_LIBRARY_BASE_ONLY:'0'},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>{logs=(logs+b).slice(-8000)});child.stderr.on('data',b=>{logs=(logs+b).slice(-8000)});
 closed=new Promise(resolve=>{child.once('close',resolve);child.once('error',resolve)});
 async function api(path,{pin,body}={}){const r=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{...headers,...(pin?{'X-Starlight-Instance':pin}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(2000)});return {status:r.status,value:await r.json()}}
 async function ready(active,old){for(let i=0;i<150;i++){if(child.exitCode!==null)break;try{const r=await api('/api/migration/libraries');if(r.status===200&&r.value.active===active&&r.value.instance!==old&&!r.value.restarting){assert.equal(r.value.supervised,true);return r.value}}catch{}await delay(200)}throw Error('Supervised restart failed: '+logs)}
 const before=await ready('original');assert.equal((await api('/api/stories',{pin:before.instance})).value.stories.length,0);
 const move=await api('/api/migration/select',{pin:before.instance,body:{consent:true,instance:before.instance,expected:'original',target}});assert.equal(move.status,200);assert.equal(move.value.restarting,true);
 const migrated=await ready(target,before.instance);assert.equal((await api('/api/stories',{pin:before.instance})).status,409);
 const list=await api('/api/stories',{pin:migrated.instance});assert.equal(list.status,200);assert.equal(list.value.stories.length,1);assert.equal(list.value.stories[0].lazy,true);
 const back=await api('/api/migration/select',{pin:migrated.instance,body:{consent:true,instance:migrated.instance,expected:target,target:'original'}});assert.equal(back.status,200);
 const original=await ready('original',migrated.instance);assert.equal((await api('/api/stories',{pin:original.instance})).value.stories.length,0);
 assert.equal((await api('/api/stories',{pin:migrated.instance})).status,409);assert.equal(await readFile(join(base,'sentinel'),'utf8'),'original');assert.equal(await readFile(join(snapshot.root,'migration-sources/chats/A/one.jsonl'),'utf8'),raw);
 console.log('Supervised same-port migration switch, stale sessions and return: PASS');
}finally{if(child){child.kill('SIGTERM');await closed}await rm(temp,{recursive:true,force:true})}
